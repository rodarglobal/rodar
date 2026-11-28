"""A ligação PSTN só conta como feita quando o Twilio diz que tocou ou foi atendida.

Achado no teste com celular real: com o número do operador sem o 9, o POST devolvia 201, a chamada
falhava logo depois e o backend registrava "Chamada PSTN iniciada"; o fallback RTC nunca entrava."""
import pytest

from app.integracoes.twilio import ResultadoTwilio
from app.servicos import chamadas_agente
from tests.helpers import esperar, eventos


class FakeTwilio:
    def __init__(self, *statuses: str):
        self.statuses = list(statuses)
        self.ligacoes: list[str] = []

    async def ligar(self, destino: str, motivo: str) -> ResultadoTwilio:
        self.ligacoes.append(destino)
        return ResultadoTwilio(True, "chamada PSTN iniciada", "CA123")

    async def status(self, sid: str):
        return self.statuses.pop(0) if len(self.statuses) > 1 else self.statuses[0]


@pytest.fixture
def twilio(container):
    s = container.settings
    s.twilio_account_sid, s.twilio_auth_token, s.twilio_from_number = "AC1", "tok", "+15550000000"
    s.twilio_operator_phone_e164 = "+5531999990000"
    s.twilio_confirmacao_s, s.twilio_intervalo_s, s.twilio_acompanhar_s = 0.3, 0.02, 2

    def usar(*statuses: str) -> FakeTwilio:
        container.twilio = FakeTwilio(*statuses)
        return container.twilio

    yield usar
    container.twilio = None


async def test_falha_logo_apos_o_201_cai_no_fallback_rtc(container, rota_id, twilio, fake_livekit):
    twilio("queued", "failed")
    chamada = await chamadas_agente.ligar(container, rota_id, "operador", "Task sem confirmação")
    assert chamada.status == "livekit_tocando"
    assert chamada.twilio_sid == "CA123"
    assert "número inválido" in chamada.twilio_resultado
    assert any(e.tipo == "chamada_twilio_falhou" for e in eventos())
    assert not any("Chamada PSTN tocando" in str(e.dados) for e in eventos("decisao_agente"))


async def test_tocando_e_atendida_fecha_a_cascata(container, rota_id, twilio, fake_livekit):
    twilio("ringing", "ringing", "in-progress")
    chamada = await chamadas_agente.ligar(container, rota_id, "operador", "Task sem confirmação")
    assert chamada.status == "twilio_atendida"
    await esperar(lambda: chamadas_agente.obter(chamada.id).status == "atendida")
    final = chamadas_agente.obter(chamada.id)
    assert final.atendida_em and final.twilio_resultado == "atendida no telefone"
    assert not any(e.tipo == "chamada_twilio_falhou" for e in eventos())


async def test_ninguem_atende_cai_no_fallback_rtc(container, rota_id, twilio, fake_livekit):
    twilio("ringing", "ringing", "no-answer")
    chamada = await chamadas_agente.ligar(container, rota_id, "operador", "Task sem confirmação")
    assert chamada.status == "twilio_atendida"
    await esperar(lambda: chamadas_agente.obter(chamada.id).status == "livekit_tocando")
    assert chamadas_agente.obter(chamada.id).twilio_resultado == "Twilio: ninguém atendeu"


@pytest.fixture
def sip(container, twilio):
    container.settings.livekit_sip_trunk_id = "ST_teste"
    yield
    container.settings.livekit_sip_trunk_id = ""


async def test_com_trunk_sip_o_agente_fala_na_ligacao(container, rota_id, sip, fake_livekit):
    fake_livekit.sip_status = "active"
    chamada = await chamadas_agente.ligar(container, rota_id, "operador", "Task sem confirmação")
    assert chamada.status == "twilio_atendida"
    assert fake_livekit.dial_requests[-1] == {
        "room": chamada.livekit_room, "number": "+5531999990000", "identity": f"sip-operador-{chamada.id}"}
    assert fake_livekit.dispatches, "o agente precisa estar na sala antes do telefone"
    await esperar(lambda: chamadas_agente.obter(chamada.id).status == "atendida")


async def test_sip_sem_atender_cai_no_fallback_rtc(container, rota_id, sip, fake_livekit):
    fake_livekit.sip_status = "hangup"
    chamada = await chamadas_agente.ligar(container, rota_id, "operador", "Task sem confirmação")
    await esperar(lambda: chamadas_agente.obter(chamada.id).status == "livekit_tocando")
    assert chamadas_agente.obter(chamada.id).twilio_resultado == "SIP: ninguém atendeu a ligação do agente"


async def test_sip_que_falha_ao_discar_usa_a_voz_fixa_do_twilio(container, rota_id, sip, twilio, fake_livekit):
    fake_livekit.falhar_dial = RuntimeError("trunk recusou")
    fake = twilio("ringing")
    chamada = await chamadas_agente.ligar(container, rota_id, "operador", "Task sem confirmação")
    assert chamada.status == "twilio_atendida" and fake.ligacoes == ["+5531999990000"]
