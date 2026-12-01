"""LiveKit worker com Gemini Live (reserva GPT-Live) e ferramentas auditadas pelo gateway RODAR."""
import asyncio
import json
import logging
import re
from typing import Any

import httpx
from livekit import agents, rtc
from livekit.agents import Agent, AgentSession, CloseReason, RunContext, function_tool, inference
from livekit.agents.llm import ChatMessage
from livekit.plugins import openai as openai_plugin  # plugins registram no import, na thread principal

from .dominio import prompts
from .infra import auth
from .infra.settings import Settings
from .servicos import ferramentas

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("rodar.voice_agent")
settings = Settings()
server = agents.AgentServer(initialize_process_timeout=settings.voz_init_processo_s)


def _backend_headers(session_id: int) -> dict[str, str]:
    return {"x-avisai-sessao": str(session_id), "x-avisai-voz": auth.assinatura_voz(settings, session_id)}


def _model_tools(role: str, session_id: int, utterance: dict[str, str]) -> list[Any]:
    tools = []
    for name, item in ferramentas.para(role).items():
        wrapped = item.schema(name)["function"]
        schema = {
            "type": "function",
            "name": wrapped["name"],
            "description": wrapped["description"],
            "parameters": wrapped["parameters"],
        }

        def create_handler(tool_name: str, raw_schema: dict[str, Any]):
            @function_tool(raw_schema=raw_schema)
            async def execute(raw_arguments: dict[str, object], context: RunContext) -> str:
                base = settings.livekit_llm_url.rstrip("/")
                try:
                    async with httpx.AsyncClient(timeout=60) as client:
                        response = await client.post(
                            f"{base}/voice/tool",
                            headers=_backend_headers(session_id),
                            json={
                                "name": tool_name,
                                "arguments": raw_arguments,
                                "utterance": utterance["text"],
                            },
                        )
                        response.raise_for_status()
                        result = response.json()
                except Exception as exc:  # noqa: BLE001
                    log.exception("ferramenta %s falhou no gateway", tool_name)
                    result = {"ok": False, "erro": str(exc)}
                return json.dumps(result, ensure_ascii=False, default=str)

            return execute

        tools.append(create_handler(name, schema))
    return tools


def _instrucoes(metadata: dict[str, Any]) -> str:
    instructions = metadata.get("instructions", "Converse em português do Brasil.")
    terms = list(dict.fromkeys(
        [*settings.asr_keywords, *(str(term).strip() for term in metadata.get("asr_keyterms", []) if str(term).strip())]
    ))
    instructions += "\n\nVocabulário importante desta operação: " + ", ".join(terms) + "."
    if settings.filler_words:
        phrases = " / ".join(settings.filler_words)
        instructions += (
            f"\nSe uma ferramenta levar mais de {settings.filler_espera_ms} ms, mantenha a conversa natural "
            f"com uma frase curta enquanto aguarda, escolhida entre: {phrases}."
        )
    return instructions


def _metadata(raw: str | None) -> dict[str, Any]:
    try:
        data = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


async def _inference_sem_credito() -> bool:
    """O gateway do LiveKit Inference recusa o modelo realtime por cota (429)?

    Um GET simples, sem upgrade para WebSocket: não abre sessão de voz nem gasta crédito. Qualquer outra
    resposta, ou falha na consulta, mantém o modelo principal (a reserva só entra com a recusa explícita).
    """
    try:
        from livekit.agents.inference._utils import create_access_token, get_default_inference_url

        token = create_access_token(settings.livekit_api_key, settings.livekit_api_secret)
        async with httpx.AsyncClient(timeout=settings.voz_consulta_cota_s) as client:
            response = await client.get(
                f"{get_default_inference_url().rstrip('/')}/realtime",
                params={"model": settings.livekit_model},
                headers={"Authorization": f"Bearer {token}"},
            )
    except Exception:  # noqa: BLE001
        log.warning("não foi possível consultar a cota do LiveKit Inference; seguindo com %s", settings.livekit_model)
        return False
    if response.status_code != 429:
        return False
    log.warning("LiveKit Inference recusou %s (429): %s", settings.livekit_model,
                response.headers.get("x-livekit-inference-quota-message", "cota de realtime esgotada"))
    return True


