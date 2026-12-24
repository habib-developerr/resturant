import crypto from 'crypto';
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  categories,
  coupons,
  customers,
  customizationGroups,
  customizationOptions,
  deliveryZones,
  diningTables,
  galleryItems,
  ingredients,
  inventoryLogs,
  loyaltyPointsLedger,
  mediaAssets,
  menuItemIngredients,
  menuItems,
  orderItems,
  orders,
  productExtras,
  productVariants,
  promotions,
  reservations,
  restaurantSettings,
  reviews,
  staffInvites,
  users,
} from '../db/schema.ts';
import { csvEscape, slugify } from '../lib/format.ts';
import {
  EMPTY_PERMISSIONS,
  FULL_PERMISSIONS,
  requireAdmin,
  requireAuth,
  requireOwner,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';

export const adminRouter = Router();

// All routes in adminRouter require authenticated owner or staff
adminRouter.use(requireAuth, requireAdmin);

const numericId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const handleError = (res: Response, error: unknown, fallback = 'Server error') => {
  console.error(fallback, error);
  res.status(500).json({ error: fallback });
};

const permissionsSchema = z.object({
  orders: z.boolean().default(false),
  menu: z.boolean().default(false),
  promotions: z.boolean().default(false),
  reservations: z.boolean().default(false),
  delivery: z.boolean().default(false),
  content: z.boolean().default(false),
  customers: z.boolean().default(false),
  reviews: z.boolean().default(false),
  reports: z.boolean().default(false),
  settings: z.boolean().default(false),
});

function isSafeImageRef(url: string | undefined | null): boolean {
  if (!url) return true;
  if (url.startsWith('/')) return true;
  try {
    const p = new URL(url);
    return p.protocol === 'https:' || p.protocol === 'http:';
  } catch {
    return false;
  }
}

// Helper: load orders with their items
async function attachOrderItems(orderRows: (typeof orders.$inferSelect)[]) {
  if (orderRows.length === 0) return [];
  const ids = orderRows.map((o) => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, ids));
  const grouped = new Map<number, (typeof orderItems.$inferSelect)[]>();
  for (const item of items) {
    const list = grouped.get(item.orderId) ?? [];
    list.push(item);
    grouped.set(item.orderId, list);
  }
  return orderRows.map((o) => ({
    ...o,
    subtotal: Number(o.subtotal),
    addOnsTotal: Number(o.addOnsTotal ?? 0),
    discountAmount: Number(o.discountAmount),
    loyaltyDiscount: Number(o.loyaltyDiscount ?? 0),
    pointsRedeemed: Number(o.pointsRedeemed ?? 0),
    pointsEarned: Number(o.pointsEarned ?? 0),
    taxAmount: Number(o.taxAmount),
    deliveryFee: Number(o.deliveryFee),
    refundAmount: Number(o.refundAmount),
    grandTotal: Number(o.grandTotal),
    statusHistoryJson: Array.isArray(o.statusHistoryJson) ? o.statusHistoryJson : [],
    items: (grouped.get(o.id) ?? []).map((it) => ({
      ...it,
      unitPrice: Number(it.unitPrice),
      lineTotal: Number(it.lineTotal),
      customizationsJson: Array.isArray(it.customizationsJson) ? it.customizationsJson : [],
    })),
  }));
}

// ---------------- OVERVIEW & ANALYTICS ----------------
adminRouter.get('/overview', async (req: AuthRequest, res) => {
  try {
    const range = String(req.query.range || 'daily');
    const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const allItems = await db.select().from(orderItems);
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    let grossSales = 0;
    let totalDiscounts = 0;
    let totalDeliveryFees = 0;
    let totalTaxes = 0;
    let totalRefunds = 0;
    let completedRevenue = 0;
    let todayOrders = 0;
    let pendingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;

    const bucketMap = new Map<string, { label: string; revenue: number; orders: number }>();

    for (const o of allOrders) {
      const createdDate = o.createdAt.toISOString().slice(0, 10);
      if (createdDate === todayStr) todayOrders += 1;

      if (o.status === 'cancelled') {
        cancelledOrders += 1;
        continue;
      }

      if (['new', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)) {
        pendingOrders += 1;
      }
      if (o.status === 'completed') {
        completedOrders += 1;
      }

      const sub = Number(o.subtotal);
      const disc = Number(o.discountAmount);
      const del = Number(o.deliveryFee);
      const tax = Number(o.taxAmount);
      const ref = Number(o.refundAmount);
      const gt = Number(o.grandTotal);

      grossSales += sub;
      totalDiscounts += disc;
      totalDeliveryFees += del;
      totalTaxes += tax;
      totalRefunds += ref;
      completedRevenue += gt - ref;

      let key = createdDate;
      let label = createdDate.slice(5);
      if (range === 'monthly') {
        key = createdDate.slice(0, 7);
        label = key;
      } else if (range === 'weekly') {
        const d = new Date(o.createdAt);
        const day = d.getUTCDay();
        const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
        const weekStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
        key = weekStart.toISOString().slice(0, 10);
        label = `Wk ${key.slice(5)}`;
      }

      const cur = bucketMap.get(key) ?? { label, revenue: 0, orders: 0 };
      cur.revenue = Math.round((cur.revenue + gt - ref) * 100) / 100;
      cur.orders += 1;
      bucketMap.set(key, cur);
    }

    const activeOrderIds = new Set(
      allOrders.filter((o) => o.status !== 'cancelled').map((o) => o.id)
    );
    const productStats = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const it of allItems) {
      if (!activeOrderIds.has(it.orderId)) continue;
      const cur = productStats.get(it.itemName) ?? { name: it.itemName, quantity: 0, revenue: 0 };
      cur.quantity += it.quantity;
      cur.revenue = Math.round((cur.revenue + Number(it.lineTotal)) * 100) / 100;
      productStats.set(it.itemName, cur);
    }

    const popularProducts = [...productStats.values()]
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 6);

    const validOrderCount = allOrders.length - cancelledOrders;
    const recentOrders = await attachOrderItems(allOrders.slice(0, 8));

    const salesSeries = [...bucketMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([, val]) => val);

    const [pendingReservationsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reservations)
      .where(eq(reservations.status, 'pending'));

    const [pendingReviewsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reviews)
      .where(eq(reviews.status, 'pending'));

    res.json({
      stats: {
        totalRevenue: Math.round(completedRevenue * 100) / 100,
        grossSales: Math.round(grossSales * 100) / 100,
        totalDiscounts: Math.round(totalDiscounts * 100) / 100,
        totalDeliveryFees: Math.round(totalDeliveryFees * 100) / 100,
        totalTaxes: Math.round(totalTaxes * 100) / 100,
        totalRefunds: Math.round(totalRefunds * 100) / 100,
        totalOrders: allOrders.length,
        todayOrders,
        pendingOrders,
        completedOrders,
        cancelledOrders,
        averageOrderValue:
          validOrderCount > 0 ? Math.round((completedRevenue / validOrderCount) * 100) / 100 : 0,
        pendingReservations: pendingReservationsCount?.count ?? 0,
        pendingReviews: pendingReviewsCount?.count ?? 0,
      },
      popularProducts,
      recentOrders,
      salesSeries,
    });
  } catch (error) {
    handleError(res, error, 'Failed to load dashboard overview.');
  }
});

// ---------------- MEDIA UPLOAD ----------------
adminRouter.post('/media', async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    if (user.role !== 'owner' && !user.permissions.menu && !user.permissions.content) {
      res.status(403).json({ error: 'Forbidden: Menu or Content permission required.' });
      return;
    }

    const schema = z.object({
      filename: z.string().min(1).max(160),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      dataBase64: z.string().min(10).max(4_000_000),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image payload. Use PNG, JPEG, or WebP under 2.5MB.' });
      return;
    }

    const cleaned = parsed.data.dataBase64.replace(/^data:image\/[a-z+]+;base64,/, '');
    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length > 2.6 * 1024 * 1024) {
      res.status(400).json({ error: 'Image file size exceeds 2.5MB limit.' });
      return;
    }

    const safeName = parsed.data.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const [inserted] = await db
      .insert(mediaAssets)
      .values({
        filename: safeName,
        mimeType: parsed.data.mimeType,
        dataBase64: cleaned,
      })
      .returning({ id: mediaAssets.id });

    res.status(201).json({
      id: inserted.id,
      url: `/api/media/${inserted.id}`,
    });
  } catch (error) {
    handleError(res, error, 'Failed to upload image.');
  }
});

