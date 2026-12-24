import { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney } from '../../lib/format.ts';
import type { DeliveryZoneDTO, RestaurantSettingsDTO } from '../../types.ts';

export function AdminDelivery({
  settings,
  onNotify,
  onDataChanged,
}: {
  settings: RestaurantSettingsDTO;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
}) {
  const sym = settings.currencySymbol || '$';
  const [zones, setZones] = useState<DeliveryZoneDTO[]>([]);
  const [pickupEnabled, setPickupEnabled] = useState(settings.pickupEnabled);
  const [deliveryEnabled, setDeliveryEnabled] = useState(settings.deliveryEnabled);
  const [editing, setEditing] = useState<Partial<DeliveryZoneDTO> | null>(null);

  const load = async () => {
    try {
      const res = await authFetch('/api/admin/delivery-zones');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load zones');
      setZones(data.zones);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load zones', true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveFulfillmentToggles = async () => {
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ pickupEnabled, deliveryEnabled }),
      });
      if (!res.ok) throw new Error('Save failed');
      onNotify('Fulfillment settings saved.');
      onDataChanged();
    } catch {
      onNotify('Unable to save fulfillment toggles.', true);
    }
  };

  const saveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const isNew = !editing.id;
    const res = await authFetch(
      isNew ? '/api/admin/delivery-zones' : `/api/admin/delivery-zones/${editing.id}`,
      {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify({
          name: editing.name || '',
          description: editing.description || '',
          deliveryFee: Number(editing.deliveryFee) || 0,
          minOrderAmount: Number(editing.minOrderAmount) || 0,
          freeDeliveryThreshold:
            editing.freeDeliveryThreshold !== null && editing.freeDeliveryThreshold !== undefined
              ? Number(editing.freeDeliveryThreshold)
              : null,
          estimatedMinutes: editing.estimatedMinutes || '30–45 min',
          isActive: editing.isActive ?? true,
          sortOrder: Number(editing.sortOrder) || 0,
        }),
      }
    );
    if (!res.ok) {
      onNotify('Failed to save delivery zone.', true);
      return;
    }
    onNotify(isNew ? 'Zone added.' : 'Zone updated.');
    setEditing(null);
    await load();
    onDataChanged();
  };

  const deleteZone = async (id: number) => {
    await authFetch(`/api/admin/delivery-zones/${id}`, { method: 'DELETE' });
    onNotify('Delivery zone deleted.');
    await load();
    onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5 space-y-4">
        <h2 className="text-sm font-semibold text-neutral-900">Fulfillment Availability</h2>
        <div className="flex flex-wrap gap-6 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={pickupEnabled}
              onChange={(e) => setPickupEnabled(e.target.checked)}
              className="accent-[#1B4332]"
            />
            <span>Allow Pickup Orders</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={deliveryEnabled}
              onChange={(e) => setDeliveryEnabled(e.target.checked)}
              className="accent-[#1B4332]"
            />
            <span>Allow Delivery Orders</span>
          </label>
        </div>
        <button
          type="button"
          onClick={saveFulfillmentToggles}
          className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl transition-all duration-200"
        >
          Save Fulfillment Options
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Delivery Zones &amp; Fees</h2>
          <button
            type="button"
            onClick={() =>
              setEditing({
                name: '',
                description: '',
                deliveryFee: 0,
                minOrderAmount: 0,
                freeDeliveryThreshold: null,
                estimatedMinutes: '30–45 min',
                isActive: true,
              })
            }
            className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Zone</span>
          </button>
        </div>

        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Zone</th>
                <th className="px-4 py-3 font-medium text-right">Fee</th>
                <th className="px-4 py-3 font-medium text-right">Min Order</th>
                <th className="px-4 py-3 font-medium text-right">Free Over</th>
                <th className="px-4 py-3 font-medium">ETA</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {zones.map((z) => (
                <tr key={z.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-neutral-900">{z.name}</p>
                    <p className="text-[11px] text-neutral-500">{z.description}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono-tabular">{formatMoney(z.deliveryFee, sym)}</td>
                  <td className="px-4 py-3 text-right font-mono-tabular">{formatMoney(z.minOrderAmount, sym)}</td>
                  <td className="px-4 py-3 text-right font-mono-tabular">
                    {z.freeDeliveryThreshold ? formatMoney(z.freeDeliveryThreshold, sym) : '—'}
                  </td>
                  <td className="px-4 py-3 text-neutral-600">{z.estimatedMinutes}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button type="button" onClick={() => setEditing(z)} className="p-1 text-neutral-600 hover:text-neutral-900">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => deleteZone(z.id)} className="p-1 text-neutral-500 hover:text-red-700">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setEditing(null)}>
          <form onSubmit={saveZone} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold">{editing.id ? 'Edit Zone' : 'New Delivery Zone'}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <input
              required
              placeholder="Zone name"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl"
            />
            <input
              placeholder="Description"
              value={editing.description || ''}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl"
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block text-neutral-500 mb-1">Fee</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.deliveryFee ?? 0}
                  onChange={(e) => setEditing({ ...editing, deliveryFee: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">Min Order</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.minOrderAmount ?? 0}
                  onChange={(e) => setEditing({ ...editing, minOrderAmount: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">Free Over</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.freeDeliveryThreshold ?? ''}
                  onChange={(e) => setEditing({ ...editing, freeDeliveryThreshold: e.target.value ? Number(e.target.value) : null })}
                  className="w-full px-2 py-1.5 border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
            </div>
            <input
              placeholder="ETA e.g. 30–45 min"
              value={editing.estimatedMinutes || ''}
              onChange={(e) => setEditing({ ...editing, estimatedMinutes: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="h-9 px-4 border border-neutral-300 text-xs rounded-xl">Cancel</button>
              <button type="submit" className="h-9 px-4 bg-[#1B4332] text-white text-xs font-medium rounded-xl">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
