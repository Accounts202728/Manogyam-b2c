import React, { useEffect, useState } from 'react';
import {
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/commerce';
import {
  formatCategoryLabel,
  getProductDisplayName,
  getVariantDisplay,
} from '../utils/display';
import { ProductVisual } from './ProductVisual';

export function Header() {
  const {
    view,
    setView,
    openCatalogue,
    openGuides,
    openAccount,
    openProduct,
    setIsCartOpen,
    cartItemCount,
    wishlist,
    user,
    products,
    cataloguePreset,
    publicWebsiteConfig,
  } = useStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const brandName = publicWebsiteConfig?.brandDisplayName || 'MANOGYAM';
  const defaultLogoUrl = '/assets/aistudio/Manogyam-original-logo_ebafe938.png';
  const logoUrl = !logoError
    ? publicWebsiteConfig?.logoUrl || defaultLogoUrl
    : '';

  useEffect(() => {
    setLogoError(false);
  }, [publicWebsiteConfig?.logoUrl]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Overlay logo/menu directly over the Home hero photograph until scrolled or search opens
  const isOverlay = view === 'home' && !scrolled && !searchOpen;

  const quickResults = searchQuery.trim()
    ? products
        .filter((p) => p.status === 'active' && p.variants.length > 0)
        .filter((p) => {
          const q = searchQuery.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            getProductDisplayName(p).toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            formatCategoryLabel(p.category).toLowerCase().includes(q) ||
            p.variants.some((v) => {
              const vd = getVariantDisplay(p.id, v);
              return (
                v.sku.toLowerCase().includes(q) ||
                vd.demoSku.toLowerCase().includes(q) ||
                vd.label.toLowerCase().includes(q) ||
                vd.attribute.toLowerCase().includes(q)
              );
            })
          );
        })
        .slice(0, 5)
    : [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    openCatalogue({ search: searchQuery.trim(), category: 'All', brand: 'All' });
    setSearchOpen(false);
    setMobileMenuOpen(false);
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
      isOverlay
        ? active
          ? 'text-white border-white'
          : 'text-white/90 border-transparent hover:text-white hover:border-white/70'
        : active
        ? 'text-[#181A1B] border-[#15573E]'
        : 'text-[#525860] border-transparent hover:text-[#181A1B]'
    }`;

  const iconBtnClass = isOverlay
    ? 'text-white hover:bg-white/15'
    : 'text-[#374151] hover:text-[#181A1B] hover:bg-[#F2EFE9]';

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
          view === 'home' ? '-mb-14 sm:-mb-16' : ''
        } ${
          isOverlay
            ? 'bg-gradient-to-b from-black/65 via-black/30 to-transparent border-b border-transparent'
            : 'bg-white/95 backdrop-blur-md border-b border-[#E7E4DE]'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8 min-w-0">
          {/* Zone 1: Mobile Menu Trigger + Single-Line Brand Wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className={`lg:hidden w-10 h-10 -ml-1.5 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${iconBtnClass}`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setView('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label={brandName}
              className={`font-display text-lg sm:text-xl font-bold tracking-[0.06em] whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center ${
                isOverlay ? 'text-white' : 'text-[#181A1B]'
              }`}
            >
              {logoUrl ? (
                <span
                  className={`inline-flex items-center justify-center rounded-lg transition-all ${
                    isOverlay ? 'bg-white/95 px-2 py-1 shadow-sm' : ''
                  }`}
                >
                  <img
                    src={logoUrl}
                    alt={brandName}
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="h-8 sm:h-9 max-w-[148px] object-contain"
                  />
                </span>
              ) : (
                brandName
              )}
            </button>
          </div>

          {/* Zone 2: 5 concise single-line retail navigation links */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-6 shrink-0"
          >
            <button
              type="button"
              onClick={() =>
                openCatalogue({ category: 'All', brand: 'All', search: '' })
              }
              className={navLinkClass(
                view === 'catalogue' && cataloguePreset.category === 'All'
              )}
            >
              Shop All
            </button>
            <button
              type="button"
              onClick={() =>
                openCatalogue({
                  category: 'Fitness',
                  collection: 'All',
                  brand: 'All',
                  search: '',
                })
              }
              className={navLinkClass(
                view === 'catalogue' &&
                  (cataloguePreset.category === 'Fitness' ||
                    cataloguePreset.category === 'Fitness Accessories')
              )}
            >
              Fitness
            </button>
            <button
              type="button"
              onClick={() =>
                openCatalogue({
                  category: 'Sports',
                  collection: 'All',
                  brand: 'All',
                  search: '',
                })
              }
              className={navLinkClass(
                view === 'catalogue' &&
                  (cataloguePreset.category === 'Sports' ||
                    cataloguePreset.category === 'Sports Goods')
              )}
            >
              Sports
            </button>
            <button
              type="button"
              onClick={() =>
                openCatalogue({
                  category: 'All',
                  collection: 'AMAZING DEALS',
                  brand: 'All',
                  search: '',
                })
              }
              className={navLinkClass(
                view === 'catalogue' &&
                  cataloguePreset.collection === 'AMAZING DEALS'
              )}
            >
              Amazing Deals
            </button>
            <button
              type="button"
              onClick={() =>
                openGuides({
                  category: 'All',
                  search: '',
                  productId: null,
                })
              }
              className={navLinkClass(view === 'guides')}
            >
              Product Guides
            </button>
          </nav>

          {/* Zone 3: Search + Wishlist + Account + Primary Bag CTA */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search MANOGYAM catalogue"
              className={`w-10 h-10 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${iconBtnClass}`}
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => openAccount('wishlist')}
              aria-label={`Saved wishlist (${wishlist.length})`}
              className={`hidden sm:inline-flex items-center justify-center gap-1 min-w-[40px] h-10 px-2 rounded-lg transition-colors cursor-pointer shrink-0 ${iconBtnClass}`}
            >
              <Heart className="w-[18px] h-[18px]" />
              {wishlist.length > 0 && (
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    isOverlay ? 'text-[#A7E3C6]' : 'text-[#15573E]'
                  }`}
                >
                  {wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openAccount('orders')}
              aria-label={user ? `Account: ${user.name}` : 'Sign in or account'}
              className={`w-10 h-10 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${iconBtnClass}`}
            >
              <User className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Open shopping bag (${cartItemCount} items)`}
              className={`ml-0.5 sm:ml-1 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 h-10 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isOverlay
                  ? 'bg-white text-[#181A1B] hover:bg-[#F2EFE9]'
                  : 'bg-[#181A1B] text-white hover:bg-[#15573E]'
              }`}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden min-[360px]:inline">Bag</span>
              <span className="tabular-nums opacity-85">({cartItemCount})</span>
            </button>
          </div>
        </div>

        {/* Collapsible Search Bar Overlay */}
        {searchOpen && (
          <div className="border-t border-[#E7E4DE] bg-white shadow-lg">
            <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-3.5">
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center gap-2 sm:gap-3 min-w-0"
              >
                <Search className="w-4 h-4 text-[#6B7280] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search push up board, gripper, toning tube, shaker, SKU..."
                  className="flex-1 min-w-0 text-sm text-[#181A1B] placeholder:text-[#8C939C] bg-transparent focus:outline-none py-1.5"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-[#6B7280] hover:text-[#181A1B] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#15573E] rounded-lg hover:bg-[#0F402D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="w-9 h-9 inline-flex items-center justify-center text-[#6B7280] hover:text-[#181A1B] rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              {quickResults.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-[#EFECE6] divide-y divide-[#F2EFE9]">
                  {quickResults.map((prod) => {
                    const v = prod.variants[0];
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          openProduct(prod.id);
                          setSearchOpen(false);
                        }}
                        className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F5] px-2 rounded-lg transition-colors cursor-pointer min-w-0"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-9 rounded bg-[#F2EFE9] overflow-hidden shrink-0">
                            <ProductVisual
                              productId={prod.id}
                              image={prod.image}
                              artworkKind={prod.artworkKind}
                              alt={getProductDisplayName(prod)}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#181A1B] truncate">
                              {getProductDisplayName(prod)}
                            </p>
                            <p className="text-xs text-[#6B7280] truncate">
                              MANOGYAM · {formatCategoryLabel(prod.category)}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[#181A1B] shrink-0">
                          {formatINR(v.sellingPrice)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Searchable Compact/Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-[290px] max-w-[88vw] bg-white shadow-2xl flex flex-col justify-between p-5 overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3.5 border-b border-[#E7E4DE]">
                <span className="font-display text-lg font-bold tracking-[0.06em] text-[#181A1B]">
                  MANOGYAM
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-9 h-9 -mr-1.5 inline-flex items-center justify-center text-[#525860] hover:text-[#181A1B] rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSearchSubmit} className="space-y-2">
                <label htmlFor="mobile-nav-search" className="sr-only">
                  Search MANOGYAM products
                </label>
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#6B7280] absolute left-3 pointer-events-none" />
                  <input
                    id="mobile-nav-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products or SKU..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#D8D4CC] rounded-lg focus:bg-white focus:border-[#15573E]"
                  />
                </div>
                {searchQuery.trim().length > 0 && (
                  <button
                    type="submit"
                    className="w-full py-2 text-xs font-semibold text-white bg-[#15573E] rounded-lg cursor-pointer"
                  >
                    Search “{searchQuery.trim()}”
                  </button>
                )}
              </form>

              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold text-[#6B7280]">
                  Departments &amp; Guides
                </p>
                {[
                  {
                    label: 'Home',
                    action: () => setView('home'),
                  },
                  {
                    label: 'Shop All Products',
                    action: () =>
                      openCatalogue({ category: 'All', brand: 'All', search: '' }),
                  },
                  {
                    label: 'Fitness',
                    action: () =>
                      openCatalogue({
                        category: 'Fitness',
                        collection: 'All',
                        brand: 'All',
                        search: '',
                      }),
                  },
                  {
                    label: 'Sports',
                    action: () =>
                      openCatalogue({
                        category: 'Sports',
                        collection: 'All',
                        brand: 'All',
                        search: '',
                      }),
                  },
                  {
                    label: 'Amazing Deals',
                    action: () =>
                      openCatalogue({
                        category: 'All',
                        collection: 'AMAZING DEALS',
                        brand: 'All',
                        search: '',
                      }),
                  },
                  {
                    label: 'Best Sellers',
                    action: () =>
                      openCatalogue({
                        category: 'All',
                        collection: 'BEST SELLERS',
                        brand: 'All',
                        search: '',
                      }),
                  },
                  {
                    label: 'Product Guides (How to Use)',
                    action: () =>
                      openGuides({
                        category: 'All',
                        search: '',
                        productId: null,
                      }),
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      item.action();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#181A1B] hover:bg-[#FAF8F5] rounded-lg transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-[#E7E4DE] space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    openAccount('orders');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#374151] hover:bg-[#FAF8F5] rounded-lg cursor-pointer"
                >
                  {user ? `Account (${user.name})` : 'Sign In & Orders'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openAccount('wishlist');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#374151] hover:bg-[#FAF8F5] rounded-lg cursor-pointer"
                >
                  Saved Wishlist ({wishlist.length})
                </button>
                {(user?.role === 'admin' || user?.role === 'warehouse_staff') && (
                  <button
                    type="button"
                    onClick={() => {
                      setView('admin');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#15573E] hover:bg-[#FAF8F5] rounded-lg cursor-pointer"
                  >
                    {user.role === 'admin'
                      ? 'Admin Operations Console'
                      : 'Warehouse Stock Portal'}
                  </button>
                )}
              </div>
              <div className="pt-3 border-t border-[#E7E4DE] space-y-1">
                <p className="px-3 text-[11px] font-semibold text-[#6B7280]">
                  Company &amp; Policies (Draft)
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'about', label: 'About' },
                      { id: 'contact', label: 'Contact' },
                      { id: 'shipping', label: 'Shipping' },
                      { id: 'returns', label: 'Returns' },
                      { id: 'privacy', label: 'Privacy' },
                      { id: 'terms', label: 'Terms' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setView(item.id);
                        setMobileMenuOpen(false);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-left px-3 py-2 text-xs font-medium text-[#525860] hover:bg-[#FAF8F5] hover:text-[#181A1B] rounded-lg cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="pt-4 text-[11px] text-[#6B7280] leading-relaxed border-t border-[#EFECE6] mt-4">
              MANOGYAM Private Preview · Sadopur (Dadri, UP) &amp; Malur (Bengaluru)
            </p>
          </div>
        </div>
      )}
    </>
  );
}