// ---------------- CATEGORIES ----------------
adminRouter.get('/categories', requirePermission('menu'), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.id));
    res.json({ categories: rows });
  } catch (error) {
    handleError(res, error, 'Failed to load categories.');
  }
});

const categorySchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(400).optional().default(''),
  imageUrl: z.string().max(500).optional().default(''),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

adminRouter.post('/categories', requirePermission('menu'), async (req, res) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category details.' });
      return;
    }
    if (!isSafeImageRef(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Image URL must be a relative path or http/https URL.' });
      return;
    }
    const baseSlug = slugify(parsed.data.name);
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const [created] = await db
      .insert(categories)
      .values({ ...parsed.data, slug })
      .returning();
    res.status(201).json({ category: created });
  } catch (error) {
    handleError(res, error, 'Failed to create category.');
  }
});

adminRouter.put('/categories/:id', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success || !isSafeImageRef(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid category details.' });
      return;
    }
    const [updated] = await db
      .update(categories)
      .set(parsed.data)
      .where(eq(categories.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ category: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update category.');
  }
});

adminRouter.delete('/categories/:id', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    await db.delete(categories).where(eq(categories.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete category.');
  }
});

// ---------------- MENU ITEMS ----------------
adminRouter.get('/menu-items', requirePermission('menu'), async (_req, res) => {
  try {
    const [cats, items, variants, extras, groups, options, recipeLinks, allIngs] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(menuItems).orderBy(asc(menuItems.sortOrder), asc(menuItems.id)),
      db.select().from(productVariants).orderBy(asc(productVariants.sortOrder), asc(productVariants.id)),
      db.select().from(productExtras).orderBy(asc(productExtras.sortOrder), asc(productExtras.id)),
      db.select().from(customizationGroups).orderBy(asc(customizationGroups.sortOrder), asc(customizationGroups.id)),
      db.select().from(customizationOptions).orderBy(asc(customizationOptions.sortOrder), asc(customizationOptions.id)),
      db.select().from(menuItemIngredients),
      db.select().from(ingredients),
    ]);

    const catNameMap = new Map(cats.map((c) => [c.id, c.name]));
    const ingMap = new Map(allIngs.map((i) => [i.id, i]));
    const varMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
    const extMap = new Map<number, (typeof productExtras.$inferSelect)[]>();
    const optMap = new Map<number, (typeof customizationOptions.$inferSelect)[]>();
    const groupMap = new Map<number, (typeof customizationGroups.$inferSelect)[]>();
    const linkMap = new Map<number, (typeof menuItemIngredients.$inferSelect)[]>();

    for (const v of variants) {
      const list = varMap.get(v.menuItemId) ?? [];
      list.push(v);
      varMap.set(v.menuItemId, list);
    }
    for (const e of extras) {
      const list = extMap.get(e.menuItemId) ?? [];
      list.push(e);
      extMap.set(e.menuItemId, list);
    }
    for (const opt of options) {
      const list = optMap.get(opt.groupId) ?? [];
      list.push(opt);
      optMap.set(opt.groupId, list);
    }
    for (const g of groups) {
      const list = groupMap.get(g.menuItemId) ?? [];
      list.push(g);
      groupMap.set(g.menuItemId, list);
    }
    for (const l of recipeLinks) {
      const list = linkMap.get(l.menuItemId) ?? [];
      list.push(l);
      linkMap.set(l.menuItemId, list);
    }

    res.json({
      categories: cats,
      menuItems: items.map((item) => ({
        ...item,
        categoryName: catNameMap.get(item.categoryId) ?? '',
        regularPrice: Number(item.regularPrice),
        discountedPrice: item.discountedPrice !== null ? Number(item.discountedPrice) : null,
        variants: (varMap.get(item.id) ?? []).map((v) => ({
          ...v,
          priceDelta: Number(v.priceDelta),
        })),
        extras: (extMap.get(item.id) ?? []).map((e) => ({
          ...e,
          price: Number(e.price),
        })),
        customizationGroups: (groupMap.get(item.id) ?? []).map((g) => ({
          ...g,
          description: g.description ?? '',
          options: (optMap.get(g.id) ?? []).map((o) => ({
            ...o,
            additionalPrice: Number(o.additionalPrice),
          })),
        })),
        ingredientLinks: (linkMap.get(item.id) ?? []).map((l) => {
          const ing = ingMap.get(l.ingredientId);
          return {
            id: l.id,
            menuItemId: l.menuItemId,
            ingredientId: l.ingredientId,
            ingredientName: ing?.name ?? '',
            unit: ing?.unit ?? '',
            quantityRequired: Number(l.quantityRequired),
            stockQuantity: ing ? Number(ing.stockQuantity) : 0,
          };
        }),
      })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load menu items.');
  }
});

const customizationGroupSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(240).optional().default(''),
  isRequired: z.boolean().optional().default(false),
  minSelections: z.number().int().min(0).max(20).optional().default(0),
  maxSelections: z.number().int().min(1).max(20).optional().default(1),
  isActive: z.boolean().optional().default(true),
  options: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        additionalPrice: z.number().min(0).max(10000).optional().default(0),
        isDefault: z.boolean().optional().default(false),
        isAvailable: z.boolean().optional().default(true),
      })
    )
    .max(30)
    .optional()
    .default([]),
});

const ingredientLinkSchema = z.object({
  ingredientId: z.number().int().positive(),
  quantityRequired: z.number().min(0.01).max(100000),
});

const menuItemSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional().default(''),
  regularPrice: z.number().min(0).max(100000),
  discountedPrice: z.number().min(0).max(100000).nullable().optional().default(null),
  imageUrl: z.string().max(500).optional().default(''),
  dietaryLabels: z.array(z.string().max(40)).max(12).optional().default([]),
  allergens: z.array(z.string().max(40)).max(12).optional().default([]),
  isFeatured: z.boolean().optional().default(false),
  isPopular: z.boolean().optional().default(false),
  isAvailable: z.boolean().optional().default(true),
  isSoldOut: z.boolean().optional().default(false),
  trackStock: z.boolean().optional().default(false),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  variants: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        priceDelta: z.number().min(-1000).max(10000),
        isDefault: z.boolean().optional().default(false),
      })
    )
    .max(20)
    .optional()
    .default([]),
  extras: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        price: z.number().min(0).max(10000),
        isAvailable: z.boolean().optional().default(true),
      })
    )
    .max(25)
    .optional()
    .default([]),
  customizationGroups: z.array(customizationGroupSchema).max(15).optional(),
  ingredientLinks: z.array(ingredientLinkSchema).max(25).optional(),
});

