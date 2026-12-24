import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  CartItem,
  CustomerAccountProfileDTO,
  MenuItemDTO,
  RestaurantSettingsDTO,
  StorefrontPayload,
} from '../types.ts';
import { ApiResponseError, fetchJsonSafe } from '../lib/api.ts';
import { formatDisplayMoney, getEffectiveDisplayCurrencies } from '../lib/currency.ts';
import { auth, authFetch } from '../lib/firebase.ts';
import { buildWhatsAppUrl, formatMoney, isSafeHttpUrl } from '../lib/format.ts';
import { isRtlLanguage, LANGUAGE_LABELS, t, type SupportedLang } from '../lib/i18n.ts';
import { CartDrawer, type VerifiedTableInfo } from './CartDrawer.tsx';
import { CustomerAccountModal } from './CustomerAccountModal.tsx';
import { ItemModal } from './ItemModal.tsx';
import { OrderTrackingModal } from './OrderTrackingModal.tsx';
import { ReservationSection } from './ReservationSection.tsx';
import { SafeImage } from './SafeImage.tsx';

type StorefrontViewProps = {
  data: StorefrontPayload;
};

const CART_STORAGE_KEY = 'atelier_hearth_cart_v1';

function isPlaceholderText(val: string | undefined | null): boolean {
  if (!val) return true;
  const s = val.trim();
  if (!s) return true;
  return (
    (s.startsWith('[') && s.endsWith(']')) ||
    /sample placeholder|update in admin|admin dashboard|admin settings/i.test(s)
  );
}

function splitHeadlineAccent(headline: string): { lead: string; accent: string } {
  const clean = (headline || '').trim();
  if (!clean) return { lead: 'Wood-fired cooking,', accent: 'served.' };
  const words = clean.split(/\s+/);
  if (words.length <= 1) return { lead: '', accent: clean };
  const accent = words.pop()!;
  return { lead: words.join(' '), accent };
}

type MenuDishRowProps = {
  item: MenuItemDTO;
  settings: RestaurantSettingsDTO;
  displayCurrency: string;
  lang: SupportedLang;
  isFav: boolean;
  inCartQty: number;
  onSelect: (item: MenuItemDTO, initialQty?: number) => void;
  onQuickAdd: (item: MenuItemDTO, quantity: number) => void;
  onRemoveProduct: (menuItemId: number) => void;
  onToggleFavorite: (menuItemId: number) => void;
};

