"""Livro de uso da Demo pública: quem abriu tour, sessão ou ligação, e quando.

Os tetos da demo eram contados em memória: zeravam a cada reinício, e as ligações da rota de demonstração
somem a cada reset. Aqui o uso fica no Postgres, então o teto por visitante e os tetos globais (por hora,
por dia, simultâneos) valem de verdade.

Não guarda IP nem telefone. O visitante entra como HMAC do IP com o segredo do servidor; a ligação, só com
o número já mascarado (DDI e 4 últimos dígitos). Linhas com mais de `GUARDAR_S` são apagadas a cada registro.
"""
import asyncio
import hashlib
import hmac
import ipaddress
from dataclasses import dataclass
from datetime import timedelta
from typing import Optional

from fastapi import Request
from sqlalchemy import delete, func
from sqlmodel import select

from ..dominio.enums import Papel, StatusSessao
from ..infra import auth
from ..infra.db import sessao
from ..infra.models import SessaoAgente, UsoDemo
from ..infra.settings import Settings

TOUR, SESSAO, LIGACAO = "tour", "sessao", "ligacao"
GUARDAR_S = 2 * 86400

# Conferir os tetos e registrar o uso é uma operação só: sem a trava, dois pedidos ao mesmo tempo passavam juntos.
trava = asyncio.Lock()


@dataclass(frozen=True)
class Teto:
    maximo: int
    janela_s: float
    mensagem: str
    visitante: Optional[str] = None
    alvo: Optional[str] = None


def ip_do_visitante(request: Request, s: Settings) -> str:
    """IP de quem chamou, lido do fim do X-Forwarded-For (o começo é o que o próprio cliente mandou).

    Com menos valores que `proxies_confiaveis`, o pedido não passou pela borda inteira: vale o valor mais
    antigo que existir. IPv6 é agrupado pelo /64, que é o que um mesmo assinante costuma receber.
    """
    valores = [v.strip() for v in request.headers.get("x-forwarded-for", "").split(",") if v.strip()]
    if s.proxies_confiaveis > 0 and valores:
        bruto = valores[-min(s.proxies_confiaveis, len(valores))]
    else:
        bruto = request.client.host if request.client else "?"
    try:
        ip = ipaddress.ip_address(bruto)
    except ValueError:
        return bruto[:64]
    if ip.version == 6:
        return str(ipaddress.ip_network(f"{ip}/64", strict=False).network_address)
    return str(ip)


def visitante(request: Request, s: Settings) -> str:
    """Chave do visitante no livro: HMAC do IP, para o IP em si não ficar no banco."""
    ip = ip_do_visitante(request, s)
    return hmac.new(auth._segredo(s).encode(), ip.encode(), hashlib.sha256).hexdigest()[:24]


def contar(c, tipo: str, janela_s: float, visitante: Optional[str] = None, alvo: Optional[str] = None) -> int:
    desde = c.relogio.agora() - timedelta(seconds=janela_s)
    consulta = select(func.count()).select_from(UsoDemo).where(UsoDemo.tipo == tipo, UsoDemo.em > desde)
    if visitante is not None:
        consulta = consulta.where(UsoDemo.visitante == visitante)
    if alvo is not None:
        consulta = consulta.where(UsoDemo.alvo == alvo)
    with sessao() as s:
        return int(s.exec(consulta).one())


def recusa(c, tipo: str, tetos: list[Teto]) -> Optional[str]:
    """Mensagem do primeiro teto atingido, ou None se o uso cabe. Teto com máximo <= 0 fica desligado."""
    for t in tetos:
        if t.maximo > 0 and contar(c, tipo, t.janela_s, t.visitante, t.alvo) >= t.maximo:
            return t.mensagem
    return None


def registrar(c, tipo: str, visitante: str, alvo: str = "") -> None:
    agora = c.relogio.agora()
    with sessao() as s:
        s.exec(delete(UsoDemo).where(UsoDemo.em < agora - timedelta(seconds=GUARDAR_S)))
        s.add(UsoDemo(tipo=tipo, visitante=visitante, alvo=alvo, em=agora))
        s.commit()


def sessao_de_outro_visitante(c, visitante: str) -> bool:
    """A voz ao vivo da demo usa uma rota só. Se outro visitante abriu a sessão há pouco e ela segue ativa,
    reiniciar a rota apagaria a demonstração dele no meio."""
    s_ = c.settings
    with sessao() as s:
        ultimo = s.exec(select(UsoDemo).where(UsoDemo.tipo == SESSAO).order_by(UsoDemo.id.desc())).first()
        if not ultimo or ultimo.visitante == visitante:
            return False
        desde = c.relogio.agora() - timedelta(seconds=s_.demo_sessao_reserva_s)
        if s.exec(select(UsoDemo.id).where(UsoDemo.id == ultimo.id, UsoDemo.em > desde)).first() is None:
            return False
        ativa = s.exec(select(SessaoAgente.id).where(
            SessaoAgente.rota_id == s_.demo_rota_id, SessaoAgente.papel == Papel.MOTORISTA,
            SessaoAgente.status == StatusSessao.ATIVA,
        )).first()
    return ativa is not None