adminRouter.post('/menu-items', requirePermission('menu'), async (req, res) => {
  try {
    const parsed = menuItemSchema.safeParse(req.body);
    if (!parsed.success || !isSafeImageRef(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid menu item payload.' });
      return;
    }
    const { variants, extras, customizationGroups: cGroups, ingredientLinks: ingLinks, ...data } = parsed.data;
    const slug = `${slugify(data.name)}-${Math.random().toString(36).slice(2, 6)}`;

    const created = await db.transaction(async (tx) => {
      const [item] = await tx
        .insert(menuItems)
        .values({
          categoryId: data.categoryId,
          name: data.name,
          slug,
          description: data.description,
          regularPrice: data.regularPrice.toFixed(2),
          discountedPrice:
            data.discountedPrice !== null && data.discountedPrice !== undefined
              ? data.discountedPrice.toFixed(2)
              : null,
          imageUrl: data.imageUrl,
          dietaryLabels: data.dietaryLabels,
          allergens: data.allergens,
          isFeatured: data.isFeatured,
          isPopular: data.isPopular,
          isAvailable: data.isAvailable,
          isSoldOut: data.isSoldOut,
          trackStock: data.trackStock,
          sortOrder: data.sortOrder,
          isSamplePlaceholder: false,
        })
        .returning();

      if (variants.length > 0) {
        await tx.insert(productVariants).values(
          variants.map((v, idx) => ({
            menuItemId: item.id,
            name: v.name,
            priceDelta: v.priceDelta.toFixed(2),
            isDefault: v.isDefault,
            sortOrder: idx,
          }))
        );
      }
      if (extras.length > 0) {
        await tx.insert(productExtras).values(
          extras.map((e, idx) => ({
            menuItemId: item.id,
            name: e.name,
            price: e.price.toFixed(2),
            isAvailable: e.isAvailable,
            sortOrder: idx,
          }))
        );
      }
      if (cGroups && cGroups.length > 0) {
        for (let gi = 0; gi < cGroups.length; gi++) {
          const g = cGroups[gi];
          const [grp] = await tx
            .insert(customizationGroups)
            .values({
              menuItemId: item.id,
              name: g.name,
              description: g.description,
              isRequired: g.isRequired,
              minSelections: g.isRequired ? Math.max(1, g.minSelections) : g.minSelections,
              maxSelections: Math.max(g.isRequired ? Math.max(1, g.minSelections) : g.minSelections, g.maxSelections),
              sortOrder: gi,
              isActive: g.isActive,
            })
            .returning();
          if (g.options.length > 0) {
            await tx.insert(customizationOptions).values(
              g.options.map((o, oi) => ({
                groupId: grp.id,
                name: o.name,
                additionalPrice: o.additionalPrice.toFixed(2),
                isDefault: o.isDefault,
                isAvailable: o.isAvailable,
                sortOrder: oi,
              }))
            );
          }
        }
      }
      if (ingLinks && ingLinks.length > 0) {
        await tx.insert(menuItemIngredients).values(
          ingLinks.map((l) => ({
            menuItemId: item.id,
            ingredientId: l.ingredientId,
            quantityRequired: l.quantityRequired.toFixed(2),
          }))
        );
      }
      return item;
    });

    res.status(201).json({ menuItem: created });
  } catch (error) {
    handleError(res, error, 'Failed to create menu item.');
  }
});

adminRouter.put('/menu-items/:id', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }
    const parsed = menuItemSchema.safeParse(req.body);
    if (!parsed.success || !isSafeImageRef(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid menu item payload.' });
      return;
    }
    const { variants, extras, customizationGroups: cGroups, ingredientLinks: ingLinks, ...data } = parsed.data;

    const updated = await db.transaction(async (tx) => {
      const [item] = await tx
        .update(menuItems)
        .set({
          categoryId: data.categoryId,
          name: data.name,
          description: data.description,
          regularPrice: data.regularPrice.toFixed(2),
          discountedPrice:
            data.discountedPrice !== null && data.discountedPrice !== undefined
              ? data.discountedPrice.toFixed(2)
              : null,
          imageUrl: data.imageUrl,
          dietaryLabels: data.dietaryLabels,
          allergens: data.allergens,
          isFeatured: data.isFeatured,
          isPopular: data.isPopular,
          isAvailable: data.isAvailable,
          isSoldOut: data.isSoldOut,
          trackStock: data.trackStock,
          sortOrder: data.sortOrder,
          isSamplePlaceholder: false,
          updatedAt: new Date(),
        })
        .where(eq(menuItems.id, id))
        .returning();

      if (!item) return null;

      await tx.delete(productVariants).where(eq(productVariants.menuItemId, id));
      if (variants.length > 0) {
        await tx.insert(productVariants).values(
          variants.map((v, idx) => ({
            menuItemId: id,
            name: v.name,
            priceDelta: v.priceDelta.toFixed(2),
            isDefault: v.isDefault,
            sortOrder: idx,
          }))
        );
      }

      await tx.delete(productExtras).where(eq(productExtras.menuItemId, id));
      if (extras.length > 0) {
        await tx.insert(productExtras).values(
          extras.map((e, idx) => ({
            menuItemId: id,
            name: e.name,
            price: e.price.toFixed(2),
            isAvailable: e.isAvailable,
            sortOrder: idx,
          }))
        );
      }

      if (cGroups !== undefined) {
        await tx.delete(customizationGroups).where(eq(customizationGroups.menuItemId, id));
        for (let gi = 0; gi < cGroups.length; gi++) {
          const g = cGroups[gi];
          const [grp] = await tx
            .insert(customizationGroups)
            .values({
              menuItemId: id,
              name: g.name,
              description: g.description,
              isRequired: g.isRequired,
              minSelections: g.isRequired ? Math.max(1, g.minSelections) : g.minSelections,
              maxSelections: Math.max(g.isRequired ? Math.max(1, g.minSelections) : g.minSelections, g.maxSelections),
              sortOrder: gi,
              isActive: g.isActive,
            })
            .returning();
          if (g.options.length > 0) {
            await tx.insert(customizationOptions).values(
              g.options.map((o, oi) => ({
                groupId: grp.id,
                name: o.name,
                additionalPrice: o.additionalPrice.toFixed(2),
                isDefault: o.isDefault,
                isAvailable: o.isAvailable,
                sortOrder: oi,
              }))
            );
          }
        }
      }

      if (ingLinks !== undefined) {
        await tx.delete(menuItemIngredients).where(eq(menuItemIngredients.menuItemId, id));
        if (ingLinks.length > 0) {
          await tx.insert(menuItemIngredients).values(
            ingLinks.map((l) => ({
              menuItemId: id,
              ingredientId: l.ingredientId,
              quantityRequired: l.quantityRequired.toFixed(2),
            }))
          );
        }
      }

      return item;
    });

    if (!updated) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    res.json({ menuItem: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update menu item.');
  }
});

adminRouter.patch('/menu-items/:id/sold-out', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }
    const parsed = z.object({ isSoldOut: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sold-out value.' });
      return;
    }
    const [updated] = await db
      .update(menuItems)
      .set({ isSoldOut: parsed.data.isSoldOut, updatedAt: new Date() })
      .where(eq(menuItems.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    res.json({ menuItem: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update sold-out status.');
  }
});

adminRouter.patch('/menu-items/reorder', requirePermission('menu'), async (req, res) => {
  try {
    const schema = z.object({
      orders: z.array(z.object({ id: z.number().int().positive(), sortOrder: z.number().int().min(0) })),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reorder payload.' });
      return;
    }
    await db.transaction(async (tx) => {
      for (const entry of parsed.data.orders) {
        await tx
          .update(menuItems)
          .set({ sortOrder: entry.sortOrder, updatedAt: new Date() })
          .where(eq(menuItems.id, entry.id));
      }
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to reorder menu items.');
  }
});

adminRouter.delete('/menu-items/:id', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }
    await db.delete(menuItems).where(eq(menuItems.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete menu item.');
  }
});

// ---------------- PROMOTIONS & COUPONS ----------------
adminRouter.get('/promotions', requirePermission('promotions'), async (_req, res) => {
  try {
    const now = new Date();
    const [promoRows, couponRows] = await Promise.all([
      db.select().from(promotions).orderBy(desc(promotions.createdAt)),
      db.select().from(coupons).orderBy(desc(coupons.createdAt)),
    ]);

    res.json({
      promotions: promoRows.map((p) => ({
        ...p,
        discountValue: Number(p.discountValue),
        minOrderAmount: Number(p.minOrderAmount),
        startsAt: p.startsAt ? p.startsAt.toISOString() : null,
        endsAt: p.endsAt ? p.endsAt.toISOString() : null,
        isExpired: p.endsAt ? now > p.endsAt : false,
      })),
      coupons: couponRows.map((c) => ({
        ...c,
        discountValue: Number(c.discountValue),
        minOrderAmount: Number(c.minOrderAmount),
        maxDiscountAmount: c.maxDiscountAmount !== null ? Number(c.maxDiscountAmount) : null,
        startsAt: c.startsAt ? c.startsAt.toISOString() : null,
        endsAt: c.endsAt ? c.endsAt.toISOString() : null,
        isExpired: c.endsAt ? now > c.endsAt : false,
      })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load promotions and coupons.');
  }
});

const promotionSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400).optional().default(''),
  promoType: z.enum(['percentage', 'fixed', 'bogo', 'happy_hour']),
  discountValue: z.number().min(0).max(100000),
  minOrderAmount: z.number().min(0).max(100000).optional().default(0),
  categoryId: z.number().int().positive().nullable().optional().default(null),
  menuItemId: z.number().int().positive().nullable().optional().default(null),
  startsAt: z.string().nullable().optional().default(null),
  endsAt: z.string().nullable().optional().default(null),
  isActive: z.boolean().optional().default(true),
  bannerEnabled: z.boolean().optional().default(false),
});

adminRouter.post('/promotions', requirePermission('promotions'), async (req, res) => {
  try {
    const parsed = promotionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid promotion details.' });
      return;
    }
    const d = parsed.data;
    const [created] = await db
      .insert(promotions)
      .values({
        title: d.title,
        description: d.description,
        promoType: d.promoType,
        discountValue: d.discountValue.toFixed(2),
        minOrderAmount: d.minOrderAmount.toFixed(2),
        categoryId: d.categoryId,
        menuItemId: d.menuItemId,
        startsAt: d.startsAt ? new Date(d.startsAt) : null,
        endsAt: d.endsAt ? new Date(d.endsAt) : null,
        isActive: d.isActive,
        bannerEnabled: d.bannerEnabled,
      })
      .returning();
    res.status(201).json({ promotion: created });
  } catch (error) {
    handleError(res, error, 'Failed to create promotion.');
  }
});

adminRouter.put('/promotions/:id', requirePermission('promotions'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid promotion ID.' });
      return;
    }
    const parsed = promotionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid promotion details.' });
      return;
    }
    const d = parsed.data;
    const [updated] = await db
      .update(promotions)
      .set({
        title: d.title,
        description: d.description,
        promoType: d.promoType,
        discountValue: d.discountValue.toFixed(2),
        minOrderAmount: d.minOrderAmount.toFixed(2),
        categoryId: d.categoryId,
        menuItemId: d.menuItemId,
        startsAt: d.startsAt ? new Date(d.startsAt) : null,
        endsAt: d.endsAt ? new Date(d.endsAt) : null,
        isActive: d.isActive,
        bannerEnabled: d.bannerEnabled,
      })
      .where(eq(promotions.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Promotion not found.' });
      return;
    }
    res.json({ promotion: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update promotion.');
  }
});

adminRouter.delete('/promotions/:id', requirePermission('promotions'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid promotion ID.' });
      return;
    }
    await db.delete(promotions).where(eq(promotions.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete promotion.');
  }
});

const couponSchema = z.object({
  code: z.string().min(2).max(32),
  description: z.string().max(300).optional().default(''),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().min(0.01).max(100000),
  minOrderAmount: z.number().min(0).max(100000).optional().default(0),
  maxDiscountAmount: z.number().min(0).max(100000).nullable().optional().default(null),
  usageLimit: z.number().int().positive().nullable().optional().default(null),
  startsAt: z.string().nullable().optional().default(null),
  endsAt: z.string().nullable().optional().default(null),
  isActive: z.boolean().optional().default(true),
});

adminRouter.post('/coupons', requirePermission('promotions'), async (req, res) => {
  try {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coupon details.' });
      return;
    }
    const d = parsed.data;
    const [created] = await db
      .insert(coupons)
      .values({
        code: d.code.trim().toUpperCase(),
        description: d.description,
        discountType: d.discountType,
        discountValue: d.discountValue.toFixed(2),
        minOrderAmount: d.minOrderAmount.toFixed(2),
        maxDiscountAmount:
          d.maxDiscountAmount !== null && d.maxDiscountAmount !== undefined
            ? d.maxDiscountAmount.toFixed(2)
            : null,
        usageLimit: d.usageLimit,
        startsAt: d.startsAt ? new Date(d.startsAt) : null,
        endsAt: d.endsAt ? new Date(d.endsAt) : null,
        isActive: d.isActive,
      })
      .returning();
    res.status(201).json({ coupon: created });
  } catch (error) {
    handleError(res, error, 'Failed to create coupon code (ensure code is unique).');
  }
});

adminRouter.put('/coupons/:id', requirePermission('promotions'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid coupon ID.' });
      return;
    }
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coupon details.' });
      return;
    }
    const d = parsed.data;
    const [updated] = await db
      .update(coupons)
      .set({
        code: d.code.trim().toUpperCase(),
        description: d.description,
        discountType: d.discountType,
        discountValue: d.discountValue.toFixed(2),
        minOrderAmount: d.minOrderAmount.toFixed(2),
        maxDiscountAmount:
          d.maxDiscountAmount !== null && d.maxDiscountAmount !== undefined
            ? d.maxDiscountAmount.toFixed(2)
            : null,
        usageLimit: d.usageLimit,
        startsAt: d.startsAt ? new Date(d.startsAt) : null,
        endsAt: d.endsAt ? new Date(d.endsAt) : null,
        isActive: d.isActive,
      })
      .where(eq(coupons.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    res.json({ coupon: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update coupon.');
  }
});

adminRouter.delete('/coupons/:id', requirePermission('promotions'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid coupon ID.' });
      return;
    }
    await db.delete(coupons).where(eq(coupons.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete coupon.');
  }
});

// ---------------- ORDERS ----------------
adminRouter.get('/orders', requirePermission('orders'), async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 25));

    const conditions = [];
    if (status && status !== 'all') {
      conditions.push(eq(orders.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(orders.orderNumber, pattern),
          ilike(orders.customerName, pattern),
          ilike(orders.customerPhone, pattern)
        )
      );
    }
    if (dateFrom) {
      conditions.push(gte(orders.createdAt, new Date(`${dateFrom}T00:00:00.000Z`)));
    }
    if (dateTo) {
      conditions.push(lte(orders.createdAt, new Date(`${dateTo}T23:59:59.999Z`)));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(whereClause);

    const rows = await db
      .select()
      .from(orders)
      .where(whereClause)
      .orderBy(desc(orders.createdAt))
      .limit(limit)
      .offset((page - 1) * limit);

    const enriched = await attachOrderItems(rows);
    res.json({
      orders: enriched,
      total: countRes?.count ?? 0,
      page,
      limit,
    });
  } catch (error) {
    handleError(res, error, 'Failed to load orders.');
  }
});

adminRouter.patch('/orders/:id', requirePermission('orders'), async (req: AuthRequest, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }
    const schema = z.object({
      status: z
        .enum([
          'new',
          'accepted',
          'preparing',
          'ready_for_pickup',
          'out_for_delivery',
          'completed',
          'cancelled',
        ])
        .optional(),
      internalNotes: z.string().max(1500).optional(),
      refundAmount: z.number().min(0).max(100000).optional(),
      markWhatsAppOpened: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order update payload.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!existing) return null;

      const updateSet: Record<string, unknown> = { updatedAt: new Date() };
      const nowIso = new Date().toISOString();

      if (parsed.data.status !== undefined && parsed.data.status !== existing.status) {
        updateSet.status = parsed.data.status;
        const history = Array.isArray(existing.statusHistoryJson)
          ? [...existing.statusHistoryJson]
          : [{ status: existing.status, at: existing.createdAt.toISOString() }];
        history.push({ status: parsed.data.status, at: nowIso });
        updateSet.statusHistoryJson = history;

        // Award loyalty points once when transitioning to 'completed'
        if (parsed.data.status === 'completed' && (existing.pointsEarned ?? 0) === 0 && existing.customerId) {
          const [settingsRow] = await tx
            .select()
            .from(restaurantSettings)
            .where(eq(restaurantSettings.id, 1));
          if (settingsRow?.loyaltyEnabled) {
            const perUnit = Math.max(0, Number(settingsRow.pointsPerCurrencyUnit ?? 1));
            const netOrderSpend = Math.max(0, Number(existing.grandTotal) - Number(existing.refundAmount ?? 0));
            const pointsToAward = Math.floor(netOrderSpend * perUnit);
            if (pointsToAward > 0) {
              updateSet.pointsEarned = pointsToAward;
              await tx
                .update(customers)
                .set({
                  loyaltyPoints: sql`${customers.loyaltyPoints} + ${pointsToAward}`,
                  updatedAt: new Date(),
                })
                .where(eq(customers.id, existing.customerId));
              await tx.insert(loyaltyPointsLedger).values({
                customerId: existing.customerId,
                orderId: existing.id,
                pointsDelta: pointsToAward,
                reason: `Completed order ${existing.orderNumber}`,
                createdBy: req.appUser?.email ?? 'system',
              });
            }
          }
        }
      }
      if (parsed.data.internalNotes !== undefined) updateSet.internalNotes = parsed.data.internalNotes;
      if (parsed.data.refundAmount !== undefined) {
        updateSet.refundAmount = parsed.data.refundAmount.toFixed(2);
      }
      if (parsed.data.markWhatsAppOpened) {
        updateSet.whatsappOpenedAt = new Date();
      }

      const [row] = await tx.update(orders).set(updateSet).where(eq(orders.id, id)).returning();
      return row;
    });

    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const [enriched] = await attachOrderItems([updated]);
    res.json({ order: enriched });
  } catch (error) {
    handleError(res, error, 'Failed to update order.');
  }
});