const MenuDishRow = memo(function MenuDishRow({
  item,
  settings,
  displayCurrency,
  lang,
  isFav,
  inCartQty,
  onSelect,
  onQuickAdd,
  onRemoveProduct,
  onToggleFavorite,
}: MenuDishRowProps) {
  const [qty, setQty] = useState(1);
  const sym = settings.currencySymbol || '$';
  const hasPromoPrice = item.discountedPrice !== null && item.discountedPrice < item.regularPrice;
  const price = hasPromoPrice ? item.discountedPrice! : item.regularPrice;
  const formattedPrice = formatDisplayMoney(price, settings, displayCurrency);
  const hasCustomizations =
    (item.customizationGroups ?? []).some((g) => g.isActive) ||
    item.variants.length > 0 ||
    item.extras.length > 0;
  const metaParts = [item.isPopular ? 'Popular' : '', ...item.dietaryLabels].filter(Boolean);

  const handleAddClick = () => {
    onQuickAdd(item, qty);
    if (!hasCustomizations) {
      setQty(1);
    }
  };

  return (
    <article
      className={`group bg-white border border-[#E2DBD0] rounded-lg p-3.5 sm:p-4 flex items-start gap-4 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#CFC5B6] hover:shadow-sm ${
        item.isSoldOut ? 'opacity-65' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(item, qty)}
        className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 overflow-hidden rounded-md bg-[#EDE6DA] text-left"
        aria-label={`View ${item.name}`}
      >
        <SafeImage
          src={item.imageUrl}
          alt={item.name}
          width={128}
          height={128}
          className={`w-full h-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.04] ${
            item.isSoldOut ? 'grayscale' : ''
          }`}
        />
      </button>

      <div className="min-w-0 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelect(item, qty)}
            className="text-left font-display text-lg sm:text-[19px] font-medium text-[#20201D] hover:text-[#D96B38] transition-colors duration-200 leading-snug"
          >
            {item.name}
          </button>
          <div className="text-right shrink-0">
            <span
              className={`font-mono-tabular text-sm font-medium block ${
                hasPromoPrice ? 'text-[#D96B38]' : 'text-[#20201D]'
              }`}
            >
              {formattedPrice.primary}
            </span>
            {formattedPrice.isEstimate && (
              <span className="font-mono-tabular text-[11px] text-[#7A7469] block">
                {formattedPrice.baseFormatted} {settings.currencyCode}
              </span>
            )}
            {!formattedPrice.isEstimate && hasPromoPrice && (
              <span className="font-mono-tabular text-[11px] text-[#9A9286] line-through block">
                {formatMoney(item.regularPrice, sym)}
              </span>
            )}
          </div>
        </div>

        {(metaParts.length > 0 || item.isSoldOut || inCartQty > 0) && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#7A7469] mt-0.5">
            {item.isSoldOut ? (
              <span className="text-red-800 font-medium">{t(lang, 'soldOut')}</span>
            ) : (
              metaParts.length > 0 && <span>{metaParts.join(' · ')}</span>
            )}
            {inCartQty > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[#D96B38] font-medium">
                <span className="font-mono-tabular">{inCartQty} in order</span>
                <button
                  type="button"
                  onClick={() => onRemoveProduct(item.id)}
                  aria-label={`Remove ${item.name} from order`}
                  className="text-[#9A9286] hover:text-red-700 transition-colors inline-flex items-center"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        )}

        {item.description && (
          <p className="text-xs sm:text-[13px] text-[#5C574E] leading-relaxed line-clamp-2 mt-1.5">
            {item.description}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3 pt-2.5 border-t border-[#EFE9DE]">
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onSelect(item, qty)}
              className="text-[#5C574E] hover:text-[#20201D] underline underline-offset-4 transition-colors duration-200"
            >
              {hasCustomizations ? t(lang, 'customize') : 'Details'}
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
              className="p-1 text-[#7A7469] hover:text-[#D96B38] transition-colors duration-200"
            >
              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-[#D96B38] text-[#D96B38]' : ''}`} />
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {!item.isSoldOut && (
              <div
                className="flex items-center border border-[#DDD5C8] bg-[#F5F0E7]/60 rounded-md overflow-hidden"
                aria-label={`Quantity for ${item.name}`}
              >
                <button
                  type="button"
                  disabled={qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label={`Decrease quantity for ${item.name}`}
                  className="w-8 h-9 flex items-center justify-center text-[#20201D] hover:bg-[#EDE6DA] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-6 text-center text-xs font-mono-tabular font-medium text-[#20201D]">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(99, q + 1))}
                  aria-label={`Increase quantity for ${item.name}`}
                  className="w-8 h-9 flex items-center justify-center text-[#20201D] hover:bg-[#EDE6DA] transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={item.isSoldOut}
              onClick={handleAddClick}
              className="h-9 px-3.5 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] disabled:bg-[#B8B0A4] disabled:cursor-not-allowed text-white text-xs font-medium rounded-md transition-[background-color,transform] duration-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {!item.isSoldOut && <MessageCircle className="w-3.5 h-3.5 shrink-0" />}
              <span>{item.isSoldOut ? t(lang, 'soldOut') : 'Add to Order'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});

type FeaturedDishCardProps = {
  item: MenuItemDTO;
  settings: RestaurantSettingsDTO;
  displayCurrency: string;
  lang: SupportedLang;
  inCartQty: number;
  onSelect: (item: MenuItemDTO, initialQty?: number) => void;
  onQuickAdd: (item: MenuItemDTO, quantity: number) => void;
  onRemoveProduct: (menuItemId: number) => void;
};

const FeaturedDishCard = memo(function FeaturedDishCard({
  item,
  settings,
  displayCurrency,
  lang,
  inCartQty,
  onSelect,
  onQuickAdd,
  onRemoveProduct,
}: FeaturedDishCardProps) {
  const [qty, setQty] = useState(1);
  const sym = settings.currencySymbol || '$';
  const hasPromo = item.discountedPrice !== null && item.discountedPrice < item.regularPrice;
  const displayPrice = hasPromo ? item.discountedPrice! : item.regularPrice;
  const formatted = formatDisplayMoney(displayPrice, settings, displayCurrency);
  const hasCustomizations =
    (item.customizationGroups ?? []).some((g) => g.isActive) ||
    item.variants.length > 0 ||
    item.extras.length > 0;

  const handleAddClick = () => {
    onQuickAdd(item, qty);
    if (!hasCustomizations) {
      setQty(1);
    }
  };

  return (
    <article className="group bg-white border border-[#E2DBD0] rounded-lg p-3 flex flex-col transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#CFC5B6] hover:shadow-sm">
      <button
        type="button"
        onClick={() => onSelect(item, qty)}
        className="aspect-[4/3] w-full overflow-hidden bg-[#EDE6DA] rounded-md mb-4 text-left"
        aria-label={`View ${item.name}`}
      >
        <SafeImage
          src={item.imageUrl}
          alt={item.name}
          width={600}
          height={450}
          className={`w-full h-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.04] ${
            item.isSoldOut ? 'grayscale opacity-70' : ''
          }`}
        />
      </button>

      <div className="px-1 flex-1 flex flex-col">
        <div className="flex items-baseline justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelect(item, qty)}
            className="text-left font-display text-2xl font-normal text-[#20201D] group-hover:text-[#D96B38] transition-colors duration-200 leading-tight"
          >
            {item.name}
          </button>
          <div className="text-right shrink-0">
            <span
              className={`font-mono-tabular text-sm font-medium block ${
                hasPromo ? 'text-[#D96B38]' : 'text-[#20201D]'
              }`}
            >
              {formatted.primary}
            </span>
            {hasPromo && !formatted.isEstimate && (
              <span className="font-mono-tabular text-[11px] text-[#9A9286] line-through block">
                {formatMoney(item.regularPrice, sym)}
              </span>
            )}
          </div>
        </div>

        {item.description && (
          <p className="text-xs sm:text-[13px] text-[#5C574E] leading-relaxed mt-2 line-clamp-2 flex-1">
            {item.description}
          </p>
        )}

        {inCartQty > 0 && (
          <div className="flex items-center gap-2 text-[11px] font-medium text-[#D96B38] mt-2.5">
            <span className="font-mono-tabular">{inCartQty} in order</span>
            <button
              type="button"
              onClick={() => onRemoveProduct(item.id)}
              aria-label={`Remove ${item.name} from order`}
              className="text-[#9A9286] hover:text-red-700 transition-colors inline-flex items-center gap-0.5"
            >
              <Trash2 className="w-3 h-3" />
              <span>Remove</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-[#EFE9DE]">
          {!item.isSoldOut && (
            <div className="flex items-center border border-[#DDD5C8] bg-[#F5F0E7]/60 rounded-md overflow-hidden">
              <button
                type="button"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label={`Decrease quantity for ${item.name}`}
                className="w-8 h-9 flex items-center justify-center text-[#20201D] hover:bg-[#EDE6DA] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="w-7 text-center text-xs font-mono-tabular font-medium text-[#20201D]">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(99, q + 1))}
                aria-label={`Increase quantity for ${item.name}`}
                className="w-8 h-9 flex items-center justify-center text-[#20201D] hover:bg-[#EDE6DA] transition-colors"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={item.isSoldOut}
            onClick={handleAddClick}
            className="flex-1 h-9 px-3.5 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] disabled:bg-[#B8B0A4] disabled:cursor-not-allowed text-white text-xs font-medium rounded-md transition-[background-color,transform] duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {!item.isSoldOut && <MessageCircle className="w-3.5 h-3.5 shrink-0" />}
            <span>{item.isSoldOut ? t(lang, 'soldOut') : 'Add to Order'}</span>
          </button>
        </div>
      </div>
    </article>
  );
});

export function StorefrontView({ data }: StorefrontViewProps) {
  const { settings, categories, menuItems, promotions, deliveryZones, gallery, reviews } = data;
  const sym = settings.currencySymbol || '$';

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<string>('menu');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<string>('all');
  const [selectedDish, setSelectedDish] = useState<MenuItemDTO | null>(null);
  const [selectedDishQty, setSelectedDishQty] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [trackOpen, setTrackOpen] = useState(false);
  const [trackInitOrder, setTrackInitOrder] = useState('');
  const [trackInitPhone, setTrackInitPhone] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const [customerProfile, setCustomerProfile] = useState<CustomerAccountProfileDTO | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(() => Boolean(auth.currentUser));
  const [verifiedTable, setVerifiedTable] = useState<VerifiedTableInfo | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);

  const availableLangs = useMemo(
    () =>
      (settings.availableLanguages && settings.availableLanguages.length > 0
        ? settings.availableLanguages
        : ['en', 'es', 'fr', 'ar']
      ).filter((l): l is SupportedLang => l in LANGUAGE_LABELS),
    [settings.availableLanguages]
  );

  const [lang, setLang] = useState<SupportedLang>(() => {
    try {
      const saved = localStorage.getItem('atelier_lang') as SupportedLang | null;
      if (saved && saved in LANGUAGE_LABELS) return saved;
    } catch {
      // ignore
    }
    const def = settings.defaultLanguage as SupportedLang | undefined;
    return def && def in LANGUAGE_LABELS ? def : 'en';
  });

  const displayCurrencies = useMemo(() => getEffectiveDisplayCurrencies(settings), [settings]);
  const [displayCurrency, setDisplayCurrency] = useState<string>(() => {
    try {
      return localStorage.getItem('atelier_currency') || settings.currencyCode || 'USD';
    } catch {
      return settings.currencyCode || 'USD';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('atelier_lang', lang);
    } catch {
      // ignore
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
    return () => {
      document.documentElement.dir = 'ltr';
    };
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem('atelier_currency', displayCurrency);
    } catch {
      // ignore
    }
  }, [displayCurrency]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tableToken = params.get('table');
    if (!tableToken) return;
    fetchJsonSafe<{ table: { id: number; tableNumber: string; label?: string } }>(
      `/api/tables/verify/${encodeURIComponent(tableToken)}`,
      undefined,
      'This table QR code is inactive.'
    )
      .then((out) => {
        setVerifiedTable({
          id: out.table.id,
          tableNumber: out.table.tableNumber,
          label: out.table.label || '',
          token: tableToken,
        });
      })
      .catch((err) => {
        if (err instanceof ApiResponseError) {
          setTableError(
            err.isBackendUnavailable
              ? 'Table QR verification requires the backend server to be connected.'
              : err.message
          );
        } else {
          setTableError('Unable to verify table QR code.');
        }
      });
  }, []);

  const refreshCustomerProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setCustomerProfile(null);
      return;
    }
    try {
      const res = await authFetch('/api/account/profile');
      if (res.ok) {
        const prof = (await res.json()) as CustomerAccountProfileDTO;
        setCustomerProfile(prof);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((u) => {
      setIsSignedIn(Boolean(u));
      if (u) {
        refreshCustomerProfile();
      } else {
        setCustomerProfile(null);
      }
    });
    return unsub;
  }, [refreshCustomerProfile]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const ids = ['menu', 'story', 'gallery', 'reserve', 'contact'];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) {
          setActiveNav(visible.target.id);
        }
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: [0.05, 0.25] }
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revOrderNo, setRevOrderNo] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revStatus, setRevStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [revSubmitting, setRevSubmitting] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  useEffect(() => {
    const pageTitle = settings.seoTitle || settings.restaurantName;
    const pageDesc = settings.seoDescription || settings.tagline;

    document.title = pageTitle;
    const setMeta = (attr: 'name' | 'property', key: string, value: string) => {
      if (!value) return;
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };
    setMeta('name', 'description', pageDesc);
    setMeta('property', 'og:title', pageTitle);
    setMeta('property', 'og:description', pageDesc);
    if (settings.ogImageUrl || settings.heroImageUrl) {
      const imgUrl = settings.ogImageUrl || settings.heroImageUrl;
      const absImg = imgUrl.startsWith('http') ? imgUrl : `${window.location.origin}${imgUrl}`;
      setMeta('property', 'og:image', absImg);
      setMeta('name', 'twitter:image', absImg);
    }

    let canon = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canon) {
      canon = document.createElement('link');
      canon.rel = 'canonical';
      document.head.appendChild(canon);
    }
    canon.href = `${window.location.origin}${window.location.pathname}`;

    const scriptId = 'restaurant-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    const menuSections = categories.map((cat) => ({
      '@type': 'MenuSection',
      name: cat.name,
      hasMenuItem: menuItems
        .filter((m) => m.categoryId === cat.id)
        .map((m) => ({
          '@type': 'MenuItem',
          name: m.name,
          description: m.description,
          offers: {
            '@type': 'Offer',
            price: Number(m.discountedPrice ?? m.regularPrice).toFixed(2),
            priceCurrency: settings.currencyCode || 'USD',
            availability: m.isSoldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
          },
        })),
    }));

    const schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: settings.restaurantName,
      description: pageDesc,
      url: window.location.origin,
      address: !isPlaceholderText(settings.address)
        ? {
            '@type': 'PostalAddress',
            streetAddress: settings.address,
          }
        : undefined,
      telephone: settings.phone || undefined,
      openingHours: settings.openingHours
        .filter((h) => !h.closed)
        .map((h) => `${h.day.slice(0, 2)} ${h.open}-${h.close}`),
      hasMenu: {
        '@type': 'Menu',
        hasMenuSection: menuSections,
      },
    };
    if (reviews.length > 0) {
      const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
      schema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: Number(avg.toFixed(1)),
        reviewCount: reviews.length,
      };
    }
    script.textContent = JSON.stringify(schema);
  }, [settings, reviews, categories, menuItems]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);

  const handleToggleFavorite = useCallback(
    async (menuItemId: number) => {
      if (!auth.currentUser) {
        setAccountOpen(true);
        showToast('Sign in to save favorites.');
        return;
      }
      try {
        const res = await authFetch('/api/account/favorites/toggle', {
          method: 'POST',
          body: JSON.stringify({ menuItemId }),
        });
        if (res.ok) {
          const out = await res.json();
          setCustomerProfile((prev) =>
            prev ? { ...prev, favoriteItemIds: out.favoriteItemIds } : prev
          );
          showToast(out.isFavorite ? 'Saved to favorites' : 'Removed from favorites');
        }
      } catch {
        showToast('Could not update favorites.');
      }
    },
    [showToast]
  );

  const openDishModal = useCallback((item: MenuItemDTO, initialQty = 1) => {
    setSelectedDishQty(Math.max(1, Math.min(99, initialQty)));
    setSelectedDish(item);
  }, []);

  const handleAddToCart = useCallback(
    (entry: CartItem) => {
      setCart((prev) => {
        const idx = prev.findIndex((c) => c.cartKey === entry.cartKey);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + entry.quantity };
          return copy;
        }
        return [...prev, entry];
      });
      showToast(`${entry.quantity}× ${entry.name} added to order`);
    },
    [showToast]
  );

  const handleQuickAdd = useCallback(
    (item: MenuItemDTO, quantity = 1) => {
      if (item.isSoldOut) {
        showToast(`${item.name} is sold out.`);
        return;
      }
      const safeQty = Math.max(1, Math.min(99, quantity));
      const hasCustomGroups = (item.customizationGroups ?? []).some((g) => g.isActive);
      if (hasCustomGroups || item.variants.length > 0 || item.extras.length > 0) {
        openDishModal(item, safeQty);
        return;
      }
      const base =
        item.discountedPrice !== null && item.discountedPrice < item.regularPrice
          ? item.discountedPrice
          : item.regularPrice;
      handleAddToCart({
        cartKey: `${item.id}:none:::`,
        menuItemId: item.id,
        name: item.name,
        imageUrl: item.imageUrl,
        baseUnitPrice: base,
        variantName: '',
        variantDelta: 0,
        extras: [],
        customizations: [],
        quantity: safeQty,
        specialInstructions: '',
      });
    },
    [handleAddToCart, openDishModal, showToast]
  );

  const handleUpdateQty = useCallback((cartKey: string, delta: number) => {
    setCart((prev) =>
      prev.map((c) =>
        c.cartKey === cartKey ? { ...c, quantity: Math.max(1, Math.min(99, c.quantity + delta)) } : c
      )
    );
  }, []);

  const handleRemoveCart = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  }, []);

  const handleRemoveProduct = useCallback(
    (menuItemId: number) => {
      setCart((prev) => prev.filter((c) => c.menuItemId !== menuItemId));
      showToast('Removed from order');
    },
    [showToast]
  );

  const cartQtyByItemId = useMemo(() => {
    const map = new Map<number, number>();
    for (const entry of cart) {
      map.set(entry.menuItemId, (map.get(entry.menuItemId) ?? 0) + entry.quantity);
    }
    return map;
  }, [cart]);

  const cartCount = useMemo(() => cart.reduce((sum, c) => sum + c.quantity, 0), [cart]);
  const favoriteSet = useMemo(
    () => new Set(customerProfile?.favoriteItemIds ?? []),
    [customerProfile?.favoriteItemIds]
  );

  const dietaryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of menuItems) {
      for (const lbl of item.dietaryLabels) {
        set.add(lbl);
      }
    }
    return [...set].sort();
  }, [menuItems]);

  const featuredItems = useMemo(() => {
    const featured = menuItems.filter((i) => i.isFeatured);
    return featured.length > 0 ? featured.slice(0, 3) : menuItems.slice(0, 3);
  }, [menuItems]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (activeCategory !== 'all' && String(item.categoryId) !== activeCategory) return false;
      if (dietaryFilter !== 'all' && !item.dietaryLabels.includes(dietaryFilter)) return false;
      if (q) {
        const hay = `${item.name} ${item.description} ${item.categoryName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, activeCategory, dietaryFilter, searchQuery]);

  const bannerPromo = promotions.find((p) => p.bannerEnabled);
  const directWhatsAppUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hello ${settings.restaurantName}, I have a question about the menu.`
  );
  const hasRealAddress = !isPlaceholderText(settings.address);
  const hasRealCity = !isPlaceholderText(settings.cityCountry);
  const hasRealStory = !isPlaceholderText(settings.aboutStory);
  const hasRealChef = !isPlaceholderText(settings.chefName);
  const hasRealChefBio = !isPlaceholderText(settings.chefBio);
  const hasRealHoliday = !isPlaceholderText(settings.holidaySchedule);
  const mapsDirectionsUrl = hasRealAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`
    : null;
  const hasSafeMap = Boolean(settings.mapEmbedUrl && isSafeHttpUrl(settings.mapEmbedUrl));

  const heroTitle = splitHeadlineAccent(settings.heroHeadline);
  const insetPhoto = gallery.find((g) => g.imageUrl !== settings.heroImageUrl) ?? null;
  const secondaryNote = settings.brandValues?.[0] ?? null;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevStatus(null);
    setRevSubmitting(true);
    try {
      const out = await fetchJsonSafe<{ message: string }>(
        '/api/reviews',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: revName,
            rating: revRating,
            comment: revComment,
            orderNumber: revOrderNo,
          }),
        },
        'Could not submit review.'
      );
      setRevStatus({ type: 'ok', text: out.message });
      setRevName('');
      setRevRating(5);
      setRevOrderNo('');
      setRevComment('');
    } catch (err) {
      if (err instanceof ApiResponseError) {
        setRevStatus({
          type: 'err',
          text: err.isBackendUnavailable
            ? 'Review submissions require the backend server to be connected.'
            : err.message,
        });
      } else {
        setRevStatus({ type: 'err', text: 'Network error submitting review.' });
      }
    } finally {
      setRevSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E7] text-[#20201D]">
      {/* Slim optional promotional strip */}
      {bannerPromo && !bannerDismissed && (
        <div className="bg-[#20201D] text-[#F5F0E7] text-[11px] tracking-[0.06em] px-10 py-2 text-center relative">
          <span className="truncate block">{bannerPromo.title}</span>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/75 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Minimal Editorial Sticky Navigation (Zero backdrop-blur, zero admin links) */}
      <header className="sticky top-0 z-40 bg-[#F5F0E7] border-b border-[#E2DBD0]">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="font-display text-2xl font-normal tracking-tight text-[#20201D] hover:text-[#D96B38] transition-colors duration-200 whitespace-nowrap shrink-0"
          >
            {settings.restaurantName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[11px] font-medium tracking-[0.14em] uppercase text-[#4F4A42]">
            {[
              { id: 'menu', label: t(lang, 'menu') },
              { id: 'story', label: t(lang, 'story') },
              { id: 'gallery', label: t(lang, 'gallery') },
              { id: 'reserve', label: t(lang, 'reserve') },
            ].map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                className={`nav-link whitespace-nowrap shrink-0 transition-colors duration-200 ${
                  activeNav === link.id ? 'is-active text-[#20201D]' : 'hover:text-[#20201D]'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTrackOpen(true)}
              aria-label={t(lang, 'trackOrder')}
              title={t(lang, 'trackOrder')}
              className="h-9 w-9 flex items-center justify-center rounded-md text-[#4F4A42] hover:bg-[#EDE6DA] hover:text-[#20201D] transition-colors duration-200"
            >
              <Package className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              aria-label={t(lang, 'account')}
              title={t(lang, 'account')}
              className={`h-9 px-2 flex items-center gap-1 rounded-md text-xs font-medium transition-colors duration-200 ${
                isSignedIn
                  ? 'bg-[#FBF1EC] text-[#D96B38]'
                  : 'text-[#4F4A42] hover:bg-[#EDE6DA] hover:text-[#20201D]'
              }`}
            >
              <User className="w-4 h-4" />
              {isSignedIn && customerProfile && settings.loyaltyEnabled && (
                <span className="hidden lg:inline font-mono-tabular">
                  {customerProfile.loyaltyPoints}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="h-9 px-4 bg-[#20201D] hover:bg-[#D96B38] active:scale-[0.98] text-white text-[11px] font-medium tracking-[0.1em] uppercase rounded-full transition-[background-color,transform] duration-200 flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{t(lang, 'cart')}</span>
              {cartCount > 0 && (
                <span className="font-mono-tabular pl-2 border-l border-white/25">{cartCount}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden h-9 w-9 flex items-center justify-center rounded-md text-[#20201D] hover:bg-[#EDE6DA] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-[#E2DBD0] bg-[#F5F0E7] px-5 py-3 flex flex-col text-xs tracking-[0.12em] uppercase font-medium text-[#20201D]">
            {[
              { id: 'menu', label: t(lang, 'menu') },
              { id: 'story', label: t(lang, 'story') },
              { id: 'gallery', label: t(lang, 'gallery') },
              { id: 'reserve', label: t(lang, 'reserve') },
              { id: 'contact', label: t(lang, 'contact') },
            ].map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-[#E2DBD0] last:border-b-0"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* Verified QR Table Notice */}
      {verifiedTable && (
        <div className="bg-[#D96B38] text-white px-5 py-2 text-center text-xs flex items-center justify-center gap-2">
          <QrCode className="w-3.5 h-3.5 shrink-0" />
          <span>
            {t(lang, 'tableLocked')}: <strong>Table {verifiedTable.tableNumber}</strong>
            {verifiedTable.label ? ` · ${verifiedTable.label}` : ''}
          </span>
        </div>
      )}
      {tableError && (
        <div className="bg-amber-50 border-b border-amber-200 px-5 py-2 text-center text-xs text-amber-900">
          {tableError}
        </div>
      )}

      {/* Design Reference No. 2: Modern Minimal Editorial Hero */}
      <section id="top" className="bg-[#F5F0E7] border-b border-[#E2DBD0]">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 pt-5 pb-14 lg:pb-20">
          {/* Micro metadata top line */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-10 lg:mb-14 border-b border-[#E2DBD0] font-mono text-[10px] sm:text-[11px] tracking-[0.14em] uppercase text-[#6B655B]">
            <span>{settings.tagline || settings.restaurantName}</span>
            {hasRealCity && <span>{settings.cityCountry}</span>}
          </div>

          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Editorial Display Headline & Actions */}
            <div className="lg:col-span-6 space-y-8">
              <h1 className="font-display text-[clamp(2.7rem,5vw,4.5rem)] font-normal leading-[1.03] tracking-[-0.02em] text-[#20201D] text-balance">
                {heroTitle.lead && <>{heroTitle.lead} </>}
                <em className="italic text-[#D96B38] font-normal">{heroTitle.accent}</em>
              </h1>

              {/* Two-column editorial micro-notes using existing real copy */}
              <div className="grid sm:grid-cols-2 gap-6 max-w-lg pt-1">
                {settings.heroSubheadline && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#20201D]">
                      — Kitchen
                    </p>
                    <p className="text-[13px] italic text-[#4F4A42] leading-relaxed">
                      {settings.heroSubheadline}
                    </p>
                  </div>
                )}
                {secondaryNote && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#20201D]">
                      — {secondaryNote.title}
                    </p>
                    <p className="text-[13px] italic text-[#4F4A42] leading-relaxed">
                      {secondaryNote.description}
                    </p>
                  </div>
                )}
              </div>

              {/* Primary Terracotta + Secondary Outlined CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#menu"
                  className="h-11 px-6 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] text-white text-xs font-medium tracking-[0.12em] uppercase rounded-md inline-flex items-center gap-2 transition-[background-color,transform] duration-200 whitespace-nowrap"
                >
                  <span>Order Now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="#menu"
                  className="h-11 px-6 bg-white/70 hover:bg-white border border-[#CFC5B6] hover:border-[#20201D] active:scale-[0.98] text-[#20201D] text-xs font-medium tracking-[0.12em] uppercase rounded-md inline-flex items-center gap-2 transition-[background-color,border-color,transform] duration-200 whitespace-nowrap"
                >
                  <span>Explore Menu</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* White-Matted Editorial Food Photography with Overlapping Inset */}
            <div className="lg:col-span-6 relative pb-6 sm:pb-10 lg:pr-6">
              <div className="bg-white border border-[#E2DBD0] p-2.5 sm:p-3 rounded-sm shadow-xs">
                <div className="aspect-[4/5] sm:aspect-[5/4] lg:aspect-[4/5] max-h-[500px] w-full overflow-hidden bg-[#EDE6DA]">
                  <SafeImage
                    src={settings.heroImageUrl}
                    alt={settings.restaurantName}
                    priority
                    width={1440}
                    height={900}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {insetPhoto && (
                <div className="hidden sm:block absolute bottom-0 right-0 w-44 md:w-48 bg-white border border-[#E2DBD0] p-2 rounded-sm shadow-md">
                  <div className="aspect-square overflow-hidden bg-[#EDE6DA]">
                    <SafeImage
                      src={insetPhoto.imageUrl}
                      alt={insetPhoto.title}
                      width={260}
                      height={260}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="font-mono text-[9px] tracking-[0.12em] uppercase text-[#6B655B] mt-2 truncate">
                    {insetPhoto.title}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Dishes — White-Matted Minimal Grid */}
      {featuredItems.length > 0 && (
        <section className="max-w-6xl mx-auto px-5 sm:px-6 py-16 lg:py-24">
          <div className="flex items-end justify-between gap-4 mb-10 pb-4 border-b border-[#E2DBD0]">
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38] mb-1.5">
                — Selected Plates
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#20201D]">
                House Favorites
              </h2>
            </div>
            <a
              href="#menu"
              className="text-xs font-medium tracking-[0.1em] uppercase text-[#20201D] hover:text-[#D96B38] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Full Menu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid md:grid-cols-3 gap-6 lg:gap-7">
            {featuredItems.map((item) => (
              <FeaturedDishCard
                key={item.id}
                item={item}
                settings={settings}
                displayCurrency={displayCurrency}
                lang={lang}
                inCartQty={cartQtyByItemId.get(item.id) ?? 0}
                onSelect={openDishModal}
                onQuickAdd={handleQuickAdd}
                onRemoveProduct={handleRemoveProduct}
              />
            ))}
          </div>
        </section>
      )}

      {/* Active Offers (only when configured) */}
      {promotions.length > 0 && (
        <section className="border-y border-[#E2DBD0] bg-white">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 py-10 grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {promotions.map((promo) => (
              <div key={promo.id} className="space-y-1.5">
                <p className="font-mono text-[11px] tracking-[0.08em] uppercase text-[#D96B38] font-medium">
                  {promo.promoType === 'percentage'
                    ? `${promo.discountValue}% Off`
                    : promo.promoType === 'fixed'
                      ? `${formatMoney(promo.discountValue, sym)} Off`
                      : promo.promoType === 'bogo'
                        ? 'Buy One Get One'
                        : 'Seasonal Offer'}
                  {promo.minOrderAmount > 0 && ` · Min ${formatMoney(promo.minOrderAmount, sym)}`}
                </p>
                <h3 className="font-display text-2xl font-normal text-[#20201D]">{promo.title}</h3>
                {promo.description && (
                  <p className="text-xs text-[#5C574E] leading-relaxed">{promo.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Minimal Editorial Food Menu */}
      <section id="menu" className="max-w-6xl mx-auto px-5 sm:px-6 py-16 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
          <div>
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38] mb-1.5">
              — Direct WhatsApp Ordering
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#20201D]">
              Our Menu
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:flex-none sm:w-60">
              <Search className="w-3.5 h-3.5 text-[#8A8377] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes..."
                aria-label="Search menu dishes"
                className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-[#DDD5C8] rounded-md focus:outline-none focus:border-[#D96B38] transition-colors"
              />
            </div>

            {dietaryOptions.length > 0 && (
              <select
                value={dietaryFilter}
                onChange={(e) => setDietaryFilter(e.target.value)}
                aria-label="Dietary filter"
                className="h-10 px-3 text-xs bg-white border border-[#DDD5C8] rounded-md text-[#20201D] focus:outline-none focus:border-[#D96B38] transition-colors"
              >
                <option value="all">All diets</option>
                {dietaryOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Underline Category Tabs */}
        <div className="flex items-center gap-6 border-b border-[#E2DBD0] overflow-x-auto mb-6">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`pb-3 text-[11px] tracking-[0.12em] uppercase font-medium whitespace-nowrap border-b-2 transition-colors duration-200 -mb-px ${
              activeCategory === 'all'
                ? 'border-[#D96B38] text-[#20201D]'
                : 'border-transparent text-[#7A7469] hover:text-[#20201D]'
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(String(cat.id))}
              className={`pb-3 text-[11px] tracking-[0.12em] uppercase font-medium whitespace-nowrap border-b-2 transition-colors duration-200 -mb-px ${
                activeCategory === String(cat.id)
                  ? 'border-[#D96B38] text-[#20201D]'
                  : 'border-transparent text-[#7A7469] hover:text-[#20201D]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {settings.currencyDisplayEnabled && displayCurrency !== settings.currencyCode && (
          <p className="text-[11px] text-[#7A7469] mb-4">
            {t(lang, 'estimateNote')} <strong>{settings.currencyCode}</strong>.
          </p>
        )}

        {menuItems.length === 0 ? (
          <div className="py-16 px-6 text-center bg-white border border-[#E2DBD0] rounded-lg space-y-2">
            <h3 className="font-display text-2xl text-[#20201D]">Menu coming soon</h3>
            <p className="text-sm text-[#7A7469] max-w-md mx-auto">
              Our menu is currently being updated. Please check back shortly or reach out to us directly.
            </p>
          </div>
        ) : filteredMenu.length === 0 ? (
          <div className="py-16 px-6 text-center bg-white border border-[#E2DBD0] rounded-lg space-y-3">
            <p className="text-sm text-[#7A7469]">No dishes match your current search or filter.</p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setDietaryFilter('all');
                setSearchQuery('');
              }}
              className="h-9 px-4 border border-[#CFC5B6] hover:border-[#20201D] text-xs font-medium text-[#20201D] rounded-md transition-colors"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-4 lg:gap-5">
            {filteredMenu.map((item) => (
              <MenuDishRow
                key={item.id}
                item={item}
                settings={settings}
                displayCurrency={displayCurrency}
                lang={lang}
                isFav={favoriteSet.has(item.id)}
                inCartQty={cartQtyByItemId.get(item.id) ?? 0}
                onSelect={openDishModal}
                onQuickAdd={handleQuickAdd}
                onRemoveProduct={handleRemoveProduct}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        )}
      </section>

      {/* Story Section */}
      <section id="story" className="cv-auto border-t border-[#E2DBD0] bg-white">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6">
            <div className="bg-[#F5F0E7] border border-[#E2DBD0] p-2.5 sm:p-3 rounded-sm">
              <div className="aspect-[4/3] overflow-hidden bg-[#EDE6DA]">
                <SafeImage
                  src={
                    gallery.find((g) => g.category === 'interior')?.imageUrl || settings.heroImageUrl
                  }
                  alt={`${settings.restaurantName} dining room`}
                  width={1100}
                  height={825}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38]">
              — Our Story
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#20201D] leading-[1.1] text-balance">
              {settings.aboutTitle}
            </h2>
            {hasRealStory && (
              <p className="text-sm sm:text-[15px] text-[#4F4A42] leading-relaxed">
                {settings.aboutStory}
              </p>
            )}

            {hasRealChef && (
              <div className="pt-4 border-t border-[#E2DBD0]">
                <p className="text-sm font-medium text-[#20201D]">{settings.chefName}</p>
                {hasRealChefBio && (
                  <p className="text-xs sm:text-sm text-[#5C574E] mt-1 leading-relaxed">
                    {settings.chefBio}
                  </p>
                )}
              </div>
            )}

            {settings.brandValues.length > 0 && (
              <div className="grid sm:grid-cols-3 gap-5 pt-4 border-t border-[#E2DBD0]">
                {settings.brandValues.slice(0, 3).map((val) => (
                  <div key={val.title}>
                    <h3 className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#20201D] mb-1">
                      {val.title}
                    </h3>
                    <p className="text-xs text-[#6B655B] leading-relaxed">{val.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Gallery */}
      {gallery.length > 0 && (
        <section id="gallery" className="cv-auto max-w-6xl mx-auto px-5 sm:px-6 py-16 lg:py-24">
          <div className="mb-10 pb-4 border-b border-[#E2DBD0]">
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38] mb-1.5">
              — From the Table
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#20201D]">
              Gallery
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {gallery.map((g) => (
              <figure
                key={g.id}
                className="group bg-white border border-[#E2DBD0] p-2 rounded-sm transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#EDE6DA]">
                  <SafeImage
                    src={g.imageUrl}
                    alt={g.title}
                    width={600}
                    height={450}
                    className="w-full h-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.04]"
                  />
                </div>
                <figcaption className="font-mono text-[10px] tracking-[0.1em] uppercase text-[#5C574E] mt-2 px-0.5 truncate">
                  {g.title}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Table Reservation Request */}
      <div className="cv-auto">
        <ReservationSection maxGuestsPerSlot={settings.maxGuestsPerSlot} />
      </div>

      {/* Reviews */}
      <section className="cv-auto max-w-6xl mx-auto px-5 sm:px-6 py-16 lg:py-24">
        <div className="flex items-end justify-between gap-4 mb-10 pb-4 border-b border-[#E2DBD0]">
          <div>
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38] mb-1.5">
              — Guest Notes
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#20201D]">
              Reviews
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setReviewFormOpen((v) => !v)}
            className="text-xs font-medium tracking-[0.08em] uppercase text-[#D96B38] hover:text-[#BE592A] transition-colors whitespace-nowrap"
          >
            {reviewFormOpen ? 'Close' : 'Write a review'}
          </button>
        </div>

        {reviewFormOpen && (
          <form
            onSubmit={handleReviewSubmit}
            className="mb-10 p-6 bg-white border border-[#E2DBD0] rounded-lg max-w-xl space-y-4 animate-fade-in"
          >
            {revStatus && (
              <div
                className={`p-3 text-xs rounded-md border ${
                  revStatus.type === 'ok'
                    ? 'bg-[#FBF1EC] border-[#ECC9B8] text-[#9E4117]'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {revStatus.text}
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#4F4A42] mb-1">Name *</label>
                <input
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F5F0E7]/40 border border-[#DDD5C8] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4F4A42] mb-1">
                  Order ID (optional)
                </label>
                <input
                  value={revOrderNo}
                  onChange={(e) => setRevOrderNo(e.target.value.toUpperCase())}
                  placeholder="ORD-..."
                  className="w-full px-3 py-2 text-sm bg-[#F5F0E7]/40 border border-[#DDD5C8] rounded-md font-mono focus:outline-none focus:border-[#D96B38]"
                />
              </div>
            </div>
            <div>
              <span className="block text-xs font-medium text-[#4F4A42] mb-1">Rating</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRevRating(n)}
                    aria-label={`Rate ${n} out of 5`}
                    className="p-1"
                  >
                    <Star
                      className={`w-5 h-5 transition-colors ${
                        n <= revRating ? 'fill-[#D96B38] text-[#D96B38]' : 'text-[#CFC5B6]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4F4A42] mb-1">Review *</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F5F0E7]/40 border border-[#DDD5C8] rounded-md focus:outline-none focus:border-[#D96B38]"
              />
            </div>
            <button
              type="submit"
              disabled={revSubmitting}
              className="h-10 px-5 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] text-white text-xs font-medium rounded-md transition-[background-color,transform] duration-200 disabled:opacity-60"
            >
              {revSubmitting ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        )}

        {reviews.length === 0 ? (
          <p className="text-sm text-[#7A7469]">No published reviews yet.</p>
        ) : (
          <div className="grid md:grid-cols-3 gap-6">
            {reviews.map((rev) => (
              <blockquote
                key={rev.id}
                className="bg-white border border-[#E2DBD0] rounded-lg p-6 space-y-3"
              >
                <div
                  className="flex items-center gap-0.5 text-[#D96B38]"
                  aria-label={`${rev.rating} out of 5 stars`}
                >
                  {Array.from({ length: rev.rating }).map((_, idx) => (
                    <Star key={idx} className="w-3.5 h-3.5 fill-[#D96B38]" />
                  ))}
                </div>
                <p className="text-sm text-[#2A2825] italic leading-relaxed">“{rev.comment}”</p>
                <footer className="font-mono text-[10px] tracking-[0.08em] uppercase text-[#7A7469] pt-2 border-t border-[#EFE9DE]">
                  {rev.customerName}
                  {rev.isVerifiedPurchase && ' · Verified order'}
                </footer>
              </blockquote>
            ))}
          </div>
        )}
      </section>

      {/* Location & Hours */}
      <section id="contact" className="cv-auto border-t border-[#E2DBD0] bg-white">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-start">
          <div className={hasSafeMap ? 'lg:col-span-5 space-y-6' : 'lg:col-span-6 space-y-6'}>
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38] mb-1.5">
                — Visit Us
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#20201D]">
                Hours &amp; Location
              </h2>
            </div>

            <div className="space-y-4 text-sm text-[#4F4A42]">
              {hasRealAddress && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 mt-0.5 text-[#D96B38] shrink-0" />
                  <div>
                    <p className="font-medium text-[#20201D]">{settings.address}</p>
                    {mapsDirectionsUrl && (
                      <a
                        href={mapsDirectionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#D96B38] hover:underline mt-1"
                      >
                        <span>Directions</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {settings.phone && (
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#D96B38] shrink-0" />
                  <a href={`tel:${settings.phone}`} className="hover:text-[#20201D] transition-colors">
                    {settings.phone}
                  </a>
                </div>
              )}

              {directWhatsAppUrl && (
                <div className="pt-1">
                  <a
                    href={directWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-5 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] text-white text-xs font-medium tracking-[0.08em] uppercase rounded-md inline-flex items-center gap-2 transition-[background-color,transform] duration-200"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Message on WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className={hasSafeMap ? 'lg:col-span-7 space-y-6' : 'lg:col-span-6'}>
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] uppercase text-[#7A7469] mb-3">
                <Clock className="w-3.5 h-3.5 text-[#D96B38]" />
                <span>Opening Hours</span>
              </div>
              {settings.openingHours.map((h) => (
                <div
                  key={h.day}
                  className="flex justify-between py-2.5 border-b border-[#EFE9DE] text-xs sm:text-sm"
                >
                  <span className="text-[#20201D] font-medium">{h.day}</span>
                  <span className="font-mono-tabular text-[#5C574E]">
                    {h.closed ? 'Closed' : `${h.open} – ${h.close}`}
                  </span>
                </div>
              ))}
              {hasRealHoliday && (
                <p className="text-xs text-[#7A7469] pt-2">{settings.holidaySchedule}</p>
              )}
            </div>

            {hasSafeMap && (
              <iframe
                title={`${settings.restaurantName} map`}
                src={settings.mapEmbedUrl}
                className="w-full h-[280px] rounded-md border border-[#E2DBD0]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            )}
          </div>
        </div>
      </section>

      {/* Elegant Charcoal Footer — Strictly Zero Admin Links */}
      <footer className="bg-[#20201D] text-[#F5F0E7]/75 py-14 px-5 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between gap-8 pb-8 border-b border-white/10">
          <div className="space-y-2 max-w-sm">
            <p className="font-display text-2xl text-white font-normal">
              {settings.restaurantName}
            </p>
            {settings.tagline && (
              <p className="text-xs text-white/60 leading-relaxed">{settings.tagline}</p>
            )}
            {settings.footerNote && !isPlaceholderText(settings.footerNote) && (
              <p className="text-xs text-white/45 pt-1">{settings.footerNote}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-10 text-xs">
            <div className="space-y-2.5">
              <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-white/90">
                Navigation
              </p>
              <a href="#menu" className="block hover:text-[#D96B38] transition-colors">Menu</a>
              <a href="#story" className="block hover:text-[#D96B38] transition-colors">Story</a>
              <a href="#gallery" className="block hover:text-[#D96B38] transition-colors">Gallery</a>
              <a href="#reserve" className="block hover:text-[#D96B38] transition-colors">Reservations</a>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-white/90">
                Contact
              </p>
              {settings.email && <p>{settings.email}</p>}
              {settings.phone && <p className="font-mono-tabular">{settings.phone}</p>}
              {settings.socialLinks?.instagram && isSafeHttpUrl(settings.socialLinks.instagram) && (
                <a
                  href={settings.socialLinks.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block hover:text-[#D96B38] transition-colors"
                >
                  Instagram
                </a>
              )}
              {settings.socialLinks?.facebook && isSafeHttpUrl(settings.socialLinks.facebook) && (
                <a
                  href={settings.socialLinks.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block hover:text-[#D96B38] transition-colors"
                >
                  Facebook
                </a>
              )}
            </div>

            {(availableLangs.length > 1 || (settings.currencyDisplayEnabled && displayCurrencies.length > 1)) && (
              <div className="space-y-2.5">
                <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-white/90">
                  Preferences
                </p>
                {availableLangs.length > 1 && (
                  <select
                    aria-label="Language"
                    value={lang}
                    onChange={(e) => setLang(e.target.value as SupportedLang)}
                    className="block h-8 px-2.5 bg-[#2A2A26] border border-white/15 rounded-md text-xs text-white focus:outline-none focus:border-[#D96B38]"
                  >
                    {availableLangs.map((code) => (
                      <option key={code} value={code}>
                        {LANGUAGE_LABELS[code].native}
                      </option>
                    ))}
                  </select>
                )}
                {settings.currencyDisplayEnabled && displayCurrencies.length > 1 && (
                  <select
                    aria-label="Display currency"
                    value={displayCurrency}
                    onChange={(e) => setDisplayCurrency(e.target.value)}
                    className="block h-8 px-2.5 bg-[#2A2A26] border border-white/15 rounded-md text-xs font-mono text-white focus:outline-none focus:border-[#D96B38]"
                  >
                    {displayCurrencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="max-w-6xl mx-auto pt-6 flex flex-col sm:flex-row justify-between gap-2 font-mono text-[10px] tracking-[0.1em] uppercase text-white/45">
          <span>© {new Date().getFullYear()} {settings.restaurantName}</span>
          {hasRealCity && <span>{settings.cityCountry}</span>}
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-[#20201D] text-[#F5F0E7] text-xs font-medium rounded-md shadow-lg flex items-center gap-3 animate-toast-in whitespace-nowrap max-w-[92vw]"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Check className="w-3.5 h-3.5 text-[#D96B38] shrink-0" />
            <span className="truncate">{toast}</span>
          </span>
          {cartCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setToast(null);
                setCartOpen(true);
              }}
              className="text-[#F19A72] hover:text-white underline underline-offset-2 shrink-0"
            >
              View Order ({cartCount})
            </button>
          )}
        </div>
      )}

      {/* Modals & Cart Drawer */}
      <ItemModal
        item={selectedDish}
        currencySymbol={sym}
        initialQuantity={selectedDishQty}
        isFavorite={Boolean(selectedDish && favoriteSet.has(selectedDish.id))}
        onToggleFavorite={handleToggleFavorite}
        onClose={() => setSelectedDish(null)}
        onAdd={handleAddToCart}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        settings={settings}
        deliveryZones={deliveryZones}
        displayCurrencyCode={displayCurrency}
        verifiedTable={verifiedTable}
        loyaltyPoints={customerProfile?.loyaltyPoints ?? 0}
        isSignedIn={isSignedIn}
        defaultProfile={
          customerProfile
            ? {
                displayName: customerProfile.user.displayName,
                phone: customerProfile.user.phone || '',
                defaultAddress: customerProfile.user.defaultAddress || '',
                email: customerProfile.user.email,
              }
            : null
        }
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemoveCart}
        onClearCart={() => setCart([])}
        onTrackOrder={(ordNo, ph) => {
          setTrackInitOrder(ordNo);
          setTrackInitPhone(ph);
          setTrackOpen(true);
        }}
        onOrderCreated={refreshCustomerProfile}
      />

      <OrderTrackingModal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        settings={settings}
        initialOrderNumber={trackInitOrder}
        initialPhone={trackInitPhone}
      />

      <CustomerAccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        settings={settings}
        menuItems={menuItems}
        onSelectDish={setSelectedDish}
        onTrackOrder={(ordNo, ph) => {
          setTrackInitOrder(ordNo);
          setTrackInitPhone(ph);
          setTrackOpen(true);
        }}
        onProfileChanged={setCustomerProfile}
      />
    </div>
  );
}
