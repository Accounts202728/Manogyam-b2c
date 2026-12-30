import React, { useEffect, useState } from 'react';
import { Check, Copy, Sparkles, Tag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../utils/api';

const DISMISS_KEY = 'mng_first_order_dismissed_v1';

interface FirstOrderPopupProps {
  manualOpen: boolean;
  onCloseManual: () => void;
}

export function FirstOrderPopup({
  manualOpen,
  onCloseManual,
}: FirstOrderPopupProps) {
  const {
    view,
    isCartOpen,
    publicWebsiteConfig,
    setAppliedPromoCode,
    pushToast,
  } = useStore();

  const [autoOpen, setAutoOpen] = useState(false);
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{
    promoCode: string;
    discountPercent: number;
    alreadyRegistered: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const enabled = publicWebsiteConfig?.firstOrderPopupEnabled ?? true;
  const discountPercent = publicWebsiteConfig?.firstOrderDiscountPercent ?? 10;
  const promoCode = publicWebsiteConfig?.firstOrderPromoCode || 'WELCOME10';
  const headline =
    publicWebsiteConfig?.firstOrderHeadline ||
    `Get ${discountPercent}% off your first order`;
  const subtext =
    publicWebsiteConfig?.firstOrderSubtext ||
    'Enter your email or 10-digit WhatsApp/mobile number to unlock your demo welcome coupon.';

  useEffect(() => {
    if (!enabled || view === 'admin') return;
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
    const timer = window.setTimeout(() => {
      setAutoOpen(true);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [enabled, view]);

  const isVisible =
    view !== 'admin' && !isCartOpen && (manualOpen || (enabled && autoOpen));

  if (!isVisible) return null;

  const dismiss = () => {
    setAutoOpen(false);
    onCloseManual();
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = contact.trim();
    if (!trimmed) {
      setError('Enter an email address or 10-digit Indian mobile number.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        promoCode: string;
        discountPercent: number;
        alreadyRegistered: boolean;
      }>('/api/marketing/first-order-signup', {
        method: 'POST',
        body: { contact: trimmed, source: manualOpen ? 'footer_cta' : 'popup' },
      });
      setRevealed({
        promoCode: res.promoCode,
        discountPercent: res.discountPercent,
        alreadyRegistered: res.alreadyRegistered,
      });
      try {
        window.localStorage.setItem(DISMISS_KEY, '1');
      } catch {
        // Ignore storage failures
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save signup right now.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApplyAndCopy = async () => {
    const code = revealed?.promoCode || promoCode;
    setAppliedPromoCode(code);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard optional inside sandboxed iframes
    }
    pushToast(
      `Coupon ${code} ready`,
      `${revealed?.discountPercent ?? discountPercent}% off applied for your bag quote (demo).`,
      'success'
    );
    dismiss();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-order-popup-title"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={dismiss}
      />

      <div className="relative z-10 w-full max-w-md bg-white border border-[#E7E4DE] rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-[#111315] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#A7E3C6] tracking-wide uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Welcome Offer · Demo Preview</span>
            </div>
            <h2
              id="first-order-popup-title"
              className="font-display text-xl font-bold leading-tight"
            >
              {headline}
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close first-order offer"
            className="w-8 h-8 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {!revealed ? (
            <>
              <p className="text-xs sm:text-sm text-[#525860] leading-relaxed">
                {subtext}
              </p>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="first-order-contact"
                    className="block text-xs font-semibold text-[#181A1B] mb-1"
                  >
                    Email or 10-digit Mobile Number
                  </label>
                  <input
                    id="first-order-contact"
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => {
                      setContact(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="you@example.com or 9876543210"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D4CC] rounded-lg focus:outline-none focus:border-[#15573E]"
                  />
                </div>

                {error && (
                  <p className="text-xs font-medium text-[#B91C1C]">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {busy
                    ? 'Unlocking code...'
                    : `Unlock ${discountPercent}% Off Code`}
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#6B7280]">
                <span>Demo preview · No WhatsApp/email sent</span>
                <button
                  type="button"
                  onClick={dismiss}
                  className="font-medium text-[#374151] hover:underline cursor-pointer"
                >
                  No thanks
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-center space-y-1.5">
                <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  <span>
                    {revealed.alreadyRegistered
                      ? 'You already unlocked this welcome code'
                      : `${revealed.discountPercent}% first-order code unlocked`}
                  </span>
                </p>
                <p className="font-mono text-2xl font-bold tracking-[0.08em] text-[#111315]">
                  {revealed.promoCode}
                </p>
                <p className="text-[11px] text-[#166534]">
                  Min order ₹499 · Max discount ₹500 · Demo checkout only
                </p>
              </div>

              <button
                type="button"
                onClick={handleApplyAndCopy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#111315] hover:bg-[#15573E] rounded-lg transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Copy &amp; Apply to Bag</span>
              </button>

              <p className="text-[11px] text-center text-[#6B7280]">
                Demo preview only — no SMS, WhatsApp, or marketing email was sent.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
