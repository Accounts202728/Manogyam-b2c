import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  PlugZap,
  Save,
  ShieldAlert,
  Video,
} from 'lucide-react';
import {
  IntegrationStatusCard,
  SocialChannelsConfig,
} from '../../types/store';

interface Props {
  integrations: IntegrationStatusCard[];
  socialChannels: SocialChannelsConfig | null;
  totalProductsCount?: number;
  linkedVideosCount?: number;
  onSaveSocialChannels: (
    config: Omit<SocialChannelsConfig, 'updatedAt'>
  ) => Promise<SocialChannelsConfig>;
  onOpenGuidesTab?: () => void;
}

export function AdminIntegrationsPanel({
  integrations,
  socialChannels,
  totalProductsCount = 0,
  linkedVideosCount = 0,
  onSaveSocialChannels,
  onOpenGuidesTab,
}: Props) {
  const [igHandle, setIgHandle] = useState('');
  const [igUrl, setIgUrl] = useState('');
  const [igMode, setIgMode] = useState<'DISCONNECTED' | 'TEST_MODE'>(
    'DISCONNECTED'
  );
  const [igNote, setIgNote] = useState('');

  const [ytHandle, setYtHandle] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytMode, setYtMode] = useState<'DISCONNECTED' | 'TEST_MODE'>(
    'DISCONNECTED'
  );
  const [ytNote, setYtNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!socialChannels) return;
    setIgHandle(socialChannels.instagram.handle);
    setIgUrl(socialChannels.instagram.url);
    setIgMode(socialChannels.instagram.mode);
    setIgNote(socialChannels.instagram.note);
    setYtHandle(socialChannels.youtube.handle);
    setYtUrl(socialChannels.youtube.url);
    setYtMode(socialChannels.youtube.mode);
    setYtNote(socialChannels.youtube.note);
  }, [socialChannels]);

  const handleSaveSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await onSaveSocialChannels({
        instagram: {
          handle: igHandle.trim(),
          url: igUrl.trim(),
          mode: igMode,
          note: igNote.trim(),
        },
        youtube: {
          handle: ytHandle.trim(),
          url: ytUrl.trim(),
          mode: ytMode,
          note: ytNote.trim(),
        },
      });
      setNotice(
        'Saved public Instagram & YouTube links. Both channels remain disconnected / test mode with no live posting or API calls.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save social channel links.'
      );
    } finally {
      setSaving(false);
    }
  };

  const pendingVideos = Math.max(0, totalProductsCount - linkedVideosCount);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111315]">
          Integrations &amp; Connection Status
        </h1>
        <p className="text-xs text-[#525860] mt-1">
          Live payments, WhatsApp OTP, Meta Ads, ERP order sync, Instagram, and YouTube remain disconnected or in test mode during the private pilot.
        </p>
      </div>

      <div className="px-4 py-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed">
        <strong>Security Boundary:</strong> Secret keys and tokens are never shown or entered in browser forms. Indicators below only check whether server environment variables are configured.
      </div>

      {/* Integration Status Cards (including Instagram & YouTube) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {integrations.map((card) => (
          <div
            key={card.id}
            className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#F3F4F6] text-[#111315] flex items-center justify-center shrink-0">
                    <PlugZap className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#111315]">
                      {card.name}
                    </h2>
                    <p className="text-[11px] text-[#6B7280]">{card.category}</p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                    card.mode === 'TEST_MODE'
                      ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                      : 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]'
                  }`}
                >
                  {card.mode === 'TEST_MODE' ? 'Test Mode' : 'Disconnected'}
                </span>
              </div>

              <p className="text-xs text-[#4B5563] leading-relaxed">
                {card.description}
              </p>

              {card.publicLink && (
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono text-[#374151]">
                    {card.publicHandle || card.publicLink}
                  </span>
                  <a
                    href={card.publicLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0F5132] hover:underline shrink-0"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-[#F1F1F1]">
                <p className="text-[11px] font-semibold text-[#111315]">
                  Server Environment Checks
                </p>
                {card.envFlags.map((f) => (
                  <div
                    key={f.key}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <code className="font-mono text-[#525860]">{f.key}</code>
                    {f.configured ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#0F5132]">
                        <CheckCircle2 className="w-3 h-3" />
                        Set
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-[#6B7280]">
                        <ShieldAlert className="w-3 h-3" />
                        Not Set
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1 pt-2 border-t border-[#F1F1F1]">
                <p className="text-[11px] font-semibold text-[#111315]">
                  Go-Live Checklist
                </p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#525860]">
                  {card.checklist.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F1F1F1] flex items-center justify-between text-[11px] text-[#6B7280]">
              <span>{card.lastActivityLabel}</span>
              <span className="font-semibold text-[#111315]">No Live Calls</span>
            </div>
          </div>
        ))}
      </div>

      {/* Product Guide & Video Management Shortcut Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#0F5132] flex items-center justify-center shrink-0">
            <Video className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#111315]">
              Product Guide &amp; Video Management
            </h2>
            <p className="text-xs text-[#525860]">
              Manage how-to guides, safety notes, FAQs, and allowlisted HTTPS YouTube / Vimeo links for all{' '}
              <strong>{totalProductsCount}</strong> products ({linkedVideosCount} video(s) linked,{' '}
              {pendingVideos} pending). Videos load on demand only — no autoplay.
            </p>
          </div>
        </div>
        {onOpenGuidesTab && (
          <button
            type="button"
            onClick={onOpenGuidesTab}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Open Guides &amp; Videos</span>
          </button>
        )}
      </div>

      {/* Instagram & YouTube Public Profile Links Form */}
      <form
        onSubmit={handleSaveSocial}
        className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-5 text-xs"
      >
        <div>
          <h2 className="font-display text-base font-bold text-[#111315]">
            Instagram &amp; YouTube Public Profile Links
          </h2>
          <p className="text-[11px] text-[#525860] mt-1">
            Leave blank if not yet ready for the storefront footer. Only HTTPS links to{' '}
            <code className="font-mono">instagram.com</code> and{' '}
            <code className="font-mono">youtube.com</code> are accepted. No posting, OAuth, or API tokens are connected here.
          </p>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Instagram */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-bold text-[#111315] text-sm">Instagram</p>
              <select
                value={igMode}
                onChange={(e) =>
                  setIgMode(e.target.value as 'DISCONNECTED' | 'TEST_MODE')
                }
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#D1D5DB] rounded"
              >
                <option value="DISCONNECTED">Disconnected</option>
                <option value="TEST_MODE">Test Mode</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Public Handle (optional)
              </label>
              <input
                type="text"
                value={igHandle}
                onChange={(e) => setIgHandle(e.target.value)}
                placeholder="@yourhandle"
                className="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                HTTPS Profile URL (optional)
              </label>
              <input
                type="url"
                value={igUrl}
                onChange={(e) => setIgUrl(e.target.value)}
                placeholder="https://www.instagram.com/yourhandle/"
                className="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-lg font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Owner Notes
              </label>
              <input
                type="text"
                value={igNote}
                onChange={(e) => setIgNote(e.target.value)}
                placeholder="e.g., Awaiting verified brand handle"
                className="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-lg"
              />
            </div>
          </div>

          {/* YouTube */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-bold text-[#111315] text-sm">YouTube</p>
              <select
                value={ytMode}
                onChange={(e) =>
                  setYtMode(e.target.value as 'DISCONNECTED' | 'TEST_MODE')
                }
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#D1D5DB] rounded"
              >
                <option value="DISCONNECTED">Disconnected</option>
                <option value="TEST_MODE">Test Mode</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Public Channel Handle (optional)
              </label>
              <input
                type="text"
                value={ytHandle}
                onChange={(e) => setYtHandle(e.target.value)}
                placeholder="@yourchannel"
                className="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                HTTPS Channel URL (optional)
              </label>
              <input
                type="url"
                value={ytUrl}
                onChange={(e) => setYtUrl(e.target.value)}
                placeholder="https://www.youtube.com/@yourchannel"
                className="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-lg font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Owner Notes
              </label>
              <input
                type="text"
                value={ytNote}
                onChange={(e) => setYtNote(e.target.value)}
                placeholder="e.g., How-to videos uploaded later"
                className="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#111315] hover:bg-[#272B30] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Social Profile Links'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
