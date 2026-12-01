# RODAR Web · Design

Painel escuro de CCO com mapa como área principal, inspirado na referência visual de monitoramento da frota e na paleta da Agora, com identidade RODAR. Os tokens ficam no `@theme` de `src/index.css`, após `@import "tailwindcss";`; `src/cco.css` organiza o shell e o Dashboard. Não há `tailwind.config.js` nem `postcss.config.js`.

A interface identifica a fonte operacional **API** ou **Demo**. No modo API, métricas/ranking e anexos usam o servidor; SSO, NF-e/CT-e e complementos ilustrativos continuam marcados como **MOCK**. Cor ou aparência semelhante não substitui a indicação de origem.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `brand-500` | `#099DFD` | Ação primária e links |
| `brand-600` | `#0780D0` | Hover e ação pressionada |
| `brand-50` | `#E6F5FF` | Destaque suave |
| `ink-950` | `#0B1220` | Fundo da aplicação |
| `ink-900` | `#121A2B` | Cards e menu lateral |
| `ink-800` | `#1A2438` | Campos e superfícies internas |
| `ink-700` | `#2A3550` | Bordas e divisores |
| `ink-300` | `#A7B1C6` | Texto secundário |
| `ink-50` | `#F4F6FA` | Texto principal |
| `wait-500` | `#F5A524` | Espera e estadia |
| `alert-500` | `#F04438` | Escalada e falha de atendimento |
| `ok-500` | `#17B26A` | Task assumida e descarga confirmada |
| `rodar-400` | `#9BE22D` | Destaque da marca RODAR na home pública |
| `rodar-mark` | `#A2F200` | Símbolo RODAR (bloco lima com o "R" vazado); só para a marca |
| `night-950` | `#050806` | Fundo da home pública e do carregamento |
| `paper-50` | `#F3F5F2` | Fundo das seções claras da home pública |
| `paper-100` | `#E7EBE6` | Cards e campos nas seções claras |
| `paper-200` | `#D6DDD6` | Bordas e divisores nas seções claras |
| `paper-400` | `#B7C0B8` | Texto ainda não revelado e etapas inativas |
| `paper-600` | `#5A655C` | Texto secundário nas seções claras |
| `forest-950` | `#0F2A22` | Superfícies escuras: resultado da calculadora, contato e rodapé |
| `forest-800` | `#1D4033` | Superfície interna sobre `forest-950` |
| `moss-600` | `#4F5D47` | Card "Na estrada" da plataforma |
| `rodar-600` | `#5F9E0F` | Destaque da marca sobre fundo claro (contraste AA para texto grande) |
| `font-sans` | Inter, sans-serif | Texto e controles |
| `font-display` | Space Grotesk, sans-serif | Títulos, relógio e números |
| `font-brand` | Kumbh Sans 750 | Palavra "RODAR" da assinatura, só na marca |
| `font-mono` | monoespaçada do sistema | Contador e rótulos técnicos da home (sem fonte externa) |
| `radius-card` | 12 px | Cards |
| `radius-input` | 8 px | Campos e botões |

**Tema claro do painel:** o escuro é o padrão; o botão sol/lua na barra superior alterna o tema e a escolha fica salva no navegador (`rodar.theme`, `src/lib/theme.ts`). O `Layout` grava `data-theme` no `<html>` só enquanto o painel está montado, então home, login e o app mobile mantêm o visual próprio. Em `:root[data-theme='light']` (`src/index.css`) os tokens `ink-*` trocam de valor mantendo o papel (950 = fundo, 900 = card, 800 = campo, 700 = borda, 300 = texto secundário, 50 = texto principal); `wait-500`, `alert-500`, `ok-500` e `rodar-400` escurecem para contraste AA como texto sobre fundo claro; `rodar-mark` passa a `rodar-600`. O Google Maps acompanha o tema (`colorScheme`), recriando o mapa na troca.

