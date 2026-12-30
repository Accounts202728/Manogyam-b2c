import { Download, IndianRupee, Receipt, Truck } from 'lucide-react';
import { FinanceSettlementSummary } from '../../types/store';
import {
  formatINR,
  formatINRWithPaise,
  getWarehouseShortName,
} from '../../utils/commerce';

interface Props {
  report: FinanceSettlementSummary | null;
  periodDays: 7 | 30 | 90;
  onChangePeriod: (days: 7 | 30 | 90) => void;
  onExportCsv: () => Promise<void>;
  loading: boolean;
}

export function AdminFinancePanel({
  report,
  periodDays,
  onChangePeriod,
  onExportCsv,
  loading,
}: Props) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111315]">
            Finance &amp; Settlement Reports
          </h1>
          <p className="text-xs text-[#525860] mt-1">
            Order value, promo discounts, GST component, cancellations, refunds, and estimated payout ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EFEFEF] rounded-lg">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangePeriod(d)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  periodDays === d
                    ? 'bg-white text-[#111315] shadow-xs'
                    : 'text-[#525860]'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="px-4 py-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed">
        <strong>Disconnected Payout Notice:</strong>{' '}
        {report?.demoNote ??
          'Razorpay and courier COD remittances are disconnected. All settlement figures are illustrative estimates only.'}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs text-[#6B7280] flex items-center justify-between">
            <span>Net Order Value</span>
            <IndianRupee className="w-4 h-4 text-[#111315]" />
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {loading && !report ? '—' : formatINR(report?.netOrderValue ?? 0)}
          </p>
          <p className="text-[11px] text-[#6B7280]">
            Promo disc: −{formatINR(report?.promoDiscounts ?? 0)}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs text-[#6B7280] flex items-center justify-between">
            <span>Est. Net Settlement</span>
            <Receipt className="w-4 h-4 text-[#0F5132]" />
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#0F5132]">
            {loading && !report ? '—' : formatINR(report?.netSettlementEstimate ?? 0)}
          </p>
          <p className="text-[11px] text-[#6B7280]">
            After est. gateway &amp; courier fees
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs text-[#6B7280] flex items-center justify-between">
            <span>Est. GST Included</span>
            <Receipt className="w-4 h-4 text-[#525860]" />
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {loading && !report ? '—' : formatINRWithPaise(report?.gstCollected ?? 0)}
          </p>
          <p className="text-[11px] text-[#6B7280]">
            Demo tax slab snapshot
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs text-[#6B7280] flex items-center justify-between">
            <span>Est. Deductions</span>
            <Truck className="w-4 h-4 text-[#92400E]" />
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#991B1B]">
            −{formatINR((report?.estimatedGatewayFees ?? 0) + (report?.estimatedLogisticsCost ?? 0))}
          </p>
          <p className="text-[11px] text-[#6B7280]">
            GW {formatINR(report?.estimatedGatewayFees ?? 0)} · Courier{' '}
            {formatINR(report?.estimatedLogisticsCost ?? 0)}
          </p>
        </div>
      </div>

      {/* Profit Bridge Summary */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
        <div>
          <p className="text-[#6B7280]">Cancellations (No Settlement)</p>
          <p className="font-mono font-semibold text-[#111315] mt-1">
            {formatINR(report?.cancellationsValue ?? 0)}
          </p>
        </div>
        <div>
          <p className="text-[#6B7280]">Refunds Adjusted</p>
          <p className="font-mono font-semibold text-[#991B1B] mt-1">
            {formatINR(report?.refundsValue ?? 0)}
          </p>
        </div>
        <div>
          <p className="text-[#6B7280]">Est. COGS (58% demo ratio)</p>
          <p className="font-mono font-semibold text-[#111315] mt-1">
            {formatINR(report?.estimatedCogs ?? 0)}
          </p>
        </div>
        <div>
          <p className="text-[#6B7280]">Est. Net Contribution Profit</p>
          <p className="font-mono font-bold text-[#0F5132] mt-1">
            {formatINR(report?.estimatedNetProfit ?? 0)}
          </p>
        </div>
      </div>

      {/* Order-level Settlement Ledger */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB]">
          <h2 className="font-display text-base font-bold text-[#111315]">
            Settlement Ledger ({report?.rows.length ?? 0} orders)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="bg-[#F8F9FA] text-[#6B7280] font-semibold">
              <tr>
                <th className="px-5 py-3">Order</th>
                <th className="px-4 py-3">Hub</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Order Value</th>
                <th className="px-4 py-3 text-right">Est. Fees</th>
                <th className="px-4 py-3 text-right">Net Est.</th>
                <th className="px-5 py-3">Settlement Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F1F1]">
              {(report?.rows ?? []).map((row) => (
                <tr key={row.orderId} className="hover:bg-[#FAFAFA]">
                  <td className="px-5 py-3">
                    <p className="font-mono font-semibold text-[#111315]">{row.orderId}</p>
                    <p className="text-[11px] text-[#6B7280]">{row.customerName}</p>
                  </td>
                  <td className="px-4 py-3 text-[#525860]">
                    {getWarehouseShortName(row.warehouse)}
                  </td>
                  <td className="px-4 py-3 text-[#525860]">{row.paymentMethod}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#111315]">
                    {formatINR(row.grossTotal)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#991B1B]">
                    −{formatINR(row.estimatedGatewayFee + row.estimatedLogisticsCost)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F5132]">
                    {formatINR(row.netSettlement)}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-medium ${
                        row.settlementStatus === 'No Settlement (Cancelled)'
                          ? 'bg-[#F3F4F6] text-[#6B7280]'
                          : row.settlementStatus === 'Refund Adjusted'
                          ? 'bg-[#FEE2E2] text-[#991B1B]'
                          : row.settlementStatus === 'COD Pending'
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#ECFDF5] text-[#065F46]'
                      }`}
                    >
                      {row.settlementStatus}
                    </span>
                  </td>
                </tr>
              ))}
              {(report?.rows ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[#6B7280]">
                    No orders within the selected window.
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
