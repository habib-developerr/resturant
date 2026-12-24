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

export type CategoryDTO = {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
};

export type VariantDTO = {
  id?: number;
  menuItemId?: number;
  name: string;
  priceDelta: number;
  isDefault: boolean;
  sortOrder?: number;
};

export type ExtraDTO = {
  id?: number;
  menuItemId?: number;
  name: string;
  price: number;
  isAvailable: boolean;
  sortOrder?: number;
};

export type CustomizationOptionDTO = {
  id?: number;
  groupId?: number;
  name: string;
  additionalPrice: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder?: number;
};

export type CustomizationGroupDTO = {
  id?: number;
  menuItemId?: number;
  name: string;
  description: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  sortOrder?: number;
  isActive: boolean;
  options: CustomizationOptionDTO[];
};

export type IngredientLinkDTO = {
  id?: number;
  menuItemId?: number;
  ingredientId: number;
  ingredientName?: string;
  unit?: string;
  quantityRequired: number;
  stockQuantity?: number;
};

export type IngredientDTO = {
  id: number;
  name: string;
  unit: string;
  stockQuantity: number;
  lowStockThreshold: number;
  costPerUnit: number;
  status?: 'in_stock' | 'low_stock' | 'out_of_stock';
  createdAt?: string;
  updatedAt?: string;
};

export type InventoryLogDTO = {
  id: number;
  ingredientId: number;
  ingredientName?: string;
  unit?: string;
  changeAmount: number;
  reason: string;
  orderNumber: string;
  createdBy: string;
  createdAt: string;
};

export type DiningTableDTO = {
  id: number;
  tableNumber: string;
  label: string;
  qrToken: string;
  seats: number;
  isActive: boolean;
  createdAt?: string;
};

export type MenuItemDTO = {
  id: number;
  categoryId: number;
  categoryName?: string;
  name: string;
  slug: string;
  description: string;
  regularPrice: number;
  discountedPrice: number | null;
  imageUrl: string;
  dietaryLabels: string[];
  allergens: string[];
  isFeatured: boolean;
  isPopular: boolean;
  isAvailable: boolean;
  isSoldOut?: boolean;
  trackStock?: boolean;
  sortOrder: number;
  isSamplePlaceholder: boolean;
  variants: VariantDTO[];
  extras: ExtraDTO[];
  customizationGroups?: CustomizationGroupDTO[];
  ingredientLinks?: IngredientLinkDTO[];
};

export type PromotionDTO = {
  id: number;
  title: string;
  description: string;
  promoType: 'percentage' | 'fixed' | 'bogo' | 'happy_hour';
  discountValue: number;
  minOrderAmount: number;
  categoryId: number | null;
  menuItemId: number | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  bannerEnabled: boolean;
  isExpired?: boolean;
};

export type CouponDTO = {
  id: number;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  isExpired?: boolean;
};

export type DeliveryZoneDTO = {
  id: number;
  name: string;
  description: string;
  deliveryFee: number;
  minOrderAmount: number;
  freeDeliveryThreshold: number | null;
  estimatedMinutes: string;
  isActive: boolean;
  sortOrder: number;
};

export type GalleryItemDTO = {
  id: number;
  title: string;
  caption: string;
  imageUrl: string;
  category: 'food' | 'interior' | 'atmosphere';
  sortOrder: number;
  isActive: boolean;
};

export type ReviewDTO = {
  id: number;
  customerName: string;
  rating: number;
  comment: string;
  orderNumber: string;
  isVerifiedPurchase: boolean;
  status: 'pending' | 'approved' | 'hidden';
  createdAt: string;
};

export type RestaurantSettingsDTO = {
  id: number;
  restaurantName: string;
  tagline: string;
  cityCountry: string;
  logoUrl: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroImageUrl: string;
  aboutTitle: string;
  aboutStory: string;
  chefName: string;
  chefBio: string;
  brandValues: BrandValue[];
  address: string;
  mapEmbedUrl: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  openingHours: OpeningHourEntry[];
  holidaySchedule: string;
  socialLinks: SocialLinks;
  footerNote: string;
  seoTitle: string;
  seoDescription: string;
  ogImageUrl?: string;
  pageSeoJson?: PageSeoMap;
  currencyCode: string;
  currencySymbol: string;
  currencyDisplayEnabled?: boolean;
  supportedDisplayCurrencies?: DisplayCurrencyEntry[];
  defaultLanguage?: string;
  availableLanguages?: string[];
  loyaltyEnabled?: boolean;
  pointsPerCurrencyUnit?: number;
  pointsRedemptionRate?: number;
  minRedeemPoints?: number;
  taxRatePercent: number;
  timezone: string;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  maxGuestsPerSlot: number;
  acceptedPaymentMethods: string[];
  whatsappOrderTemplate: string;
  whatsappReservationTemplate: string;
  isSampleNoticeVisible: boolean;
};