// ---------------- RESERVATIONS ----------------
adminRouter.get('/reservations', requirePermission('reservations'), async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const whereClause = status && status !== 'all' ? eq(reservations.status, status) : undefined;
    const rows = await db
      .select()
      .from(reservations)
      .where(whereClause)
      .orderBy(desc(reservations.reservationDate), asc(reservations.reservationTime));
    res.json({ reservations: rows });
  } catch (error) {
    handleError(res, error, 'Failed to load reservations.');
  }
});

const reservationUpdateSchema = z.object({
  customerName: z.string().min(1).max(120),
  customerPhone: z.string().min(4).max(40),
  customerEmail: z.string().max(120).optional().default(''),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reservationTime: z.string().regex(/^\d{2}:\d{2}$/),
  guestCount: z.number().int().min(1).max(100),
  specialRequests: z.string().max(800).optional().default(''),
  status: z.enum(['pending', 'accepted', 'rejected', 'cancelled', 'completed']),
  internalNotes: z.string().max(800).optional().default(''),
});

adminRouter.put('/reservations/:id', requirePermission('reservations'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid reservation ID.' });
      return;
    }
    const parsed = reservationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reservation details.' });
      return;
    }
    const [updated] = await db
      .update(reservations)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(reservations.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    res.json({ reservation: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update reservation.');
  }
});

