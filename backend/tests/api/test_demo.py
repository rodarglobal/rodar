"""Demo pública: o visitante recebe a ligação do agente ao recebedor no próprio celular."""
import json

import pytest
from sqlmodel import select

from app.infra.db import sessao
from app.infra.models import LigacaoRecebedor

PEDIDO = {"telefone": "(11) 90000-0000", "aceite": True}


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
    assert fake_livekit.dial_requests[-1]["number"] == "+5511900000000"
    with sessao() as s:
        lig = s.exec(select(LigacaoRecebedor)).one()
    assert lig.modo == "sip" and lig.numero == "+55•••••0000"


@pytest.mark.parametrize("pedido,erro", [
    ({"telefone": "(11) 90000-0000", "aceite": False}, "confirme"),
    ({"telefone": "(31) 3157-0000", "aceite": True}, "celular brasileiro"),
    ({"telefone": "+1 415 555 0100", "aceite": True}, "celular brasileiro"),
])
async def test_recusa_sem_aceite_ou_fora_de_celular_br(client, demo, pedido, erro):
    r = await client.post("/demo/ligar", json=pedido)
    assert r.status_code == 422 and erro in r.json()["detail"]


async def test_mesmo_numero_so_uma_vez_na_janela(client, demo):
    assert (await client.post("/demo/ligar", json=PEDIDO)).status_code == 200
    again = await client.post("/demo/ligar", json={"telefone": "+55 11 90000-0000", "aceite": True})
    assert again.status_code == 429 and "há pouco" in again.json()["detail"]


async def test_teto_por_ip(client, demo):
    demo.demo_ligacoes_por_ip = 2
    for final in ("0001", "0002"):
        assert (await client.post("/demo/ligar", json={"telefone": f"11 90000-{final}", "aceite": True})).status_code == 200
    r = await client.post("/demo/ligar", json={"telefone": "11 90000-0003", "aceite": True})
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


async def test_tour_abre_sala_propria_com_o_agente_no_modo_guia(client, container):
    import json

    import jwt
    s = container.settings
    s.livekit_agent_name = "avisai"
    r = await client.post("/demo/tour", json={"idioma": "en"})
    assert r.status_code == 200, r.text
    corpo = r.json()
    assert corpo["sala"].startswith("rodar-tour-") and corpo["url"] == s.livekit_url
    claims = jwt.decode(corpo["token"], s.livekit_api_secret, algorithms=["HS256"])
    assert claims["video"]["room"] == corpo["sala"] and claims["video"]["canPublishData"] is True
    despacho = claims["roomConfig"]["agents"][0]
    assert despacho["agentName"] == "avisai"
    assert json.loads(despacho["metadata"]) == {"modo": "tour", "idioma": "en"}
    # Cada tour é uma sala nova: um visitante não cai na conversa de outro.
    assert (await client.post("/demo/tour", json={})).json()["sala"] != corpo["sala"]


async def test_tour_sem_agente_configurado_nao_abre(client, container):
    container.settings.livekit_agent_name = ""
    assert (await client.post("/demo/tour", json={})).status_code == 503


async def test_tour_tem_teto_por_ip_e_recusa_idioma_desconhecido(client, container):
    container.settings.livekit_agent_name = "avisai"
    container.settings.demo_tours_por_ip = 1
    assert (await client.post("/demo/tour", json={"idioma": "pt-BR"})).status_code == 200
    assert (await client.post("/demo/tour", json={})).status_code == 429
    assert (await client.post("/demo/tour", json={"idioma": "fr"})).status_code == 422


# ---------------------------------------------------------------- blindagem da demo pública
def _de(visitante: str, forjado: str = "198.51.100.77") -> dict:
    """Cabeçalho como chega na AWS: o que o cliente mandou, depois o CloudFront (visitante) e o ALB (borda)."""
    return {"X-Forwarded-For": f"{forjado}, {visitante}, 130.176.0.1"}


