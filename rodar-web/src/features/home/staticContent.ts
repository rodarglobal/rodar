import { homePt } from '../../assets/locales/home.js';
import { BUSINESS, LANDING_CALCULATOR, LANDING_EXAMPLE } from '../../lib/config.js';
import { APP_ROUTES } from '../../lib/routes.js';
import { HOME_FIELD_EVIDENCE_URL, HOME_FIELD_REPORTS, HOME_FIELD_VOICES, HOME_SOURCES, HOME_SOURCE_GROUPS, clockLabel, durationLabel, fieldReportStay, heroRecord } from './model.js';

/**
 * Versão em texto da home, gerada no build (plugin em `vite.config.ts`) a partir dos mesmos textos (`home.ts`)
 * e números (`model.ts`, `config.ts`) que a página usa. Vai dentro do `#root` do `index.html` e em `/llms.txt`,
 * para leitores sem JavaScript, buscadores e ferramentas automáticas; o React substitui o `#root` ao montar.
 */
export const SITE_URL = 'https://rodar-web-beta.vercel.app';
export const API_DOCS_URL = 'https://d3fy4m7zwukr3x.cloudfront.net/docs';
export const REPO_URL = 'https://github.com/rodarglobal/rodar';
const TEAM_CONTACT_EMAIL = 'h3nry.almeida@gmail.com';

type Texts = typeof homePt;
type Inline = string | { text: string; href: string };
export type StaticBlock = { h: 1 | 2 | 3; text: string } | { p: Inline[] } | { ul: Inline[][] };

/** Troca `{{chave}}` pelos valores; chave sem valor fica como está, para o teste acusar. */
export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

const money = (value: number, digits = 2) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

