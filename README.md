<p align="center">
  <img src="rodar-web/docs/RODAR-telas/marca/rodar-icone.svg" alt="Marca RODAR" width="72" />
</p>

<h1 align="center">RODAR</h1>

<p align="center">
  <a href="https://rodar-web-beta.vercel.app/home"><img src="https://img.shields.io/badge/demo-no%20ar-a2f200?logo=vercel" alt="Demo no ar" /></a>
  <a href="https://d3fy4m7zwukr3x.cloudfront.net/docs"><img src="https://img.shields.io/badge/api-online%20(AWS%2C%20com%20banco)-2ea44f?logo=amazonaws" alt="API na AWS" /></a>
  <a href="https://youtu.be/88lBMsY6Y_I"><img src="https://img.shields.io/badge/v%C3%ADdeo-apresenta%C3%A7%C3%A3o-red?logo=youtube" alt="Vídeo de apresentação" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-blue" alt="Licença MIT" /></a>
</p>

<p align="center">
  <strong>O RODAR é uma plataforma com um agente de voz com IA que conecta motorista, recebedor e a central de operações da transportadora (CCO), para que o caminhão não fique parado de graça.</strong><br />
  Este é o <strong>monorepo do projeto</strong> no Hack Brasil 2026: painel web, backend com o agente de voz, app do motorista e login (SSO), cada um com o histórico completo de commits.
</p>

<p align="center">
  <img src="rodar-web/docs/assets/readme/tour.gif" alt="Tour do RODAR: a home 3D explica o agente no celular do motorista, o aviso ao recebedor e o mapa; depois o painel do CCO mostra a frota ao vivo, um alerta escalado assumido com um clique, a linha do tempo da viagem com transcrição e as análises de estadia" width="820" />
</p>

<p align="center">
  <sub>Gravado em modo Demo, com dados fictícios. Voz, GPS e telefonia são simulados nesta gravação.</sub><br />
  <sub>▶️ <a href="https://youtu.be/88lBMsY6Y_I">Vídeo de apresentação (YouTube)</a> · <a href="rodar-web/docs/assets/readme/tour.mp4">tour do site e do painel (1 min)</a> · <a href="rodar-mobile/docs/assets/readme/tour.mp4">tour do app do motorista (1 min)</a></sub>
</p>

## Comece por aqui

O projeto tem quatro partes. Cada pasta deste repositório é um dos repositórios originais, inteiro e com todo o histórico de commits (importado com `git subtree`, sem squash). Os repositórios separados continuam no ar.

