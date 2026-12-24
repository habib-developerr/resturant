import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BarChart3,
  Boxes,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  QrCode,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  DEMO_ADMIN_USER,
  seedAdminDemoFromStorefront,
  setDemoModeActive,
} from '../../lib/adminDemo.ts';
import { auth, authFetch, logOut, signInWithGoogle } from '../../lib/firebase.ts';
import type {
  AdminUserDTO,
  RestaurantSettingsDTO,
  StaffPermissions,
  StorefrontPayload,
} from '../../types.ts';
import { AdminContent } from './AdminContent.tsx';
import { AdminCustomers, AdminReviews } from './AdminCustomersReviews.tsx';
import { AdminDelivery } from './AdminDelivery.tsx';
import { AdminInventory } from './AdminInventory.tsx';
import { AdminLogin } from './AdminLogin.tsx';
import { AdminMenu } from './AdminMenu.tsx';
import { AdminOrders } from './AdminOrders.tsx';
import { AdminOverview } from './AdminOverview.tsx';
import { AdminPromotions } from './AdminPromotions.tsx';
import { AdminReports } from './AdminReports.tsx';
import { AdminReservations } from './AdminReservations.tsx';
import { AdminSettings } from './AdminSettings.tsx';
import { AdminTablesQR } from './AdminTablesQR.tsx';

type NavItem = {
  id: string;
  label: string;
  permission?: keyof StaffPermissions;
  icon: typeof LayoutDashboard;
};

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', permission: 'orders', icon: ShoppingBag },
  { id: 'menu', label: 'Menu & Categories', permission: 'menu', icon: UtensilsCrossed },
  { id: 'inventory', label: 'Inventory & Stock', permission: 'menu', icon: Boxes },
  { id: 'promotions', label: 'Promotions & Coupons', permission: 'promotions', icon: Tag },
  { id: 'reservations', label: 'Reservations', permission: 'reservations', icon: CalendarClock },
  { id: 'tables', label: 'Table QR Codes', permission: 'reservations', icon: QrCode },
  { id: 'delivery', label: 'Delivery Zones', permission: 'delivery', icon: Truck },
  { id: 'customers', label: 'Customers', permission: 'customers', icon: Users },
  { id: 'reviews', label: 'Reviews', permission: 'reviews', icon: MessageSquareText },
  { id: 'content', label: 'Content & Gallery', permission: 'content', icon: FileText },
  { id: 'reports', label: 'Reports', permission: 'reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings & Staff', permission: 'settings', icon: Settings },
];