adminRouter.delete('/reservations/:id', requirePermission('reservations'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid reservation ID.' });
      return;
    }
    await db.delete(reservations).where(eq(reservations.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete reservation.');
  }
});

// ---------------- DELIVERY ZONES ----------------
adminRouter.get('/delivery-zones', requirePermission('delivery'), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(deliveryZones)
      .orderBy(asc(deliveryZones.sortOrder), asc(deliveryZones.id));
    res.json({
      zones: rows.map((z) => ({
        ...z,
        deliveryFee: Number(z.deliveryFee),
        minOrderAmount: Number(z.minOrderAmount),
        freeDeliveryThreshold: z.freeDeliveryThreshold !== null ? Number(z.freeDeliveryThreshold) : null,
      })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load delivery zones.');
  }
});

const deliveryZoneSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(300).optional().default(''),
  deliveryFee: z.number().min(0).max(10000),
  minOrderAmount: z.number().min(0).max(100000).optional().default(0),
  freeDeliveryThreshold: z.number().min(0).max(100000).nullable().optional().default(null),
  estimatedMinutes: z.string().max(60).optional().default('30–45 min'),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).optional().default(0),
});

adminRouter.post('/delivery-zones', requirePermission('delivery'), async (req, res) => {
  try {
    const parsed = deliveryZoneSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delivery zone details.' });
      return;
    }
    const d = parsed.data;
    const [created] = await db
      .insert(deliveryZones)
      .values({
        name: d.name,
        description: d.description,
        deliveryFee: d.deliveryFee.toFixed(2),
        minOrderAmount: d.minOrderAmount.toFixed(2),
        freeDeliveryThreshold:
          d.freeDeliveryThreshold !== null && d.freeDeliveryThreshold !== undefined
            ? d.freeDeliveryThreshold.toFixed(2)
            : null,
        estimatedMinutes: d.estimatedMinutes,
        isActive: d.isActive,
        sortOrder: d.sortOrder,
      })
      .returning();
    res.status(201).json({ zone: created });
  } catch (error) {
    handleError(res, error, 'Failed to create delivery zone.');
  }
});

adminRouter.put('/delivery-zones/:id', requirePermission('delivery'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid zone ID.' });
      return;
    }
    const parsed = deliveryZoneSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delivery zone details.' });
      return;
    }
    const d = parsed.data;
    const [updated] = await db
      .update(deliveryZones)
      .set({
        name: d.name,
        description: d.description,
        deliveryFee: d.deliveryFee.toFixed(2),
        minOrderAmount: d.minOrderAmount.toFixed(2),
        freeDeliveryThreshold:
          d.freeDeliveryThreshold !== null && d.freeDeliveryThreshold !== undefined
            ? d.freeDeliveryThreshold.toFixed(2)
            : null,
        estimatedMinutes: d.estimatedMinutes,
        isActive: d.isActive,
        sortOrder: d.sortOrder,
      })
      .where(eq(deliveryZones.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Delivery zone not found.' });
      return;
    }
    res.json({ zone: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update delivery zone.');
  }
});

adminRouter.delete('/delivery-zones/:id', requirePermission('delivery'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid zone ID.' });
      return;
    }
    await db.delete(deliveryZones).where(eq(deliveryZones.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete delivery zone.');
  }
});

// ---------------- GALLERY & CONTENT ----------------
adminRouter.get('/gallery', requirePermission('content'), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(galleryItems)
      .orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id));
    res.json({ gallery: rows });
  } catch (error) {
    handleError(res, error, 'Failed to load gallery.');
  }
});

