"""Peça 7: ligação ao recebedor. Estratégias (porta Discador): RTC = plano B, SIP = plano A."""
import asyncio
import logging
import secrets
import time
from typing import Optional

from ..dominio import prompts
from ..dominio.enums import ModoLigacao, Papel, StatusLigacao, StatusSessao, TipoEvento
from ..infra.db import sessao
from ..infra.models import LigacaoRecebedor, SessaoAgente, TaskCCO
from . import consultas, sessoes

log = logging.getLogger("avisai.ligacoes")


class DiscadorRTC:
    """Plano B: recebedor entra numa sala LiveKit pelo navegador."""

    modo = ModoLigacao.RTC

    def __init__(self, c):
        self.c = c

    async def ligar(self, room: str, numero: str, identity: str) -> str:
        return identity

    async def encerrar(self, room: str, identity: str) -> None:
        await self.c.livekit.remove(room, identity)

    async def estado(self, room: str, identity: str) -> Optional[str]:
        return "answered" if await self.c.livekit.participant_present(room, identity) else None


class DiscadorSIP:
    """Plano A: ligação telefônica real pelo outbound SIP trunk do LiveKit."""

    modo = ModoLigacao.SIP

    def __init__(self, c):
        self.c = c

    async def ligar(self, room: str, numero: str, identity: str) -> str:
        # Sem trunk não há telefone: falha aqui para o chamador cair no plano B (RTC), qualquer que seja o cliente.
        if not self.c.settings.livekit_sip_trunk_id:
            raise RuntimeError("LIVEKIT_SIP_TRUNK_ID não configurado")
        return await self.c.livekit.dial(room, numero, identity)

    async def encerrar(self, room: str, identity: str) -> None:
        await self.c.livekit.remove(room, identity)

    async def estado(self, room: str, identity: str) -> Optional[str]:
        estado = await self.c.livekit.sip_call_status(room, identity)
        return {"active": "answered", "hangup": "hangup"}.get(estado)


def discador(c, modo: str):
    return DiscadorSIP(c) if modo == ModoLigacao.SIP else DiscadorRTC(c)


def _atualizar(modelo, id_, **campos):
    with sessao() as s:
        x = s.get(modelo, id_)
        for k, v in campos.items():
            setattr(x, k, v)
        s.add(x)
        s.commit()
        s.refresh(x)
        return x


def mascarar(numero: Optional[str]) -> Optional[str]:
    """Telefone informado na Demo pública: só os 4 últimos dígitos ficam no banco e nos eventos."""
    return f"+{numero[1:3]}•••••{numero[-4:]}" if numero and len(numero) > 6 else numero