| Token semântico | Escuro | Claro | Uso |
|---|---|---|---|
| `on-accent` | `#F6F8F6` | `#F6F8F6` | Texto sobre fundo sólido `brand-500` |
| `on-wait` | `#050806` | `#FFFFFF` | Texto sobre fundo sólido `wait-500` |
| `depth` | `#090B09` | `rgb(17 21 17 / .28)` | Sombras de painéis flutuantes e toasts |

Texto sobre fundo sólido de acento nunca herda `ink-50`: usa `on-accent`/`on-wait`, senão inverte junto com o tema.

Fontes da aplicação são locais, sem requisições ao Google Fonts para carregá-las.

**Marca:** o símbolo e a assinatura ficam em `src/components/RodarLogo.tsx` (`RodarMark` e `RodarLogo`), a partir de `docs/RODAR-telas/marca/rodar-icone.svg`. O "R" do símbolo é vazado e mostra o fundo. Na assinatura, a palavra "RODAR" (Kumbh Sans 750, espaçamento 0,01 em, cor `ink-50`) tem altura de maiúscula ≈ 0,53 × a altura do símbolo e fica a ≈ 0,2 × essa altura dele. A barra superior do painel mostra o símbolo com “RODAR · CCO”; a home e o login mostram a assinatura. O SDK do Google Maps faz suas próprias requisições externas para o mapa. Espaçamento usa múltiplos de 4 px; números de KPIs e tempo recebem destaque sem competir com as ações da fila.

## Telas e componentes