async def _modelo_voz():
    """Gemini Live pelo LiveKit Inference; sem crédito lá, o GPT-Live direto na OpenAI com a chave do LLM."""
    if settings.livekit_reserva_modelo and settings.llm_api_key and await _inference_sem_credito():
        modelo = settings.livekit_reserva_modelo
        log.info("voz pela reserva: %s (OpenAI)", modelo)
        # GPT-Live (full-duplex, ferramentas delegadas) por padrão; `gpt-realtime*` segue pela API Realtime.
        reserva = openai_plugin.realtime.GPTLiveModel if modelo.startswith("gpt-live") else openai_plugin.realtime.RealtimeModel
        return reserva(model=modelo, voice=settings.livekit_reserva_voz, api_key=settings.llm_api_key)
    return inference.RealtimeModel(model=settings.livekit_model, voice=settings.livekit_voice)


# Atributo do agente na sala quando a voz cai sem volta: a tela avisa o visitante em vez de esperar em silêncio.
ATRIBUTO_VOZ_INDISPONIVEL = "rodar.voz_indisponivel"
# Saldo ou cota esgotada no provedor de voz (OpenAI e LiveKit Inference).
CODIGOS_SEM_CREDITO = frozenset({"credit_balance_exhausted", "insufficient_quota", "inference_quota_exceeded"})
# Tempo para o atributo chegar à tela antes de o agente sair da sala.
AVISO_ANTES_DE_SAIR_S = 1.0


class _FalhaDoProvedor(logging.Filter):
    """Lê o código de erro do provedor de voz no log do LiveKit.

    O APIError que derruba a sessão só diz "GPT-Live returned an error". O código (`credit_balance_exhausted`)
    vai só para o log (`lk.pii.error`). O filtro não muda nem descarta nenhuma linha de log.
    """

    def __init__(self) -> None:
        super().__init__()
        self.sem_credito = False

    def filter(self, record: logging.LogRecord) -> bool:
        erro = getattr(record, "lk.pii.error", None)
        if isinstance(erro, dict) and CODIGOS_SEM_CREDITO & {str(erro.get("code")), str(erro.get("type"))}:
            self.sem_credito = True
        return True


def _motivo_voz_indisponivel(falha: _FalhaDoProvedor, erro: Any) -> str:
    texto = str(getattr(erro, "error", erro) or "").lower()
    sem_credito = falha.sem_credito or any(palavra in texto for palavra in ("quota", "credit", "billing"))
    return "sem_credito" if sem_credito else "erro"


def _avisar_voz_indisponivel(ctx: agents.JobContext, session: AgentSession) -> None:
    """Sessão de voz fechada por erro do modelo: publica o motivo na sala e o agente sai (não fica mudo lá)."""
    falha = _FalhaDoProvedor()
    logger_livekit = logging.getLogger("livekit.agents")
    logger_livekit.addFilter(falha)

    async def tirar_filtro() -> None:
        logger_livekit.removeFilter(falha)

    ctx.add_shutdown_callback(tirar_filtro)

    def on_close(event) -> None:
        if event.reason != CloseReason.ERROR:
            return
        motivo = _motivo_voz_indisponivel(falha, event.error)

        async def avisar() -> None:
            log.warning("voz indisponível (%s): room=%s", motivo, ctx.room.name)
            try:
                await ctx.room.local_participant.set_attributes({ATRIBUTO_VOZ_INDISPONIVEL: motivo})
                await asyncio.sleep(AVISO_ANTES_DE_SAIR_S)
            except Exception:  # noqa: BLE001  (sala já fechada: sai mesmo assim)
                log.warning("não foi possível avisar a voz indisponível: room=%s", ctx.room.name)
            finally:
                ctx.shutdown(reason=f"voz indisponível: {motivo}")

        asyncio.create_task(avisar())

    session.on("close", on_close)