async def ligar(c, rota_id: int, motivo: str, task_id: Optional[int] = None, detalhe: Optional[str] = None,
                numero: Optional[str] = None) -> LigacaoRecebedor:
    """`numero` (Demo pública) disca para esse telefone por SIP, sem plano B, e grava só a versão mascarada.

    A ligação fica marcada como `demo_publica`: abre dizendo que é uma demonstração e a fala de quem atende
    não entra em evento nem na transcrição.
    """
    r, nome_mot, empresa = consultas.contexto_rota(rota_id)
    modo = ModoLigacao.SIP if numero or c.settings.recebedor_modo == ModoLigacao.SIP else ModoLigacao.RTC
    with sessao() as s:
        lig = LigacaoRecebedor(task_id=task_id, rota_id=rota_id, motivo=motivo, modo=modo,
                               numero=mascarar(numero) if numero else r.recebedor_telefone_e164,
                               demo_publica=bool(numero), iniciada_em=c.relogio.agora())
        s.add(lig)
        s.commit()
        s.refresh(lig)
        lig.canal = sessoes.canal_recebedor(lig.id)
        if numero:
            nova_chave_demo(lig.id)
        sa = SessaoAgente(rota_id=rota_id, papel=Papel.RECEBEDOR, ligacao_id=lig.id, canal=lig.canal,
                          llm_mode="custom", criada_em=c.relogio.agora())
        s.add(sa)
        s.commit()
        s.refresh(sa)
        lig.sessao_id = sa.id
        s.add(lig)
        s.commit()
        s.refresh(lig)

    e = consultas.estadia_aberta(rota_id)
    parado = None
    if e:
        from ..dominio.estadia import falar_horas

        parado = falar_horas(consultas.resumo_estadia(c, e).horas_paradas)
    try:
        prompt, abertura = prompts.recebedor(r, nome_mot, empresa, motivo, parado, detalhe)
        if numero:
            prompt, abertura = prompts.demo_publica(prompt, abertura)
        termos = [r.recebedor_empresa, r.placa, empresa, "doca", "previsão"]
        sa = await sessoes._iniciar(c, sa, prompt, abertura, termos)
        sip_identity = f"sip-recebedor-{lig.id}"
        try:
            agent_id = await discador(c, modo).ligar(lig.canal, numero or lig.numero, sip_identity)
        except Exception as e_sip:
            if modo != ModoLigacao.SIP or numero:
                raise
            c.eventos.registrar(TipoEvento.FALLBACK_PLANO_B, f"Ligação telefônica falhou ({e_sip}); seguindo pela sala LiveKit.",
                                rota_id, ligacao_id=lig.id)
            modo = ModoLigacao.RTC
            agent_id = await discador(c, modo).ligar(lig.canal, lig.numero, sessoes.identidade_usuario(sa))
    except Exception as e_fim:
        _atualizar(LigacaoRecebedor, lig.id, status=StatusLigacao.FALHOU, erro=str(e_fim)[:500], encerrada_em=c.relogio.agora())
        _atualizar(SessaoAgente, sa.id, status=StatusSessao.FALHOU, erro=str(e_fim)[:500])
        c.eventos.registrar(TipoEvento.LIGACAO_FALHOU, f"Falha ao ligar para o recebedor: {e_fim}", rota_id, ligacao_id=lig.id)
        raise

    lig = _atualizar(LigacaoRecebedor, lig.id, agent_id=agent_id, status=StatusLigacao.EM_ANDAMENTO, modo=modo)
    extra = {}
    if modo == ModoLigacao.RTC:
        from ..integracoes.tunel import url_publica
        extra["pagina_recebedor"] = f"{url_publica(c.settings)}/recebedor?ligacao={lig.id}"
    c.eventos.registrar(
        TipoEvento.LIGACAO_RECEBEDOR,
        f"Agente ligando para {r.recebedor_nome} ({r.recebedor_empresa}) em {lig.numero} "
        f"[{'telefone' if modo == ModoLigacao.SIP else 'canal RTC, plano B'}].",
        rota_id, ligacao_id=lig.id, modo=modo, motivo=motivo, canal=lig.canal, **extra,
    )
    if motivo in ("aproximacao", "atraso"):  # ReceiverNotified: condição para a estadia (decisão do TJMT)
        texto = ("Recebedor avisado do atraso" + (f": {detalhe}" if detalhe else "") if motivo == "atraso"
                 else "Recebedor avisado antes da chegada") + f" (previsão {int(r.eta_min or 0)} min)."
        c.eventos.registrar(TipoEvento.AVISO_RECEBEDOR, texto, rota_id, ligacao_id=lig.id, eta_min=r.eta_min,
                            motivo=motivo, detalhe=detalhe)
    c.em_segundo_plano(f"vigia-lig-{lig.id}", _vigiar(c, lig.id))
    return lig