- **Home pública (`/home`):** carregamento com anel de 120 marcações que acendem conforme o progresso, contador `[ 00 ]`–`[ 100 ]`, etapa textual (rotas, frota, CCO, pronto) e coordenadas do CCO. O progresso é anunciado como `progressbar` com valor e etapa; a cor não comunica sozinha. Na saída, o anel encolhe até o centro e o símbolo RODAR da abertura assume o mesmo lugar. Rolagem suave por Lenis, desligada com movimento reduzido.
- **Login:** card à esquerda e, à direita (acima no celular), globo 3D com o mesmo mundo e relevo do Brasil da home, a malha de rotas rodoviárias desenhada em sequência, caminhões em rota e o CCO em São Paulo pulsando; a legenda nomeia cada elemento por texto e forma, não só por cor, e o movimento para com `prefers-reduced-motion`. O card mostra RODAR, contexto do CCO, e-mail no modo API, ação SSO e indicação explícita de autenticação MOCK. Carregamento/erro não vira sessão fictícia automaticamente.
- **Shell (`/dashboard`):** barra superior única, sem sidebar (mockups em `docs/RODAR-telas/dashboard`): marca “RODAR · CCO”, navegação Monitoramento / Trip dispatch / Análises / Demo mobile, relógio, conexão, simulação da Demo, idioma e perfil. O espaço principal pertence à operação da frota.
- **Monitoramento (`/dashboard`, mockup 02):** em telas desktop, faixa de KPIs fixa e navegação por setas entre a fila/mapa/veículo e a grade de viagens/janelas de doca, sem rolagem vertical da página. Fila, mapa e veículo ocupam a mesma altura; dados longos rolam dentro dos próprios painéis. Em telas estreitas, as telas empilham e a página mantém rolagem natural. Alertas, KPIs e docas são derivados em `src/features/monitoring/model.ts` só de dados existentes; no modo API, campos sem fonte (velocidade, espera sem estadia) aparecem como “—”.
- **Trip dispatch (`/dashboard/dispatch`, mockup 03):** cartões de filtro (Todos, Rota editável, Em rota, No recebedor, Disponível) que também mostram a contagem; tabela de motoristas com avatar de iniciais, placa, status por texto e cor, rota, janela de descarga, regra de tentativas do AI e ação. Em rota e no recebedor ficam travadas (cadeado + texto). “Editar rota” abre o painel lateral com origem e entrega, troca de motorista e arquivos; paradas extras não são simuladas enquanto o backend não as aceitar.
- **Cadastrar viagem (`/dashboard/dispatch/new`, mockup 04):** navegação das 4 etapas à esquerda (✓ e texto quando concluída), cartões das etapas ao centro e resumo fixo à direita com o pior caso de ligações ao recebedor. Cadastro de motorista novo, convite SMS, paradas extras e regras do agente por viagem aparecem como pendências do backend, sem simulação; as regras atuais são mostradas só para leitura.
- **Análises (`/dashboard/metrics`, mockup 05):** barra de filtros (período segmentado, recebedor, motorista, ocorrência) com estado dos filtros por texto; 10 indicadores; funil dos avisos, barras Agente × CCO por dia (legenda e rótulo por barra, não só cor) e ocorrências por tipo; abas com contagem e tabela por aba, transcrição expansível e exportação CSV (`;`, BOM UTF-8). Regras em `src/features/analytics/model.ts`; no modo API, séries que o servidor não fornece aparecem como aviso, nunca reconstruídas.
- **Motorista e viagem (`/dashboard/trips/:id`, mockup 06):** cabeçalho compacto com motorista, placa e status; à esquerda e no topo, Motorista; ao centro e no topo, Últimos 7 dias; abaixo, mapa à esquerda e dossiê mais largo ao centro; à direita, a linha do tempo “Tudo o que aconteceu na viagem”, ocupando as duas linhas. A tabela separada “Onde parou” não é exibida; suas ocorrências permanecem na linha do tempo e no mapa. A tela não repete dados do veículo, subtítulo/doca, link “Ver no mapa” nem conversa com o motorista. Em telas estreitas, os blocos empilham e a linha do tempo passa para baixo.
- **Dashboard:** quatro indicadores resumidos acima; painel de monitoramento em largura; fila de Tasks e eventos abaixo; resumo de desempenho ao fim. API preserva rótulos/unidades do backend: escaladas históricas, contatos resolvidos e latência LLM; nulos são `—`.
- **Monitoramento:** barra de busca/filtros, lista da frota à esquerda, mapa no centro e dossiê do caminhão selecionado à direita. Seleção pela lista, rota ou marcador destaca a mesma viagem; a busca também encontra números de nota. Na Demo, o caminho percorrido é contínuo e o restante tracejado; Seguir centraliza o caminhão e sua orientação acompanha os segmentos. No modo API, posições ausentes recebem rótulo explícito e o trajeto mantém a geometria recebida.
- **Google Maps:** mapa base real com origem e destinos. A Demo usa snapshots OSRM/OpenStreetMap e avanço simulado; API usa o `trajeto` e último GPS do backend. Uma linha fornecida pelo seed não é apresentada como caminho rodoviário validado.
- **Dossiê:** campos de rota API, NF-e/CT-e recebidas como MOCK, anexos reais e pedidos/respostas da central. Metadados fiscais sem `fileUri` não recebem download fictício; arquivos binários têm nome, categoria, tamanho e ação própria. Complementos ilustrativos mantêm selo MOCK.
- **Tasks:** status, placa, recebedor, tempo parado, estadia, tentativas e **Assumir**. API usa a contagem e o resumo do servidor, com ação pendente/erro; Demo usa suas regras locais.
- **Métricas:** Demo usa seus KPIs/gráficos; API usa indicadores do backend com atualização/erro/desatualização e amostras. Sem série temporal ou estadia cobrada, mostrar indisponibilidade em vez de gráfico preenchido por mock.
- **Recebedores:** Demo mantém espera típica/selo acima da franquia; API mostra ranking agrupado e ordenado pelo servidor, sem aplicar o selo de 300 min da Demo.
- **Alertas e ligações:** alertas do motorista mostram prioridade por texto e cor, toast e som para crítico. No Dashboard, selecionar um alerta API abre e destaca o compositor **Mensagem do operador** para a mesma viagem; o envio usa a thread persistida e a fala do agente, sem registrar uma entrega fictícia. A cascata do agente exibe Twilio, fallback LiveKit, atendimento ou escalada, sem inferir sucesso.
- **Viagem:** estado, motorista/destino, mapa específico, dossiê, estadia, eventos e ligações filtrados por ID. API oferece **Confirmar descarga** conforme o estado recebido, com pendência/erro visível. Viagem ausente oferece retorno ao Dashboard.
- **Rotas e anexos:** `/dispatch` publica para perfis de motorista já vinculados e permite reatribuição. Upload real tem campo de arquivo, categoria/descrição, limite/formato, pendência/erro e download por ID; ações não se repetem automaticamente. Demo identifica a indisponibilidade dessas ações do backend.
- **Demo mobile pública (`/mobile-web`):** prévia responsiva do app do motorista com login de perfil fictício, viagem, mapa vetorial, documentos, conversa com o CCO, fila e escalonamento. Comandos de voz são frases de demonstração selecionáveis; não há captura de microfone ou chamadas de API. A leitura opcional das respostas usa a síntese de voz do navegador. Interface e falas estão em pt-BR e inglês. Em modo Demo, `/dashboard/mobile-demo` reutiliza o monitoramento e mostra o app ao lado, ou abaixo em telas estreitas; as ações do motorista usam a mesma viagem do painel e atualizam rota, chamadas, Tasks e eventos. Os controles permitem exibir ambos ou focar apenas o app. Durante o tour, o relógio automático da operação fica pausado para preservar as etapas; os avanços apresentados ocorrem por ação explícita e, ao terminar ou pular, o estado anterior do relógio é restaurado. No modo API, a prévia fica separada e não escreve dados fictícios no servidor.

