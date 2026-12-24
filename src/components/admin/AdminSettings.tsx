import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type {
  AdminUserDTO,
  DisplayCurrencyEntry,
  RestaurantSettingsDTO,
  StaffInviteDTO,
  StaffPermissions,
} from '../../types.ts';

const LANG_OPTIONS: { code: 'en' | 'es' | 'fr' | 'ar'; label: string }[] = [
  { code: 'en', label: 'English (EN)' },
  { code: 'es', label: 'Español (ES)' },
  { code: 'fr', label: 'Français (FR)' },
  { code: 'ar', label: 'العربية (AR / RTL)' },
];

const PERM_KEYS: { key: keyof StaffPermissions; label: string }[] = [
  { key: 'orders', label: 'Orders' },
  { key: 'menu', label: 'Menu' },
  { key: 'promotions', label: 'Promotions' },
  { key: 'reservations', label: 'Reservations' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'content', label: 'Content' },
  { key: 'customers', label: 'Customers' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'reports', label: 'Reports' },
  { key: 'settings', label: 'Settings' },
];

export function AdminSettings({
  settings,
  isOwner,
  onNotify,
  onDataChanged,
}: {
  settings: RestaurantSettingsDTO;
  isOwner: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
}) {
  const [form, setForm] = useState(settings);
  const [paymentDraft, setPaymentDraft] = useState(settings.acceptedPaymentMethods.join(', '));
  const [staffUsers, setStaffUsers] = useState<AdminUserDTO[]>([]);
  const [invites, setInvites] = useState<StaffInviteDTO[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'staff' | 'owner'>('staff');
  const [invitePerms, setInvitePerms] = useState<StaffPermissions>({
    orders: true,
    menu: true,
    promotions: false,
    reservations: true,
    delivery: false,
    content: false,
    customers: false,
    reviews: true,
    reports: false,
    settings: false,
  });

  useEffect(() => {
    setForm(settings);
    setPaymentDraft(settings.acceptedPaymentMethods.join(', '));
  }, [settings]);

  const loadStaff = async () => {
    const res = await authFetch('/api/admin/staff');
    if (res.ok) {
      const data = await res.json();
      setStaffUsers(data.users);
      setInvites(data.invites);
    }
  };

  useEffect(() => {
    loadStaff();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const availLangs = (form.availableLanguages?.length ? form.availableLanguages : ['en']) as ('en' | 'es' | 'fr' | 'ar')[];
      const defLang = (availLangs.includes((form.defaultLanguage || 'en') as 'en' | 'es' | 'fr' | 'ar')
        ? form.defaultLanguage || 'en'
        : availLangs[0]) as 'en' | 'es' | 'fr' | 'ar';
      const cleanedCurrencies: DisplayCurrencyEntry[] = (form.supportedDisplayCurrencies || [])
        .filter((c) => c.code.trim() && c.symbol.trim() && Number(c.rateFromBase) > 0)
        .map((c) => ({
          code: c.code.trim().toUpperCase(),
          symbol: c.symbol.trim(),
          label: c.label.trim() || c.code.trim().toUpperCase(),
          rateFromBase: Number(c.rateFromBase),
        }));

      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          whatsappNumber: form.whatsappNumber.trim(),
          currencyCode: form.currencyCode.trim().toUpperCase(),
          currencySymbol: form.currencySymbol.trim(),
          currencyDisplayEnabled: Boolean(form.currencyDisplayEnabled),
          supportedDisplayCurrencies: cleanedCurrencies,
          defaultLanguage: defLang,
          availableLanguages: availLangs,
          loyaltyEnabled: Boolean(form.loyaltyEnabled),
          pointsPerCurrencyUnit: Math.max(0, Number(form.pointsPerCurrencyUnit ?? 1)),
          pointsRedemptionRate: Math.max(0, Number(form.pointsRedemptionRate ?? 0.05)),
          minRedeemPoints: Math.max(0, Math.trunc(Number(form.minRedeemPoints ?? 50))),
          taxRatePercent: Number(form.taxRatePercent) || 0,
          timezone: form.timezone.trim(),
          maxGuestsPerSlot: Number(form.maxGuestsPerSlot) || 24,
          acceptedPaymentMethods: paymentDraft
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          whatsappOrderTemplate: form.whatsappOrderTemplate,
          whatsappReservationTemplate: form.whatsappReservationTemplate,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      onNotify('Settings saved.');
      onDataChanged();
    } catch {
      onNotify('Unable to save settings.', true);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/staff/invite', {
      method: 'POST',
      body: JSON.stringify({
        email: inviteEmail.trim(),
        role: inviteRole,
        permissions: invitePerms,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Invite failed', true);
      return;
    }
    onNotify('Staff access updated.');
    setInviteEmail('');
    await loadStaff();
  };

  const removeInvite = async (id: number) => {
    await authFetch(`/api/admin/staff/invite/${id}`, { method: 'DELETE' });
    onNotify('Invite removed.');
    await loadStaff();
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSaveSettings} className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2 className="text-sm font-semibold text-neutral-900">Restaurant Configuration &amp; WhatsApp</h2>
          <button type="submit" className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl transition-all duration-200">
            Save Settings
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">Verified WhatsApp Number (with country code)</label>
            <input
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              placeholder="e.g. +15551234567"
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Currency Code</label>
            <input
              value={form.currencyCode}
              onChange={(e) => setForm({ ...form, currencyCode: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Currency Symbol</label>
            <input
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">Tax Rate (%)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={form.taxRatePercent}
              onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Timezone</label>
            <input
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Max Reservation Guests / Time Slot</label>
            <input
              type="number"
              min="1"
              max="500"
              value={form.maxGuestsPerSlot}
              onChange={(e) => setForm({ ...form, maxGuestsPerSlot: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
            />
          </div>
        </div>

        <div className="text-xs">
          <label className="block text-neutral-600 mb-1">Accepted Offline Payment Methods (comma-separated)</label>
          <input
            value={paymentDraft}
            onChange={(e) => setPaymentDraft(e.target.value)}
            placeholder="Cash on Delivery, Cash on Pickup"
            className="w-full px-3 py-2 border border-neutral-300 rounded-xl"
          />
          <p className="text-[11px] text-neutral-500 mt-1">
            Online card processing is intentionally disabled unless a real payment gateway is integrated.
          </p>
        </div>

        {/* Loyalty Rewards Rules */}
        <div className="pt-4 border-t border-neutral-200 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-neutral-900">Loyalty Rewards Program</h3>
              <p className="text-[11px] text-neutral-500">
                Points are earned automatically when orders are marked completed and can be redeemed at checkout.
              </p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.loyaltyEnabled)}
                onChange={(e) => setForm({ ...form, loyaltyEnabled: e.target.checked })}
                className="accent-[#1B4332]"
              />
              <span className="font-medium">Enabled</span>
            </label>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-neutral-600 mb-1">Points Earned / 1 {form.currencyCode}</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.pointsPerCurrencyUnit ?? 1}
                onChange={(e) => setForm({ ...form, pointsPerCurrencyUnit: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-neutral-600 mb-1">Value / Point ({form.currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.pointsRedemptionRate ?? 0.05}
                onChange={(e) => setForm({ ...form, pointsRedemptionRate: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-neutral-600 mb-1">Minimum Points to Redeem</label>
              <input
                type="number"
                step="1"
                min="0"
                value={form.minRedeemPoints ?? 50}
                onChange={(e) => setForm({ ...form, minRedeemPoints: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
              />
            </div>
          </div>
        </div>

        {/* Languages & Display Currencies */}
        <div className="pt-4 border-t border-neutral-200 space-y-4 text-xs">
          <div>
            <h3 className="font-semibold text-neutral-900">Languages &amp; Display Currencies</h3>
            <p className="text-[11px] text-neutral-500">
              Display currencies show approximate converted prices only — checkout always settles in {form.currencyCode}.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-neutral-600 font-medium">Available Languages</label>
              <div className="flex flex-wrap gap-3">
                {LANG_OPTIONS.map((lang) => {
                  const list = form.availableLanguages || ['en'];
                  const checked = list.includes(lang.code);
                  return (
                    <label key={lang.code} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? Array.from(new Set([...list, lang.code]))
                            : list.filter((c) => c !== lang.code);
                          setForm({ ...form, availableLanguages: next.length > 0 ? next : ['en'] });
                        }}
                        className="accent-[#1B4332]"
                      />
                      <span>{lang.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-neutral-600 font-medium mb-1">Default Language</label>
              <select
                value={form.defaultLanguage || 'en'}
                onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-xl bg-white"
              >
                {LANG_OPTIONS.filter((l) => (form.availableLanguages || ['en']).includes(l.code)).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-neutral-800">
                <input
                  type="checkbox"
                  checked={Boolean(form.currencyDisplayEnabled)}
                  onChange={(e) => setForm({ ...form, currencyDisplayEnabled: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Enable approximate display currency switcher</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    supportedDisplayCurrencies: [
                      ...(form.supportedDisplayCurrencies || []),
                      { code: 'EUR', symbol: '€', label: 'Euro', rateFromBase: 0.92 },
                    ],
                  })
                }
                className="text-xs font-medium text-[#1B4332] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Currency</span>
              </button>
            </div>

            {(form.supportedDisplayCurrencies || []).length > 0 && (
              <div className="space-y-2">
                {(form.supportedDisplayCurrencies || []).map((cur, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      placeholder="Code"
                      value={cur.code}
                      onChange={(e) => {
                        const next = [...(form.supportedDisplayCurrencies || [])];
                        next[idx] = { ...next[idx], code: e.target.value.toUpperCase() };
                        setForm({ ...form, supportedDisplayCurrencies: next });
                      }}
                      className="col-span-2 px-2.5 py-1.5 border border-neutral-300 rounded-xl font-mono uppercase"
                    />
                    <input
                      placeholder="Symbol"
                      value={cur.symbol}
                      onChange={(e) => {
                        const next = [...(form.supportedDisplayCurrencies || [])];
                        next[idx] = { ...next[idx], symbol: e.target.value };
                        setForm({ ...form, supportedDisplayCurrencies: next });
                      }}
                      className="col-span-2 px-2.5 py-1.5 border border-neutral-300 rounded-xl"
                    />
                    <input
                      placeholder="Label"
                      value={cur.label}
                      onChange={(e) => {
                        const next = [...(form.supportedDisplayCurrencies || [])];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setForm({ ...form, supportedDisplayCurrencies: next });
                      }}
                      className="col-span-4 px-2.5 py-1.5 border border-neutral-300 rounded-xl"
                    />
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      placeholder="Rate"
                      value={cur.rateFromBase}
                      onChange={(e) => {
                        const next = [...(form.supportedDisplayCurrencies || [])];
                        next[idx] = { ...next[idx], rateFromBase: Number(e.target.value) };
                        setForm({ ...form, supportedDisplayCurrencies: next });
                      }}
                      className="col-span-3 px-2.5 py-1.5 border border-neutral-300 rounded-xl font-mono-tabular"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          supportedDisplayCurrencies: (form.supportedDisplayCurrencies || []).filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="col-span-1 p-1.5 text-neutral-400 hover:text-red-700 justify-self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs pt-2 border-t border-neutral-200">
          <div>
            <label className="block text-neutral-600 mb-1">WhatsApp Order Template</label>
            <textarea
              rows={7}
              value={form.whatsappOrderTemplate}
              onChange={(e) => setForm({ ...form, whatsappOrderTemplate: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono text-[11px]"
            />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">WhatsApp Reservation Template</label>
            <textarea
              rows={7}
              value={form.whatsappReservationTemplate}
              onChange={(e) => setForm({ ...form, whatsappReservationTemplate: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono text-[11px]"
            />
          </div>
        </div>
      </form>

      {/* Staff Roles */}
      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Staff Accounts &amp; Permissions</h2>
          <p className="text-xs text-neutral-500">Authorize staff Google emails and choose which modules they can access.</p>
        </div>

        {isOwner && (
          <form onSubmit={handleInvite} className="p-4 bg-neutral-50 border border-neutral-200 rounded-xl space-y-3 text-xs">
            <div className="flex flex-wrap gap-3">
              <input
                type="email"
                required
                placeholder="staff@restaurant.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-neutral-300 rounded-xl"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'staff' | 'owner')}
                className="px-3 py-2 bg-white border border-neutral-300 rounded-xl"
              >
                <option value="staff">Staff (Scoped)</option>
                <option value="owner">Owner (Full Access)</option>
              </select>
              <button type="submit" className="h-9 px-4 bg-[#1B4332] text-white font-medium rounded-xl">
                Save Access
              </button>
            </div>

            {inviteRole === 'staff' && (
              <div className="flex flex-wrap gap-4 pt-1">
                {PERM_KEYS.map((pk) => (
                  <label key={pk.key} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={invitePerms[pk.key]}
                      onChange={(e) =>
                        setInvitePerms({ ...invitePerms, [pk.key]: e.target.checked })
                      }
                      className="accent-[#1B4332]"
                    />
                    <span>{pk.label}</span>
                  </label>
                ))}
              </div>
            )}
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Modules</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {staffUsers.map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2.5 font-medium">{u.email}</td>
                  <td className="px-3 py-2.5 capitalize">{u.role}</td>
                  <td className="px-3 py-2.5 text-neutral-500">
                    {u.role === 'owner'
                      ? 'All modules'
                      : PERM_KEYS.filter((p) => u.permissions?.[p.key])
                          .map((p) => p.label)
                          .join(', ') || 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {invites.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-neutral-200">
            <p className="text-xs font-medium text-neutral-700">Pre-Authorized Staff Invites</p>
            {invites.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-100">
                <span>
                  <span className="font-medium">{inv.email}</span> · <span className="capitalize text-neutral-500">{inv.role}</span>
                </span>
                {isOwner && (
                  <button type="button" onClick={() => removeInvite(inv.id)} className="text-neutral-400 hover:text-red-700">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