async def _sessao_de_voz(ctx: agents.JobContext, modelo: "asyncio.Task | None" = None) -> AgentSession:
    """Sessão do agente; `modelo` é a escolha principal/reserva já começada enquanto o agente entrava na sala."""
    session = AgentSession(llm=await (modelo or _modelo_voz()), user_away_timeout=None)
    _avisar_voz_indisponivel(ctx, session)
    return session


# O GPT-Live recebe contexto novo por `append_thinking`, com teto de 500 tokens (~4 caracteres por token).
MAX_SITUACAO_GPT_LIVE = 1800


async def _atualizar_situacao(agent: Agent, base_instructions: str, estado: str) -> None:
    """Passa ao modelo a situação atual da operação depois de cada fala.

    O GPT-Live não aceita trocar instruções depois de a sessão começar; para ele a situação vai como algo que o
    modelo deve saber sem falar. Os outros modelos recebem as instruções com a situação no fim, como antes.
    """
    try:
        realtime = agent.realtime_llm_session
    except Exception:  # noqa: BLE001  (sem modelo realtime ativo: segue pelas instruções)
        realtime = None
    if hasattr(realtime, "append_thinking"):
        realtime.append_thinking(f"SITUAÇÃO ATUAL DA OPERAÇÃO (atualizada):\n{estado}"[:MAX_SITUACAO_GPT_LIVE])
        return
    await agent.update_instructions(f"{base_instructions}\n\nSITUAÇÃO ATUAL DA OPERAÇÃO:\n{estado}")


async def accept_job(req: agents.JobRequest) -> None:
    metadata = _metadata(req.job.metadata)
    # Sessões do backend mandam a identidade; o despacho pelo token do teste ao vivo vem sem metadata.
    identity = metadata.get("agent_identity") or f"agente-{req.room.name}"
    await req.accept(name="RODAR", identity=identity)


MAX_FALA_TOUR = 600
ID_FALA_VALIDO = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
# Atributo do agente na sala: ele confirma cada fala pedida com id (a tela pode esperar o fim de verdade).
ATRIBUTO_CONFIRMA_FALA = "rodar.fala_confirmada"


# Despedida no fim da fala: "Obrigada, até mais!", "Tchau, bom trabalho". Depois dela só podem vir palavras de
# cortesia; "recebo até mais ou menos às 3" ou "ocupada até a próxima semana" não encerram a ligação.
_DESPEDIDA = re.compile(
    r"(?:\bat[eé]\s+(?:mais|logo|breve|j[aá]|a\s+pr[oó]xima)|\btchau(?:zinho)?|\badeus|\bgood\s*bye|\bbye|\bsee\s+you)\b"
    r"(?:[\W_]*\b(?:at[eé]|mais|logo|tchau|obrigad[oa]|valeu|ent[aã]o|viu|t[aá]|ok|e|um|uma|bom|boa|dia|tarde|noite|"
    r"trabalho|abra[cç]o|pra|voc[eê]s?|tenha|then|thanks|bye)\b)*[\W_]*$",
    re.IGNORECASE,
)
DESPEDIDA_BUFFER_S = 1.5  # o fim do áudio ainda atravessa o SIP depois do playout
DESPEDIDA_SEM_RESPOSTA_S = 8.0  # o recebedor se despediu e o agente não respondeu


def eh_despedida(texto: str) -> bool:
    return bool(_DESPEDIDA.search(texto.strip()))