export function AdminDashboard({
  restaurantSettings,
  storefrontData,
  mode,
  onAuthRouteChange,
  onBackStorefront,
  onStorefrontRefresh,
}: {
  restaurantSettings: RestaurantSettingsDTO;
  storefrontData: StorefrontPayload;
  mode: 'login' | 'dashboard';
  onAuthRouteChange: (target: 'login' | 'dashboard', replace?: boolean) => void;
  onBackStorefront: () => void;
  onStorefrontRefresh: () => void;
}) {
  const isDevDemoAllowed = import.meta.env.DEV && mode === 'dashboard';
  if (isDevDemoAllowed && !auth.currentUser) {
    seedAdminDemoFromStorefront(storefrontData);
    setDemoModeActive(true);
  }
  const [authReady, setAuthReady] = useState(isDevDemoAllowed);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [appUser, setAppUser] = useState<AdminUserDTO | null>(
    isDevDemoAllowed ? DEMO_ADMIN_USER : null
  );
  const [isDemoSession, setIsDemoSession] = useState(isDevDemoAllowed);
  const [unauthEmail, setUnauthEmail] = useState<string | null>(null);
  const [section, setSection] = useState('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);
  const [liveSettings, setLiveSettings] = useState<RestaurantSettingsDTO>(restaurantSettings);

  useEffect(() => {
    setLiveSettings(restaurantSettings);
  }, [restaurantSettings]);

  const notify = (msg: string, isError = false) => {
    setToast({ msg, err: isError });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchMe = async () => {
    try {
      const res = await authFetch('/api/auth/me');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Auth check failed');
      const u = data.user as AdminUserDTO;
      if (u.role === 'owner' || u.role === 'staff') {
        setAppUser(u);
        setUnauthEmail(null);
      } else {
        setAppUser(null);
        setUnauthEmail(u.email);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify session.');
      setAppUser(null);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setDemoModeActive(false);
        setIsDemoSession(false);
        await fetchMe();
      } else if (import.meta.env.DEV && mode === 'dashboard') {
        seedAdminDemoFromStorefront(storefrontData);
        setDemoModeActive(true);
        setIsDemoSession(true);
        setAppUser(DEMO_ADMIN_USER);
        setUnauthEmail(null);
      } else {
        setDemoModeActive(false);
        setIsDemoSession(false);
        setAppUser(null);
        setUnauthEmail(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [mode, storefrontData]);

  const refreshSettings = async () => {
    try {
      const res = await authFetch('/api/admin/settings');
      if (res.ok) {
        const data = await res.json();
        setLiveSettings(data.settings);
      }
    } catch {
      // Ignore
    }
    onStorefrontRefresh();
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      await fetchMe();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    if (import.meta.env.DEV && mode === 'dashboard') return;
    if (appUser && !isDemoSession && mode === 'login') {
      onAuthRouteChange('dashboard', true);
    } else if (!appUser && mode === 'dashboard') {
      onAuthRouteChange('login', true);
    }
  }, [authReady, appUser, isDemoSession, mode, onAuthRouteChange]);

  const handleLogout = async () => {
    setDemoModeActive(false);
    setIsDemoSession(false);
    if (auth.currentUser) {
      await logOut();
    }
    setAppUser(null);
    setUnauthEmail(null);
    onAuthRouteChange('login', true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#20201D] flex items-center justify-center text-sm text-neutral-400">
        Verifying session...
      </div>
    );
  }

  if (!appUser) {
    return (
      <AdminLogin
        restaurantName={liveSettings.restaurantName}
        onSignIn={handleSignIn}
        onBackHome={onBackStorefront}
        loading={authLoading}
        error={authError}
        signedInUnauthorizedEmail={unauthEmail}
        onSignOut={handleLogout}
      />
    );
  }

  const isOwner = appUser.role === 'owner';
  const allowedNav = NAV_ITEMS.filter(
    (item) => !item.permission || isOwner || appUser.permissions?.[item.permission]
  );
  const currentNav = allowedNav.find((n) => n.id === section) ?? allowedNav[0];

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-neutral-900 flex overflow-x-hidden">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-neutral-200 transition-all duration-200 shrink-0 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="h-14 px-4 border-b border-neutral-200 flex items-center justify-between gap-2">
          {!collapsed && (
            <span className="font-display text-xl font-semibold truncate">
              {liveSettings.restaurantName}
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-neutral-500 hover:text-neutral-900 rounded-xl hover:bg-neutral-100 active:scale-[0.95] transition-all duration-200"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = currentNav?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-xl transition-all duration-200 ${
                  active
                    ? 'bg-[#FBF1EC] text-[#B84F22] shadow-xs'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-neutral-200 space-y-2">
          {!collapsed && (
            <div className="px-2 text-[11px] text-neutral-500 truncate">
              <p className="font-medium text-neutral-800 truncate">{appUser.email}</p>
              <p className="capitalize">{appUser.role}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 rounded-xl transition-colors duration-200"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/45 animate-fade-in" onClick={() => setMobileOpen(false)}>
          <aside className="w-64 bg-white h-full flex flex-col border-r border-neutral-200 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="h-14 px-4 border-b border-neutral-200 flex items-center justify-between">
              <span className="font-display text-xl font-semibold">{liveSettings.restaurantName}</span>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
              {allowedNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-xl transition-colors duration-200 ${
                      currentNav?.id === item.id ? 'bg-[#FBF1EC] text-[#B84F22]' : 'text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-neutral-200">
              <button type="button" onClick={handleLogout} className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-xl transition-colors">
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-neutral-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-xl text-neutral-600 hover:bg-neutral-100 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-semibold text-neutral-900 truncate">
              Admin / {currentNav?.label}
            </h1>
            {isDemoSession && (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide rounded-md bg-[#FBF1EC] text-[#B84F22] border border-[#ECC9B8] whitespace-nowrap">
                Demo Mode
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onBackStorefront}
            className="h-9 px-3.5 border border-neutral-300 bg-white hover:bg-neutral-50 hover:border-neutral-400 active:scale-[0.98] text-xs font-medium rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-all duration-200"
          >
            <span>View Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {currentNav?.id === 'overview' && (
            <AdminOverview currencySymbol={liveSettings.currencySymbol} onOpenSection={setSection} />
          )}
          {currentNav?.id === 'orders' && (
            <AdminOrders settings={liveSettings} onNotify={notify} />
          )}
          {currentNav?.id === 'menu' && (
            <AdminMenu
              currencySymbol={liveSettings.currencySymbol}
              onNotify={notify}
              onDataChanged={refreshSettings}
            />
          )}
          {currentNav?.id === 'inventory' && (
            <AdminInventory
              currencySymbol={liveSettings.currencySymbol}
              onNotify={notify}
              onDataChanged={refreshSettings}
            />
          )}
          {currentNav?.id === 'promotions' && (
            <AdminPromotions
              currencySymbol={liveSettings.currencySymbol}
              onNotify={notify}
              onDataChanged={refreshSettings}
            />
          )}
          {currentNav?.id === 'reservations' && (
            <AdminReservations settings={liveSettings} onNotify={notify} />
          )}
          {currentNav?.id === 'tables' && (
            <AdminTablesQR restaurantName={liveSettings.restaurantName} onNotify={notify} />
          )}
          {currentNav?.id === 'delivery' && (
            <AdminDelivery settings={liveSettings} onNotify={notify} onDataChanged={refreshSettings} />
          )}
          {currentNav?.id === 'customers' && (
            <AdminCustomers currencySymbol={liveSettings.currencySymbol} onNotify={notify} />
          )}
          {currentNav?.id === 'reviews' && (
            <AdminReviews onNotify={notify} onDataChanged={refreshSettings} />
          )}
          {currentNav?.id === 'content' && (
            <AdminContent settings={liveSettings} onNotify={notify} onDataChanged={refreshSettings} />
          )}
          {currentNav?.id === 'reports' && (
            <AdminReports currencySymbol={liveSettings.currencySymbol} />
          )}
          {currentNav?.id === 'settings' && (
            <AdminSettings
              settings={liveSettings}
              isOwner={isOwner}
              onNotify={notify}
              onDataChanged={refreshSettings}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 text-xs font-medium rounded-xl shadow-xl animate-toast-in ${
            toast.err ? 'bg-red-800 text-white' : 'bg-neutral-900 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
