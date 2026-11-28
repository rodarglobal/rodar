"""O gateway LiveKit monta as requisições com os tipos que a livekit-api instalada expõe.

Regressão: `remove()` usava `api.RemoveParticipantRequest`, que não existe na livekit-api 1.x.
A remoção falhava em silêncio (só um warning) e o agente de uma sessão encerrada continuava
na sala do motorista, respondendo com a sessão vencida (404 em /v1/voice/tool)."""

import asyncio

from livekit import api

from app.infra.settings import Settings
from app.integracoes import livekit as gateway_mod


class _RoomService:
    def __init__(self):
        self.removidos = []

    async def remove_participant(self, req):
        self.removidos.append(req)


class _Cliente:
    def __init__(self):
        self.room = _RoomService()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


def test_remove_usa_room_participant_identity(monkeypatch):
    cliente = _Cliente()
    gw = gateway_mod.LiveKitGateway(Settings())
    monkeypatch.setattr(gw, "_client", lambda: cliente)

    asyncio.run(gw.remove("rodar-rota-2", "rodar-agente-47"))

    (req,) = cliente.room.removidos
    assert isinstance(req, api.RoomParticipantIdentity)
    assert (req.room, req.identity) == ("rodar-rota-2", "rodar-agente-47")
