"""Gateway de texto e ferramentas usado pelo worker Gemini Live do LiveKit."""
import json
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse

from ..infra import auth
from ..servicos import conversa, ligacoes
from .deps import c, erro_http

router = APIRouter(tags=["llm"])


def _chunk(cid: str, modelo: str, delta: dict, fim=None) -> str:
    d = {"id": cid, "object": "chat.completion.chunk", "created": int(time.time()), "model": modelo,
         "choices": [{"index": 0, "delta": delta, "finish_reason": fim}]}
    return f"data: {json.dumps(d, ensure_ascii=False)}\n\n"


@router.post("/v1/chat/completions")
@router.post("/chat/completions", include_in_schema=False)
async def chat_completions(request: Request, ct=Depends(c)):
    corpo = await request.json()
    sa = conversa.sessao_da_requisicao(request.headers.get("x-avisai-sessao") or request.query_params.get("sessao"))
    if not sa:
        raise HTTPException(404, "nenhuma sessão de agente ativa")
    cid = f"chatcmpl-{uuid.uuid4().hex[:12]}"
    modelo = ct.settings.llm_model
    pedacos = conversa.responder(ct, sa, corpo.get("messages", []))

    if not corpo.get("stream", True):
        texto = "".join([p async for p in pedacos]).strip()
        return JSONResponse({"id": cid, "object": "chat.completion", "created": int(time.time()), "model": modelo,
                             "choices": [{"index": 0, "message": {"role": "assistant", "content": texto}, "finish_reason": "stop"}]})

    async def gerar():
        yield _chunk(cid, modelo, {"role": "assistant", "content": ""})
        async for p in pedacos:
            yield _chunk(cid, modelo, {"content": p})
        yield _chunk(cid, modelo, {}, "stop")
        yield "data: [DONE]\n\n"

    return StreamingResponse(gerar(), media_type="text/event-stream")


def _sessao_voice(request: Request, ct):
    """Gateway do worker: a sessão vem no header e a assinatura (HMAC do segredo comum) prova quem chama."""
    sid = request.headers.get("x-avisai-sessao") or ""
    if not sid.isdigit() or not auth.voz_valida(ct.settings, int(sid), request.headers.get("x-avisai-voz")):
        raise HTTPException(401, "chamada ao gateway de voz sem assinatura válida")
    sa = conversa.sessao_da_requisicao(sid)
    if not sa or sa.status != "ativa":
        raise HTTPException(404, "nenhuma sessão de agente ativa")
    return sa


@router.post("/v1/voice/turn")
async def voice_turn(request: Request, ct=Depends(c)):
    """Persiste as transcrições do Gemini Live no mesmo fluxo de eventos do RODAR."""
    sa = _sessao_voice(request, ct)
    body = await request.json()
    papel = body.get("role")
    texto = str(body.get("text") or "")[:12000]
    if papel not in ("user", "assistant"):
        raise HTTPException(422, "role deve ser user ou assistant")
    conversa.registrar_turno(ct, sa, papel, texto)
    return {"state": conversa.estado(ct, sa.rota_id)}


@router.get("/v1/voice/context")
async def voice_context(request: Request, ct=Depends(c)):
    sa = _sessao_voice(request, ct)
    return {"state": conversa.estado(ct, sa.rota_id)}


@router.post("/v1/voice/tool")
async def voice_tool(request: Request, ct=Depends(c)):
    """Executa no backend a ferramenta chamada pelo modelo Gemini realtime."""
    sa = _sessao_voice(request, ct)
    body = await request.json()
    nome = str(body.get("name") or "")
    args = body.get("arguments") or {}
    if not isinstance(args, dict):
        raise HTTPException(422, "arguments deve ser um objeto")
    fala = str(body.get("utterance") or "")[:12000]
    return await conversa.executar_ferramenta(ct, sa, nome, args, fala)


@router.post("/v1/voice/encerrar")
async def voice_encerrar(request: Request, ct=Depends(c)):
    """O agente se despediu do recebedor: fecha a ligação e tira o agente e o telefone da sala."""
    sa = _sessao_voice(request, ct)
    try:
        await ligacoes.encerrar_por_despedida(ct, sa.id)
    except Exception as e:  # noqa: BLE001
        raise erro_http(e) from None
    return {"ok": True}
