import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Megaphone,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { MarketingConfig, MetaCampaignRecord } from '../../types/store';
import { formatINR } from '../../utils/commerce';

interface Props {
  marketing: MarketingConfig | null;
  feedSummary: {
    activeProducts: number;
    totalActiveSkus: number;
    skusWithImages: number;
    missingImageSkus: number;
  } | null;
  onSave: (next: Omit<MarketingConfig, 'updatedAt' | 'isDemo'>) => Promise<void>;
}

export function AdminMarketingPanel({ marketing, feedSummary, onSave }: Props) {
  const [form, setForm] = useState<Omit<MarketingConfig, 'updatedAt' | 'isDemo'> | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add draft campaign form
  const [newCampName, setNewCampName] = useState('');
  const [newCampObj, setNewCampObj] =
    useState<MetaCampaignRecord['objective']>('Sales (Catalogue)');
  const [newCampBudget, setNewCampBudget] = useState('1000');

  useEffect(() => {
    if (marketing) {
      const { updatedAt: _u, isDemo: _d, ...rest } = marketing;
      setForm(rest);
    }
  }, [marketing]);

  const totals = useMemo(() => {
    const camps = form?.campaigns ?? [];
    const spend = camps.reduce((s, c) => s + c.spendInr, 0);
    const revenue = camps.reduce((s, c) => s + c.revenueInr, 0);
    const purchases = camps.reduce((s, c) => s + c.purchases, 0);
    const clicks = camps.reduce((s, c) => s + c.clicks, 0);
    const roas = spend > 0 ? Math.round((revenue / spend) * 100) / 100 : 0;
    const cpa = purchases > 0 ? Math.round(spend / purchases) : 0;
    return { spend, revenue, purchases, clicks, roas, cpa };
  }, [form]);

  if (!form) {
    return (
      <div className="p-8 bg-white border border-[#E5E7EB] rounded-xl text-xs text-[#6B7280]">
        Loading marketing &amp; Meta Ads workspace...
      </div>
    );
  }

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await onSave(form);
      setSavedMsg('Saved Meta Ads / Catalogue / Pixel configuration (no live ads started).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDraftCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampName.trim()) return;
    const camp: MetaCampaignRecord = {
      id: `camp-draft-${Date.now()}`,
      name: newCampName.trim(),
      objective: newCampObj,
      status: 'Draft',
      dailyBudgetInr: Math.max(100, Number(newCampBudget) || 500),
      spendInr: 0,
      impressions: 0,
      clicks: 0,
      purchases: 0,
      revenueInr: 0,
      roas: 0,
      cpaInr: 0,
      isDemo: true,
    };
    setForm((prev) =>
      prev ? { ...prev, campaigns: [camp, ...prev.campaigns] } : prev
    );
    setNewCampName('');
    setSavedMsg('Draft campaign added locally — click Save Settings to persist.');
  };

  const handleRemoveCampaign = (id: string) => {
    setForm((prev) =>
      prev ? { ...prev, campaigns: prev.campaigns.filter((c) => c.id !== id) } : prev
    );
  };

  const maxSpendRev = Math.max(
    5000,
    ...form.campaigns.map((c) => Math.max(c.spendInr, c.revenueInr))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111315]">
            Marketing &amp; Meta Ads
          </h1>
          <p className="text-xs text-[#525860] mt-1">
            Connect existing Meta Business account, Product Catalogue &amp; Pixel ID, plan campaigns, and inspect demo ROAS reports.
          </p>
        </div>

        <span
          className={`self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-semibold border ${
            form.connectionMode === 'TEST_MODE'
              ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
              : 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]'
          }`}
        >
          {form.connectionMode === 'TEST_MODE' ? 'Test Mode (No Live Spend)' : 'Disconnected (Demo Data)'}
        </span>
      </div>

      <div className="px-4 py-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed">
        <strong>Safe Preview Mode:</strong> No live Meta Marketing API calls, Pixel tracking scripts, catalogue pushes, or ad spend occur in this preview. All Spend, Sales, CPA, and ROAS numbers below are illustrative demo data.
      </div>

      {savedMsg && (
        <div className="p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg text-xs text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* ROAS Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs text-[#6B7280]">Demo Ad Spend</p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {formatINR(totals.spend)}
          </p>
          <p className="text-[11px] text-[#6B7280]">{totals.clicks.toLocaleString('en-IN')} clicks</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs text-[#6B7280]">Demo Attributed Sales</p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#0F5132]">
            {formatINR(totals.revenue)}
          </p>
          <p className="text-[11px] text-[#6B7280]">{totals.purchases} purchases</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs text-[#6B7280]">Demo ROAS</p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {totals.roas.toFixed(2)}×
          </p>
          <p className="text-[11px] text-[#6B7280]">Revenue / Ad Spend</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs text-[#6B7280]">Demo CPA</p>
          <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#111315]">
            {formatINR(totals.cpa)}
          </p>
          <p className="text-[11px] text-[#6B7280]">Per purchase (illustrative)</p>
        </div>
      </div>

      {/* Meta Account / Catalogue / Pixel Form + Feed Readiness */}
      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111315]">
              Existing Meta Account, Catalogue &amp; Pixel IDs
            </h2>
            <Megaphone className="w-4 h-4 text-[#6B7280]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Meta Business Manager ID
              </label>
              <input
                type="text"
                value={form.metaBusinessId}
                onChange={(e) => setForm({ ...form, metaBusinessId: e.target.value.replace(/\D/g, '') })}
                placeholder="e.g. 102938475610293"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Ad Account ID
              </label>
              <input
                type="text"
                value={form.metaAdAccountId}
                onChange={(e) => setForm({ ...form, metaAdAccountId: e.target.value.trim() })}
                placeholder="e.g. act_987654321012345"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Meta Product Catalogue ID
              </label>
              <input
                type="text"
                value={form.metaCatalogId}
                onChange={(e) => setForm({ ...form, metaCatalogId: e.target.value.replace(/\D/g, '') })}
                placeholder="e.g. 445566778899001"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Meta Pixel / Dataset ID
              </label>
              <input
                type="text"
                value={form.metaPixelId}
                onChange={(e) => setForm({ ...form, metaPixelId: e.target.value.replace(/\D/g, '') })}
                placeholder="e.g. 112233445566778"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Events Test Code (optional)
              </label>
              <input
                type="text"
                value={form.testEventCode}
                onChange={(e) => setForm({ ...form, testEventCode: e.target.value.trim() })}
                placeholder="e.g. TEST12345"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Integration Mode
              </label>
              <select
                value={form.connectionMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    connectionMode: e.target.value as 'DISCONNECTED' | 'TEST_MODE',
                  })
                }
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg bg-white"
              >
                <option value="DISCONNECTED">Disconnected (Safe Pilot)</option>
                <option value="TEST_MODE">Test Mode (No Live Spend)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.catalogFeedEnabled}
                onChange={(e) =>
                  setForm({ ...form, catalogFeedEnabled: e.target.checked })
                }
                className="accent-[#0F5132]"
              />
              <span>Stage product feed export for Meta Catalogue</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoSyncEnabled}
                onChange={(e) =>
                  setForm({ ...form, autoSyncEnabled: e.target.checked })
                }
                className="accent-[#0F5132]"
              />
              <span>Enable hourly feed sync (once connected)</span>
            </label>
          </div>

          <p className="text-[11px] text-[#6B7280]">
            Access tokens stay exclusively in server environment variables (<code>META_ADS_ACCESS_TOKEN</code>) — never entered or stored in browser forms.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Marketing Settings'}</span>
          </button>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs">
          <h3 className="font-display text-base font-bold text-[#111315]">
            Catalogue Feed Readiness
          </h3>
          <div className="space-y-2.5">
            <div className="flex justify-between">
              <span className="text-[#525860]">Active Products</span>
              <span className="font-mono font-semibold text-[#111315]">
                {feedSummary?.activeProducts ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#525860]">Active Retail SKUs</span>
              <span className="font-mono font-semibold text-[#111315]">
                {feedSummary?.totalActiveSkus ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#525860]">SKUs with Image</span>
              <span className="font-mono font-semibold text-[#0F5132]">
                {feedSummary?.skusWithImages ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#525860]">Missing Photo SKUs</span>
              <span className="font-mono font-semibold text-[#92400E]">
                {feedSummary?.missingImageSkus ?? 0}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-[#6B7280] pt-2 border-t border-[#F1F1F1] leading-relaxed">
            Replace illustrative demo photos with final Manogyam public HTTPS product images before submitting your Meta product feed.
          </p>
        </div>
      </form>

      {/* Spend vs Attributed Sales Visual Chart */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#111315]">
            Campaign Spend vs. Sales (Demo Figures)
          </h2>
          <div className="flex items-center gap-4 text-[11px] text-[#525860]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#6B7280]" />
              Spend
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0F5132]" />
              Sales
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {form.campaigns.map((camp) => (
            <div key={camp.id} className="space-y-1.5 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold text-[#111315]">{camp.name}</span>
                <span className="font-mono tabular-nums text-[#525860]">
                  Spend {formatINR(camp.spendInr)} → Sales {formatINR(camp.revenueInr)} ({camp.roas.toFixed(2)}× ROAS)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div className="h-2.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#6B7280] rounded-full"
                    style={{ width: `${Math.min(100, (camp.spendInr / maxSpendRev) * 100)}%` }}
                  />
                </div>
                <div className="h-2.5 bg-[#ECFDF5] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F5132] rounded-full"
                    style={{ width: `${Math.min(100, (camp.revenueInr / maxSpendRev) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Campaigns Table + Draft Builder */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#111315]">
            Campaigns ({form.campaigns.length})
          </h2>
          <form onSubmit={handleAddDraftCampaign} className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={newCampName}
              onChange={(e) => setNewCampName(e.target.value)}
              placeholder="New draft campaign name..."
              className="px-3 py-1.5 border border-[#D1D5DB] rounded-lg w-52"
            />
            <select
              value={newCampObj}
              onChange={(e) =>
                setNewCampObj(e.target.value as MetaCampaignRecord['objective'])
              }
              className="px-2.5 py-1.5 border border-[#D1D5DB] rounded-lg bg-white"
            >
              <option>Sales (Catalogue)</option>
              <option>Advantage+ Shopping</option>
              <option>Retargeting</option>
              <option>Traffic</option>
            </select>
            <input
              type="number"
              min={100}
              value={newCampBudget}
              onChange={(e) => setNewCampBudget(e.target.value)}
              placeholder="₹/day"
              className="px-2.5 py-1.5 border border-[#D1D5DB] rounded-lg w-24 font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Draft</span>
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-[#F8F9FA] text-[#6B7280] font-semibold">
              <tr>
                <th className="px-5 py-3">Campaign</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Budget/Day</th>
                <th className="px-4 py-3 text-right">Spend</th>
                <th className="px-4 py-3 text-right">Sales</th>
                <th className="px-4 py-3 text-right">ROAS</th>
                <th className="px-5 py-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F1F1]">
              {form.campaigns.map((camp) => (
                <tr key={camp.id} className="hover:bg-[#FAFAFA]">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-[#111315]">{camp.name}</p>
                    <p className="text-[11px] text-[#6B7280]">{camp.objective}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#F3F4F6] text-[#4B5563] font-medium">
                      {camp.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatINR(camp.dailyBudgetInr)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatINR(camp.spendInr)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-[#0F5132]">
                    {formatINR(camp.revenueInr)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">
                    {camp.roas.toFixed(2)}×
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveCampaign(camp.id)}
                      aria-label={`Remove ${camp.name}`}
                      className="p-1.5 text-[#8C939C] hover:text-[#991B1B] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
