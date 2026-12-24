import { useEffect, useState } from 'react';
import { Heart, MessageCircle, Minus, Plus, X } from 'lucide-react';
import type { CartCustomization, CartItem, MenuItemDTO } from '../types.ts';
import { formatMoney } from '../lib/format.ts';
import { SafeImage } from './SafeImage.tsx';

type ItemModalProps = {
  item: MenuItemDTO | null;
  currencySymbol: string;
  initialQuantity?: number;
  isFavorite?: boolean;
  onToggleFavorite?: (itemId: number) => void;
  onClose: () => void;
  onAdd: (entry: CartItem) => void;
};

export function ItemModal({
  item,
  currencySymbol,
  initialQuantity = 1,
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onAdd,
}: ItemModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<number | undefined>(undefined);
  const [selectedExtraIds, setSelectedExtraIds] = useState<number[]>([]);
  const [selectedGroupOptions, setSelectedGroupOptions] = useState<Record<number, number[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const defaultVar = item.variants.find((v) => v.isDefault) ?? item.variants[0];
    setSelectedVariantId(defaultVar?.id);
    setSelectedExtraIds([]);
    const initialGroups: Record<number, number[]> = {};
    for (const grp of item.customizationGroups ?? []) {
      if (!grp.id) continue;
      const defaults = grp.options
        .filter((o) => o.isDefault && o.isAvailable && o.id !== undefined)
        .slice(0, Math.max(1, grp.maxSelections || 1))
        .map((o) => o.id!);
      initialGroups[grp.id] = defaults;
    }
    setSelectedGroupOptions(initialGroups);
    setQuantity(Math.max(1, Math.min(99, initialQuantity)));
    setInstructions('');
    setValidationError(null);
  }, [item, initialQuantity]);

  if (!item) return null;

  const baseUnitPrice =
    item.discountedPrice !== null && item.discountedPrice < item.regularPrice
      ? item.discountedPrice
      : item.regularPrice;

  const selectedVariant = item.variants.find((v) => v.id === selectedVariantId);
  const variantDelta = selectedVariant ? selectedVariant.priceDelta : 0;

  const chosenExtras = item.extras.filter((e) => e.id !== undefined && selectedExtraIds.includes(e.id));
  const extrasTotal = chosenExtras.reduce((sum, e) => sum + e.price, 0);

  const activeGroups = (item.customizationGroups ?? []).filter((g) => g.isActive && g.id);
  const chosenCustomizations: CartCustomization[] = [];
  let customsTotal = 0;

  for (const grp of activeGroups) {
    const pickedIds = selectedGroupOptions[grp.id!] ?? [];
    for (const opt of grp.options) {
      if (opt.id !== undefined && pickedIds.includes(opt.id) && opt.isAvailable) {
        chosenCustomizations.push({
          groupId: grp.id,
          groupName: grp.name,
          optionId: opt.id,
          optionName: opt.name,
          price: opt.additionalPrice,
        });
        customsTotal += opt.additionalPrice;
      }
    }
  }

  const unitPrice = Math.max(0, baseUnitPrice + variantDelta + extrasTotal + customsTotal);
  const lineTotal = unitPrice * quantity;

  const toggleExtra = (id: number) => {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleGroupOption = (groupId: number, optionId: number, maxSelections: number) => {
    setValidationError(null);
    setSelectedGroupOptions((prev) => {
      const current = prev[groupId] ?? [];
      if (maxSelections <= 1) {
        return { ...prev, [groupId]: current.includes(optionId) ? [] : [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((x) => x !== optionId) };
      }
      if (current.length >= maxSelections) {
        setValidationError(`Maximum ${maxSelections} selections allowed for this option group.`);
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  const handleConfirm = () => {
    if (item.isSoldOut) {
      setValidationError('This dish is currently sold out.');
      return;
    }

    for (const grp of activeGroups) {
      const picked = (selectedGroupOptions[grp.id!] ?? []).length;
      const minReq = grp.isRequired ? Math.max(1, grp.minSelections) : grp.minSelections;
      if (picked < minReq) {
        setValidationError(`Please select at least ${minReq} option(s) for "${grp.name}".`);
        return;
      }
    }

    const extraKey = [...selectedExtraIds].sort((a, b) => a - b).join('-');
    const customKey = chosenCustomizations
      .map((c) => `${c.groupId}:${c.optionId}`)
      .sort()
      .join(',');
    const cleanNote = instructions.trim();
    const cartKey = `${item.id}:${selectedVariantId ?? 'none'}:${extraKey}:${customKey}:${cleanNote}`;

    onAdd({
      cartKey,
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      baseUnitPrice,
      variantId: selectedVariantId,
      variantName: selectedVariant?.name ?? '',
      variantDelta,
      extras: chosenExtras.map((e) => ({ id: e.id, name: e.name, price: e.price })),
      customizations: chosenCustomizations,
      quantity,
      specialInstructions: cleanNote,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#F5F0E7] border border-[#E2DBD0] rounded-lg shadow-2xl animate-modal-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-modal-title"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EDE6DA] rounded-t-2xl">
          <SafeImage
            src={item.imageUrl}
            alt={item.name}
            className={`w-full h-full object-cover ${item.isSoldOut ? 'grayscale opacity-70' : ''}`}
          />
          {item.isSoldOut && (
            <span className="absolute bottom-3 left-3 px-3 py-1 bg-[#20201D]/90 text-white text-xs font-medium rounded-lg">
              Sold Out
            </span>
          )}
          <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(item.id)}
                aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
                className="h-9 w-9 flex items-center justify-center rounded-md bg-[#F5F0E7]/95 text-[#20201D] shadow-sm hover:bg-white hover:scale-105 active:scale-95 transition-all duration-200"
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-red-600 text-red-600' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dish details"
              className="h-9 w-9 flex items-center justify-center rounded-md bg-[#F5F0E7]/95 text-[#20201D] shadow-sm hover:bg-white hover:scale-105 active:scale-95 transition-all duration-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div>
            {(item.categoryName || item.dietaryLabels.length > 0) && (
              <p className="text-xs text-[#6E6A61] mb-1.5">
                {[item.categoryName, ...item.dietaryLabels].filter(Boolean).join(' · ')}
              </p>
            )}
            <div className="flex items-start justify-between gap-4">
              <h2 id="item-modal-title" className="font-display text-3xl font-semibold text-[#20201D] leading-tight">
                {item.name}
              </h2>
              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-base font-semibold text-[#20201D]">
                  {formatMoney(baseUnitPrice, currencySymbol)}
                </div>
                {item.discountedPrice !== null && item.discountedPrice < item.regularPrice && (
                  <div className="font-mono-tabular text-xs text-[#6E6A61] line-through">
                    {formatMoney(item.regularPrice, currencySymbol)}
                  </div>
                )}
              </div>
            </div>
            <p className="text-sm text-[#4A4740] mt-2 leading-relaxed">{item.description}</p>
            {item.allergens.length > 0 && (
              <p className="text-xs text-[#6E6A61] mt-2">
                Allergens: {item.allergens.join(', ')}
              </p>
            )}
          </div>

          {validationError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
              {validationError}
            </div>
          )}

          {/* Advanced Customization Groups */}
          {activeGroups.map((group) => {
            const gid = group.id!;
            const isSingle = (group.maxSelections || 1) <= 1;
            const pickedIds = selectedGroupOptions[gid] ?? [];
            const minReq = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections;
            return (
              <div key={gid} className="pt-4 border-t border-[#E2DBD0]">
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#20201D]">{group.name}</h3>
                    {group.description && (
                      <p className="text-xs text-[#6E6A61] mt-0.5">{group.description}</p>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-lg shrink-0 ${
                      group.isRequired
                        ? 'bg-[#FBF1EC] text-[#D96B38]'
                        : 'bg-[#EDE6DA] text-[#6E6A61]'
                    }`}
                  >
                    {group.isRequired
                      ? `Required${minReq > 1 ? ` · min ${minReq}` : ''}`
                      : `Optional${group.maxSelections > 1 ? ` · up to ${group.maxSelections}` : ''}`}
                  </span>
                </div>
                <div className="space-y-2">
                  {group.options.map((opt) => {
                    if (opt.id === undefined) return null;
                    const checked = pickedIds.includes(opt.id);
                    const disabled = !opt.isAvailable;
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between px-4 py-3 text-sm border rounded-md transition-all duration-200 ${
                          disabled
                            ? 'border-[#EDE6DA] bg-[#EDE6DA] text-[#9A948A] cursor-not-allowed'
                            : checked
                              ? 'border-[#D96B38] bg-[#FBF1EC]/70 shadow-xs cursor-pointer'
                              : 'border-[#E2DBD0] bg-white hover:border-[#B9B4AA] cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type={isSingle ? 'radio' : 'checkbox'}
                            name={`cg-${gid}`}
                            disabled={disabled}
                            checked={checked}
                            onChange={() => toggleGroupOption(gid, opt.id!, group.maxSelections || 1)}
                            className="accent-[#D96B38] w-4 h-4"
                          />
                          <span className="font-medium">
                            {opt.name}
                            {disabled && <span className="text-[11px] ml-2 font-normal">(Unavailable)</span>}
                          </span>
                        </span>
                        <span className="font-mono-tabular text-xs text-[#4A4740]">
                          {opt.additionalPrice > 0
                            ? `+${formatMoney(opt.additionalPrice, currencySymbol)}`
                            : 'Included'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {item.variants.length > 0 && (
            <div className="pt-4 border-t border-[#E2DBD0]">
              <h3 className="text-sm font-semibold text-[#20201D] mb-3">Select option</h3>
              <div className="space-y-2">
                {item.variants.map((variant) => {
                  const active = variant.id === selectedVariantId;
                  return (
                    <button
                      key={variant.id ?? variant.name}
                      type="button"
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={`w-full flex items-center justify-between px-4 py-3 text-sm border rounded-md transition-all duration-200 active:scale-[0.99] ${
                        active
                          ? 'border-[#D96B38] bg-[#FBF1EC]/70 text-[#20201D] shadow-xs'
                          : 'border-[#E2DBD0] bg-white text-[#20201D] hover:border-[#B9B4AA] hover:bg-white'
                      }`}
                    >
                      <span className="font-medium">{variant.name}</span>
                      <span className="font-mono-tabular text-xs text-[#4A4740]">
                        {variant.priceDelta > 0
                          ? `+${formatMoney(variant.priceDelta, currencySymbol)}`
                          : variant.priceDelta < 0
                            ? formatMoney(variant.priceDelta, currencySymbol)
                            : 'Included'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {item.extras.length > 0 && (
            <div className="pt-4 border-t border-[#E2DBD0]">
              <h3 className="text-sm font-semibold text-[#20201D] mb-3">Optional extras</h3>
              <div className="space-y-2">
                {item.extras.map((extra) => {
                  if (extra.id === undefined) return null;
                  const checked = selectedExtraIds.includes(extra.id);
                  return (
                    <label
                      key={extra.id}
                      className={`flex items-center justify-between px-4 py-3 text-sm border rounded-md cursor-pointer transition-all duration-200 ${
                        checked
                          ? 'border-[#D96B38] bg-[#FBF1EC]/70 shadow-xs'
                          : 'border-[#E2DBD0] bg-white hover:border-[#B9B4AA]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExtra(extra.id!)}
                          className="accent-[#D96B38] w-4 h-4 rounded"
                        />
                        <span className="font-medium text-[#20201D]">{extra.name}</span>
                      </span>
                      <span className="font-mono-tabular text-xs text-[#4A4740]">
                        +{formatMoney(extra.price, currencySymbol)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#E2DBD0]">
            <label htmlFor="dish-instructions" className="block text-sm font-semibold text-[#20201D] mb-2">
              Special cooking instructions
            </label>
            <textarea
              id="dish-instructions"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Allergy note, sauce on the side, doneness preference..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
            />
          </div>

          <div className="pt-4 border-t border-[#E2DBD0] flex items-center gap-4">
            <div className="flex items-center border border-[#E2DBD0] bg-white rounded-md overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-11 flex items-center justify-center text-[#20201D] hover:bg-[#EDE6DA] transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 text-center text-sm font-mono-tabular font-medium">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-11 flex items-center justify-center text-[#20201D] hover:bg-[#EDE6DA] transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={item.isSoldOut}
              onClick={handleConfirm}
              className="flex-1 h-11 px-5 bg-[#D96B38] hover:bg-[#BE592A] disabled:bg-[#9A948A] disabled:cursor-not-allowed active:scale-[0.98] text-white text-sm font-medium rounded-md transition-[background-color,transform] flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                {!item.isSoldOut && <MessageCircle className="w-4 h-4 shrink-0" />}
                <span>{item.isSoldOut ? 'Sold Out' : 'Add to Order'}</span>
              </span>
              <span className="font-mono-tabular">{formatMoney(lineTotal, currencySymbol)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