class _DesligaNaDespedida:
    """Ligação ao recebedor: quando a conversa termina com despedida, a ligação cai.

    O agente se despede: encerra depois de a fala terminar de tocar. O recebedor se despede: espera a resposta
    do agente; se ela também for despedida (ou não vier em alguns segundos), encerra; se o agente seguir a
    conversa, não. O backend fecha a ligação e tira agente e telefone da sala; se ele falhar, a sala é apagada.
    """

    def __init__(self, ctx, session, base: str, headers: dict[str, str]):
        self.ctx, self.session, self.base, self.headers = ctx, session, base, headers
        self.encerrando: asyncio.Task | None = None
        self.aguardando: asyncio.Task | None = None

    def ao_ouvir(self, papel: str, texto: str) -> None:
        if self.encerrando is not None:
            return
        if papel == "assistant":
            if self.aguardando is not None:
                self.aguardando.cancel()
                self.aguardando = None
            if eh_despedida(texto):
                self.encerrando = asyncio.create_task(self.encerrar())
        elif papel == "user" and eh_despedida(texto) and self.aguardando is None:
            self.aguardando = asyncio.create_task(self._sem_resposta())

    async def _sem_resposta(self) -> None:
        await asyncio.sleep(DESPEDIDA_SEM_RESPOSTA_S)
        self.aguardando = None
        if self.encerrando is None:
            self.encerrando = asyncio.create_task(self.encerrar())

    async def encerrar(self) -> None:
        try:
            fala = self.session.current_speech
            if fala is not None:
                await fala.wait_for_playout()
        except Exception:  # noqa: BLE001  (sessão fechando: segue para o encerramento)
            pass
        await asyncio.sleep(DESPEDIDA_BUFFER_S)
        log.info("despedida: encerrando a ligação na sala %s", self.ctx.room.name)
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resposta = await client.post(f"{self.base}/voice/encerrar", headers=self.headers)
                resposta.raise_for_status()
        except Exception:  # noqa: BLE001
            log.exception("backend não encerrou a ligação; apagando a sala %s", self.ctx.room.name)
            await self.ctx.delete_room()


def _instrucao_fala(texto: str, idioma: str = "pt-BR") -> str:
    if idioma == "en":
        return ("Say to the user exactly the text between the <mensagem> tags, in English. "
                f"Do not add explanations or change the content. <mensagem>{texto}</mensagem>")
    return ("Diga ao usuário exatamente o texto entre as tags <mensagem>, em português do Brasil. "
            f"Não acrescente explicações nem altere o conteúdo. <mensagem>{texto}</mensagem>")


def _comando_fala(packet: rtc.DataPacket, limite: int | None = None) -> dict[str, Any] | None:
    """Pedido de fala válido no canal de controle da sala (`rodar.control`), ou None."""
    if packet.topic != "rodar.control":
        return None
    try:
        command = json.loads(packet.data.decode())
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    if not isinstance(command, dict) or command.get("action") != "speak" or not isinstance(command.get("text"), str):
        return None
    # O texto entra entre tags na instrução do modelo: sem "<" e ">", ele não fecha a tag nem abre outra.
    text = command["text"].replace("<", " ").replace(">", " ").strip()
    if not text or (limite is not None and len(text) > limite):
        return None
    # Id opcional: quem pediu recebe a confirmação quando a fala termina de tocar (ver `_confirmar_fala`).
    fala_id = command.get("id")
    fala_id = fala_id if isinstance(fala_id, str) and ID_FALA_VALIDO.match(fala_id) else None
    return {"text": text, "priority": str(command.get("priority", "APPEND")).upper(), "id": fala_id}


async def _confirmar_fala(ctx: agents.JobContext, destino: str, fala_id: str, ok: bool, interrompida: bool) -> None:
    """Avisa quem pediu a fala que ela acabou (tocada inteira, interrompida ou que falhou).

    O tour da Demo só passa de etapa com essa confirmação: o indicador de "falando" da sala some nas pausas
    entre frases e o início da fala pode demorar, e adivinhar pelo indicador deixava a voz atrás da tela.
    """
    payload = json.dumps({"event": "spoken", "id": fala_id, "ok": ok, "interrupted": interrompida})
    try:
        await ctx.room.local_participant.publish_data(
            payload.encode(), reliable=True, topic="rodar.control", destination_identities=[destino],
        )
    except Exception:  # noqa: BLE001  (quem pediu pode já ter saído da sala)
        log.warning("não foi possível confirmar a fala %s: room=%s", fala_id, ctx.room.name)