const gallerySchema = z.object({
  title: z.string().min(1).max(120),
  caption: z.string().max(400).optional().default(''),
  imageUrl: z.string().min(1).max(500),
  category: z.enum(['food', 'interior', 'atmosphere']).optional().default('food'),
  sortOrder: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

adminRouter.post('/gallery', requirePermission('content'), async (req, res) => {
  try {
    const parsed = gallerySchema.safeParse(req.body);
    if (!parsed.success || !isSafeImageRef(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid gallery item payload.' });
      return;
    }
    const [created] = await db.insert(galleryItems).values(parsed.data).returning();
    res.status(201).json({ item: created });
  } catch (error) {
    handleError(res, error, 'Failed to add gallery photo.');
  }
});

adminRouter.put('/gallery/:id', requirePermission('content'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gallery ID.' });
      return;
    }
    const parsed = gallerySchema.safeParse(req.body);
    if (!parsed.success || !isSafeImageRef(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid gallery item payload.' });
      return;
    }
    const [updated] = await db
      .update(galleryItems)
      .set(parsed.data)
      .where(eq(galleryItems.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Gallery item not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update gallery item.');
  }
});

adminRouter.delete('/gallery/:id', requirePermission('content'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid gallery ID.' });
      return;
    }
    await db.delete(galleryItems).where(eq(galleryItems.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete gallery item.');
  }
});

// ---------------- CUSTOMERS ----------------
adminRouter.get('/customers', requirePermission('customers'), async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const whereClause = search
      ? or(
          ilike(customers.name, `%${search}%`),
          ilike(customers.phone, `%${search}%`),
          ilike(customers.email, `%${search}%`)
        )
      : undefined;
    const rows = await db
      .select()
      .from(customers)
      .where(whereClause)
      .orderBy(desc(customers.totalSpent), desc(customers.updatedAt));
    res.json({
      customers: rows.map((c) => ({ ...c, totalSpent: Number(c.totalSpent) })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load customers.');
  }
});

adminRouter.get('/customers/export', requirePermission('customers'), async (_req, res) => {
  try {
    const rows = await db.select().from(customers).orderBy(desc(customers.updatedAt));
    const header = ['Name', 'Phone', 'Email', 'Default Address', 'Total Orders', 'Total Spent', 'Notes'];
    const lines = [
      header.map(csvEscape).join(','),
      ...rows.map((c) =>
        [
          c.name,
          c.phone,
          c.email ?? '',
          c.defaultAddress ?? '',
          c.totalOrders,
          Number(c.totalSpent).toFixed(2),
          c.notes ?? '',
        ]
          .map(csvEscape)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="customers.csv"');
    res.send(lines.join('\n'));
  } catch (error) {
    handleError(res, error, 'Failed to export customers.');
  }
});

adminRouter.get('/customers/:id/orders', requirePermission('customers'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.customerId, id))
      .orderBy(desc(orders.createdAt));
    const enriched = await attachOrderItems(rows);
    res.json({ orders: enriched });
  } catch (error) {
    handleError(res, error, 'Failed to load customer order history.');
  }
});

adminRouter.get('/customers/:id/ledger', requirePermission('customers'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const rows = await db
      .select()
      .from(loyaltyPointsLedger)
      .where(eq(loyaltyPointsLedger.customerId, id))
      .orderBy(desc(loyaltyPointsLedger.createdAt))
      .limit(100);
    res.json({
      ledger: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load loyalty points ledger.');
  }
});

adminRouter.post('/customers/:id/points', requirePermission('customers'), async (req: AuthRequest, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const parsed = z
      .object({
        pointsDelta: z.number().int().min(-100000).max(100000).refine((v) => v !== 0, 'Delta cannot be zero'),
        reason: z.string().min(3).max(200),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a non-zero points adjustment and reason.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [cust] = await tx.select().from(customers).where(eq(customers.id, id)).limit(1);
      if (!cust) return null;
      const newBalance = Math.max(0, cust.loyaltyPoints + parsed.data.pointsDelta);
      const effectiveDelta = newBalance - cust.loyaltyPoints;
      const [updated] = await tx
        .update(customers)
        .set({ loyaltyPoints: newBalance, updatedAt: new Date() })
        .where(eq(customers.id, id))
        .returning();
      const [entry] = await tx
        .insert(loyaltyPointsLedger)
        .values({
          customerId: id,
          pointsDelta: effectiveDelta,
          reason: parsed.data.reason.trim(),
          createdBy: req.appUser?.email ?? 'admin',
        })
        .returning();
      return { customer: updated, entry };
    });

    if (!result) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({
      customer: { ...result.customer, totalSpent: Number(result.customer.totalSpent) },
      entry: { ...result.entry, createdAt: result.entry.createdAt.toISOString() },
    });
  } catch (error) {
    handleError(res, error, 'Failed to adjust loyalty points.');
  }
});

adminRouter.patch('/customers/:id', requirePermission('customers'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const schema = z.object({
      name: z.string().min(1).max(120).optional(),
      email: z.string().max(120).optional(),
      defaultAddress: z.string().max(400).optional(),
      notes: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid customer update.' });
      return;
    }
    const [updated] = await db
      .update(customers)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ customer: { ...updated, totalSpent: Number(updated.totalSpent) } });
  } catch (error) {
    handleError(res, error, 'Failed to update customer.');
  }
});

// ---------------- REVIEWS ----------------
adminRouter.get('/reviews', requirePermission('reviews'), async (_req, res) => {
  try {
    const rows = await db.select().from(reviews).orderBy(desc(reviews.createdAt));
    res.json({ reviews: rows });
  } catch (error) {
    handleError(res, error, 'Failed to load reviews.');
  }
});

adminRouter.patch('/reviews/:id', requirePermission('reviews'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid review ID.' });
      return;
    }
    const schema = z.object({
      status: z.enum(['pending', 'approved', 'hidden']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const [updated] = await db
      .update(reviews)
      .set({ status: parsed.data.status })
      .where(eq(reviews.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ review: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update review.');
  }
});

adminRouter.delete('/reviews/:id', requirePermission('reviews'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid review ID.' });
      return;
    }
    await db.delete(reviews).where(eq(reviews.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete review.');
  }
});

// ---------------- REPORTS ----------------
adminRouter.get('/reports', requirePermission('reports'), async (req, res) => {
  try {
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();
    const groupBy = String(req.query.groupBy || 'daily');

    const conditions = [];
    if (dateFrom) {
      conditions.push(gte(orders.createdAt, new Date(`${dateFrom}T00:00:00.000Z`)));
    }
    if (dateTo) {
      conditions.push(lte(orders.createdAt, new Date(`${dateTo}T23:59:59.999Z`)));
    }

    const [orderRows, allItems, allMenu, allCats] = await Promise.all([
      db
        .select()
        .from(orders)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(orders.createdAt)),
      db.select().from(orderItems),
      db.select().from(menuItems),
      db.select().from(categories),
    ]);

    const menuCatMap = new Map(allMenu.map((m) => [m.id, m.categoryId]));
    const catNameMap = new Map(allCats.map((c) => [c.id, c.name]));

    let grossSales = 0;
    let discounts = 0;
    let deliveryCharges = 0;
    let taxes = 0;
    let refunds = 0;
    let cancelledCount = 0;

    const activeOrderIds = new Set<number>();
    const seriesMap = new Map<string, { label: string; grossSales: number; netRevenue: number; orders: number }>();
    const couponMap = new Map<string, { code: string; uses: number; discountTotal: number }>();

    for (const o of orderRows) {
      if (o.status === 'cancelled') {
        cancelledCount += 1;
        continue;
      }
      activeOrderIds.add(o.id);

      const sub = Number(o.subtotal);
      const disc = Number(o.discountAmount);
      const del = Number(o.deliveryFee);
      const tax = Number(o.taxAmount);
      const ref = Number(o.refundAmount);
      const net = Number(o.grandTotal) - ref;

      grossSales += sub;
      discounts += disc;
      deliveryCharges += del;
      taxes += tax;
      refunds += ref;

      const dateStr = o.createdAt.toISOString().slice(0, 10);
      let key = dateStr;
      if (groupBy === 'monthly') key = dateStr.slice(0, 7);
      else if (groupBy === 'weekly') {
        const d = new Date(o.createdAt);
        const day = d.getUTCDay();
        const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
        key = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff)).toISOString().slice(0, 10);
      }

      const cur = seriesMap.get(key) ?? { label: key, grossSales: 0, netRevenue: 0, orders: 0 };
      cur.grossSales = Math.round((cur.grossSales + sub) * 100) / 100;
      cur.netRevenue = Math.round((cur.netRevenue + net) * 100) / 100;
      cur.orders += 1;
      seriesMap.set(key, cur);

      if (o.couponCode) {
        const cc = couponMap.get(o.couponCode) ?? { code: o.couponCode, uses: 0, discountTotal: 0 };
        cc.uses += 1;
        cc.discountTotal = Math.round((cc.discountTotal + disc) * 100) / 100;
        couponMap.set(o.couponCode, cc);
      }
    }

    const bestSellingMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    const categoryMap = new Map<string, { name: string; quantity: number; revenue: number }>();

    for (const it of allItems) {
      if (!activeOrderIds.has(it.orderId)) continue;
      const lineTotal = Number(it.lineTotal);
      const bs = bestSellingMap.get(it.itemName) ?? { name: it.itemName, quantity: 0, revenue: 0 };
      bs.quantity += it.quantity;
      bs.revenue = Math.round((bs.revenue + lineTotal) * 100) / 100;
      bestSellingMap.set(it.itemName, bs);

      const catId = it.menuItemId ? menuCatMap.get(it.menuItemId) : undefined;
      const catName = catId ? catNameMap.get(catId) ?? 'Other' : 'Uncategorized';
      const cs = categoryMap.get(catName) ?? { name: catName, quantity: 0, revenue: 0 };
      cs.quantity += it.quantity;
      cs.revenue = Math.round((cs.revenue + lineTotal) * 100) / 100;
      categoryMap.set(catName, cs);
    }

    const netRevenue = grossSales - discounts + deliveryCharges + taxes - refunds;
    const totalOrders = orderRows.length;
    const cancellationRate = totalOrders > 0 ? (cancelledCount / totalOrders) * 100 : 0;

    res.json({
      summary: {
        grossSales: Math.round(grossSales * 100) / 100,
        discounts: Math.round(discounts * 100) / 100,
        deliveryCharges: Math.round(deliveryCharges * 100) / 100,
        taxes: Math.round(taxes * 100) / 100,
        refunds: Math.round(refunds * 100) / 100,
        netRevenue: Math.round(netRevenue * 100) / 100,
        totalOrders,
        cancelledOrders: cancelledCount,
        cancellationRate: Math.round(cancellationRate * 10) / 10,
      },
      series: [...seriesMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v),
      bestSellingProducts: [...bestSellingMap.values()].sort((a, b) => b.revenue - a.revenue),
      categoryPerformance: [...categoryMap.values()].sort((a, b) => b.revenue - a.revenue),
      couponUsage: [...couponMap.values()].sort((a, b) => b.uses - a.uses),
    });
  } catch (error) {
    handleError(res, error, 'Failed to generate sales reports.');
  }
});

// ---------------- SETTINGS ----------------
adminRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const [row] = await db.select().from(restaurantSettings).where(eq(restaurantSettings.id, 1));
    if (!row) {
      res.status(404).json({ error: 'Settings not initialized.' });
      return;
    }
    res.json({
      settings: {
        ...row,
        taxRatePercent: Number(row.taxRatePercent),
        pointsPerCurrencyUnit: Number(row.pointsPerCurrencyUnit ?? 1),
        pointsRedemptionRate: Number(row.pointsRedemptionRate ?? 0.05),
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to load settings.');
  }
});

const displayCurrencySchema = z.object({
  code: z.string().min(2).max(8),
  symbol: z.string().min(1).max(8),
  label: z.string().min(1).max(40),
  rateFromBase: z.number().positive().max(100000),
});

const pageSeoEntrySchema = z.object({
  title: z.string().max(160),
  description: z.string().max(320),
});

const settingsPatchSchema = z.object({
  restaurantName: z.string().min(1).max(120).optional(),
  tagline: z.string().max(240).optional(),
  cityCountry: z.string().max(120).optional(),
  logoUrl: z.string().max(500).optional(),
  heroHeadline: z.string().max(200).optional(),
  heroSubheadline: z.string().max(500).optional(),
  heroImageUrl: z.string().max(500).optional(),
  aboutTitle: z.string().max(200).optional(),
  aboutStory: z.string().max(4000).optional(),
  chefName: z.string().max(120).optional(),
  chefBio: z.string().max(2000).optional(),
  brandValues: z
    .array(z.object({ title: z.string().max(80), description: z.string().max(300) }))
    .max(8)
    .optional(),
  address: z.string().max(400).optional(),
  mapEmbedUrl: z.string().max(1200).optional(),
  phone: z.string().max(60).optional(),
  whatsappNumber: z.string().max(60).optional(),
  email: z.string().max(120).optional(),
  openingHours: z
    .array(
      z.object({
        day: z.string().max(20),
        open: z.string().max(10),
        close: z.string().max(10),
        closed: z.boolean(),
      })
    )
    .max(7)
    .optional(),
  holidaySchedule: z.string().max(400).optional(),
  socialLinks: z
    .object({
      instagram: z.string().max(300).optional(),
      facebook: z.string().max(300).optional(),
      tiktok: z.string().max(300).optional(),
      tripadvisor: z.string().max(300).optional(),
    })
    .optional(),
  footerNote: z.string().max(500).optional(),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
  ogImageUrl: z.string().max(500).optional(),
  pageSeoJson: z
    .object({
      menu: pageSeoEntrySchema.optional(),
      story: pageSeoEntrySchema.optional(),
      gallery: pageSeoEntrySchema.optional(),
      reserve: pageSeoEntrySchema.optional(),
      contact: pageSeoEntrySchema.optional(),
      track: pageSeoEntrySchema.optional(),
    })
    .optional(),
  currencyCode: z.string().min(1).max(8).optional(),
  currencySymbol: z.string().min(1).max(8).optional(),
  currencyDisplayEnabled: z.boolean().optional(),
  supportedDisplayCurrencies: z.array(displayCurrencySchema).max(12).optional(),
  defaultLanguage: z.enum(['en', 'es', 'fr', 'ar']).optional(),
  availableLanguages: z.array(z.enum(['en', 'es', 'fr', 'ar'])).min(1).max(4).optional(),
  loyaltyEnabled: z.boolean().optional(),
  pointsPerCurrencyUnit: z.number().min(0).max(1000).optional(),
  pointsRedemptionRate: z.number().min(0).max(100).optional(),
  minRedeemPoints: z.number().int().min(0).max(100000).optional(),
  taxRatePercent: z.number().min(0).max(50).optional(),
  timezone: z.string().max(80).optional(),
  pickupEnabled: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  maxGuestsPerSlot: z.number().int().min(1).max(500).optional(),
  acceptedPaymentMethods: z.array(z.string().max(60)).max(12).optional(),
  whatsappOrderTemplate: z.string().max(2000).optional(),
  whatsappReservationTemplate: z.string().max(2000).optional(),
  isSampleNoticeVisible: z.boolean().optional(),
});

adminRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    if (user.role !== 'owner' && !user.permissions.settings && !user.permissions.content) {
      res.status(403).json({ error: 'Forbidden: Settings or Content permission required.' });
      return;
    }

    const parsed = settingsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings payload.' });
      return;
    }
    const d = parsed.data;
    if (!isSafeImageRef(d.logoUrl) || !isSafeImageRef(d.heroImageUrl) || !isSafeImageRef(d.ogImageUrl)) {
      res.status(400).json({ error: 'Image URLs must be safe relative paths or http/https URLs.' });
      return;
    }
    if (d.mapEmbedUrl && !isSafeImageRef(d.mapEmbedUrl)) {
      res.status(400).json({ error: 'Map embed URL must be an https URL.' });
      return;
    }

    const updateSet: Record<string, unknown> = { ...d, updatedAt: new Date() };
    if (d.taxRatePercent !== undefined) {
      updateSet.taxRatePercent = d.taxRatePercent.toFixed(2);
    }
    if (d.pointsPerCurrencyUnit !== undefined) {
      updateSet.pointsPerCurrencyUnit = d.pointsPerCurrencyUnit.toFixed(2);
    }
    if (d.pointsRedemptionRate !== undefined) {
      updateSet.pointsRedemptionRate = d.pointsRedemptionRate.toFixed(4);
    }

    const [updated] = await db
      .update(restaurantSettings)
      .set(updateSet)
      .where(eq(restaurantSettings.id, 1))
      .returning();

    res.json({
      settings: {
        ...updated,
        taxRatePercent: Number(updated.taxRatePercent),
        pointsPerCurrencyUnit: Number(updated.pointsPerCurrencyUnit ?? 1),
        pointsRedemptionRate: Number(updated.pointsRedemptionRate ?? 0.05),
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to save settings.');
  }
});

// ---------------- STAFF & ROLES (OWNER ONLY FOR MUTATIONS) ----------------
adminRouter.get('/staff', requirePermission('settings'), async (_req, res) => {
  try {
    const [allUsers, invites] = await Promise.all([
      db.select().from(users).orderBy(asc(users.createdAt)),
      db.select().from(staffInvites).orderBy(desc(staffInvites.createdAt)),
    ]);
    res.json({ users: allUsers, invites });
  } catch (error) {
    handleError(res, error, 'Failed to load staff accounts.');
  }
});

adminRouter.post('/staff/invite', requireOwner, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      email: z.string().email().max(150),
      role: z.enum(['owner', 'staff']),
      permissions: permissionsSchema,
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and permissions.' });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const permissions = parsed.data.role === 'owner' ? FULL_PERMISSIONS : parsed.data.permissions;

    const [invite] = await db
      .insert(staffInvites)
      .values({
        email,
        role: parsed.data.role,
        permissions,
        invitedBy: req.appUser?.email ?? '',
      })
      .onConflictDoUpdate({
        target: staffInvites.email,
        set: { role: parsed.data.role, permissions, invitedBy: req.appUser?.email ?? '' },
      })
      .returning();

    // Also update if user already exists
    await db
      .update(users)
      .set({ role: parsed.data.role, permissions, updatedAt: new Date() })
      .where(eq(users.email, email));

    res.status(201).json({ invite });
  } catch (error) {
    handleError(res, error, 'Failed to invite staff member.');
  }
});