def test_ip_do_visitante_vem_do_fim_do_cabecalho_e_nao_do_que_o_cliente_mandou():
    from types import SimpleNamespace

    from app.infra.settings import Settings
    from app.servicos import uso_demo

    def pedido(xff=None, peer="10.0.0.5"):
        return SimpleNamespace(headers={"x-forwarded-for": xff} if xff else {}, client=SimpleNamespace(host=peer))

    s = Settings(proxies_confiaveis=2)
    assert uso_demo.ip_do_visitante(pedido("1.1.1.1, 203.0.113.9, 130.176.0.1"), s) == "203.0.113.9"
    assert uso_demo.ip_do_visitante(pedido("203.0.113.9, 130.176.0.1"), s) == "203.0.113.9"
    # Pedido que não passou pela borda inteira: vale o valor mais antigo que existir, ou o par da conexão.
    assert uso_demo.ip_do_visitante(pedido("203.0.113.9"), s) == "203.0.113.9"
    assert uso_demo.ip_do_visitante(pedido(), s) == "10.0.0.5"
    # IPv6: o mesmo assinante troca de endereço dentro do /64.
    a = uso_demo.ip_do_visitante(pedido("2001:db8:1:2:aaaa::1, 130.176.0.1"), s)
    b = uso_demo.ip_do_visitante(pedido("2001:db8:1:2:bbbb::9, 130.176.0.1"), s)
    assert a == b == "2001:db8:1:2::"
    # Sem proxy nosso na frente, o cabeçalho inteiro é do cliente e não vale nada.
    assert uso_demo.ip_do_visitante(pedido("1.1.1.1, 2.2.2.2"), Settings(proxies_confiaveis=0)) == "10.0.0.5"


async def test_forjar_o_primeiro_ip_do_cabecalho_nao_fura_o_teto_por_visitante(client, demo):
    demo.demo_ligacoes_por_ip = 1
    primeira = await client.post("/demo/ligar", json={"telefone": "31 99157-0001", "aceite": True},
                                 headers=_de("203.0.113.9", forjado="1.1.1.1"))
    assert primeira.status_code == 200, primeira.text
    segunda = await client.post("/demo/ligar", json={"telefone": "31 99157-0002", "aceite": True},
                                headers=_de("203.0.113.9", forjado="2.2.2.2"))
    assert segunda.status_code == 429


async def test_tetos_da_ligacao_sobrevivem_a_reinicio_e_ao_reset_da_rota(client, demo):
    from app.infra.auth import limite_chamadas
    from app.infra.models import UsoDemo

    assert (await client.post("/demo/ligar", json=PEDIDO)).status_code == 200
    limite_chamadas.limpar()  # o que um reinício do servidor fazia com os tetos em memória
    assert (await client.post("/demo/sessao")).status_code == 200  # reinicia a rota: apaga as ligações dela
    with sessao() as s:
        assert s.exec(select(LigacaoRecebedor)).all() == []
        usos = s.exec(select(UsoDemo).where(UsoDemo.tipo == "ligacao")).all()
    again = await client.post("/demo/ligar", json=PEDIDO)
    assert again.status_code == 429 and "há pouco" in again.json()["detail"]
    # O livro não guarda IP nem telefone: só o hash do visitante e o número mascarado.
    assert len(usos) == 1 and usos[0].alvo == "+55•••••0000" and "127.0.0.1" not in usos[0].visitante


async def test_teto_global_de_ligacoes_por_hora_soma_todos_os_visitantes(client, demo, relogio):
    demo.demo_ligacoes_por_hora = 2
    for n in (1, 2):
        r = await client.post("/demo/ligar", json={"telefone": f"31 99157-000{n}", "aceite": True},
                              headers=_de(f"203.0.113.{n}"))
        assert r.status_code == 200, r.text
    barrada = await client.post("/demo/ligar", json={"telefone": "31 99157-0003", "aceite": True},
                                headers=_de("203.0.113.3"))
    assert barrada.status_code == 429 and "por hora" in barrada.json()["detail"]
    relogio.avancar(hours=1)
    liberada = await client.post("/demo/ligar", json={"telefone": "31 99157-0003", "aceite": True},
                                 headers=_de("203.0.113.3"))
    assert liberada.status_code == 200, liberada.text


async def test_tours_simultaneos_tem_teto_global(client, container, relogio):
    s = container.settings
    s.livekit_agent_name = "avisai"
    s.demo_tours_simultaneos = 2
    for n in (1, 2):
        assert (await client.post("/demo/tour", json={}, headers=_de(f"203.0.113.{n}"))).status_code == 200
    cheio = await client.post("/demo/tour", json={}, headers=_de("203.0.113.3"))
    assert cheio.status_code == 429 and "ao mesmo tempo" in cheio.json()["detail"]
    relogio.avancar(seconds=s.demo_tour_max_s)  # os tours abertos já terminaram
    assert (await client.post("/demo/tour", json={}, headers=_de("203.0.113.3"))).status_code == 200


