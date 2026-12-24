import { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney } from '../../lib/format.ts';
import type { CouponDTO, PromotionDTO } from '../../types.ts';

export function AdminPromotions({
  currencySymbol,
  onNotify,
  onDataChanged,
}: {
  currencySymbol: string;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
}) {
  const [promotions, setPromotions] = useState<PromotionDTO[]>([]);
  const [coupons, setCoupons] = useState<CouponDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [editPromo, setEditPromo] = useState<Partial<PromotionDTO> | null>(null);
  const [editCoupon, setEditCoupon] = useState<Partial<CouponDTO> | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/promotions');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load offers');
      setPromotions(data.promotions);
      setCoupons(data.coupons);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load offers', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const savePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPromo) return;
    try {
      const isNew = !editPromo.id;
      const res = await authFetch(
        isNew ? '/api/admin/promotions' : `/api/admin/promotions/${editPromo.id}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify({
            title: editPromo.title || '',
            description: editPromo.description || '',
            promoType: editPromo.promoType || 'percentage',
            discountValue: Number(editPromo.discountValue) || 0,
            minOrderAmount: Number(editPromo.minOrderAmount) || 0,
            startsAt: editPromo.startsAt || null,
            endsAt: editPromo.endsAt || null,
            isActive: editPromo.isActive ?? true,
            bannerEnabled: editPromo.bannerEnabled ?? false,
          }),
        }
      );
      if (!res.ok) throw new Error('Failed to save promotion');
      onNotify(isNew ? 'Promotion created.' : 'Promotion updated.');
      setEditPromo(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    }
  };

  const saveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCoupon) return;
    try {
      const isNew = !editCoupon.id;
      const res = await authFetch(
        isNew ? '/api/admin/coupons' : `/api/admin/coupons/${editCoupon.id}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify({
            code: (editCoupon.code || '').trim().toUpperCase(),
            description: editCoupon.description || '',
            discountType: editCoupon.discountType || 'percentage',
            discountValue: Number(editCoupon.discountValue) || 0,
            minOrderAmount: Number(editCoupon.minOrderAmount) || 0,
            maxDiscountAmount:
              editCoupon.maxDiscountAmount !== null && editCoupon.maxDiscountAmount !== undefined
                ? Number(editCoupon.maxDiscountAmount)
                : null,
            usageLimit:
              editCoupon.usageLimit !== null && editCoupon.usageLimit !== undefined
                ? Number(editCoupon.usageLimit)
                : null,
            startsAt: editCoupon.startsAt || null,
            endsAt: editCoupon.endsAt || null,
            isActive: editCoupon.isActive ?? true,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save coupon');
      onNotify(isNew ? 'Coupon created.' : 'Coupon updated.');
      setEditCoupon(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    }
  };

  const removePromo = async (id: number) => {
    await authFetch(`/api/admin/promotions/${id}`, { method: 'DELETE' });
    onNotify('Promotion deleted.');
    await load();
    onDataChanged();
  };

  const removeCoupon = async (id: number) => {
    await authFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
    onNotify('Coupon deleted.');
    await load();
  };

  if (loading) return <div className="p-8 text-sm text-neutral-500">Loading promotions...</div>;

  return (
    <div className="space-y-8">
      {/* Promotions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Automatic Promotions &amp; Happy Hour</h2>
            <p className="text-xs text-neutral-500">Validated on the server at checkout. Expired windows stop automatically.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditPromo({
                title: '',
                description: '',
                promoType: 'percentage',
                discountValue: 10,
                minOrderAmount: 0,
                isActive: true,
                bannerEnabled: false,
              })
            }
            className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Promotion</span>
          </button>
        </div>

        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Offer</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Discount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {promotions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500">No promotions yet.</td>
                </tr>
              ) : (
                promotions.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-neutral-900">{p.title}</p>
                      <p className="text-[11px] text-neutral-500">
                        Min {formatMoney(p.minOrderAmount, currencySymbol)}
                        {p.bannerEnabled ? ' · Banner enabled' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 capitalize text-neutral-600">{p.promoType.replace('_', ' ')}</td>
                    <td className="px-4 py-3 font-mono-tabular">
                      {p.promoType === 'fixed'
                        ? formatMoney(p.discountValue, currencySymbol)
                        : p.promoType === 'bogo'
                          ? 'BOGO'
                          : `${p.discountValue}%`}
                    </td>
                    <td className="px-4 py-3">
                      {p.isExpired ? 'Expired' : p.isActive ? 'Active' : 'Inactive'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button type="button" onClick={() => setEditPromo(p)} className="p-1 text-neutral-600 hover:text-neutral-900">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => removePromo(p.id)} className="p-1 text-neutral-500 hover:text-red-700">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Coupons */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Promo Codes &amp; Limited-Use Coupons</h2>
            <p className="text-xs text-neutral-500">Customers enter these inside the shopping cart.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditCoupon({
                code: '',
                description: '',
                discountType: 'percentage',
                discountValue: 10,
                minOrderAmount: 0,
                isActive: true,
              })
            }
            className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Coupon</span>
          </button>
        </div>

        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Value</th>
                <th className="px-4 py-3 font-medium">Usage</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {coupons.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500">No coupons created yet.</td>
                </tr>
              ) : (
                coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono-tabular font-semibold text-neutral-900">{c.code}</td>
                    <td className="px-4 py-3 font-mono-tabular">
                      {c.discountType === 'percentage'
                        ? `${c.discountValue}%`
                        : formatMoney(c.discountValue, currencySymbol)}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-neutral-600">
                      {c.usageCount} / {c.usageLimit ?? '∞'}
                    </td>
                    <td className="px-4 py-3">
                      {c.isExpired ? 'Expired' : c.isActive ? 'Active' : 'Inactive'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button type="button" onClick={() => setEditCoupon(c)} className="p-1 text-neutral-600 hover:text-neutral-900">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => removeCoupon(c.id)} className="p-1 text-neutral-500 hover:text-red-700">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Promotion Modal */}
      {editPromo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setEditPromo(null)}>
          <form onSubmit={savePromo} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold">{editPromo.id ? 'Edit Promotion' : 'New Promotion'}</h3>
              <button type="button" onClick={() => setEditPromo(null)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <input
              required
              placeholder="Title"
              value={editPromo.title || ''}
              onChange={(e) => setEditPromo({ ...editPromo, title: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl"
            />
            <textarea
              placeholder="Description"
              rows={2}
              value={editPromo.description || ''}
              onChange={(e) => setEditPromo({ ...editPromo, description: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editPromo.promoType || 'percentage'}
                onChange={(e) => setEditPromo({ ...editPromo, promoType: e.target.value as PromotionDTO['promoType'] })}
                className="px-3 py-2 text-xs border border-neutral-300 rounded-xl"
              >
                <option value="percentage">Percentage Off</option>
                <option value="fixed">Fixed Amount Off</option>
                <option value="bogo">Buy One Get One</option>
                <option value="happy_hour">Happy Hour (%)</option>
              </select>
              <input
                type="number"
                step="0.01"
                placeholder="Value"
                value={editPromo.discountValue ?? 0}
                onChange={(e) => setEditPromo({ ...editPromo, discountValue: Number(e.target.value) })}
                className="px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
              />
            </div>
            <input
              type="number"
              step="0.01"
              placeholder="Minimum Order Amount"
              value={editPromo.minOrderAmount ?? 0}
              onChange={(e) => setEditPromo({ ...editPromo, minOrderAmount: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-500 mb-1">Starts At</label>
                <input
                  type="date"
                  value={editPromo.startsAt ? editPromo.startsAt.slice(0, 10) : ''}
                  onChange={(e) => setEditPromo({ ...editPromo, startsAt: e.target.value ? `${e.target.value}T00:00:00.000Z` : null })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">Ends At</label>
                <input
                  type="date"
                  value={editPromo.endsAt ? editPromo.endsAt.slice(0, 10) : ''}
                  onChange={(e) => setEditPromo({ ...editPromo, endsAt: e.target.value ? `${e.target.value}T23:59:59.000Z` : null })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl"
                />
              </div>
            </div>
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={editPromo.isActive ?? true} onChange={(e) => setEditPromo({ ...editPromo, isActive: e.target.checked })} className="accent-[#1B4332]" />
                <span>Active</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={editPromo.bannerEnabled ?? false} onChange={(e) => setEditPromo({ ...editPromo, bannerEnabled: e.target.checked })} className="accent-[#1B4332]" />
                <span>Show top banner</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditPromo(null)} className="h-9 px-4 border border-neutral-300 text-xs rounded-xl">Cancel</button>
              <button type="submit" className="h-9 px-4 bg-[#1B4332] text-white text-xs font-medium rounded-xl">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Coupon Modal */}
      {editCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setEditCoupon(null)}>
          <form onSubmit={saveCoupon} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold">{editCoupon.id ? 'Edit Coupon' : 'New Coupon'}</h3>
              <button type="button" onClick={() => setEditCoupon(null)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <input
              required
              placeholder="CODE (e.g. WELCOME10)"
              value={editCoupon.code || ''}
              onChange={(e) => setEditCoupon({ ...editCoupon, code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono uppercase"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editCoupon.discountType || 'percentage'}
                onChange={(e) => setEditCoupon({ ...editCoupon, discountType: e.target.value as 'percentage' | 'fixed' })}
                className="px-3 py-2 text-xs border border-neutral-300 rounded-xl"
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed Amount</option>
              </select>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Value"
                value={editCoupon.discountValue ?? 10}
                onChange={(e) => setEditCoupon({ ...editCoupon, discountValue: Number(e.target.value) })}
                className="px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.01"
                placeholder="Min Order"
                value={editCoupon.minOrderAmount ?? 0}
                onChange={(e) => setEditCoupon({ ...editCoupon, minOrderAmount: Number(e.target.value) })}
                className="px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
              />
              <input
                type="number"
                placeholder="Usage Limit (optional)"
                value={editCoupon.usageLimit ?? ''}
                onChange={(e) => setEditCoupon({ ...editCoupon, usageLimit: e.target.value ? Number(e.target.value) : null })}
                className="px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-500 mb-1">Starts At</label>
                <input
                  type="date"
                  value={editCoupon.startsAt ? editCoupon.startsAt.slice(0, 10) : ''}
                  onChange={(e) => setEditCoupon({ ...editCoupon, startsAt: e.target.value ? `${e.target.value}T00:00:00.000Z` : null })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">Ends At</label>
                <input
                  type="date"
                  value={editCoupon.endsAt ? editCoupon.endsAt.slice(0, 10) : ''}
                  onChange={(e) => setEditCoupon({ ...editCoupon, endsAt: e.target.value ? `${e.target.value}T23:59:59.000Z` : null })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editCoupon.isActive ?? true} onChange={(e) => setEditCoupon({ ...editCoupon, isActive: e.target.checked })} className="accent-[#1B4332]" />
              <span>Active</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditCoupon(null)} className="h-9 px-4 border border-neutral-300 text-xs rounded-xl">Cancel</button>
              <button type="submit" className="h-9 px-4 bg-[#1B4332] text-white text-xs font-medium rounded-xl">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
