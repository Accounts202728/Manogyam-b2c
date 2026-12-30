import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import {
  BUSINESS_INFO,
  INFO_PAGE_NAV,
  WAREHOUSE_HUB_LIST,
} from '../data/business';

interface FooterProps {
  onOpenOffer?: () => void;
}

export function Footer({ onOpenOffer }: FooterProps) {
  const {
    openCatalogue,
    openGuides,
    openAccount,
    user,
    setView,
    publicWebsiteConfig,
  } = useStore();
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [publicWebsiteConfig?.logoUrl]);

  const brandName = publicWebsiteConfig?.brandDisplayName || 'MANOGYAM';
  const defaultLogoUrl = '/assets/aistudio/Manogyam-original-logo_ebafe938.png';
  const logoUrl = !logoError
    ? publicWebsiteConfig?.logoUrl || defaultLogoUrl
    : '';

  const goInfo = (page: (typeof INFO_PAGE_NAV)[number]['id']) => {
    setView(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-white border-t border-[#E7E4DE] mt-10">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-[#E7E4DE]">
          {/* Brand & Support */}
          <div className="lg:col-span-3 space-y-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={brandName}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-11 max-w-[180px] object-contain"
              />
            ) : (
              <p className="font-display text-lg font-bold tracking-[0.06em] text-[#181A1B]">
                {brandName}
              </p>
            )}
            <p className="text-xs text-[#5C6268] leading-relaxed">
              {BUSINESS_INFO.legalName}. Private B2C storefront preview aligned
              with{' '}
              <a
                href={BUSINESS_INFO.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#15573E] font-medium hover:underline"
              >
                manogyam.com
              </a>
              .
            </p>
            <div className="pt-1 space-y-1 text-xs text-[#374151]">
              <p>
                Support:{' '}
                <a
                  href={BUSINESS_INFO.supportPhoneHref}
                  className="font-mono font-medium hover:text-[#15573E]"
                >
                  {BUSINESS_INFO.supportPhone}
                </a>
              </p>
              <p>
                Email:{' '}
                <a
                  href={BUSINESS_INFO.supportEmailHref}
                  className="font-medium hover:text-[#15573E]"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>
              </p>
              <p className="text-[11px] text-[#6B7280]">
                WhatsApp: {BUSINESS_INFO.whatsappStatus}
              </p>
              {(publicWebsiteConfig?.instagramUrl ||
                publicWebsiteConfig?.youtubeUrl) && (
                <div className="pt-2 flex flex-wrap items-center gap-3 text-[11px]">
                  {publicWebsiteConfig?.instagramUrl && (
                    <a
                      href={publicWebsiteConfig.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#15573E] hover:underline"
                    >
                      Instagram
                      {publicWebsiteConfig.instagramHandle
                        ? ` (${publicWebsiteConfig.instagramHandle})`
                        : ''}
                    </a>
                  )}
                  {publicWebsiteConfig?.youtubeUrl && (
                    <a
                      href={publicWebsiteConfig.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#15573E] hover:underline"
                    >
                      YouTube
                      {publicWebsiteConfig.youtubeHandle
                        ? ` (${publicWebsiteConfig.youtubeHandle})`
                        : ''}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Shop & Account */}
          <div className="lg:col-span-2 space-y-2.5">
            <p className="text-xs font-semibold text-[#181A1B]">Shop</p>
            <ul className="space-y-2 text-xs text-[#525860]">
              <li>
                <button
                  type="button"
                  onClick={() =>
                    openCatalogue({ category: 'Fitness', collection: 'All', brand: 'All' })
                  }
                  className="hover:text-[#15573E] cursor-pointer"
                >
                  Fitness
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    openCatalogue({ category: 'Sports', collection: 'All', brand: 'All' })
                  }
                  className="hover:text-[#15573E] cursor-pointer"
                >
                  Sports
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    openCatalogue({ category: 'All', collection: 'AMAZING DEALS', brand: 'All' })
                  }
                  className="hover:text-[#15573E] cursor-pointer"
                >
                  Amazing Deals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    openCatalogue({ category: 'All', collection: 'BEST SELLERS', brand: 'All' })
                  }
                  className="hover:text-[#15573E] cursor-pointer"
                >
                  Best Sellers
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    openGuides({ category: 'All', search: '', productId: null })
                  }
                  className="hover:text-[#15573E] cursor-pointer text-left"
                >
                  Product Guides (How to Use)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openAccount('orders')}
                  className="hover:text-[#15573E] cursor-pointer"
                >
                  Orders &amp; Returns
                </button>
              </li>
              {onOpenOffer &&
                (publicWebsiteConfig?.firstOrderPopupEnabled ?? true) && (
                  <li>
                    <button
                      type="button"
                      onClick={onOpenOffer}
                      className="text-[#15573E] font-medium hover:underline cursor-pointer text-left"
                    >
                      Get {publicWebsiteConfig?.firstOrderDiscountPercent ?? 10}% Off
                      First Order
                    </button>
                  </li>
                )}
              {(user?.role === 'admin' || user?.role === 'warehouse_staff') && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setView('admin');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-[#15573E] font-semibold hover:underline cursor-pointer"
                  >
                    {user.role === 'admin'
                      ? 'Admin Operations Console'
                      : 'Warehouse Stock Portal'}
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Company & Policy Drafts */}
          <div className="lg:col-span-2 space-y-2.5">
            <p className="text-xs font-semibold text-[#181A1B]">
              Company &amp; Policies
            </p>
            <ul className="space-y-2 text-xs text-[#525860]">
              {INFO_PAGE_NAV.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => goInfo(item.id)}
                    className="hover:text-[#15573E] cursor-pointer"
                  >
                    {item.id === 'privacy'
                      ? 'Privacy Policy'
                      : item.id === 'terms'
                      ? 'Terms & Conditions'
                      : item.id === 'shipping'
                      ? 'Shipping Policy'
                      : item.id === 'returns'
                      ? 'Returns & Refunds'
                      : item.label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-[10px] text-[#7A8189]">
              Policy pages are drafts for owner review
            </p>
          </div>

          {/* Verified Warehouse Hubs */}
          <div className="lg:col-span-5 space-y-2.5">
            <p className="text-xs font-semibold text-[#181A1B]">
              Warehouse &amp; Dispatch Hubs
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px] text-[#525860] leading-relaxed">
              {WAREHOUSE_HUB_LIST.map((hub) => (
                <div key={hub.id} className="space-y-1">
                  <p className="font-semibold text-[#181A1B] text-xs">
                    {hub.displayLabel}
                  </p>
                  <p>{hub.address}</p>
                  <p>
                    <a
                      href={hub.phoneHref}
                      className="font-mono font-medium text-[#15573E] hover:underline"
                    >
                      {hub.phone}
                    </a>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#6B7280]">
          <p>
            © {new Date().getFullYear()} {BUSINESS_INFO.legalName} · Private B2C Preview
          </p>
          <p>
            Illustrative demo photos, unverified prices/specs &amp; mock checkout ·
            No live payment or courier connected
          </p>
        </div>
      </div>
    </footer>
  );
}
