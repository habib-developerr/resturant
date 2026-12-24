import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit2, Plus, Trash2, Upload, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney } from '../../lib/format.ts';
import type {
  CategoryDTO,
  CustomizationGroupDTO,
  ExtraDTO,
  IngredientDTO,
  MenuItemDTO,
  VariantDTO,
} from '../../types.ts';
import { SafeImage } from '../SafeImage.tsx';

type AdminMenuProps = {
  currencySymbol: string;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
};

export function AdminMenu({ currencySymbol, onNotify, onDataChanged }: AdminMenuProps) {
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [items, setItems] = useState<MenuItemDTO[]>([]);
  const [ingredients, setIngredients] = useState<IngredientDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'items' | 'categories'>('items');
  const [editingItem, setEditingItem] = useState<Partial<MenuItemDTO> | null>(null);
  const [editingCat, setEditingCat] = useState<Partial<CategoryDTO> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'item' | 'cat'; id: number; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [menuRes, invRes] = await Promise.all([
        authFetch('/api/admin/menu-items'),
        authFetch('/api/admin/inventory'),
      ]);
      const data = await menuRes.json();
      if (!menuRes.ok) throw new Error(data.error || 'Failed to load menu');
      setCategories(data.categories);
      setItems(data.menuItems);
      if (invRes.ok) {
        const invData = await invRes.json();
        setIngredients(invData.ingredients || []);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load menu', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleImageUpload = async (file: File, onUrl: (url: string) => void) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onNotify('Please upload a JPG, PNG, or WebP image.', true);
      return;
    }
    if (file.size > 2.4 * 1024 * 1024) {
      onNotify('Image must be smaller than 2.4 MB.', true);
      return;
    }
    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });
      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Upload failed');
      onUrl(out.url);
      onNotify('Image uploaded and saved to database.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image upload failed', true);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    try {
      const isNew = !editingCat.id;
      const res = await authFetch(
        isNew ? '/api/admin/categories' : `/api/admin/categories/${editingCat.id}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify({
            name: editingCat.name || '',
            description: editingCat.description || '',
            imageUrl: editingCat.imageUrl || '',
            sortOrder: Number(editingCat.sortOrder) || 0,
            isActive: editingCat.isActive ?? true,
          }),
        }
      );
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Failed to save category');
      onNotify(isNew ? 'Category created.' : 'Category updated.');
      setEditingCat(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      const isNew = !editingItem.id;
      const res = await authFetch(
        isNew ? '/api/admin/menu-items' : `/api/admin/menu-items/${editingItem.id}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify({
            categoryId: Number(editingItem.categoryId),
            name: editingItem.name || '',
            description: editingItem.description || '',
            regularPrice: Number(editingItem.regularPrice) || 0,
            discountedPrice:
              editingItem.discountedPrice !== null &&
              editingItem.discountedPrice !== undefined &&
              String(editingItem.discountedPrice) !== ''
                ? Number(editingItem.discountedPrice)
                : null,
            imageUrl: editingItem.imageUrl || '',
            dietaryLabels: editingItem.dietaryLabels || [],
            allergens: editingItem.allergens || [],
            isFeatured: Boolean(editingItem.isFeatured),
            isPopular: Boolean(editingItem.isPopular),
            isAvailable: editingItem.isAvailable ?? true,
            isSoldOut: Boolean(editingItem.isSoldOut),
            trackStock: Boolean(editingItem.trackStock),
            sortOrder: Number(editingItem.sortOrder) || 0,
            variants: (editingItem.variants || [])
              .filter((v) => v.name.trim())
              .map((v) => ({
                name: v.name.trim(),
                priceDelta: Number(v.priceDelta) || 0,
                isDefault: Boolean(v.isDefault),
              })),
            extras: (editingItem.extras || [])
              .filter((ex) => ex.name.trim())
              .map((ex) => ({
                name: ex.name.trim(),
                price: Number(ex.price) || 0,
                isAvailable: ex.isAvailable ?? true,
              })),
            customizationGroups: (editingItem.customizationGroups || [])
              .filter((g) => g.name.trim())
              .map((g) => ({
                name: g.name.trim(),
                description: (g.description || '').trim(),
                isRequired: Boolean(g.isRequired),
                minSelections: Math.max(0, Number(g.minSelections) || 0),
                maxSelections: Math.max(1, Number(g.maxSelections) || 1),
                isActive: g.isActive ?? true,
                options: (g.options || [])
                  .filter((o) => o.name.trim())
                  .map((o) => ({
                    name: o.name.trim(),
                    additionalPrice: Math.max(0, Number(o.additionalPrice) || 0),
                    isDefault: Boolean(o.isDefault),
                    isAvailable: o.isAvailable ?? true,
                  })),
              })),
            ingredientLinks: (editingItem.ingredientLinks || [])
              .filter((l) => Number(l.ingredientId) > 0 && Number(l.quantityRequired) > 0)
              .map((l) => ({
                ingredientId: Number(l.ingredientId),
                quantityRequired: Number(l.quantityRequired),
              })),
          }),
        }
      );
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Failed to save menu item');
      onNotify(isNew ? 'Menu item created.' : 'Menu item updated.');
      setEditingItem(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    }
  };

  const handleToggleSoldOut = async (item: MenuItemDTO) => {
    try {
      const next = !item.isSoldOut;
      const res = await authFetch(`/api/admin/menu-items/${item.id}/sold-out`, {
        method: 'PATCH',
        body: JSON.stringify({ isSoldOut: next }),
      });
      if (!res.ok) throw new Error('Update failed');
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, isSoldOut: next } : it)));
      onNotify(`${item.name} marked ${next ? 'sold out' : 'available'}.`);
      onDataChanged();
    } catch {
      onNotify('Unable to update sold-out status.', true);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    try {
      const url =
        confirmDelete.type === 'item'
          ? `/api/admin/menu-items/${confirmDelete.id}`
          : `/api/admin/categories/${confirmDelete.id}`;
      const res = await authFetch(url, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      onNotify(`${confirmDelete.name} deleted.`);
      setConfirmDelete(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', true);
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= items.length) return;
    const copy = [...items];
    const tmp = copy[index];
    copy[index] = copy[swapIdx];
    copy[swapIdx] = tmp;
    const reindexed = copy.map((it, i) => ({ id: it.id, sortOrder: i }));
    setItems(copy.map((it, i) => ({ ...it, sortOrder: i })));
    try {
      await authFetch('/api/admin/menu-items/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ orders: reindexed }),
      });
      onDataChanged();
    } catch {
      onNotify('Could not persist order.', true);
      await load();
    }
  };

  const openNewItem = () => {
    setEditingItem({
      categoryId: categories[0]?.id,
      name: '',
      description: '',
      regularPrice: 0,
      discountedPrice: null,
      imageUrl: '',
      dietaryLabels: [],
      allergens: [],
      isFeatured: false,
      isPopular: false,
      isAvailable: true,
      isSoldOut: false,
      trackStock: false,
      sortOrder: items.length,
      variants: [],
      extras: [],
      customizationGroups: [],
      ingredientLinks: [],
    });
  };

  if (loading) {
    return <div className="p-8 text-sm text-neutral-500">Loading menu catalog...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-neutral-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-all duration-200 ${
              tab === 'items' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Dishes ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-all duration-200 ${
              tab === 'categories' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Categories ({categories.length})
          </button>
        </div>

        {tab === 'items' ? (
          <button
            type="button"
            disabled={categories.length === 0}
            onClick={openNewItem}
            className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] disabled:opacity-50 text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Dish</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setEditingCat({ name: '', description: '', imageUrl: '', sortOrder: categories.length, isActive: true })}
            className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Category</span>
          </button>
        )}
      </div>

      {tab === 'items' ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Dish</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-500">
                    No menu items yet. Add your first dish.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleReorder(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move up"
                          className="p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReorder(idx, 1)}
                          disabled={idx === items.length - 1}
                          aria-label="Move down"
                          className="p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <SafeImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-10 h-10 object-cover rounded-xl shrink-0 bg-neutral-100"
                        />
                        <div>
                          <p className="font-medium text-neutral-900">{item.name}</p>
                          <p className="text-[11px] text-neutral-500">
                            {[
                              item.isFeatured ? 'Featured' : '',
                              item.isPopular ? 'Popular' : '',
                              (item.customizationGroups?.length ?? 0) > 0
                                ? `${item.customizationGroups!.length} custom groups`
                                : '',
                              item.variants.length > 0 ? `${item.variants.length} options` : '',
                              item.extras.length > 0 ? `${item.extras.length} extras` : '',
                              item.trackStock ? 'Tracked stock' : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Standard'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-neutral-600">{item.categoryName}</td>
                    <td className="px-4 py-2.5 text-right font-mono-tabular">
                      {item.discountedPrice !== null && item.discountedPrice < item.regularPrice ? (
                        <div>
                          <span className="font-medium text-[#1B4332]">
                            {formatMoney(item.discountedPrice, currencySymbol)}
                          </span>
                          <span className="block text-[10px] text-neutral-400 line-through">
                            {formatMoney(item.regularPrice, currencySymbol)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-medium text-neutral-900">
                          {formatMoney(item.regularPrice, currencySymbol)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleSoldOut(item)}
                        title="Click to toggle sold-out status"
                        className={`px-2.5 py-0.5 rounded-lg font-medium transition-colors ${
                          item.isSoldOut
                            ? 'bg-red-100 text-red-800 hover:bg-red-200'
                            : item.isAvailable
                            ? 'bg-[#EBF3EE] text-[#1B4332] hover:bg-[#d8e8df]'
                            : 'bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        {item.isSoldOut ? 'Sold Out' : item.isAvailable ? 'Available' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingItem(item)}
                        aria-label={`Edit ${item.name}`}
                        className="p-1.5 rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'item', id: item.id, name: item.name })}
                        aria-label={`Delete ${item.name}`}
                        className="p-1.5 rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700 transition-colors"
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
      ) : (
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium">Sort</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3 font-medium text-neutral-900">{cat.name}</td>
                  <td className="px-4 py-3 text-neutral-600">{cat.description}</td>
                  <td className="px-4 py-3 font-mono-tabular text-neutral-600">{cat.sortOrder}</td>
                  <td className="px-4 py-3">{cat.isActive ? 'Active' : 'Hidden'}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button type="button" onClick={() => setEditingCat(cat)} className="p-1.5 text-neutral-600 hover:text-neutral-900">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'cat', id: cat.id, name: cat.name })}
                      className="p-1.5 text-neutral-500 hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Dish Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setEditingItem(null)}>
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-5 animate-modal-in"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="text-base font-semibold text-neutral-900">
                {editingItem.id ? 'Edit Dish' : 'New Dish'}
              </h3>
              <button type="button" onClick={() => setEditingItem(null)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Dish Name *</label>
                <input
                  required
                  value={editingItem.name || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Category *</label>
                <select
                  required
                  value={editingItem.categoryId || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, categoryId: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={editingItem.description || ''}
                onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Regular Price *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editingItem.regularPrice ?? 0}
                  onChange={(e) => setEditingItem({ ...editingItem, regularPrice: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Discounted Price</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editingItem.discountedPrice ?? ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      discountedPrice: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Sort Order</label>
                <input
                  type="number"
                  min="0"
                  value={editingItem.sortOrder ?? 0}
                  onChange={(e) => setEditingItem({ ...editingItem, sortOrder: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Food Image URL or Upload</label>
              <div className="flex items-center gap-2">
                <input
                  value={editingItem.imageUrl || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, imageUrl: e.target.value })}
                  placeholder="/api/media/... or https://..."
                  className="flex-1 px-3 py-2 text-sm border border-neutral-300 rounded-xl"
                />
                <label className="h-9 px-3 border border-neutral-300 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer hover:bg-neutral-50 whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f, (url) => setEditingItem({ ...editingItem, imageUrl: url }));
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Dietary Labels (comma-separated)
                </label>
                <input
                  value={(editingItem.dietaryLabels || []).join(', ')}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      dietaryLabels: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Vegetarian, Halal, Gluten-Free"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Allergens (comma-separated)
                </label>
                <input
                  value={(editingItem.allergens || []).join(', ')}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      allergens: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Dairy, Gluten, Tree Nuts"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.isAvailable ?? true}
                  onChange={(e) => setEditingItem({ ...editingItem, isAvailable: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Available on menu</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.isFeatured ?? false}
                  onChange={(e) => setEditingItem({ ...editingItem, isFeatured: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Featured on homepage</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.isPopular ?? false}
                  onChange={(e) => setEditingItem({ ...editingItem, isPopular: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Popular dish</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isSoldOut)}
                  onChange={(e) => setEditingItem({ ...editingItem, isSoldOut: e.target.checked })}
                  className="accent-red-700"
                />
                <span className="text-red-700">Sold out</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.trackStock)}
                  onChange={(e) => setEditingItem({ ...editingItem, trackStock: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Auto-track recipe stock</span>
              </label>
            </div>

            {/* Variants Editor */}
            <div className="pt-3 border-t border-neutral-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-800">Variants / Sizes</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      variants: [
                        ...(editingItem.variants || []),
                        { name: '', priceDelta: 0, isDefault: false } as VariantDTO,
                      ],
                    })
                  }
                  className="text-xs font-medium text-[#1B4332] hover:underline"
                >
                  + Add variant
                </button>
              </div>
              {(editingItem.variants || []).map((v, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    placeholder="e.g. Large 16-inch"
                    value={v.name}
                    onChange={(e) => {
                      const next = [...(editingItem.variants || [])];
                      next[i] = { ...next[i], name: e.target.value };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="flex-1 px-2.5 py-1.5 text-xs border border-neutral-300 rounded-xl"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="+/- price"
                    value={v.priceDelta}
                    onChange={(e) => {
                      const next = [...(editingItem.variants || [])];
                      next[i] = { ...next[i], priceDelta: Number(e.target.value) };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="w-24 px-2.5 py-1.5 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingItem.variants || []).filter((_, idx) => idx !== i);
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="p-1.5 text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Extras Editor */}
            <div className="pt-3 border-t border-neutral-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-800">Extras / Toppings</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      extras: [
                        ...(editingItem.extras || []),
                        { name: '', price: 0, isAvailable: true } as ExtraDTO,
                      ],
                    })
                  }
                  className="text-xs font-medium text-[#1B4332] hover:underline"
                >
                  + Add extra
                </button>
              </div>
              {(editingItem.extras || []).map((ex, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    placeholder="e.g. Extra cheese"
                    value={ex.name}
                    onChange={(e) => {
                      const next = [...(editingItem.extras || [])];
                      next[i] = { ...next[i], name: e.target.value };
                      setEditingItem({ ...editingItem, extras: next });
                    }}
                    className="flex-1 px-2.5 py-1.5 text-xs border border-neutral-300 rounded-xl"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Price"
                    value={ex.price}
                    onChange={(e) => {
                      const next = [...(editingItem.extras || [])];
                      next[i] = { ...next[i], price: Number(e.target.value) };
                      setEditingItem({ ...editingItem, extras: next });
                    }}
                    className="w-24 px-2.5 py-1.5 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingItem.extras || []).filter((_, idx) => idx !== i);
                      setEditingItem({ ...editingItem, extras: next });
                    }}
                    className="p-1.5 text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Customization Groups Builder */}
            <div className="pt-3 border-t border-neutral-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-neutral-800">Customization Groups</span>
                  <p className="text-[11px] text-neutral-500">
                    Required/optional modifier groups (e.g. Size, Crust, Toppings, Sauces).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      customizationGroups: [
                        ...(editingItem.customizationGroups || []),
                        {
                          name: '',
                          description: '',
                          isRequired: false,
                          minSelections: 0,
                          maxSelections: 1,
                          isActive: true,
                          options: [{ name: '', additionalPrice: 0, isDefault: false, isAvailable: true }],
                        } as CustomizationGroupDTO,
                      ],
                    })
                  }
                  className="text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap"
                >
                  + Add group
                </button>
              </div>

              {(editingItem.customizationGroups || []).map((group, gi) => (
                <div key={gi} className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <input
                      placeholder="Group name (e.g. Pizza Size)"
                      value={group.name}
                      onChange={(e) => {
                        const next = [...(editingItem.customizationGroups || [])];
                        next[gi] = { ...next[gi], name: e.target.value };
                        setEditingItem({ ...editingItem, customizationGroups: next });
                      }}
                      className="flex-1 px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (editingItem.customizationGroups || []).filter((_, idx) => idx !== gi);
                        setEditingItem({ ...editingItem, customizationGroups: next });
                      }}
                      className="p-1.5 text-neutral-400 hover:text-red-600"
                      title="Remove group"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    placeholder="Short helper description (optional)"
                    value={group.description || ''}
                    onChange={(e) => {
                      const next = [...(editingItem.customizationGroups || [])];
                      next[gi] = { ...next[gi], description: e.target.value };
                      setEditingItem({ ...editingItem, customizationGroups: next });
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg"
                  />

                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(group.isRequired)}
                        onChange={(e) => {
                          const next = [...(editingItem.customizationGroups || [])];
                          next[gi] = {
                            ...next[gi],
                            isRequired: e.target.checked,
                            minSelections: e.target.checked ? Math.max(1, next[gi].minSelections) : next[gi].minSelections,
                          };
                          setEditingItem({ ...editingItem, customizationGroups: next });
                        }}
                        className="accent-[#1B4332]"
                      />
                      <span>Required</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={group.isActive ?? true}
                        onChange={(e) => {
                          const next = [...(editingItem.customizationGroups || [])];
                          next[gi] = { ...next[gi], isActive: e.target.checked };
                          setEditingItem({ ...editingItem, customizationGroups: next });
                        }}
                        className="accent-[#1B4332]"
                      />
                      <span>Active</span>
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-neutral-500">Min:</span>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={group.minSelections}
                        onChange={(e) => {
                          const next = [...(editingItem.customizationGroups || [])];
                          next[gi] = { ...next[gi], minSelections: Number(e.target.value) };
                          setEditingItem({ ...editingItem, customizationGroups: next });
                        }}
                        className="w-14 px-2 py-1 bg-white border border-neutral-300 rounded-lg font-mono-tabular"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-neutral-500">Max:</span>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={group.maxSelections}
                        onChange={(e) => {
                          const next = [...(editingItem.customizationGroups || [])];
                          next[gi] = { ...next[gi], maxSelections: Number(e.target.value) };
                          setEditingItem({ ...editingItem, customizationGroups: next });
                        }}
                        className="w-14 px-2 py-1 bg-white border border-neutral-300 rounded-lg font-mono-tabular"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5 pl-2 border-l-2 border-neutral-200">
                    {(group.options || []).map((opt, oi) => (
                      <div key={oi} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <input
                          placeholder="Option name (e.g. Large)"
                          value={opt.name}
                          onChange={(e) => {
                            const nextGroups = [...(editingItem.customizationGroups || [])];
                            const nextOpts = [...(nextGroups[gi].options || [])];
                            nextOpts[oi] = { ...nextOpts[oi], name: e.target.value };
                            nextGroups[gi] = { ...nextGroups[gi], options: nextOpts };
                            setEditingItem({ ...editingItem, customizationGroups: nextGroups });
                          }}
                          className="flex-1 min-w-[120px] px-2.5 py-1 bg-white border border-neutral-300 rounded-lg"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="+Price"
                          value={opt.additionalPrice}
                          onChange={(e) => {
                            const nextGroups = [...(editingItem.customizationGroups || [])];
                            const nextOpts = [...(nextGroups[gi].options || [])];
                            nextOpts[oi] = { ...nextOpts[oi], additionalPrice: Number(e.target.value) };
                            nextGroups[gi] = { ...nextGroups[gi], options: nextOpts };
                            setEditingItem({ ...editingItem, customizationGroups: nextGroups });
                          }}
                          className="w-20 px-2 py-1 bg-white border border-neutral-300 rounded-lg font-mono-tabular"
                        />
                        <label className="flex items-center gap-1 text-[10px] text-neutral-600 cursor-pointer whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={opt.isAvailable ?? true}
                            onChange={(e) => {
                              const nextGroups = [...(editingItem.customizationGroups || [])];
                              const nextOpts = [...(nextGroups[gi].options || [])];
                              nextOpts[oi] = { ...nextOpts[oi], isAvailable: e.target.checked };
                              nextGroups[gi] = { ...nextGroups[gi], options: nextOpts };
                              setEditingItem({ ...editingItem, customizationGroups: nextGroups });
                            }}
                            className="accent-[#1B4332]"
                          />
                          <span>On</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const nextGroups = [...(editingItem.customizationGroups || [])];
                            const nextOpts = (nextGroups[gi].options || []).filter((_, idx) => idx !== oi);
                            nextGroups[gi] = { ...nextGroups[gi], options: nextOpts };
                            setEditingItem({ ...editingItem, customizationGroups: nextGroups });
                          }}
                          className="p-1 text-neutral-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const nextGroups = [...(editingItem.customizationGroups || [])];
                        nextGroups[gi] = {
                          ...nextGroups[gi],
                          options: [
                            ...(nextGroups[gi].options || []),
                            { name: '', additionalPrice: 0, isDefault: false, isAvailable: true },
                          ],
                        };
                        setEditingItem({ ...editingItem, customizationGroups: nextGroups });
                      }}
                      className="text-[11px] font-medium text-[#1B4332] hover:underline"
                    >
                      + Add option
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Recipe Ingredient Links */}
            <div className="pt-3 border-t border-neutral-200 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-neutral-800">Recipe Ingredients (Stock Deduction)</span>
                  <p className="text-[11px] text-neutral-500">
                    When auto-tracking is enabled, each order deducts these quantities per dish.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={ingredients.length === 0}
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      ingredientLinks: [
                        ...(editingItem.ingredientLinks || []),
                        {
                          ingredientId: ingredients[0]?.id || 0,
                          quantityRequired: 1,
                        },
                      ],
                    })
                  }
                  className="text-xs font-medium text-[#1B4332] hover:underline disabled:opacity-40 whitespace-nowrap"
                >
                  + Link ingredient
                </button>
              </div>
              {(editingItem.ingredientLinks || []).map((link, li) => (
                <div key={li} className="flex items-center gap-2 text-xs">
                  <select
                    value={link.ingredientId}
                    onChange={(e) => {
                      const next = [...(editingItem.ingredientLinks || [])];
                      next[li] = { ...next[li], ingredientId: Number(e.target.value) };
                      setEditingItem({ ...editingItem, ingredientLinks: next });
                    }}
                    className="flex-1 px-2.5 py-1.5 bg-white border border-neutral-300 rounded-xl"
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.stockQuantity} {ing.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={link.quantityRequired}
                    onChange={(e) => {
                      const next = [...(editingItem.ingredientLinks || [])];
                      next[li] = { ...next[li], quantityRequired: Number(e.target.value) };
                      setEditingItem({ ...editingItem, ingredientLinks: next });
                    }}
                    placeholder="Qty"
                    className="w-24 px-2.5 py-1.5 border border-neutral-300 rounded-xl font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingItem.ingredientLinks || []).filter((_, idx) => idx !== li);
                      setEditingItem({ ...editingItem, ingredientLinks: next });
                    }}
                    className="p-1.5 text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-neutral-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="h-9 px-4 border border-neutral-300 text-xs font-medium rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-medium rounded-xl"
              >
                Save Dish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setEditingCat(null)}>
          <form
            onSubmit={handleSaveCategory}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <h3 className="text-base font-semibold text-neutral-900">
              {editingCat.id ? 'Edit Category' : 'New Category'}
            </h3>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Name *</label>
              <input
                required
                value={editingCat.name || ''}
                onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={editingCat.description || ''}
                onChange={(e) => setEditingCat({ ...editingCat, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl"
              />
            </div>
            <div className="flex items-center gap-4">
              <div className="w-28">
                <label className="block text-xs font-medium text-neutral-700 mb-1">Sort Order</label>
                <input
                  type="number"
                  value={editingCat.sortOrder ?? 0}
                  onChange={(e) => setEditingCat({ ...editingCat, sortOrder: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <label className="flex items-center gap-2 text-xs pt-5">
                <input
                  type="checkbox"
                  checked={editingCat.isActive ?? true}
                  onChange={(e) => setEditingCat({ ...editingCat, isActive: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Visible on storefront</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button type="button" onClick={() => setEditingCat(null)} className="h-9 px-4 border border-neutral-300 hover:bg-neutral-50 text-xs font-medium rounded-xl transition-colors">
                Cancel
              </button>
              <button type="submit" className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl transition-all duration-200">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setConfirmDelete(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <h3 className="text-sm font-semibold text-neutral-900">Confirm Deletion</h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Delete <span className="font-semibold">{confirmDelete.name}</span>?
              {confirmDelete.type === 'cat' && ' Dishes inside this category will also be removed.'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="h-9 px-4 border border-neutral-300 hover:bg-neutral-50 text-xs font-medium rounded-xl transition-colors">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="h-9 px-4 bg-red-700 hover:bg-red-800 hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl transition-all duration-200"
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
