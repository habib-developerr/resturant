import type {
  AdminUserDTO,
  CategoryDTO,
  CouponDTO,
  CustomerDTO,
  DeliveryZoneDTO,
  DiningTableDTO,
  GalleryItemDTO,
  IngredientDTO,
  InventoryLogDTO,
  LoyaltyLedgerEntryDTO,
  MenuItemDTO,
  OrderDTO,
  PromotionDTO,
  ReservationDTO,
  RestaurantSettingsDTO,
  ReviewDTO,
  StaffInviteDTO,
  StorefrontPayload,
} from '../types.ts';

export const DEMO_ADMIN_USER: AdminUserDTO = {
  id: 0,
  uid: 'dev-demo-owner',
  email: 'demo-owner@local.preview',
  displayName: 'Demo Owner',
  photoUrl: '',
  role: 'owner',
  permissions: {
    orders: true,
    menu: true,
    promotions: true,
    reservations: true,
    delivery: true,
    content: true,
    customers: true,
    reviews: true,
    reports: true,
    settings: true,
  },
  isActive: true,
  createdAt: new Date().toISOString(),
};

type DemoState = {
  initialized: boolean;
  settings: RestaurantSettingsDTO | null;
  categories: CategoryDTO[];
  menuItems: MenuItemDTO[];
  promotions: PromotionDTO[];
  coupons: CouponDTO[];
  deliveryZones: DeliveryZoneDTO[];
  gallery: GalleryItemDTO[];
  orders: OrderDTO[];
  reservations: ReservationDTO[];
  customers: CustomerDTO[];
  reviews: ReviewDTO[];
  ingredients: IngredientDTO[];
  logs: InventoryLogDTO[];
  tables: DiningTableDTO[];
  staffUsers: AdminUserDTO[];
  invites: StaffInviteDTO[];
  ledgerByCustomer: Record<number, LoyaltyLedgerEntryDTO[]>;
  nextId: number;
};

const state: DemoState = {
  initialized: false,
  settings: null,
  categories: [],
  menuItems: [],
  promotions: [],
  coupons: [],
  deliveryZones: [],
  gallery: [],
  orders: [],
  reservations: [],
  customers: [],
  reviews: [],
  ingredients: [],
  logs: [],
  tables: [],
  staffUsers: [DEMO_ADMIN_USER],
  invites: [],
  ledgerByCustomer: {},
  nextId: 5000,
};

let demoActive = false;

export function isDemoModeActive(): boolean {
  return Boolean(import.meta.env.DEV && demoActive);
}

export function setDemoModeActive(active: boolean): void {
  demoActive = Boolean(import.meta.env.DEV && active);
}

function isoDaysAgo(days: number, hour = 18): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function genId(): number {
  state.nextId += 1;
  return state.nextId;
}

