/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { FirstOrderPopup } from './components/FirstOrderPopup';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { ToastStack } from './components/ToastStack';
import { StoreProvider, useStore } from './context/StoreContext';
import { InfoPageId } from './data/business';
import { formatINR } from './utils/commerce';

// Code-split secondary views so the initial landing bundle stays fast on mobile
const CatalogueView = lazy(() =>
  import('./components/CatalogueView').then((m) => ({ default: m.CatalogueView }))
);
const ProductDetailView = lazy(() =>
  import('./components/ProductDetailView').then((m) => ({
    default: m.ProductDetailView,
  }))
);
const ProductGuidesView = lazy(() =>
  import('./components/ProductGuidesView').then((m) => ({
    default: m.ProductGuidesView,
  }))
);
const AccountView = lazy(() =>
  import('./components/AccountView').then((m) => ({ default: m.AccountView }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const InfoPageView = lazy(() =>
  import('./components/InfoPageView').then((m) => ({ default: m.InfoPageView }))
);

const INFO_PAGE_SET = new Set<string>([
  'about',
  'contact',
  'privacy',
  'terms',
  'shipping',
  'returns',
]);

const PROMO_MESSAGES = [
  'Private preview · Illustrative demo photos, prices & mock checkout only',
  'Dispatched from Sadopur (Dadri, UP) & Malur (Bengaluru) hubs',
  'Support: +91 8512828888 · info@manogyam.com · WhatsApp setup pending',
];

function ViewFallback() {
  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="animate-pulse space-y-4">
        <div className="h-6 w-48 bg-[#EFECE6] rounded" />
        <div className="h-4 w-80 max-w-full bg-[#EFECE6] rounded" />
        <div className="h-56 w-full bg-[#EFECE6] rounded-xl" />
      </div>
    </div>
  );
}

function PromoAnnouncementBar() {
  const { runtime, publicWebsiteConfig } = useStore();
  const [idx, setIdx] = useState(0);
  const isSynthetic = !runtime || runtime.mode === 'SYNTHETIC_DEMO';

  const configured =
    publicWebsiteConfig?.announcementMessages?.filter((m) => m.trim().length > 0) ??
    [];

  const messages =
    configured.length > 0
      ? configured
      : isSynthetic
      ? PROMO_MESSAGES
      : [
          'Private B2C pilot preview · Mock checkout only',
          'Dispatched from Sadopur (Dadri, UP) & Malur (Bengaluru) hubs',
          'Support: +91 8512828888 · info@manogyam.com · WhatsApp setup pending',
        ];

  const safeIdx = idx % messages.length;

  return (
    <div className="bg-[#111315] text-[#F5F3EF] text-[11px] leading-none h-8 sm:h-9 px-3 sm:px-6 flex items-center">
      <div className="max-w-[1280px] mx-auto w-full flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setIdx((i) => (i - 1 + messages.length) % messages.length)}
          aria-label="Previous announcement"
          className="w-6 h-6 inline-flex items-center justify-center text-white/60 hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <p className="text-center truncate font-medium tracking-[0.01em] flex-1 min-w-0">
          {messages[safeIdx]}
        </p>

        <button
          type="button"
          onClick={() => setIdx((i) => (i + 1) % messages.length)}
          aria-label="Next announcement"
          className="w-6 h-6 inline-flex items-center justify-center text-white/60 hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function MobileStickyBagBar() {
  const { view, cartItemCount, cartSummary, cartQuoteStatus, setIsCartOpen } =
    useStore();
  // ProductDetailView renders its own dedicated compact buy bar
  if (view === 'product' || view === 'admin' || cartItemCount === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/95 backdrop-blur-md border-t border-[#E7E4DE] px-3 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold tabular-nums text-[#181A1B] leading-tight">
            {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} ·{' '}
            {cartQuoteStatus === 'ready'
              ? formatINR(cartSummary.grandTotal)
              : cartQuoteStatus === 'error'
              ? 'Pricing unavailable'
              : 'Calculating...'}
          </p>
          <p className="text-[11px] text-[#5C6268] truncate">
            Demo price · Est. GST · Mock checkout
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>View Bag</span>
        </button>
      </div>
    </div>
  );
}

function AppShell() {
  const { view, cartItemCount, publicWebsiteConfig } = useStore();
  const [offerOpen, setOfferOpen] = useState(false);

  useEffect(() => {
    if (!publicWebsiteConfig) return;
    if (publicWebsiteConfig.seoSiteTitle) {
      document.title = publicWebsiteConfig.seoSiteTitle;
    }
    const setMeta = (selector: string, content: string) => {
      if (!content) return;
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', publicWebsiteConfig.seoMetaDescription);
    setMeta('meta[property="og:title"]', publicWebsiteConfig.seoSiteTitle);
    setMeta(
      'meta[property="og:description"]',
      publicWebsiteConfig.seoMetaDescription
    );
  }, [publicWebsiteConfig]);

  if (view === 'admin') {
    return (
      <div className="min-h-screen w-full overflow-x-clip bg-[#FAF8F5] text-[#181A1B]">
        <PromoAnnouncementBar />
        <Suspense fallback={<ViewFallback />}>
          <AdminDashboard />
        </Suspense>
        <ToastStack />
      </div>
    );
  }

  const hasMobileStickyBar = view !== 'product' && cartItemCount > 0;
  const isInfoPage = INFO_PAGE_SET.has(view);

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip flex flex-col bg-[#FAF8F5] text-[#181A1B] ${
        hasMobileStickyBar ? 'pb-16 md:pb-0' : ''
      }`}
    >
      <PromoAnnouncementBar />
      <Header />
      <div className="flex-1 min-w-0">
        {view === 'home' && <HomeView />}
        {view !== 'home' && (
          <Suspense fallback={<ViewFallback />}>
            {view === 'catalogue' && <CatalogueView />}
            {view === 'guides' && <ProductGuidesView />}
            {view === 'product' && <ProductDetailView />}
            {view === 'account' && <AccountView />}
            {isInfoPage && <InfoPageView page={view as InfoPageId} />}
          </Suspense>
        )}
      </div>
      <Footer onOpenOffer={() => setOfferOpen(true)} />
      <MobileStickyBagBar />
      <CartDrawer />
      <FirstOrderPopup
        manualOpen={offerOpen}
        onCloseManual={() => setOfferOpen(false)}
      />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