async def _vigiar(c, ligacao_id: int) -> None:
    """Acompanha a ligação; sem resposta até o timeout, registra a tentativa como prova."""
    decorrido = 0.0
    passo = c.settings.ligacao_poll_s
    while decorrido < c.settings.ligacao_timeout_s:
        await asyncio.sleep(passo)
        decorrido += passo
        with sessao() as s:
            lig = s.get(LigacaoRecebedor, ligacao_id)
        if lig.status != StatusLigacao.EM_ANDAMENTO:
            return
        try:
            identity = f"sip-recebedor-{lig.id}" if lig.modo == ModoLigacao.SIP else f"recebedor-{lig.id}"
            estado = await discador(c, lig.modo).estado(lig.canal, identity)
        except Exception:  # noqa: BLE001
            estado = None
        if estado == "answered" and not lig.atendida:
            _atualizar(LigacaoRecebedor, ligacao_id, atendida=True)
        if estado == "hangup":
            break
        if estado is None and lig.modo == ModoLigacao.SIP and lig.atendida:
            break
    await _fechar(c, ligacao_id)


async def _fechar(c, ligacao_id: int) -> None:
    """Fecha a ligação que ainda está em andamento: com fala do recebedor, registra a resposta; sem, a tentativa."""
    with sessao() as s:
        lig = s.get(LigacaoRecebedor, ligacao_id)
    if lig.status != StatusLigacao.EM_ANDAMENTO:
        esquecer_fala_demo(ligacao_id)
        return
    dito = transcricao_recebedor(ligacao_id).strip()
    if dito and lig.sessao_id:
        # O recebedor falou, mas o modelo de voz não chamou registrar_resposta_recebedor antes de desligar
        # (o GPT-Live às vezes só responde "vou avisar o motorista"). A resposta não se perde: doca e
        # previsão saem da transcrição pela regra da contingência, e o resumo é o que ele disse.
        # Só vira "respondida" se houver resposta de fato: "alô, tchau" não é doca, previsão nem recusa.
        from ..dominio import contingencia

        doca, previsao, nao_recebe = contingencia.extrair_doca_previsao(dito)
        if doca or previsao or nao_recebe:
            # Demo pública: o resumo sai só dos campos extraídos; a frase de quem atendeu não é gravada.
            resumo = resumo_sem_fala(previsao, doca, None) if lig.demo_publica else dito
            await registrar_resposta(c, lig.sessao_id, previsao, doca, None, resumo,
                                     recebe_hoje=False if nao_recebe else None)
            return
    esquecer_fala_demo(ligacao_id)
    lig = _atualizar(LigacaoRecebedor, ligacao_id, status=StatusLigacao.NAO_ATENDIDA, encerrada_em=c.relogio.agora())
    if dito:
        texto_cco = (f"Recebedor atendeu a ligação das {lig.iniciada_em:%H:%M} UTC para {lig.numero}, mas não deu doca, "
                     "previsão nem recusa. Tentativa registrada como prova.")
        texto_motorista = "O recebimento atendeu, mas não passou doca nem previsão. Deixei registrado, e o CCO tá sabendo."
    else:
        texto_cco = (f"Recebedor não respondeu à ligação das {lig.iniciada_em:%H:%M} UTC para {lig.numero}. "
                     "Tentativa registrada como prova.")
        texto_motorista = "O recebimento não atendeu. Deixei a tentativa registrada como prova pra estadia, e o CCO tá sabendo."
    c.eventos.registrar(TipoEvento.LIGACAO_NAO_ATENDIDA, texto_cco, lig.rota_id, ligacao_id=ligacao_id, atendida=lig.atendida)
    await sessoes.VozLiveKit(c).falar_motorista(lig.rota_id, texto_motorista)
    if lig.sessao_id:
        await sessoes.encerrar(c, lig.sessao_id)


def _frase_motorista(previsao: Optional[str], doca: Optional[str], motivo: Optional[str], resumo: str) -> str:
    partes = []
    if doca:
        partes.append(str(doca) if str(doca).lower().startswith("doca") else f"a doca {doca}")
    if previsao:
        partes.append(f"libera {previsao}" if partes else f"a previsão é {previsao}")
    frase = " ".join(partes) if partes else resumo.rstrip(".")
    texto = f"Falei com o recebimento. Disseram que {frase}."
    if motivo:
        texto += f" Motivo: {motivo}."
    return texto