def _ouvir_falas(ctx: agents.JobContext, session: AgentSession, idioma: str = "pt-BR", limite: int | None = None) -> None:
    """Fala proativa: o backend (ou, no tour, a tela) pede e o agente diz o texto, na fila ou interrompendo."""
    speech_lock = asyncio.Lock()

    def on_data(packet: rtc.DataPacket) -> None:
        command = _comando_fala(packet, limite)
        if command is None:
            if packet.topic == "rodar.control":
                log.warning("comando de sala inválido: room=%s", ctx.room.name)
            return

        async def speak() -> None:
            ok, interrompida = False, False
            try:
                if command["priority"] == "INTERRUPT":
                    # Fora do lock: quem interrompe não espera a fala em curso terminar de tocar para cortá-la.
                    await session.interrupt(force=True)
                async with speech_lock:
                    if command["priority"] != "INTERRUPT" and session.current_speech is not None:
                        await session.current_speech.wait_for_playout()
                    fala = session.generate_reply(instructions=_instrucao_fala(command["text"], idioma), allow_interruptions=True)
                    await fala  # espera o áudio terminar de tocar na sala, não só a geração
                    ok, interrompida = True, fala.interrupted
            except Exception:  # noqa: BLE001  (sessão encerrando: a confirmação sai com ok=false)
                log.warning("fala pedida não saiu: room=%s", ctx.room.name)
            finally:
                if command["id"] and packet.participant is not None:
                    await _confirmar_fala(ctx, packet.participant.identity, command["id"], ok, interrompida)

        asyncio.create_task(speak())

    ctx.room.on("data_received", on_data)

    async def anunciar_confirmacao() -> None:
        try:
            await ctx.room.local_participant.set_attributes({ATRIBUTO_CONFIRMA_FALA: "1"})
        except Exception:  # noqa: BLE001  (sem o atributo, a tela segue pelo indicador de fala)
            log.warning("não foi possível anunciar a confirmação de fala: room=%s", ctx.room.name)

    asyncio.create_task(anunciar_confirmacao())


async def tour_guiado(ctx: agents.JobContext, metadata: dict[str, Any], modelo: "asyncio.Task | None" = None) -> None:
    """Tour da Demo web (POST /demo/tour): pede o celular, narra o roteiro que a tela manda e tira dúvidas curtas.

    Sem rota, ferramentas nem sincronização com o backend: nada da conversa (nem o número) é gravado.
    """
    idioma = "en" if metadata.get("idioma") == "en" else "pt-BR"
    instructions, greeting = prompts.tour_demo(idioma)
    session = await _sessao_de_voz(ctx, modelo)
    await session.start(room=ctx.room, agent=Agent(instructions=_instrucoes({"instructions": instructions})))
    _ouvir_falas(ctx, session, idioma, limite=MAX_FALA_TOUR)

    async def encerrar_no_limite() -> None:
        # Uma aba esquecida aberta não fica gastando: a sala fecha para todos no teto do tour.
        await asyncio.sleep(settings.demo_tour_max_s)
        log.info("tour atingiu o tempo máximo: room=%s", ctx.room.name)
        try:
            await ctx.delete_room()
        finally:
            ctx.shutdown(reason="tempo máximo do tour")

    asyncio.create_task(encerrar_no_limite())
    await ctx.wait_for_participant()
    await session.generate_reply(
        instructions=(
            "Cumprimente o usuário dizendo exatamente o texto entre as tags <mensagem>. "
            f"Não acrescente nem altere palavras. <mensagem>{greeting}</mensagem>"
        ),
        allow_interruptions=True,
    )