export function seedAdminDemoFromStorefront(payload: StorefrontPayload): void {
  if (!import.meta.env.DEV || state.initialized) return;
  state.initialized = true;
  state.settings = structuredClone(payload.settings);
  state.categories = structuredClone(payload.categories);
  state.menuItems = structuredClone(payload.menuItems);
  state.promotions = structuredClone(payload.promotions);
  state.deliveryZones = structuredClone(payload.deliveryZones);
  state.gallery = structuredClone(payload.gallery);

  const sampleDish1 = state.menuItems[0];
  const sampleDish2 = state.menuItems[1] ?? state.menuItems[0];
  const sampleDish3 = state.menuItems[2] ?? state.menuItems[0];

  const mkItem = (dish: MenuItemDTO | undefined, idx: number, qty: number) => {
    const unit = dish ? (dish.discountedPrice ?? dish.regularPrice) : 16;
    return {
      id: idx,
      menuItemId: dish?.id ?? idx,
      itemName: dish?.name ?? `House Dish ${idx}`,
      variantName: '',
      extrasJson: [],
      customizationsJson: [],
      quantity: qty,
      unitPrice: unit,
      lineTotal: Number((unit * qty).toFixed(2)),
      specialInstructions: '',
    };
  };

  state.orders = [
    {
      id: 901,
      orderNumber: 'ORD-DEMO-1001',
      customerId: 701,
      customerName: 'Alex Morgan (Demo)',
      customerPhone: '+10005550101',
      customerEmail: '',
      fulfillmentType: 'pickup',
      deliveryZoneId: null,
      deliveryAddress: '',
      deliveryZoneName: '',
      paymentMethod: 'Cash on Pickup',
      subtotal: 42,
      addOnsTotal: 0,
      discountAmount: 0,
      loyaltyDiscount: 0,
      pointsRedeemed: 0,
      pointsEarned: 42,
      taxAmount: 3.36,
      deliveryFee: 0,
      grandTotal: 45.36,
      refundAmount: 0,
      couponCode: '',
      promotionTitle: '',
      specialInstructions: 'Demo sample order for preview',
      status: 'new',
      statusHistoryJson: [{ status: 'new', at: isoDaysAgo(0, 19) }],
      internalNotes: '',
      whatsappOpenedAt: null,
      createdAt: isoDaysAgo(0, 19),
      updatedAt: isoDaysAgo(0, 19),
      items: [mkItem(sampleDish1, 1, 2)],
    },
    {
      id: 902,
      orderNumber: 'ORD-DEMO-1002',
      customerId: 702,
      customerName: 'Jordan Lee (Demo)',
      customerPhone: '+10005550102',
      customerEmail: '',
      fulfillmentType: 'delivery',
      deliveryZoneId: state.deliveryZones[0]?.id ?? null,
      deliveryAddress: '100 Sample Street (Demo)',
      deliveryZoneName: state.deliveryZones[0]?.name ?? 'Central',
      paymentMethod: 'Cash on Delivery',
      subtotal: 58,
      addOnsTotal: 0,
      discountAmount: 0,
      loyaltyDiscount: 0,
      pointsRedeemed: 0,
      pointsEarned: 58,
      taxAmount: 4.64,
      deliveryFee: 4,
      grandTotal: 66.64,
      refundAmount: 0,
      couponCode: '',
      promotionTitle: '',
      specialInstructions: '',
      status: 'preparing',
      statusHistoryJson: [
        { status: 'new', at: isoDaysAgo(0, 18) },
        { status: 'accepted', at: isoDaysAgo(0, 18) },
        { status: 'preparing', at: isoDaysAgo(0, 18) },
      ],
      internalNotes: '',
      whatsappOpenedAt: isoDaysAgo(0, 18),
      createdAt: isoDaysAgo(0, 18),
      updatedAt: isoDaysAgo(0, 18),
      items: [mkItem(sampleDish2, 2, 1), mkItem(sampleDish3, 3, 2)],
    },
    {
      id: 903,
      orderNumber: 'ORD-DEMO-1003',
      customerId: 701,
      customerName: 'Sam Rivera (Demo)',
      customerPhone: '+10005550103',
      customerEmail: '',
      fulfillmentType: 'pickup',
      deliveryZoneId: null,
      deliveryAddress: '',
      deliveryZoneName: '',
      paymentMethod: 'Cash on Pickup',
      subtotal: 34,
      addOnsTotal: 0,
      discountAmount: 0,
      loyaltyDiscount: 0,
      pointsRedeemed: 0,
      pointsEarned: 34,
      taxAmount: 2.72,
      deliveryFee: 0,
      grandTotal: 36.72,
      refundAmount: 0,
      couponCode: '',
      promotionTitle: '',
      specialInstructions: '',
      status: 'completed',
      statusHistoryJson: [
        { status: 'new', at: isoDaysAgo(1, 17) },
        { status: 'completed', at: isoDaysAgo(1, 18) },
      ],
      internalNotes: '',
      whatsappOpenedAt: isoDaysAgo(1, 17),
      createdAt: isoDaysAgo(1, 17),
      updatedAt: isoDaysAgo(1, 18),
      items: [mkItem(sampleDish1, 4, 1)],
    },
  ];

  state.reservations = [
    {
      id: 801,
      reservationCode: 'RES-DEMO-101',
      customerName: 'Taylor Brooks (Demo)',
      customerPhone: '+10005550110',
      customerEmail: '',
      reservationDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      reservationTime: '19:30',
      guestCount: 4,
      specialRequests: 'Window table if available (demo)',
      status: 'pending',
      internalNotes: '',
      createdAt: isoDaysAgo(0, 14),
      updatedAt: isoDaysAgo(0, 14),
    },
    {
      id: 802,
      reservationCode: 'RES-DEMO-102',
      customerName: 'Morgan Ellis (Demo)',
      customerPhone: '+10005550111',
      customerEmail: '',
      reservationDate: new Date(Date.now() + 172800000).toISOString().slice(0, 10),
      reservationTime: '20:00',
      guestCount: 2,
      specialRequests: '',
      status: 'accepted',
      internalNotes: 'Confirmed in demo preview',
      createdAt: isoDaysAgo(1, 12),
      updatedAt: isoDaysAgo(1, 12),
    },
  ];

  state.customers = [
    {
      id: 701,
      name: 'Alex Morgan (Demo)',
      phone: '+10005550101',
      email: 'alex.demo@example.invalid',
      defaultAddress: '12 Sample Lane (Demo)',
      totalOrders: 4,
      totalSpent: 164.5,
      loyaltyPoints: 120,
      notes: '',
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(0, 19),
    },
    {
      id: 702,
      name: 'Jordan Lee (Demo)',
      phone: '+10005550102',
      email: 'jordan.demo@example.invalid',
      defaultAddress: '100 Sample Street (Demo)',
      totalOrders: 2,
      totalSpent: 98.2,
      loyaltyPoints: 65,
      notes: '',
      createdAt: isoDaysAgo(7),
      updatedAt: isoDaysAgo(0, 18),
    },
  ];
  state.ledgerByCustomer = {
    701: [
      {
        id: 1,
        customerId: 701,
        pointsDelta: 42,
        reason: 'Demo order ORD-DEMO-1001',
        orderId: 901,
        createdBy: DEMO_ADMIN_USER.email,
        createdAt: isoDaysAgo(0, 19),
      },
    ],
    702: [],
  };

  state.reviews = [
    {
      id: 601,
      customerName: 'Guest Sample',
      rating: 5,
      comment: 'Sample pending review visible only inside the local development demo panel.',
      orderNumber: 'ORD-DEMO-1003',
      status: 'pending',
      isVerifiedPurchase: true,
      createdAt: isoDaysAgo(0, 16),
    },
  ];

  state.ingredients = [
    {
      id: 401,
      name: 'Artisan Dough Balls (Demo)',
      unit: 'pcs',
      stockQuantity: 42,
      lowStockThreshold: 12,
      costPerUnit: 0.9,
      status: 'in_stock',
      createdAt: isoDaysAgo(5),
      updatedAt: isoDaysAgo(1, 9),
    },
    {
      id: 402,
      name: 'Fresh Mozzarella (Demo)',
      unit: 'kg',
      stockQuantity: 3.5,
      lowStockThreshold: 4,
      costPerUnit: 11.5,
      status: 'low_stock',
      createdAt: isoDaysAgo(5),
      updatedAt: isoDaysAgo(1, 9),
    },
  ];
  state.logs = [
    {
      id: 301,
      ingredientId: 401,
      ingredientName: 'Artisan Dough Balls (Demo)',
      unit: 'pcs',
      changeAmount: 20,
      reason: 'Sample restock entry',
      orderNumber: '',
      createdBy: DEMO_ADMIN_USER.email,
      createdAt: isoDaysAgo(1, 9),
    },
  ];

  state.tables = [
    {
      id: 201,
      tableNumber: '1',
      label: 'Window (Demo)',
      seats: 2,
      qrToken: 'demo-table-1',
      isActive: true,
      createdAt: isoDaysAgo(10),
    },
    {
      id: 202,
      tableNumber: '2',
      label: 'Main Hall (Demo)',
      seats: 4,
      qrToken: 'demo-table-2',
      isActive: true,
      createdAt: isoDaysAgo(10),
    },
  ];

  state.coupons = [
    {
      id: 101,
      code: 'DEMO10',
      description: '10% off sample orders in demo preview',
      discountType: 'percentage',
      discountValue: 10,
      minOrderAmount: 25,
      maxDiscountAmount: 15,
      usageLimit: 100,
      usageCount: 4,
      startsAt: null,
      endsAt: null,
      isActive: true,
    },
  ];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function handleDemoAdminRequest(
  input: string,
  init: RequestInit = {}
): Promise<Response | null> {
  if (!import.meta.env.DEV || !demoActive) return null;
  const url = new URL(input, 'http://localhost');
  const path = url.pathname;
  const method = (init.method || 'GET').toUpperCase();

  if (path === '/api/auth/me') {
    return jsonResponse({ user: DEMO_ADMIN_USER });
  }
  if (!path.startsWith('/api/admin/')) return null;

  const body = parseBody(init);

  // Overview
  if (path === '/api/admin/overview' && method === 'GET') {
    const totalRevenue = state.orders.reduce((s, o) => s + o.grandTotal, 0);
    const completed = state.orders.filter((o) => o.status === 'completed').length;
    const cancelled = state.orders.filter((o) => o.status === 'cancelled').length;
    const pendingOrders = state.orders.filter((o) =>
      ['new', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)
    ).length;
    return jsonResponse({
      stats: {
        totalRevenue,
        grossSales: totalRevenue,
        totalDiscounts: 0,
        totalDeliveryFees: state.orders.reduce((s, o) => s + o.deliveryFee, 0),
        totalTaxes: state.orders.reduce((s, o) => s + o.taxAmount, 0),
        totalRefunds: 0,
        totalOrders: state.orders.length,
        todayOrders: state.orders.filter((o) => o.createdAt.slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
        pendingOrders,
        completedOrders: completed,
        cancelledOrders: cancelled,
        averageOrderValue: state.orders.length ? totalRevenue / state.orders.length : 0,
        pendingReservations: state.reservations.filter((r) => r.status === 'pending').length,
        pendingReviews: state.reviews.filter((r) => r.status === 'pending').length,
      },
      popularProducts: state.menuItems.slice(0, 4).map((m, i) => ({
        name: m.name,
        quantity: 12 - i * 2,
        revenue: Number(((m.discountedPrice ?? m.regularPrice) * (12 - i * 2)).toFixed(2)),
      })),
      recentOrders: state.orders.slice(0, 8),
      salesSeries: [
        { label: 'Mon', revenue: 120, orders: 3 },
        { label: 'Tue', revenue: 185, orders: 5 },
        { label: 'Wed', revenue: 148, orders: 4 },
        { label: 'Today', revenue: Number(totalRevenue.toFixed(2)), orders: state.orders.length },
      ],
    });
  }

  // Orders
  if (path === '/api/admin/orders' && method === 'GET') {
    const status = url.searchParams.get('status') || 'all';
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const filtered = state.orders.filter((o) => {
      if (status !== 'all' && o.status !== status) return false;
      if (search && !`${o.orderNumber} ${o.customerName} ${o.customerPhone}`.toLowerCase().includes(search)) {
        return false;
      }
      return true;
    });
    return jsonResponse({ orders: filtered, total: filtered.length });
  }
  const ordMatch = path.match(/^\/api\/admin\/orders\/(\d+)$/);
  if (ordMatch && method === 'PATCH') {
    const id = Number(ordMatch[1]);
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx < 0) return jsonResponse({ error: 'Order not found' }, 404);
    const updated = { ...state.orders[idx] };
    if (typeof body.status === 'string') {
      updated.status = body.status as OrderDTO['status'];
      updated.statusHistoryJson = [...(updated.statusHistoryJson ?? []), { status: body.status, at: new Date().toISOString() }];
    }
    if (typeof body.internalNotes === 'string') updated.internalNotes = body.internalNotes;
    if (typeof body.refundAmount === 'number') updated.refundAmount = body.refundAmount;
    updated.updatedAt = new Date().toISOString();
    state.orders[idx] = updated;
    return jsonResponse({ order: updated });
  }

  // Menu
  if (path === '/api/admin/menu-items' && method === 'GET') {
    return jsonResponse({ categories: state.categories, menuItems: state.menuItems });
  }
  const soldOutMatch = path.match(/^\/api\/admin\/menu-items\/(\d+)\/sold-out$/);
  if (soldOutMatch && method === 'PATCH') {
    const id = Number(soldOutMatch[1]);
    const item = state.menuItems.find((m) => m.id === id);
    if (item) item.isSoldOut = Boolean(body.isSoldOut);
    return jsonResponse({ item });
  }
  if (path === '/api/admin/menu-items' && method === 'POST') {
    const itemName = String(body.name || 'New Dish');
    const newItem: MenuItemDTO = {
      id: genId(),
      categoryId: Number(body.categoryId || state.categories[0]?.id || 1),
      name: itemName,
      slug: itemName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      description: String(body.description || ''),
      imageUrl: String(body.imageUrl || ''),
      regularPrice: Number(body.regularPrice || 0),
      discountedPrice: body.discountedPrice === null || body.discountedPrice === undefined ? null : Number(body.discountedPrice),
      dietaryLabels: Array.isArray(body.dietaryLabels) ? (body.dietaryLabels as string[]) : [],
      allergens: Array.isArray(body.allergens) ? (body.allergens as string[]) : [],
      isFeatured: Boolean(body.isFeatured),
      isPopular: Boolean(body.isPopular),
      isAvailable: body.isAvailable !== false,
      isSoldOut: Boolean(body.isSoldOut),
      trackStock: Boolean(body.trackStock),
      sortOrder: state.menuItems.length + 1,
      isSamplePlaceholder: false,
      variants: [],
      extras: [],
      customizationGroups: [],
      ingredientLinks: [],
    };
    state.menuItems.push(newItem);
    return jsonResponse({ item: newItem }, 201);
  }
  const menuMatch = path.match(/^\/api\/admin\/menu-items\/(\d+)$/);
  if (menuMatch && (method === 'PUT' || method === 'PATCH')) {
    const id = Number(menuMatch[1]);
    const idx = state.menuItems.findIndex((m) => m.id === id);
    if (idx >= 0) state.menuItems[idx] = { ...state.menuItems[idx], ...body };
    return jsonResponse({ item: state.menuItems[idx] });
  }
  if (menuMatch && method === 'DELETE') {
    state.menuItems = state.menuItems.filter((m) => m.id !== Number(menuMatch[1]));
    return jsonResponse({ ok: true });
  }
  if (path === '/api/admin/categories' && method === 'POST') {
    const cat: CategoryDTO = {
      id: genId(),
      name: String(body.name || 'Category'),
      slug: String(body.name || 'category').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: String(body.description || ''),
      imageUrl: String(body.imageUrl || ''),
      sortOrder: state.categories.length + 1,
      isActive: true,
    };
    state.categories.push(cat);
    return jsonResponse({ category: cat }, 201);
  }
  if (path === '/api/admin/menu-items/reorder') {
    return jsonResponse({ ok: true });
  }

  // Inventory
  if (path === '/api/admin/inventory' && method === 'GET') {
    return jsonResponse({
      ingredients: state.ingredients,
      logs: state.logs,
      menuItems: state.menuItems.map((m) => ({
        id: m.id,
        name: m.name,
        isAvailable: m.isAvailable,
        isSoldOut: m.isSoldOut,
        trackStock: Boolean(m.trackStock),
        linkedIngredientCount: m.ingredientLinks?.length ?? 0,
      })),
    });
  }
  if (path === '/api/admin/inventory/ingredients' && method === 'POST') {
    const stockQuantity = Number(body.stockQuantity || 0);
    const lowStockThreshold = Number(body.lowStockThreshold || 5);
    const now = new Date().toISOString();
    const ing: IngredientDTO = {
      id: genId(),
      name: String(body.name || 'Ingredient'),
      unit: (body.unit as IngredientDTO['unit']) || 'pcs',
      stockQuantity,
      lowStockThreshold,
      costPerUnit: Number(body.costPerUnit || 0),
      status: stockQuantity <= 0 ? 'out_of_stock' : stockQuantity <= lowStockThreshold ? 'low_stock' : 'in_stock',
      createdAt: now,
      updatedAt: now,
    };
    state.ingredients.push(ing);
    return jsonResponse({ ingredient: ing }, 201);
  }
  const ingAdj = path.match(/^\/api\/admin\/inventory\/ingredients\/(\d+)\/adjust$/);
  if (ingAdj && method === 'POST') {
    const id = Number(ingAdj[1]);
    const ing = state.ingredients.find((i) => i.id === id);
    if (ing) {
      const delta = Number(body.changeAmount || 0);
      ing.stockQuantity = Math.max(0, Number((ing.stockQuantity + delta).toFixed(2)));
      ing.status = ing.stockQuantity <= 0 ? 'out_of_stock' : ing.stockQuantity <= ing.lowStockThreshold ? 'low_stock' : 'in_stock';
      ing.updatedAt = new Date().toISOString();
      state.logs.unshift({
        id: genId(),
        ingredientId: ing.id,
        ingredientName: ing.name,
        unit: ing.unit,
        changeAmount: delta,
        reason: String(body.reason || 'Demo adjustment'),
        orderNumber: '',
        createdBy: DEMO_ADMIN_USER.email,
        createdAt: new Date().toISOString(),
      });
    }
    return jsonResponse({ ingredient: ing });
  }
  const ingDel = path.match(/^\/api\/admin\/inventory\/ingredients\/(\d+)$/);
  if (ingDel && (method === 'PUT' || method === 'PATCH')) {
    const id = Number(ingDel[1]);
    const idx = state.ingredients.findIndex((i) => i.id === id);
    if (idx >= 0) state.ingredients[idx] = { ...state.ingredients[idx], ...body };
    return jsonResponse({ ingredient: state.ingredients[idx] });
  }
  if (ingDel && method === 'DELETE') {
    state.ingredients = state.ingredients.filter((i) => i.id !== Number(ingDel[1]));
    return jsonResponse({ ok: true });
  }

  // Promotions & Coupons
  if (path === '/api/admin/promotions' && method === 'GET') {
    return jsonResponse({ promotions: state.promotions, coupons: state.coupons });
  }
  if (path === '/api/admin/promotions' && method === 'POST') {
    const p = { id: genId(), ...body } as unknown as PromotionDTO;
    state.promotions.push(p);
    return jsonResponse({ promotion: p }, 201);
  }
  const promoDel = path.match(/^\/api\/admin\/promotions\/(\d+)$/);
  if (promoDel && method === 'DELETE') {
    state.promotions = state.promotions.filter((p) => p.id !== Number(promoDel[1]));
    return jsonResponse({ ok: true });
  }
  if (path === '/api/admin/coupons' && method === 'POST') {
    const c = { id: genId(), usageCount: 0, ...body } as unknown as CouponDTO;
    state.coupons.push(c);
    return jsonResponse({ coupon: c }, 201);
  }
  const couponDel = path.match(/^\/api\/admin\/coupons\/(\d+)$/);
  if (couponDel && method === 'DELETE') {
    state.coupons = state.coupons.filter((c) => c.id !== Number(couponDel[1]));
    return jsonResponse({ ok: true });
  }

  // Reservations
  if (path === '/api/admin/reservations' && method === 'GET') {
    const status = url.searchParams.get('status') || 'all';
    const filtered = state.reservations.filter((r) => status === 'all' || r.status === status);
    return jsonResponse({ reservations: filtered });
  }
  const resvMatch = path.match(/^\/api\/admin\/reservations\/(\d+)$/);
  if (resvMatch && (method === 'PATCH' || method === 'PUT')) {
    const id = Number(resvMatch[1]);
    const idx = state.reservations.findIndex((r) => r.id === id);
    if (idx >= 0) state.reservations[idx] = { ...state.reservations[idx], ...body };
    return jsonResponse({ reservation: state.reservations[idx] });
  }
  if (resvMatch && method === 'DELETE') {
    state.reservations = state.reservations.filter((r) => r.id !== Number(resvMatch[1]));
    return jsonResponse({ ok: true });
  }

  // Tables QR
  if (path === '/api/admin/tables' && method === 'GET') {
    return jsonResponse({ tables: state.tables });
  }
  if (path === '/api/admin/tables' && method === 'POST') {
    const tbl: DiningTableDTO = {
      id: genId(),
      tableNumber: String(body.tableNumber || state.tables.length + 1),
      label: String(body.label || ''),
      seats: Number(body.seats || 4),
      qrToken: `demo-table-${genId()}`,
      isActive: body.isActive !== false,
      createdAt: new Date().toISOString(),
    };
    state.tables.push(tbl);
    return jsonResponse({ table: tbl }, 201);
  }
  const tblRegen = path.match(/^\/api\/admin\/tables\/(\d+)\/regenerate-qr$/);
  if (tblRegen && method === 'POST') {
    const t = state.tables.find((x) => x.id === Number(tblRegen[1]));
    if (t) t.qrToken = `demo-table-${genId()}`;
    return jsonResponse({ table: t });
  }
  const tblMatch = path.match(/^\/api\/admin\/tables\/(\d+)$/);
  if (tblMatch && (method === 'PUT' || method === 'PATCH')) {
    const idx = state.tables.findIndex((x) => x.id === Number(tblMatch[1]));
    if (idx >= 0) state.tables[idx] = { ...state.tables[idx], ...body };
    return jsonResponse({ table: state.tables[idx] });
  }
  if (tblMatch && method === 'DELETE') {
    state.tables = state.tables.filter((x) => x.id !== Number(tblMatch[1]));
    return jsonResponse({ ok: true });
  }

  // Delivery Zones
  if (path === '/api/admin/delivery-zones' && method === 'GET') {
    return jsonResponse({ zones: state.deliveryZones });
  }
  if (path === '/api/admin/delivery-zones' && method === 'POST') {
    const z = { id: genId(), ...body } as unknown as DeliveryZoneDTO;
    state.deliveryZones.push(z);
    return jsonResponse({ zone: z }, 201);
  }
  const zoneDel = path.match(/^\/api\/admin\/delivery-zones\/(\d+)$/);
  if (zoneDel && method === 'DELETE') {
    state.deliveryZones = state.deliveryZones.filter((z) => z.id !== Number(zoneDel[1]));
    return jsonResponse({ ok: true });
  }

  // Customers & Reviews
  if (path === '/api/admin/customers' && method === 'GET') {
    const q = (url.searchParams.get('search') || '').trim().toLowerCase();
    const list = state.customers.filter(
      (c) => !q || `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(q)
    );
    return jsonResponse({ customers: list });
  }
  const custOrders = path.match(/^\/api\/admin\/customers\/(\d+)\/orders$/);
  if (custOrders && method === 'GET') {
    return jsonResponse({ orders: state.orders.slice(0, 2) });
  }
  const custLedger = path.match(/^\/api\/admin\/customers\/(\d+)\/ledger$/);
  if (custLedger && method === 'GET') {
    return jsonResponse({ ledger: state.ledgerByCustomer[Number(custLedger[1])] ?? [] });
  }
  const custPts = path.match(/^\/api\/admin\/customers\/(\d+)\/points$/);
  if (custPts && method === 'POST') {
    const id = Number(custPts[1]);
    const cust = state.customers.find((c) => c.id === id);
    const delta = Math.trunc(Number(body.pointsDelta || 0));
    if (cust) {
      cust.loyaltyPoints = Math.max(0, (cust.loyaltyPoints ?? 0) + delta);
      state.ledgerByCustomer[id] = [
        {
          id: genId(),
          customerId: id,
          pointsDelta: delta,
          reason: String(body.reason || 'Demo adjustment'),
          orderId: null,
          createdBy: DEMO_ADMIN_USER.email,
          createdAt: new Date().toISOString(),
        },
        ...(state.ledgerByCustomer[id] ?? []),
      ];
    }
    return jsonResponse({ customer: cust });
  }
  if (path === '/api/admin/customers/export') {
    return new Response('Name,Phone,Email,Orders,Spent\n', {
      status: 200,
      headers: { 'Content-Type': 'text/csv' },
    });
  }
  if (path === '/api/admin/reviews' && method === 'GET') {
    return jsonResponse({ reviews: state.reviews });
  }
  const revMatch = path.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if (revMatch && method === 'PATCH') {
    const r = state.reviews.find((x) => x.id === Number(revMatch[1]));
    if (r && typeof body.status === 'string') r.status = body.status as ReviewDTO['status'];
    return jsonResponse({ review: r });
  }
  if (revMatch && method === 'DELETE') {
    state.reviews = state.reviews.filter((x) => x.id !== Number(revMatch[1]));
    return jsonResponse({ ok: true });
  }

  // Gallery
  if (path === '/api/admin/gallery' && method === 'GET') {
    return jsonResponse({ gallery: state.gallery });
  }
  if (path === '/api/admin/gallery' && method === 'POST') {
    const g = { id: genId(), sortOrder: state.gallery.length + 1, ...body } as unknown as GalleryItemDTO;
    state.gallery.push(g);
    return jsonResponse({ item: g }, 201);
  }
  const galDel = path.match(/^\/api\/admin\/gallery\/(\d+)$/);
  if (galDel && method === 'DELETE') {
    state.gallery = state.gallery.filter((x) => x.id !== Number(galDel[1]));
    return jsonResponse({ ok: true });
  }

  // Reports
  if (path === '/api/admin/reports' && method === 'GET') {
    const gross = state.orders.reduce((s, o) => s + o.grandTotal, 0);
    return jsonResponse({
      summary: {
        grossSales: gross,
        discounts: 0,
        deliveryCharges: state.orders.reduce((s, o) => s + o.deliveryFee, 0),
        taxes: state.orders.reduce((s, o) => s + o.taxAmount, 0),
        refunds: 0,
        netRevenue: gross,
        totalOrders: state.orders.length,
        cancelledOrders: 0,
        cancellationRate: 0,
      },
      series: [
        { label: 'Day 1', grossSales: 120, netRevenue: 120, orders: 3 },
        { label: 'Day 2', grossSales: 185, netRevenue: 185, orders: 5 },
        { label: 'Today', grossSales: Number(gross.toFixed(2)), netRevenue: Number(gross.toFixed(2)), orders: state.orders.length },
      ],
      bestSellingProducts: state.menuItems.slice(0, 4).map((m, i) => ({
        name: m.name,
        quantity: 10 - i,
        revenue: Number(((m.discountedPrice ?? m.regularPrice) * (10 - i)).toFixed(2)),
      })),
      categoryPerformance: state.categories.slice(0, 4).map((c, i) => ({
        name: c.name,
        quantity: 14 - i * 2,
        revenue: 160 - i * 25,
      })),
      couponUsage: state.coupons.map((c) => ({
        code: c.code,
        uses: c.usageCount,
        discountTotal: c.usageCount * 5,
      })),
    });
  }

  // Settings & Staff
  if (path === '/api/admin/settings' && method === 'GET') {
    return jsonResponse({ settings: state.settings });
  }
  if (path === '/api/admin/settings' && (method === 'PUT' || method === 'PATCH')) {
    if (state.settings) {
      state.settings = { ...state.settings, ...body } as RestaurantSettingsDTO;
    }
    return jsonResponse({ settings: state.settings });
  }
  if (path === '/api/admin/staff' && method === 'GET') {
    return jsonResponse({ users: state.staffUsers, invites: state.invites });
  }
  if (path === '/api/admin/staff/invite' && method === 'POST') {
    const inv: StaffInviteDTO = {
      id: genId(),
      email: String(body.email || 'staff@example.invalid'),
      role: body.role === 'owner' ? 'owner' : 'staff',
      permissions: (body.permissions as StaffInviteDTO['permissions']) || DEMO_ADMIN_USER.permissions,
      invitedBy: DEMO_ADMIN_USER.email,
      createdAt: new Date().toISOString(),
    };
    state.invites.push(inv);
    return jsonResponse({ invite: inv }, 201);
  }
  const invDel = path.match(/^\/api\/admin\/staff\/invite\/(\d+)$/);
  if (invDel && method === 'DELETE') {
    state.invites = state.invites.filter((i) => i.id !== Number(invDel[1]));
    return jsonResponse({ ok: true });
  }

  if (path === '/api/admin/media' && method === 'POST') {
    return jsonResponse({ url: String(body.dataBase64 || '') });
  }

  return jsonResponse({ ok: true });
}
