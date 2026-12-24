import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Package, RefreshCw, Search, X, XCircle } from 'lucide-react';
import type { RestaurantSettingsDTO, TrackedOrderDTO } from '../types.ts';
import { ApiResponseError, fetchJsonSafe } from '../lib/api.ts';
import { formatMoney, formatStatusLabel } from '../lib/format.ts';

type OrderTrackingModalProps = {
  open: boolean;
  onClose: () => void;
  settings: RestaurantSettingsDTO;
  initialOrderNumber?: string;
  initialPhone?: string;
};

const ORDER_STEPS = [
  { key: 'new', label: 'Order Received' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready_for_pickup', label: 'Ready' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'completed', label: 'Completed' },
];

export function OrderTrackingModal({
  open,
  onClose,
  settings,
  initialOrderNumber = '',
  initialPhone = '',
}: OrderTrackingModalProps) {
  const sym = settings.currencySymbol || '$';
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [phone, setPhone] = useState(initialPhone);
  const [tracked, setTracked] = useState<TrackedOrderDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      if (initialOrderNumber) setOrderNumber(initialOrderNumber);
      if (initialPhone) setPhone(initialPhone);
    }
  }, [open, initialOrderNumber, initialPhone]);

  const fetchOrder = async (ordNo: string, ph: string) => {
    const cleanOrd = ordNo.trim().toUpperCase();
    const cleanPh = ph.trim();
    if (!cleanOrd || cleanPh.replace(/[^\d]/g, '').length < 6) {
      setError('Enter your Order ID and the phone number used at checkout.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ orderNumber: cleanOrd, phone: cleanPh });
      const data = await fetchJsonSafe<{ order: TrackedOrderDTO }>(
        `/api/orders/track?${qs.toString()}`,
        undefined,
        'Could not locate this order.'
      );
      setTracked(data.order);
    } catch (err) {
      setTracked(null);
      if (err instanceof ApiResponseError) {
        setError(
          err.isBackendUnavailable
            ? 'Live order tracking requires the backend server to be connected.'
            : err.message
        );
      } else {
        setError('Network error while checking order status.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialOrderNumber && initialPhone) {
      fetchOrder(initialOrderNumber, initialPhone);
    }
  }, [open, initialOrderNumber, initialPhone]);

  useEffect(() => {
    if (!open || !tracked || ['completed', 'cancelled'].includes(tracked.status)) return;
    const interval = setInterval(() => {
      fetchOrder(tracked.orderNumber, phone);
    }, 20000);
    return () => clearInterval(interval);
  }, [open, tracked, phone]);

  if (!open) return null;

  const stepsForType = ORDER_STEPS.filter((s) => {
    if (tracked?.fulfillmentType !== 'delivery' && s.key === 'out_for_delivery') return false;
    return true;
  });
  const activeIndex = tracked ? stepsForType.findIndex((s) => s.key === tracked.status) : -1;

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
        aria-labelledby="track-order-title"
      >
        <div className="px-6 py-4 border-b border-[#E2DBD0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-[#D96B38]" />
            <h2 id="track-order-title" className="font-display text-2xl font-semibold text-[#20201D]">
              Track Your Order
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker"
            className="w-9 h-9 flex items-center justify-center rounded-md text-[#4A4740] hover:bg-[#EDE6DA] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchOrder(orderNumber, phone);
            }}
            className="space-y-3"
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4A4740] mb-1">Order ID *</label>
                <input
                  required
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                  placeholder="ORD-20261223-XXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] mb-1">Phone Number *</label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 000 0000"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md focus:outline-none focus:border-[#D96B38]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-[#D96B38] hover:bg-[#BE592A] disabled:opacity-60 text-white text-sm font-medium rounded-md inline-flex items-center justify-center gap-2 transition-all"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? 'Checking Status...' : 'Track Order Status'}</span>
            </button>
          </form>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
              {error}
            </div>
          )}

          {tracked && (
            <div className="space-y-5 pt-2 border-t border-[#E2DBD0]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#6E6A61]">Order Reference</p>
                  <p className="font-mono text-lg font-semibold text-[#20201D]">{tracked.orderNumber}</p>
                  <p className="text-xs text-[#6E6A61] capitalize mt-0.5">
                    {tracked.fulfillmentType.replace('_', ' ')}
                    {tracked.tableNumber ? ` · Table ${tracked.tableNumber}` : ''}
                    {' · '}
                    {tracked.paymentMethod}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchOrder(tracked.orderNumber, phone)}
                  className="h-9 px-3 border border-[#E2DBD0] bg-white hover:bg-[#EDE6DA] text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {tracked.status === 'cancelled' ? (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-red-800">
                  <XCircle className="w-5 h-5 shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold">Order Cancelled</p>
                    <p className="text-xs mt-0.5">Please contact our team on WhatsApp if you have any questions.</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 bg-white border border-[#E2DBD0] rounded-lg p-4">
                  {stepsForType.map((step, idx) => {
                    const reached = activeIndex >= idx;
                    const current = activeIndex === idx;
                    const hist = tracked.statusHistoryJson.find((h) => h.status === step.key);
                    return (
                      <div key={step.key} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              reached
                                ? 'bg-[#D96B38] text-white'
                                : 'bg-[#EDE6DA] text-[#8B857B]'
                            } ${current ? 'ring-4 ring-[#D96B38]/15' : ''}`}
                          >
                            {reached ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <span
                            className={`text-sm ${
                              reached ? 'font-semibold text-[#20201D]' : 'text-[#8B857B]'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                        {hist && (
                          <span className="text-[11px] font-mono text-[#6E6A61]">
                            {new Date(hist.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  <p className="text-[11px] text-[#6E6A61] pt-2 border-t border-[#EFE9DE]">
                    Current status: <strong className="text-[#20201D]">{formatStatusLabel(tracked.status)}</strong>.
                    Live updates refresh automatically while this window is open.
                  </p>
                </div>
              )}

              <div className="bg-white border border-[#E2DBD0] rounded-lg p-4 space-y-2.5 text-sm">
                <p className="text-xs font-semibold text-[#6E6A61] uppercase tracking-wide">Items</p>
                {tracked.items.map((it, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#20201D]">
                        {it.quantity}× {it.itemName}
                        {it.variantName ? ` (${it.variantName})` : ''}
                      </p>
                      {it.customizationsJson?.length > 0 && (
                        <p className="text-xs text-[#6E6A61]">
                          {it.customizationsJson.map((c) => `${c.groupName}: ${c.optionName}`).join(' · ')}
                        </p>
                      )}
                      {it.extrasJson?.length > 0 && (
                        <p className="text-xs text-[#6E6A61]">
                          + {it.extrasJson.map((e) => e.name).join(', ')}
                        </p>
                      )}
                    </div>
                    <span className="font-mono-tabular font-medium shrink-0">
                      {formatMoney(it.lineTotal, sym)}
                    </span>
                  </div>
                ))}
                <div className="pt-2.5 border-t border-[#E2DBD0] space-y-1 text-xs">
                  <div className="flex justify-between text-[#6E6A61]">
                    <span>Subtotal</span>
                    <span className="font-mono-tabular">{formatMoney(tracked.subtotal, sym)}</span>
                  </div>
                  {tracked.discountAmount > 0 && (
                    <div className="flex justify-between text-[#D96B38]">
                      <span>Discount</span>
                      <span className="font-mono-tabular">-{formatMoney(tracked.discountAmount, sym)}</span>
                    </div>
                  )}
                  {tracked.loyaltyDiscount > 0 && (
                    <div className="flex justify-between text-[#D96B38]">
                      <span>Loyalty Redemption</span>
                      <span className="font-mono-tabular">-{formatMoney(tracked.loyaltyDiscount, sym)}</span>
                    </div>
                  )}
                  {tracked.taxAmount > 0 && (
                    <div className="flex justify-between text-[#6E6A61]">
                      <span>Tax</span>
                      <span className="font-mono-tabular">{formatMoney(tracked.taxAmount, sym)}</span>
                    </div>
                  )}
                  {tracked.deliveryFee > 0 && (
                    <div className="flex justify-between text-[#6E6A61]">
                      <span>Delivery Fee</span>
                      <span className="font-mono-tabular">{formatMoney(tracked.deliveryFee, sym)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-semibold text-[#20201D] pt-1.5 border-t border-[#EDE6DA]">
                    <span>Total</span>
                    <span className="font-mono-tabular">{formatMoney(tracked.grandTotal, sym)}</span>
                  </div>
                  {tracked.pointsEarned > 0 && (
                    <p className="text-[11px] text-[#D96B38] pt-1">
                      +{tracked.pointsEarned} loyalty points earned on this completed order.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
