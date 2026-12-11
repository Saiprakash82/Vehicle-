import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { apiRequest, formatRupees } from '../api';
import type { AnalyticsData, ThemeMode } from '../types';

interface AnalyticsViewProps {
  theme: ThemeMode;
  onNavigate: (tab: string) => void;
}

export function AnalyticsView({ theme, onNavigate }: AnalyticsViewProps) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AnalyticsData>('/api/analytics');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const isDark = theme === 'dark';

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg" />
          ))}
        </div>
        <div className="h-80 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white dark:bg-[#141A22] border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg p-6">
        <p className="text-sm font-semibold text-[#B91C1C] dark:text-[#F87171]">Unable to load workshop analytics</p>
        <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#11161C] dark:bg-[#D9531E] rounded-md cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">Workshop Overview &amp; Analytics</h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Real-time operational aggregates across revenue, active bays, fleet mix, and inventory thresholds.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] bg-white dark:bg-[#141A22] border border-[#D0D5DD] dark:border-[#2E3A4A] hover:bg-[#F8F9FA] dark:hover:bg-[#1E2733] rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Metrics
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5">
          <div className="text-xs font-medium text-[#667085] dark:text-[#94A3B8]">Collected Revenue</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#11161C] dark:text-white mt-2">
            {formatRupees(kpis.paidRevenuePaise)}
          </div>
          <div className="text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums mt-2">
            Pending: {formatRupees(kpis.unpaidBalancePaise)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5">
          <div className="text-xs font-medium text-[#667085] dark:text-[#94A3B8]">Active Service Queue</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#11161C] dark:text-white mt-2">
            {kpis.activeBookings}
          </div>
          <div className="text-xs text-[#667085] dark:text-[#94A3B8] mt-2">
            <span className="font-mono tabular-nums">{kpis.pendingBookings}</span> awaiting approval ·{' '}
            <span className="font-mono tabular-nums">{kpis.completedJobs}</span> completed
          </div>
        </div>

        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5">
          <div className="text-xs font-medium text-[#667085] dark:text-[#94A3B8]">Registered Fleet</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#11161C] dark:text-white mt-2">
            {kpis.totalVehicles}
          </div>
          <div className="text-xs text-[#667085] dark:text-[#94A3B8] mt-2">
            <span className="font-mono tabular-nums">{kpis.carCount}</span> Cars ·{' '}
            <span className="font-mono tabular-nums">{kpis.bikeCount}</span> Bikes
          </div>
        </div>

        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5">
          <div className="text-xs font-medium text-[#667085] dark:text-[#94A3B8]">Low-Stock Alerts</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums mt-2 ${
              kpis.lowStockCount > 0 ? 'text-[#B45309] dark:text-[#FBBF24]' : 'text-[#15803D] dark:text-[#4ADE80]'
            }`}
          >
            {kpis.lowStockCount}
          </div>
          <div className="text-xs text-[#667085] dark:text-[#94A3B8] mt-2">
            Avg Rating: <span className="font-mono tabular-nums text-[#11161C] dark:text-white">{kpis.avgRating || '—'} / 5</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">
                Monthly Billed vs. Collected Revenue (INR)
              </h2>
              <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
                Aggregated from issued GST service invoices
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline whitespace-nowrap cursor-pointer"
            >
              Open Invoices
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyRevenue} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#242E3B' : '#EEF1F4'} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#667085' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  formatter={(value: unknown) => [`₹${Number(value).toLocaleString('en-IN')}`, '']}
                  contentStyle={{
                    borderRadius: '6px',
                    border: isDark ? '1px solid #2E3A4A' : '1px solid #E2E6EA',
                    backgroundColor: isDark ? '#141A22' : '#FFFFFF',
                    color: isDark ? '#F1F5F9' : '#11161C',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="billedRupees" name="Billed (INR)" fill={isDark ? '#334155' : '#CBD5E1'} radius={[3, 3, 0, 0]} />
                <Bar dataKey="revenueRupees" name="Collected (INR)" fill="#D9531E" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">Service Demand Mix</h2>
            <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">Bookings grouped by service category</p>

            <div className="mt-5 divide-y divide-[#EEF1F4] dark:divide-[#242E3B]">
              {data.serviceBreakdown.map((item) => (
                <div key={item.serviceType} className="py-3 flex items-center justify-between gap-3">
                  <span className="text-sm text-[#344054] dark:text-[#CBD5E1] truncate">{item.label}</span>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#11161C] dark:text-white">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="mt-6 w-full py-2 px-4 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded-md transition-colors cursor-pointer"
          >
            Manage Service Queue
          </button>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">Mechanic Workload</h2>
            <button
              type="button"
              onClick={() => onNavigate('mechanics')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
            >
              Manage Roster
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                  <th className="px-5 py-2.5">Specialist</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Active</th>
                  <th className="px-5 py-2.5 text-right">Done</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                {data.mechanicWorkload.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                    <td className="px-5 py-3">
                      <div className="font-medium text-[#11161C] dark:text-white">{m.name}</div>
                      <div className="text-xs text-[#667085] dark:text-[#94A3B8]">{m.specialization}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span className={m.available ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-[#667085] dark:text-[#94A3B8]'}>
                        {m.available ? 'Available' : 'Off Duty'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#11161C] dark:text-white">{m.activeJobs}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#475467] dark:text-[#94A3B8]">{m.completedJobs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">Low-Stock Reorder Watch</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
            >
              Open Inventory
            </button>
          </div>
          {data.lowStockParts.length === 0 ? (
            <div className="p-6 text-sm text-[#15803D] dark:text-[#4ADE80]">
              All spare parts are currently above minimum stock thresholds.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                    <th className="px-5 py-2.5">Part</th>
                    <th className="px-4 py-2.5">SKU</th>
                    <th className="px-4 py-2.5 text-right">Stock</th>
                    <th className="px-5 py-2.5 text-right">Min</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                  {data.lowStockParts.map((part) => (
                    <tr key={part.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                      <td className="px-5 py-3 font-medium text-[#11161C] dark:text-white">{part.partName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#667085] dark:text-[#94A3B8]">{part.partNumber}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#B91C1C] dark:text-[#F87171]">
                        {part.quantity}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#667085] dark:text-[#94A3B8]">
                        {part.minimumStock}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
