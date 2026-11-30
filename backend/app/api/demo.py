"""Demo pública: voz ao vivo como no app e a ligação do agente ao recebedor no celular do visitante.

`POST /demo/tour` abre uma sala só do visitante com o agente no modo guia: ele pede o celular e narra o
tour que a tela manda. `POST /demo/sessao` abre uma sessão de motorista de verdade na rota de demonstração (reiniciada antes):
o agente tem as ferramentas do app, e o painel acompanha o `/cco/stream` da rota para mexer no celular
simulado (abrir mapa, documentos, mensagens; retirada, chegada, descarga).

Ação explícita (campo + aceite no painel). Só celular brasileiro, uma ligação por número a cada
`demo_ligacao_janela_numero_s`, poucas por visitante e tetos globais por hora e por dia, porque cada ligação
custa e o número digitado pode ser de outra pessoa. O número só é usado para discar: no banco e nos eventos
fica mascarado, a ligação abre dizendo que é uma demonstração e a fala de quem atende não é gravada.

Os tetos de tour, sessão e ligação ficam no Postgres (`servicos/uso_demo.py`), contados por visitante (IP lido
do fim do `X-Forwarded-For`) e no total. A sessão ao vivo não reinicia a rota enquanto outro visitante a usa.
"""
import asyncio
import re
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from ..dominio.enums import Papel
from ..infra.db import sessao
from ..infra.models import SessaoAgente
from ..servicos import consultas, ligacoes, livekit, sessoes, uso_demo
from ..servicos.uso_demo import Teto
from . import rotas
from .agentes import _publica
from .deps import c, erro_http, exigir_login
from .schemas import SessaoOut

router = APIRouter()

CELULAR_BR = re.compile(r"^\+55[1-9][0-9]9[0-9]{8}$")


class PedidoTourDemo(BaseModel):
    idioma: Literal["pt-BR", "en"] = "pt-BR"


class TourDemoOut(BaseModel):
    url: str
    token: str
    sala: str


class PedidoLigacaoDemo(BaseModel):
    telefone: str
    aceite: bool = False


def normalizar(telefone: str) -> str:
    digitos = re.sub(r"\D", "", telefone)
    return "+" + (digitos if digitos.startswith("55") and len(digitos) > 11 else "55" + digitos)


async def _reservar(ct, tipo: str, quem: str, tetos: list[Teto], alvo: str = "") -> None:
    """Confere os tetos e registra o uso de uma vez; atingido um teto, responde 429 com a mensagem dele."""
    async with uso_demo.trava:
        mensagem = uso_demo.recusa(ct, tipo, tetos)
        if mensagem:
            raise HTTPException(429, mensagem)
        uso_demo.registrar(ct, tipo, quem, alvo)


async def _encerrar_depois(ct, sessao_id: int, segundos: float) -> None:
    """Teto de duração: a demo não deixa uma ligação aberta gastando minutos."""
    await asyncio.sleep(segundos)
    try:
        await sessoes.encerrar(ct, sessao_id)
    except Exception:  # noqa: BLE001  (a ligação já pode ter terminado)
        pass


@router.post("/demo/sessao", response_model=SessaoOut, dependencies=[Depends(exigir_login)])
async def sessao_demo(request: Request, ct=Depends(c)):
    """Voz ao vivo da Demo como no app: reinicia a rota de demonstração e despacha o agente do motorista."""
    s = ct.settings
    if not s.livekit_configurada():
        raise HTTPException(503, "a voz ao vivo não está configurada neste servidor")
    try:
        consultas.rota(s.demo_rota_id)
    except Exception:  # noqa: BLE001
        raise HTTPException(503, "a rota de demonstração não existe neste servidor") from None
    quem = uso_demo.visitante(request, s)
    if uso_demo.sessao_de_outro_visitante(ct, quem):
        raise HTTPException(429, "a conversa ao vivo da demo está em uso por outro visitante; tente de novo em alguns minutos")
    await _reservar(ct, uso_demo.SESSAO, quem, [
        Teto(s.demo_sessoes_por_ip, 3600, "limite de conversas ao vivo da demo por hora atingido", visitante=quem),
        Teto(s.demo_sessoes_por_dia, 86400, "limite diário de conversas ao vivo da demo atingido"),
    ])
    await rotas.reset(s.demo_rota_id, ct)
    try:
        sa = await sessoes.iniciar_motorista(ct, s.demo_rota_id)
    except Exception as e:  # noqa: BLE001
        raise erro_http(e) from None
    return _publica(ct, sa)


