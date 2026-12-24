import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Edit2,
  Package,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { IngredientDTO, InventoryLogDTO } from '../../types.ts';

type InventoryMenuItemSummary = {
  id: number;
  name: string;
  isAvailable: boolean;
  isSoldOut: boolean;
  trackStock: boolean;
  linkedIngredientCount: number;
};

type IngredientFormState = {
  id?: number;
  name: string;
  unit: 'g' | 'kg' | 'pcs' | 'ml' | 'L';
  stockQuantity: string;
  lowStockThreshold: string;
  costPerUnit: string;
};

const EMPTY_FORM: IngredientFormState = {
  name: '',
  unit: 'pcs',
  stockQuantity: '0',
  lowStockThreshold: '5',
  costPerUnit: '0',
};

const UNITS: ('g' | 'kg' | 'pcs' | 'ml' | 'L')[] = ['pcs', 'g', 'kg', 'ml', 'L'];

export function AdminInventory({
  currencySymbol,
  onNotify,
  onDataChanged,
}: {
  currencySymbol: string;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
}) {
  const [ingredients, setIngredients] = useState<IngredientDTO[]>([]);
  const [logs, setLogs] = useState<InventoryLogDTO[]>([]);
  const [menuItems, setMenuItems] = useState<InventoryMenuItemSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ingredients' | 'dishes' | 'logs'>('ingredients');
  const [editing, setEditing] = useState<IngredientFormState | null>(null);
  const [adjusting, setAdjusting] = useState<{ ingredient: IngredientDTO; mode: 'add' | 'remove'; amount: string; reason: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<IngredientDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/inventory');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load inventory');
      setIngredients(data.ingredients || []);
      setLogs(data.logs || []);
      setMenuItems(data.menuItems || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load inventory', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const isNew = !editing.id;
      const payload = {
        name: editing.name.trim(),
        unit: editing.unit,
        stockQuantity: Math.max(0, Number(editing.stockQuantity) || 0),
        lowStockThreshold: Math.max(0, Number(editing.lowStockThreshold) || 0),
        costPerUnit: Math.max(0, Number(editing.costPerUnit) || 0),
      };
      const res = await authFetch(
        isNew ? '/api/admin/inventory/ingredients' : `/api/admin/inventory/ingredients/${editing.id}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save ingredient');
      onNotify(isNew ? 'Ingredient added.' : 'Ingredient updated.');
      setEditing(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    const rawAmt = Math.abs(Number(adjusting.amount) || 0);
    if (rawAmt <= 0 || adjusting.reason.trim().length < 2) {
      onNotify('Enter a positive quantity and a reason.', true);
      return;
    }
    setSaving(true);
    try {
      const changeAmount = adjusting.mode === 'add' ? rawAmt : -rawAmt;
      const res = await authFetch(`/api/admin/inventory/ingredients/${adjusting.ingredient.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          changeAmount,
          reason: adjusting.reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Adjustment failed');
      onNotify(`Stock updated for ${adjusting.ingredient.name}.`);
      setAdjusting(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Adjustment failed', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      const res = await authFetch(`/api/admin/inventory/ingredients/${confirmDelete.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      onNotify(`${confirmDelete.name} deleted.`);
      setConfirmDelete(null);
      await load();
      onDataChanged();
    } catch {
      onNotify('Unable to delete ingredient.', true);
    }
  };

  const handleToggleSoldOut = async (dish: InventoryMenuItemSummary) => {
    try {
      const res = await authFetch(`/api/admin/menu-items/${dish.id}/sold-out`, {
        method: 'PATCH',
        body: JSON.stringify({ isSoldOut: !dish.isSoldOut }),
      });
      if (!res.ok) throw new Error('Update failed');
      setMenuItems((prev) =>
        prev.map((m) => (m.id === dish.id ? { ...m, isSoldOut: !dish.isSoldOut } : m))
      );
      onNotify(`${dish.name} marked ${!dish.isSoldOut ? 'sold out' : 'back in stock'}.`);
      onDataChanged();
    } catch {
      onNotify('Unable to update dish stock status.', true);
    }
  };

  const lowStockItems = ingredients.filter((i) => i.status === 'low_stock');
  const outOfStockItems = ingredients.filter((i) => i.status === 'out_of_stock');
  const soldOutDishes = menuItems.filter((m) => m.isSoldOut);

  if (loading) {
    return <div className="p-8 text-sm text-neutral-500">Loading inventory &amp; stock levels...</div>;
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-neutral-200/90 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 text-xs">
            <span>Total Ingredients</span>
            <Package className="w-4 h-4 text-[#1B4332]" />
          </div>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular text-neutral-900">
            {ingredients.length}
          </p>
        </div>
        <div className="bg-white border border-amber-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-amber-800 text-xs">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular text-amber-700">
            {lowStockItems.length}
          </p>
        </div>
        <div className="bg-white border border-red-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-red-800 text-xs">
            <span>Out of Stock</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular text-red-700">
            {outOfStockItems.length}
          </p>
        </div>
        <div className="bg-white border border-neutral-200/90 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 text-xs">
            <span>Sold-Out Dishes</span>
            <CheckCircle2 className="w-4 h-4 text-neutral-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular text-neutral-900">
            {soldOutDishes.length}
          </p>
        </div>
      </div>

      {/* Low Stock Warning Banner */}
      {(lowStockItems.length > 0 || outOfStockItems.length > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Restock attention needed</p>
            <p className="text-amber-800">
              {outOfStockItems.length > 0 && (
                <span>
                  Out of stock: <strong>{outOfStockItems.map((i) => i.name).join(', ')}</strong>.{' '}
                </span>
              )}
              {lowStockItems.length > 0 && (
                <span>
                  Running low: <strong>{lowStockItems.map((i) => `${i.name} (${i.stockQuantity} ${i.unit})`).join(', ')}</strong>.
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Tabs + Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-neutral-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('ingredients')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-all ${
              tab === 'ingredients' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Ingredients ({ingredients.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('dishes')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-all ${
              tab === 'dishes' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Dish Availability ({menuItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-all ${
              tab === 'logs' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Usage Logs ({logs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditing(EMPTY_FORM)}
          className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Ingredient</span>
        </button>
      </div>

      {/* Ingredients Table */}
      {tab === 'ingredients' && (
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Ingredient</th>
                <th className="px-4 py-3 font-medium text-right">Current Stock</th>
                <th className="px-4 py-3 font-medium text-right">Low Threshold</th>
                <th className="px-4 py-3 font-medium text-right">Unit Cost</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {ingredients.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-500">
                    No ingredients yet. Add your first pantry item to start tracking stock.
                  </td>
                </tr>
              ) : (
                ingredients.map((ing) => (
                  <tr key={ing.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-medium text-neutral-900">{ing.name}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-neutral-900">
                      {ing.stockQuantity} {ing.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-neutral-500">
                      {ing.lowStockThreshold} {ing.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-neutral-600">
                      {currencySymbol}
                      {ing.costPerUnit.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg font-medium ${
                          ing.status === 'out_of_stock'
                            ? 'bg-red-100 text-red-800'
                            : ing.status === 'low_stock'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#EBF3EE] text-[#1B4332]'
                        }`}
                      >
                        {ing.status === 'out_of_stock'
                          ? 'Out of stock'
                          : ing.status === 'low_stock'
                          ? 'Low stock'
                          : 'In stock'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() =>
                          setAdjusting({
                            ingredient: ing,
                            mode: 'add',
                            amount: '10',
                            reason: 'Restock delivery',
                          })
                        }
                        className="px-2.5 py-1 border border-neutral-300 rounded-lg text-[11px] font-medium hover:bg-neutral-100 inline-flex items-center gap-1 transition-colors"
                      >
                        <ArrowDownUp className="w-3 h-3" />
                        <span>Adjust</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            id: ing.id,
                            name: ing.name,
                            unit: (UNITS.includes(ing.unit as IngredientFormState['unit'])
                              ? ing.unit
                              : 'pcs') as IngredientFormState['unit'],
                            stockQuantity: String(ing.stockQuantity),
                            lowStockThreshold: String(ing.lowStockThreshold),
                            costPerUnit: String(ing.costPerUnit),
                          })
                        }
                        aria-label={`Edit ${ing.name}`}
                        className="p-1.5 rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(ing)}
                        aria-label={`Delete ${ing.name}`}
                        className="p-1.5 rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Quick Dish Sold-Out Toggles */}
      {tab === 'dishes' && (
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Dish</th>
                <th className="px-4 py-3 font-medium">Stock Tracking</th>
                <th className="px-4 py-3 font-medium">Linked Ingredients</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Quick Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {menuItems.map((dish) => (
                <tr key={dish.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3 font-medium text-neutral-900">{dish.name}</td>
                  <td className="px-4 py-3 text-neutral-600">
                    {dish.trackStock ? 'Auto-deduct enabled' : 'Manual only'}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-neutral-600">
                    {dish.linkedIngredientCount}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg font-medium ${
                        dish.isSoldOut
                          ? 'bg-red-100 text-red-800'
                          : dish.isAvailable
                          ? 'bg-[#EBF3EE] text-[#1B4332]'
                          : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {dish.isSoldOut ? 'Sold Out' : dish.isAvailable ? 'In Stock' : 'Hidden'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSoldOut(dish)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        dish.isSoldOut
                          ? 'border-[#1B4332] text-[#1B4332] hover:bg-[#EBF3EE]'
                          : 'border-red-200 text-red-700 hover:bg-red-50'
                      }`}
                    >
                      {dish.isSoldOut ? 'Restore In Stock' : 'Mark Sold Out'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Inventory Usage & Adjustment Logs */}
      {tab === 'logs' && (
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Ingredient</th>
                <th className="px-4 py-3 font-medium text-right">Change</th>
                <th className="px-4 py-3 font-medium">Reason</th>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-500">
                    No inventory movement logs yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-2.5 text-neutral-500 font-mono-tabular whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-neutral-900">
                      {log.ingredientName}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono-tabular font-semibold ${
                        log.changeAmount >= 0 ? 'text-[#1B4332]' : 'text-red-700'
                      }`}
                    >
                      {log.changeAmount >= 0 ? `+${log.changeAmount}` : log.changeAmount} {log.unit}
                    </td>
                    <td className="px-4 py-2.5 text-neutral-700">{log.reason}</td>
                    <td className="px-4 py-2.5 font-mono-tabular text-neutral-500">
                      {log.orderNumber || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-neutral-500">{log.createdBy || 'system'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Ingredient Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveIngredient}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="text-sm font-semibold text-neutral-900">
                {editing.id ? 'Edit Ingredient' : 'Add Ingredient'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Ingredient Name *</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. Buffalo Mozzarella"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Unit</label>
                  <select
                    value={editing.unit}
                    onChange={(e) =>
                      setEditing({ ...editing, unit: e.target.value as IngredientFormState['unit'] })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xl bg-white"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">
                    Cost / Unit ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editing.costPerUnit}
                    onChange={(e) => setEditing({ ...editing, costPerUnit: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Current Stock</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editing.stockQuantity}
                    onChange={(e) => setEditing({ ...editing, stockQuantity: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Low-Stock Threshold</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editing.lowStockThreshold}
                    onChange={(e) => setEditing({ ...editing, lowStockThreshold: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 px-4 border border-neutral-300 rounded-xl text-xs font-medium hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] text-white rounded-xl text-xs font-medium disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Ingredient'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjusting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in"
          onClick={() => setAdjusting(null)}
        >
          <form
            onSubmit={handleAdjustStock}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Adjust Stock</h3>
                <p className="text-xs text-neutral-500">
                  {adjusting.ingredient.name} (Current: {adjusting.ingredient.stockQuantity}{' '}
                  {adjusting.ingredient.unit})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setAdjusting({ ...adjusting, mode: 'add', reason: 'Restock delivery' })}
                className={`flex-1 py-2 rounded-xl border font-medium transition-colors ${
                  adjusting.mode === 'add'
                    ? 'bg-[#EBF3EE] border-[#1B4332] text-[#1B4332]'
                    : 'border-neutral-200 text-neutral-600'
                }`}
              >
                + Add Stock
              </button>
              <button
                type="button"
                onClick={() => setAdjusting({ ...adjusting, mode: 'remove', reason: 'Kitchen waste / spoilage' })}
                className={`flex-1 py-2 rounded-xl border font-medium transition-colors ${
                  adjusting.mode === 'remove'
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'border-neutral-200 text-neutral-600'
                }`}
              >
                − Deduct Stock
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">
                  Quantity ({adjusting.ingredient.unit})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={adjusting.amount}
                  onChange={(e) => setAdjusting({ ...adjusting, amount: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Reason *</label>
                <input
                  required
                  value={adjusting.reason}
                  onChange={(e) => setAdjusting({ ...adjusting, reason: e.target.value })}
                  placeholder="Restock, spoilage, recount..."
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="h-9 px-4 border border-neutral-300 rounded-xl text-xs font-medium hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] text-white rounded-xl text-xs font-medium disabled:opacity-50"
              >
                {saving ? 'Updating...' : 'Apply Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <h3 className="text-sm font-semibold text-neutral-900">Delete Ingredient</h3>
            <p className="text-xs text-neutral-600">
              Remove <strong>{confirmDelete.name}</strong> and its recipe links?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="h-9 px-4 border border-neutral-300 rounded-xl text-xs font-medium hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-9 px-4 bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
