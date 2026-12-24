import 'dotenv/config';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import express from 'express';
import path from 'path';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  categories,
  coupons,
  customerFavorites,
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
  users,
} from './src/db/schema.ts';
import { ensureInitialCatalog } from './src/db/seed.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  buildWhatsAppUrl,
  formatOrderWhatsAppMessage,
  formatReservationWhatsAppMessage,
} from './src/lib/format.ts';
import { requireAuth, syncAppUser, type AuthRequest } from './src/middleware/auth.ts';
import { adminRouter } from './src/server/adminRoutes.ts';
import { calculateOrderPricing } from './src/server/pricing.ts';
import type { OrderDTO, ReservationDTO, RestaurantSettingsDTO } from './src/types.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' }));

let initPromise: Promise<void> | null = null;
async function ensureCatalogOnce() {
  if (!initPromise) {
    initPromise = ensureInitialCatalog().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

// Serve uploaded media persisted in PostgreSQL
app.get('/api/media/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).send('Invalid media ID');
      return;
    }
    const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
    if (!asset) {
      res.status(404).send('Media not found');
      return;
    }
    const buffer = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch (error) {
    console.error('Failed to serve media:', error);
    res.status(500).send('Failed to load media');
  }
});

// Optional auth helper (never blocks guest checkout)
async function getOptionalAuthUser(req: express.Request) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return await syncAppUser(decoded);
  } catch {
    return null;
  }
}

function normalizePhoneDigits(raw: string): string {
  return (raw || '').replace(/[^\d]/g, '');
}

// SEO: robots.txt & sitemap.xml
app.get('/robots.txt', (req, res) => {
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${proto}://${host}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (req, res) => {
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const baseUrl = `${proto}://${host}`;
  const today = new Date().toISOString().slice(0, 10);
  const paths = ['/', '/#menu', '/#story', '/#gallery', '/#reserve', '/#contact'];
  const urls = paths
    .map(
      (p, idx) =>
        `  <url>\n    <loc>${baseUrl}${p}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${idx === 0 ? '1.0' : '0.8'}</priority>\n  </url>`
    )
    .join('\n');
  res
    .type('application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
    );
});

