import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  WAREHOUSE_HUBS,
} from '../data/business';
import {
  CATEGORY_TILES,
  HERO_SLIDES,
  SEASONAL_KITCHEN_IMAGE_PATH,
  SEASONAL_KITCHEN_IMAGE_SM_PATH,
  SEASONAL_TERRACE_IMAGE_PATH,
  SEASONAL_TERRACE_IMAGE_SM_PATH,
} from '../data/catalog';
import {
  checkPinCodeServiceability,
  getWarehouseLabel,
  SAMPLE_PINS,
} from '../utils/commerce';
import { getMaxVariantDiscountPercent } from '../utils/display';
import { ProductCard } from './ProductCard';

export function HomeView() {
  const {
    products,
    openCatalogue,
    openGuides,
    openAccount,
    deliveryPin,
    setDeliveryPin,
    isLoadingCatalog,
    catalogError,
    refreshCatalog,
  } = useStore();

  const [activeSlide, setActiveSlide] = useState(0);
  const [pinInput, setPinInput] = useState(deliveryPin || '203207');
  const [pinResult, setPinResult] = useState(() =>
    checkPinCodeServiceability(deliveryPin || '203207')
  );

  useEffect(() => {
    if (deliveryPin) {
      setPinInput(deliveryPin);
      setPinResult(checkPinCodeServiceability(deliveryPin));
    }
  }, [deliveryPin]);

  const activeProducts = useMemo(
    () =>
      products.filter((p) => p.status === 'active' && p.variants.length > 0),
    [products]
  );

  const bestSellersProducts = useMemo(() => {
    const curated = activeProducts.filter((p) =>
      p.collections?.includes('BEST SELLERS')
    );
    return (curated.length > 0 ? curated : activeProducts).slice(0, 4);
  }, [activeProducts]);

  const topProductsSection = useMemo(() => {
    const curated = activeProducts.filter((p) =>
      p.collections?.includes('TOP PRODUCTS')
    );
    return (curated.length > 0 ? curated : activeProducts).slice(0, 4);
  }, [activeProducts]);

  const amazingDealsProducts = useMemo(() => {
    const curated = activeProducts.filter((p) =>
      p.collections?.includes('AMAZING DEALS')
    );
    const pool = curated.length > 0 ? curated : activeProducts;
    return [...pool]
      .sort(
        (a, b) =>
          getMaxVariantDiscountPercent(b) - getMaxVariantDiscountPercent(a)
      )
      .slice(0, 4);
  }, [activeProducts]);

  const catalogStats = useMemo(() => {
    const sports = activeProducts.filter((p) => p.category === 'Sports').length;
    const fitness = activeProducts.filter((p) => p.category === 'Fitness').length;
    const needsCatReview = activeProducts.filter(
      (p) => p.category === 'Needs category review'
    ).length;
    const bestSellers = activeProducts.filter((p) =>
      p.collections?.includes('BEST SELLERS')
    ).length;
    const topProducts = activeProducts.filter((p) =>
      p.collections?.includes('TOP PRODUCTS')
    ).length;
    const amazingDeals = activeProducts.filter((p) =>
      p.collections?.includes('AMAZING DEALS')
    ).length;
    const ownerReview = activeProducts.filter((p) => p.needsOwnerReview).length;
    const totalImages = activeProducts.reduce(
      (sum, p) => sum + (p.images?.length ?? (p.image ? 1 : 0)),
      0
    );
    return {
      total: activeProducts.length,
      sports,
      fitness,
      needsCatReview,
      bestSellers,
      topProducts,
      amazingDeals,
      ownerReview,
      totalImages,
    };
  }, [activeProducts]);

  const slide = HERO_SLIDES[activeSlide];

  const handlePinCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const res = checkPinCodeServiceability(pinInput);
    setPinResult(res);
    if (res.valid) setDeliveryPin(res.pin);
  };

  const handlePrevSlide = () =>
    setActiveSlide((s) => (s - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);

  const handleNextSlide = () =>
    setActiveSlide((s) => (s + 1) % HERO_SLIDES.length);

  return (
    <main className="min-w-0">
      {/* 1. Large Lifestyle Hero Banner Carousel (Trideer-style overlaid header sits over top edge) */}
      <section
        aria-label="Featured campaigns"
        className="relative w-full h-[460px] sm:h-[540px] lg:h-[620px] max-h-[82vh] overflow-hidden bg-[#181A1B]"
      >
        <img
          key={slide.id}
          src={slide.image}
          srcSet={`${slide.imageSm} 720w, ${slide.image} 1280w`}
          sizes="100vw"
          width={1280}
          height={720}
          alt={slide.imageAlt}
          loading={activeSlide === 0 ? 'eager' : 'lazy'}
          fetchPriority={activeSlide === 0 ? 'high' : 'auto'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300"
        />

        {/* Measured top & bottom gradient scrims for crisp white nav and hero headline contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/45"
        />

        <div className="relative z-10 h-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-12 sm:pb-16 flex flex-col justify-end">
          <div className="max-w-xl space-y-3 sm:space-y-4">
            <p className="text-xs sm:text-sm font-medium text-[#A7E3C6] tracking-[0.02em]">
              {slide.eyebrow}
            </p>
            <h1 className="font-display text-[clamp(1.85rem,4.4vw,3.4rem)] font-bold tracking-tight text-white leading-[1.08] text-balance">
              {slide.title}
            </h1>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-lg">
              {slide.subtitle}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  openCatalogue({
                    category:
                      slide.targetCategory === 'Sports Goods'
                        ? 'Sports'
                        : slide.targetCategory === 'Fitness Accessories'
                        ? 'Fitness'
                        : slide.targetCategory === 'Home & Kitchen'
                        ? 'All'
                        : slide.targetCategory,
                    brand: 'All',
                    search: '',
                    collection:
                      slide.id === 'home-kitchen' ? 'AMAZING DEALS' : 'All',
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-semibold text-[#181A1B] bg-white hover:bg-[#F2EFE9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{slide.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (slide.id === 'sports-court') {
                    openCatalogue({ category: 'Sports', brand: 'All', search: '' });
                  } else if (slide.id === 'home-kitchen') {
                    document
                      .getElementById('top-deals')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  } else {
                    openCatalogue({ category: 'All', brand: 'All', search: '' });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-3 text-xs sm:text-sm font-medium text-white border border-white/50 hover:border-white hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{slide.secondaryCtaLabel}</span>
              </button>
            </div>
          </div>

          {/* Slide Navigation Controls */}
          <div className="absolute bottom-5 sm:bottom-8 right-4 sm:right-6 lg:right-8 flex items-center gap-2">
            <div className="flex items-center gap-1.5 mr-1">
              {HERO_SLIDES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Show banner ${idx + 1}: ${item.eyebrow}`}
                  aria-current={idx === activeSlide ? 'true' : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeSlide
                      ? 'w-7 bg-white'
                      : 'w-2.5 bg-white/45 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label="Previous campaign banner"
              className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-black/40 hover:bg-black/65 text-white border border-white/25 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextSlide}
              aria-label="Next campaign banner"
              className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-black/40 hover:bg-black/65 text-white border border-white/25 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <p className="absolute bottom-2 left-4 sm:left-6 lg:left-8 text-[10px] text-white/70">
            Illustrative demo imagery · Private preview only
          </p>
        </div>
      </section>

      {/* 2. Picture-Based Category Navigation (Core Balance-inspired clean tiles) */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pt-9 sm:pt-12 pb-2">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B]">
              Shop by Category
            </h2>
            <p className="text-xs sm:text-sm text-[#5C6268] mt-0.5">
              {catalogStats.total} unique public products · {catalogStats.totalImages} source photo references (price &amp; stock awaiting owner verification)
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCatalogue({ category: 'All', brand: 'All', search: '' })}
            className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#15573E] hover:text-[#0F402D] whitespace-nowrap cursor-pointer"
          >
            <span>View All ({catalogStats.total})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {CATEGORY_TILES.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() =>
                openCatalogue({
                  category:
                    tile.category === 'Sports Goods'
                      ? 'Sports'
                      : tile.category === 'Fitness Accessories'
                      ? 'Fitness'
                      : tile.category === 'Home & Kitchen'
                      ? 'All'
                      : tile.category,
                  brand: 'All',
                  search: tile.category === 'Home & Kitchen' ? '' : tile.search,
                  collection:
                    tile.category === 'Home & Kitchen' ? 'AMAZING DEALS' : 'All',
                })
              }
              className="group relative rounded-xl overflow-hidden bg-[#F2EFE9] text-left aspect-[4/3] sm:aspect-[5/4] cursor-pointer"
            >
              <img
                src={tile.image}
                width={720}
                height={540}
                alt={tile.alt}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                  {tile.label}
                </h3>
                <p className="text-[11px] sm:text-xs text-white/85 mt-0.5 truncate">
                  {tile.caption}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Best Sellers from Public Catalogue */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-9 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-medium text-[#15573E]">
              Public Collection · {catalogStats.bestSellers} products
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B] mt-0.5">
              Best Sellers
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              openCatalogue({
                category: 'All',
                brand: 'All',
                search: '',
                collection: 'BEST SELLERS',
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#181A1B] hover:text-[#15573E] whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <span>View All Best Sellers ({catalogStats.bestSellers})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {isLoadingCatalog ? (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-white border border-[#E7E4DE] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#EFECE6]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-20 bg-[#EFECE6] rounded" />
                  <div className="h-4 w-3/4 bg-[#EFECE6] rounded" />
                  <div className="h-8 w-full bg-[#EFECE6] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : catalogError ? (
          <div className="bg-white border border-[#FECACA] rounded-xl p-8 text-center space-y-3">
            <p className="font-display text-base font-bold text-[#991B1B]">
              Unable to load storefront catalogue
            </p>
            <p className="text-xs text-[#5C6268]">{catalogError}</p>
            <button
              type="button"
              onClick={() => refreshCatalog()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {bestSellersProducts.map((product) => (
              <ProductCard key={product.id} product={product} kicker="Best Seller" />
            ))}
          </div>
        )}
      </section>

      {/* 4. Seasonal Collections (2 responsive editorial banners) */}
      <section className="bg-white border-y border-[#E7E4DE]">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-9 sm:py-12">
          <div className="mb-6">
            <p className="text-xs font-medium text-[#15573E]">Seasonal Collections</p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B] mt-0.5">
              Curated for Indian Seasons &amp; Routines
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <button
              type="button"
              onClick={() =>
                openCatalogue({ category: 'Fitness', brand: 'All', search: '' })
              }
              className="group relative rounded-xl overflow-hidden bg-[#181A1B] text-left aspect-[16/10] cursor-pointer"
            >
              <img
                src={SEASONAL_TERRACE_IMAGE_PATH}
                srcSet={`${SEASONAL_TERRACE_IMAGE_SM_PATH} 720w, ${SEASONAL_TERRACE_IMAGE_PATH} 1280w`}
                sizes="(max-width: 767px) 100vw, 50vw"
                width={1280}
                height={720}
                alt="Illustrative demo scene of an early morning Indian terrace setup with a foldable push up board, speed skipping rope, and flip-cap shaker bottle"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 space-y-1.5">
                <p className="text-xs font-medium text-[#A7E3C6]">
                  Morning Outdoor Edit · Illustrative Demo
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  Dawn Conditioning &amp; Hydration
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-sm">
                  Push up boards, speed ropes, hand grippers, and shaker bottles.
                </p>
                <span className="pt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <span>Explore Collection</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                openCatalogue({
                  category: 'All',
                  brand: 'All',
                  search: '',
                  collection: 'AMAZING DEALS',
                })
              }
              className="group relative rounded-xl overflow-hidden bg-[#181A1B] text-left aspect-[16/10] cursor-pointer"
            >
              <img
                src={SEASONAL_KITCHEN_IMAGE_PATH}
                srcSet={`${SEASONAL_KITCHEN_IMAGE_SM_PATH} 720w, ${SEASONAL_KITCHEN_IMAGE_PATH} 1280w`}
                sizes="(max-width: 767px) 100vw, 50vw"
                width={1280}
                height={720}
                alt="Illustrative demo scene of a kitchen counter with a matte black flip-cap shaker bottle, glass spice jars with wood lids, and cast iron skillet"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 space-y-1.5">
                <p className="text-xs font-medium text-[#A7E3C6]">
                  Hydration &amp; Kitchen Preview · Illustrative Demo
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  Shakers &amp; Kitchen Preview
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-sm">
                  Workout shaker bottles and Home &amp; Kitchen preview items pending owner verification.
                </p>
                <span className="pt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <span>Shop Home &amp; Kitchen</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 5. Amazing Deals (Public Catalogue MRP vs Selling Price) */}
      <section
        id="top-deals"
        className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-9 sm:py-12"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-medium text-[#15573E]">
              Public Collection · {catalogStats.amazingDeals} products (verify price &amp; stock before launch)
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B] mt-0.5">
              Amazing Deals
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              openCatalogue({
                category: 'All',
                brand: 'All',
                search: '',
                collection: 'AMAZING DEALS',
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15573E] hover:text-[#0F402D] whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <span>Explore All Deals ({catalogStats.amazingDeals})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {amazingDealsProducts.map((product) => (
            <ProductCard
              key={`deal-${product.id}`}
              product={product}
              kicker="Amazing Deal"
            />
          ))}
        </div>
      </section>

      {/* 5b. Top Products + Live Public Catalogue Directory */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pb-9 sm:pb-12 space-y-8">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <p className="text-xs font-medium text-[#15573E]">
                Public Collection · {catalogStats.topProducts} products
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B] mt-0.5">
                Top Products
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                openCatalogue({
                  category: 'All',
                  brand: 'All',
                  search: '',
                  collection: 'TOP PRODUCTS',
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#181A1B] hover:text-[#15573E] whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              <span>View All Top Products ({catalogStats.topProducts})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {topProductsSection.map((product) => (
              <ProductCard
                key={`top-${product.id}`}
                product={product}
                kicker="Top Product"
              />
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E7E4DE] rounded-xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#15573E]">
                Verified Public Catalogue Snapshot
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B]">
                Browse Categories &amp; Collections
              </h2>
              <p className="text-xs text-[#5C6268] max-w-2xl">
                {catalogStats.total} unique products imported once with{' '}
                {catalogStats.totalImages} verified photo references. Live
                warehouse stock and customer ratings are never invented.
              </p>
            </div>
            <a
              href="https://manogyam.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#181A1B] bg-[#FAF8F5] border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg whitespace-nowrap self-start sm:self-auto"
            >
              <span>manogyam.com</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Sports',
                count: catalogStats.sports,
                onClick: () =>
                  openCatalogue({ category: 'Sports', brand: 'All', search: '' }),
              },
              {
                label: 'Fitness',
                count: catalogStats.fitness,
                onClick: () =>
                  openCatalogue({ category: 'Fitness', brand: 'All', search: '' }),
              },
              {
                label: 'Needs review',
                count: catalogStats.needsCatReview,
                onClick: () =>
                  openCatalogue({
                    category: 'Needs category review',
                    brand: 'All',
                    search: '',
                  }),
              },
              {
                label: 'Amazing Deals',
                count: catalogStats.amazingDeals,
                onClick: () =>
                  openCatalogue({
                    category: 'All',
                    brand: 'All',
                    search: '',
                    collection: 'AMAZING DEALS',
                  }),
              },
              {
                label: 'Best Sellers',
                count: catalogStats.bestSellers,
                onClick: () =>
                  openCatalogue({
                    category: 'All',
                    brand: 'All',
                    search: '',
                    collection: 'BEST SELLERS',
                  }),
              },
              {
                label: 'Top Products',
                count: catalogStats.topProducts,
                onClick: () =>
                  openCatalogue({
                    category: 'All',
                    brand: 'All',
                    search: '',
                    collection: 'TOP PRODUCTS',
                  }),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="p-3.5 bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#E7E4DE] rounded-xl text-left transition-colors cursor-pointer"
              >
                <p className="font-display text-2xl font-bold tabular-nums text-[#181A1B]">
                  {item.count}
                </p>
                <p className="text-xs font-medium text-[#525860] mt-0.5 truncate">
                  {item.label}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Compact Guides Strip + Genuine Reviews Notice */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pb-9 sm:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* How to Use Guides CTA */}
        <div className="lg:col-span-7 bg-white border border-[#E7E4DE] rounded-xl p-5 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15573E]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Short How-to Guides &amp; Care</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B]">
              Use, Assemble &amp; Care With Confidence
            </h2>
            <p className="text-xs sm:text-sm text-[#4A4F55] leading-relaxed max-w-lg">
              Every MANOGYAM product includes step-by-step usage notes, care
              instructions, safety reminders, and on-demand video slots (no autoplay).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                openGuides({ category: 'All', search: '', productId: null })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Explore All Product Guides</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Genuine Customer Reviews (Honest Empty / Placeholder State — zero fake ratings) */}
        <div className="lg:col-span-5 bg-white border border-[#E7E4DE] rounded-xl p-5 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15573E]">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Genuine Customer Reviews</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#181A1B]">
              Verified Buyers Only
            </h2>
            <p className="text-xs sm:text-sm text-[#4A4F55] leading-relaxed">
              We never display synthetic ratings or placeholder testimonials. Real
              customer feedback will appear here as live orders are delivered.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAccount('orders')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#181A1B] hover:text-[#15573E] self-start cursor-pointer"
          >
            <span>View Order History</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 7. Delivery PIN & Dual-Warehouse Estimator */}
      <section
        id="warehouse-pin-checker"
        className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pb-10 sm:pb-14"
      >
        <div className="bg-white border border-[#E7E4DE] rounded-xl p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-6 space-y-2 min-w-0">
            <p className="text-xs font-semibold text-[#15573E]">
              Simulated Dispatch Estimator (Mock Stock)
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B] text-balance">
              Check PIN Code &amp; Nearest Warehouse
            </h2>
            <p className="text-xs sm:text-sm text-[#4A4F55] leading-relaxed">
              Demo simulation only: North &amp; East orders route to{' '}
              <strong>{WAREHOUSE_HUBS.noida.displayLabel}</strong>; South &amp;
              West orders route to{' '}
              <strong>{WAREHOUSE_HUBS.bangalore.displayLabel}</strong> with
              automatic cross-hub fallback.
            </p>
          </div>

          <div className="lg:col-span-6 space-y-3 min-w-0">
            <form
              onSubmit={handlePinCheck}
              className="flex items-center gap-2 min-w-0"
            >
              <div className="relative flex-1 min-w-0">
                <MapPin className="w-4 h-4 text-[#15573E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit PIN"
                  aria-label="6-digit Indian PIN code"
                  className="w-full pl-9 pr-3 py-2.5 text-sm font-mono tabular-nums bg-[#FAF8F5] border border-[#D8D4CC] rounded-lg focus:bg-white focus:border-[#15573E]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Check PIN
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#5C6268] mr-0.5">Sample PINs:</span>
              {SAMPLE_PINS.map((sample) => (
                <button
                  key={sample.pin}
                  type="button"
                  onClick={() => {
                    setPinInput(sample.pin);
                    const res = checkPinCodeServiceability(sample.pin);
                    setPinResult(res);
                    setDeliveryPin(sample.pin);
                  }}
                  className="px-2 py-1 text-[11px] font-medium text-[#374151] bg-[#FAF8F5] border border-[#E7E4DE] hover:border-[#181A1B] rounded-md transition-colors cursor-pointer"
                >
                  {sample.label} {sample.pin}
                </button>
              ))}
            </div>

            {pinResult && (
              <div className="pt-3 border-t border-[#EFECE6] text-xs space-y-1.5">
                {pinResult.serviceable && pinResult.assignedHub ? (
                  <>
                    <div className="flex items-start gap-2 text-[#15573E] font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{pinResult.message}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#525860] pl-6">
                      <span className="inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-[#181A1B]" />
                        {getWarehouseLabel(pinResult.assignedHub)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#181A1B]" />
                        {pinResult.codEligible
                          ? 'Mock COD & Mock UPI Available'
                          : 'Mock Prepaid UPI Only'}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[#B91C1C] font-medium">{pinResult.message}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
