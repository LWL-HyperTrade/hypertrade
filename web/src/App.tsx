import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { WebAuthRoot, useWebAuth } from './lib/auth';
import { BrandedHostProvider, useBrandedHost } from './lib/brandedHost';
import { tenantPublicUrl, usesPathTenants } from './lib/config';
import { Shell } from './ui/Shell';
import { HomePage } from './ui/HomePage';
import { ExplorePage } from './ui/ExplorePage';
import { AppsPage } from './ui/AppsPage';
import { CreatePage } from './ui/CreatePage';
import { TenantPage } from './ui/TenantPage';
import { TradePage } from './ui/TradePage';
import { LoginPage } from './ui/LoginPage';
import { DocsPage } from './ui/DocsPage';
import { PrivacyPage, TermsPage } from './ui/LegalPages';
import { HlAutoSetup } from './lib/useHlAutoSetup';
import { RegionGate, useRegion } from './ui/RegionGate';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

export function App() {
  return (
    <WebAuthRoot>
      <QueryClientProvider client={queryClient}>
        <DropSessionOnUserChange />
        <TradingSetup />
        <BrowserRouter>
          <RegionGate>
            <BrandedHostProvider>
              <AppRoutes />
            </BrandedHostProvider>
          </RegionGate>
        </BrowserRouter>
      </QueryClientProvider>
    </WebAuthRoot>
  );
}

/** No trading approvals for someone who may only withdraw. */
function TradingSetup() {
  return useRegion().blocked ? null : <HlAutoSetup />;
}

/** Launch wizard draft + `my-tenants` are not login-scoped. Drop both when the Privy user changes. */
function DropSessionOnUserChange() {
  const { ready, authenticated, userId } = useWebAuth();
  const qc = useQueryClient();
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ready) return;
    const id = authenticated ? userId : null;
    if (prev.current === undefined) {
      prev.current = id;
      return;
    }
    if (prev.current === id) return;
    prev.current = id;
    qc.removeQueries({ queryKey: ['my-tenants'] });
    try {
      sessionStorage.removeItem('bp-launch-draft');
    } catch {
      /* private mode */
    }
  }, [ready, authenticated, userId, qc]);
  return null;
}

function AppRoutes() {
  const branded = useBrandedHost();
  if (branded.kind === 'pad') {
    // Creator site: one landing page + desk + legal. Console pages live on the apex.
    return (
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<TenantPage />} />
          <Route path="trade/:coin" element={<TradePage />} />
          <Route path="t/:slug" element={<BrandedSlugRedirect />} />
          <Route path="t/:slug/trade/:coin" element={<BrandedTradeRedirect />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="docs" element={<DocsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    );
  }
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<HomePage />} />
        <Route path="explore" element={<ExplorePage />} />
        <Route path="apps" element={<AppsPage />} />
        <Route path="create" element={<CreatePage />} />
        <Route path="t/:slug" element={<PathTenantOrRedirect />} />
        <Route path="t/:slug/trade/:coin" element={<PathTradeOrRedirect />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="docs" element={<DocsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function PathTenantOrRedirect() {
  const { slug = '' } = useParams();
  const path = usesPathTenants();
  useEffect(() => {
    if (!path && slug) window.location.replace(tenantPublicUrl(slug));
  }, [path, slug]);
  if (path) return <TenantPage />;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-sunken text-sm text-fg-muted">
      Opening app…
    </div>
  );
}

function PathTradeOrRedirect() {
  const { slug = '', coin = '' } = useParams();
  const path = usesPathTenants();
  useEffect(() => {
    if (!path && slug) {
      const dest = `${tenantPublicUrl(slug)}/trade/${encodeURIComponent(coin)}`;
      window.location.replace(dest);
    }
  }, [path, slug, coin]);
  if (path) return <TradePage />;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-sunken text-sm text-fg-muted">
      Opening app…
    </div>
  );
}

function BrandedSlugRedirect() {
  return <Navigate to="/" replace />;
}

function BrandedTradeRedirect() {
  const { coin = '' } = useParams();
  return <Navigate to={`/trade/${encodeURIComponent(coin)}`} replace />;
}
