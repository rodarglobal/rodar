"""Ligação do agente em cascata: Twilio PSTN, LiveKit RTC e escalonamento."""
import asyncio
import time
from typing import Optional

from sqlmodel import select

from ..dominio.enums import TipoEvento
from ..infra.db import sessao
from ..infra.models import ChamadaAgente, Motorista
from ..integracoes.twilio import ATENDIDA_TWILIO, FALHAS_TWILIO, ResultadoTwilio, TwilioGateway
from . import auditoria, consultas, sessoes


def listar(rota_id: Optional[int] = None, apenas_abertas: bool = False) -> list[ChamadaAgente]:
    with sessao() as s:
        query = select(ChamadaAgente).order_by(ChamadaAgente.id.desc())
        if rota_id is not None:
            query = query.where(ChamadaAgente.rota_id == rota_id)
        if apenas_abertas:
            query = query.where(ChamadaAgente.status.in_(("iniciada", "livekit_tocando")))
        return s.exec(query).all()


def obter(chamada_id: int) -> ChamadaAgente:
    with sessao() as s:
        chamada = s.get(ChamadaAgente, chamada_id)
    if not chamada:
        raise consultas.NaoEncontrado("chamada do agente não existe")
    return chamada


def _atualizar(chamada_id: int, **campos) -> ChamadaAgente:
    with sessao() as s:
        chamada = s.get(ChamadaAgente, chamada_id)
        for chave, valor in campos.items():
            setattr(chamada, chave, valor)
        s.add(chamada)
        s.commit()
        s.refresh(chamada)
        return chamada


def _numero_destino(rota_id: int, destino: str, settings) -> Optional[str]:
    if destino == "operador":
        return settings.twilio_operator_phone_e164 or None
    if destino == "supervisor":
        return settings.twilio_supervisor_phone_e164 or None
    if destino == "motorista":
        rota = consultas.rota(rota_id)
        with sessao() as s:
            motorista = s.get(Motorista, rota.motorista_id) if rota.motorista_id else None
        return motorista.telefone_e164 if motorista else None
    return None


async def _twilio(c, rota_id: int, destino: str, motivo: str) -> ResultadoTwilio:
    if not c.settings.twilio_configurada():
        return ResultadoTwilio(False, "Twilio não configurado")
    numero = _numero_destino(rota_id, destino, c.settings)
    if not numero:
        return ResultadoTwilio(False, f"Telefone de {destino} não configurado")
    return await _gateway(c).ligar(numero, motivo)


def _gateway(c):
    return getattr(c, "twilio", None) or TwilioGateway(c.settings)


_DETALHE_FALHA = {
    "failed": "a chamada falhou (número inválido ou recusado pela operadora)",
    "busy": "o número estava ocupado",
    "no-answer": "ninguém atendeu",
    "canceled": "a chamada foi cancelada",
}


def _detalhe_falha(status: str) -> str:
    return f"Twilio: {_DETALHE_FALHA.get(status, status)}"


async def _primeiro_status(c, sid: str) -> Optional[str]:
    """Espera a chamada sair da fila do Twilio: uma falha imediata (ex.: número inválido) aparece aqui."""
    gateway = _gateway(c)
    fim = time.monotonic() + c.settings.twilio_confirmacao_s
    status = await gateway.status(sid)
    while status in ("queued", "initiated") and time.monotonic() < fim:
        await asyncio.sleep(min(1.0, c.settings.twilio_intervalo_s))
        status = await gateway.status(sid)
    return status


