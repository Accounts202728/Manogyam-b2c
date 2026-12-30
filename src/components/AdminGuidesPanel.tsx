import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Plus,
  Save,
  Trash2,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  Product,
  ProductGuide,
  ProductGuideFaq,
  SocialChannelsConfig,
} from '../types/store';
import { parseApprovedVideoUrl } from '../utils/video';

interface AdminGuidesPanelProps {
  products: Product[];
  onSaveGuide: (productId: string, guide: ProductGuide) => Promise<void>;
  socialChannels?: SocialChannelsConfig | null;
}

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function AdminGuidesPanel({
  products,
  onSaveGuide,
  socialChannels,
}: AdminGuidesPanelProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id ?? ''
  );

  const selectedProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0] ?? null;

  const [summary, setSummary] = useState('');
  const [howToUseText, setHowToUseText] = useState('');
  const [assemblyText, setAssemblyText] = useState('');
  const [careText, setCareText] = useState('');
  const [safetyText, setSafetyText] = useState('');
  const [faqs, setFaqs] = useState<ProductGuideFaq[]>([]);
  const [approvedVideoUrl, setApprovedVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [isDemoGuide, setIsDemoGuide] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProduct) return;
    const g = selectedProduct.guide;
    setSummary(
      g?.summary ??
        `Usage, setup, care, and safety guide for ${selectedProduct.name}.`
    );
    setHowToUseText((g?.howToUseSteps ?? []).join('\n'));
    setAssemblyText((g?.assemblySteps ?? []).join('\n'));
    setCareText((g?.careAndMaintenance ?? []).join('\n'));
    setSafetyText((g?.safetyNotes ?? []).join('\n'));
    setFaqs(g?.faqs ? g.faqs.map((f) => ({ ...f })) : []);
    setApprovedVideoUrl(g?.approvedVideoUrl ?? '');
    setVideoTitle(g?.videoTitle ?? '');
    setIsDemoGuide(g?.isDemoGuide ?? true);
    setError(null);
    setSavedNotice(null);
  }, [selectedProduct?.id, selectedProduct?.guide?.updatedAt]);

  if (!selectedProduct) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-sm text-[#525860]">
        No products available to configure guides.
      </div>
    );
  }

  const parsedVideo = parseApprovedVideoUrl(approvedVideoUrl);
  const videoStatusLabel =
    parsedVideo === 'INVALID'
      ? 'Invalid or unapproved video URL (use HTTPS YouTube or Vimeo link without autoplay)'
      : parsedVideo
      ? `Approved ${parsedVideo.provider} link (${parsedVideo.videoId}) — manual play only`
      : 'Empty — storefront will honestly display "Video coming soon"';

  const handleFaqChange = (
    idx: number,
    field: 'question' | 'answer',
    value: string
  ) => {
    setFaqs((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleAddFaq = () => {
    if (faqs.length >= 10) return;
    setFaqs((prev) => [...prev, { question: '', answer: '' }]);
  };

  const handleRemoveFaq = (idx: number) => {
    setFaqs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (parsedVideo === 'INVALID') {
      setError(
        'Approved Video URL must be a valid HTTPS YouTube or Vimeo link without autoplay or raw embed HTML.'
      );
      return;
    }

    const cleanFaqs = faqs
      .map((f) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
      }))
      .filter((f) => f.question.length > 0 || f.answer.length > 0);

    const payload: ProductGuide = {
      summary: summary.trim(),
      howToUseSteps: linesToArray(howToUseText),
      assemblySteps: linesToArray(assemblyText),
      careAndMaintenance: linesToArray(careText),
      safetyNotes: linesToArray(safetyText),
      faqs: cleanFaqs,
      approvedVideoUrl: approvedVideoUrl.trim() || undefined,
      videoTitle: videoTitle.trim() || undefined,
      isDemoGuide,
    };

    setSaving(true);
    try {
      await onSaveGuide(selectedProduct.id, payload);
      setSavedNotice(
        `Saved guide for ${selectedProduct.name} (audited in server trail).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save product guide.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#111315] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0F5132]" />
            <span>Product Guides &amp; Approved Video Controls</span>
          </h2>
          <p className="text-xs text-[#525860] mt-1 leading-relaxed">
            Manage written How to Use, Assembly, Care, Safety, FAQs, and allowlisted
            HTTPS video links (YouTube / Vimeo only, no autoplay or arbitrary embeds).
            Every change is server-validated and logged to the Audit Trail.
          </p>
        </div>
        {(socialChannels?.youtube.url || socialChannels?.instagram.url) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
            {socialChannels.youtube.url && (
              <a
                href={socialChannels.youtube.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-md border border-[#D1D5DB] bg-[#F8FAFC] font-semibold text-[#111315] hover:bg-[#F3F4F6]"
              >
                YouTube Channel
              </a>
            )}
            {socialChannels.instagram.url && (
              <a
                href={socialChannels.instagram.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-md border border-[#D1D5DB] bg-[#F8FAFC] font-semibold text-[#111315] hover:bg-[#F3F4F6]"
              >
                Instagram Profile
              </a>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Product Selector List */}
        <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#FAFAFA]">
            <p className="text-xs font-semibold text-[#111315]">
              Catalog Products ({products.length})
            </p>
          </div>
          <div className="divide-y divide-[#F0F1F3] max-h-[640px] overflow-y-auto">
            {products.map((prod) => {
              const active = prod.id === selectedProduct.id;
              const video = parseApprovedVideoUrl(prod.guide?.approvedVideoUrl);
              const hasVideo = Boolean(video && video !== 'INVALID');
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setSelectedProductId(prod.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    active ? 'bg-[#0F5132]/8' : 'hover:bg-[#FAFAFA]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#111315] leading-snug">
                    {prod.name}
                  </p>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    {prod.brand} · {prod.category}
                  </p>
                  <p className="text-[11px] font-mono text-[#525860] mt-0.5 truncate">
                    {prod.variants.map((v) => v.sku).join(', ')}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-[10px] font-medium">
                    <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151]">
                      {prod.guide
                        ? prod.guide.isDemoGuide
                          ? 'Demo Guide'
                          : 'Approved Guide'
                        : 'No Guide'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                        hasVideo
                          ? 'bg-[#0F5132]/10 text-[#0F5132]'
                          : 'bg-[#F3F4F6] text-[#6B7280]'
                      }`}
                    >
                      {hasVideo ? (
                        <>
                          <Video className="w-3 h-3" />
                          <span>Video Linked</span>
                        </>
                      ) : (
                        <>
                          <VideoOff className="w-3 h-3" />
                          <span>Coming Soon</span>
                        </>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Guide Editor Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-5 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E5E7EB]">
            <div>
              <p className="text-[11px] text-[#6B7280]">
                {selectedProduct.brand} · {selectedProduct.category} · SKUs:{' '}
                <span className="font-mono">
                  {selectedProduct.variants.map((v) => v.sku).join(', ')}
                </span>
              </p>
              <h3 className="font-display text-base font-bold text-[#111315] mt-0.5">
                {selectedProduct.name}
              </h3>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={isDemoGuide}
                onChange={(e) => setIsDemoGuide(e.target.checked)}
                className="rounded border-[#D1D5DB]"
              />
              <span>Label as Demo Guide</span>
            </label>
          </div>

          {/* Approved Video Section */}
          <div className="p-4 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#111315]">
                Approved Product Video URL (Allowlisted HTTPS Providers Only)
              </p>
              {approvedVideoUrl && (
                <button
                  type="button"
                  onClick={() => setApprovedVideoUrl('')}
                  className="text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Clear Video URL
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  YouTube or Vimeo HTTPS URL (optional)
                </label>
                <input
                  type="url"
                  value={approvedVideoUrl}
                  onChange={(e) => setApprovedVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or leave empty"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  Video Title (optional)
                </label>
                <input
                  type="text"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="e.g., How to Use & Care Walkthrough"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D1D5DB] rounded-lg"
                />
              </div>
            </div>

            <p
              className={`text-[11px] font-medium ${
                parsedVideo === 'INVALID'
                  ? 'text-[#B91C1C]'
                  : parsedVideo
                  ? 'text-[#0F5132]'
                  : 'text-[#525860]'
              }`}
            >
              {videoStatusLabel}
            </p>
          </div>

          {/* Written Guide Fields */}
          <div>
            <label className="block font-semibold text-[#111315] mb-1">
              Guide Summary
            </label>
            <textarea
              required
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                How to Use Steps (one step per line)
              </label>
              <textarea
                required
                rows={5}
                value={howToUseText}
                onChange={(e) => setHowToUseText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Assembly &amp; Setup Steps (one per line, optional)
              </label>
              <textarea
                rows={5}
                value={assemblyText}
                onChange={(e) => setAssemblyText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Care &amp; Maintenance (one note per line)
              </label>
              <textarea
                required
                rows={5}
                value={careText}
                onChange={(e) => setCareText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Safety Guidance (one note per line)
              </label>
              <textarea
                required
                rows={5}
                value={safetyText}
                onChange={(e) => setSafetyText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg leading-relaxed"
              />
            </div>
          </div>

          {/* FAQs Editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#111315]">
                Product FAQs ({faqs.length}/10)
              </label>
              <button
                type="button"
                onClick={handleAddFaq}
                disabled={faqs.length >= 10}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#111315] bg-[#F3F4F6] hover:bg-[#E5E7EB] disabled:opacity-50 rounded-md cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add FAQ</span>
              </button>
            </div>

            {faqs.length === 0 ? (
              <p className="text-[11px] text-[#6B7280]">
                No FAQs added yet. Click &ldquo;Add FAQ&rdquo; to add common usage
                questions.
              </p>
            ) : (
              <div className="space-y-2.5">
                {faqs.map((faq, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={faq.question}
                        onChange={(e) =>
                          handleFaqChange(idx, 'question', e.target.value)
                        }
                        placeholder="Question"
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#D1D5DB] rounded"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFaq(idx)}
                        aria-label="Remove FAQ"
                        className="p-1.5 text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={faq.answer}
                      onChange={(e) =>
                        handleFaqChange(idx, 'answer', e.target.value)
                      }
                      placeholder="Answer"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D1D5DB] rounded"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B] font-medium">
              {error}
            </div>
          )}

          {savedNotice && (
            <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg text-xs text-[#065F46] font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving || parsedVideo === 'INVALID'}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Guide...' : 'Save Guide & Video'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
