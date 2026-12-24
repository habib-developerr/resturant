import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  Trash2,
  X,
} from 'lucide-react';
import type { CartItem, DeliveryZoneDTO, OrderDTO, RestaurantSettingsDTO } from '../types.ts';
import { ApiResponseError, isBackendUnavailableError, readJsonSafe } from '../lib/api.ts';
import { formatDisplayMoney } from '../lib/currency.ts';
import { optionalAuthFetch } from '../lib/firebase.ts';
import { buildWhatsAppUrl, formatMoney, formatOrderWhatsAppMessage } from '../lib/format.ts';
import { SafeImage } from './SafeImage.tsx';

export type VerifiedTableInfo = {
  id: number;
  tableNumber: string;
  label: string;
  token: string;
};

type CartDrawerProps = {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  settings: RestaurantSettingsDTO;
  deliveryZones: DeliveryZoneDTO[];
  displayCurrencyCode?: string;
  verifiedTable?: VerifiedTableInfo | null;
  loyaltyPoints?: number;
  isSignedIn?: boolean;
  defaultProfile?: { displayName: string; phone: string; defaultAddress: string; email?: string } | null;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemove: (cartKey: string) => void;
  onClearCart: () => void;
  onTrackOrder?: (orderNumber: string, phone: string) => void;
  onOrderCreated?: () => void;
};

type PricingPreview = {
  subtotal: number;
  addOnsTotal: number;
  discountAmount: number;
  loyaltyDiscount: number;
  pointsRedeemed: number;
  promotionTitle: string;
  couponCode: string;
  taxAmount: number;
  deliveryFee: number;
  grandTotal: number;
  couponError: string | null;
  deliveryError: string | null;
  loyaltyError: string | null;
};

function serializeCartItems(cart: CartItem[]) {
  return cart.map((item) => {
    const groupedMap = new Map<number, number[]>();
    for (const c of item.customizations ?? []) {
      if (c.groupId && c.optionId) {
        const list = groupedMap.get(c.groupId) ?? [];
        list.push(c.optionId);
        groupedMap.set(c.groupId, list);
      }
    }
    return {
      menuItemId: item.menuItemId,
      variantId: item.variantId ?? null,
      extraIds: item.extras.map((e) => e.id).filter((id): id is number => Boolean(id)),
      customizationSelections: [...groupedMap.entries()].map(([groupId, optionIds]) => ({
        groupId,
        optionIds,
      })),
      quantity: item.quantity,
      specialInstructions: item.specialInstructions,
    };
  });
}

