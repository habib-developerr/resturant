import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv, formatMoney } from '../../lib/format.ts';

type ReportsPayload = {
  summary: {
    grossSales: number;
    discounts: number;
    deliveryCharges: number;
    taxes: number;
    refunds: number;
    netRevenue: number;
    totalOrders: number;
    cancelledOrders: number;
    cancellationRate: number;
  };
  series: { label: string; grossSales: number; netRevenue: number; orders: number }[];
  bestSellingProducts: { name: string; quantity: number; revenue: number }[];
  categoryPerformance: { name: string; quantity: number; revenue: number }[];
  couponUsage: { code: string; uses: number; discountTotal: number }[];
};

export function AdminReports({ currencySymbol }: { currencySymbol: string }) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [groupBy, setGroupBy] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [data, setData] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({ dateFrom, dateTo, groupBy });
    authFetch(`/api/admin/reports?${qs.toString()}`)
      .then((res) => res.json())
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo, groupBy]);

  const exportCsv = () => {
    if (!data) return;
    downloadCsv(
      `sales-report-${groupBy}.csv`,
      ['Period', 'Orders', 'Gross Sales', 'Net Revenue'],
      data.series.map((s) => [s.label, s.orders, s.grossSales.toFixed(2), s.netRevenue.toFixed(2)])
    );
  };

  if (loading && !data) return <div className="p-8 text-sm text-neutral-500">Generating report...</div>;
  if (!data) return null;

  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 px-2.5 bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors" />
          <span className="text-neutral-400">to</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 px-2.5 bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors" />
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as 'daily' | 'weekly' | 'monthly')} className="h-9 px-3 bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors">
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="h-9 px-4 border border-neutral-300 bg-white hover:bg-neutral-50 hover:border-neutral-400 active:scale-[0.98] text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-all duration-200"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Explicit financial breakdown */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Gross Sales</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">{formatMoney(s.grossSales, currencySymbol)}</p>
        </div>
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Discounts Given</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">-{formatMoney(s.discounts, currencySymbol)}</p>
        </div>
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Delivery Charges</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">{formatMoney(s.deliveryCharges, currencySymbol)}</p>
        </div>
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Taxes Collected</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">{formatMoney(s.taxes, currencySymbol)}</p>
        </div>
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Refunds</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">-{formatMoney(s.refunds, currencySymbol)}</p>
        </div>
        <div className="p-4 bg-[#EBF3EE] border border-[#C6DDD0] rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-[#1B4332]">Net Revenue</p>
          <p className="font-mono-tabular text-xl font-semibold text-[#1B4332] mt-1">{formatMoney(s.netRevenue, currencySymbol)}</p>
        </div>
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Total Orders</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">{s.totalOrders}</p>
        </div>
        <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
          <p className="text-xs text-neutral-500">Cancellation Rate</p>
          <p className="font-mono-tabular text-xl font-semibold mt-1">{s.cancellationRate}%</p>
        </div>
      </div>

      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5">
        <h2 className="text-sm font-semibold text-neutral-900 mb-4">Gross vs Net Revenue</h2>
        {data.series.length === 0 ? (
          <p className="text-xs text-neutral-500 py-10 text-center">No sales records in this period.</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatMoney(Number(v), currencySymbol)} />
                <Bar dataKey="grossSales" name="Gross Sales" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="netRevenue" name="Net Revenue" fill="#1B4332" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5">
          <h3 className="text-sm font-semibold mb-3">Best-Selling Products</h3>
          <div className="divide-y divide-neutral-100 text-xs">
            {data.bestSellingProducts.length === 0 ? <p className="text-neutral-500 py-4">No data</p> : data.bestSellingProducts.map((p) => (
              <div key={p.name} className="py-2 flex justify-between gap-2">
                <span className="truncate">{p.name} ({p.quantity})</span>
                <span className="font-mono-tabular shrink-0">{formatMoney(p.revenue, currencySymbol)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5">
          <h3 className="text-sm font-semibold mb-3">Category Performance</h3>
          <div className="divide-y divide-neutral-100 text-xs">
            {data.categoryPerformance.length === 0 ? <p className="text-neutral-500 py-4">No data</p> : data.categoryPerformance.map((c) => (
              <div key={c.name} className="py-2 flex justify-between gap-2">
                <span className="truncate">{c.name} ({c.quantity})</span>
                <span className="font-mono-tabular shrink-0">{formatMoney(c.revenue, currencySymbol)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5">
          <h3 className="text-sm font-semibold mb-3">Coupon Usage</h3>
          <div className="divide-y divide-neutral-100 text-xs">
            {data.couponUsage.length === 0 ? <p className="text-neutral-500 py-4">No coupons used</p> : data.couponUsage.map((c) => (
              <div key={c.code} className="py-2 flex justify-between gap-2">
                <span className="font-mono-tabular font-medium">{c.code} ({c.uses}×)</span>
                <span className="font-mono-tabular shrink-0">-{formatMoney(c.discountTotal, currencySymbol)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
