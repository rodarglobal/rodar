# Demo no ar: tour com ligação real terminando na despedida — 2026-11-29 22:55 (BRT)

Tour completo feito por uma pessoa na Vercel ([rodar-web-beta.vercel.app/mobile-web](https://rodar-web-beta.vercel.app/mobile-web))
contra a api pública na AWS (`https://d3fy4m7zwukr3x.cloudfront.net`), com a ligação real para o celular de
quem fazia o tour, no papel do recebedor. Tudo abaixo saiu dos logs do CloudWatch
(`/ecs/rumolog-dev/api`, `/ecs/rumolog-dev/voice-agent`) e do banco (`GET /ligacoes`, `GET /eventos?rota_id=2`).

## Versões no ar

| Peça | Versão | Como foi conferido |
|---|---|---|
| rodar-backend (`api` e `voice-agent`) | `ba5c80f` | `GET /health` → `"sha": "ba5c80f"`; task definitions `rumolog-dev-api:23` e `rumolog-dev-voice-agent:21` com a imagem `:ba5c80f` |
| rodar-web (Vercel) | `033c898` | status `Vercel: success` em 01:46:41Z (22:46 BRT), antes das ligações; o stream da rota passou a responder `GET /cco/stream?rota_id=2 200` (antes, `//cco/stream` 404) |
| Modelo de voz | `gpt-live-1` (OpenAI), reserva | o LiveKit Inference recusou `google/gemini-3.8-live` com 429 (*Realtime credit quota exhausted*) e o worker caiu na reserva: `voz pela reserva: gpt-live-1 (OpenAI)` nas duas ligações |

O commit de correção seguinte (`9e38349`: gateway de voz assinado, resposta só com doca/previsão,
INTERRUPT fora do lock) entrou em deploy às 23:10, depois destas ligações; a CI terminou com `backend` e
`deploy` em sucesso e `GET /health` passou a responder `"sha": "9e38349"`. Nenhuma ligação passou ainda por
essa versão, então a assinatura `x-avisai-voz` entre o worker e a api não foi exercitada ao vivo.

## As duas ligações

Rota de demonstração 2, motivo `aproximacao`, modo `sip` (telefone), número gravado só mascarado
(`+55•••••` e quatro dígitos). Horários em BRT.

| | Ligação 53 | Ligação 54 |
|---|---|---|
| Pedido (`POST /demo/ligar`) | 22:55:36.7 | 22:58:49.0 |
| Abertura do agente | 22:55:59 | 22:59:12 |
| O recebedor disse | "Doca 1 daqui 20 minutos tá livre" | "Doca 2, 5 horas" … "Isso" |
| Ferramenta `registrar_resposta_recebedor` | 22:56:05 | 22:59:29 |
| **Doca registrada** | `1` | `2` |
| **Previsão registrada** | `em 20 minutos` | `às 5 horas` |
| Status / atendida | `respondida` / sim | `respondida` / sim |
| Despedida do agente | 22:56:13 "Então, a doca 1 libera em 20 minutos, certo? Obrigada, até mais!" | 22:59:41 "Então, a doca 2 estará disponível às 5 horas, certo? Obrigada, até mais." |
| Worker: `despedida: encerrando a ligação` | 22:56:14.717 | 22:59:42.755 |
| `POST /v1/voice/encerrar` | 22:56:14 → 200 | 22:59:42 → 200 |
| Sala fechada (agente e telefone fora) | 22:56:14.77 (canais de dados fechados) | 22:59:43.46 (`process exiting`) |
| **Tempo do "até mais" até a ligação cair** | **≈ 1,7 s** | **≈ 1,8 s** |
| Duração total (pedido → queda) | ≈ 38 s | ≈ 54 s |

O tempo até cair é o buffer fixo de 1,5 s depois de a fala terminar de tocar (`DESPEDIDA_BUFFER_S`,
para o fim do áudio atravessar o SIP) mais a chamada ao backend. O instante da despedida vem do `ts` da
transcrição, que tem resolução de 1 s.

## O que o motorista ouviu

O backend montou a fala ao motorista nas duas ligações, logo depois da resposta:

- 53: "Falei com o recebimento. Disseram que a doca 1 libera em 20 minutos."
- 54: "Falei com o recebimento. Disseram que a doca 2 libera às 5 horas."

Os dois eventos `fala_agente` (destino `motorista`) estão com `entregue: false`: no tour não há sessão
de voz do motorista aberta na rota 2, então ninguém ouviu essa fala pelo canal do motorista. No tour, quem
conta o resultado é o AvisAI da tela (sala do tour), com o que o celular do recebedor mostrou; essa fala é
montada no navegador e não passa pelos logs do backend.

## O tour seguiu depois da ligação

A ligação 53 é a primeira com o stream da rota funcionando (`GET /cco/stream?rota_id=2 200` às 22:55:37).
O `resposta_recebedor` saiu pelo stream às 22:56:05, e é esse evento que libera a etapa do tour. Nas
ligações anteriores (22:20, 22:42 e 22:43) o stream dava 404 por barra dupla na URL e o tour ficava parado
até o teto de 210 s, mesmo com o backend registrando a resposta e desligando.