@router.delete("/demo/sessao/{sessao_id}", response_model=SessaoOut, dependencies=[Depends(exigir_login)])
async def encerrar_sessao_demo(sessao_id: int, ct=Depends(c)):
    """Só encerra sessões de motorista da rota de demonstração (a Demo não toca em outras viagens)."""
    with sessao() as s:
        sa = s.get(SessaoAgente, sessao_id)
    if not sa or sa.rota_id != ct.settings.demo_rota_id or sa.papel != Papel.MOTORISTA:
        raise HTTPException(404, "sessão de demonstração não encontrada")
    return SessaoOut(**(await sessoes.encerrar(ct, sessao_id)).model_dump())


@router.post("/demo/tour", response_model=TourDemoOut, dependencies=[Depends(exigir_login)])
async def tour_demo(body: PedidoTourDemo, request: Request, ct=Depends(c)):
    """Guia por voz do tour: sala própria com o agente no modo tour, sem rota, ferramentas ou registro.

    A tela fala com o agente pelo canal de controle da sala. O agente encerra a sala em `demo_tour_max_s`.
    """
    s = ct.settings
    if not (s.livekit_configurada() and s.livekit_agent_name):
        raise HTTPException(503, "a voz ao vivo não está configurada neste servidor")
    quem = uso_demo.visitante(request, s)
    await _reservar(ct, uso_demo.TOUR, quem, [
        Teto(s.demo_tours_por_ip, 3600, "limite de tours com voz por hora atingido", visitante=quem),
        Teto(s.demo_tours_simultaneos, s.demo_tour_max_s, "muitos tours com voz ao mesmo tempo; tente de novo em alguns minutos"),
        Teto(s.demo_tours_por_dia, 86400, "limite diário de tours com voz atingido"),
    ])
    sufixo = secrets.token_hex(6)
    sala = f"rodar-tour-{sufixo}"
    try:
        token = livekit.token_participante(s, f"visitante-{sufixo}", sala, nome="Visitante",
                                           metadata_agente={"modo": "tour", "idioma": body.idioma})
    except Exception as e:  # noqa: BLE001
        raise erro_http(e) from None
    return TourDemoOut(url=s.livekit_url, token=token, sala=sala)


@router.post("/demo/ligar", dependencies=[Depends(exigir_login)])
async def ligar_demo(body: PedidoLigacaoDemo, request: Request, ct=Depends(c)):
    s = ct.settings
    if not body.aceite:
        raise HTTPException(422, "confirme que o número é seu e que aceita receber a ligação")
    numero = normalizar(body.telefone)
    if not CELULAR_BR.match(numero):
        raise HTTPException(422, "informe um celular brasileiro com DDD, por exemplo (11) 91234-5678")
    if not (s.livekit_sip_trunk_id and s.livekit_configurada()):
        raise HTTPException(503, "a ligação da demo não está configurada neste servidor")
    try:
        consultas.rota(s.demo_rota_id)
    except Exception:  # noqa: BLE001
        raise HTTPException(503, "a rota de demonstração não existe neste servidor") from None

    quem = uso_demo.visitante(request, s)
    # O livro guarda só o número mascarado: dois números com os mesmos 4 dígitos finais dividem a janela.
    mascarado = ligacoes.mascarar(numero)
    await _reservar(ct, uso_demo.LIGACAO, quem, [
        Teto(1, s.demo_ligacao_janela_numero_s,
             "esse número recebeu uma ligação há pouco; tente de novo em alguns minutos", alvo=mascarado),
        Teto(s.demo_ligacoes_por_ip, 3600, "limite de ligações da demo por hora atingido", visitante=quem),
        Teto(s.demo_ligacoes_por_hora, 3600, "limite de ligações da demo por hora atingido"),
        Teto(s.demo_ligacoes_por_dia, 86400, "limite diário de ligações da demo atingido"),
    ], alvo=mascarado)

    try:
        lig = await ligacoes.ligar(ct, s.demo_rota_id, "aproximacao", numero=numero)
    except Exception as e:  # noqa: BLE001
        raise erro_http(e) from None
    if lig.sessao_id:
        ct.em_segundo_plano(f"demo-ligacao-{lig.id}", _encerrar_depois(ct, lig.sessao_id, s.demo_ligacao_max_s))
    # `chave`: só quem pediu a ligação recebe, pelo stream, o que foi dito ao telefone (ver api/cco.py).
    return {"ligacao_id": lig.id, "rota_id": lig.rota_id, "status": lig.status, "numero": lig.numero,
            "chave": ligacoes.chave_demo(lig.id)}