// Public Storefront Data
app.get('/api/storefront', async (_req, res) => {
  try {
    await ensureCatalogOnce();
    const now = new Date();
    const [
      settingsRows,
      catRows,
      itemRows,
      variantRows,
      extraRows,
      groupRows,
      optionRows,
      promoRows,
      zoneRows,
      galleryRows,
      reviewRows,
    ] = await Promise.all([
      db.select().from(restaurantSettings).where(eq(restaurantSettings.id, 1)),
      db
        .select()
        .from(categories)
        .where(eq(categories.isActive, true))
        .orderBy(asc(categories.sortOrder), asc(categories.id)),
      db
        .select()
        .from(menuItems)
        .where(eq(menuItems.isAvailable, true))
        .orderBy(asc(menuItems.sortOrder), asc(menuItems.id)),
      db
        .select()
        .from(productVariants)
        .orderBy(asc(productVariants.sortOrder), asc(productVariants.id)),
      db
        .select()
        .from(productExtras)
        .where(eq(productExtras.isAvailable, true))
        .orderBy(asc(productExtras.sortOrder), asc(productExtras.id)),
      db
        .select()
        .from(customizationGroups)
        .where(eq(customizationGroups.isActive, true))
        .orderBy(asc(customizationGroups.sortOrder), asc(customizationGroups.id)),
      db
        .select()
        .from(customizationOptions)
        .orderBy(asc(customizationOptions.sortOrder), asc(customizationOptions.id)),
      db.select().from(promotions).where(eq(promotions.isActive, true)).orderBy(desc(promotions.createdAt)),
      db
        .select()
        .from(deliveryZones)
        .where(eq(deliveryZones.isActive, true))
        .orderBy(asc(deliveryZones.sortOrder), asc(deliveryZones.id)),
      db
        .select()
        .from(galleryItems)
        .where(eq(galleryItems.isActive, true))
        .orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id)),
      db
        .select()
        .from(reviews)
        .where(eq(reviews.status, 'approved'))
        .orderBy(desc(reviews.createdAt)),
    ]);

    const settingsRow = settingsRows[0];
    const catNameMap = new Map(catRows.map((c) => [c.id, c.name]));
    const activeCatIds = new Set(catRows.map((c) => c.id));
    const varMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
    const extMap = new Map<number, (typeof productExtras.$inferSelect)[]>();
    const optMap = new Map<number, (typeof customizationOptions.$inferSelect)[]>();
    const groupMap = new Map<number, (typeof customizationGroups.$inferSelect)[]>();

    for (const v of variantRows) {
      const list = varMap.get(v.menuItemId) ?? [];
      list.push(v);
      varMap.set(v.menuItemId, list);
    }
    for (const e of extraRows) {
      const list = extMap.get(e.menuItemId) ?? [];
      list.push(e);
      extMap.set(e.menuItemId, list);
    }
    for (const opt of optionRows) {
      const list = optMap.get(opt.groupId) ?? [];
      list.push(opt);
      optMap.set(opt.groupId, list);
    }
    for (const g of groupRows) {
      const list = groupMap.get(g.menuItemId) ?? [];
      list.push(g);
      groupMap.set(g.menuItemId, list);
    }

    const activePromos = promoRows
      .filter((p) => (!p.startsAt || now >= p.startsAt) && (!p.endsAt || now <= p.endsAt))
      .map((p) => ({
        ...p,
        discountValue: Number(p.discountValue),
        minOrderAmount: Number(p.minOrderAmount),
        startsAt: p.startsAt ? p.startsAt.toISOString() : null,
        endsAt: p.endsAt ? p.endsAt.toISOString() : null,
      }));

    res.json({
      settings: {
        ...settingsRow,
        taxRatePercent: Number(settingsRow.taxRatePercent),
        pointsPerCurrencyUnit: Number(settingsRow.pointsPerCurrencyUnit ?? 1),
        pointsRedemptionRate: Number(settingsRow.pointsRedemptionRate ?? 0.05),
      },
      categories: catRows,
      menuItems: itemRows
        .filter((i) => activeCatIds.has(i.categoryId))
        .map((item) => ({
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
        })),
      promotions: activePromos,
      deliveryZones: zoneRows.map((z) => ({
        ...z,
        deliveryFee: Number(z.deliveryFee),
        minOrderAmount: Number(z.minOrderAmount),
        freeDeliveryThreshold:
          z.freeDeliveryThreshold !== null ? Number(z.freeDeliveryThreshold) : null,
      })),
      gallery: galleryRows,
      reviews: reviewRows,
    });
  } catch (error) {
    console.error('Storefront load failed:', error);
    res.status(500).json({ error: 'Unable to load restaurant menu right now.' });
  }
});

// Verify QR Table Token (public, exposes only safe table info)
app.get('/api/tables/verify/:token', async (req, res) => {
  try {
    await ensureCatalogOnce();
    const token = String(req.params.token || '').trim();
    if (!token || token.length < 6 || token.length > 64) {
      res.status(404).json({ error: 'Invalid table QR code.' });
      return;
    }
    const [table] = await db
      .select({
        id: diningTables.id,
        tableNumber: diningTables.tableNumber,
        label: diningTables.label,
        seats: diningTables.seats,
        isActive: diningTables.isActive,
      })
      .from(diningTables)
      .where(and(eq(diningTables.qrToken, token), eq(diningTables.isActive, true)))
      .limit(1);
    if (!table) {
      res.status(404).json({ error: 'This table QR code is inactive or invalid.' });
      return;
    }
    res.json({ table });
  } catch (error) {
    console.error('Table QR verify failed:', error);
    res.status(500).json({ error: 'Unable to verify table code.' });
  }
});

// Server-side Pricing & Customization Preview
const pricingPreviewSchema = z.object({
  items: z
    .array(
      z.object({
        menuItemId: z.number().int().positive(),
        variantId: z.number().int().positive().nullable().optional(),
        extraIds: z.array(z.number().int().positive()).optional(),
        customizationSelections: z
          .array(
            z.object({
              groupId: z.number().int().positive(),
              optionIds: z.array(z.number().int().positive()).max(20),
            })
          )
          .max(20)
          .optional(),
        quantity: z.number().int().min(1).max(99),
        specialInstructions: z.string().max(300).optional(),
      })
    )
    .min(1)
    .max(50),
  fulfillmentType: z.enum(['pickup', 'delivery', 'dine_in']),
  deliveryZoneId: z.number().int().positive().nullable().optional(),
  couponCode: z.string().max(32).nullable().optional(),
  pointsToRedeem: z.number().int().min(0).max(100000).optional(),
});

