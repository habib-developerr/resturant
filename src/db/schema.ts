import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export type StaffPermissions = {
  orders: boolean;
  menu: boolean;
  promotions: boolean;
  reservations: boolean;
  delivery: boolean;
  content: boolean;
  customers: boolean;
  reviews: boolean;
  reports: boolean;
  settings: boolean;
};

export type OpeningHourEntry = {
  day: string;
  open: string;
  close: string;
  closed: boolean;
};

export type SocialLinks = {
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  tripadvisor?: string;
};

export type BrandValue = {
  title: string;
  description: string;
};

export type OrderExtraItem = {
  id?: number;
  name: string;
  price: number;
};

export type OrderCustomizationItem = {
  groupId?: number;
  groupName: string;
  optionId?: number;
  optionName: string;
  price: number;
};

export type DisplayCurrencyEntry = {
  code: string;
  symbol: string;
  label: string;
  rateFromBase: number;
};

export type PageSeoEntry = {
  title: string;
  description: string;
};

export type PageSeoMap = {
  menu?: PageSeoEntry;
  story?: PageSeoEntry;
  gallery?: PageSeoEntry;
  reserve?: PageSeoEntry;
  contact?: PageSeoEntry;
  track?: PageSeoEntry;
};

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').default(''),
  phone: text('phone').default(''),
  defaultAddress: text('default_address').default(''),
  photoUrl: text('photo_url').default(''),
  role: text('role').notNull().default('customer'), // 'owner' | 'staff' | 'customer'
  permissions: jsonb('permissions').$type<StaffPermissions>().notNull().default({
    orders: false,
    menu: false,
    promotions: false,
    reservations: false,
    delivery: false,
    content: false,
    customers: false,
    reviews: false,
    reports: false,
    settings: false,
  }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const staffInvites = pgTable('staff_invites', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  role: text('role').notNull().default('staff'), // 'owner' | 'staff'
  permissions: jsonb('permissions').$type<StaffPermissions>().notNull(),
  invitedBy: text('invited_by').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').default(''),
  imageUrl: text('image_url').default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const menuItems = pgTable('menu_items', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  regularPrice: numeric('regular_price', { precision: 10, scale: 2 }).notNull(),
  discountedPrice: numeric('discounted_price', { precision: 10, scale: 2 }),
  imageUrl: text('image_url').default(''),
  dietaryLabels: jsonb('dietary_labels').$type<string[]>().notNull().default([]),
  allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
  isFeatured: boolean('is_featured').notNull().default(false),
  isPopular: boolean('is_popular').notNull().default(false),
  isAvailable: boolean('is_available').notNull().default(true),
  isSoldOut: boolean('is_sold_out').notNull().default(false),
  trackStock: boolean('track_stock').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  isSamplePlaceholder: boolean('is_sample_placeholder').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  menuItemId: integer('menu_item_id')
    .references(() => menuItems.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  priceDelta: numeric('price_delta', { precision: 10, scale: 2 }).notNull().default('0'),
  isDefault: boolean('is_default').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const productExtras = pgTable('product_extras', {
  id: serial('id').primaryKey(),
  menuItemId: integer('menu_item_id')
    .references(() => menuItems.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  price: numeric('price', { precision: 10, scale: 2 }).notNull().default('0'),
  isAvailable: boolean('is_available').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const customizationGroups = pgTable('customization_groups', {
  id: serial('id').primaryKey(),
  menuItemId: integer('menu_item_id')
    .references(() => menuItems.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').default(''),
  isRequired: boolean('is_required').notNull().default(false),
  minSelections: integer('min_selections').notNull().default(0),
  maxSelections: integer('max_selections').notNull().default(1),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
});

export const customizationOptions = pgTable('customization_options', {
  id: serial('id').primaryKey(),
  groupId: integer('group_id')
    .references(() => customizationGroups.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  additionalPrice: numeric('additional_price', { precision: 10, scale: 2 }).notNull().default('0'),
  isDefault: boolean('is_default').notNull().default(false),
  isAvailable: boolean('is_available').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const ingredients = pgTable('ingredients', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  unit: text('unit').notNull().default('g'), // g | kg | pcs | ml | L
  stockQuantity: numeric('stock_quantity', { precision: 10, scale: 2 }).notNull().default('0'),
  lowStockThreshold: numeric('low_stock_threshold', { precision: 10, scale: 2 }).notNull().default('10'),
  costPerUnit: numeric('cost_per_unit', { precision: 10, scale: 2 }).notNull().default('0'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const menuItemIngredients = pgTable('menu_item_ingredients', {
  id: serial('id').primaryKey(),
  menuItemId: integer('menu_item_id')
    .references(() => menuItems.id, { onDelete: 'cascade' })
    .notNull(),
  ingredientId: integer('ingredient_id')
    .references(() => ingredients.id, { onDelete: 'cascade' })
    .notNull(),
  quantityRequired: numeric('quantity_required', { precision: 10, scale: 2 }).notNull().default('1'),
});

export const inventoryLogs = pgTable('inventory_logs', {
  id: serial('id').primaryKey(),
  ingredientId: integer('ingredient_id')
    .references(() => ingredients.id, { onDelete: 'cascade' })
    .notNull(),
  changeAmount: numeric('change_amount', { precision: 10, scale: 2 }).notNull(),
  reason: text('reason').notNull().default('Manual adjustment'),
  orderNumber: text('order_number').default(''),
  createdBy: text('created_by').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const diningTables = pgTable('dining_tables', {
  id: serial('id').primaryKey(),
  tableNumber: text('table_number').notNull().unique(),
  label: text('label').default(''),
  qrToken: text('qr_token').notNull().unique(),
  seats: integer('seats').notNull().default(4),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const promotions = pgTable('promotions', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').default(''),
  promoType: text('promo_type').notNull().default('percentage'), // 'percentage' | 'fixed' | 'bogo' | 'happy_hour'
  discountValue: numeric('discount_value', { precision: 10, scale: 2 }).notNull().default('0'),
  minOrderAmount: numeric('min_order_amount', { precision: 10, scale: 2 }).notNull().default('0'),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  menuItemId: integer('menu_item_id').references(() => menuItems.id, { onDelete: 'set null' }),
  startsAt: timestamp('starts_at'),
  endsAt: timestamp('ends_at'),
  isActive: boolean('is_active').notNull().default(true),
  bannerEnabled: boolean('banner_enabled').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').default(''),
  discountType: text('discount_type').notNull().default('percentage'), // 'percentage' | 'fixed'
  discountValue: numeric('discount_value', { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric('min_order_amount', { precision: 10, scale: 2 }).notNull().default('0'),
  maxDiscountAmount: numeric('max_discount_amount', { precision: 10, scale: 2 }),
  usageLimit: integer('usage_limit'),
  usageCount: integer('usage_count').notNull().default(0),
  startsAt: timestamp('starts_at'),
  endsAt: timestamp('ends_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deliveryZones = pgTable('delivery_zones', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').default(''),
  deliveryFee: numeric('delivery_fee', { precision: 10, scale: 2 }).notNull().default('0'),
  minOrderAmount: numeric('min_order_amount', { precision: 10, scale: 2 }).notNull().default('0'),
  freeDeliveryThreshold: numeric('free_delivery_threshold', { precision: 10, scale: 2 }),
  estimatedMinutes: text('estimated_minutes').default('30–45 min'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  email: text('email').default(''),
  userUid: text('user_uid').default(''),
  defaultAddress: text('default_address').default(''),
  totalOrders: integer('total_orders').notNull().default(0),
  totalSpent: numeric('total_spent', { precision: 12, scale: 2 }).notNull().default('0'),
  loyaltyPoints: integer('loyalty_points').notNull().default(0),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const customerFavorites = pgTable('customer_favorites', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  menuItemId: integer('menu_item_id')
    .references(() => menuItems.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  userUid: text('user_uid').default(''),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  customerEmail: text('customer_email').default(''),
  fulfillmentType: text('fulfillment_type').notNull().default('pickup'), // 'pickup' | 'delivery' | 'dine_in'
  tableId: integer('table_id').references(() => diningTables.id, { onDelete: 'set null' }),
  tableNumber: text('table_number').default(''),
  deliveryZoneId: integer('delivery_zone_id').references(() => deliveryZones.id, { onDelete: 'set null' }),
  deliveryZoneName: text('delivery_zone_name').default(''),
  deliveryAddress: text('delivery_address').default(''),
  paymentMethod: text('payment_method').notNull().default('Cash on Pickup'),
  status: text('status').notNull().default('new'), // new | accepted | preparing | ready_for_pickup | out_for_delivery | completed | cancelled
  couponCode: text('coupon_code').default(''),
  promotionTitle: text('promotion_title').default(''),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
  addOnsTotal: numeric('add_ons_total', { precision: 12, scale: 2 }).notNull().default('0'),
  discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  loyaltyDiscount: numeric('loyalty_discount', { precision: 12, scale: 2 }).notNull().default('0'),
  pointsRedeemed: integer('points_redeemed').notNull().default(0),
  pointsEarned: integer('points_earned').notNull().default(0),
  taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  deliveryFee: numeric('delivery_fee', { precision: 12, scale: 2 }).notNull().default('0'),
  refundAmount: numeric('refund_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  grandTotal: numeric('grand_total', { precision: 12, scale: 2 }).notNull(),
  specialInstructions: text('special_instructions').default(''),
  internalNotes: text('internal_notes').default(''),
  whatsappOpenedAt: timestamp('whatsapp_opened_at'),
  statusHistoryJson: jsonb('status_history_json')
    .$type<{ status: string; at: string }[]>()
    .notNull()
    .default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const loyaltyPointsLedger = pgTable('loyalty_points_ledger', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  pointsDelta: integer('points_delta').notNull(),
  reason: text('reason').notNull(),
  createdBy: text('created_by').default('system'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  menuItemId: integer('menu_item_id').references(() => menuItems.id, { onDelete: 'set null' }),
  itemName: text('item_name').notNull(),
  variantName: text('variant_name').default(''),
  extrasJson: jsonb('extras_json').$type<OrderExtraItem[]>().notNull().default([]),
  customizationsJson: jsonb('customizations_json').$type<OrderCustomizationItem[]>().notNull().default([]),
  quantity: integer('quantity').notNull(),
  unitPrice: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
  lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
  specialInstructions: text('special_instructions').default(''),
});

export const reservations = pgTable('reservations', {
  id: serial('id').primaryKey(),
  reservationCode: text('reservation_code').notNull().unique(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  customerEmail: text('customer_email').default(''),
  reservationDate: text('reservation_date').notNull(), // YYYY-MM-DD
  reservationTime: text('reservation_time').notNull(), // HH:MM
  guestCount: integer('guest_count').notNull(),
  specialRequests: text('special_requests').default(''),
  status: text('status').notNull().default('pending'), // pending | accepted | rejected | cancelled | completed
  internalNotes: text('internal_notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  customerName: text('customer_name').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  orderNumber: text('order_number').default(''),
  isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
  status: text('status').notNull().default('pending'), // pending | approved | hidden
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const galleryItems = pgTable('gallery_items', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  caption: text('caption').default(''),
  imageUrl: text('image_url').notNull(),
  category: text('category').notNull().default('food'), // food | interior | atmosphere
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const restaurantSettings = pgTable('restaurant_settings', {
  id: integer('id').primaryKey().default(1),
  restaurantName: text('restaurant_name').notNull().default('Atelier Hearth'),
  tagline: text('tagline').default('Wood-fired seasonal kitchen & gathering table'),
  cityCountry: text('city_country').default('[CITY, COUNTRY]'),
  logoUrl: text('logo_url').default(''),
  heroHeadline: text('hero_headline').default('Wood-fired dining, crafted to order'),
  heroSubheadline: text('hero_subheadline').default(
    'Browse our seasonal menu, customize your meal, and send orders or table requests directly through WhatsApp.'
  ),
  heroImageUrl: text('hero_image_url').default(''),
  aboutTitle: text('about_title').default('Built around the hearth and the table'),
  aboutStory: text('about_story').default(
    'Replace this placeholder story inside the Admin Dashboard with your restaurant history, sourcing philosophy, and culinary background.'
  ),
  chefName: text('chef_name').default('[Chef Name Placeholder]'),
  chefBio: text('chef_bio').default(
    'Add your chef introduction and culinary training here via Content Management in the Admin Dashboard.'
  ),
  brandValues: jsonb('brand_values').$type<BrandValue[]>().notNull().default([]),
  address: text('address').default('[Street Address, City, Postal Code — Update in Admin]'),
  mapEmbedUrl: text('map_embed_url').default(''),
  phone: text('phone').default(''),
  whatsappNumber: text('whatsapp_number').default(''),
  email: text('email').default(''),
  openingHours: jsonb('opening_hours').$type<OpeningHourEntry[]>().notNull().default([]),
  holidaySchedule: text('holiday_schedule').default(''),
  socialLinks: jsonb('social_links').$type<SocialLinks>().notNull().default({}),
  footerNote: text('footer_note').default('Orders and reservations are confirmed directly by our restaurant team.'),
  seoTitle: text('seo_title').default('Atelier Hearth — Restaurant, Menu & WhatsApp Ordering'),
  seoDescription: text('seo_description').default(
    'Explore our menu, customize dishes, order via WhatsApp for pickup or delivery, and request table reservations.'
  ),
  ogImageUrl: text('og_image_url').default(''),
  pageSeoJson: jsonb('page_seo_json').$type<PageSeoMap>().notNull().default({}),
  currencyCode: text('currency_code').notNull().default('USD'),
  currencySymbol: text('currency_symbol').notNull().default('$'),
  currencyDisplayEnabled: boolean('currency_display_enabled').notNull().default(true),
  supportedDisplayCurrencies: jsonb('supported_display_currencies')
    .$type<DisplayCurrencyEntry[]>()
    .notNull()
    .default([
      { code: 'USD', symbol: '$', label: 'US Dollar', rateFromBase: 1 },
      { code: 'EUR', symbol: '€', label: 'Euro', rateFromBase: 0.92 },
      { code: 'GBP', symbol: '£', label: 'British Pound', rateFromBase: 0.79 },
    ]),
  defaultLanguage: text('default_language').notNull().default('en'),
  availableLanguages: jsonb('available_languages')
    .$type<string[]>()
    .notNull()
    .default(['en', 'es', 'fr', 'ar']),
  loyaltyEnabled: boolean('loyalty_enabled').notNull().default(true),
  pointsPerCurrencyUnit: numeric('points_per_currency_unit', { precision: 10, scale: 2 }).notNull().default('1.00'),
  pointsRedemptionRate: numeric('points_redemption_rate', { precision: 10, scale: 4 }).notNull().default('0.0500'),
  minRedeemPoints: integer('min_redeem_points').notNull().default(50),
  taxRatePercent: numeric('tax_rate_percent', { precision: 5, scale: 2 }).notNull().default('0'),
  timezone: text('timezone').notNull().default('UTC'),
  pickupEnabled: boolean('pickup_enabled').notNull().default(true),
  deliveryEnabled: boolean('delivery_enabled').notNull().default(true),
  maxGuestsPerSlot: integer('max_guests_per_slot').notNull().default(24),
  acceptedPaymentMethods: jsonb('accepted_payment_methods').$type<string[]>().notNull().default([
    'Cash on Delivery',
    'Cash on Pickup',
  ]),
  whatsappOrderTemplate: text('whatsapp_order_template').default(
    'Hello! I would like to place an order.\n\nRestaurant: {{restaurant_name}}\nOrder ID: {{order_number}}\n\nCustomer Name: {{customer_name}}\nPhone: {{customer_phone}}\n\nMy Order:\n\n{{items_list}}\n\nTotal Items: {{total_items}}\n{{pricing_summary}}Order Total: {{grand_total}}\n\nOrder Type: {{fulfillment_type}}\n{{address_line}}Payment: {{payment_method}}\n{{notes_line}}\nPlease confirm my order. Thank you!'
  ),
  whatsappReservationTemplate: text('whatsapp_reservation_template').default(
    'Hello {{restaurant_name}},\n\nI would like to request a table reservation:\n*Request ID:* {{reservation_code}}\n*Name:* {{customer_name}}\n*Phone:* {{customer_phone}}\n*Date:* {{date}}\n*Time:* {{time}}\n*Guests:* {{guest_count}}\n{{requests_line}}\nPlease confirm availability.'
  ),
  isSampleNoticeVisible: boolean('is_sample_notice_visible').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const mediaAssets = pgTable('media_assets', {
  id: serial('id').primaryKey(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