| Pasta | O que é | Stack | Original |
|---|---|---|---|
| [`rodar-web/`](rodar-web) | site público, painel do CCO (modos DEMO e LIVE) e demo do app do motorista no navegador | React, Vite, TypeScript, Tailwind | [rodar-web](https://github.com/rodarglobal/rodar-web) |
| [`rodar-backend/`](rodar-backend) | API, agente de voz (LiveKit), regras de estadia e escalonamento, telefonia, EDI OCOREN e infra AWS | Python 3.12, FastAPI, Postgres, LiveKit Agents | [rodar-backend](https://github.com/rodarglobal/rodar-backend) |
| [`rodar-mobile/`](rodar-mobile) | app nativo do motorista, com o AvisAI na cabine | Expo, React Native, TypeScript | [rodar-mobile](https://github.com/rodarglobal/rodar-mobile) |
| [`rodar-keycloak/`](rodar-keycloak) · **protótipo pendente** | login OIDC (SSO) e base dos tenants: uma organização por transportadora | Keycloak 26, Postgres, Docker | [rodar-keycloak](https://github.com/rodarglobal/rodar-keycloak) |

As pastas têm os mesmos nomes dos repositórios, então os caminhos entre eles (por exemplo `../rodar-backend`) funcionam aqui dentro. Cada pasta tem o seu README com todos os detalhes.

### Links no ar

| O quê | Link | O que esperar |
|---|---|---|
| **Vídeo de apresentação** | [▶️ Assistir no YouTube](https://youtu.be/88lBMsY6Y_I) | Explicação do projeto RODAR. |
| **Landing page** | [rodar-web-beta.vercel.app/home](https://rodar-web-beta.vercel.app/home) | O produto em uma página: o problema, como o agente funciona, os relatos de campo e as fontes dos números. |
| **Demo do app mobile, com voz** | [rodar-web-beta.vercel.app/dashboard/mobile-demo](https://rodar-web-beta.vercel.app/dashboard/mobile-demo) | O app do motorista ao lado do monitoramento daquela viagem. Escolha **Começar com voz**: o AvisAI narra cada etapa e você pode conversar com ele pelo microfone. No fim, ele pode **ligar de verdade** para o seu celular, com você no papel do recebedor. O número não é guardado: o backend registra só a forma mascarada, para o limite de ligações. Sem voz: **Só texto**. |
| **Painel do CCO** | [rodar-web-beta.vercel.app/dashboard](https://rodar-web-beta.vercel.app/dashboard) | Abre no modo **DEMO** (frota fictícia). No seletor **DEMO / LIVE** da barra superior, **Conectar ao modo ao vivo** lê a operação real do backend em produção. |
| **App do motorista em tela cheia** | [rodar-web-beta.vercel.app/mobile-web](https://rodar-web-beta.vercel.app/mobile-web) | Tour público e interativo do app, sem login. |
| **Backend em produção** | [d3fy4m7zwukr3x.cloudfront.net/docs](https://d3fy4m7zwukr3x.cloudfront.net/docs) | API na AWS (ECS Fargate + RDS Postgres) atrás do CloudFront, com Swagger em `/docs`. [`/health`](https://d3fy4m7zwukr3x.cloudfront.net/health) confere o banco e a telefonia. |
| **Versão em texto do site** | [rodar-web-beta.vercel.app/llms.txt](https://rodar-web-beta.vercel.app/llms.txt) | O conteúdo da landing, com as fontes e a validação de campo, para quem lê sem JavaScript. O mesmo texto vem visível no HTML inicial da home, e cada tela da demo tem HTML próprio, com título e H1 da tela. |

O login (SSO) existe, mas o painel **pula o SSO de propósito**: os avaliadores não têm credenciais fixas, então qualquer endereço do painel entra direto com um operador de demonstração.

## Para o júri

| | |
|---|---|
| **Trilha** | Logística & automação |
| **Em uma frase** | O RODAR é uma plataforma com um agente de voz com IA que conecta motorista, recebedor e a central de operações da transportadora (CCO), para que o caminhão não fique parado de graça: avisa o recebedor antes da chegada, conta a estadia do caminhão parado (Lei 11.442) e só chama a central quando alguém precisa decidir. |
| **Ver sem instalar nada** | [vídeo de apresentação](https://youtu.be/88lBMsY6Y_I) · [tour do site e do painel (1 min)](rodar-web/docs/assets/readme/tour.mp4) · [tour do app do motorista (1 min)](rodar-mobile/docs/assets/readme/tour.mp4) · [validação ponta a ponta com a API real](rodar-backend/evidence/validacao.md) (34 etapas, completas em 3 de 4 rodadas e 33 de 34 na outra) · [teste ponta a ponta no celular](rodar-mobile/docs/E2E-CELULAR.md) (20 de 20 etapas) · [o que ouvimos em campo: recebedores, Heineken, motoristas e o SETCESP](rodar-web/evidence/validacao-campo.md) |
| **Qualidade** | 843 testes automatizados: 515 no backend, 188 no web e 140 no mobile · CI com lint, typecheck e testes em cada repositório original · deploy contínuo do web na Vercel e do backend na AWS |
| **Segurança** | JWT assinado no login, papel `cco` nas ações da central, motorista só na própria rota, CORS restrito e limite de ligações ([detalhes](rodar-backend/README.md#segurança)) |
| **O que é simulado** | login sem senha, GPS da rota, documentos fiscais (NF-e/CT-e) e o modo Demo do painel: [resumo abaixo](#o-que-é-simulado) |
| **Time** | Henry (web), Lucas e Eduardo (backend e infra), Jeferson (mobile), Jeferson e Lucas (Keycloak) |
| **Glossário** | **CCO**: a central de operações da transportadora · **recebedor**: quem descarrega (CD, atacado, loja) · **doca**: o portão de descarga · **estadia**: o valor que a lei manda pagar pelo caminhão parado além de 5 h (a **franquia**; Lei 11.442) · **geocerca**: o raio em volta do destino que marca a chegada · **Task**: o pedido que o CCO precisa responder |

## Por que importa

- **11h40 parado num CD.** Na Grande SP, a descarga levou 5h09 em média em 2025, a maior em 10 anos, e 11h40 nos centros de distribuição ([IER 2025, IPTC/SETCESP](https://setcesp.org.br/noticias/a-demora-que-compromete-a-eficiencia-2/), 175 recebedores).
- **9 em cada 10 não recebem pela espera.** 91% dos caminhoneiros autônomos que esperam mais de 5 h não recebem a estadia, embora a lei a garanta ([CNTA 2025](https://mundologistica.com.br/noticias/caminhoneiros-autonomos-aceitam-frete-abaixo-do-piso-por-necessidade), 2.002 autônomos; amostra não probabilística).
- **Em campo, a espera chega a dias.** Em conversas informais em novembro de 2026, pessoas de um supermercado em Sorocaba (SP) contaram esperas de até 2 dias para descarregar, e de uma distribuidora de alimentos em Itu (SP), até 10 dias. Em dezembro, o coordenador de transporte da Heineken (fábrica de Itu) contou que a espera dentro da fábrica é indicador com meta e revisou e avaliou as premissas do dimensionamento de mercado (TAM de R$ 2,04 bi, SAM de R$ 121,4 mi em SP e SOM de R$ 1,2 mi em 36 meses); na pesquisa feita na fábrica, 14 dos 20 motoristas que responderam ao nosso formulário (70%) esperaram mais de 5 horas na última entrega; o SETCESP respondeu e indicou um diretor para uma conversa; e o dono da Tquiper Equipamentos e Locações assinou uma carta de intenção para um piloto de 4 semanas com 5 veículos ([registro das conversas](rodar-web/evidence/validacao-campo.md); validação do problema, não uso do produto; a Heineken autorizou a citação por escrito; ainda sem cliente pagante).
- **Ninguém registra o tempo parado.** Sem hora de chegada provada, não há o que cobrar. A central acompanha a frota por telefone, caminhão por caminhão, e o motorista não pode digitar dirigindo (CTB, art. 252).

**Quanto vale, por entrega:** uma carreta de 30 t que espera 11h40 num CD tem 7 h além da franquia: 7 h × 30 t × R$ 2,50 ([valor da ANTT](https://mundologistica.com.br/noticias/antt-reajusta-estadia-tempo-adicional-carga-descarga)) = **R$ 525 de estadia**. Numa frota de 50 carretas com uma entrega assim por semana, são cerca de **R$ 113 mil por mês** de estadia devida que hoje não é cobrada por falta de prova (estimativa nossa, com as premissas acima).

**O que o RODAR muda:** o recebedor sabe da chegada antes e prepara a doca; cada hora parada vira um registro com horário do servidor; a estadia devida aparece em R$; e o CCO só é chamado nas exceções, numa fila ordenada por severidade.

## Como as partes se conectam

```mermaid
flowchart LR
  subgraph Cabine["🚚 Cabine"]
    M["rodar-mobile<br/>app do motorista<br/>(Expo / React Native)"]
  end
  subgraph Central["🖥️ Central (CCO)"]
    W["rodar-web<br/>painel do CCO e site<br/>(React / Vite)"]
  end
  subgraph Nuvem["☁️ AWS"]
    B["rodar-backend<br/>API FastAPI + Postgres<br/>regras, Tasks, estadia, EDI"]
    V["voice-agent<br/>AvisAI (LiveKit Agents)"]
  end
  K["rodar-keycloak<br/>SSO / tenants<br/>(protótipo)"]
  L(("LiveKit<br/>salas de voz e SIP"))
  R["🏭 Recebedor<br/>celular ou telefone"]

  M -- "REST + WebSocket<br/>GPS, eventos, outbox" --> B
  W -- "REST + SSE<br/>estado ao vivo" --> B
  M <-- "áudio WebRTC" --> L
  V <--> L
  V -- "ferramentas e transcrições" --> B
  L -- "ligação SIP" --> R
  K -. "OIDC (ainda não ligado ao backend)" .-> M
  K -. "OIDC" .-> W
```

- **O backend é dono do estado.** Toda mudança vira evento (viagem, aproximação, ligação, Task, descarga) com um contrato único, o mesmo no app e no painel. O painel e o app só leem e reagem: estadia, tarifa e contadores vêm do servidor.
- **O AvisAI é um worker de voz.** O motorista fala com ele por uma sala LiveKit; o worker chama ferramentas auditadas no backend (confirmar retirada, registrar ocorrência, ler documento) e, na aproximação, liga para o recebedor por SIP.
- **Exceção em vez de rotina.** O agente faz as ligações repetitivas e escala só o que precisa de decisão. A carga do CCO cresce com as exceções, não com o número de caminhões.
- **Funciona sem sinal.** O app guarda cada escrita numa fila local com `idempotencyKey` e envia em ordem quando a rede volta.

## Como funciona uma viagem

```mermaid
flowchart TD
  P["🖥️ 1 · CCO publica a rota<br/>motorista, destino, janela e documentos"]:::cco
  R["🚚 2 · Motorista recebe no celular<br/>e confirma a retirada por voz"]:::mot
  G["📍 Em rota: GPS do caminhão e do celular,<br/>paradas e ocorrências por voz"]:::mot
  O{"Precisa<br/>do CCO?"}:::ai
  X["🖥️ Alerta na fila do CCO<br/>com transcrição"]:::cco
  A{"🎙️ 3 · A 8 km<br/>do destino?"}:::ai
  L["🎙️ AI liga para o recebedor<br/>e pede doca e horário"]:::ai
  D["🏭 Recebedor confirma<br/>doca e horário"]:::rec
  C["📍 Chegada: geocerca + check-in por voz"]:::mot
  T["⏱️ 4 · Task de chegada: a estadia começa a contar<br/>CCO avisado em T+0 push · T+20 painel · T+40 ligação"]:::ai
  N{"🖥️ CCO<br/>respondeu?"}:::cco
  E["🎙️ Task escalada<br/>e nova ligação ao recebedor"]:::ai
  U["✅ 5 · Descarga confirmada<br/>por voz ou pelo CCO"]:::mot
  S["📊 6 · Estadia fechada, OCOREN<br/>e indicadores atualizados"]:::cco

  P --> R --> G --> A
  G -- ocorrência --> O
  O -- sim --> X
  O -- não --> G
  A -- ainda não --> G
  A -- sim --> L
  L -- atendeu --> D --> C
  L -. não atendeu: fica registrado .-> C
  C --> T --> N
  N -- sim --> U
  N -- não, T+60 --> E --> U
  U --> S

  classDef cco fill:#a2f200,stroke:#090b09,color:#090b09
  classDef ai fill:#17b26a,stroke:#090b09,color:#f6f8f6
  classDef mot fill:#f5a524,stroke:#090b09,color:#090b09
  classDef rec fill:#f6f8f6,stroke:#354037,color:#090b09
```

<sub>Cores por papel: 🟩 lima = CCO · 🟢 verde = agente de voz · 🟧 âmbar = motorista e caminhão · ⬜ claro = recebedor.</sub>

## Telas

**Painel do CCO e site** ([`rodar-web/`](rodar-web))

<table>
  <tr>
    <td width="33%"><img src="rodar-web/docs/assets/readme/home-hero.jpg" alt="Home: primeira tela com a frase do produto e o registro de uma viagem de exemplo" /><br /><sub><b>Home</b> · registro de uma viagem de exemplo</sub></td>
    <td width="33%"><img src="rodar-web/docs/assets/readme/dashboard.jpg" alt="Monitoramento do CCO: KPIs, fila de alertas, mapa da frota e última ligação do AI" /><br /><sub><b>Monitoramento</b> · fila de alertas, mapa e última ligação</sub></td>
    <td width="33%"><img src="rodar-web/docs/assets/readme/trip.jpg" alt="Motorista e viagem: linha do tempo com ligações e Tasks" /><br /><sub><b>Viagem</b> · linha do tempo com transcrições</sub></td>
  </tr>
  <tr>
    <td><img src="rodar-web/docs/assets/readme/dispatch.jpg" alt="Trip dispatch: motoristas, status, rota e janela de descarga" /><br /><sub><b>Despacho</b> · publicar e atribuir rotas</sub></td>
    <td><img src="rodar-web/docs/assets/readme/dispatch-new.jpg" alt="Cadastrar viagem em quatro etapas com custo de voz estimado" /><br /><sub><b>Nova viagem</b> · 4 etapas e custo de voz</sub></td>
    <td><img src="rodar-web/docs/assets/readme/metrics.jpg" alt="Análises: funil dos avisos, Agente × CCO por dia e ocorrências" /><br /><sub><b>Análises</b> · estadia, espera e avisos</sub></td>
  </tr>
</table>

**App do motorista** ([`rodar-mobile/`](rodar-mobile))

<table>
  <tr>
    <td width="25%"><img src="rodar-mobile/docs/assets/readme/trip-agent.jpg" alt="Viagem com o AvisAI" /><br /><sub><b>Viagem</b> · com o AvisAI</sub></td>
    <td width="25%"><img src="rodar-mobile/docs/assets/readme/receiver-confirmed.jpg" alt="Recebedor confirmou a doca" /><br /><sub><b>Recebedor avisado</b> · doca confirmada</sub></td>
    <td width="25%"><img src="rodar-mobile/docs/assets/readme/queue.jpg" alt="Fila de descarga com o tempo parado e a estadia" /><br /><sub><b>Fila</b> · tempo parado e estadia</sub></td>
    <td width="25%"><img src="rodar-mobile/docs/assets/readme/offline.jpg" alt="Modo sem conexão" /><br /><sub><b>Sem sinal</b> · fila local</sub></td>
  </tr>
</table>

**Login (SSO)** ([`rodar-keycloak/`](rodar-keycloak), protótipo)

<table>
  <tr>
    <td width="33%"><img src="rodar-keycloak/docs/assets/readme/login-email.jpg" alt="Login no celular, etapa do e-mail" /><br /><sub><b>Login</b> · celular</sub></td>
    <td width="33%"><img src="rodar-keycloak/docs/assets/readme/login-desktop.jpg" alt="Login em tela larga" /><br /><sub><b>Login</b> · tela larga</sub></td>
    <td width="33%"><img src="rodar-keycloak/docs/assets/readme/admin-organizacoes.jpg" alt="Console com as transportadoras como organizações" /><br /><sub><b>Console</b> · transportadoras</sub></td>
  </tr>
</table>

Mais telas no README de cada pasta: [web](rodar-web/README.md#telas), [mobile](rodar-mobile/README.md#telas-do-aplicativo) e [keycloak](rodar-keycloak/README.md#telas).

## Dependências

| Parte | Precisa ter instalado | Versões travadas em |
|---|---|---|
| backend | Docker com Compose v2 (a imagem usa Python 3.12, Postgres 16 e uv 0.5.11) | [`rodar-backend/backend/requirements.txt`](rodar-backend/backend/requirements.txt) e `requirements-dev.txt` |
| web | Node.js 22.22.3+ e npm | [`rodar-web/package-lock.json`](rodar-web/package-lock.json) |
| mobile | Node.js 20 LTS, npm e Expo Go (Expo SDK 52, React Native 0.76) | [`rodar-mobile/package-lock.json`](rodar-mobile/package-lock.json) |
| keycloak | Docker com Compose (Keycloak 26.4 e Postgres 16) | [`rodar-keycloak/docker-compose.yml`](rodar-keycloak/docker-compose.yml) |

Serviços externos, só para a voz e as ligações reais: LiveKit (sessão de voz e telefonia) e um provedor de LLM compatível com a API da OpenAI. Sem as chaves, o backend sobe e o painel e o app funcionam na Demo.

**Por que um monorepo:** cada parte nasceu num repositório próprio ([rodar-backend](https://github.com/rodarglobal/rodar-backend), [rodar-web](https://github.com/rodarglobal/rodar-web), [rodar-mobile](https://github.com/rodarglobal/rodar-mobile) e [rodar-keycloak](https://github.com/rodarglobal/rodar-keycloak)). A organização do Hack Brasil pediu uma entrega única, então as quatro pastas vieram com `git subtree`, com o histórico completo e sem squash.

## Rodar localmente

Cada parte roda sozinha. A ordem abaixo monta o sistema inteiro; para só ver o produto, o painel na Demo basta (passo 2).

**1 · Backend** (Docker com Compose v2) · [detalhes](rodar-backend/README.md#como-rodar)

```bash
cd rodar-backend && cp .env.example .env   # preencha LIVEKIT_URL, LIVEKIT_API_KEY/SECRET, AUTH_SEGREDO e LLM_API_KEY
```

```bash
make up     # Postgres + api + worker de voz + túnel
```

```bash
docker compose exec -T api alembic upgrade head && docker compose exec -T api python -m app.seed
```

A API fica em `http://localhost:8000/docs`.

**2 · Painel web** (Node.js 22.22.3+) · [detalhes](rodar-web/README.md#rodar-localmente)

```bash
cd rodar-web && npm install && npm run dev
```

Abre em `http://localhost:5173`, sempre na Demo. Com `VITE_API_BASE_URL=http://127.0.0.1:8000` na `.env`, **Conectar ao modo ao vivo** lê o backend local.

**3 · App do motorista** (Node.js 20 LTS) · [detalhes](rodar-mobile/README.md#rodar-localmente)

```bash
cd rodar-mobile && npm install && npx expo start
```

Abra o QR code no Expo Go (modo Mock, sem backend). `EXPO_PUBLIC_API_MODE=http` usa o backend e `EXPO_PUBLIC_VOICE_MODE=livekit` usa a voz real (Dev Build).

**4 · Keycloak** (Docker com Compose) · [detalhes](rodar-keycloak/README.md#rodar-localmente)

```bash
cd rodar-keycloak && cp .env.example .env && docker compose up -d
```

Sobe em `http://localhost:8180` com o realm `rodar` e as transportadoras de exemplo.

**Testes de cada parte:**

| Parte | Comandos |
|---|---|
| backend | `make test` · `docker compose run --rm test ruff check .` |
| web | `npm test` · `npm run typecheck` · `npm run lint` · `npm run build` |
| mobile | `npm test` · `npm run typecheck` · `npm run lint` |
| keycloak | `./scripts/smoke.sh` |

A CI (GitHub Actions) roda nos repositórios originais; os workflows estão versionados dentro de cada pasta (`<pasta>/.github/workflows/`).

## O que é simulado

O que é real: a API na AWS com banco, o agente de voz no LiveKit, a ligação SIP ao recebedor (por ação do visitante na demo), os eventos ao vivo e o cálculo da estadia no servidor. O que é simulado:

- **Login:** sem senha. `/auth/sso` emite um JWT assinado para um perfil do seed. O login real com Keycloak é protótipo: roda localmente, não está ligado à demo e o backend ainda não valida o token dele.
- **GPS e frota:** a Demo do painel tem oito caminhões e cinco recebedores fictícios; o seed do backend tem motoristas e rotas de demonstração.
- **Documentos fiscais:** NF-e e CT-e são MOCK (`mock: true`), separados dos anexos reais que o CCO envia.
- **Modo Demo do painel e modo Mock do app:** rodam no navegador e no aparelho, com dados fictícios e sem enviar nada à API.

Listas completas: [web](rodar-web/README.md#o-que-é-simulado), [backend](rodar-backend/README.md#simulado--pré-existente-e5e8) e [mobile](rodar-mobile/README.md#o-que-é-simulado).

## Estrutura do repositório

```text
.
├── rodar-web/         painel do CCO, site público e demo do app no navegador
│   ├── src/           features por domínio (monitoring, dispatch, trips, analytics, home…)
│   └── docs/          arquitetura, integração com o backend, regras da Demo, design
├── rodar-backend/
│   ├── backend/app/   domínio, serviços, conectores EDI, integrações (LiveKit, Twilio) e API
│   ├── infra/         OpenTofu da AWS (ECS Fargate, RDS, CloudFront)
│   └── evidence/      validação ponta a ponta e rastreabilidade
├── rodar-mobile/
│   ├── src/           telas, voz, outbox offline e cliente da API
│   └── docs/          arquitetura, regras, design e teste no celular
└── rodar-keycloak/
    ├── realm/         realm rodar, clients e transportadoras (organizations.conf)
    └── themes/        tema de login RODAR (PT/EN)
```

## Documentação

| Parte | Documentos |
|---|---|
| web | [arquitetura](rodar-web/docs/ARQUITETURA.md) · [integração com o backend](rodar-web/docs/INTEGRACAO-BACKEND.md) · [modelo mobile](rodar-web/docs/CONTRATO-MOBILE.md) · [regras da Demo](rodar-web/docs/REGRAS-DE-NEGOCIO.md) · [design](rodar-web/docs/DESIGN.md) |
| backend | [README completo](rodar-backend/README.md) (contrato de API, segurança, o que falta para produção) · [infra AWS](rodar-backend/infra/README.md) · [validação](rodar-backend/evidence/validacao.md) · [rastreabilidade](rodar-backend/evidence/rastreabilidade.md) |
| mobile | [arquitetura](rodar-mobile/docs/ARQUITETURA.md) · [regras](rodar-mobile/docs/REGRAS-DE-NEGOCIO.md) · [design](rodar-mobile/docs/DESIGN.md) · [teste no celular](rodar-mobile/docs/E2E-CELULAR.md) |
| keycloak | [estrutura](rodar-keycloak/docs/ESTRUTURA.md) · [ADR do realm, clients e organizações](rodar-keycloak/docs/adr/0001-estrutura-realm-clients-organizations.md) |

## Histórico e licença

O projeto começou como *AvisAI*, em 21–22/11/2026, e continua como **RODAR** no Hack Brasil 2026, na trilha Logística & automação; o AvisAI virou o nome do agente de voz. Os repositórios foram criados a partir de 22/11/2026, depois da abertura oficial do evento, e todo o histórico de commits de cada um está preservado aqui (`git log` mostra os commits originais, com autores e datas). Time: **Henry, Lucas, Jeferson e Eduardo**.

[MIT](LICENSE), a mesma licença de cada parte.