async def ligar(c, rota_id: int, destino: str, motivo: str, iniciado_por: str = "agent") -> ChamadaAgente:
    if destino not in ("operador", "supervisor", "motorista"):
        raise ValueError("destino de ligação inválido")
    consultas.rota(rota_id)  # rota inexistente para aqui, antes de criar a chamada
    motivo = motivo.strip()
    if not motivo:
        raise ValueError("motivo da ligação é obrigatório")
    with sessao() as s:
        chamada = ChamadaAgente(rota_id=rota_id, destino=destino, motivo=motivo, iniciada_em=c.relogio.agora())
        s.add(chamada)
        s.commit()
        s.refresh(chamada)

    auditoria.decisao(
        c,
        rota_id,
        percebeu=f"É necessário ligar para {destino}: {motivo}",
        decidiu="Tentar ligação PSTN pelo Twilio.",
        executou=f"ligar({destino}, motivo)",
        resultado="Tentativa iniciada.",
        prioridade="atencao",
        chamada_id=chamada.id,
        iniciado_por=iniciado_por,
    )
    numero = _numero_destino(rota_id, destino, c.settings)
    if numero and _usa_sip(c):
        try:
            return await _ligar_sip(c, chamada, numero)
        except Exception as erro:  # noqa: BLE001  (trunk, dispatch ou rede: segue pela voz fixa do Twilio)
            auditoria.decisao(
                c,
                rota_id,
                percebeu=f"Ligação SIP com o agente falhou: {erro}",
                decidiu="Tentar a ligação PSTN do Twilio com o aviso falado.",
                executou=f"ligar({destino}, motivo)",
                resultado="Tentativa iniciada.",
                prioridade="atencao",
                chamada_id=chamada.id,
            )
    twilio = await _twilio(c, rota_id, destino, motivo)
    if twilio.ok:
        status = await _primeiro_status(c, twilio.sid)
        if status in FALHAS_TWILIO:
            chamada = _atualizar(chamada.id, twilio_sid=twilio.sid)
            return await _fallback(c, chamada, _detalhe_falha(status))
        chamada = _atualizar(
            chamada.id,
            status="twilio_atendida",
            twilio_sid=twilio.sid,
            twilio_resultado=f"chamada PSTN tocando ({status or 'status indisponível'})",
        )
        auditoria.decisao(
            c,
            rota_id,
            percebeu="Twilio configurado e destino disponível.",
            decidiu="Concluir a cascata no PSTN.",
            executou=f"Twilio Calls {twilio.sid}",
            resultado="Chamada PSTN tocando; acompanhando até alguém atender.",
            prioridade="info",
            chamada_id=chamada.id,
        )
        c.em_segundo_plano(f"twilio-{chamada.id}", acompanhar_twilio(c, chamada.id, twilio.sid))
        return chamada
    return await _fallback(c, chamada, twilio.detalhe)


def _usa_sip(c) -> bool:
    return bool(c.settings.livekit_sip_trunk_id) and c.settings.livekit_configurada()


async def _ligar_sip(c, chamada: ChamadaAgente, numero: str) -> ChamadaAgente:
    """O agente LiveKit fala na própria ligação: o telefone entra na sala do operador pelo trunk SIP."""
    sa = await sessoes.iniciar_operador(c, chamada.rota_id, chamada.id, chamada.motivo)
    identity = f"sip-operador-{chamada.id}"
    try:
        await c.livekit.dial(sa.canal, numero, identity)
    except Exception:
        await _encerrar_sessao(c, sa.id)
        raise
    chamada = _atualizar(chamada.id, status="twilio_atendida", livekit_room=sa.canal, sessao_id=sa.id,
                         twilio_resultado="ligação SIP tocando; o agente fala na chamada")
    auditoria.decisao(
        c,
        chamada.rota_id,
        percebeu="Trunk SIP configurado e destino disponível.",
        decidiu="Ligar com o agente LiveKit falando na chamada.",
        executou=f"SIP {identity} na sala {sa.canal}",
        resultado="Chamada tocando; acompanhando até alguém atender.",
        prioridade="info",
        chamada_id=chamada.id,
    )
    c.em_segundo_plano(f"sip-{chamada.id}", acompanhar_sip(c, chamada.id, sa.canal, identity))
    return chamada