adminRouter.patch('/staff/:id', requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const schema = z.object({
      role: z.enum(['owner', 'staff', 'customer']).optional(),
      permissions: permissionsSchema.optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid staff update payload.' });
      return;
    }

    const updateSet: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.role !== undefined) {
      updateSet.role = parsed.data.role;
      if (parsed.data.role === 'owner') updateSet.permissions = FULL_PERMISSIONS;
      if (parsed.data.role === 'customer') updateSet.permissions = EMPTY_PERMISSIONS;
    }
    if (parsed.data.permissions !== undefined && parsed.data.role !== 'owner') {
      updateSet.permissions = parsed.data.permissions;
    }
    if (parsed.data.isActive !== undefined) {
      updateSet.isActive = parsed.data.isActive;
    }

    const [updated] = await db.update(users).set(updateSet).where(eq(users.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update staff account.');
  }
});

adminRouter.delete('/staff/invite/:id', requireOwner, async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid invite ID.' });
      return;
    }
    await db.delete(staffInvites).where(eq(staffInvites.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to remove invite.');
  }
});

// ---------------- INVENTORY & INGREDIENTS ----------------
async function syncMenuItemsSoldOutForIngredient(ingredientId: number) {
  const links = await db
    .select()
    .from(menuItemIngredients)
    .where(eq(menuItemIngredients.ingredientId, ingredientId));
  for (const link of links) {
    const [item] = await db
      .select()
      .from(menuItems)
      .where(eq(menuItems.id, link.menuItemId))
      .limit(1);
    if (!item || !item.trackStock) continue;
    const itemLinks = await db
      .select()
      .from(menuItemIngredients)
      .where(eq(menuItemIngredients.menuItemId, item.id));
    const ingIds = itemLinks.map((l) => l.ingredientId);
    if (ingIds.length === 0) continue;
    const ingRows = await db.select().from(ingredients).where(inArray(ingredients.id, ingIds));
    const ingMap = new Map(ingRows.map((i) => [i.id, Number(i.stockQuantity)]));
    const hasShortage = itemLinks.some(
      (l) => (ingMap.get(l.ingredientId) ?? 0) < Number(l.quantityRequired)
    );
    if (hasShortage !== item.isSoldOut) {
      await db
        .update(menuItems)
        .set({ isSoldOut: hasShortage, updatedAt: new Date() })
        .where(eq(menuItems.id, item.id));
    }
  }
}

