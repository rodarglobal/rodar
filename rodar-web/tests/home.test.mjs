import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loaderTarget, nextDisplayed, loaderStage, formatCounter, tickDashArray, fleetRecovery, heroRecord, clockLabel, durationLabel, HOME_SOURCES, HOME_SOURCE_GROUPS, LOADER_MIN_MS, LOADER_MAX_MS, LOADER_HOLD_MS, LOADER_EXIT_MS } from '../.cache/tests/features/home/model.js';
import { CABIN_FIT, sampleHomeTimeline, storyLineAt } from '../.cache/tests/features/home/three/timeline.js';

const HOME_GLB_ASSETS = [
  {
    path: '../src/features/home/assets/rodar-truck-wireframe.glb',
    maxBytes: 800_000,
    roles: ['wheel', 'exhaust'],
  },
  {
    path: '../src/features/home/assets/rodar-brazil-topography.glb',
    maxBytes: 500_000,
    roles: [
      'brazil-topography-points',
      'brazil-topography-outline',
      'brazil-topography-contours',
    ],
  },
  {
    path: '../src/features/home/assets/rodar-world-wireframe.glb',
    maxBytes: 128_000,
    roles: ['world-shell', 'world-wireframe', 'world-points', 'world-coastline'],
  },
];

function readGlb(path) {
  const bytes = readFileSync(new URL(path, import.meta.url));
  assert.equal(bytes.subarray(0, 4).toString('ascii'), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  return { bytes, json };
}

test('assets 3D da home são GLBs compactos com os papéis esperados', () => {
  HOME_GLB_ASSETS.forEach(({ path, maxBytes, roles }) => {
    const { bytes, json } = readGlb(path);
    assert.ok(bytes.length <= maxBytes, `${path} excedeu ${maxBytes} bytes`);
    const metadata = JSON.stringify(json);
    roles.forEach((role) => assert.match(metadata, new RegExp(`"${role}"`)));
  });
});

test('home pré-carrega somente derivados web, nunca os modelos brutos', () => {
  const intro = readFileSync(
    new URL('../src/features/home/hooks/useHomeIntro.ts', import.meta.url),
    'utf8',
  );
  const mapAssets = readFileSync(
    new URL('../src/features/home/three/mapAssets.ts', import.meta.url),
    'utf8',
  );
  assert.match(intro, /HOME_TRUCK_WIREFRAME_URL/);
  assert.match(intro, /HOME_BRAZIL_TOPOGRAPHY_URL/);
  assert.match(intro, /HOME_WORLD_WIREFRAME_URL/);
  assert.doesNotMatch(`${intro}\n${mapAssets}`, /\.(?:stl|rar|obj|fbx)(?:\?url)?['"]/i);
});

test('hero reserva mais scroll e libera o mapa do texto em telas largas', () => {
  const css = readFileSync(
    new URL('../src/features/home/components/home.css', import.meta.url),
    'utf8',
  );
  assert.match(css, /\.home-experience\s*\{[^}]*height:\s*1400svh/s);
  assert.match(css, /@media \(min-width: 900px\)/);
  assert.match(css, /data-stage='brazil'[\s\S]*data-stage='world'[\s\S]*text-align:\s*left/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*height:\s*1150svh/);
});

test('globo balança mantendo o Brasil em destaque e colore os pontos conforme as rotas avançam', () => {
  const scene = readFileSync(
    new URL('../src/features/home/three/createHomeScene.ts', import.meta.url),
    'utf8',
  );
  assert.match(scene, /vertexColors:\s*true/);
  assert.match(scene, /setRouteProgress\(sample\.globeRoutes\)/);
  assert.match(scene, /globeSwayTime\s*\+=\s*deltaSeconds/);
  assert.match(scene, /globe\.group\.add\(brazil\.anchor\)/);
  assert.match(scene, /drive\s*>\s*0\.001\s*\|\|\s*globeVisible/);
});

test('contador só chega a 100 com arquivos prontos e tempo mínimo cumprido', () => {
  assert.equal(loaderTarget(1, 0), 0);
  assert.equal(loaderTarget(1, LOADER_MIN_MS / 2), 50);
  assert.equal(loaderTarget(1, LOADER_MIN_MS), 100);
  assert.equal(loaderTarget(0.4, LOADER_MIN_MS * 2), 40);
  assert.equal(loaderTarget(0.999, LOADER_MIN_MS * 2), 99);
});

test('limite de segurança libera a página mesmo com arquivo lento ou progresso inválido', () => {
  assert.equal(loaderTarget(0, LOADER_MAX_MS), 100);
  assert.equal(loaderTarget(Number.NaN, LOADER_MAX_MS - 1), 0);
  assert.equal(loaderTarget(-3, LOADER_MIN_MS), 0);
  assert.equal(loaderTarget(7, LOADER_MIN_MS), 100);
  assert.equal(loaderTarget(1, 10, 0), 100);
});

test('valor exibido avança em passos, nunca recua e nunca passa do alvo', () => {
  assert.equal(nextDisplayed(10, 5), 10);
  assert.equal(nextDisplayed(10, 10), 10);
  assert.equal(nextDisplayed(99, 100), 100);
  let shown = 0;
  const seen = [];
  while (shown < 100) { shown = nextDisplayed(shown, 100); seen.push(shown); }
  assert.ok(seen.length > 5, 'deve haver passos visíveis');
  assert.ok(seen.every((value, i) => i === 0 || value > seen[i - 1]));
  assert.equal(seen.at(-1), 100);
});

test('etapas e contador formatado cobrem as fronteiras', () => {
  assert.equal(loaderStage(0), 'routes');
  assert.equal(loaderStage(35), 'routes');
  assert.equal(loaderStage(36), 'fleet');
  assert.equal(loaderStage(71), 'cco');
  assert.equal(loaderStage(100), 'ready');
  assert.equal(formatCounter(7), '07');
  assert.equal(formatCounter(100), '100');
  assert.equal(formatCounter(-1), '00');
  assert.equal(formatCounter(Number.NaN), '00');
});

test('marcações do anel fecham a volta completa', () => {
  const [on, off] = tickDashArray(209, 120).split(' ').map(Number);
  assert.ok(Math.abs((on + off) * 120 - 2 * Math.PI * 209) < 0.2);
});

test('timeline mantém a narrativa chip, celular, caminhão, Brasil e mundo', () => {
  assert.equal(sampleHomeTimeline(0).stage, 'chip');
  assert.equal(sampleHomeTimeline(0.2).stage, 'phone');
  assert.equal(sampleHomeTimeline(0.5).stage, 'truck');
  assert.equal(sampleHomeTimeline(0.72).stage, 'brazil');
  assert.equal(sampleHomeTimeline(0.94).stage, 'world');
  assert.equal(sampleHomeTimeline(-10).progress, 0);
  assert.equal(sampleHomeTimeline(10).progress, 1);
});

test('objetos se transformam na mesma timeline sem saltos de câmera', () => {
  const bareMark = sampleHomeTimeline(0);
  const processor = sampleHomeTimeline(0.08);
  assert.ok(bareMark.chipOpacity < processor.chipOpacity);
  assert.ok(processor.chipTraceProgress > 0.5);

  const solidPhone = sampleHomeTimeline(0.25);
  const wirePhone = sampleHomeTimeline(0.38);
  assert.ok(solidPhone.phoneSolidOpacity > wirePhone.phoneSolidOpacity);
  assert.ok(solidPhone.phoneWireOpacity < wirePhone.phoneWireOpacity);
  assert.ok(wirePhone.phoneScale < solidPhone.phoneScale);
  const mountedPhone = sampleHomeTimeline(0.29);
  assert.ok(mountedPhone.cabinOpacity > 0.9);
  assert.ok(mountedPhone.phoneScale <= 0.055, 'celular montado precisa manter proporção realista');
  assert.ok(
    Math.hypot(...mountedPhone.cameraPosition.map(
      (value, index) => value - mountedPhone.cameraTarget[index],
    )) > 3.5 * CABIN_FIT.scale,
    'câmera frontal não pode deformar a cabine por excesso de proximidade',
  );
  assert.equal(sampleHomeTimeline(0.45).cabinOpacity, 0);
  assert.ok(wirePhone.truckWireOpacity > wirePhone.truckSolidOpacity);
  assert.equal(sampleHomeTimeline(0.43).phoneBodyOpacity, 0);
  assert.ok(sampleHomeTimeline(0.5).driveIntensity > 0.95);
  assert.ok(sampleHomeTimeline(0.5).driveGridOpacity > 0.9);
  assert.equal(sampleHomeTimeline(0.85).driveIntensity, 0);

  const beforeWire = sampleHomeTimeline(0.29);
  const afterWire = sampleHomeTimeline(0.36);
  assert.ok(beforeWire.truckSolidOpacity > afterWire.truckSolidOpacity);
  assert.ok(beforeWire.truckWireOpacity < afterWire.truckWireOpacity);

  const beforeBoundary = sampleHomeTimeline(0.7599).cameraPosition;
  const afterBoundary = sampleHomeTimeline(0.7601).cameraPosition;
  const delta = Math.hypot(...beforeBoundary.map((value, index) => value - afterBoundary[index]));
  assert.ok(delta < 0.1, `a câmera saltou ${delta}`);

  const transfer = sampleHomeTimeline(0.9);
  assert.ok(transfer.brazilOpacity > 0);
  assert.ok(transfer.globeOpacity > 0);
  assert.ok(transfer.brazilMorph > 0 && transfer.brazilMorph < 1);
  assert.equal(sampleHomeTimeline(0.5).worldZoom, 0, 'caminhão começa em escala real na estrada');
  const zooming = sampleHomeTimeline(0.68);
  assert.ok(zooming.worldZoom > 0 && zooming.worldZoom < 1 && zooming.truckOpacity > 0,
    'caminhão encolhe sobre o mapa enquanto a câmera afasta');
  assert.equal(sampleHomeTimeline(0.82).worldZoom, 1);
  const finale = sampleHomeTimeline(1);
  assert.equal(finale.brazilOpacity, 1, 'Brasil precisa terminar destacado no globo');
  assert.equal(finale.brazilMorph, 1);

  const routesBeginning = sampleHomeTimeline(0.89).globeRoutes;
  const routesMiddle = sampleHomeTimeline(0.94).globeRoutes;
  const routesComplete = sampleHomeTimeline(0.999).globeRoutes;
  assert.ok(routesBeginning > 0);
  assert.ok(routesMiddle > routesBeginning && routesMiddle < routesComplete);
  assert.equal(routesComplete, 1);
});

test('texto digitado revela uma linha por etapa e destaca o caractere corrente', () => {
  const beginning = storyLineAt(0.012);
  const typed = storyLineAt(0.09);
  const world = storyLineAt(0.98);
  assert.equal(beginning.line.stage, 'chip');
  assert.equal(typed.reveal, 1);
  assert.equal(world.line.stage, 'world');
  assert.equal(world.reveal, 1);
});

test('calculadora da home usa a regra de estadia (R5) e 22 dias úteis', () => {
  const result = fleetRecovery({ trucks: 20, deliveriesPerDay: 1.5, lateShare: 0.35, extraHours: 2, loadTons: 22 });
  assert.equal(result.lateDeliveries, 231);
  assert.equal(result.stoppedHours, 462);
  assert.equal(result.perDelivery, 110);
  assert.equal(result.monthly, 25410);
  assert.equal(result.yearly, 304920);
  assert.equal(fleetRecovery({ trucks: 10, deliveriesPerDay: 1, lateShare: 0, extraHours: 3, loadTons: 20 }).monthly, 0);
});

test('primeira tela: o registro de exemplo usa a regra de estadia (R5) e bate com o IER de 11h40', () => {
  const record = heroRecord();
  // 30 t, 11h40 de espera: 6h40 além da franquia, cobradas como 7 h × 30 t × R$ 2,50.
  assert.equal(record.stay, 525);
  assert.equal(durationLabel(record.waitedMin), '11h40');
  assert.equal(durationLabel(record.excessMin), '6h40');
  assert.equal(record.insideWindow, true);
  // Chegou às 20:40 e descarregou às 08:20 do dia seguinte.
  assert.deepEqual([clockLabel(record.arrivedAtMin), clockLabel(record.unloadedAtMin), record.unloadedNextDay], ['20:40', '08:20', true]);
});

test('primeira tela: espera dentro da franquia não gera estadia, e chegada fora da janela é dita como tal', () => {
  const record = heroRecord({ capacityTons: 30, noticeAtMin: 600, windowStartMin: 660, windowEndMin: 720, arrivedAtMin: 780, waitedMin: 240 });
  assert.deepEqual([record.stay, record.excessMin, record.insideWindow, record.unloadedNextDay], [0, 0, false, false]);
  assert.equal(clockLabel(record.unloadedAtMin), '17:00');
  assert.deepEqual([clockLabel(0), clockLabel(1439), clockLabel(1440), durationLabel(0), durationLabel(65)], ['00:00', '23:59', '00:00', '0h00', '1h05']);
});

test('primeira tela: a página fica com um único título principal, o da primeira tela', () => {
  // A paridade de textos entre pt-BR e en é garantida pelo tipo (`homeEn: typeof homePt`), no typecheck.
  const hero = readFileSync(new URL('../src/features/home/components/HomeHero.tsx', import.meta.url), 'utf8');
  const experience = readFileSync(new URL('../src/features/home/components/HomeExperience.tsx', import.meta.url), 'utf8');
  assert.equal((hero.match(/<h1[\s>]/g) ?? []).length, 1);
  assert.equal((experience.match(/<h1[\s>]/g) ?? []).length, 0);
});

test('home: os botões de demo entram direto, sem passar pela tela de login', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  for (const file of ['HomeHero', 'HomeNav', 'HomeFooter', 'HomePlatform']) {
    const source = read(`../src/features/home/components/${file}.tsx`);
    assert.doesNotMatch(source, /to="\/login"/, file);
    assert.match(source, /to=\{DEMO_ENTRY\}/, file);
  }
  const router = read('../src/app/router.tsx');
  assert.match(router, /<Route path=\{DEMO_ENTRY\} element=\{<DemoEntryRoute \/>\} \/>/);
  // A tela de login continua existindo, para quem vai conectar à API.
  assert.match(router, /<Route path="\/login" element=\{<LoginRoute \/>\} \/>/);
  assert.match(read('../src/lib/routes.ts'), /DEMO_ENTRY = '\/demo'/);
  // A raiz do endereço e os caminhos desconhecidos abrem a home para quem não entrou, não o login.
  assert.match(router, /<Route path="\/" element=\{<RootRoute \/>\} \/>/);
  assert.match(router, /<Route path="\*" element=\{<RootRoute \/>\} \/>/);
  assert.match(router, /session \? APP_ROUTES\.dashboard : '\/home'/);
});

test('fontes: cada número da home aponta para um documento público, com texto nos dois idiomas', () => {
  const keys = HOME_SOURCES.map((source) => source.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const source of HOME_SOURCES) {
    assert.match(source.url, /^https:\/\/[a-z0-9.-]+\//, source.key);
    assert.ok(HOME_SOURCE_GROUPS.includes(source.group), source.key);
  }
  for (const group of HOME_SOURCE_GROUPS) assert.ok(HOME_SOURCES.some((source) => source.group === group), group);
  // Os textos ficam em home.sources.items.<key>, em pt-BR e en.
  const locale = readFileSync(new URL('../src/assets/locales/home.ts', import.meta.url), 'utf8');
  for (const key of keys) {
    const blocks = locale.match(new RegExp(`\\n      ${key}: \\{\\n        fact: '[^']+',\\n        detail: '[^']+',\\n        name: '[^']+',`, 'g')) ?? [];
    assert.equal(blocks.length, 2, key);
  }
  // A página leva às fontes pelo menu e pela primeira tela.
  const read = (file) => readFileSync(new URL(`../src/features/home/components/${file}.tsx`, import.meta.url), 'utf8');
  assert.match(read('HomeNav'), /href="#fontes"/);
  assert.match(read('HomeHero'), /href="#fontes"/);
  assert.match(read('HomeSections'), /id="fontes"/);
});

test('home: a tela de carregamento é curta e não prende a primeira tela aos modelos 3D', () => {
  // Menos de um segundo e meio até a página aparecer com tudo em cache; no máximo ~3 s com arquivo lento.
  assert.ok(LOADER_MIN_MS + LOADER_HOLD_MS + LOADER_EXIT_MS <= 1500);
  assert.ok(LOADER_MAX_MS <= 3000 && LOADER_MAX_MS > LOADER_MIN_MS * 2);
});

test('home: os cartões de por onde começar listam o que entra, sem bloco decorativo vazio', () => {
  const sections = readFileSync(new URL('../src/features/home/components/HomeSections.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/features/home/components/landing.css', import.meta.url), 'utf8');
  assert.doesNotMatch(`${sections}\n${css}`, /home-start-art/);
  assert.match(sections, /home-start-includes/);
  const locale = readFileSync(new URL('../src/assets/locales/home.ts', import.meta.url), 'utf8');
  assert.equal((locale.match(/includes: \[[^\]]+\]/g) ?? []).length, 6);
  // A calculadora não promete recuperar dinheiro: mostra a estadia que a espera gera.
  assert.doesNotMatch(locale, /sua frota recupera|your fleet recovers/);
});

import { homeStaticBlocks, homeStaticHtml, homeStaticMarkdown, interpolate } from '../.cache/tests/features/home/staticContent.js';

test('versão em texto da home: completa, sem marcador sobrando e com as fontes', () => {
  const blocks = homeStaticBlocks();
  const markdown = homeStaticMarkdown(blocks);
  const html = homeStaticHtml(blocks);
  assert.doesNotMatch(markdown, /\{\{\w+\}\}/);
  for (const source of HOME_SOURCES) {
    assert.ok(markdown.includes(source.url), `fonte ${source.key} no markdown`);
    assert.ok(html.includes(`href="${source.url}"`), `fonte ${source.key} no HTML`);
  }
  assert.match(markdown, /R\$\s525,00/);
  assert.match(markdown, /6h40 além da franquia viram 7 h cobradas/);
  assert.match(markdown, /\/mobile-web/);
  assert.match(markdown, /11h40/);
  assert.match(markdown, /Sorocaba/);
  assert.match(markdown, /Itu \(SP\)/);
  assert.match(markdown, /evidence\/validacao-campo\.md/);
  assert.match(markdown, /\/dashboard\/mobile-demo/);
  assert.match(markdown, /Coordenador de transporte da Heineken/);
  assert.match(markdown, /14 dos 20 motoristas/);
  assert.match(markdown, /SAM de R\$ 121,4 mi/);
  assert.match(markdown, /SETCESP, sindicato das transportadoras/);
  // Visível sem JavaScript (nada de recorte de 1 px) e com o mesmo H1 da página renderizada.
  assert.match(html, /^<div id="rodar-texto" style="[^"]*"><header><nav [^>]*>.*<\/nav><\/header><main><h1>Seu caminhão ficou 11h40 na doca\. Agora isso tem registro\.<\/h1>/);
  assert.doesNotMatch(html, /clip-path|width:1px|position:absolute/);
  assert.equal((html.match(/<h1>/g) ?? []).length, 1);
  assert.match(html, /<\/main><footer><p>.*<\/p><\/footer><\/div>$/);
  assert.doesNotMatch(html, /<script/i);
});

test('cada tela da demo tem HTML próprio, com o H1 que a tela mostra e o vercel.json apontando para ele', async () => {
  const { staticRoutePages } = await import('../.cache/tests/features/home/staticContent.js');
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const ptBR = JSON.parse(read('../src/assets/locales/pt-BR.json'));
  const expected = {
    '/dashboard': read('../src/assets/locales/monitoring.ts').match(/^ {2}title: '([^']+)'/m)[1],
    '/dashboard/mobile-demo': ptBR.mobileDemo.title,
    '/mobile-web': read('../src/assets/locales/mobile-web.ts').match(/^ {2}title: '([^']+)'/m)[1],
    '/login': ptBR.auth.title,
  };
  const pages = staticRoutePages();
  assert.deepEqual(pages.map((page) => page.path).sort(), Object.keys(expected).sort());
  const rewrites = JSON.parse(read('../vercel.json')).rewrites;
  for (const page of pages) {
    assert.equal(page.h1, expected[page.path], `H1 de ${page.path}`);
    assert.equal((page.html.match(/<h1>/g) ?? []).length, 1);
    assert.match(page.html, /href="https:\/\/rodar-web-beta\.vercel\.app\/home"/);
    assert.ok(rewrites.some((rule) => rule.source === page.path && rule.destination === `/${page.file}`), `rewrite de ${page.path}`);
  }
  assert.equal(rewrites.at(-1).destination, '/index.html');
});

test('robots.txt cita os robôs de IA pelo nome e aponta o sitemap', () => {
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'FirecrawlAgent']) {
    assert.match(robots, new RegExp(`^User-agent: ${bot}\\nAllow: /$`, 'm'));
  }
  assert.doesNotMatch(robots, /Disallow/);
  assert.match(robots, /^Sitemap: https:\/\/rodar-web-beta\.vercel\.app\/sitemap\.xml$/m);
});

test('interpolate troca as chaves conhecidas e preserva as desconhecidas', () => {
  assert.equal(interpolate('{{a}} e {{b}}', { a: 1 }), '1 e {{b}}');
});