# Fala de quem atende a ligação da Demo pública: fica só na memória do processo, por no máximo
# `VIDA_FALA_DEMO_S`, para a regra achar doca e previsão. Nunca vai para o banco nem para evento gravado.
# Quem pediu a ligação vê as próprias palavras na tela por um canal do stream que não é gravado e só é
# entregue a quem apresenta a chave devolvida por POST /demo/ligar (`CANAL_FALA_DEMO`, api/cco.py).
CANAL_FALA_DEMO = "fala_demo"
VIDA_FALA_DEMO_S = 600
_MAX_LIGACOES_DEMO_EM_MEMORIA = 32
_falas_demo: dict[int, tuple[float, list[str]]] = {}
_chaves_demo: dict[int, tuple[float, str]] = {}


def _podar(guardado: dict, mantem: Optional[int] = None) -> None:
    agora = time.monotonic()
    for chave in [k for k, (criado, _) in guardado.items() if agora - criado > VIDA_FALA_DEMO_S and k != mantem]:
        guardado.pop(chave, None)
    while len(guardado) >= _MAX_LIGACOES_DEMO_EM_MEMORIA and mantem not in guardado:
        guardado.pop(next(iter(guardado)))


def lembrar_fala_demo(ligacao_id: int, texto: str) -> None:
    _podar(_falas_demo, ligacao_id)
    _falas_demo.setdefault(ligacao_id, (time.monotonic(), []))[1].append(texto[:500])


def esquecer_fala_demo(ligacao_id: Optional[int]) -> None:
    _falas_demo.pop(ligacao_id, None)


def nova_chave_demo(ligacao_id: int) -> str:
    """Segredo de uma ligação da demo: quem o apresenta no stream recebe a fala de quem atendeu, ao vivo."""
    _podar(_chaves_demo, ligacao_id)
    _chaves_demo[ligacao_id] = (time.monotonic(), secrets.token_urlsafe(18))
    return _chaves_demo[ligacao_id][1]


def chave_demo(ligacao_id: Optional[int]) -> Optional[str]:
    guardada = _chaves_demo.get(ligacao_id)
    return guardada[1] if guardada and time.monotonic() - guardada[0] <= VIDA_FALA_DEMO_S else None


def da_demo_publica(ligacao_id: Optional[int]) -> bool:
    if not ligacao_id:
        return False
    with sessao() as s:
        lig = s.get(LigacaoRecebedor, ligacao_id)
    return bool(lig and lig.demo_publica)


def resumo_sem_fala(previsao: Optional[str], doca: Optional[str], motivo: Optional[str]) -> str:
    """Resumo da resposta na Demo pública: só os campos que o agente extraiu, nunca a frase de quem atendeu."""
    partes = []
    if doca:
        partes.append(str(doca) if str(doca).lower().startswith("doca") else f"doca {doca}")
    if previsao:
        partes.append(f"previsão {previsao}")
    if motivo:
        partes.append(f"motivo: {motivo}")
    return ", ".join(partes) if partes else "resposta ouvida na demonstração"


def transcricao_recebedor(ligacao_id: Optional[int]) -> str:
    """Tudo o que o recebedor disse nesta ligação, numa frase só — para extrair doca/previsão por
    regra quando o LLM chama registrar_resposta_recebedor sem preencher os campos (ver ferramentas.py)."""
    if not ligacao_id:
        return ""
    if ligacao_id in _falas_demo:
        return " ".join(_falas_demo[ligacao_id][1])
    with sessao() as s:
        lig = s.get(LigacaoRecebedor, ligacao_id)
    if not lig or not lig.transcricao:
        return ""
    return " ".join(e.get("texto", "") for e in lig.transcricao if e.get("quem") == "recebedor")