async def test_sessao_ao_vivo_nao_reinicia_a_rota_enquanto_outro_visitante_usa(client, demo, relogio):
    de_a = await client.post("/demo/sessao", headers=_de("203.0.113.1"))
    assert de_a.status_code == 200, de_a.text
    de_b = await client.post("/demo/sessao", headers=_de("203.0.113.2"))
    assert de_b.status_code == 429 and "em uso" in de_b.json()["detail"]
    # Quem abriu pode recomeçar a própria demonstração.
    de_novo = await client.post("/demo/sessao", headers=_de("203.0.113.1"))
    assert de_novo.status_code == 200, de_novo.text
    # Sessão encerrada libera a rota na hora; sessão esquecida aberta libera depois da reserva.
    assert (await client.delete(f"/demo/sessao/{de_novo.json()['id']}")).status_code == 200
    de_b = await client.post("/demo/sessao", headers=_de("203.0.113.2"))
    assert de_b.status_code == 200, de_b.text
    assert (await client.post("/demo/sessao", headers=_de("203.0.113.3"))).status_code == 429
    relogio.avancar(seconds=demo.demo_sessao_reserva_s)
    assert (await client.post("/demo/sessao", headers=_de("203.0.113.3"))).status_code == 200


async def test_ligacao_da_demo_se_apresenta_e_nao_grava_a_fala_de_quem_atende(client, demo, container, fake_livekit):
    from app.dominio.enums import TipoEvento
    from app.infra.models import Evento, SessaoAgente
    from app.servicos import conversa, ligacoes

    r = await client.post("/demo/ligar", json=PEDIDO)
    assert r.status_code == 200, r.text
    despacho = fake_livekit.dispatches[-1]["metadata"]
    assert despacho["greeting"].startswith("Olá! Esta é uma ligação de demonstração da RODAR")
    assert "encerre na hora" in despacho["instructions"]

    with sessao() as s:
        lig = s.get(LigacaoRecebedor, r.json()["ligacao_id"])
        sa = s.get(SessaoAgente, lig.sessao_id)
    assert lig.demo_publica is True
    dito = "Aqui é o João Pereira, pode mandar na doca 4 às 15h"
    conversa.registrar_turno(container, sa, "user", dito)
    resultado = await conversa.executar_ferramenta(container, sa, "registrar_resposta_recebedor",
                                                   {"resumo": "João Pereira pediu a doca 4 às 15h"}, dito)
    assert resultado["ok"] is True

    with sessao() as s:
        lig = s.get(LigacaoRecebedor, lig.id)
        eventos = s.exec(select(Evento).where(Evento.rota_id == lig.rota_id)).all()
    gravado = " ".join([e.mensagem for e in eventos] + [linha["texto"] for linha in lig.transcricao]
                       + [lig.resposta_resumo or ""])
    assert "João" not in gravado and "Pereira" not in gravado
    falas = [e for e in eventos if e.tipo == TipoEvento.FALA_RECEBEDOR]
    assert [e.mensagem for e in falas] == [conversa.FALA_DEMO_OMITIDA] and falas[0].dados["omitida"] is True
    # A doca e o horário continuam saindo da fala, que ficou só na memória enquanto a ligação durava.
    assert lig.atendida and lig.doca == "4" and lig.previsao and "doca 4" in lig.resposta_resumo
    assert lig.id not in ligacoes._falas_demo


async def test_ligacao_fora_da_demo_continua_gravando_a_resposta_do_recebedor(client, container, rota_id):
    from app.dominio.enums import TipoEvento
    from app.infra.models import Evento, SessaoAgente
    from app.servicos import conversa, ligacoes

    lig = await ligacoes.ligar(container, rota_id, "aproximacao")
    with sessao() as s:
        sa = s.get(SessaoAgente, lig.sessao_id)
    assert lig.demo_publica is False
    conversa.registrar_turno(container, sa, "user", "Pode mandar na doca 4 às 15h")
    with sessao() as s:
        falas = [e.mensagem for e in s.exec(select(Evento).where(Evento.tipo == TipoEvento.FALA_RECEBEDOR)).all()]
    assert falas == ["Pode mandar na doca 4 às 15h"]


async def test_health_diz_se_a_ligacao_telefonica_esta_configurada(client, container):
    corpo = (await client.get("/health")).json()
    assert corpo["sip_configurado"] is False and corpo["demo_ligacao"] is False
    container.settings.livekit_sip_trunk_id = "ST_teste"
    corpo = (await client.get("/health")).json()
    assert corpo["sip_configurado"] is True and corpo["demo_ligacao"] is True


