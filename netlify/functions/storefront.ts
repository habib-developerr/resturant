import { Pool } from 'pg';
import { STOREFRONT_SNAPSHOT } from '../../src/data/storefrontSnapshot.ts';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=60, s-maxage=120',
};

function getEnv(): Record<string, string | undefined> {
  return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
}

function createPgPool(env: Record<string, string | undefined>): Pool | null {
  if (env.DATABASE_URL) {
    return new Pool({
      connectionString: env.DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 8000,
    });
  }
  if (env.SQL_HOST && env.SQL_USER && env.SQL_DB_NAME) {
    return new Pool({
      host: env.SQL_HOST,
      user: env.SQL_USER,
      password: env.SQL_PASSWORD,
      database: env.SQL_DB_NAME,
      max: 3,
      connectionTimeoutMillis: 8000,
    });
  }
  return null;
}

async function loadFromPostgres(pool: Pool) {
  const [
    settingsRes,
    catsRes,
    itemsRes,
    varsRes,
    extrasRes,
    groupsRes,
    optsRes,
    promosRes,
    zonesRes,
    galleryRes,
    reviewsRes,
  ] = await Promise.all([
    pool.query('SELECT * FROM restaurant_settings WHERE id = 1 LIMIT 1'),
    pool.query('SELECT * FROM categories WHERE is_active = true ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM menu_items WHERE is_available = true ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM product_variants ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM product_extras WHERE is_available = true ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM customization_groups WHERE is_active = true ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM customization_options ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM promotions WHERE is_active = true ORDER BY created_at DESC'),
    pool.query('SELECT * FROM delivery_zones WHERE is_active = true ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM gallery_items WHERE is_active = true ORDER BY sort_order ASC, id ASC'),
    pool.query("SELECT * FROM reviews WHERE status = 'approved' ORDER BY created_at DESC"),
  ]);

  const s = settingsRes.rows[0];
  if (!s) return null;

  const categories = catsRes.rows.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description ?? '',
    imageUrl: c.image_url ?? '',
    sortOrder: c.sort_order ?? 0,
    isActive: Boolean(c.is_active),
  }));
  const activeCatIds = new Set(categories.map((c) => c.id));
  const catNameMap = new Map(categories.map((c) => [c.id, c.name]));

  const varMap = new Map<number, unknown[]>();
  for (const v of varsRes.rows) {
    const list = varMap.get(v.menu_item_id) ?? [];
    list.push({
      id: v.id,
      menuItemId: v.menu_item_id,
      name: v.name,
      priceDelta: Number(v.price_delta ?? 0),
      isDefault: Boolean(v.is_default),
      sortOrder: v.sort_order ?? 0,
    });
    varMap.set(v.menu_item_id, list);
  }

  const extMap = new Map<number, unknown[]>();
  for (const e of extrasRes.rows) {
    const list = extMap.get(e.menu_item_id) ?? [];
    list.push({
      id: e.id,
      menuItemId: e.menu_item_id,
      name: e.name,
      price: Number(e.price ?? 0),
      isAvailable: Boolean(e.is_available),
      sortOrder: e.sort_order ?? 0,
    });
    extMap.set(e.menu_item_id, list);
  }

  const optMap = new Map<number, unknown[]>();
  for (const o of optsRes.rows) {
    const list = optMap.get(o.group_id) ?? [];
    list.push({
      id: o.id,
      groupId: o.group_id,
      name: o.name,
      additionalPrice: Number(o.additional_price ?? 0),
      isDefault: Boolean(o.is_default),
      isAvailable: Boolean(o.is_available),
      sortOrder: o.sort_order ?? 0,
    });
    optMap.set(o.group_id, list);
  }

  const groupMap = new Map<number, unknown[]>();
  for (const g of groupsRes.rows) {
    const list = groupMap.get(g.menu_item_id) ?? [];
    list.push({
      id: g.id,
      menuItemId: g.menu_item_id,
      name: g.name,
      description: g.description ?? '',
      isRequired: Boolean(g.is_required),
      minSelections: g.min_selections ?? 0,
      maxSelections: g.max_selections ?? 1,
      sortOrder: g.sort_order ?? 0,
      isActive: Boolean(g.is_active),
      options: optMap.get(g.id) ?? [],
    });
    groupMap.set(g.menu_item_id, list);
  }

  const now = new Date();
  const promotions = promosRes.rows
    .filter((p) => (!p.starts_at || now >= new Date(p.starts_at)) && (!p.ends_at || now <= new Date(p.ends_at)))
    .map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description ?? '',
      promoType: p.promo_type,
      discountValue: Number(p.discount_value ?? 0),
      minOrderAmount: Number(p.min_order_amount ?? 0),
      categoryId: p.category_id ?? null,
      menuItemId: p.menu_item_id ?? null,
      startsAt: p.starts_at ? new Date(p.starts_at).toISOString() : null,
      endsAt: p.ends_at ? new Date(p.ends_at).toISOString() : null,
      isActive: Boolean(p.is_active),
      bannerEnabled: Boolean(p.banner_enabled),
    }));

  return {
    settings: {
      id: s.id,
      restaurantName: s.restaurant_name,
      tagline: s.tagline ?? '',
      cityCountry: s.city_country ?? '',
      logoUrl: s.logo_url ?? '',
      heroHeadline: s.hero_headline ?? '',
      heroSubheadline: s.hero_subheadline ?? '',
      heroImageUrl: s.hero_image_url ?? '',
      aboutTitle: s.about_title ?? '',
      aboutStory: s.about_story ?? '',
      chefName: s.chef_name ?? '',
      chefBio: s.chef_bio ?? '',
      brandValues: s.brand_values ?? [],
      address: s.address ?? '',
      mapEmbedUrl: s.map_embed_url ?? '',
      phone: s.phone ?? '',
      whatsappNumber: s.whatsapp_number ?? '',
      email: s.email ?? '',
      openingHours: s.opening_hours ?? [],
      holidaySchedule: s.holiday_schedule ?? '',
      socialLinks: s.social_links ?? {},
      footerNote: s.footer_note ?? '',
      seoTitle: s.seo_title ?? '',
      seoDescription: s.seo_description ?? '',
      ogImageUrl: s.og_image_url ?? '',
      pageSeoJson: s.page_seo_json ?? {},
      currencyCode: s.currency_code ?? 'USD',
      currencySymbol: s.currency_symbol ?? '$',
      currencyDisplayEnabled: Boolean(s.currency_display_enabled),
      supportedDisplayCurrencies: s.supported_display_currencies ?? [],
      defaultLanguage: s.default_language ?? 'en',
      availableLanguages: s.available_languages ?? ['en'],
      loyaltyEnabled: Boolean(s.loyalty_enabled),
      pointsPerCurrencyUnit: Number(s.points_per_currency_unit ?? 1),
      pointsRedemptionRate: Number(s.points_redemption_rate ?? 0.05),
      minRedeemPoints: Number(s.min_redeem_points ?? 50),
      taxRatePercent: Number(s.tax_rate_percent ?? 0),
      timezone: s.timezone ?? 'UTC',
      pickupEnabled: Boolean(s.pickup_enabled),
      deliveryEnabled: Boolean(s.delivery_enabled),
      maxGuestsPerSlot: Number(s.max_guests_per_slot ?? 24),
      acceptedPaymentMethods: s.accepted_payment_methods ?? [],
      whatsappOrderTemplate: s.whatsapp_order_template ?? '',
      whatsappReservationTemplate: s.whatsapp_reservation_template ?? '',
      isSampleNoticeVisible: Boolean(s.is_sample_notice_visible),
    },
    categories,
    menuItems: itemsRes.rows
      .filter((m) => activeCatIds.has(m.category_id))
      .map((m) => ({
        id: m.id,
        categoryId: m.category_id,
        categoryName: catNameMap.get(m.category_id) ?? '',
        name: m.name,
        slug: m.slug,
        description: m.description ?? '',
        regularPrice: Number(m.regular_price ?? 0),
        discountedPrice: m.discounted_price !== null ? Number(m.discounted_price) : null,
        imageUrl: m.image_url ?? '',
        dietaryLabels: m.dietary_labels ?? [],
        allergens: m.allergens ?? [],
        isFeatured: Boolean(m.is_featured),
        isPopular: Boolean(m.is_popular),
        isAvailable: Boolean(m.is_available),
        isSoldOut: Boolean(m.is_sold_out),
        trackStock: Boolean(m.track_stock),
        sortOrder: m.sort_order ?? 0,
        isSamplePlaceholder: Boolean(m.is_sample_placeholder),
        variants: varMap.get(m.id) ?? [],
        extras: extMap.get(m.id) ?? [],
        customizationGroups: groupMap.get(m.id) ?? [],
      })),
    promotions,
    deliveryZones: zonesRes.rows.map((z) => ({
      id: z.id,
      name: z.name,
      description: z.description ?? '',
      deliveryFee: Number(z.delivery_fee ?? 0),
      minOrderAmount: Number(z.min_order_amount ?? 0),
      freeDeliveryThreshold: z.free_delivery_threshold !== null ? Number(z.free_delivery_threshold) : null,
      estimatedMinutes: z.estimated_minutes ?? '',
      isActive: Boolean(z.is_active),
      sortOrder: z.sort_order ?? 0,
    })),
    gallery: galleryRes.rows.map((g) => ({
      id: g.id,
      title: g.title,
      caption: g.caption ?? '',
      imageUrl: g.image_url ?? '',
      category: g.category,
      sortOrder: g.sort_order ?? 0,
      isActive: Boolean(g.is_active),
    })),
    reviews: reviewsRes.rows.map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      rating: r.rating,
      comment: r.comment,
      orderNumber: r.order_number ?? '',
      isVerifiedPurchase: Boolean(r.is_verified_purchase),
      status: r.status,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    })),
  };
}

export default async function handler(): Promise<Response> {
  const env = getEnv();
  const pool = createPgPool(env);

  if (pool) {
    try {
      const payload = await loadFromPostgres(pool);
      if (payload) {
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { ...JSON_HEADERS, 'X-Storefront-Source': 'postgres' },
        });
      }
    } catch (error) {
      console.error('Netlify storefront DB query failed, falling back to snapshot:', error);
    } finally {
      await pool.end().catch(() => {});
    }
  }

  return new Response(JSON.stringify(STOREFRONT_SNAPSHOT), {
    status: 200,
    headers: { ...JSON_HEADERS, 'X-Storefront-Source': 'static-snapshot' },
  });
}