app.post('/api/pricing/preview', async (req, res) => {
  try {
    await ensureCatalogOnce();
    const parsed = pricingPreviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart payload.' });
      return;
    }
    const authUser = await getOptionalAuthUser(req);
    const result = await calculateOrderPricing({
      ...parsed.data,
      userUid: authUser?.uid ?? null,
    });
    res.json(result);
  } catch (error) {
    console.error('Pricing preview error:', error);
    const msg = error instanceof Error ? error.message : 'Unable to calculate order total.';
    res.status(400).json({ error: msg });
  }
});

// Create Order (DB First, Atomic Stock + Loyalty + Table QR Verification, Then WhatsApp Link)
const createOrderSchema = pricingPreviewSchema.extend({
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(6).max(40),
  customerEmail: z.string().email().max(120).optional().or(z.literal('')),
  deliveryAddress: z.string().max(400).optional().default(''),
  tableToken: z.string().max(64).optional().default(''),
  paymentMethod: z.string().min(1).max(80),
  specialInstructions: z.string().max(800).optional().default(''),
});

app.post('/api/orders', async (req, res) => {
  try {
    await ensureCatalogOnce();
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required customer and order fields.' });
      return;
    }
    const d = parsed.data;
    if (d.fulfillmentType === 'delivery' && d.deliveryAddress.trim().length < 5) {
      res.status(400).json({ error: 'Please enter a complete delivery address.' });
      return;
    }

    // Verify QR table token server-side for dine-in orders
    let verifiedTableId: number | null = null;
    let verifiedTableNumber = '';
    if (d.fulfillmentType === 'dine_in') {
      const cleanToken = d.tableToken.trim();
      if (!cleanToken) {
        res.status(400).json({ error: 'A valid table QR code is required for dine-in ordering.' });
        return;
      }
      const [tbl] = await db
        .select()
        .from(diningTables)
        .where(and(eq(diningTables.qrToken, cleanToken), eq(diningTables.isActive, true)))
        .limit(1);
      if (!tbl) {
        res.status(400).json({ error: 'This table QR code is invalid or disabled.' });
        return;
      }
      verifiedTableId = tbl.id;
      verifiedTableNumber = tbl.tableNumber;
    }

    const authUser = await getOptionalAuthUser(req);
    const pricing = await calculateOrderPricing({
      items: d.items,
      fulfillmentType: d.fulfillmentType,
      deliveryZoneId: d.deliveryZoneId,
      couponCode: d.couponCode,
      pointsToRedeem: d.pointsToRedeem,
      userUid: authUser?.uid ?? null,
    });

    if (pricing.deliveryError) {
      res.status(400).json({ error: pricing.deliveryError });
      return;
    }
    if (d.pointsToRedeem && d.pointsToRedeem > 0 && pricing.loyaltyError) {
      res.status(400).json({ error: pricing.loyaltyError });
      return;
    }

    const [settingsRow] = await db.select().from(restaurantSettings).where(eq(restaurantSettings.id, 1));
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const orderNumber = `ORD-${dateStamp}-${suffix}`;
    const nowIso = new Date().toISOString();

    const savedOrder = await db.transaction(async (tx) => {
      // Atomic coupon usage increment when applied
      if (pricing.couponId) {
        await tx
          .update(coupons)
          .set({ usageCount: sql`${coupons.usageCount} + 1` })
          .where(eq(coupons.id, pricing.couponId));
      }

      // Upsert customer record by phone and attach authenticated userUid when present
      const cleanPhone = d.customerPhone.trim();
      const [customer] = await tx
        .insert(customers)
        .values({
          name: d.customerName.trim(),
          phone: cleanPhone,
          email: d.customerEmail || authUser?.email || '',
          userUid: authUser?.uid ?? '',
          defaultAddress: d.fulfillmentType === 'delivery' ? d.deliveryAddress.trim() : '',
          totalOrders: 1,
          totalSpent: pricing.grandTotal.toFixed(2),
        })
        .onConflictDoUpdate({
          target: customers.phone,
          set: {
            name: d.customerName.trim(),
            email: d.customerEmail ? d.customerEmail : sql`${customers.email}`,
            userUid: authUser?.uid ? authUser.uid : sql`${customers.userUid}`,
            defaultAddress:
              d.fulfillmentType === 'delivery'
                ? d.deliveryAddress.trim()
                : sql`${customers.defaultAddress}`,
            totalOrders: sql`${customers.totalOrders} + 1`,
            totalSpent: sql`${customers.totalSpent} + ${pricing.grandTotal.toFixed(2)}::numeric`,
            updatedAt: new Date(),
          },
        })
        .returning();

      // Atomic loyalty point deduction if redeemed
      if (pricing.pointsRedeemed > 0 && pricing.redeemCustomerId) {
        const [deducted] = await tx
          .update(customers)
          .set({
            loyaltyPoints: sql`${customers.loyaltyPoints} - ${pricing.pointsRedeemed}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(customers.id, pricing.redeemCustomerId),
              sql`${customers.loyaltyPoints} >= ${pricing.pointsRedeemed}`
            )
          )
          .returning();
        if (!deducted) {
          throw new Error('Insufficient loyalty points balance to complete redemption.');
        }
      }

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          customerId: customer.id,
          userUid: authUser?.uid ?? '',
          customerName: d.customerName.trim(),
          customerPhone: cleanPhone,
          customerEmail: d.customerEmail || authUser?.email || '',
          fulfillmentType: d.fulfillmentType,
          tableId: verifiedTableId,
          tableNumber: verifiedTableNumber,
          deliveryZoneId: pricing.deliveryZoneId,
          deliveryZoneName: pricing.deliveryZoneName,
          deliveryAddress: d.fulfillmentType === 'delivery' ? d.deliveryAddress.trim() : '',
          paymentMethod: d.paymentMethod,
          status: 'new',
          couponCode: pricing.couponCode,
          promotionTitle: pricing.promotionTitle,
          subtotal: pricing.subtotal.toFixed(2),
          addOnsTotal: pricing.addOnsTotal.toFixed(2),
          discountAmount: pricing.discountAmount.toFixed(2),
          loyaltyDiscount: pricing.loyaltyDiscount.toFixed(2),
          pointsRedeemed: pricing.pointsRedeemed,
          pointsEarned: 0,
          taxAmount: pricing.taxAmount.toFixed(2),
          deliveryFee: pricing.deliveryFee.toFixed(2),
          refundAmount: '0.00',
          grandTotal: pricing.grandTotal.toFixed(2),
          specialInstructions: d.specialInstructions.trim(),
          statusHistoryJson: [{ status: 'new', at: nowIso }],
        })
        .returning();

      if (pricing.pointsRedeemed > 0 && pricing.redeemCustomerId) {
        await tx.insert(loyaltyPointsLedger).values({
          customerId: pricing.redeemCustomerId,
          orderId: order.id,
          pointsDelta: -pricing.pointsRedeemed,
          reason: `Redeemed on order ${orderNumber}`,
          createdBy: authUser?.email ?? 'customer',
        });
      }

      const insertedItems = await tx
        .insert(orderItems)
        .values(
          pricing.lines.map((line) => ({
            orderId: order.id,
            menuItemId: line.menuItemId,
            itemName: line.itemName,
            variantName: line.variantName,
            extrasJson: line.extrasJson,
            customizationsJson: line.customizationsJson,
            quantity: line.quantity,
            unitPrice: line.unitPrice.toFixed(2),
            lineTotal: line.lineTotal.toFixed(2),
            specialInstructions: line.specialInstructions,
          }))
        )
        .returning();

      // Deduct linked ingredient stock atomically for trackStock menu items & auto-disable if depleted
      const orderedMenuIds = [...new Set(pricing.lines.map((l) => l.menuItemId))];
      const trackedMenuRows = await tx
        .select()
        .from(menuItems)
        .where(and(inArray(menuItems.id, orderedMenuIds), eq(menuItems.trackStock, true)));
      const trackedIds = new Set(trackedMenuRows.map((m) => m.id));

      if (trackedIds.size > 0) {
        const recipeLinks = await tx
          .select()
          .from(menuItemIngredients)
          .where(inArray(menuItemIngredients.menuItemId, [...trackedIds]));
        const deductions = new Map<number, number>();
        for (const line of pricing.lines) {
          if (!trackedIds.has(line.menuItemId)) continue;
          for (const link of recipeLinks) {
            if (link.menuItemId !== line.menuItemId) continue;
            const amount = Number(link.quantityRequired) * line.quantity;
            deductions.set(link.ingredientId, (deductions.get(link.ingredientId) ?? 0) + amount);
          }
        }

        const touchedIngIds = [...deductions.keys()];
        for (const [ingId, deductAmt] of deductions.entries()) {
          const [ing] = await tx.select().from(ingredients).where(eq(ingredients.id, ingId)).limit(1);
          if (!ing) continue;
          const nextQty = Math.max(0, Number(ing.stockQuantity) - deductAmt);
          await tx
            .update(ingredients)
            .set({ stockQuantity: nextQty.toFixed(2), updatedAt: new Date() })
            .where(eq(ingredients.id, ingId));
          await tx.insert(inventoryLogs).values({
            ingredientId: ingId,
            changeAmount: (-deductAmt).toFixed(2),
            reason: `Order usage`,
            orderNumber,
            createdBy: 'system',
          });
        }

        if (touchedIngIds.length > 0) {
          const affectedLinks = await tx
            .select()
            .from(menuItemIngredients)
            .where(inArray(menuItemIngredients.ingredientId, touchedIngIds));
          const affectedMenuIds = [...new Set(affectedLinks.map((l) => l.menuItemId))];
          for (const mId of affectedMenuIds) {
            const [mItem] = await tx.select().from(menuItems).where(eq(menuItems.id, mId)).limit(1);
            if (!mItem || !mItem.trackStock) continue;
            const mLinks = await tx
              .select()
              .from(menuItemIngredients)
              .where(eq(menuItemIngredients.menuItemId, mId));
            const mIngs = await tx
              .select()
              .from(ingredients)
              .where(inArray(ingredients.id, mLinks.map((l) => l.ingredientId)));
            const stockMap = new Map(mIngs.map((i) => [i.id, Number(i.stockQuantity)]));
            const depleted = mLinks.some((l) => (stockMap.get(l.ingredientId) ?? 0) < Number(l.quantityRequired));
            if (depleted && !mItem.isSoldOut) {
              await tx
                .update(menuItems)
                .set({ isSoldOut: true, updatedAt: new Date() })
                .where(eq(menuItems.id, mId));
            }
          }
        }
      }

      return { order, items: insertedItems };
    });

    const dto: OrderDTO = {
      id: savedOrder.order.id,
      orderNumber: savedOrder.order.orderNumber,
      customerId: savedOrder.order.customerId,
      userUid: savedOrder.order.userUid ?? '',
      customerName: savedOrder.order.customerName,
      customerPhone: savedOrder.order.customerPhone,
      customerEmail: savedOrder.order.customerEmail ?? '',
      fulfillmentType: savedOrder.order.fulfillmentType as 'pickup' | 'delivery' | 'dine_in',
      tableId: savedOrder.order.tableId,
      tableNumber: savedOrder.order.tableNumber ?? '',
      deliveryZoneId: savedOrder.order.deliveryZoneId,
      deliveryZoneName: savedOrder.order.deliveryZoneName ?? '',
      deliveryAddress: savedOrder.order.deliveryAddress ?? '',
      paymentMethod: savedOrder.order.paymentMethod,
      status: savedOrder.order.status as OrderDTO['status'],
      couponCode: savedOrder.order.couponCode ?? '',
      promotionTitle: savedOrder.order.promotionTitle ?? '',
      subtotal: Number(savedOrder.order.subtotal),
      addOnsTotal: Number(savedOrder.order.addOnsTotal ?? 0),
      discountAmount: Number(savedOrder.order.discountAmount),
      loyaltyDiscount: Number(savedOrder.order.loyaltyDiscount ?? 0),
      pointsRedeemed: savedOrder.order.pointsRedeemed ?? 0,
      pointsEarned: savedOrder.order.pointsEarned ?? 0,
      taxAmount: Number(savedOrder.order.taxAmount),
      deliveryFee: Number(savedOrder.order.deliveryFee),
      refundAmount: Number(savedOrder.order.refundAmount),
      grandTotal: Number(savedOrder.order.grandTotal),
      specialInstructions: savedOrder.order.specialInstructions ?? '',
      internalNotes: '',
      whatsappOpenedAt: null,
      statusHistoryJson: savedOrder.order.statusHistoryJson ?? [],
      createdAt: savedOrder.order.createdAt.toISOString(),
      updatedAt: savedOrder.order.updatedAt.toISOString(),
      items: savedOrder.items.map((it) => ({
        id: it.id,
        menuItemId: it.menuItemId,
        itemName: it.itemName,
        variantName: it.variantName ?? '',
        extrasJson: it.extrasJson,
        customizationsJson: Array.isArray(it.customizationsJson) ? it.customizationsJson : [],
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        lineTotal: Number(it.lineTotal),
        specialInstructions: it.specialInstructions ?? '',
      })),
    };

    const settingsDto: RestaurantSettingsDTO = {
      ...(settingsRow as unknown as RestaurantSettingsDTO),
      taxRatePercent: Number(settingsRow.taxRatePercent),
      pointsPerCurrencyUnit: Number(settingsRow.pointsPerCurrencyUnit ?? 1),
      pointsRedemptionRate: Number(settingsRow.pointsRedemptionRate ?? 0.05),
    };
    const whatsappMessage = formatOrderWhatsAppMessage(dto, settingsDto);
    const whatsappUrl = buildWhatsAppUrl(settingsRow.whatsappNumber ?? '', whatsappMessage);

    res.status(201).json({
      order: dto,
      whatsappMessage,
      whatsappUrl,
      couponWarning: pricing.couponError,
    });
  } catch (error) {
    console.error('Order creation failed:', error);
    const msg = error instanceof Error ? error.message : 'Unable to save order.';
    res.status(400).json({ error: msg });
  }
});

// Public Order Tracking (requires Order ID + matching phone digits OR authenticated owner)
app.get('/api/orders/track', async (req, res) => {
  try {
    await ensureCatalogOnce();
    const orderNumber = String(req.query.orderNumber || '').trim().toUpperCase();
    const phone = String(req.query.phone || '').trim();
    if (!orderNumber) {
      res.status(400).json({ error: 'Please enter your Order ID.' });
      return;
    }

    const [found] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber))
      .limit(1);

    if (!found) {
      res.status(404).json({ error: 'Order not found. Double-check your Order ID and phone number.' });
      return;
    }

    const authUser = await getOptionalAuthUser(req);
    const isOwnerMatch = Boolean(authUser && found.userUid && authUser.uid === found.userUid);
    const inputDigits = normalizePhoneDigits(phone);
    const storedDigits = normalizePhoneDigits(found.customerPhone);
    const isPhoneMatch =
      inputDigits.length >= 6 &&
      storedDigits.length >= 6 &&
      (storedDigits === inputDigits || storedDigits.endsWith(inputDigits.slice(-6)));

    if (!isOwnerMatch && !isPhoneMatch) {
      res.status(404).json({ error: 'Order not found. Double-check your Order ID and phone number.' });
      return;
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, found.id));

    res.json({
      order: {
        orderNumber: found.orderNumber,
        fulfillmentType: found.fulfillmentType,
        tableNumber: found.tableNumber ?? '',
        status: found.status,
        subtotal: Number(found.subtotal),
        addOnsTotal: Number(found.addOnsTotal ?? 0),
        discountAmount: Number(found.discountAmount),
        loyaltyDiscount: Number(found.loyaltyDiscount ?? 0),
        pointsEarned: found.pointsEarned ?? 0,
        taxAmount: Number(found.taxAmount),
        deliveryFee: Number(found.deliveryFee),
        grandTotal: Number(found.grandTotal),
        paymentMethod: found.paymentMethod,
        specialInstructions: found.specialInstructions ?? '',
        statusHistoryJson: Array.isArray(found.statusHistoryJson)
          ? found.statusHistoryJson
          : [{ status: found.status, at: found.createdAt.toISOString() }],
        createdAt: found.createdAt.toISOString(),
        updatedAt: found.updatedAt.toISOString(),
        items: items.map((it) => ({
          itemName: it.itemName,
          variantName: it.variantName ?? '',
          extrasJson: it.extrasJson,
          customizationsJson: Array.isArray(it.customizationsJson) ? it.customizationsJson : [],
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          lineTotal: Number(it.lineTotal),
          specialInstructions: it.specialInstructions ?? '',
        })),
      },
    });
  } catch (error) {
    console.error('Order track failed:', error);
    res.status(500).json({ error: 'Unable to track order right now.' });
  }
});

// Authenticated Customer Account Profile, Favorites, History & Loyalty Ledger
app.get('/api/account/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const appUser = req.appUser!;
    const [custRows, favRows, orderRows] = await Promise.all([
      db.select().from(customers).where(eq(customers.userUid, appUser.uid)).limit(1),
      db.select().from(customerFavorites).where(eq(customerFavorites.userId, appUser.id)),
      db
        .select()
        .from(orders)
        .where(eq(orders.userUid, appUser.uid))
        .orderBy(desc(orders.createdAt))
        .limit(30),
    ]);

    const cust = custRows[0] ?? null;
    const ledgerRows = cust
      ? await db
          .select()
          .from(loyaltyPointsLedger)
          .where(eq(loyaltyPointsLedger.customerId, cust.id))
          .orderBy(desc(loyaltyPointsLedger.createdAt))
          .limit(50)
      : [];

    const orderIds = orderRows.map((o) => o.id);
    const items =
      orderIds.length > 0
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
        : [];
    const grouped = new Map<number, (typeof orderItems.$inferSelect)[]>();
    for (const it of items) {
      const list = grouped.get(it.orderId) ?? [];
      list.push(it);
      grouped.set(it.orderId, list);
    }

    res.json({
      user: appUser,
      loyaltyPoints: cust?.loyaltyPoints ?? 0,
      ledger: ledgerRows.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
      favoriteItemIds: favRows.map((f) => f.menuItemId),
      orders: orderRows.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        addOnsTotal: Number(o.addOnsTotal ?? 0),
        discountAmount: Number(o.discountAmount),
        loyaltyDiscount: Number(o.loyaltyDiscount ?? 0),
        pointsRedeemed: o.pointsRedeemed ?? 0,
        pointsEarned: o.pointsEarned ?? 0,
        taxAmount: Number(o.taxAmount),
        deliveryFee: Number(o.deliveryFee),
        refundAmount: Number(o.refundAmount),
        grandTotal: Number(o.grandTotal),
        statusHistoryJson: Array.isArray(o.statusHistoryJson) ? o.statusHistoryJson : [],
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
        items: (grouped.get(o.id) ?? []).map((it) => ({
          ...it,
          unitPrice: Number(it.unitPrice),
          lineTotal: Number(it.lineTotal),
          customizationsJson: Array.isArray(it.customizationsJson) ? it.customizationsJson : [],
        })),
      })),
    });
  } catch (error) {
    console.error('Account profile load failed:', error);
    res.status(500).json({ error: 'Unable to load account profile.' });
  }
});

app.put('/api/account/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        displayName: z.string().min(1).max(120),
        phone: z.string().max(40).optional().default(''),
        defaultAddress: z.string().max(400).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid profile details.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({
        displayName: parsed.data.displayName.trim(),
        phone: parsed.data.phone.trim(),
        defaultAddress: parsed.data.defaultAddress.trim(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.appUser!.id))
      .returning();
    res.json({ user: updated });
  } catch (error) {
    console.error('Account update failed:', error);
    res.status(500).json({ error: 'Unable to save profile.' });
  }
});

app.post('/api/account/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ menuItemId: z.number().int().positive() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }
    const userId = req.appUser!.id;
    const menuItemId = parsed.data.menuItemId;
    const [existing] = await db
      .select()
      .from(customerFavorites)
      .where(and(eq(customerFavorites.userId, userId), eq(customerFavorites.menuItemId, menuItemId)))
      .limit(1);

    let isFavorite = false;
    if (existing) {
      await db.delete(customerFavorites).where(eq(customerFavorites.id, existing.id));
    } else {
      await db.insert(customerFavorites).values({ userId, menuItemId });
      isFavorite = true;
    }
    const favRows = await db
      .select({ menuItemId: customerFavorites.menuItemId })
      .from(customerFavorites)
      .where(eq(customerFavorites.userId, userId));
    res.json({ isFavorite, favoriteItemIds: favRows.map((f) => f.menuItemId) });
  } catch (error) {
    console.error('Favorite toggle failed:', error);
    res.status(500).json({ error: 'Unable to update favorites.' });
  }
});

// Create Table Reservation Request
const createReservationSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(6).max(40),
  customerEmail: z.string().email().max(120).optional().or(z.literal('')),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reservationTime: z.string().regex(/^\d{2}:\d{2}$/),
  guestCount: z.number().int().min(1).max(30),
  specialRequests: z.string().max(600).optional().default(''),
});

app.post('/api/reservations', async (req, res) => {
  try {
    await ensureCatalogOnce();
    const parsed = createReservationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all reservation fields accurately.' });
      return;
    }
    const d = parsed.data;
    const [settingsRow] = await db.select().from(restaurantSettings).where(eq(restaurantSettings.id, 1));
    const maxGuests = settingsRow?.maxGuestsPerSlot ?? 24;

    // Prevent overbooking for the same date/time slot
    const [slotSum] = await db
      .select({ totalGuests: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int` })
      .from(reservations)
      .where(
        and(
          eq(reservations.reservationDate, d.reservationDate),
          eq(reservations.reservationTime, d.reservationTime),
          ne(reservations.status, 'rejected'),
          ne(reservations.status, 'cancelled')
        )
      );

    if ((slotSum?.totalGuests ?? 0) + d.guestCount > maxGuests) {
      res.status(409).json({
        error: `This time slot cannot accommodate ${d.guestCount} additional guests. Please choose another time or fewer guests.`,
      });
      return;
    }

    const reservationCode = `RES-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const [created] = await db
      .insert(reservations)
      .values({
        reservationCode,
        customerName: d.customerName.trim(),
        customerPhone: d.customerPhone.trim(),
        customerEmail: d.customerEmail ?? '',
        reservationDate: d.reservationDate,
        reservationTime: d.reservationTime,
        guestCount: d.guestCount,
        specialRequests: d.specialRequests.trim(),
        status: 'pending',
      })
      .returning();

    const dto: ReservationDTO = {
      id: created.id,
      reservationCode: created.reservationCode,
      customerName: created.customerName,
      customerPhone: created.customerPhone,
      customerEmail: created.customerEmail ?? '',
      reservationDate: created.reservationDate,
      reservationTime: created.reservationTime,
      guestCount: created.guestCount,
      specialRequests: created.specialRequests ?? '',
      status: created.status as ReservationDTO['status'],
      internalNotes: '',
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };

    const settingsDto: RestaurantSettingsDTO = {
      ...(settingsRow as unknown as RestaurantSettingsDTO),
      taxRatePercent: Number(settingsRow.taxRatePercent),
    };
    const whatsappMessage = formatReservationWhatsAppMessage(dto, settingsDto);
    const whatsappUrl = buildWhatsAppUrl(settingsRow.whatsappNumber ?? '', whatsappMessage);

    res.status(201).json({
      reservation: dto,
      whatsappMessage,
      whatsappUrl,
    });
  } catch (error) {
    console.error('Reservation request failed:', error);
    res.status(500).json({ error: 'Unable to submit reservation request.' });
  }
});

// Submit Customer Review (always pending moderation)
const createReviewSchema = z.object({
  customerName: z.string().min(2).max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(10).max(1000),
  orderNumber: z.string().max(40).optional().default(''),
});

app.post('/api/reviews', async (req, res) => {
  try {
    await ensureCatalogOnce();
    const parsed = createReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter your name, rating (1–5), and a brief comment.' });
      return;
    }
    const cleanOrderNo = parsed.data.orderNumber.trim().toUpperCase();
    let isVerified = false;
    if (cleanOrderNo) {
      const matched = await db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.orderNumber, cleanOrderNo))
        .limit(1);
      isVerified = matched.length > 0;
    }

    const [created] = await db
      .insert(reviews)
      .values({
        customerName: parsed.data.customerName.trim(),
        rating: parsed.data.rating,
        comment: parsed.data.comment.trim(),
        orderNumber: cleanOrderNo,
        isVerifiedPurchase: isVerified,
        status: 'pending',
      })
      .returning();

    res.status(201).json({
      review: created,
      message: 'Thank you! Your review has been submitted and will appear once approved by our team.',
    });
  } catch (error) {
    console.error('Review submission failed:', error);
    res.status(500).json({ error: 'Unable to submit review right now.' });
  }
});

// Current authenticated user profile
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.appUser });
});

// Protected admin API router
app.use('/api/admin', adminRouter);

// Serve frontend (Vite dev middleware in dev, dist/ in production)
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function start() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