async def test_ligacao_da_demo_que_cai_na_despedida_tambem_nao_grava_a_fala(client, demo, container):
    """O modelo de voz às vezes desliga sem chamar a ferramenta: a resposta sai da fala guardada na memória,
    e o resumo gravado continua só com os campos extraídos."""
    from app.infra.models import Evento, SessaoAgente
    from app.servicos import conversa, ligacoes

    r = await client.post("/demo/ligar", json=PEDIDO)
    assert r.status_code == 200, r.text
    with sessao() as s:
        lig = s.get(LigacaoRecebedor, r.json()["ligacao_id"])
        sa = s.get(SessaoAgente, lig.sessao_id)
    conversa.registrar_turno(container, sa, "user", "Aqui é o João Pereira, pode mandar na doca 4 às 15h")
    await ligacoes.encerrar_por_despedida(container, sa.id)

    with sessao() as s:
        lig = s.get(LigacaoRecebedor, lig.id)
        eventos = s.exec(select(Evento).where(Evento.rota_id == lig.rota_id)).all()
    gravado = " ".join([e.mensagem for e in eventos] + [linha["texto"] for linha in lig.transcricao]
                       + [lig.resposta_resumo or ""])
    assert "João" not in gravado and "Pereira" not in gravado
    assert lig.status == "respondida" and lig.doca == "4" and "doca 4" in lig.resposta_resumo
    assert lig.id not in ligacoes._falas_demo


async def test_so_quem_pediu_a_ligacao_recebe_a_fala_ao_vivo_e_ela_nao_e_gravada(client, demo, container):
    """A tela de quem pediu a ligação mostra o que foi dito ao telefone; ninguém mais lê, e nada fica no banco."""
    from app.api import cco
    from app.infra.models import Evento, SessaoAgente
    from app.servicos import conversa, ligacoes

    r = await client.post("/demo/ligar", json=PEDIDO)
    chave = r.json()["chave"]
    assert r.status_code == 200 and len(chave) >= 20
    with sessao() as s:
        lig = s.get(LigacaoRecebedor, r.json()["ligacao_id"])
        sa = s.get(SessaoAgente, lig.sessao_id)

    assinatura = container.eventos.assinar(lig.rota_id)
    conversa.registrar_turno(container, sa, "user", "Pode mandar na doca 4")
    conversa.registrar_turno(container, sa, "user", "às 15h")
    publicados = []
    while not assinatura.fila.empty():
        publicados.append(assinatura.fila.get_nowait())
    container.eventos.cancelar(assinatura)
    ao_vivo = [json.loads(msg) for canal, msg in publicados if canal == ligacoes.CANAL_FALA_DEMO]
    assert [d["texto"] for d in ao_vivo] == ["Pode mandar na doca 4", "às 15h"] and ao_vivo[0]["chave"] == chave
    # A marca gravada de que alguém respondeu entra uma vez só, sem as palavras.
    gravados = [json.loads(msg) for canal, msg in publicados if canal == "evento"]
    assert [e["mensagem"] for e in gravados] == [conversa.FALA_DEMO_OMITIDA]
    with sessao() as s:
        tudo = " ".join(e.mensagem for e in s.exec(select(Evento)).all())
        tudo += " ".join(linha["texto"] for linha in s.get(LigacaoRecebedor, lig.id).transcricao)
    assert "doca 4" not in tudo and "15h" not in tudo

    # O stream só entrega o canal a quem apresenta a chave da ligação, e nunca devolve a chave.
    class _Pedido:
        async def is_disconnected(self):
            return False

    async def primeiro_da_demo(chave_do_pedido):
        resposta = await cco.stream(_Pedido(), rota_id=lig.rota_id, chave=chave_do_pedido, ct=container)
        gerador = resposta.body_iterator
        await gerador.__anext__()  # snapshot
        conversa.registrar_turno(container, sa, "user", "pode vir")
        container.eventos.publicar("fim", {"rota_id": lig.rota_id}, lig.rota_id)
        vistos = []
        async for pedaco in gerador:
            vistos.append(pedaco)
            if pedaco.startswith("event: fim"):
                break
        await gerador.aclose()
        return [p for p in vistos if p.startswith(f"event: {ligacoes.CANAL_FALA_DEMO}")]

    assert await primeiro_da_demo(None) == [] and await primeiro_da_demo("chave-errada") == []
    com_chave = await primeiro_da_demo(chave)
    assert len(com_chave) == 1 and "pode vir" in com_chave[0] and chave not in com_chave[0]