def regra_nao_recebe(rota_id: int) -> str:
    from sqlmodel import select

    from ..infra.models import RegraEscalonamento, Rota

    with sessao() as s:
        r = s.get(Rota, rota_id)
        regra = s.exec(select(RegraEscalonamento).where(RegraEscalonamento.empresa_id == r.empresa_id)).first()
    return regra.acao_nao_recebe if regra else "Aguardar orientação do CCO."


async def registrar_resposta(c, sessao_id: int, previsao: Optional[str], doca: Optional[str],
                             motivo: Optional[str], resumo: str, recebe_hoje: Optional[bool] = None) -> LigacaoRecebedor:
    with sessao() as s:
        sa = s.get(SessaoAgente, sessao_id)
        lig = s.get(LigacaoRecebedor, sa.ligacao_id)
        lig.atendida = True
        lig.status = StatusLigacao.RESPONDIDA
        lig.previsao, lig.doca, lig.motivo_espera, lig.resposta_resumo = previsao, doca, motivo, resumo
        lig.enviada_cco_em = c.relogio.agora()
        lig.encerrada_em = c.relogio.agora()
        s.add(lig)
        if lig.task_id:
            t = s.get(TaskCCO, lig.task_id)
            t.resposta_recebedor = resumo
            s.add(t)
        s.commit()
        s.refresh(lig)
    esquecer_fala_demo(lig.id)
    c.eventos.registrar(TipoEvento.RESPOSTA_RECEBEDOR, f"Recebedor respondeu: {resumo}", lig.rota_id,
                        ligacao_id=lig.id, task_id=lig.task_id, previsao=previsao, doca=doca, motivo=motivo)
    if lig.task_id:
        c.eventos.publicar("task", {"task": consultas_task(lig.task_id)}, lig.rota_id)
    if recebe_hoje is False:
        regra = regra_nao_recebe(lig.rota_id)
        c.eventos.registrar(TipoEvento.NAO_RECEBE_HOJE, f"Recebedor não recebe hoje ({previsao or resumo}). Regra: {regra}",
                            lig.rota_id, ligacao_id=lig.id, previsao=previsao, regra=regra)
        texto = f"O recebimento disse que hoje não recebe, {previsao or 'sem previsão'}. Pela regra da transportadora: {regra}"
    else:
        texto = _frase_motorista(previsao, doca, motivo, resumo)
    entregue = await sessoes.VozLiveKit(c).falar_motorista(lig.rota_id, texto, prioridade="INTERRUPT")
    if entregue:
        _atualizar(LigacaoRecebedor, lig.id, enviada_motorista_em=c.relogio.agora())
    c.em_segundo_plano(f"encerrar-lig-{lig.id}", _encerrar_depois(c, sessao_id, c.settings.encerrar_ligacao_apos_s))
    return lig


async def encerrar_por_despedida(c, sessao_id: int) -> None:
    """O agente se despediu do recebedor: a ligação cai agora, sem esperar o teto de tempo.

    Se o modelo não chamou registrar_resposta_recebedor, o que o recebedor disse vira a resposta (mesma
    regra do fim da ligação). Encerrar a sessão remove da sala o agente e o participante SIP.
    """
    with sessao() as s:
        sa = s.get(SessaoAgente, sessao_id)
    if not sa or sa.papel != Papel.RECEBEDOR:
        raise ValueError("só a ligação ao recebedor encerra pela despedida")
    if sa.ligacao_id:
        await _fechar(c, sa.ligacao_id)
    await sessoes.encerrar(c, sessao_id)


def consultas_task(task_id: int) -> dict:
    with sessao() as s:
        return s.get(TaskCCO, task_id).model_dump()


async def _encerrar_depois(c, sessao_id: int, seg: float) -> None:
    await asyncio.sleep(seg)  # dá tempo de o agente se despedir
    await sessoes.encerrar(c, sessao_id)
