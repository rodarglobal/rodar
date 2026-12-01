/** Entrada direta na Demo: faz o SSO simulado e abre o painel, sem passar pela tela de login. */
export const DEMO_ENTRY = '/demo';

/** Caminhos do painel do CCO: tudo deriva de /dashboard. */
export const DASHBOARD_BASE = '/dashboard';

export const APP_ROUTES = {
  dashboard: DASHBOARD_BASE,
  dispatch: `${DASHBOARD_BASE}/dispatch`,
  dispatchNew: `${DASHBOARD_BASE}/dispatch/new`,
  dispatchRegister: (kind: 'driver' | 'operator') => `${DASHBOARD_BASE}/dispatch/register/${kind}`,
  metrics: `${DASHBOARD_BASE}/metrics`,
  mobileDemo: `${DASHBOARD_BASE}/mobile-demo`,
  operator: `${DASHBOARD_BASE}/operator`,
  trip: (id: string) => `${DASHBOARD_BASE}/trips/${id}`,
} as const;
