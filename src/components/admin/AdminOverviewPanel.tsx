import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  IndianRupee,
  Package,
  RotateCcw,
  ShoppingCart,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AdminAnalyticsSummary, Order } from '../../types/store';
import { formatINR, getWarehouseShortName } from '../../utils/commerce';

interface Props {
  analytics: AdminAnalyticsSummary | null;
  orders: Order[];
  periodDays: 7 | 14 | 30;
  onChangePeriod: (days: 7 | 14 | 30) => void;
  onNavigateTab: (tab: string) => void;
  loading: boolean;
}

export function AdminOverviewPanel({
  analytics,
  orders,
  periodDays,
  onChangePeriod,
  onNavigateTab,
  loading,
}: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartStats = useMemo(() => {
    const pts = analytics?.timeSeries ?? [];
    const maxSales = Math.max(1000, ...pts.map((p) => Math.max(p.sales, Math.abs(p.estimatedProfit))));
    const maxOrders = Math.max(1, ...pts.map((p) => p.orders));
    return { pts, maxSales, maxOrders };
  }, [analytics]);

  const activePoint =
    hoverIdx !== null && chartStats.pts[hoverIdx] ? chartStats.pts[hoverIdx] : null;

  const recentOrders = useMemo(() => orders.slice(0, 6), [orders]);

  return (
    <div className="space-y-6">
      {/* Header row with period switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111315]">
            Seller Summary
          </h1>
          <p className="text-xs text-[#525860] mt-1">
            Sales, estimated profit, order velocity, warehouse health, and customer signals.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EFEFEF] rounded-lg self-start sm:self-auto">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangePeriod(d)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                periodDays === d
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#525860] hover:text-[#111315]'
              }`}
            >
              Last {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Honest Demo Notice */}
      <div className="px-4 py-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed">
        <strong>Private Pilot · Demo Estimates:</strong>{' '}
        {analytics?.demoNote ??
          'Fictional customers, orders, and estimated margins are shown for workflow preview. No live payments, ads, messages, or ERP sync are active.'}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#6B7280]">
            <span>Net Sales ({periodDays}d)</span>
            <IndianRupee className="w-4 h-4 text-[#0F5132]" />
          </div>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {loading && !analytics ? '—' : formatINR(analytics?.netSales ?? 0)}
          </p>
          <p className="text-[11px] text-[#525860]">
            AOV {formatINR(analytics?.averageOrderValue ?? 0)} · Gross{' '}
            {formatINR(analytics?.grossSales ?? 0)}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#6B7280]">
            <span>Est. Gross Profit</span>
            <TrendingUp className="w-4 h-4 text-[#0F5132]" />
          </div>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#0F5132]">
            {loading && !analytics
              ? '—'
              : formatINR(analytics?.estimatedGrossProfit ?? 0)}
          </p>
          <p className="text-[11px] text-[#525860]">
            ~{analytics?.estimatedMarginPercent ?? 0}% est. margin (demo COGS)
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#6B7280]">
            <span>Orders ({periodDays}d)</span>
            <Package className="w-4 h-4 text-[#111315]" />
          </div>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {analytics?.totalOrders ?? 0}
          </p>
          <p className="text-[11px] text-[#525860]">
            {analytics?.pendingDispatchCount ?? 0} pending dispatch ·{' '}
            {analytics?.deliveredCount ?? 0} delivered
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#6B7280]">
            <span>Abandoned Carts</span>
            <ShoppingCart className="w-4 h-4 text-[#92400E]" />
          </div>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {formatINR(analytics?.abandonedCartValue ?? 0)}
          </p>
          <p className="text-[11px] text-[#525860]">
            {analytics?.abandonedCartCount ?? 0} carts ·{' '}
            {analytics?.firstOrderSignupsCount ?? 0} 10% popup leads
          </p>
        </div>
      </div>

      {/* Actionable Alerts Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="text-left bg-white border border-[#E5E7EB] hover:border-[#0F5132] rounded-xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111315]">
                {analytics?.openReturnsCount ?? 0} Open Return(s)
              </p>
              <p className="text-[11px] text-[#6B7280] truncate">
                Review QC &amp; mock refund queue
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('inventory')}
          className="text-left bg-white border border-[#E5E7EB] hover:border-[#0F5132] rounded-xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111315]">
                {analytics?.lowStockSkuCount ?? 0} Low-Stock SKU(s)
              </p>
              <p className="text-[11px] text-[#6B7280] truncate">
                Noida {analytics?.noidaUnits ?? 0} · BLR {analytics?.bangaloreUnits ?? 0} units
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('customers')}
          className="text-left bg-white border border-[#E5E7EB] hover:border-[#0F5132] rounded-xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#ECFDF5] text-[#0F5132] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111315]">
                {analytics?.registeredCustomers ?? 0} Customers ({analytics?.blockedCustomersCount ?? 0} Blocked)
              </p>
              <p className="text-[11px] text-[#6B7280] truncate">
                {analytics?.purchasedCustomers ?? 0} purchased · {analytics?.abandonedCartCount ?? 0} abandoned
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
        </button>
      </div>

      {/* Inline SVG Graphs: Sales & Est. Profit + Daily Orders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#111315]">
                Sales &amp; Estimated Profit Trend
              </h2>
              <p className="text-xs text-[#6B7280]">
                Hover or tap any day to inspect daily revenue and estimated profit.
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-medium text-[#525860]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#111315]" />
                Sales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F5132]" />
                Est. Profit
              </span>
            </div>
          </div>

          {activePoint ? (
            <div className="text-xs px-3 py-2 bg-[#F8F9FA] rounded-lg border border-[#E5E7EB] flex flex-wrap gap-4 tabular-nums">
              <strong className="text-[#111315]">{activePoint.label}</strong>
              <span>Sales: {formatINR(activePoint.sales)}</span>
              <span className="text-[#0F5132] font-semibold">
                Est. Profit: {formatINR(activePoint.estimatedProfit)}
              </span>
              <span>Orders: {activePoint.orders}</span>
            </div>
          ) : (
            <div className="text-xs px-3 py-2 bg-[#F8F9FA] rounded-lg border border-[#E5E7EB] text-[#6B7280]">
              Showing {chartStats.pts.length} days · Peak day{' '}
              <span className="font-mono font-semibold text-[#111315]">
                {formatINR(
                  Math.max(0, ...chartStats.pts.map((p) => p.sales))
                )}
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${Math.max(520, chartStats.pts.length * 40)} 210`}
              className="w-full min-w-[460px] h-52"
              role="img"
              aria-label="Sales and estimated profit bar chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 175 - t * 145;
                return (
                  <g key={t}>
                    <line
                      x1="0"
                      x2={Math.max(520, chartStats.pts.length * 40)}
                      y1={y}
                      y2={y}
                      stroke="#EFECE6"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}

              {chartStats.pts.map((pt, idx) => {
                const widthTotal = Math.max(520, chartStats.pts.length * 40);
                const slot = widthTotal / Math.max(1, chartStats.pts.length);
                const xCenter = idx * slot + slot / 2;
                const barW = Math.min(14, Math.max(5, slot * 0.3));
                const sH = (pt.sales / chartStats.maxSales) * 140;
                const pH = (Math.max(0, pt.estimatedProfit) / chartStats.maxSales) * 140;
                const showLabel =
                  chartStats.pts.length <= 14 || idx % 3 === 0 || idx === chartStats.pts.length - 1;

                return (
                  <g
                    key={pt.dateKey}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={idx * slot}
                      y={10}
                      width={slot}
                      height={190}
                      fill={hoverIdx === idx ? '#F3F4F6' : 'transparent'}
                    />
                    <rect
                      x={xCenter - barW - 1}
                      y={175 - sH}
                      width={barW}
                      height={Math.max(2, sH)}
                      rx="2"
                      fill="#111315"
                    />
                    <rect
                      x={xCenter + 1}
                      y={175 - pH}
                      width={barW}
                      height={Math.max(2, pH)}
                      rx="2"
                      fill="#0F5132"
                    />
                    {showLabel && (
                      <text
                        x={xCenter}
                        y={195}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#6B7280"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Daily Orders + Warehouse Hub Share */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#111315]">
              Daily Orders
            </h2>
            <svg
              viewBox="0 0 320 120"
              className="w-full h-28"
              role="img"
              aria-label="Daily orders bar chart"
            >
              <line x1="0" x2="320" y1="98" y2="98" stroke="#E5E7EB" strokeWidth="1" />
              {chartStats.pts.map((pt, idx) => {
                const slot = 320 / Math.max(1, chartStats.pts.length);
                const h = (pt.orders / chartStats.maxOrders) * 76;
                return (
                  <g key={pt.dateKey}>
                    <rect
                      x={idx * slot + slot * 0.2}
                      y={98 - Math.max(pt.orders > 0 ? 6 : 2, h)}
                      width={Math.max(4, slot * 0.6)}
                      height={Math.max(pt.orders > 0 ? 6 : 2, h)}
                      rx="2"
                      fill={pt.orders > 0 ? '#15573E' : '#E5E7EB'}
                    >
                      <title>{`${pt.label}: ${pt.orders} order(s)`}</title>
                    </rect>
                  </g>
                );
              })}
            </svg>
            <p className="text-[11px] text-[#6B7280]">
              Peak {chartStats.maxOrders} order(s)/day across both dispatch hubs.
            </p>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#111315]">
                Hub Performance
              </h2>
              <Boxes className="w-4 h-4 text-[#6B7280]" />
            </div>
            <div className="space-y-3 text-xs">
              {(analytics?.hubBreakdown ?? []).map((hub) => {
                const totalRev = Math.max(
                  1,
                  (analytics?.hubBreakdown ?? []).reduce((s, h) => s + h.revenue, 0)
                );
                const pct = Math.round((hub.revenue / totalRev) * 100);
                return (
                  <div key={hub.hub} className="space-y-1">
                    <div className="flex justify-between font-medium text-[#111315]">
                      <span>{hub.label}</span>
                      <span className="tabular-nums">
                        {formatINR(hub.revenue)} ({hub.orders} ord)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EFECE6] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0F5132]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#6B7280]">
                      {hub.units} units on hand · {pct}% revenue share
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#111315]">
            Recent Orders
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
          >
            View all →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#F8F9FA] text-[#6B7280] font-semibold">
              <tr>
                <th className="px-5 py-3">Order ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Hub</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-5 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F1F1]">
              {recentOrders.map((o) => (
                <tr key={o.id} className="hover:bg-[#FAFAFA]">
                  <td className="px-5 py-3 font-mono font-semibold text-[#111315]">
                    {o.id}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#111315]">{o.customer.fullName}</p>
                    <p className="text-[11px] text-[#6B7280]">{o.customer.city}</p>
                  </td>
                  <td className="px-4 py-3 text-[#525860]">
                    {getWarehouseShortName(o.warehouse)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#F3F4F6] font-medium text-[#111315]">
                      {o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#525860]">{o.paymentMethod}</td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#111315]">
                    {formatINR(o.grandTotal)}
                  </td>
                </tr>
              ))}
              {recentOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#6B7280]">
                    No orders recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
