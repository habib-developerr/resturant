import { useEffect, useState } from 'react';
import { Download, Search, Star, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/format.ts';
import type { CustomerDTO, LoyaltyLedgerEntryDTO, OrderDTO, ReviewDTO } from '../../types.ts';

export function AdminCustomers({
  currencySymbol,
  onNotify,
}: {
  currencySymbol: string;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CustomerDTO | null>(null);
  const [modalTab, setModalTab] = useState<'orders' | 'loyalty'>('orders');
  const [history, setHistory] = useState<OrderDTO[]>([]);
  const [ledger, setLedger] = useState<LoyaltyLedgerEntryDTO[]>([]);
  const [pointsDelta, setPointsDelta] = useState('');
  const [pointsReason, setPointsReason] = useState('');
  const [adjustingPoints, setAdjustingPoints] = useState(false);

  const load = async (q = '') => {
    const res = await authFetch(`/api/admin/customers?search=${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = await res.json();
      setCustomers(data.customers);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openHistory = async (cust: CustomerDTO) => {
    setSelected(cust);
    setModalTab('orders');
    setPointsDelta('');
    setPointsReason('');
    const [ordersRes, ledgerRes] = await Promise.all([
      authFetch(`/api/admin/customers/${cust.id}/orders`),
      authFetch(`/api/admin/customers/${cust.id}/ledger`),
    ]);
    if (ordersRes.ok) {
      const data = await ordersRes.json();
      setHistory(data.orders || []);
    }
    if (ledgerRes.ok) {
      const data = await ledgerRes.json();
      setLedger(data.ledger || []);
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const delta = Math.trunc(Number(pointsDelta));
    if (!delta || pointsReason.trim().length < 3) {
      onNotify('Enter a non-zero points amount and a reason.', true);
      return;
    }
    setAdjustingPoints(true);
    try {
      const res = await authFetch(`/api/admin/customers/${selected.id}/points`, {
        method: 'POST',
        body: JSON.stringify({
          pointsDelta: delta,
          reason: pointsReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Adjustment failed');
      const updated = data.customer as CustomerDTO;
      const entry = data.entry as LoyaltyLedgerEntryDTO;
      setSelected(updated);
      setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setLedger((prev) => [entry, ...prev]);
      setPointsDelta('');
      setPointsReason('');
      onNotify('Loyalty points balance updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to adjust points', true);
    } finally {
      setAdjustingPoints(false);
    }
  };

  const handleExport = async () => {
    try {
      const res = await authFetch('/api/admin/customers/export');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'customers.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Customer CSV exported.');
    } catch {
      onNotify('Unable to export customers.', true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(search);
          }}
          className="relative flex-1 min-w-[220px] max-w-sm"
        >
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, phone, email..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors"
          />
        </form>
        <button
          type="button"
          onClick={handleExport}
          className="h-9 px-4 border border-neutral-300 bg-white hover:bg-neutral-50 hover:border-neutral-400 active:scale-[0.98] text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Orders</th>
              <th className="px-4 py-3 font-medium text-right">Loyalty Pts</th>
              <th className="px-4 py-3 font-medium text-right">Total Spent</th>
              <th className="px-4 py-3 font-medium text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {customers.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-neutral-500">No customer records yet.</td></tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-neutral-900">{c.name}</p>
                    <p className="text-[11px] text-neutral-500">{c.email || '—'}</p>
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-neutral-700">{c.phone}</td>
                  <td className="px-4 py-3 font-mono-tabular">{c.totalOrders}</td>
                  <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[#1B4332]">
                    {c.loyaltyPoints ?? 0}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-tabular font-medium">
                    {formatMoney(c.totalSpent, currencySymbol)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => openHistory(c)} className="text-[#1B4332] hover:underline font-medium">
                      View Profile
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setSelected(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-semibold">{selected.name}</h3>
                <p className="text-xs text-neutral-500">{selected.phone} · {selected.loyaltyPoints ?? 0} loyalty pts</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setModalTab('orders')}
                className={`flex-1 py-1.5 rounded-lg font-medium transition-colors ${
                  modalTab === 'orders' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                }`}
              >
                Order History ({history.length})
              </button>
              <button
                type="button"
                onClick={() => setModalTab('loyalty')}
                className={`flex-1 py-1.5 rounded-lg font-medium transition-colors ${
                  modalTab === 'loyalty' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
                }`}
              >
                Loyalty Ledger ({ledger.length})
              </button>
            </div>

            {modalTab === 'orders' ? (
              <div className="divide-y divide-neutral-100 text-xs">
                {history.length === 0 ? (
                  <p className="py-6 text-neutral-500 text-center">No orders found.</p>
                ) : (
                  history.map((o) => (
                    <div key={o.id} className="py-3 flex justify-between items-center">
                      <div>
                        <p className="font-mono-tabular font-medium">{o.orderNumber}</p>
                        <p className="text-neutral-500">{new Date(o.createdAt).toLocaleDateString()} · {formatStatusLabel(o.status)}</p>
                      </div>
                      <span className="font-mono-tabular font-medium">{formatMoney(o.grandTotal, currencySymbol)}</span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleAdjustPoints} className="p-3.5 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2.5 text-xs">
                  <p className="font-semibold text-neutral-800">Manual Points Adjustment</p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      step="1"
                      required
                      value={pointsDelta}
                      onChange={(e) => setPointsDelta(e.target.value)}
                      placeholder="+50 or -20"
                      className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg font-mono-tabular"
                    />
                    <input
                      required
                      value={pointsReason}
                      onChange={(e) => setPointsReason(e.target.value)}
                      placeholder="Reason (required)"
                      className="col-span-2 px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={adjustingPoints}
                    className="h-8 px-4 bg-[#1B4332] hover:bg-[#143326] text-white rounded-lg font-medium disabled:opacity-50"
                  >
                    {adjustingPoints ? 'Saving...' : 'Apply Points'}
                  </button>
                </form>

                <div className="divide-y divide-neutral-100 text-xs">
                  {ledger.length === 0 ? (
                    <p className="py-6 text-neutral-500 text-center">No loyalty activity yet.</p>
                  ) : (
                    ledger.map((entry) => (
                      <div key={entry.id} className="py-2.5 flex justify-between items-start gap-3">
                        <div>
                          <p className="font-medium text-neutral-900">{entry.reason}</p>
                          <p className="text-[11px] text-neutral-500">
                            {new Date(entry.createdAt).toLocaleString()} · {entry.createdBy}
                          </p>
                        </div>
                        <span
                          className={`font-mono-tabular font-semibold shrink-0 ${
                            entry.pointsDelta >= 0 ? 'text-[#1B4332]' : 'text-red-700'
                          }`}
                        >
                          {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} pts
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminReviews({
  onNotify,
  onDataChanged,
}: {
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
}) {
  const [reviews, setReviews] = useState<ReviewDTO[]>([]);

  const load = async () => {
    const res = await authFetch('/api/admin/reviews');
    if (res.ok) {
      const data = await res.json();
      setReviews(data.reviews);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: number, status: 'pending' | 'approved' | 'hidden') => {
    const res = await authFetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onNotify(`Review marked ${status}.`);
      await load();
      onDataChanged();
    }
  };

  const remove = async (id: number) => {
    await authFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
    onNotify('Review deleted.');
    await load();
    onDataChanged();
  };

  return (
    <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
          <tr>
            <th className="px-4 py-3 font-medium">Guest</th>
            <th className="px-4 py-3 font-medium">Rating</th>
            <th className="px-4 py-3 font-medium">Comment</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium text-right">Moderate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {reviews.length === 0 ? (
            <tr><td colSpan={5} className="py-10 text-center text-neutral-500">No guest reviews submitted yet.</td></tr>
          ) : (
            reviews.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-neutral-900">{r.customerName}</p>
                  {r.isVerifiedPurchase && <p className="text-[11px] text-[#1B4332]">Verified order {r.orderNumber}</p>}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-0.5 font-mono-tabular">
                    <Star className="w-3.5 h-3.5 fill-[#1B4332] text-[#1B4332]" />
                    {r.rating}
                  </span>
                </td>
                <td className="px-4 py-3 max-w-md text-neutral-700">{r.comment}</td>
                <td className="px-4 py-3">
                  <span className={`px-2.5 py-0.5 rounded-lg font-medium ${getStatusColorClass(r.status)}`}>
                    {formatStatusLabel(r.status)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                  <button type="button" onClick={() => updateStatus(r.id, 'approved')} className="text-[#1B4332] hover:underline font-medium">
                    Approve
                  </button>
                  <button type="button" onClick={() => updateStatus(r.id, 'hidden')} className="text-neutral-600 hover:underline">
                    Hide
                  </button>
                  <button type="button" onClick={() => remove(r.id)} className="text-neutral-400 hover:text-red-700 p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
