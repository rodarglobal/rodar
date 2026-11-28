"""Demo pública: o visitante recebe a ligação do agente ao recebedor no próprio celular."""
import pytest
from sqlmodel import select

from app.infra.db import sessao
from app.infra.models import LigacaoRecebedor

PEDIDO = {"telefone": "(31) 99157-0000", "aceite": True}


@pytest.fixture
def demo(container, rota_id):
    container.settings.livekit_sip_trunk_id = "ST_teste"
    container.settings.demo_rota_id = rota_id
    yield container.settings
    container.settings.livekit_sip_trunk_id = ""


async def test_liga_para_o_celular_informado_e_guarda_so_o_numero_mascarado(client, demo, fake_livekit):
    r = await client.post("/demo/ligar", json=PEDIDO)
    assert r.status_code == 200, r.text
    assert r.json()["numero"] == "+55•••••0000"
    assert fake_livekit.dial_requests[-1]["number"] == "+5531991570000"
    with sessao() as s:
        lig = s.exec(select(LigacaoRecebedor)).one()
    assert lig.modo == "sip" and lig.numero == "+55•••••0000"


@pytest.mark.parametrize("pedido,erro", [
    ({"telefone": "(31) 99157-0000", "aceite": False}, "confirme"),
    ({"telefone": "(31) 3157-0000", "aceite": True}, "celular brasileiro"),
    ({"telefone": "+1 415 555 0100", "aceite": True}, "celular brasileiro"),
])
async def test_recusa_sem_aceite_ou_fora_de_celular_br(client, demo, pedido, erro):
    r = await client.post("/demo/ligar", json=pedido)
    assert r.status_code == 422 and erro in r.json()["detail"]


async def test_mesmo_numero_so_uma_vez_na_janela(client, demo):
    assert (await client.post("/demo/ligar", json=PEDIDO)).status_code == 200
    again = await client.post("/demo/ligar", json={"telefone": "+55 31 99157-0000", "aceite": True})
    assert again.status_code == 429 and "há pouco" in again.json()["detail"]


async def test_teto_por_ip(client, demo):
    demo.demo_ligacoes_por_ip = 2
    for final in ("0001", "0002"):
        assert (await client.post("/demo/ligar", json={"telefone": f"31 99157-{final}", "aceite": True})).status_code == 200
    r = await client.post("/demo/ligar", json={"telefone": "31 99157-0003", "aceite": True})
    assert r.status_code == 429


async def test_sem_trunk_sip_nao_liga(client, container, rota_id):
    container.settings.demo_rota_id = rota_id
    r = await client.post("/demo/ligar", json=PEDIDO)
    assert r.status_code == 503


async def test_sessao_da_demo_reinicia_a_rota_e_abre_sessao_de_motorista(client, demo, fake_livekit):
    from app.servicos import consultas
    r = await client.post("/demo/sessao")
    assert r.status_code == 200, r.text
    corpo = r.json()
    assert corpo["rota_id"] == demo.demo_rota_id and corpo["papel"] == "motorista" and corpo["token"]
    assert consultas.rota(demo.demo_rota_id).status == "planejada"
    assert fake_livekit.dispatches[-1]["metadata"]["role"] == "motorista"

    fim = await client.delete(f"/demo/sessao/{corpo['id']}")
    assert fim.status_code == 200 and fim.json()["status"] == "encerrada"


async def test_demo_nao_encerra_sessao_de_outra_rota(client, demo, container, rota_id):
    from app.servicos import sessoes
    outra = await sessoes.iniciar_motorista(container, rota_id)
    demo.demo_rota_id = 999
    assert (await client.delete(f"/demo/sessao/{outra.id}")).status_code == 404
