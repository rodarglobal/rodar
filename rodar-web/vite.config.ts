import { createServer, defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Versão em texto da home para quem lê o HTML sem rodar JavaScript (buscadores, ferramentas automáticas).
 * Só no build: carrega `staticContent.ts` (mesmos textos e números da página), põe o HTML escondido
 * dentro do `#root` (o React o substitui ao montar, então a página no navegador não muda) e publica `/llms.txt`.
 */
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

export default defineConfig({
  // Único hospedeiro do deploy: a Vercel serve este app a partir da raiz do domínio.
  base: '/',
  plugins: [react(), tailwindcss(), homeTextVersion()],
});
