import { useEffect, useState } from 'react';
import { ExternalLink, Printer, Search, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import {
  buildWhatsAppUrl,
  formatMoney,
  formatOrderWhatsAppMessage,
  formatStatusLabel,
  getStatusColorClass,
} from '../../lib/format.ts';
import type { OrderDTO, OrderStatus, RestaurantSettingsDTO } from '../../types.ts';

const STATUSES: OrderStatus[] = [
  'new',
  'accepted',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'completed',
  'cancelled',
];

export function AdminOrders({
  settings,
  onNotify,
}: {
  settings: RestaurantSettingsDTO;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const sym = settings.currencySymbol || '$';
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<OrderDTO | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [refundDraft, setRefundDraft] = useState('0');

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        search,
        dateFrom,
        dateTo,
        page: String(page),
        limit: '20',
      });
      const res = await authFetch(`/api/admin/orders?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load orders');
      setOrders(data.orders);
      setTotal(data.total);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load orders', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter, page, dateFrom, dateTo]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    load();
  };

  const openOrder = (order: OrderDTO) => {
    setSelected(order);
    setNotesDraft(order.internalNotes || '');
    setRefundDraft(String(order.refundAmount || 0));
  };

  const updateOrder = async (
    id: number,
    payload: {
      status?: OrderStatus;
      internalNotes?: string;
      refundAmount?: number;
      markWhatsAppOpened?: boolean;
    }
  ) => {
    try {
      const res = await authFetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      onNotify('Order updated.');
      setSelected(data.order);
      setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', true);
    }
  };

  const selectedWhatsAppUrl = selected
    ? buildWhatsAppUrl(
        selected.customerPhone,
        `Hello ${selected.customerName}, update for your ${settings.restaurantName} order ${selected.orderNumber}: Status is now *${formatStatusLabel(selected.status)}*.\n\n${formatOrderWhatsAppMessage(selected, settings)}`
      )
    : null;

  return (
    <div className="space-y-5">
      {/* Status Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-print">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setPage(1);
          }}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
            statusFilter === 'all'
              ? 'bg-[#1B4332] text-white border-[#1B4332]'
              : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
          }`}
        >
          All
        </button>
        {STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setStatusFilter(st);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
              statusFilter === st
                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
            }`}
          >
            {formatStatusLabel(st)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, customer, or phone..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors"
          />
        </form>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Filter from date"
          className="h-9 px-2.5 text-xs bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Filter to date"
          className="h-9 px-2.5 text-xs bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors"
        />
      </div>

      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-medium">Order ID</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Total</th>
              <th className="px-4 py-3 font-medium">Placed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-neutral-500">
                  Loading orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-neutral-500">
                  No orders found matching these filters.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr
                  key={order.id}
                  onClick={() => openOrder(order)}
                  className="hover:bg-neutral-50 cursor-pointer"
                >
                  <td className="px-4 py-3 font-mono-tabular font-medium text-neutral-900">
                    {order.orderNumber}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-neutral-900">{order.customerName}</p>
                    <p className="text-[11px] text-neutral-500">{order.customerPhone}</p>
                  </td>
                  <td className="px-4 py-3 text-neutral-600">
                    <span className="capitalize">{order.fulfillmentType.replace('_', ' ')}</span>
                    {order.tableNumber && (
                      <span className="ml-1.5 px-2 py-0.5 bg-[#EBF3EE] text-[#1B4332] rounded-md text-[10px] font-semibold">
                        Table {order.tableNumber}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-0.5 rounded-lg font-medium ${getStatusColorClass(order.status)}`}>
                      {formatStatusLabel(order.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono-tabular font-medium text-neutral-900">
                    {formatMoney(order.grandTotal, sym)}
                  </td>
                  <td className="px-4 py-3 text-neutral-500 font-mono-tabular">
                    {new Date(order.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {total > 20 && (
        <div className="flex items-center justify-between text-xs text-neutral-600">
          <span>
            Showing page {page} of {Math.ceil(total / 20)} ({total} total orders)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3.5 py-1.5 border border-neutral-300 bg-white hover:bg-neutral-50 rounded-xl disabled:opacity-40 transition-colors"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 20 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-3.5 py-1.5 border border-neutral-300 bg-white hover:bg-neutral-50 rounded-xl disabled:opacity-40 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Order Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px] animate-fade-in" onClick={() => setSelected(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-full overflow-y-auto bg-white border-l border-neutral-200 shadow-2xl p-6 space-y-5 animate-drawer-in"
          >
            <div className="flex items-start justify-between border-b border-neutral-200 pb-4">
              <div>
                <p className="font-mono-tabular text-xs text-neutral-500">{selected.orderNumber}</p>
                <h3 className="text-lg font-semibold text-neutral-900">{selected.customerName}</h3>
                <p className="text-xs text-neutral-600">{selected.customerPhone}</p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 border border-neutral-200 rounded-xl hover:bg-neutral-50 transition-colors"
                  title="Print Receipt"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setSelected(null)} aria-label="Close drawer" className="p-2 rounded-xl hover:bg-neutral-100 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {selected.status === 'new' && (
              <div className="flex gap-2 no-print">
                <button
                  type="button"
                  onClick={() => updateOrder(selected.id, { status: 'accepted' })}
                  className="flex-1 h-9 bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-medium rounded-xl transition-colors"
                >
                  Accept Order
                </button>
                <button
                  type="button"
                  onClick={() => updateOrder(selected.id, { status: 'cancelled' })}
                  className="flex-1 h-9 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium rounded-xl transition-colors"
                >
                  Reject Order
                </button>
              </div>
            )}

            <div className="space-y-2 text-xs no-print">
              <label className="block font-medium text-neutral-700">Order Status</label>
              <select
                value={selected.status}
                onChange={(e) => updateOrder(selected.id, { status: e.target.value as OrderStatus })}
                className="w-full h-10 px-3 border border-neutral-300 rounded-xl bg-white transition-colors"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatStatusLabel(st)}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs space-y-1.5 border-b border-neutral-200 pb-4">
              <p>
                <span className="text-neutral-500">Fulfillment:</span>{' '}
                <span className="font-medium capitalize">{selected.fulfillmentType.replace('_', ' ')}</span>
                {selected.tableNumber && (
                  <span className="ml-1.5 px-2 py-0.5 bg-[#EBF3EE] text-[#1B4332] rounded-md text-[10px] font-semibold">
                    Table {selected.tableNumber}
                  </span>
                )}
                {selected.deliveryZoneName && ` (${selected.deliveryZoneName})`}
              </p>
              {selected.deliveryAddress && (
                <p>
                  <span className="text-neutral-500">Address:</span> {selected.deliveryAddress}
                </p>
              )}
              <p>
                <span className="text-neutral-500">Payment:</span> {selected.paymentMethod}
              </p>
              {selected.specialInstructions && (
                <p>
                  <span className="text-neutral-500">Customer Note:</span> {selected.specialInstructions}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-neutral-800">Ordered Items</h4>
              <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl overflow-hidden">
                {selected.items.map((it) => (
                  <div key={it.id} className="p-3 flex justify-between text-xs gap-3">
                    <div>
                      <p className="font-medium text-neutral-900">
                        {it.quantity}× {it.itemName}
                        {it.variantName ? ` (${it.variantName})` : ''}
                      </p>
                      {it.customizationsJson && it.customizationsJson.length > 0 && (
                        <ul className="text-[11px] text-neutral-600 mt-0.5 space-y-0.5">
                          {it.customizationsJson.map((c, ci) => (
                            <li key={ci}>
                              • {c.groupName}: {c.optionName}
                              {c.price > 0 ? ` (+${formatMoney(c.price, sym)})` : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                      {it.extrasJson.length > 0 && (
                        <p className="text-neutral-500">
                          + {it.extrasJson.map((e) => e.name).join(', ')}
                        </p>
                      )}
                      {it.specialInstructions && (
                        <p className="italic text-neutral-500">Note: {it.specialInstructions}</p>
                      )}
                    </div>
                    <span className="font-mono-tabular font-medium shrink-0">
                      {formatMoney(it.lineTotal, sym)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1 text-xs border-t border-neutral-200 pt-3">
              <div className="flex justify-between">
                <span className="text-neutral-500">Subtotal</span>
                <span className="font-mono-tabular">{formatMoney(selected.subtotal, sym)}</span>
              </div>
              {(selected.addOnsTotal ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">Add-ons (included)</span>
                  <span className="font-mono-tabular">{formatMoney(selected.addOnsTotal ?? 0, sym)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-500">
                  Discount {selected.couponCode ? `(${selected.couponCode})` : ''}
                </span>
                <span className="font-mono-tabular">-{formatMoney(selected.discountAmount, sym)}</span>
              </div>
              {(selected.loyaltyDiscount ?? 0) > 0 && (
                <div className="flex justify-between text-[#1B4332]">
                  <span>Loyalty Redeemed ({selected.pointsRedeemed ?? 0} pts)</span>
                  <span className="font-mono-tabular">-{formatMoney(selected.loyaltyDiscount ?? 0, sym)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-500">Tax</span>
                <span className="font-mono-tabular">{formatMoney(selected.taxAmount, sym)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Delivery Fee</span>
                <span className="font-mono-tabular">{formatMoney(selected.deliveryFee, sym)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold pt-2 border-t border-neutral-200">
                <span>Grand Total</span>
                <span className="font-mono-tabular">{formatMoney(selected.grandTotal, sym)}</span>
              </div>
              {(selected.pointsEarned ?? 0) > 0 && (
                <p className="text-[11px] text-[#1B4332] pt-1">
                  Loyalty points awarded: +{selected.pointsEarned} pts
                </p>
              )}
            </div>

            {selected.statusHistoryJson && selected.statusHistoryJson.length > 0 && (
              <div className="space-y-1.5 border-t border-neutral-200 pt-3">
                <h4 className="text-xs font-semibold text-neutral-800">Status History</h4>
                <div className="space-y-1 text-[11px] text-neutral-600">
                  {selected.statusHistoryJson.map((h, i) => (
                    <div key={i} className="flex justify-between">
                      <span className="font-medium text-neutral-800">{formatStatusLabel(h.status)}</span>
                      <span className="font-mono-tabular text-neutral-500">
                        {new Date(h.at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3 border-t border-neutral-200 pt-4 no-print">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Refund Amount ({sym})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={refundDraft}
                  onChange={(e) => setRefundDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Internal Staff Notes
                </label>
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateOrder(selected.id, {
                      internalNotes: notesDraft,
                      refundAmount: Number(refundDraft) || 0,
                    })
                  }
                  className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl transition-all duration-200"
                >
                  Save Notes &amp; Refund
                </button>
                {selectedWhatsAppUrl && (
                  <a
                    href={selectedWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => updateOrder(selected.id, { markWhatsAppOpened: true })}
                    className="h-9 px-4 border border-[#1B4332] text-[#1B4332] hover:bg-[#EBF3EE] active:scale-[0.98] text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
                  >
                    <span>Message Customer</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <p className="text-[11px] text-neutral-500">
                Click-to-chat opens WhatsApp with a prefilled status message; delivery is not confirmed by this app.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
