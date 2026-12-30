import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  Image as ImageIcon,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { SeoRedirectRule, WebsiteConfig } from '../../types/store';

interface Props {
  config: WebsiteConfig | null;
  sitemapXml: string;
  robotsTxt: string;
  onSave: (next: Omit<WebsiteConfig, 'updatedAt'>) => Promise<void>;
}

export function AdminWebsiteSeoPanel({
  config,
  sitemapXml,
  robotsTxt,
  onSave,
}: Props) {
  const [form, setForm] = useState<Omit<WebsiteConfig, 'updatedAt'> | null>(null);
  const [announcementsText, setAnnouncementsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add redirect rule inputs
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);

  useEffect(() => {
    if (config) {
      const { updatedAt: _u, ...rest } = config;
      setForm(rest);
      setAnnouncementsText(rest.announcementMessages.join('\n'));
    }
  }, [config]);

  if (!form) {
    return (
      <div className="p-8 bg-white border border-[#E5E7EB] rounded-xl text-xs text-[#6B7280]">
        Loading website &amp; SEO configuration...
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const lines = announcementsText
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length >= 4)
        .slice(0, 5);
      if (lines.length === 0) {
        throw new Error('Provide at least one announcement bar message.');
      }
      await onSave({
        ...form,
        announcementMessages: lines,
      });
      setSavedMsg('Saved Website, Brand Logo, 10% Popup & SEO settings. Storefront updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRedirect = () => {
    const cleanFrom = fromPath.trim();
    const cleanTo = toPath.trim();
    if (!cleanFrom.startsWith('/') || !cleanTo.startsWith('/')) {
      setErrorMsg('Both redirect paths must start with "/".');
      return;
    }
    const rule: SeoRedirectRule = {
      id: `redir-${Date.now()}`,
      fromPath: cleanFrom,
      toPath: cleanTo,
      statusCode,
      active: true,
    };
    setForm((prev) =>
      prev ? { ...prev, redirects: [...prev.redirects, rule] } : prev
    );
    setFromPath('');
    setToPath('');
    setErrorMsg(null);
  };

  const downloadTextFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111315]">
            Website, Brand Logo &amp; SEO
          </h1>
          <p className="text-xs text-[#525860] mt-1">
            Replace brand logo easily, tune storefront copy and the 10% first-order signup popup, manage SEO metadata, sitemap, and URL redirects.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Website & SEO'}</span>
        </button>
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

      {/* Brand Identity & Logo Replacement */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#111315]">
            Brand Identity &amp; Logo Replacement
          </h2>
          <ImageIcon className="w-4 h-4 text-[#6B7280]" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#111315] mb-1">
                  Display Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={form.brandDisplayName}
                  onChange={(e) => setForm({ ...form, brandDisplayName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111315] mb-1">
                  Brand Logo URL (HTTPS, /assets/aistudio/*, or /assets/catalogue/*)
                </label>
                <input
                  type="text"
                  value={form.logoUrl}
                  onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                  placeholder="/assets/aistudio/Manogyam-original-logo_ebafe938.png"
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Announcement Bar Messages (one per line, max 5)
              </label>
              <textarea
                rows={3}
                value={announcementsText}
                onChange={(e) => setAnnouncementsText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg"
              />
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl p-4 text-center space-y-2">
            <p className="text-[11px] font-medium text-[#6B7280]">Header Logo Preview</p>
            <div className="h-14 flex items-center justify-center bg-white rounded-lg border border-[#E5E7EB] px-3">
              {form.logoUrl ? (
                <img
                  src={form.logoUrl}
                  alt={form.brandDisplayName}
                  referrerPolicy="no-referrer"
                  className="max-h-9 max-w-[180px] object-contain"
                />
              ) : (
                <span className="font-display text-lg font-bold tracking-[0.06em] text-[#181A1B]">
                  {form.brandDisplayName || 'MANOGYAM'}
                </span>
              )}
            </div>
            <p className="text-[10px] text-[#6B7280]">
              Supports local /assets/aistudio/* or /assets/catalogue/* paths and verified HTTPS PNG/SVG/WebP URLs.
            </p>
          </div>
        </div>
      </div>

      {/* First-Order 10% Signup Popup */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#111315]">
              First-Order Signup Popup (10% Off)
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Captures email or mobile leads in demo mode and reveals coupon without sending live messages.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.firstOrderPopupEnabled}
              onChange={(e) =>
                setForm({ ...form, firstOrderPopupEnabled: e.target.checked })
              }
              className="accent-[#0F5132]"
            />
            <span>Enabled</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-[#111315] mb-1">
              Discount %
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={form.firstOrderDiscountPercent}
              onChange={(e) =>
                setForm({
                  ...form,
                  firstOrderDiscountPercent: Number(e.target.value) || 10,
                })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#111315] mb-1">
              Promo Code
            </label>
            <input
              type="text"
              value={form.firstOrderPromoCode}
              onChange={(e) =>
                setForm({ ...form, firstOrderPromoCode: e.target.value.toUpperCase() })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#111315] mb-1">
              Popup Headline
            </label>
            <input
              type="text"
              value={form.firstOrderHeadline}
              onChange={(e) => setForm({ ...form, firstOrderHeadline: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-[#111315] mb-1">
            Popup Supporting Text
          </label>
          <input
            type="text"
            value={form.firstOrderSubtext}
            onChange={(e) => setForm({ ...form, firstOrderSubtext: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
          />
        </div>
      </div>

      {/* SEO Titles, Meta Descriptions, URLs, Sitemap & Robots */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#111315]">
            SEO Metadata, Canonical URL, Sitemap &amp; Robots
          </h2>
          <Globe className="w-4 h-4 text-[#6B7280]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-semibold text-[#111315] mb-1">
              Default SEO Title ({form.seoSiteTitle.length}/90)
            </label>
            <input
              type="text"
              maxLength={90}
              value={form.seoSiteTitle}
              onChange={(e) => setForm({ ...form, seoSiteTitle: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#111315] mb-1">
              Canonical Base URL (HTTPS)
            </label>
            <input
              type="url"
              value={form.canonicalBaseUrl}
              onChange={(e) => setForm({ ...form, canonicalBaseUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#111315] mb-1">
            Meta Description ({form.seoMetaDescription.length}/220)
          </label>
          <textarea
            rows={2}
            maxLength={220}
            value={form.seoMetaDescription}
            onChange={(e) => setForm({ ...form, seoMetaDescription: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
          />
        </div>

        <div className="flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.sitemapEnabled}
              onChange={(e) => setForm({ ...form, sitemapEnabled: e.target.checked })}
              className="accent-[#0F5132]"
            />
            <span>Generate dynamic /sitemap.xml</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.robotsIndexable}
              onChange={(e) => setForm({ ...form, robotsIndexable: e.target.checked })}
              className="accent-[#0F5132]"
            />
            <span>Allow search indexing (keep off during private preview)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#111315]">Live /sitemap.xml Preview</span>
              <button
                type="button"
                onClick={() => downloadTextFile('sitemap.xml', sitemapXml, 'application/xml')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F5132] hover:underline cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Download
              </button>
            </div>
            <pre className="p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-[10px] font-mono overflow-x-auto max-h-40">
              {sitemapXml}
            </pre>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#111315]">Live /robots.txt Preview</span>
              <button
                type="button"
                onClick={() => downloadTextFile('robots.txt', robotsTxt, 'text/plain')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F5132] hover:underline cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Download
              </button>
            </div>
            <pre className="p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg text-[10px] font-mono overflow-x-auto max-h-40">
              {robotsTxt}
            </pre>
          </div>
        </div>
      </div>

      {/* URL Redirects Manager */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs">
        <h2 className="font-display text-base font-bold text-[#111315]">
          301 / 302 URL Redirects
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={fromPath}
            onChange={(e) => setFromPath(e.target.value)}
            placeholder="/old-path"
            className="sm:col-span-4 px-3 py-2 border border-[#D1D5DB] rounded-lg font-mono"
          />
          <input
            type="text"
            value={toPath}
            onChange={(e) => setToPath(e.target.value)}
            placeholder="/new-path"
            className="sm:col-span-4 px-3 py-2 border border-[#D1D5DB] rounded-lg font-mono"
          />
          <select
            value={statusCode}
            onChange={(e) => setStatusCode(Number(e.target.value) as 301 | 302)}
            className="sm:col-span-2 px-2.5 py-2 border border-[#D1D5DB] rounded-lg bg-white"
          >
            <option value={301}>301 Permanent</option>
            <option value={302}>302 Temporary</option>
          </select>
          <button
            type="button"
            onClick={handleAddRedirect}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        <div className="divide-y divide-[#F1F1F1] border border-[#E5E7EB] rounded-lg overflow-hidden">
          {form.redirects.map((r) => (
            <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0 font-mono text-[11px] flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#111315]">{r.fromPath}</span>
                <span className="text-[#9CA3AF]">→</span>
                <span className="text-[#0F5132]">{r.toPath}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#4B5563]">
                  {r.statusCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    redirects: form.redirects.filter((x) => x.id !== r.id),
                  })
                }
                aria-label={`Delete redirect ${r.fromPath}`}
                className="p-1 text-[#8C939C] hover:text-[#991B1B] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {form.redirects.length === 0 && (
            <p className="px-4 py-4 text-center text-[#6B7280]">No redirects configured.</p>
          )}
        </div>
      </div>
    </form>
  );
}