export function CartDrawer({
  open,
  onClose,
  cart,
  settings,
  deliveryZones,
  displayCurrencyCode,
  verifiedTable,
  loyaltyPoints = 0,
  isSignedIn = false,
  defaultProfile,
  onUpdateQty,
  onRemove,
  onClearCart,
  onTrackOrder,
  onOrderCreated,
}: CartDrawerProps) {
  const sym = settings.currencySymbol || '$';
  const defaultFulfillment: 'pickup' | 'delivery' | 'dine_in' = verifiedTable
    ? 'dine_in'
    : settings.pickupEnabled
      ? 'pickup'
      : 'delivery';

  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery' | 'dine_in'>(defaultFulfillment);
  const [deliveryZoneId, setDeliveryZoneId] = useState<number | null>(deliveryZones[0]?.id ?? null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(
    verifiedTable ? 'Pay at Table' : settings.acceptedPaymentMethods[0] ?? 'Cash on Pickup'
  );
  const [specialInstructions, setSpecialInstructions] = useState('');

  const [pricing, setPricing] = useState<PricingPreview | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<{
    order: OrderDTO;
    whatsappUrl: string | null;
    whatsappMessage: string;
    directWhatsAppOnly?: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (verifiedTable) {
      setFulfillmentType('dine_in');
      setPaymentMethod('Pay at Table');
    }
  }, [verifiedTable]);

  useEffect(() => {
    if (defaultProfile) {
      if (!customerName && defaultProfile.displayName) setCustomerName(defaultProfile.displayName);
      if (!customerPhone && defaultProfile.phone) setCustomerPhone(defaultProfile.phone);
      if (!customerEmail && defaultProfile.email) setCustomerEmail(defaultProfile.email);
      if (!deliveryAddress && defaultProfile.defaultAddress) setDeliveryAddress(defaultProfile.defaultAddress);
    }
  }, [defaultProfile]);

  useEffect(() => {
    if (deliveryZones.length > 0 && !deliveryZoneId) {
      setDeliveryZoneId(deliveryZones[0].id);
    }
  }, [deliveryZones, deliveryZoneId]);

  const minRedeem = settings.minRedeemPoints ?? 50;
  const canRedeemLoyalty = Boolean(settings.loyaltyEnabled && isSignedIn && loyaltyPoints >= minRedeem);
  const pointsToRedeem = redeemPoints && canRedeemLoyalty ? loyaltyPoints : 0;

  useEffect(() => {
    if (!open || cart.length === 0) {
      setPricing(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPricingLoading(true);
      try {
        const res = await optionalAuthFetch('/api/pricing/preview', {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({
            items: serializeCartItems(cart),
            fulfillmentType,
            deliveryZoneId,
            couponCode: appliedCoupon || null,
            pointsToRedeem,
          }),
        });
        const data = await readJsonSafe<PricingPreview>(
          res,
          'Unable to calculate order total.'
        );
        setPricing(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (isBackendUnavailableError(err)) {
          setPricing(null);
        } else if (err instanceof ApiResponseError) {
          setErrorMsg(err.message);
        }
      } finally {
        setPricingLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, cart, fulfillmentType, deliveryZoneId, appliedCoupon, pointsToRedeem]);

  const localSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const extras = item.extras.reduce((s, e) => s + e.price, 0);
      const customs = (item.customizations ?? []).reduce((s, c) => s + c.price, 0);
      return sum + (item.baseUnitPrice + item.variantDelta + extras + customs) * item.quantity;
    }, 0);
  }, [cart]);

  const totalItems = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  if (!open) return null;

  const isEstimate = Boolean(
    settings.currencyDisplayEnabled &&
      displayCurrencyCode &&
      displayCurrencyCode !== settings.currencyCode
  );
  const showTotal = (amount: number) => formatDisplayMoney(amount, settings, displayCurrencyCode);

  const handleClose = () => {
    if (step === 'success') {
      setStep('cart');
      setCreatedOrder(null);
    }
    onClose();
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (cart.length === 0) {
      setErrorMsg('Please select at least one dish before placing your order.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (customerPhone.trim().length < 6) {
      setErrorMsg('Please enter a valid contact phone number.');
      return;
    }
    if (fulfillmentType === 'delivery' && deliveryAddress.trim().length < 5) {
      setErrorMsg('Please enter your full delivery address.');
      return;
    }
    if (fulfillmentType === 'dine_in' && !verifiedTable) {
      setErrorMsg('Scan a valid table QR code to place a dine-in order.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await optionalAuthFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: serializeCartItems(cart),
          fulfillmentType,
          tableToken: fulfillmentType === 'dine_in' && verifiedTable ? verifiedTable.token : '',
          deliveryZoneId,
          couponCode: appliedCoupon || null,
          pointsToRedeem,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : '',
          paymentMethod,
          specialInstructions: specialInstructions.trim(),
        }),
      });
      const data = await readJsonSafe<{
        order: OrderDTO;
        whatsappUrl: string | null;
        whatsappMessage: string;
      }>(res, 'Could not submit your order. Please try again.');
      setCreatedOrder({
        order: data.order,
        whatsappUrl: data.whatsappUrl,
        whatsappMessage: data.whatsappMessage,
      });
      onClearCart();
      setAppliedCoupon('');
      setCouponInput('');
      setRedeemPoints(false);
      onOrderCreated?.();
      setStep('success');
    } catch (err) {
      if (isBackendUnavailableError(err)) {
        const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
        const selectedZone = deliveryZones.find((z) => z.id === deliveryZoneId) ?? null;
        const addOnsTotal = cart.reduce(
          (sum, item) =>
            sum +
            (item.extras.reduce((s, x) => s + x.price, 0) +
              (item.customizations ?? []).reduce((s, c) => s + c.price, 0)) *
              item.quantity,
          0
        );
        const deliveryFee =
          fulfillmentType === 'delivery' && selectedZone
            ? selectedZone.freeDeliveryThreshold !== null &&
              localSubtotal >= selectedZone.freeDeliveryThreshold
              ? 0
              : selectedZone.deliveryFee
            : 0;
        const taxAmount = Number(
          ((localSubtotal * (Number(settings.taxRatePercent) || 0)) / 100).toFixed(2)
        );
        const grandTotal = Number((localSubtotal + taxAmount + deliveryFee).toFixed(2));
        const nowIso = new Date().toISOString();
        const localOrder: OrderDTO = {
          id: 0,
          orderNumber: `WA-${dateStamp}-${suffix}`,
          customerId: null,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          fulfillmentType,
          tableNumber: fulfillmentType === 'dine_in' && verifiedTable ? verifiedTable.tableNumber : '',
          deliveryZoneId: fulfillmentType === 'delivery' ? deliveryZoneId : null,
          deliveryZoneName: fulfillmentType === 'delivery' ? selectedZone?.name ?? '' : '',
          deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : '',
          paymentMethod,
          status: 'new',
          couponCode: '',
          promotionTitle: '',
          subtotal: Number(localSubtotal.toFixed(2)),
          addOnsTotal: Number(addOnsTotal.toFixed(2)),
          discountAmount: 0,
          loyaltyDiscount: 0,
          pointsRedeemed: 0,
          pointsEarned: 0,
          taxAmount,
          deliveryFee,
          refundAmount: 0,
          grandTotal,
          specialInstructions: specialInstructions.trim(),
          internalNotes: '',
          whatsappOpenedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
          items: cart.map((item, idx) => {
            const unitPrice =
              item.baseUnitPrice +
              item.variantDelta +
              item.extras.reduce((s, x) => s + x.price, 0) +
              (item.customizations ?? []).reduce((s, c) => s + c.price, 0);
            return {
              id: idx + 1,
              menuItemId: item.menuItemId,
              itemName: item.name,
              variantName: item.variantName,
              extrasJson: item.extras,
              customizationsJson: item.customizations ?? [],
              quantity: item.quantity,
              unitPrice: Number(unitPrice.toFixed(2)),
              lineTotal: Number((unitPrice * item.quantity).toFixed(2)),
              specialInstructions: item.specialInstructions,
            };
          }),
        };
        const whatsappMessage = formatOrderWhatsAppMessage(localOrder, settings);
        const whatsappUrl = buildWhatsAppUrl(settings.whatsappNumber, whatsappMessage);
        setCreatedOrder({
          order: localOrder,
          whatsappUrl,
          whatsappMessage,
          directWhatsAppOnly: true,
        });
        onClearCart();
        setAppliedCoupon('');
        setCouponInput('');
        setRedeemPoints(false);
        setStep('success');
        return;
      }
      if (err instanceof ApiResponseError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Network error while preparing your order. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!createdOrder) return;
    try {
      await navigator.clipboard.writeText(createdOrder.whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const finalGrandTotal = pricing?.grandTotal ?? localSubtotal;
  const formattedFinalTotal = showTotal(finalGrandTotal);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 animate-fade-in"
      onClick={handleClose}
    >
      <aside
        className="w-full max-w-md h-full bg-[#F5F0E7] border-l border-[#E2DBD0] shadow-2xl flex flex-col animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
        aria-label="Shopping cart and WhatsApp checkout"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2DBD0] flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#20201D] leading-tight">
              {step === 'cart'
                ? 'Your Order'
                : step === 'checkout'
                  ? 'Checkout Details'
                  : 'Order Ready to Send'}
            </h2>
            {step !== 'success' && totalItems > 0 && (
              <p className="text-xs text-[#6E6A61] mt-0.5 font-mono-tabular">
                {totalItems} {totalItems === 1 ? 'item' : 'items'} selected
              </p>
            )}
            {verifiedTable && step !== 'success' && (
              <p className="text-[11px] font-medium text-[#D96B38] inline-flex items-center gap-1 mt-0.5">
                <QrCode className="w-3 h-3" />
                Table {verifiedTable.tableNumber} verified
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close order drawer"
            className="w-9 h-9 flex items-center justify-center text-[#4A4740] hover:text-[#20201D] hover:bg-[#EDE6DA] rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'success' && createdOrder ? (
            <div className="space-y-5">
              <div className="p-5 bg-[#FBF1EC] border border-[#ECC9B8] rounded-md space-y-2.5">
                <div className="flex items-center gap-2 text-[#D96B38]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <h3 className="text-base font-semibold">Order prepared for WhatsApp</h3>
                </div>
                <p className="text-sm text-[#7A3718] leading-relaxed">
                  Reference ID:{' '}
                  <span className="font-mono-tabular font-semibold">
                    {createdOrder.order.orderNumber}
                  </span>
                  . Tap the button below to open WhatsApp with your complete order prefilled. Your order is confirmed once our staff replies.
                </p>
                {createdOrder.directWhatsAppOnly && (
                  <p className="text-xs text-[#7A3718]/90 border-t border-[#ECC9B8] pt-2 leading-relaxed">
                    Note: Online order tracking is not connected on this host, so this order was not saved to a database — please send the WhatsApp message below to submit it directly to the restaurant.
                  </p>
                )}
              </div>

              <div className="space-y-2.5 text-sm border-t border-b border-[#E2DBD0] py-4">
                <div className="flex justify-between">
                  <span className="text-[#6E6A61]">Customer</span>
                  <span className="font-medium text-[#20201D]">{createdOrder.order.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6A61]">Total Items</span>
                  <span className="font-mono-tabular font-medium text-[#20201D]">
                    {createdOrder.order.items.reduce((s, it) => s + it.quantity, 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6A61]">Order Type</span>
                  <span className="font-medium text-[#20201D] capitalize">
                    {createdOrder.order.fulfillmentType.replace('_', ' ')}
                    {createdOrder.order.tableNumber ? ` (Table ${createdOrder.order.tableNumber})` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6A61]">Payment</span>
                  <span className="font-medium text-[#20201D]">{createdOrder.order.paymentMethod}</span>
                </div>
                {(createdOrder.order.loyaltyDiscount ?? 0) > 0 && (
                  <div className="flex justify-between text-[#D96B38]">
                    <span>Loyalty Redeemed ({createdOrder.order.pointsRedeemed} pts)</span>
                    <span className="font-mono-tabular">
                      -{formatMoney(createdOrder.order.loyaltyDiscount ?? 0, sym)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-base pt-2 border-t border-[#E2DBD0]">
                  <span>Order Total ({settings.currencyCode})</span>
                  <span className="font-mono-tabular">
                    {formatMoney(createdOrder.order.grandTotal, sym)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {createdOrder.whatsappUrl ? (
                  <>
                    <a
                      href={createdOrder.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-11 px-5 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] text-white text-sm font-medium rounded-md flex items-center justify-center gap-2 transition-[background-color,transform]"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Open WhatsApp &amp; Send Order</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                    <p className="text-[11px] text-[#6E6A61] leading-relaxed text-center">
                      All selected items, quantities, customizations, and totals are combined into one message.
                    </p>
                  </>
                ) : (
                  <div className="p-4 bg-[#EDE6DA] border border-[#DDD5C8] text-[#4A4740] text-xs rounded-md leading-relaxed">
                    Your order has been saved. Copy the summary below to share directly with our staff.
                  </div>
                )}

                <div className="flex gap-2">
                  {onTrackOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        const ordNo = createdOrder.order.orderNumber;
                        const ph = createdOrder.order.customerPhone;
                        handleClose();
                        onTrackOrder(ordNo, ph);
                      }}
                      className="flex-1 h-10 border border-[#D96B38] text-[#D96B38] hover:bg-[#D96B38] hover:text-white text-xs font-medium rounded-md transition-colors"
                    >
                      Track Order
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    className="flex-1 h-10 border border-[#DDD5C8] text-[#20201D] hover:bg-[#EDE6DA] text-xs font-medium rounded-md transition-colors"
                  >
                    Continue Shopping
                  </button>
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#6E6A61]">WhatsApp Message Preview</span>
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="text-xs font-medium text-[#D96B38] hover:underline"
                    >
                      {copied ? 'Copied' : 'Copy text'}
                    </button>
                  </div>
                  <pre className="p-3.5 bg-white border border-[#E2DBD0] rounded-md text-xs text-[#4A4740] whitespace-pre-wrap font-mono leading-relaxed">
                    {createdOrder.whatsappMessage}
                  </pre>
                </div>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-14 px-4">
              <div className="w-24 h-24 rounded-full bg-[#EDE6DA] flex items-center justify-center mb-5">
                <svg
                  viewBox="0 0 64 64"
                  className="w-12 h-12 text-[#8B857B]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 40h40" />
                  <path d="M16 40a16 16 0 0 1 32 0" />
                  <circle cx="32" cy="21" r="2.5" />
                  <path d="M10 46h44" />
                  <path d="M22 14c0-2 2-3 2-5" />
                  <path d="M32 13c0-2 2-3 2-5" />
                  <path d="M42 14c0-2 2-3 2-5" />
                </svg>
              </div>
              <p className="font-display text-2xl text-[#20201D] mb-1.5">Your order bag is empty</p>
              <p className="text-sm text-[#6E6A61] max-w-xs mb-6 leading-relaxed">
                Select one or more dishes from the menu to build your combined WhatsApp order.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="h-10 px-6 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] text-white text-xs font-medium rounded-md transition-[background-color,transform]"
              >
                Continue Shopping
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-5">
              <div className="divide-y divide-[#E2DBD0]">
                {cart.map((item) => {
                  const unit =
                    item.baseUnitPrice +
                    item.variantDelta +
                    item.extras.reduce((s, e) => s + e.price, 0) +
                    (item.customizations ?? []).reduce((s, c) => s + c.price, 0);
                  const customSummary = (item.customizations ?? [])
                    .map((c) => `${c.groupName}: ${c.optionName}`)
                    .join(' · ');
                  return (
                    <div key={item.cartKey} className="py-4 first:pt-0 flex gap-3.5">
                      <SafeImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-16 h-16 object-cover rounded-md shrink-0 bg-[#EDE6DA]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#20201D] leading-snug">
                            {item.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemove(item.cartKey)}
                            aria-label={`Remove ${item.name}`}
                            className="inline-flex items-center gap-1 text-[11px] text-[#8B857B] hover:text-red-700 hover:bg-red-50 rounded-md px-1.5 py-1 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                        {(item.variantName || item.extras.length > 0 || customSummary) && (
                          <p className="text-xs text-[#6E6A61] mt-0.5 leading-relaxed">
                            {[
                              item.variantName,
                              customSummary,
                              ...item.extras.map((e) => `+ ${e.name}`),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="text-xs italic text-[#6E6A61] mt-1">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                        <p className="font-mono-tabular text-[11px] text-[#6E6A61] mt-1">
                          Unit price: {formatMoney(unit, sym)}
                        </p>
                        <div className="flex items-center justify-between mt-2.5">
                          <div className="flex items-center border border-[#DDD5C8] bg-white rounded-md overflow-hidden">
                            <button
                              type="button"
                              disabled={item.quantity <= 1}
                              onClick={() => onUpdateQty(item.cartKey, -1)}
                              aria-label={`Decrease quantity for ${item.name}`}
                              className="w-8 h-8 flex items-center justify-center hover:bg-[#EDE6DA] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-mono-tabular font-medium">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.cartKey, 1)}
                              aria-label={`Increase quantity for ${item.name}`}
                              className="w-8 h-8 flex items-center justify-center hover:bg-[#EDE6DA] transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] uppercase tracking-wide text-[#8B857B] block leading-none mb-0.5">
                              Subtotal
                            </span>
                            <span className="font-mono-tabular text-sm font-semibold text-[#20201D]">
                              {formatMoney(unit * item.quantity, sym)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Fulfillment switch */}
              <div className="pt-4 border-t border-[#E2DBD0]">
                <p className="text-xs font-medium text-[#6E6A61] mb-2">Order Method</p>
                {verifiedTable ? (
                  <div className="p-3.5 bg-[#FBF1EC] border border-[#ECC9B8] rounded-md flex items-center gap-2.5 text-xs text-[#D96B38]">
                    <QrCode className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="font-semibold">
                        Dine-In · Table {verifiedTable.tableNumber}
                        {verifiedTable.label ? ` (${verifiedTable.label})` : ''}
                      </p>
                      <p className="text-[11px] opacity-85">Locked from your verified table QR code</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#EDE6DA] rounded-md">
                    {settings.pickupEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setFulfillmentType('pickup');
                          if (settings.acceptedPaymentMethods.includes('Cash on Pickup')) {
                            setPaymentMethod('Cash on Pickup');
                          }
                        }}
                        className={`py-2 text-xs font-medium rounded-lg transition-all duration-200 ${
                          fulfillmentType === 'pickup'
                            ? 'bg-white text-[#20201D] shadow-sm'
                            : 'text-[#6E6A61] hover:text-[#20201D]'
                        }`}
                      >
                        Pickup
                      </button>
                    )}
                    {settings.deliveryEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setFulfillmentType('delivery');
                          if (settings.acceptedPaymentMethods.includes('Cash on Delivery')) {
                            setPaymentMethod('Cash on Delivery');
                          }
                        }}
                        className={`py-2 text-xs font-medium rounded-lg transition-all duration-200 ${
                          fulfillmentType === 'delivery'
                            ? 'bg-white text-[#20201D] shadow-sm'
                            : 'text-[#6E6A61] hover:text-[#20201D]'
                        }`}
                      >
                        Delivery Request
                      </button>
                    )}
                  </div>
                )}

                {fulfillmentType === 'delivery' && deliveryZones.length > 0 && (
                  <div className="mt-3">
                    <label htmlFor="delivery-zone-select" className="block text-xs text-[#6E6A61] mb-1">
                      Delivery Area
                    </label>
                    <select
                      id="delivery-zone-select"
                      value={deliveryZoneId ?? ''}
                      onChange={(e) => setDeliveryZoneId(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                    >
                      {deliveryZones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} — {formatMoney(zone.deliveryFee, sym)} ({zone.estimatedMinutes})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Loyalty points redemption toggle */}
              {settings.loyaltyEnabled && isSignedIn && (
                <div className="pt-4 border-t border-[#E2DBD0]">
                  <label
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-md border transition-all ${
                      canRedeemLoyalty
                        ? redeemPoints
                          ? 'bg-[#FBF1EC]/80 border-[#D96B38] cursor-pointer'
                          : 'bg-white border-[#E2DBD0] hover:border-[#B9B4AA] cursor-pointer'
                        : 'bg-[#EDE6DA] border-[#E2DBD0] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Award className="w-4 h-4 text-[#D96B38] shrink-0" />
                      <div className="text-xs">
                        <p className="font-semibold text-[#20201D]">
                          Redeem Loyalty Points ({loyaltyPoints} pts)
                        </p>
                        <p className="text-[11px] text-[#6E6A61]">
                          {canRedeemLoyalty
                            ? `Worth up to ${formatMoney(loyaltyPoints * (settings.pointsRedemptionRate ?? 0.05), sym)} off`
                            : `Reach ${minRedeem} points to unlock redemption`}
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!canRedeemLoyalty}
                      checked={redeemPoints && canRedeemLoyalty}
                      onChange={(e) => setRedeemPoints(e.target.checked)}
                      className="accent-[#D96B38] w-4 h-4"
                    />
                  </label>
                </div>
              )}

              {/* Coupon code (preserved existing feature) */}
              <div className="pt-4 border-t border-[#E2DBD0]">
                <label htmlFor="coupon-input" className="block text-xs font-medium text-[#6E6A61] mb-2">
                  Promo Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="coupon-input"
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter code"
                    className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#E2DBD0] rounded-md font-mono uppercase focus:outline-none focus:border-[#D96B38]"
                  />
                  <button
                    type="button"
                    onClick={() => setAppliedCoupon(couponInput.trim().toUpperCase())}
                    className="px-4 py-2 text-xs font-medium border border-[#20201D] text-[#20201D] hover:bg-[#20201D] hover:text-white active:scale-[0.98] rounded-md transition-all duration-200 whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>
                {pricing?.couponError && appliedCoupon && (
                  <p className="text-xs text-red-700 mt-1.5">{pricing.couponError}</p>
                )}
                {pricing?.couponCode && (
                  <p className="text-xs text-[#D96B38] mt-1.5">
                    Coupon {pricing.couponCode} applied.
                  </p>
                )}
                {pricing?.promotionTitle && !pricing?.couponCode && (
                  <p className="text-xs text-[#D96B38] mt-1.5">
                    Active offer applied: {pricing.promotionTitle}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                  {errorMsg}
                </div>
              )}

              <div>
                <label htmlFor="co-name" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Full Name *
                </label>
                <input
                  id="co-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>

              <div>
                <label htmlFor="co-phone" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Phone / WhatsApp Number *
                </label>
                <input
                  id="co-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+1 555 000 0000"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>

              <div>
                <label htmlFor="co-email" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Email (optional)
                </label>
                <input
                  id="co-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>

              {fulfillmentType === 'delivery' && (
                <div>
                  <label htmlFor="co-address" className="block text-xs font-medium text-[#4A4740] mb-1">
                    Delivery Address *
                  </label>
                  <textarea
                    id="co-address"
                    required
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Street, building, floor, landmark"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="co-payment" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Payment Method
                </label>
                <select
                  id="co-payment"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                >
                  {(verifiedTable
                    ? ['Pay at Table', ...settings.acceptedPaymentMethods]
                    : settings.acceptedPaymentMethods.length > 0
                      ? settings.acceptedPaymentMethods
                      : ['Cash on Pickup', 'Cash on Delivery']
                  )
                    .filter((v, idx, arr) => arr.indexOf(v) === idx)
                    .map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-[#6E6A61] mt-1">
                  No online card payments are processed on this site. Pay upon pickup, table service, or delivery as confirmed with our team.
                </p>
              </div>

              <div>
                <label htmlFor="co-notes" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Order Notes / Cooking Instructions
                </label>
                <textarea
                  id="co-notes"
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Utensils, allergies, gate code, preferred timing..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>

              <p className="text-xs text-[#6E6A61] leading-relaxed pt-1">
                Submitting saves your order request with a unique ID and prepares a prefilled WhatsApp message. An order is confirmed only after restaurant staff accept it.
              </p>
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        {step !== 'success' && cart.length > 0 && (
          <div className="px-6 py-4 border-t border-[#E2DBD0] bg-white shrink-0 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-xs text-[#6E6A61]">
                <span>Total Items</span>
                <span className="font-mono-tabular font-medium text-[#20201D]">{totalItems}</span>
              </div>
              <div className="flex justify-between text-[#6E6A61]">
                <span>Subtotal</span>
                <span className="font-mono-tabular">
                  {formatMoney(pricing?.subtotal ?? localSubtotal, sym)}
                </span>
              </div>
              {(pricing?.addOnsTotal ?? 0) > 0 && (
                <div className="flex justify-between text-xs text-[#6E6A61]">
                  <span>Includes customizations &amp; add-ons</span>
                  <span className="font-mono-tabular">{formatMoney(pricing!.addOnsTotal, sym)}</span>
                </div>
              )}
              {(pricing?.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-[#D96B38]">
                  <span>Discount</span>
                  <span className="font-mono-tabular">
                    -{formatMoney(pricing!.discountAmount, sym)}
                  </span>
                </div>
              )}
              {(pricing?.loyaltyDiscount ?? 0) > 0 && (
                <div className="flex justify-between text-[#D96B38]">
                  <span>Loyalty ({pricing!.pointsRedeemed} pts)</span>
                  <span className="font-mono-tabular">
                    -{formatMoney(pricing!.loyaltyDiscount, sym)}
                  </span>
                </div>
              )}
              {(pricing?.taxAmount ?? 0) > 0 && (
                <div className="flex justify-between text-[#6E6A61]">
                  <span>Tax ({settings.taxRatePercent}%)</span>
                  <span className="font-mono-tabular">{formatMoney(pricing!.taxAmount, sym)}</span>
                </div>
              )}
              {fulfillmentType === 'delivery' && (
                <div className="flex justify-between text-[#6E6A61]">
                  <span>Delivery</span>
                  <span className="font-mono-tabular">
                    {(pricing?.deliveryFee ?? 0) === 0
                      ? 'Free'
                      : formatMoney(pricing!.deliveryFee, sym)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-[#20201D] pt-2 border-t border-[#E2DBD0]">
                <span>{pricingLoading ? 'Calculating...' : `Total (${settings.currencyCode})`}</span>
                <div className="text-right">
                  <span className="font-mono-tabular block">
                    {formatMoney(finalGrandTotal, sym)}
                  </span>
                  {isEstimate && formattedFinalTotal.isEstimate && (
                    <span className="font-mono-tabular text-[11px] font-normal text-[#6E6A61] block">
                      {formattedFinalTotal.primary} {formattedFinalTotal.code} est.
                    </span>
                  )}
                </div>
              </div>
              {isEstimate && (
                <p className="text-[11px] text-[#6E6A61]">
                  Final order total is always charged in base currency ({settings.currencyCode}).
                </p>
              )}
            </div>

            {pricing?.deliveryError && fulfillmentType === 'delivery' && (
              <p className="text-xs text-red-700">{pricing.deliveryError}</p>
            )}

            {step === 'cart' ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={Boolean(pricing?.deliveryError && fulfillmentType === 'delivery')}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('checkout');
                  }}
                  className="w-full h-11 px-4 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] disabled:opacity-50 text-white text-sm font-medium rounded-md transition-[background-color,transform] flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Place Order on WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full h-9 border border-[#DDD5C8] text-xs font-medium text-[#4A4740] hover:text-[#20201D] hover:bg-[#EDE6DA] rounded-md transition-colors"
                >
                  Continue Shopping
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 h-11 border border-[#DDD5C8] text-sm font-medium text-[#20201D] hover:bg-[#EDE6DA] rounded-md transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 h-11 px-4 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-[background-color,transform] flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{submitting ? 'Preparing Order...' : 'Place Order on WhatsApp'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