async def acompanhar_sip(c, chamada_id: int, room: str, identity: str) -> None:
    """Atendeu (`sip.callStatus` active) fecha a cascata; desligou ou sumiu sem atender cai no fallback RTC."""
    inicio = time.monotonic()
    visto = False
    while time.monotonic() - inicio < c.settings.twilio_acompanhar_s:
        await asyncio.sleep(c.settings.twilio_intervalo_s)
        chamada = obter(chamada_id)
        if chamada.status != "twilio_atendida":
            return
        status = await c.livekit.sip_call_status(room, identity)
        if status == "active":
            _atualizar(chamada_id, status="atendida", atendida_em=c.relogio.agora(),
                       twilio_resultado="atendida no telefone; o agente está na chamada")
            auditoria.decisao(
                c,
                chamada.rota_id,
                percebeu="O operador atendeu a ligação SIP.",
                decidiu="O agente explica o caso na própria chamada.",
                executou=f"SIP {identity}",
                resultado="Atendida.",
                prioridade="info",
                chamada_id=chamada_id,
            )
            return
        if status is not None and status != "hangup":
            visto = True  # dialing, ringing
            continue
        if status is None and not visto and time.monotonic() - inicio < c.settings.twilio_confirmacao_s:
            continue  # o participante SIP ainda não apareceu na sala
        break
    chamada = obter(chamada_id)
    if chamada.status != "twilio_atendida":
        return
    if chamada.sessao_id:
        await _encerrar_sessao(c, chamada.sessao_id)
    await _fallback(c, chamada, "SIP: ninguém atendeu a ligação do agente")


async def _encerrar_sessao(c, sessao_id: int) -> None:
    try:
        await sessoes.encerrar(c, sessao_id)
    except Exception:  # noqa: BLE001  (a sessão já pode ter caído junto com a ligação)
        pass


async def acompanhar_twilio(c, chamada_id: int, sid: str) -> None:
    """Acompanha a chamada PSTN: atendida fecha a cascata; ocupado, sem resposta ou falha cai no fallback RTC."""
    gateway = _gateway(c)
    fim = time.monotonic() + c.settings.twilio_acompanhar_s
    while time.monotonic() < fim:
        await asyncio.sleep(c.settings.twilio_intervalo_s)
        status = await gateway.status(sid)
        chamada = obter(chamada_id)
        if chamada.status != "twilio_atendida":
            return
        if status in ATENDIDA_TWILIO:
            _atualizar(chamada_id, status="atendida", atendida_em=c.relogio.agora(),
                       twilio_resultado="atendida no telefone")
            auditoria.decisao(
                c,
                chamada.rota_id,
                percebeu="O operador atendeu a ligação PSTN.",
                decidiu="Encerrar a cascata: a central foi avisada por telefone.",
                executou=f"Twilio Calls {sid}",
                resultado="Atendida.",
                prioridade="info",
                chamada_id=chamada_id,
            )
            return
        if status in FALHAS_TWILIO:
            await _fallback(c, chamada, _detalhe_falha(status))
            return