adminRouter.get('/inventory', requirePermission('menu'), async (_req, res) => {
  try {
    const [ingRows, logRows, itemRows, linkRows] = await Promise.all([
      db.select().from(ingredients).orderBy(asc(ingredients.name)),
      db.select().from(inventoryLogs).orderBy(desc(inventoryLogs.createdAt)).limit(80),
      db.select().from(menuItems).orderBy(asc(menuItems.name)),
      db.select().from(menuItemIngredients),
    ]);
    const ingMap = new Map(ingRows.map((i) => [i.id, i]));
    res.json({
      ingredients: ingRows.map((i) => {
        const qty = Number(i.stockQuantity);
        const low = Number(i.lowStockThreshold);
        return {
          ...i,
          stockQuantity: qty,
          lowStockThreshold: low,
          costPerUnit: Number(i.costPerUnit),
          status: qty <= 0 ? 'out_of_stock' : qty <= low ? 'low_stock' : 'in_stock',
          createdAt: i.createdAt.toISOString(),
          updatedAt: i.updatedAt.toISOString(),
        };
      }),
      logs: logRows.map((l) => ({
        ...l,
        changeAmount: Number(l.changeAmount),
        ingredientName: ingMap.get(l.ingredientId)?.name ?? 'Ingredient',
        unit: ingMap.get(l.ingredientId)?.unit ?? '',
        createdAt: l.createdAt.toISOString(),
      })),
      menuItems: itemRows.map((m) => ({
        id: m.id,
        name: m.name,
        isAvailable: m.isAvailable,
        isSoldOut: m.isSoldOut,
        trackStock: m.trackStock,
        linkedIngredientCount: linkRows.filter((l) => l.menuItemId === m.id).length,
      })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load inventory.');
  }
});

const ingredientSchema = z.object({
  name: z.string().min(1).max(120),
  unit: z.enum(['g', 'kg', 'pcs', 'ml', 'L']).default('pcs'),
  stockQuantity: z.number().min(0).max(1_000_000),
  lowStockThreshold: z.number().min(0).max(1_000_000),
  costPerUnit: z.number().min(0).max(100_000).optional().default(0),
});

adminRouter.post('/inventory/ingredients', requirePermission('menu'), async (req: AuthRequest, res) => {
  try {
    const parsed = ingredientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ingredient details.' });
      return;
    }
    const d = parsed.data;
    const [created] = await db
      .insert(ingredients)
      .values({
        name: d.name.trim(),
        unit: d.unit,
        stockQuantity: d.stockQuantity.toFixed(2),
        lowStockThreshold: d.lowStockThreshold.toFixed(2),
        costPerUnit: d.costPerUnit.toFixed(2),
      })
      .returning();
    await db.insert(inventoryLogs).values({
      ingredientId: created.id,
      changeAmount: d.stockQuantity.toFixed(2),
      reason: 'Ingredient created',
      orderNumber: '',
      createdBy: req.appUser?.email ?? 'admin',
    });
    res.status(201).json({
      ingredient: {
        ...created,
        stockQuantity: Number(created.stockQuantity),
        lowStockThreshold: Number(created.lowStockThreshold),
        costPerUnit: Number(created.costPerUnit),
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to create ingredient.');
  }
});

adminRouter.put('/inventory/ingredients/:id', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid ingredient ID.' });
      return;
    }
    const parsed = ingredientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ingredient details.' });
      return;
    }
    const d = parsed.data;
    const [updated] = await db
      .update(ingredients)
      .set({
        name: d.name.trim(),
        unit: d.unit,
        stockQuantity: d.stockQuantity.toFixed(2),
        lowStockThreshold: d.lowStockThreshold.toFixed(2),
        costPerUnit: d.costPerUnit.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(ingredients.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    await syncMenuItemsSoldOutForIngredient(id);
    res.json({
      ingredient: {
        ...updated,
        stockQuantity: Number(updated.stockQuantity),
        lowStockThreshold: Number(updated.lowStockThreshold),
        costPerUnit: Number(updated.costPerUnit),
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to update ingredient.');
  }
});

adminRouter.post('/inventory/ingredients/:id/adjust', requirePermission('menu'), async (req: AuthRequest, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid ingredient ID.' });
      return;
    }
    const parsed = z
      .object({
        changeAmount: z.number().min(-1_000_000).max(1_000_000).refine((v) => v !== 0),
        reason: z.string().min(2).max(200),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a non-zero adjustment and reason.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(ingredients).where(eq(ingredients.id, id)).limit(1);
      if (!existing) return null;
      const nextQty = Math.max(0, Number(existing.stockQuantity) + parsed.data.changeAmount);
      const delta = nextQty - Number(existing.stockQuantity);
      const [row] = await tx
        .update(ingredients)
        .set({ stockQuantity: nextQty.toFixed(2), updatedAt: new Date() })
        .where(eq(ingredients.id, id))
        .returning();
      await tx.insert(inventoryLogs).values({
        ingredientId: id,
        changeAmount: delta.toFixed(2),
        reason: parsed.data.reason.trim(),
        orderNumber: '',
        createdBy: req.appUser?.email ?? 'admin',
      });
      return row;
    });

    if (!updated) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    await syncMenuItemsSoldOutForIngredient(id);
    res.json({
      ingredient: {
        ...updated,
        stockQuantity: Number(updated.stockQuantity),
        lowStockThreshold: Number(updated.lowStockThreshold),
        costPerUnit: Number(updated.costPerUnit),
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to adjust stock.');
  }
});

adminRouter.delete('/inventory/ingredients/:id', requirePermission('menu'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid ingredient ID.' });
      return;
    }
    await db.delete(ingredients).where(eq(ingredients.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete ingredient.');
  }
});

// ---------------- QR DINING TABLES ----------------
adminRouter.get('/tables', requirePermission('reservations'), async (_req, res) => {
  try {
    const rows = await db.select().from(diningTables).orderBy(asc(diningTables.tableNumber));
    res.json({
      tables: rows.map((t) => ({ ...t, label: t.label ?? '', createdAt: t.createdAt.toISOString() })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load dining tables.');
  }
});

const tableSchema = z.object({
  tableNumber: z.string().min(1).max(24),
  label: z.string().max(80).optional().default(''),
  seats: z.number().int().min(1).max(40).optional().default(4),
  isActive: z.boolean().optional().default(true),
});

adminRouter.post('/tables', requirePermission('reservations'), async (req, res) => {
  try {
    const parsed = tableSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid table details.' });
      return;
    }
    const qrToken = crypto.randomBytes(12).toString('base64url');
    const [created] = await db
      .insert(diningTables)
      .values({
        tableNumber: parsed.data.tableNumber.trim().toUpperCase(),
        label: parsed.data.label.trim(),
        seats: parsed.data.seats,
        isActive: parsed.data.isActive,
        qrToken,
      })
      .returning();
    res.status(201).json({
      table: { ...created, label: created.label ?? '', createdAt: created.createdAt.toISOString() },
    });
  } catch (error) {
    handleError(res, error, 'Failed to create table (table number must be unique).');
  }
});

adminRouter.put('/tables/:id', requirePermission('reservations'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid table ID.' });
      return;
    }
    const parsed = tableSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid table details.' });
      return;
    }
    const [updated] = await db
      .update(diningTables)
      .set({
        tableNumber: parsed.data.tableNumber.trim().toUpperCase(),
        label: parsed.data.label.trim(),
        seats: parsed.data.seats,
        isActive: parsed.data.isActive,
      })
      .where(eq(diningTables.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    res.json({
      table: { ...updated, label: updated.label ?? '', createdAt: updated.createdAt.toISOString() },
    });
  } catch (error) {
    handleError(res, error, 'Failed to update table.');
  }
});

adminRouter.post('/tables/:id/regenerate-qr', requirePermission('reservations'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid table ID.' });
      return;
    }
    const newToken = crypto.randomBytes(12).toString('base64url');
    const [updated] = await db
      .update(diningTables)
      .set({ qrToken: newToken })
      .where(eq(diningTables.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    res.json({
      table: { ...updated, label: updated.label ?? '', createdAt: updated.createdAt.toISOString() },
    });
  } catch (error) {
    handleError(res, error, 'Failed to regenerate QR code.');
  }
});

adminRouter.delete('/tables/:id', requirePermission('reservations'), async (req, res) => {
  try {
    const id = numericId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid table ID.' });
      return;
    }
    await db.delete(diningTables).where(eq(diningTables.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete table.');
  }
});