## Responsividade e acessibilidade

A navegação fica na barra superior; abaixo de 1100 px ela desce para uma faixa horizontal rolável, e idioma, simulação e sair permanecem no cabeçalho.

O monitoramento redistribui lista, mapa e dossiê em telas menores, mantendo acesso a filtros e seleção. Fila/eventos e resumo de KPIs viram menos colunas. Tabelas largas permitem rolagem sem ultrapassar a tela.

Cor nunca comunica sozinha. Fases, resultados, fontes de eventos e status têm rótulos traduzidos. Elementos interativos usam foco visível e nomes acessíveis; os marcadores de caminhão podem ser operados por teclado. O slider tem rótulo e percentual explícitos. Gráficos mostram legendas e valores com unidade.

O painel do mapa tem estados traduzidos para carregamento, chave ausente e falha do SDK. Sem chave, mostra uma visão vetorial local das mesmas geometrias e informa a limitação, mantendo lista, seleção e dossiê disponíveis. As rotas da demo são identificadas como locais; não há aviso de dependência de Routes API. A indisponibilidade do mapa não bloqueia a fila, o relógio ou as demais telas.

O modo API apresenta carregamento inicial, erro e **Tentar novamente**, sem substituir a operação pela Demo. **Usar demo** exige escolha explícita. A conexão SSE interrompida identifica o estado como desatualizado; controles não fingem avanço de GPS, estadia ou eventos recebidos. Mensagens e ações usam pt-BR/en e continuam acessíveis por teclado.

Na Demo, os controles abrem pelo botão **“Simulação”** no cabeçalho, por teclado ou clique. O painel tem borda tracejada e o título **“Controles da demo (simulação)”**; inclui pausar/continuar, velocidade da simulação (0.5x/1x/2x, afeta eventos e o deslocamento dos veículos no mapa) e chance de resposta do operador. Esses controles não alteram o backend.

## Traduções e formatos

pt-BR e inglês cobrem interface, estados, canais e resultados da Demo. Identificadores como placas permanecem iguais. Mensagens e transcrições recebidas da API preservam o conteúdo original, sem tradução inventada. Data, hora, números, percentuais e moeda usam o idioma selecionado; valores de estadia permanecem denominados em BRL e valores API não são recalculados.

O idioma inicial é pt-BR; a escolha do visitante (seletor PT/EN no cabeçalho do painel ou na navegação da home) fica salva no navegador e vale nas próximas visitas. A troca no cabeçalho atualiza evidências geradas pela Demo e os rótulos próprios do painel do mapa. Os controles e textos internos do SDK Google seguem o idioma escolhido no carregamento inicial; mudar o idioma da aplicação não recarrega o SDK.
