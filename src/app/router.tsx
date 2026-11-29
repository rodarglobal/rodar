import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useSession } from '../features/auth';
import { Layout } from '../components/Layout';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DEMO_OPERATOR_EMAIL, setMode, useMode } from '../services/operations';

/* Cada página vira um chunk: o painel não baixa o three.js da home e do login, e vice-versa. */
const HomePage = lazy(() => import('../pages/HomePage').then((m) => ({ default: m.HomePage })));
const LoginPage = lazy(() => import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const MetricsPage = lazy(() => import('../pages/MetricsPage').then((m) => ({ default: m.MetricsPage })));
const TripPage = lazy(() => import('../pages/TripPage').then((m) => ({ default: m.TripPage })));
const DispatchPage = lazy(() => import('../pages/DispatchPage').then((m) => ({ default: m.DispatchPage })));
const DispatchNewPage = lazy(() => import('../pages/DispatchNewPage').then((m) => ({ default: m.DispatchNewPage })));
const DispatchRegisterPage = lazy(() => import('../pages/DispatchRegisterPage').then((m) => ({ default: m.DispatchRegisterPage })));
const OperatorPage = lazy(() => import('../pages/OperatorPage').then((m) => ({ default: m.OperatorPage })));
const MobileDemoAppPage = lazy(() => import('../pages/MobileDemoAppPage').then((m) => ({ default: m.MobileDemoAppPage })));
const MobileWebDemoPage = lazy(() => import('../pages/MobileWebDemoPage').then((m) => ({ default: m.MobileWebDemoPage })));

function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="page-loading" role="status" aria-busy="true" />}>{children}</Suspense>;
}
import { APP_ROUTES, DASHBOARD_BASE, DEMO_ENTRY } from '../lib/routes';

/**
 * Painel sem sessão: quem recarrega a página ou chega por um link reabre a Demo e volta ao mesmo endereço
 * (a sessão vive só na memória da aba). A tela de login aparece para quem saiu pelo botão.
 */
function RequireSession() {
  const session = useSession((s) => s.session);
  const signedOut = useSession((s) => s.signedOut);
  const location = useLocation();
  if (session) return <Outlet />;
  return <Navigate to={signedOut ? '/login' : DEMO_ENTRY} state={{ from: location.pathname + location.search }} replace />;
}

/**
 * Entrada direta na Demo, para quem vem da home ou de um link: faz o mesmo SSO simulado do login, com o
 * operador padrão, e abre a simulação. Na Demo o login não tem o que perguntar; a tela continua em /login
 * para quem vai conectar à API, que é escolha explícita do operador. Com sessão aberta, só encaminha.
 * Quem veio de um endereço do painel (recarregou a página, abriu um link) volta para ele.
 */
function DemoEntryRoute() {
  const { t } = useTranslation();
  const session = useSession((s) => s.session);
  const login = useSession((s) => s.login);
  const mode = useMode();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (session) return;
    let active = true;
    setMode('demo');
    void login(DEMO_OPERATOR_EMAIL, 'demo').catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [session, login]);
  if (session) return <Navigate to={from?.startsWith(DASHBOARD_BASE) ? from : mode === 'api' ? APP_ROUTES.dashboard : APP_ROUTES.mobileDemo} replace />;
  if (failed) return <Navigate to="/login" replace />;
  return <div className="page-loading" role="status" aria-busy="true"><span className="sr-only">{t('auth.loading')}</span></div>;
}

/**
 * Raiz do endereço e caminhos desconhecidos: quem não entrou vê a home, que é a apresentação do produto.
 * Antes caíam no painel e, sem sessão, na tela de login. Com sessão aberta, seguem para o painel.
 */
function RootRoute() {
  const session = useSession((s) => s.session);
  return <Navigate to={session ? APP_ROUTES.dashboard : '/home'} replace />;
}

function LoginRoute() {
  const session = useSession((s) => s.session);
  const mode = useMode();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  /* Na Demo, o login já abre o /mobile-demo: quem avalia vê a simulação com o celular na hora. No modo API, o destino padrão continua o dashboard. */
  const fallback = mode === 'api' ? APP_ROUTES.dashboard : APP_ROUTES.mobileDemo;
  return session ? <Navigate to={from?.startsWith(DASHBOARD_BASE) ? from : fallback} replace /> : <Page><LoginPage /></Page>;
}

/** Endereços antigos (antes de /dashboard) continuam funcionando. */
function LegacyTripRedirect() {
  const { id = '' } = useParams();
  return <Navigate to={APP_ROUTES.trip(id)} replace />;
}

export function AppRouter() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/home" element={<Page><HomePage /></Page>} />
        <Route path="/mobile-web" element={<Page><MobileWebDemoPage /></Page>} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path={DEMO_ENTRY} element={<DemoEntryRoute />} />
        <Route path={DASHBOARD_BASE} element={<RequireSession />}>
          <Route element={<Layout />}>
            <Route index element={<Page><DashboardPage /></Page>} />
            <Route path="metrics" element={<Page><MetricsPage /></Page>} />
            <Route path="receivers" element={<Navigate to={`${APP_ROUTES.metrics}?tab=receivers`} replace />} />
            <Route path="calls" element={<Navigate to={`${APP_ROUTES.metrics}?tab=calls`} replace />} />
            <Route path="dispatch" element={<Page><DispatchPage /></Page>} />
            <Route path="dispatch/new" element={<Page><DispatchNewPage /></Page>} />
            <Route path="dispatch/register/:kind" element={<Page><DispatchRegisterPage /></Page>} />
            <Route path="operator" element={<Page><OperatorPage /></Page>} />
            <Route path="mobile-demo" element={<Page><MobileDemoAppPage /></Page>} />
            <Route path="trips/:id" element={<Page><TripPage /></Page>} />
            <Route path="*" element={<Navigate to={APP_ROUTES.dashboard} replace />} />
          </Route>
        </Route>
        <Route path="/metrics" element={<Navigate to={APP_ROUTES.metrics} replace />} />
        <Route path="/receivers" element={<Navigate to={`${APP_ROUTES.metrics}?tab=receivers`} replace />} />
        <Route path="/calls" element={<Navigate to={`${APP_ROUTES.metrics}?tab=calls`} replace />} />
        <Route path="/dispatch" element={<Navigate to={APP_ROUTES.dispatch} replace />} />
        <Route path="/operator" element={<Navigate to={APP_ROUTES.operator} replace />} />
        <Route path="/trips/:id" element={<LegacyTripRedirect />} />
        <Route path="*" element={<RootRoute />} />
      </Routes>
    </BrowserRouter>
  );
}