async def _fallback(c, chamada: ChamadaAgente, detalhe: str) -> ChamadaAgente:
    """Twilio não completou a ligação: registra e toca a chamada RTC no navegador do operador."""
    rota_id, destino, motivo = chamada.rota_id, chamada.destino, chamada.motivo
    rota = consultas.rota(rota_id)
    chamada = _atualizar(chamada.id, twilio_resultado=detalhe)
    c.eventos.registrar(
        TipoEvento.CHAMADA_TWILIO_FALHOU,
        f"ligar({destino}) via Twilio falhou: {detalhe}",
        rota_id,
        chamada_id=chamada.id,
        destino=destino,
        resultado=detalhe,
        _fonte="agent",
    )
    auditoria.decisao(
        c,
        rota_id,
        percebeu=f"Twilio falhou: {detalhe}",
        decidiu="Usar o fallback LiveKit RTC para o navegador do operador.",
        executou="Criou uma chamada RTC do AvisAI.",
        resultado="Preparando o toque no operador.",
        prioridade="atencao",
        chamada_id=chamada.id,
    )
    try:
        sessao_operador = await sessoes.iniciar_operador(c, rota.id, chamada.id, motivo)
    except Exception as error:  # configuração LiveKit, rede ou dispatch também ficam visíveis
        chamada = _atualizar(chamada.id, status="falhou", erro=str(error)[:500], encerrada_em=c.relogio.agora())
        auditoria.decisao(
            c,
            rota_id,
            percebeu=f"Fallback LiveKit indisponível: {error}",
            decidiu="Escalar o caso sem uma chamada RTC ativa.",
            executou="escalar_supervisor()",
            resultado="Alerta crítico publicado para a CCO.",
            prioridade="critico",
            chamada_id=chamada.id,
        )
        c.eventos.registrar(TipoEvento.ESCALADA_SUPERVISOR, "Escalada ao supervisor: LiveKit RTC indisponível.", rota_id,
                            chamada_id=chamada.id, prioridade="critico", _fonte="agent")
        return chamada

    chamada = _atualizar(
        chamada.id,
        status="livekit_tocando",
        livekit_room=sessao_operador.canal,
        sessao_id=sessao_operador.id,
    )
    c.eventos.registrar(
        TipoEvento.CHAMADA_LIVEKIT_INICIADA,
        "Fallback LiveKit RTC iniciado; aguardando o operador por até 30 segundos.",
        rota_id,
        chamada_id=chamada.id,
        canal=sessao_operador.canal,
        _fonte="agent",
    )
    auditoria.decisao(
        c,
        rota_id,
        percebeu="Twilio não completou a ligação.",
        decidiu="Tocar a chamada no navegador /operador.",
        executou="fallback LiveKit RTC",
        resultado="Aguardando atendimento.",
        prioridade="atencao",
        chamada_id=chamada.id,
    )
    c.em_segundo_plano(f"chamada-agente-{chamada.id}", vigiar(c, chamada.id))
    return chamada


async def atender(c, chamada_id: int) -> ChamadaAgente:
    chamada = obter(chamada_id)
    if chamada.status != "livekit_tocando":
        return chamada
    chamada = _atualizar(chamada.id, status="atendida", atendida_em=c.relogio.agora())
    c.eventos.registrar(TipoEvento.CHAMADA_LIVEKIT_ATENDIDA, "Fallback LiveKit RTC atendido pelo operador.", chamada.rota_id,
                        chamada_id=chamada.id, _fonte="cco")
    auditoria.decisao(
        c,
        chamada.rota_id,
        percebeu="O operador entrou na chamada RTC.",
        decidiu="Conectar o operador ao agente.",
        executou="fallback LiveKit RTC",
        resultado="Atendida.",
        prioridade="info",
        chamada_id=chamada.id,
    )
    return chamada


async def vigiar(c, chamada_id: int) -> None:
    await asyncio.sleep(c.settings.chamada_operador_timeout_s)
    chamada = obter(chamada_id)
    if chamada.status != "livekit_tocando":
        return
    chamada = _atualizar(chamada.id, status="escalada", encerrada_em=c.relogio.agora())
    c.eventos.registrar(
        TipoEvento.CHAMADA_SEM_RESPOSTA,
        "Fallback LiveKit RTC sem resposta em 30 segundos.",
        chamada.rota_id,
        chamada_id=chamada.id,
        prioridade="critico",
        _fonte="agent",
    )
    c.eventos.registrar(
        TipoEvento.ESCALADA_SUPERVISOR,
        "escalar_supervisor(): chamada do agente sem resposta.",
        chamada.rota_id,
        chamada_id=chamada.id,
        prioridade="critico",
        _fonte="agent",
    )
    auditoria.decisao(
        c,
        chamada.rota_id,
        percebeu="O operador não respondeu ao toque RTC em 30 segundos.",
        decidiu="Escalar ao supervisor.",
        executou="escalar_supervisor()",
        resultado="Alerta crítico publicado na CCO.",
        prioridade="critico",
        chamada_id=chamada.id,
    )
    if chamada.sessao_id:
        await sessoes.encerrar(c, chamada.sessao_id)
