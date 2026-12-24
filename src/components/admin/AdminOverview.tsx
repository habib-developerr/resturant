import { useEffect, useState } from 'react';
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
import { formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/format.ts';
import type { OrderDTO } from '../../types.ts';

type OverviewData = {
  stats: {
    totalRevenue: number;
    grossSales: number;
    totalDiscounts: number;
    totalDeliveryFees: number;
    totalTaxes: number;
    totalRefunds: number;
    totalOrders: number;
    todayOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    averageOrderValue: number;
    pendingReservations: number;
    pendingReviews: number;
  };
  popularProducts: { name: string; quantity: number; revenue: number }[];
  recentOrders: OrderDTO[];
  salesSeries: { label: string; revenue: number; orders: number }[];
};

export function AdminOverview({
  currencySymbol,
  onOpenSection,
}: {
  currencySymbol: string;
  onOpenSection: (section: string) => void;
}) {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    authFetch(`/api/admin/overview?range=${range}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load overview');
        return json as OverviewData;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard stats.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-neutral-200 rounded-2xl" />
          ))}
        </div>
        <div className="h-72 bg-white border border-neutral-200 rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-5 bg-red-50 border border-red-200 text-red-800 text-sm rounded-2xl">
        {error || 'No dashboard data available.'}
      </div>
    );
  }

  const s = data.stats;
  const kpis = [
    { label: 'Net Revenue', value: formatMoney(s.totalRevenue, currencySymbol) },
    { label: 'Total Orders', value: String(s.totalOrders) },
    { label: "Today's Orders", value: String(s.todayOrders) },
    { label: 'Pending Orders', value: String(s.pendingOrders) },
    { label: 'Completed Orders', value: String(s.completedOrders) },
    { label: 'Average Order Value', value: formatMoney(s.averageOrderValue, currencySymbol) },
    { label: 'Pending Reservations', value: String(s.pendingReservations) },
    { label: 'Pending Reviews', value: String(s.pendingReviews) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="p-5 bg-white border border-neutral-200/90 rounded-2xl shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
            <p className="text-xs text-neutral-500 mb-1.5">{kpi.label}</p>
            <p className="font-mono-tabular text-2xl font-semibold text-neutral-900">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">Revenue Trend</h2>
              <p className="text-xs text-neutral-500">Calculated strictly from non-cancelled database orders</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl">
              {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRange(mode)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg capitalize transition-all duration-200 ${
                    range === mode
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {data.salesSeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-neutral-500 border border-dashed border-neutral-200 rounded-xl">
              <p>No orders recorded yet.</p>
              <p className="text-xs mt-1">Once customers place orders on the storefront, revenue bars appear here.</p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.salesSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value), currencySymbol)}
                  />
                  <Bar dataKey="revenue" fill="#1B4332" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-5">
          <h2 className="text-sm font-semibold text-neutral-900 mb-4">Most Popular Dishes</h2>
          {data.popularProducts.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">No dish sales recorded yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {data.popularProducts.map((p) => (
                <li key={p.name} className="py-2.5 flex items-center justify-between text-xs gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 truncate">{p.name}</p>
                    <p className="text-neutral-500 font-mono-tabular">{p.quantity} sold</p>
                  </div>
                  <span className="font-mono-tabular font-medium text-neutral-800 shrink-0">
                    {formatMoney(p.revenue, currencySymbol)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Recent Orders</h2>
          <button
            type="button"
            onClick={() => onOpenSection('orders')}
            className="text-xs font-medium text-[#1B4332] hover:underline underline-offset-2 transition-colors"
          >
            View all orders
          </button>
        </div>

        {data.recentOrders.length === 0 ? (
          <div className="py-12 text-center text-sm text-neutral-500">
            No orders placed yet. Submit a test order on the public menu to see it here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-5 py-3 font-medium">Order ID</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Method</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data.recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-neutral-50/80 transition-colors">
                    <td className="px-5 py-3 font-mono-tabular font-medium text-neutral-900">
                      {order.orderNumber}
                    </td>
                    <td className="px-5 py-3 text-neutral-700">{order.customerName}</td>
                    <td className="px-5 py-3 text-neutral-600 capitalize">{order.fulfillmentType}</td>
                    <td className="px-5 py-3">
                      <span className={`px-2.5 py-0.5 rounded-lg font-medium ${getStatusColorClass(order.status)}`}>
                        {formatStatusLabel(order.status)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular font-medium text-neutral-900">
                      {formatMoney(order.grandTotal, currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