export type CartCustomization = {
  groupId?: number;
  groupName: string;
  optionId?: number;
  optionName: string;
  price: number;
};

export type CartItem = {
  cartKey: string;
  menuItemId: number;
  name: string;
  imageUrl: string;
  baseUnitPrice: number;
  variantId?: number;
  variantName: string;
  variantDelta: number;
  extras: { id?: number; name: string; price: number }[];
  customizations?: CartCustomization[];
  quantity: number;
  specialInstructions: string;
};

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

export type OrderItemDTO = {
  id: number;
  menuItemId: number | null;
  itemName: string;
  variantName: string;
  extrasJson: { id?: number; name: string; price: number }[];
  customizationsJson?: CartCustomization[];
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  specialInstructions: string;
};

export type OrderDTO = {
  id: number;
  orderNumber: string;
  customerId: number | null;
  userUid?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  fulfillmentType: 'pickup' | 'delivery' | 'dine_in';
  tableId?: number | null;
  tableNumber?: string;
  deliveryZoneId: number | null;
  deliveryZoneName: string;
  deliveryAddress: string;
  paymentMethod: string;
  status: OrderStatus;
  couponCode: string;
  promotionTitle: string;
  subtotal: number;
  addOnsTotal?: number;
  discountAmount: number;
  loyaltyDiscount?: number;
  pointsRedeemed?: number;
  pointsEarned?: number;
  taxAmount: number;
  deliveryFee: number;
  refundAmount: number;
  grandTotal: number;
  specialInstructions: string;
  internalNotes: string;
  whatsappOpenedAt: string | null;
  statusHistoryJson?: { status: string; at: string }[];
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
};

export type TrackedOrderDTO = {
  orderNumber: string;
  fulfillmentType: 'pickup' | 'delivery' | 'dine_in';
  tableNumber: string;
  status: OrderStatus;
  subtotal: number;
  addOnsTotal: number;
  discountAmount: number;
  loyaltyDiscount: number;
  pointsEarned: number;
  taxAmount: number;
  deliveryFee: number;
  grandTotal: number;
  paymentMethod: string;
  specialInstructions: string;
  statusHistoryJson: { status: string; at: string }[];
  createdAt: string;
  updatedAt: string;
  items: {
    itemName: string;
    variantName: string;
    extrasJson: { name: string; price: number }[];
    customizationsJson: CartCustomization[];
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    specialInstructions: string;
  }[];
};

export type ReservationDTO = {
  id: number;
  reservationCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  reservationDate: string;
  reservationTime: string;
  guestCount: number;
  specialRequests: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';
  internalNotes: string;
  createdAt: string;
  updatedAt: string;
};

export type LoyaltyLedgerEntryDTO = {
  id: number;
  customerId: number;
  orderId: number | null;
  pointsDelta: number;
  reason: string;
  createdBy: string;
  createdAt: string;
};

export type CustomerDTO = {
  id: number;
  name: string;
  phone: string;
  email: string;
  userUid?: string;
  defaultAddress: string;
  totalOrders: number;
  totalSpent: number;
  loyaltyPoints?: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminUserDTO = {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  defaultAddress?: string;
  photoUrl: string;
  role: 'owner' | 'staff' | 'customer';
  permissions: StaffPermissions;
  isActive: boolean;
  createdAt: string;
};

export type StaffInviteDTO = {
  id: number;
  email: string;
  role: 'owner' | 'staff';
  permissions: StaffPermissions;
  invitedBy: string;
  createdAt: string;
};

export type CustomerAccountProfileDTO = {
  user: AdminUserDTO;
  loyaltyPoints: number;
  ledger: LoyaltyLedgerEntryDTO[];
  favoriteItemIds: number[];
  orders: OrderDTO[];
};

export type StorefrontPayload = {
  settings: RestaurantSettingsDTO;
  categories: CategoryDTO[];
  menuItems: MenuItemDTO[];
  promotions: PromotionDTO[];
  deliveryZones: DeliveryZoneDTO[];
  gallery: GalleryItemDTO[];
  reviews: ReviewDTO[];
};
