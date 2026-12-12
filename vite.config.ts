import { createServer, defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Versão em texto da home para quem lê o HTML sem rodar JavaScript (buscadores, ferramentas automáticas).
 * Só no build: carrega `staticContent.ts` (mesmos textos e números da página), põe o HTML dentro do `#root`
 * (o React o substitui ao montar), publica `/llms.txt` e grava um HTML próprio para cada tela da demo
 * (`dist/rotas/*.html`, servidos pelo `vercel.json`), com title, canonical e H1 da tela.
 */
type RoutePage = { file: string; path: string; title: string; description: string; html: string };
const SITE = 'https://rodar-web-beta.vercel.app';
const attr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function routeHtml(index: string, faqLd: string, page: RoutePage): string {
  const title = `RODAR · ${page.title}`;
  const swaps: [RegExp, string][] = [
    [/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`],
    [/(<meta name="description" content=")[^"]*/, `$1${attr(page.description)}`],
    [/(<link rel="canonical" href=")[^"]*/, `$1${SITE}${page.path}`],
    [/(<meta name="robots" content=")[^"]*/, '$1noindex, follow'],
    [/(<meta property="og:url" content=")[^"]*/, `$1${SITE}${page.path}`],
    [/(<meta property="og:title" content=")[^"]*/, `$1${attr(title)}`],
    [/(<meta property="og:description" content=")[^"]*/, `$1${attr(page.description)}`],
    [/(<meta name="twitter:title" content=")[^"]*/, `$1${attr(title)}`],
    [/(<meta name="twitter:description" content=")[^"]*/, `$1${attr(page.description)}`],
    [/<div id="root">[\s\S]*<\/div>(\s*<\/body>)/, `<div id="root">${page.html}</div>$1`],
  ];
  return swaps.reduce((html, [pattern, value]) => {
    if (!pattern.test(html)) throw new Error(`rodar-home-text-version: ${pattern} não encontrado no index.html`);
    return html.replace(pattern, (_match, group?: string) => value.replace('$1', typeof group === 'string' ? group : ''));
  }, index.replace(faqLd, ''));
}

function homeTextVersion(): Plugin {
  let page: { html: string; markdown: string; faqLd: string } | undefined;
  return {
    name: 'rodar-home-text-version',
    apply: 'build',
    async buildStart() {
      const server = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false } });
      try {
        const mod = await server.ssrLoadModule('/src/features/home/staticContent.ts');
        const blocks = mod.homeStaticBlocks();
        page = { html: mod.homeStaticHtml(blocks), markdown: mod.homeStaticMarkdown(blocks), faqLd: mod.homeFaqJsonLd() };
      } finally {
        await server.close();
      }
    },
    transformIndexHtml(html) {
      if (!page) throw new Error('rodar-home-text-version: versão em texto não gerada');
      if (!html.includes('<div id="root"></div>')) throw new Error('rodar-home-text-version: #root não encontrado no index.html');
      const faq = page.faqLd;
      return html.replace('<!--rodar-faq-ld-->', () => faq).replace('<div id="root"></div>', () => `<div id="root">${page?.html ?? ''}</div>`);
    },
    generateBundle() {
      if (!page) throw new Error('rodar-home-text-version: versão em texto não gerada');
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: page.markdown });
    },
  };
}

/** Depois do HTML da home pronto no bundle, grava as variantes das telas da demo. */
function routeTextVersions(): Plugin {
  return {
    name: 'rodar-route-text-versions',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      if (!index || index.type !== 'asset') throw new Error('rodar-route-text-versions: index.html não está no bundle');
      const server = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false } });
      try {
        const mod = await server.ssrLoadModule('/src/features/home/staticContent.ts');
        const faqLd: string = mod.homeFaqJsonLd();
        for (const route of mod.staticRoutePages() as RoutePage[]) {
          this.emitFile({ type: 'asset', fileName: route.file, source: routeHtml(String(index.source), faqLd, route) });
        }
      } finally {
        await server.close();
      }
    },
  };
}

export default defineConfig({
  // Único hospedeiro do deploy: a Vercel serve este app a partir da raiz do domínio.
  base: '/',
  plugins: [react(), tailwindcss(), homeTextVersion(), routeTextVersions()],
});
