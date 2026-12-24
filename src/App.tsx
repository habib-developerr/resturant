import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { StorefrontView } from './components/StorefrontView.tsx';
import { STOREFRONT_SNAPSHOT } from './data/storefrontSnapshot.ts';
import {
  ApiResponseError,
  fetchJsonSafe,
  isStaticDeploymentFallbackError,
} from './lib/api.ts';
import type { StorefrontPayload } from './types.ts';

type AppRoute = 'storefront' | 'admin-login' | 'admin';

function getRoute(): AppRoute {
  if (typeof window === 'undefined') return 'storefront';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin/login') return 'admin-login';
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  return 'storefront';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getRoute);
  const [storefront, setStorefront] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStorefront = useCallback(async () => {
    try {
      const data = await fetchJsonSafe<StorefrontPayload>(
        '/api/storefront',
        undefined,
        'Unable to load the restaurant menu right now.'
      );
      if (!data || typeof data !== 'object' || !data.settings || !Array.isArray(data.menuItems)) {
        throw new ApiResponseError('The menu response from the server was incomplete.', {
          status: 502,
          code: 'INVALID_PAYLOAD',
        });
      }
      setStorefront(data);
      setError(null);
    } catch (err) {
      if (isStaticDeploymentFallbackError(err)) {
        setStorefront(STOREFRONT_SNAPSHOT);
        setError(null);
        return;
      }
      const message =
        err instanceof ApiResponseError
          ? err.message
          : 'Unable to reach the restaurant menu service. Please check your connection and try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStorefront();
    const handlePop = () => setRoute(getRoute());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [loadStorefront]);

  const navigate = useCallback((target: AppRoute, replace = false) => {
    const path =
      target === 'admin-login' ? '/admin/login' : target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== path) {
      if (replace) {
        window.history.replaceState({}, '', path);
      } else {
        window.history.pushState({}, '', path);
      }
    }
    setRoute(target);
    window.scrollTo({ top: 0 });
  }, []);

  if (loading && !storefront) {
    return (
      <div className="min-h-screen bg-[#F5F0E7] flex flex-col items-center justify-center px-6 gap-3">
        <div
          className="w-6 h-6 border-2 border-[#D96B38] border-t-transparent rounded-full animate-spin"
          aria-label="Loading menu"
        />
        <p className="text-xs tracking-[0.12em] uppercase text-[#6E6A61]">Loading menu…</p>
      </div>
    );
  }

  if (error || !storefront) {
    return (
      <div className="min-h-screen bg-[#F5F0E7] flex flex-col items-center justify-center px-6 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#20201D]">Unable to load menu</h1>
        <p className="text-sm text-[#6E6A61] max-w-md leading-relaxed">
          {error || 'We could not load the menu right now. Please try again in a moment.'}
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setError(null);
            loadStorefront();
          }}
          className="h-10 px-6 bg-[#D96B38] hover:bg-[#BE592A] text-white text-sm font-medium rounded-md transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (route === 'admin' || route === 'admin-login') {
    return (
      <AdminDashboard
        restaurantSettings={storefront.settings}
        storefrontData={storefront}
        mode={route === 'admin-login' ? 'login' : 'dashboard'}
        onAuthRouteChange={(target, replace) =>
          navigate(target === 'login' ? 'admin-login' : 'admin', replace)
        }
        onBackStorefront={() => navigate('storefront')}
        onStorefrontRefresh={loadStorefront}
      />
    );
  }

  return <StorefrontView data={storefront} />;
}
