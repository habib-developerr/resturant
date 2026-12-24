import { useCallback, useEffect, useState } from 'react';
import { Award, Heart, LogOut, Package, Save, User, X } from 'lucide-react';
import type {
  CustomerAccountProfileDTO,
  MenuItemDTO,
  RestaurantSettingsDTO,
} from '../types.ts';
import { ApiResponseError, readJsonSafe } from '../lib/api.ts';
import {
  auth,
  authFetch,
  logOut,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.ts';
import { formatMoney, formatStatusLabel, getStatusColorClass } from '../lib/format.ts';
import { SafeImage } from './SafeImage.tsx';

type CustomerAccountModalProps = {
  open: boolean;
  onClose: () => void;
  settings: RestaurantSettingsDTO;
  menuItems: MenuItemDTO[];
  onSelectDish: (dish: MenuItemDTO) => void;
  onTrackOrder: (orderNumber: string, phone: string) => void;
  onProfileChanged: (profile: CustomerAccountProfileDTO | null) => void;
};

export function CustomerAccountModal({
  open,
  onClose,
  settings,
  menuItems,
  onSelectDish,
  onTrackOrder,
  onProfileChanged,
}: CustomerAccountModalProps) {
  const sym = settings.currencySymbol || '$';
  const [firebaseUser, setFirebaseUser] = useState(() => auth.currentUser);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'orders' | 'rewards' | 'favorites' | 'profile'>('orders');
  const [profile, setProfile] = useState<CustomerAccountProfileDTO | null>(null);
  const [loading, setLoading] = useState(false);

  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((u) => {
      setFirebaseUser(u);
      if (!u) {
        setProfile(null);
        onProfileChanged(null);
      }
    });
    return unsub;
  }, [onProfileChanged]);

  const loadProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/account/profile');
      const data = await readJsonSafe<CustomerAccountProfileDTO>(res);
      setProfile(data);
      setEditName(data.user.displayName || '');
      setEditPhone(data.user.phone || '');
      setEditAddress(data.user.defaultAddress || '');
      onProfileChanged(data);
    } catch {
      // Ignore silent load errors when backend API is unavailable
    } finally {
      setLoading(false);
    }
  }, [onProfileChanged]);

  useEffect(() => {
    if (open && firebaseUser) {
      loadProfile();
    }
  }, [open, firebaseUser, loadProfile]);

  if (!open) return null;

  const handleGoogle = async () => {
    setAuthErr(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      await loadProfile();
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    setAuthBusy(true);
    try {
      if (authMode === 'signup') {
        await signUpWithEmail(email.trim(), password, signupName.trim());
      } else {
        await signInWithEmail(email.trim(), password);
      }
      await loadProfile();
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg(null);
    try {
      const res = await authFetch('/api/account/profile', {
        method: 'PUT',
        body: JSON.stringify({
          displayName: editName,
          phone: editPhone,
          defaultAddress: editAddress,
        }),
      });
      await readJsonSafe(res, 'Could not update profile.');
      setSaveMsg('Profile updated.');
      await loadProfile();
    } catch (err) {
      if (err instanceof ApiResponseError) {
        setSaveMsg(
          err.isBackendUnavailable
            ? 'Profile updates require the backend server to be connected.'
            : err.message
        );
      } else {
        setSaveMsg('Network error saving profile.');
      }
    }
  };

  const handleRemoveFavorite = async (menuItemId: number) => {
    const res = await authFetch('/api/account/favorites/toggle', {
      method: 'POST',
      body: JSON.stringify({ menuItemId }),
    });
    if (res.ok) {
      await loadProfile();
    }
  };

  const favoriteDishes = menuItems.filter((m) => profile?.favoriteItemIds?.includes(m.id));
  const redeemValue = (profile?.loyaltyPoints ?? 0) * (settings.pointsRedemptionRate ?? 0.05);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#F5F0E7] border border-[#E2DBD0] rounded-lg shadow-2xl animate-modal-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
      >
        <div className="px-6 py-4 border-b border-[#E2DBD0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-[#D96B38]" />
            <h2 id="account-modal-title" className="font-display text-2xl font-semibold text-[#20201D]">
              {firebaseUser ? 'My Account & Rewards' : 'Sign In / Create Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-9 h-9 flex items-center justify-center rounded-md text-[#4A4740] hover:bg-[#EDE6DA] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {!firebaseUser ? (
            <div className="max-w-sm mx-auto space-y-5">
              <p className="text-sm text-[#4A4740] text-center">
                Sign in to save favorite dishes, view your order history, and earn loyalty points on completed orders.
              </p>

              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogle}
                className="w-full h-11 bg-white border border-[#E2DBD0] hover:border-[#20201D] rounded-md text-sm font-medium text-[#20201D] flex items-center justify-center gap-2.5 shadow-xs transition-all"
              >
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] text-[#8B857B]">
                <span className="flex-1 h-px bg-[#E2DBD0]" />
                <span>OR WITH EMAIL</span>
                <span className="flex-1 h-px bg-[#E2DBD0]" />
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-[#EDE6DA] rounded-md">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`py-2 text-xs font-medium rounded-lg transition-all ${
                    authMode === 'login' ? 'bg-white text-[#20201D] shadow-sm' : 'text-[#6E6A61]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`py-2 text-xs font-medium rounded-lg transition-all ${
                    authMode === 'signup' ? 'bg-white text-[#20201D] shadow-sm' : 'text-[#6E6A61]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {authErr && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                  {authErr}
                </div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <input
                    required
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                  />
                )}
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
                <input
                  required
                  minLength={6}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min. 6 characters)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-11 bg-[#D96B38] hover:bg-[#BE592A] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-all"
                >
                  {authBusy ? 'Please wait...' : authMode === 'signup' ? 'Create Account' : 'Sign In'}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Header summary */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white border border-[#E2DBD0] rounded-lg">
                <div>
                  <p className="font-semibold text-base text-[#20201D]">
                    {profile?.user.displayName || firebaseUser.displayName || firebaseUser.email}
                  </p>
                  <p className="text-xs text-[#6E6A61]">{firebaseUser.email}</p>
                </div>
                <div className="flex items-center gap-3">
                  {settings.loyaltyEnabled && (
                    <div className="px-3.5 py-2 bg-[#FBF1EC] border border-[#ECC9B8] rounded-md text-right">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-[#D96B38]">Loyalty Balance</p>
                      <p className="font-mono-tabular text-base font-semibold text-[#D96B38]">
                        {profile?.loyaltyPoints ?? 0} pts{' '}
                        <span className="text-xs font-normal">(≈ {formatMoney(redeemValue, sym)})</span>
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => logOut()}
                    className="h-9 px-3 border border-[#E2DBD0] hover:bg-[#EDE6DA] rounded-md text-xs font-medium text-[#4A4740] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-[#EDE6DA] rounded-md overflow-x-auto">
                {[
                  { id: 'orders', label: 'Orders', icon: Package },
                  { id: 'rewards', label: 'Rewards Ledger', icon: Award },
                  { id: 'favorites', label: 'Favorites', icon: Heart },
                  { id: 'profile', label: 'Profile', icon: User },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id as typeof tab)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap inline-flex items-center gap-1.5 transition-all ${
                        tab === item.id ? 'bg-white text-[#20201D] shadow-sm' : 'text-[#6E6A61] hover:text-[#20201D]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {loading && !profile ? (
                <p className="text-sm text-[#6E6A61] text-center py-8">Loading your account...</p>
              ) : tab === 'orders' ? (
                <div className="space-y-3">
                  {!profile || profile.orders.length === 0 ? (
                    <p className="text-sm text-[#6E6A61] text-center py-10 bg-white border border-[#E2DBD0] rounded-lg">
                      No orders linked to this account yet.
                    </p>
                  ) : (
                    profile.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-4 bg-white border border-[#E2DBD0] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-sm font-semibold text-[#20201D]">
                              {ord.orderNumber}
                            </span>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-lg ${getStatusColorClass(
                                ord.status
                              )}`}
                            >
                              {formatStatusLabel(ord.status)}
                            </span>
                          </div>
                          <p className="text-xs text-[#6E6A61]">
                            {new Date(ord.createdAt).toLocaleDateString()} · {ord.items.length} item(s) ·{' '}
                            <span className="font-mono-tabular font-semibold text-[#20201D]">
                              {formatMoney(ord.grandTotal, sym)}
                            </span>
                            {(ord.pointsEarned ?? 0) > 0 && ` · +${ord.pointsEarned} pts`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onTrackOrder(ord.orderNumber, ord.customerPhone);
                          }}
                          className="h-9 px-4 border border-[#D96B38] text-[#D96B38] hover:bg-[#D96B38] hover:text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap"
                        >
                          Track Order
                        </button>
                      </div>
                    ))
                  )}
                </div>
              ) : tab === 'rewards' ? (
                <div className="space-y-3">
                  <div className="p-4 bg-white border border-[#E2DBD0] rounded-lg text-xs text-[#4A4740]">
                    Earn <strong>{settings.pointsPerCurrencyUnit ?? 1} pt</strong> per {sym}1 on completed orders.
                    Redeem once you reach <strong>{settings.minRedeemPoints ?? 50} pts</strong> ({sym}
                    {(settings.pointsRedemptionRate ?? 0.05).toFixed(2)} value per point).
                  </div>
                  {!profile || profile.ledger.length === 0 ? (
                    <p className="text-sm text-[#6E6A61] text-center py-8 bg-white border border-[#E2DBD0] rounded-lg">
                      No loyalty point transactions yet.
                    </p>
                  ) : (
                    <div className="bg-white border border-[#E2DBD0] rounded-lg divide-y divide-[#EFE9DE]">
                      {profile.ledger.map((entry) => (
                        <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-medium text-[#20201D]">{entry.reason}</p>
                            <p className="text-[11px] text-[#6E6A61]">
                              {new Date(entry.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <span
                            className={`font-mono-tabular font-semibold ${
                              entry.pointsDelta >= 0 ? 'text-[#D96B38]' : 'text-red-700'
                            }`}
                          >
                            {entry.pointsDelta >= 0 ? '+' : ''}
                            {entry.pointsDelta} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : tab === 'favorites' ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  {favoriteDishes.length === 0 ? (
                    <p className="sm:col-span-2 text-sm text-[#6E6A61] text-center py-10 bg-white border border-[#E2DBD0] rounded-lg">
                      Tap the heart on any dish to save it here.
                    </p>
                  ) : (
                    favoriteDishes.map((dish) => (
                      <div
                        key={dish.id}
                        className="p-3 bg-white border border-[#E2DBD0] rounded-lg flex items-center gap-3"
                      >
                        <SafeImage
                          src={dish.imageUrl}
                          alt={dish.name}
                          className="w-16 h-16 rounded-md object-cover shrink-0 bg-[#EDE6DA]"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#20201D] truncate">{dish.name}</p>
                          <p className="text-xs font-mono-tabular text-[#6E6A61]">
                            {formatMoney(dish.discountedPrice ?? dish.regularPrice, sym)}
                          </p>
                          <div className="flex items-center gap-3 mt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectDish(dish);
                              }}
                              className="text-xs font-medium text-[#D96B38] hover:underline"
                            >
                              Order
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFavorite(dish.id)}
                              className="text-xs text-[#6E6A61] hover:text-red-700"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <form onSubmit={handleSaveProfile} className="space-y-3 bg-white border border-[#E2DBD0] rounded-lg p-5">
                  {saveMsg && (
                    <p className="text-xs p-2.5 bg-[#FBF1EC] text-[#D96B38] rounded-md">{saveMsg}</p>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[#4A4740] mb-1">Display Name</label>
                    <input
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4740] mb-1">Default Phone Number</label>
                    <input
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4740] mb-1">Default Delivery Address</label>
                    <textarea
                      rows={2}
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 px-5 bg-[#D96B38] hover:bg-[#BE592A] text-white text-xs font-medium rounded-md inline-flex items-center gap-2 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Profile
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
