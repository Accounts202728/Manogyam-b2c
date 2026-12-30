import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCategory } from '../types/store';
import { formatINR } from '../utils/commerce';
import {
  formatCategoryLabel,
  formatManogyamCopy,
  getProductDisplayName,
  getProductGuideDisplay,
  getStorefrontProductMeta,
  getVariantDisplay,
} from '../utils/display';
import { parseApprovedVideoUrl } from '../utils/video';
import { ApprovedVideoPlayer } from './ApprovedVideoPlayer';
import { ProductVisual } from './ProductVisual';

const GUIDE_CATEGORIES: Array<'All' | ProductCategory> = [
  'All',
  'Fitness Accessories',
  'Sports Goods',
  'Home & Kitchen',
];

export function ProductGuidesView() {
  const {
    products,
    guidesPreset,
    setGuidesPreset,
    openProduct,
    openCatalogue,
    isLoadingCatalog,
  } = useStore();

  const [category, setCategory] = useState<'All' | ProductCategory>(
    guidesPreset.category ?? 'All'
  );
  const [search, setSearch] = useState(guidesPreset.search ?? '');
  const [focusedProductId, setFocusedProductId] = useState<string | null>(
    guidesPreset.productId ?? null
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCategory(guidesPreset.category ?? 'All');
    setSearch(guidesPreset.search ?? '');
    setFocusedProductId(guidesPreset.productId ?? null);
    if (guidesPreset.productId) {
      setExpandedIds({ [guidesPreset.productId]: true });
    }
  }, [guidesPreset]);

  const activeProductsWithGuides = useMemo(
    () =>
      products.filter(
        (p) =>
          p.status === 'active' &&
          p.variants.length > 0 &&
          Boolean(getProductGuideDisplay(p))
      ),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProductsWithGuides.filter((p) => {
      if (focusedProductId && p.id !== focusedProductId) return false;
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      const g = getProductGuideDisplay(p)!;
      const haystack = [
        p.name,
        getProductDisplayName(p),
        p.brand,
        p.category,
        g.summary,
        g.videoTitle ?? '',
        ...p.variants.map((v) => {
          const vd = getVariantDisplay(p.id, v);
          return `${v.sku} ${v.label} ${vd.demoSku} ${vd.label} ${vd.attribute}`;
        }),
        ...g.howToUseSteps,
        ...g.assemblySteps,
        ...g.careAndMaintenance,
        ...g.safetyNotes,
        ...g.faqs.map((f) => `${f.question} ${f.answer}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeProductsWithGuides, category, search, focusedProductId]);

  const toggleExpand = (productId: string) => {
    setExpandedIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const clearFilters = () => {
    setCategory('All');
    setSearch('');
    setFocusedProductId(null);
    setGuidesPreset({ category: 'All', search: '', productId: null });
  };

  return (
    <main className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-9 min-w-0">
      {/* Header Banner */}
      <section className="bg-white border border-[#E7E4DE] rounded-xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15573E]">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Product Guides · How to Use (Demo Content)</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1B] tracking-tight text-balance">
              How to Use, Assemble &amp; Care for Your Products
            </h1>
            <p className="text-xs sm:text-sm text-[#4A4F55] leading-relaxed">
              Step-by-step demo usage instructions, setup &amp; assembly notes, care
              &amp; maintenance, safety checks, and FAQs linked directly to each
              product SKU across Fitness, Sports, and Home &amp; Kitchen.
            </p>
          </div>

          <div className="text-xs text-[#5C6268] bg-[#FAF8F5] border border-[#E7E4DE] rounded-lg px-3.5 py-2.5 shrink-0 max-w-sm">
            <p className="font-semibold text-[#181A1B]">Honest Demo Guide Notice</p>
            <p className="mt-0.5 leading-relaxed">
              Written guides are labeled as demo reference material. Video slots
              display <span className="font-medium text-[#181A1B]">Video coming soon</span>{' '}
              unless an authorized administrator links an approved YouTube or Vimeo
              walkthrough.
            </p>
          </div>
        </div>

        {/* Search & Category Filter Row */}
        <div className="pt-4 border-t border-[#EFECE6] flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (focusedProductId) setFocusedProductId(null);
              }}
              placeholder="Search guides by product, SKU, care tip, assembly, or FAQ..."
              aria-label="Search product guides"
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#D8D4CC] rounded-lg focus:bg-white focus:border-[#15573E]"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter product guides by category"
            className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EFECE6] rounded-lg w-full md:w-auto"
          >
            {GUIDE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => {
                  setCategory(cat);
                  if (focusedProductId) setFocusedProductId(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat
                    ? 'bg-white text-[#181A1B] shadow-xs'
                    : 'text-[#525860] hover:text-[#181A1B]'
                }`}
              >
                {formatCategoryLabel(cat)}
              </button>
            ))}
          </div>
        </div>

        {focusedProductId && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#15573E] bg-[#15573E]/5 border border-[#15573E]/20 rounded-lg px-3.5 py-2">
            <span>Showing guide for selected product.</span>
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold underline hover:text-[#0F402D] cursor-pointer"
            >
              Show all {activeProductsWithGuides.length} product guides
            </button>
          </div>
        )}
      </section>

      {/* Results Summary */}
      <div className="mt-6 mb-4 flex items-center justify-between gap-2 text-xs text-[#5C6268]">
        <p>
          Showing <span className="font-semibold text-[#181A1B]">{filteredProducts.length}</span>{' '}
          {filteredProducts.length === 1 ? 'product guide' : 'product guides'}
        </p>
        {(category !== 'All' || search.trim() || focusedProductId) && (
          <button
            type="button"
            onClick={clearFilters}
            className="font-semibold text-[#15573E] hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Guide Cards List */}
      {isLoadingCatalog ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white border border-[#E7E4DE] rounded-xl p-6 animate-pulse space-y-3"
            >
              <div className="h-4 w-48 bg-[#EFECE6] rounded" />
              <div className="h-5 w-80 bg-[#EFECE6] rounded" />
              <div className="h-16 w-full bg-[#EFECE6] rounded" />
            </div>
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#E7E4DE] rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-bold text-[#181A1B]">
            No matching product guides found
          </p>
          <p className="text-xs sm:text-sm text-[#5C6268] max-w-md mx-auto">
            Try searching by product name, SKU (for example QF-DBH or MNG-FLK), or
            switch categories to view all guides.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg cursor-pointer"
            >
              Reset Guide Filters
            </button>
            <button
              type="button"
              onClick={() => openCatalogue({ category: 'All', brand: 'All' })}
              className="px-4 py-2 text-xs font-semibold text-[#181A1B] bg-white border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg cursor-pointer"
            >
              Browse Demo Catalogue
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredProducts.map((product, index) => {
            const guide = getProductGuideDisplay(product)!;
            const prodMeta = getStorefrontProductMeta(product.id);
            const defaultVariant = product.variants[0];
            const demoSkus = product.variants.map(
              (v) => getVariantDisplay(product.id, v).demoSku
            );
            const parsedVideo = parseApprovedVideoUrl(guide.approvedVideoUrl);
            const hasApprovedVideo = Boolean(parsedVideo && parsedVideo !== 'INVALID');
            const isExpanded =
              expandedIds[product.id] ??
              (focusedProductId === product.id || index === 0);

            return (
              <article
                key={product.id}
                className="bg-white border border-[#E7E4DE] rounded-xl overflow-hidden"
              >
                {/* Guide Card Header */}
                <div className="p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => openProduct(product.id)}
                      className="w-20 h-16 sm:w-24 sm:h-20 rounded-lg bg-[#F2EFE9] border border-[#E7E4DE] overflow-hidden shrink-0 cursor-pointer"
                      aria-label={`View ${getProductDisplayName(product)}`}
                    >
                      <ProductVisual
                        productId={product.id}
                        image={product.image}
                        artworkKind={product.artworkKind}
                        alt={`${getProductDisplayName(product)} — Illustrative demo photo`}
                      />
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#5C6268]">
                        <span className="font-semibold text-[#15573E]">
                          {formatCategoryLabel(product.category)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>MANOGYAM</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#374151]">
                          Demo SKU: {demoSkus.join(', ')}
                        </span>
                      </div>

                      <h2 className="font-display text-base sm:text-lg font-bold text-[#181A1B] leading-snug">
                        {getProductDisplayName(product)}
                      </h2>

                      <p className="text-xs text-[#4A4F55] leading-relaxed line-clamp-2">
                        {formatManogyamCopy(guide.summary)}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E7E4DE] text-[#525860] font-medium">
                          {guide.isDemoGuide ? 'Demo Guide' : 'Approved Guide'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border font-medium ${
                            hasApprovedVideo
                              ? 'bg-[#15573E]/10 border-[#15573E]/25 text-[#15573E]'
                              : 'bg-[#FAF8F5] border-[#E7E4DE] text-[#5C6268]'
                          }`}
                        >
                          {hasApprovedVideo ? 'Approved Video Ready' : 'Video coming soon'}
                        </span>
                        <span className="text-[#5C6268] tabular-nums">
                          Demo price from {formatINR(defaultVariant.sellingPrice)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openProduct(product.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#181A1B] bg-white border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>View Product</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpand(product.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide Guide' : 'Open Guide'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Full Guide Body */}
                {isExpanded && (
                  <div className="border-t border-[#EFECE6] p-4 sm:p-6 space-y-6 bg-[#FCFBFA]">
                    {/* Approved Video / Honest Coming Soon Slot */}
                    <ApprovedVideoPlayer
                      approvedVideoUrl={guide.approvedVideoUrl}
                      videoTitle={
                        guide.videoTitle
                          ? formatManogyamCopy(guide.videoTitle)
                          : undefined
                      }
                      productName={getProductDisplayName(product)}
                      isDemoGuide={guide.isDemoGuide}
                    />

                    {/* Written Sections Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {/* How to Use / Exercise Steps */}
                      <div className="bg-white border border-[#E7E4DE] rounded-xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                          <CheckCircle2 className="w-4 h-4 text-[#15573E] shrink-0" />
                          <h3>How to Use</h3>
                        </div>
                        <ol className="space-y-2 text-xs sm:text-sm text-[#374151] list-decimal pl-5 leading-relaxed">
                          {guide.howToUseSteps.map((step, i) => (
                            <li key={`${product.id}-use-${i}`}>
                              {formatManogyamCopy(step)}
                            </li>
                          ))}
                        </ol>
                      </div>

                      {/* Assembly & First-Time Setup */}
                      <div className="bg-white border border-[#E7E4DE] rounded-xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                          <Wrench className="w-4 h-4 text-[#15573E] shrink-0" />
                          <h3>Assembly &amp; First-Time Setup</h3>
                        </div>
                        {guide.assemblySteps.length > 0 ? (
                          <ol className="space-y-2 text-xs sm:text-sm text-[#374151] list-decimal pl-5 leading-relaxed">
                            {guide.assemblySteps.map((step, i) => (
                              <li key={`${product.id}-asm-${i}`}>
                                {formatManogyamCopy(step)}
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-xs text-[#5C6268]">
                            No assembly required—ready for use out of the retail box.
                          </p>
                        )}
                      </div>

                      {/* Care & Maintenance */}
                      <div className="bg-white border border-[#E7E4DE] rounded-xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                          <Sparkles className="w-4 h-4 text-[#15573E] shrink-0" />
                          <h3>Care &amp; Maintenance</h3>
                        </div>
                        <ul className="space-y-2 text-xs sm:text-sm text-[#374151] leading-relaxed">
                          {guide.careAndMaintenance.map((note, i) => (
                            <li
                              key={`${product.id}-care-${i}`}
                              className="flex items-start gap-2"
                            >
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-[#15573E] mt-2 shrink-0"
                              />
                              <span>{formatManogyamCopy(note)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Safety Notes */}
                      <div className="bg-[#FFFDF7] border border-[#F2E3BE] rounded-xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#7C4A03]">
                          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                          <h3>Safety Guidance (Demo Reference)</h3>
                        </div>
                        <p className="text-[11px] font-medium text-[#7C4A03]/90 leading-relaxed">
                          Demo reference only — not verified safety limits. Always follow
                          the printed manual and ratings supplied with the physical product.
                        </p>
                        <ul className="space-y-2 text-xs sm:text-sm text-[#4A3B22] leading-relaxed">
                          {guide.safetyNotes.map((note, i) => (
                            <li
                              key={`${product.id}-safe-${i}`}
                              className="flex items-start gap-2"
                            >
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-[#B45309] mt-2 shrink-0"
                              />
                              <span>{formatManogyamCopy(note)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* FAQs */}
                    {guide.faqs.length > 0 && (
                      <div className="bg-white border border-[#E7E4DE] rounded-xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                          <HelpCircle className="w-4 h-4 text-[#15573E] shrink-0" />
                          <h3>Frequently Asked Questions</h3>
                        </div>
                        <div className="divide-y divide-[#EFECE6]">
                          {guide.faqs.map((faq, i) => (
                            <div
                              key={`${product.id}-faq-${i}`}
                              className="py-3 first:pt-1 last:pb-0 space-y-1"
                            >
                              <p className="text-xs sm:text-sm font-semibold text-[#181A1B]">
                                {formatManogyamCopy(faq.question)}
                              </p>
                              <p className="text-xs sm:text-sm text-[#4A4F55] leading-relaxed">
                                {formatManogyamCopy(faq.answer)}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Direct Linked Product / SKU Footer */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#EFECE6]">
                      <div className="text-xs text-[#5C6268]">
                        Linked Product:{' '}
                        <span className="font-semibold text-[#181A1B]">
                          {getProductDisplayName(product)}
                        </span>{' '}
                        · Brand:{' '}
                        <span className="font-medium text-[#181A1B]">
                          MANOGYAM
                        </span>{' '}
                        · Unit:{' '}
                        <span>
                          {prodMeta?.unitSummary ?? `${product.unitType} (demo)`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openProduct(product.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span>Go to Product Page &amp; Variants</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