async def demo_ao_vivo(ctx: agents.JobContext, modelo: "asyncio.Task | None" = None) -> None:
    """Sala do teste ao vivo (POST /livekit/token): conversa sem rota, sem ferramentas e sem sincronizar com o backend."""
    instructions, greeting = prompts.demo_ao_vivo()
    session = await _sessao_de_voz(ctx, modelo)
    await session.start(room=ctx.room, agent=Agent(instructions=_instrucoes({"instructions": instructions})))
    await ctx.wait_for_participant()
    await session.generate_reply(
        instructions=(
            "Cumprimente o usuário dizendo exatamente o texto entre as tags <mensagem>. "
            f"Não acrescente nem altere palavras. <mensagem>{greeting}</mensagem>"
        ),
        allow_interruptions=True,
    )


@server.rtc_session(agent_name=settings.livekit_agent_name, on_request=accept_job)
async def voice_agent(ctx: agents.JobContext) -> None:
    metadata = _metadata(ctx.job.metadata)
    # A escolha principal/reserva (consulta de cota) corre junto com a entrada na sala, não depois dela.
    modelo = asyncio.create_task(_modelo_voz())
    if metadata.get("modo") == "tour":
        log.info("tour guiado da demo na sala %s", ctx.room.name)
        await ctx.connect()
        await tour_guiado(ctx, metadata, modelo)
        return
    if "session_id" not in metadata:
        log.info("despacho sem sessão do backend: modo demo na sala %s", ctx.room.name)
        await ctx.connect()
        await demo_ao_vivo(ctx, modelo)
        return
    session_id = int(metadata["session_id"])
    role = str(metadata["role"])
    base = settings.livekit_llm_url.rstrip("/")
    headers = _backend_headers(session_id)
    await ctx.connect()

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(f"{base}/voice/context", headers=headers)
        response.raise_for_status()
        state = response.json().get("state", "")

    base_instructions = _instrucoes(metadata)
    instructions = f"{base_instructions}\n\nSITUAÇÃO ATUAL DA OPERAÇÃO:\n{state}"
    utterance = {"text": ""}
    agent = Agent(instructions=instructions, tools=_model_tools(role, session_id, utterance))
    session = await _sessao_de_voz(ctx, modelo)
    await session.start(room=ctx.room, agent=agent)

    desliga = _DesligaNaDespedida(ctx, session, base, headers) if role == "recebedor" else None

    def on_conversation_item(event) -> None:
        item = event.item
        if not isinstance(item, ChatMessage) or item.role not in ("user", "assistant"):
            return
        text = item.text_content.strip()
        if not text:
            return
        if desliga is not None:
            desliga.ao_ouvir(item.role, text)
        if item.role == "user":
            utterance["text"] = text

        async def sync_turn() -> None:
            try:
                async with httpx.AsyncClient(timeout=30) as client:
                    result = await client.post(
                        f"{base}/voice/turn",
                        headers=headers,
                        json={"role": item.role, "text": text},
                    )
                    result.raise_for_status()
                    if item.role == "user":
                        current_state = result.json().get("state", "")
                        await _atualizar_situacao(agent, base_instructions, current_state)
            except Exception:  # noqa: BLE001
                log.exception("não foi possível sincronizar a fala com o backend: session=%s", session_id)

        asyncio.create_task(sync_turn())

    session.on("conversation_item_added", on_conversation_item)
    _ouvir_falas(ctx, session)
    await ctx.wait_for_participant()
    greeting = str(metadata.get("greeting", "")).strip()
    if greeting:
        await session.generate_reply(
            instructions=(
                "Cumprimente o usuário dizendo exatamente o texto entre as tags <mensagem>. "
                "Não acrescente nem altere palavras. "
                f"<mensagem>{greeting}</mensagem>"
            ),
            allow_interruptions=True,
        )


if __name__ == "__main__":
    agents.cli.run_app(server)