export function homeStaticBlocks(t: Texts = homePt): StaticBlock[] {
  const record = heroRecord();
  const wait = durationLabel(record.waitedMin);
  const rate = money(BUSINESS.stayRatePerTonHour);
  const hours = BUSINESS.franchiseHours;
  const s = t.staticPage;
  const blocks: StaticBlock[] = [
    // O H1 é o mesmo da página com JavaScript (`HomeHero`), para quem compara as duas leituras.
    { h: 1, text: interpolate(t.hero.title, { wait }) },
    { p: [`${s.title}. ${s.intro}`] },
    { h: 2, text: s.linksTitle },
    { ul: [
      [`${s.links.home}: `, { text: `${SITE_URL}/home`, href: `${SITE_URL}/home` }],
      [`${s.links.mobileDemo}: `, { text: `${SITE_URL}${APP_ROUTES.mobileDemo}`, href: `${SITE_URL}${APP_ROUTES.mobileDemo}` }],
      [`${s.links.mobileWeb}: `, { text: `${SITE_URL}/mobile-web`, href: `${SITE_URL}/mobile-web` }],
      [`${s.links.dashboard}: `, { text: `${SITE_URL}${APP_ROUTES.dashboard}`, href: `${SITE_URL}${APP_ROUTES.dashboard}` }],
      [`${s.links.login}: `, { text: `${SITE_URL}/login`, href: `${SITE_URL}/login` }],
      [`${s.links.api}: `, { text: API_DOCS_URL, href: API_DOCS_URL }],
      [`${s.links.repo}: `, { text: REPO_URL, href: REPO_URL }],
    ] },

    { h: 2, text: s.heroTitle },
    { p: [t.hero.eyebrow] },
    { p: [t.hero.subtitle] },
    { p: [t.hero.note] },
    { p: [interpolate(t.hero.source, { wait })] },
    { h: 3, text: `${t.hero.record.title} (${t.hero.record.badge})` },
    { ul: [
      [`${t.hero.record.labels.notice}: ${interpolate(t.hero.record.values.notice, { time: clockLabel(record.noticeAtMin) })}`],
      [`${t.hero.record.labels.window}: ${interpolate(t.hero.record.values.window, { start: clockLabel(record.windowStartMin), end: clockLabel(record.windowEndMin) })}`],
      [`${t.hero.record.labels.arrival}: ${interpolate(record.insideWindow ? t.hero.record.values.arrivalInside : t.hero.record.values.arrivalOutside, { time: clockLabel(record.arrivedAtMin) })}`],
      [`${t.hero.record.labels.unload}: ${interpolate(record.unloadedNextDay ? t.hero.record.values.unloadNextDay : t.hero.record.values.unload, { time: clockLabel(record.unloadedAtMin) })}`],
      [`${t.hero.record.labels.wait}: ${interpolate(t.hero.record.values.wait, { wait, excess: durationLabel(record.excessMin) })}`],
      [`${t.hero.record.labels.reason}: ${t.hero.record.values.reason}`],
      [`${t.hero.record.total}: ${money(record.stay)}`],
    ] },
    { p: [interpolate(t.hero.record.rule, { tons: record.capacityTons, rate, hours })] },
    { p: [interpolate(s.fractionNote, { excess: durationLabel(record.excessMin), hoursCharged: Math.ceil(record.excessMin / 60), tons: record.capacityTons, rate, value: money(record.stay) })] },

    { h: 2, text: s.storyTitle },
    ...(['chip', 'phone', 'truck', 'brazil', 'world'] as const).flatMap((key): StaticBlock[] => [
      { h: 3, text: `${t.story[key].kicker} · ${t.story[key].title}` },
      { p: [t.story[key].body] },
    ]),

    { h: 2, text: `${s.startTitle}: ${t.start.titleA} ${t.start.titleB}` },
    ...(['quick', 'growing', 'network'] as const).flatMap((key): StaticBlock[] => {
      const plan = t.start.plans[key];
      return [{ h: 3, text: `${plan.tag} · ${plan.title}` }, { p: [plan.body] }, { ul: plan.includes.map((item) => [item]) }];
    }),

    { h: 2, text: `${s.calculatorTitle}: ${t.calculator.sectionTitle}` },
    { p: [s.calculatorBody] },
    { p: [interpolate(t.calculator.rule, { rate, hours, days: LANDING_CALCULATOR.workingDaysPerMonth })] },
    { p: [t.calculator.sent] },

    { h: 2, text: `${t.field.eyebrow}: ${t.field.title}` },
    { p: [t.field.subtitle] },
    ...HOME_FIELD_REPORTS.flatMap((report): StaticBlock[] => {
      const item = t.field.items[report.key];
      return [
        { h: 3, text: item.fact },
        { p: [item.detail] },
        { p: [`${item.place}. ${interpolate(t.field.stay, { tons: LANDING_EXAMPLE.capacityTons, value: money(fieldReportStay(report.waitHours), 0) })}`] },
      ];
    }),
    { h: 3, text: t.field.verdict.fact },
    { p: [t.field.verdict.detail] },
    ...HOME_FIELD_VOICES.flatMap((voice): StaticBlock[] => [
      { h: 3, text: t.field.voices[voice].fact },
      { p: [t.field.voices[voice].detail] },
      { p: [t.field.voices[voice].place] },
    ]),
    { p: [t.field.note] },
    { p: [{ text: t.field.link, href: HOME_FIELD_EVIDENCE_URL }] },

    { h: 2, text: `${t.how.eyebrow}: ${t.how.title}` },
    { p: [t.how.intro] },
    { h: 3, text: s.howStepsTitle },
    { ul: (['notify', 'arrive', 'talk', 'prove'] as const).map((key) => [`${t.how.steps[key].title}: ${interpolate(t.how.steps[key].body, { hours, rate })}`]) },
    { h: 3, text: `${s.pluginTitle}: ${t.how.plugin.title}` },
    { p: [t.how.plugin.body] },
    { ul: t.how.plugin.items.map((item) => [`${item.title}: ${item.body}`]) },

    { h: 2, text: `${s.platformTitle}: ${t.platform.titleBefore}${t.platform.titleHighlight}${t.platform.titleAfter}` },
    { p: [t.platform.subtitle] },
    { ul: (['road', 'receiver', 'cco', 'numbers'] as const).map((key) => [`${t.platform.items[key].tab} · ${t.platform.items[key].title}: ${t.platform.items[key].body}`]) },

    { h: 2, text: `${s.audienceTitle}: ${t.audience.title}` },
    { ul: (['carriers', 'drivers', 'receivers', 'cco', 'shippers', 'risk'] as const).map((key) => [`${t.audience.items[key].title}: ${t.audience.items[key].body}`]) },

    { h: 2, text: t.voice.eyebrow },
    { p: [`${t.voice.quote} (${t.voice.caption})`] },

    { h: 2, text: `${t.contact.titleA}${t.contact.titleHighlight} ${t.contact.titleB}` },
    { p: [`${t.contact.intro} `, { text: t.contact.teamLink, href: `mailto:${TEAM_CONTACT_EMAIL}` }, ` ${t.contact.introAfter}`] },
    { p: [t.contact.listLead] },
    { ul: t.contact.bullets.map((item) => [item]) },

    { h: 2, text: t.faq.title },
    ...(['product', 'value', 'rollout'] as const).flatMap((tab): StaticBlock[] => [
      { h: 3, text: t.faq.tabs[tab] },
      { ul: t.faq.items[tab].map((item) => [`${item.q} ${item.a}`]) },
    ]),

    { h: 2, text: `${t.sources.eyebrow}: ${t.sources.title}` },
    { p: [t.sources.subtitle] },
    ...HOME_SOURCE_GROUPS.flatMap((group): StaticBlock[] => [
      { h: 3, text: t.sources.groups[group] },
      { ul: HOME_SOURCES.filter((source) => source.group === group).map((source) => {
        const item = t.sources.items[source.key];
        return [`${item.fact} ${item.detail} ${item.name}. ${s.sourcesUrl}: `, { text: source.url, href: source.url }];
      }) },
    ]),
    { p: [t.sources.note] },

    { p: [`${t.footer.about} ${t.footer.demoData}. ${t.footer.rights}`] },
  ];
  return blocks;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inlineHtml = (parts: Inline[]) =>
  parts.map((part) => (typeof part === 'string' ? escapeHtml(part) : `<a href="${escapeHtml(part.href)}">${escapeHtml(part.text)}</a>`)).join('');

const inlineMarkdown = (parts: Inline[]) =>
  parts.map((part) => (typeof part === 'string' ? part : `[${part.text}](${part.href})`)).join('');

/** Estilo da versão em texto: visível e legível para quem abre sem JavaScript, até o React trocar o `#root`. */
const STATIC_STYLE = 'max-width:72ch;margin:0 auto;padding:24px 20px;font-family:system-ui,sans-serif;line-height:1.55';

/** HTML da versão em texto: quem lê o HTML sem rodar JavaScript vê tudo, e o React troca o `#root` assim que monta. */
export function homeStaticHtml(blocks: StaticBlock[] = homeStaticBlocks()): string {
  const render = (block: StaticBlock) => {
    if ('h' in block) return `<h${block.h}>${escapeHtml(block.text)}</h${block.h}>`;
    if ('p' in block) return `<p>${inlineHtml(block.p)}</p>`;
    return `<ul>${block.ul.map((item) => `<li>${inlineHtml(item)}</li>`).join('')}</ul>`;
  };
  // Mesma estrutura da página no navegador: cabeçalho com os links, conteúdo principal e rodapé.
  const [h1, intro, linksTitle, links, ...rest] = blocks;
  const footer = rest.pop();
  const header = `<header><nav aria-label="${escapeHtml(linksTitle && 'h' in linksTitle ? linksTitle.text : 'Links')}">${links ? render(links) : ''}</nav></header>`;
  const main = `<main>${[h1, intro, ...rest].filter(Boolean).map(render).join('')}</main>`;
  return `<div id="rodar-texto" style="${STATIC_STYLE}">${header}${main}<footer>${footer ? render(footer) : ''}</footer></div>`;
}

export type StaticRoutePage = { file: string; path: string; title: string; h1: string; description: string; html: string };

/**
 * HTML próprio das telas da demo (painel, app do motorista, login), gerado no build ao lado do `index.html`
 * (`vercel.json` aponta cada rota para o seu arquivo). O H1 é o mesmo que a tela mostra com JavaScript; o texto
 * diz que é demo e leva à home. A home continua sendo a única página indexável (`noindex` aqui).
 */
export function staticRoutePages(t: Texts = homePt): StaticRoutePage[] {
  const s = t.staticPage;
  const pages = [
    { file: 'rotas/dashboard.html', path: APP_ROUTES.dashboard, title: 'Monitoramento da operação', description: s.links.dashboard },
    { file: 'rotas/mobile-demo.html', path: APP_ROUTES.mobileDemo, title: 'Demo do app mobile', description: s.links.mobileDemo },
    { file: 'rotas/mobile-web.html', path: '/mobile-web', title: 'O app RODAR, no navegador.', description: s.links.mobileWeb },
    { file: 'rotas/login.html', path: '/login', title: 'Cada hora parada tem uma história.', description: s.links.login },
  ];
  return pages.map((page) => ({
    ...page,
    h1: page.title,
    html: `<div id="rodar-texto" style="${STATIC_STYLE}"><main><h1>${escapeHtml(page.title)}</h1><p>${escapeHtml(page.description)}.</p><p>${escapeHtml(s.appNote)} <a href="${SITE_URL}/home">${escapeHtml(s.appHome)}</a>.</p></main></div>`,
  }));
}

/** JSON-LD FAQPage com as perguntas da página, para buscadores e respostas de IA. */
export function homeFaqJsonLd(t: Texts = homePt): string {
  const groups = Object.values(t.faq.items) as { q: string; a: string }[][];
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: groups.flat().map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  return `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}

/** Markdown da versão em texto, publicado em `/llms.txt`. */
export function homeStaticMarkdown(blocks: StaticBlock[] = homeStaticBlocks()): string {
  return `${blocks.map((block) => {
    if ('h' in block) return `${'#'.repeat(block.h)} ${block.text}`;
    if ('p' in block) return inlineMarkdown(block.p);
    return block.ul.map((item) => `- ${inlineMarkdown(item)}`).join('\n');
  }).join('\n\n')}\n`;
}
