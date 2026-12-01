import { expect, test } from '@playwright/test';

/**
 * Fumaça: login na Demo (sem senha, sem backend) → painel do CCO com a fila de alertas
 * renderizada e a estadia da cena de abertura → troca de idioma → logout. Cobre o caminho feliz que o resto da suíte
 * (node:test, sobre o motor da Demo) não exercita: o roteamento real do navegador e o
 * carregamento do app completo.
 */
test('login na Demo abre o painel, troca de idioma funciona e logout volta ao login', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Entrar na demonstração' }).click();

  // A Demo abre direto na simulação do app do motorista (70a2414); o painel do CCO vem pela aba.
  await expect(page).toHaveURL(/\/dashboard\/mobile-demo$/);
  await page.getByRole('link', { name: 'Monitoramento', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Fila de alertas' })).toBeVisible();
  // Cena de abertura: um caminhão já acima da franquia, com a estadia visível sem esperar.
  await expect(page.getByText('Espera passou da franquia de 5h')).toBeVisible();
  await expect(page.getByText(/R\$\s?525,00/).first()).toBeVisible();

  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
  await expect(page.getByRole('heading', { name: 'Alert queue' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a raiz do endereço abre a home, não a tela de login', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('na doca');

  // O número do título tem fonte, e o link leva à seção com os documentos originais.
  await page.getByRole('link', { name: 'Ver as fontes' }).click();
  await expect(page.getByRole('heading', { name: 'De onde vêm os números' })).toBeVisible();
  await expect(page.locator('#fontes a[target="_blank"]')).toHaveCount(6);

  // Endereço que não existe também cai na apresentação.
  await page.goto('/endereco-que-nao-existe');
  await expect(page).toHaveURL(/\/home$/);
});

test('a home leva direto à Demo, sem passar pela tela de login', async ({ page }) => {
  // O link direto faz o SSO simulado sozinho e abre a simulação.
  await page.goto('/demo');
  await expect(page).toHaveURL(/\/dashboard\/mobile-demo$/);

  // Nova visita (a sessão não sobrevive a recarregar): a primeira tela da home diz o que o produto faz
  // e o botão principal entra na Demo.
  await page.goto('/home');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('na doca');
  await page.getByRole('link', { name: 'Ver a demo', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/mobile-demo$/);
});

test('recarregar ou abrir um link do painel reabre a Demo no mesmo endereço, sem tela de login', async ({ page }) => {
  // Link direto para uma tela do painel, sem sessão: entra na Demo e chega na tela pedida.
  await page.goto('/dashboard/metrics');
  await expect(page).toHaveURL(/\/dashboard\/metrics$/);

  // A sessão vive só na memória da aba: recarregar não pode devolver ninguém ao login.
  await page.reload();
  await expect(page).toHaveURL(/\/dashboard\/metrics$/);

  // Sair pelo botão é a única forma de ver a tela de login, e ela não reabre a Demo sozinha.
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Entrar na demonstração' })).toBeVisible();
});

test('os cartões da home abrem a parte da Demo que descrevem, e o contato não promete o que não faz', async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('link', { name: 'Ver a fila de alertas' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Fila de alertas' })).toBeVisible();

  await page.goto('/home');
  const contato = page.locator('#contato');
  await expect(contato.getByText('o formulário não é enviado')).toBeVisible();
  await expect(contato.getByRole('link', { name: 'abra uma conversa no GitHub.' })).toHaveAttribute('href', /github\.com\/rodarglobal/);
  await expect(page.locator('footer').getByText('Hack Brasil 2026')).toBeVisible();
});
