import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  coupons,
  customers,
  customizationGroups,
  customizationOptions,
  deliveryZones,
  ingredients,
  menuItemIngredients,
  menuItems,
  productExtras,
  productVariants,
  promotions,
  restaurantSettings,
  type OrderCustomizationItem,
} from '../db/schema.ts';

export type CustomizationSelectionInput = {
  groupId: number;
  optionIds: number[];
};

export type PricingLineInput = {
  menuItemId: number;
  variantId?: number | null;
  extraIds?: number[];
  customizationSelections?: CustomizationSelectionInput[];
  quantity: number;
  specialInstructions?: string;
};

export type ComputedLine = {
  menuItemId: number;
  categoryId: number;
  itemName: string;
  variantName: string;
  extrasJson: { id: number; name: string; price: number }[];
  customizationsJson: OrderCustomizationItem[];
  addOnsUnitTotal: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  specialInstructions: string;
};

export type PricingResult = {
  lines: ComputedLine[];
  subtotal: number;
  addOnsTotal: number;
  discountAmount: number;
  promotionTitle: string;
  couponCode: string;
  couponId: number | null;
  loyaltyDiscount: number;
  pointsRedeemed: number;
  taxAmount: number;
  deliveryFee: number;
  deliveryZoneId: number | null;
  deliveryZoneName: string;
  grandTotal: number;
  couponError: string | null;
  deliveryError: string | null;
  loyaltyError: string | null;
  redeemCustomerId: number | null;
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isWithinWindow(startsAt: Date | null, endsAt: Date | null, now: Date): boolean {
  if (startsAt && now < startsAt) return false;
  if (endsAt && now > endsAt) return false;
  return true;
}

export async function calculateOrderPricing(params: {
  items: PricingLineInput[];
  fulfillmentType: 'pickup' | 'delivery' | 'dine_in';
  deliveryZoneId?: number | null;
  couponCode?: string | null;
  pointsToRedeem?: number;
  userUid?: string | null;
}): Promise<PricingResult> {
  const { items, fulfillmentType, deliveryZoneId, couponCode, pointsToRedeem, userUid } = params;
  const now = new Date();

  const [settingsRow] = await db.select().from(restaurantSettings).where(eq(restaurantSettings.id, 1));
  if (!settingsRow) {
    throw new Error('Restaurant settings are not initialized yet.');
  }

  if (fulfillmentType === 'pickup' && !settingsRow.pickupEnabled) {
    throw new Error('Pickup ordering is currently disabled.');
  }
  if (fulfillmentType === 'delivery' && !settingsRow.deliveryEnabled) {
    throw new Error('Delivery ordering is currently disabled.');
  }

  const itemIds = [...new Set(items.map((i) => i.menuItemId))];
  if (itemIds.length === 0) {
    throw new Error('Order must contain at least one item.');
  }

  const [dbItems, dbVariants, dbExtras, dbGroups, dbLinks] = await Promise.all([
    db
      .select()
      .from(menuItems)
      .where(and(inArray(menuItems.id, itemIds), eq(menuItems.isAvailable, true))),
    db.select().from(productVariants).where(inArray(productVariants.menuItemId, itemIds)),
    db
      .select()
      .from(productExtras)
      .where(and(inArray(productExtras.menuItemId, itemIds), eq(productExtras.isAvailable, true))),
    db
      .select()
      .from(customizationGroups)
      .where(and(inArray(customizationGroups.menuItemId, itemIds), eq(customizationGroups.isActive, true))),
    db.select().from(menuItemIngredients).where(inArray(menuItemIngredients.menuItemId, itemIds)),
  ]);

  const itemMap = new Map(dbItems.map((i) => [i.id, i]));
  const variantMap = new Map(dbVariants.map((v) => [v.id, v]));
  const extraMap = new Map(dbExtras.map((e) => [e.id, e]));

  const groupIds = dbGroups.map((g) => g.id);
  const dbOptions =
    groupIds.length > 0
      ? await db
          .select()
          .from(customizationOptions)
          .where(inArray(customizationOptions.groupId, groupIds))
      : [];

  const groupsByItem = new Map<number, (typeof customizationGroups.$inferSelect)[]>();
  for (const g of dbGroups) {
    const list = groupsByItem.get(g.menuItemId) ?? [];
    list.push(g);
    groupsByItem.set(g.menuItemId, list);
  }
  const optionsByGroup = new Map<number, Map<number, typeof customizationOptions.$inferSelect>>();
  for (const opt of dbOptions) {
    const map = optionsByGroup.get(opt.groupId) ?? new Map();
    map.set(opt.id, opt);
    optionsByGroup.set(opt.groupId, map);
  }

  // Ingredient stock verification across combined line quantities
  const trackedLinks = dbLinks.filter((link) => itemMap.get(link.menuItemId)?.trackStock);
  if (trackedLinks.length > 0) {
    const ingredientIds = [...new Set(trackedLinks.map((l) => l.ingredientId))];
    const ingRows = await db
      .select()
      .from(ingredients)
      .where(inArray(ingredients.id, ingredientIds));
    const ingMap = new Map(ingRows.map((i) => [i.id, i]));

    const requiredTotals = new Map<number, number>();
    for (const input of items) {
      const dbItem = itemMap.get(input.menuItemId);
      if (!dbItem || !dbItem.trackStock) continue;
      const qty = Math.floor(Number(input.quantity));
      if (!Number.isFinite(qty) || qty < 1) continue;
      for (const link of trackedLinks) {
        if (link.menuItemId !== input.menuItemId) continue;
        const need = Number(link.quantityRequired) * qty;
        requiredTotals.set(link.ingredientId, (requiredTotals.get(link.ingredientId) ?? 0) + need);
      }
    }

    for (const [ingId, needed] of requiredTotals.entries()) {
      const ing = ingMap.get(ingId);
      if (!ing) continue;
      if (Number(ing.stockQuantity) < needed) {
        throw new Error(`Insufficient stock for ${ing.name}. Please lower quantity or remove the sold-out item.`);
      }
    }
  }

  const lines: ComputedLine[] = [];
  let subtotal = 0;
  let addOnsTotal = 0;

  for (const input of items) {
    const qty = Math.floor(Number(input.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
      throw new Error('Item quantity must be between 1 and 99.');
    }
    const dbItem = itemMap.get(input.menuItemId);
    if (!dbItem) {
      throw new Error('One or more selected menu items are unavailable.');
    }
    if (dbItem.isSoldOut) {
      throw new Error(`${dbItem.name} is currently sold out.`);
    }

    const regular = Number(dbItem.regularPrice);
    const discounted = dbItem.discountedPrice !== null ? Number(dbItem.discountedPrice) : null;
    const basePrice = discounted !== null && discounted >= 0 && discounted < regular ? discounted : regular;

    let variantName = '';
    let variantDelta = 0;
    if (input.variantId) {
      const variant = variantMap.get(Number(input.variantId));
      if (variant && variant.menuItemId === dbItem.id) {
        variantName = variant.name;
        variantDelta = Number(variant.priceDelta);
      }
    }

    const extrasJson: { id: number; name: string; price: number }[] = [];
    let extrasTotal = 0;
    if (Array.isArray(input.extraIds) && input.extraIds.length > 0) {
      const uniqueExtraIds = [...new Set(input.extraIds.map((id) => Number(id)))];
      for (const eid of uniqueExtraIds) {
        const extra = extraMap.get(eid);
        if (extra && extra.menuItemId === dbItem.id) {
          const ep = Number(extra.price);
          extrasJson.push({ id: extra.id, name: extra.name, price: ep });
          extrasTotal += ep;
        }
      }
    }

    // Validate & price customization groups
    const itemGroups = groupsByItem.get(dbItem.id) ?? [];
    const selMap = new Map<number, number[]>();
    if (Array.isArray(input.customizationSelections)) {
      for (const sel of input.customizationSelections) {
        const gid = Number(sel.groupId);
        if (!Number.isInteger(gid)) continue;
        const uniqueOpts = [...new Set((sel.optionIds ?? []).map((id) => Number(id)).filter((id) => Number.isInteger(id)))];
        selMap.set(gid, uniqueOpts);
      }
    }

    const customizationsJson: OrderCustomizationItem[] = [];
    let customsTotal = 0;

    for (const group of itemGroups) {
      const groupOpts = optionsByGroup.get(group.id) ?? new Map();
      const chosenIds = selMap.get(group.id) ?? [];
      const minRequired = group.isRequired ? Math.max(1, group.minSelections) : Math.max(0, group.minSelections);
      const maxAllowed = Math.max(minRequired, group.maxSelections || 1);

      const validChosen: (typeof customizationOptions.$inferSelect)[] = [];
      for (const oid of chosenIds) {
        const opt = groupOpts.get(oid);
        if (!opt) continue;
        if (!opt.isAvailable) {
          throw new Error(`Option "${opt.name}" in "${group.name}" is currently unavailable.`);
        }
        validChosen.push(opt);
      }

      if (validChosen.length < minRequired) {
        throw new Error(`Please select at least ${minRequired} option(s) for "${group.name}" on ${dbItem.name}.`);
      }
      if (validChosen.length > maxAllowed) {
        throw new Error(`You can select at most ${maxAllowed} option(s) for "${group.name}" on ${dbItem.name}.`);
      }

      for (const opt of validChosen) {
        const ap = Number(opt.additionalPrice);
        customizationsJson.push({
          groupId: group.id,
          groupName: group.name,
          optionId: opt.id,
          optionName: opt.name,
          price: ap,
        });
        customsTotal += ap;
      }
    }

    const addOnsUnitTotal = round2(Math.max(0, variantDelta) + extrasTotal + customsTotal);
    const unitPrice = round2(Math.max(0, basePrice + variantDelta + extrasTotal + customsTotal));
    const lineTotal = round2(unitPrice * qty);
    subtotal += lineTotal;
    addOnsTotal += addOnsUnitTotal * qty;

    lines.push({
      menuItemId: dbItem.id,
      categoryId: dbItem.categoryId,
      itemName: dbItem.name,
      variantName,
      extrasJson,
      customizationsJson,
      addOnsUnitTotal,
      quantity: qty,
      unitPrice,
      lineTotal,
      specialInstructions: (input.specialInstructions ?? '').trim().slice(0, 300),
    });
  }

  subtotal = round2(subtotal);
  addOnsTotal = round2(addOnsTotal);

  // Automatic promotions (best eligible active non-expired promotion)
  const activePromos = await db.select().from(promotions).where(eq(promotions.isActive, true));
  let bestPromoDiscount = 0;
  let bestPromoTitle = '';

  for (const promo of activePromos) {
    if (!isWithinWindow(promo.startsAt, promo.endsAt, now)) continue;
    const minOrder = Number(promo.minOrderAmount ?? 0);
    if (subtotal < minOrder) continue;

    let eligibleAmount = subtotal;
    if (promo.menuItemId) {
      eligibleAmount = lines
        .filter((l) => l.menuItemId === promo.menuItemId)
        .reduce((acc, l) => acc + l.lineTotal, 0);
    } else if (promo.categoryId) {
      eligibleAmount = lines
        .filter((l) => l.categoryId === promo.categoryId)
        .reduce((acc, l) => acc + l.lineTotal, 0);
    }
    if (eligibleAmount <= 0) continue;

    const val = Number(promo.discountValue ?? 0);
    let candidate = 0;
    if (promo.promoType === 'percentage' || promo.promoType === 'happy_hour') {
      candidate = round2((eligibleAmount * Math.min(100, Math.max(0, val))) / 100);
    } else if (promo.promoType === 'fixed') {
      candidate = round2(Math.min(eligibleAmount, Math.max(0, val)));
    } else if (promo.promoType === 'bogo') {
      const targetLines = lines.filter((l) => {
        if (promo.menuItemId) return l.menuItemId === promo.menuItemId;
        if (promo.categoryId) return l.categoryId === promo.categoryId;
        return true;
      });
      candidate = round2(
        targetLines.reduce((acc, l) => acc + Math.floor(l.quantity / 2) * l.unitPrice, 0)
      );
    }

    if (candidate > bestPromoDiscount) {
      bestPromoDiscount = candidate;
      bestPromoTitle = promo.title;
    }
  }

  // Coupon validation (preserving existing Turn 1-2 feature)
  let couponDiscount = 0;
  let appliedCouponCode = '';
  let appliedCouponId: number | null = null;
  let couponError: string | null = null;

  const normalizedCode = (couponCode ?? '').trim().toUpperCase();
  if (normalizedCode) {
    const found = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, normalizedCode))
      .limit(1);

    if (found.length === 0) {
      couponError = 'Coupon code not found.';
    } else {
      const c = found[0];
      if (!c.isActive) {
        couponError = 'This coupon is currently inactive.';
      } else if (!isWithinWindow(c.startsAt, c.endsAt, now)) {
        couponError = 'This coupon is expired or not yet active.';
      } else if (c.usageLimit !== null && c.usageCount >= c.usageLimit) {
        couponError = 'This coupon has reached its usage limit.';
      } else if (subtotal < Number(c.minOrderAmount ?? 0)) {
        couponError = `Minimum order of ${settingsRow.currencySymbol}${Number(c.minOrderAmount).toFixed(2)} required for this coupon.`;
      } else {
        const val = Number(c.discountValue);
        let rawDiscount =
          c.discountType === 'percentage'
            ? (subtotal * Math.min(100, Math.max(0, val))) / 100
            : Math.max(0, val);
        if (c.maxDiscountAmount !== null && Number(c.maxDiscountAmount) > 0) {
          rawDiscount = Math.min(rawDiscount, Number(c.maxDiscountAmount));
        }
        couponDiscount = round2(Math.min(subtotal, rawDiscount));
        appliedCouponCode = c.code;
        appliedCouponId = c.id;
      }
    }
  }

  let discountAmount = 0;
  let promotionTitle = '';
  let finalCouponCode = '';
  let finalCouponId: number | null = null;

  if (appliedCouponId && couponDiscount >= bestPromoDiscount) {
    discountAmount = couponDiscount;
    finalCouponCode = appliedCouponCode;
    finalCouponId = appliedCouponId;
  } else if (bestPromoDiscount > 0) {
    discountAmount = bestPromoDiscount;
    promotionTitle = bestPromoTitle;
  }

  // Optional Loyalty Point Redemption (requires authenticated user)
  let loyaltyDiscount = 0;
  let pointsRedeemed = 0;
  let loyaltyError: string | null = null;
  let redeemCustomerId: number | null = null;

  const requestedPoints = Math.floor(Number(pointsToRedeem ?? 0));
  if (requestedPoints > 0) {
    if (!settingsRow.loyaltyEnabled) {
      loyaltyError = 'Loyalty rewards redemption is currently disabled.';
    } else if (!userUid) {
      loyaltyError = 'Please sign in to redeem loyalty points.';
    } else if (requestedPoints < (settingsRow.minRedeemPoints ?? 0)) {
      loyaltyError = `Minimum ${settingsRow.minRedeemPoints ?? 0} points required to redeem.`;
    } else {
      const [cust] = await db
        .select()
        .from(customers)
        .where(eq(customers.userUid, userUid))
        .limit(1);
      if (!cust || cust.loyaltyPoints < requestedPoints) {
        loyaltyError = 'Insufficient loyalty points balance.';
      } else {
        const rate = Math.max(0, Number(settingsRow.pointsRedemptionRate ?? 0.05));
        const afterPromo = Math.max(0, subtotal - discountAmount);
        const rawLoyaltyValue = round2(requestedPoints * rate);
        const appliedValue = round2(Math.min(afterPromo, rawLoyaltyValue));
        const effectivePoints =
          appliedValue < rawLoyaltyValue && rate > 0
            ? Math.ceil(appliedValue / rate)
            : requestedPoints;
        loyaltyDiscount = appliedValue;
        pointsRedeemed = Math.min(cust.loyaltyPoints, effectivePoints);
        redeemCustomerId = cust.id;
      }
    }
  }

  // Delivery fee calculation (dine_in and pickup always 0)
  let deliveryFee = 0;
  let resolvedZoneId: number | null = null;
  let resolvedZoneName = '';
  let deliveryError: string | null = null;

  if (fulfillmentType === 'delivery') {
    const activeZones = await db
      .select()
      .from(deliveryZones)
      .where(eq(deliveryZones.isActive, true));

    if (activeZones.length > 0) {
      const zone = deliveryZoneId
        ? activeZones.find((z) => z.id === Number(deliveryZoneId))
        : activeZones[0];

      if (!zone) {
        deliveryError = 'Please select a valid delivery zone.';
      } else {
        resolvedZoneId = zone.id;
        resolvedZoneName = zone.name;
        const minOrder = Number(zone.minOrderAmount ?? 0);
        if (subtotal < minOrder) {
          deliveryError = `Minimum order for ${zone.name} is ${settingsRow.currencySymbol}${minOrder.toFixed(2)}.`;
        }
        const freeThreshold =
          zone.freeDeliveryThreshold !== null ? Number(zone.freeDeliveryThreshold) : null;
        if (freeThreshold !== null && freeThreshold > 0 && subtotal >= freeThreshold) {
          deliveryFee = 0;
        } else {
          deliveryFee = round2(Math.max(0, Number(zone.deliveryFee ?? 0)));
        }
      }
    }
  }

  const taxableAmount = Math.max(0, subtotal - discountAmount - loyaltyDiscount);
  const taxRate = Math.max(0, Number(settingsRow.taxRatePercent ?? 0));
  const taxAmount = round2((taxableAmount * taxRate) / 100);
  const grandTotal = round2(Math.max(0, taxableAmount + taxAmount + deliveryFee));

  return {
    lines,
    subtotal,
    addOnsTotal,
    discountAmount,
    promotionTitle,
    couponCode: finalCouponCode,
    couponId: finalCouponId,
    loyaltyDiscount,
    pointsRedeemed,
    taxAmount,
    deliveryFee,
    deliveryZoneId: resolvedZoneId,
    deliveryZoneName: resolvedZoneName,
    grandTotal,
    couponError,
    deliveryError,
    loyaltyError,
    redeemCustomerId,
  };
}
