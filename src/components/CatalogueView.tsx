import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCategory, WarehouseId } from '../types/store';
import { getAvailableStock, getDiscountPercent } from '../utils/commerce';
import {
  formatCategoryLabel,
  getProductDisplayDescription,
  getProductDisplayName,
  getProductDisplayShortDescription,
  getProductDisplaySpecs,
  getVariantDisplay,
} from '../utils/display';
import { ProductCard } from './ProductCard';

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'discount' | 'name-asc';

const PAGE_SIZE = 24;
const DEFAULT_MAX_PRICE = 5000;
const COLLECTION_OPTIONS = ['All', 'AMAZING DEALS', 'BEST SELLERS', 'TOP PRODUCTS'] as const;

export function CatalogueView() {
  const {
    products,
    isLoadingCatalog,
    catalogError,
    refreshCatalog,
    cataloguePreset,
    setCataloguePreset,
  } = useStore();
  const [warehouseFilter, setWarehouseFilter] = useState<'all' | WarehouseId>('all');
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [maxPrice, setMaxPrice] = useState<number>(DEFAULT_MAX_PRICE);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const selectedCategory = cataloguePreset.category ?? 'All';
  const selectedCollection = cataloguePreset.collection ?? 'All';
  const needsReviewOnly = Boolean(cataloguePreset.needsReviewOnly);
  const selectedBrand = cataloguePreset.brand ?? 'All';
  const searchQuery = cataloguePreset.search ?? '';

  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && p.variants.length > 0),
    [products]
  );

  // Compute live counts across categories & collections directly from loaded products
  const counts = useMemo(() => {
    const byCategory: Record<string, number> = { All: activeProducts.length };
    const byCollection: Record<string, number> = { All: activeProducts.length };
    let needsReview = 0;

    for (const p of activeProducts) {
      byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;
      for (const col of p.collections ?? []) {
        byCollection[col] = (byCollection[col] ?? 0) + 1;
      }
      if (p.needsOwnerReview) needsReview += 1;
    }

    return { byCategory, byCollection, needsReview };
  }, [activeProducts]);

  // Reset pagination whenever filters or sort order change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    selectedCategory,
    selectedCollection,
    needsReviewOnly,
    selectedBrand,
    searchQuery,
    warehouseFilter,
    maxPrice,
    sortBy,
  ]);

  const categoryList: (ProductCategory | 'All')[] = useMemo(() => {
    const ordered: (ProductCategory | 'All')[] = [
      'All',
      'Sports',
      'Fitness',
      'Needs category review',
    ];
    for (const legacy of ['Fitness Accessories', 'Sports Goods', 'Home & Kitchen'] as ProductCategory[]) {
      if ((counts.byCategory[legacy] ?? 0) > 0) {
        ordered.push(legacy);
      }
    }
    return ordered;
  }, [counts.byCategory]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = activeProducts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) {
        return false;
      }
      if (
        selectedCollection !== 'All' &&
        !(p.collections ?? []).includes(selectedCollection)
      ) {
        return false;
      }
      if (needsReviewOnly && !p.needsOwnerReview) {
        return false;
      }
      if (selectedBrand !== 'All' && p.brand !== selectedBrand) {
        return false;
      }
      const lowestPrice = Math.min(...p.variants.map((v) => v.sellingPrice));
      if (lowestPrice > maxPrice) return false;

      if (warehouseFilter !== 'all') {
        if (p.stockVerified === false) return false;
        const hasHubStock = p.variants.some(
          (v) => getAvailableStock(v.stock, warehouseFilter) > 0
        );
        if (!hasHubStock) return false;
      }

      if (q) {
        const inMeta =
          p.id.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          getProductDisplayName(p).toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          formatCategoryLabel(p.category).toLowerCase().includes(q) ||
          (p.color ?? '').toLowerCase().includes(q) ||
          (p.material ?? '').toLowerCase().includes(q) ||
          (p.idealFor ?? '').toLowerCase().includes(q) ||
          (p.collections ?? []).some((c) => c.toLowerCase().includes(q)) ||
          getProductDisplayShortDescription(p).toLowerCase().includes(q) ||
          getProductDisplayDescription(p).toLowerCase().includes(q) ||
          getProductDisplaySpecs(p).some(
            (s) =>
              s.label.toLowerCase().includes(q) ||
              s.value.toLowerCase().includes(q)
          ) ||
          p.variants.some((v) => {
            const vd = getVariantDisplay(p.id, v);
            return (
              v.sku.toLowerCase().includes(q) ||
              vd.demoSku.toLowerCase().includes(q) ||
              vd.label.toLowerCase().includes(q) ||
              vd.attribute.toLowerCase().includes(q)
            );
          });
        if (!inMeta) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = a.variants[0];
      const bv = b.variants[0];
      if (!av || !bv) return 0;
      if (sortBy === 'price-asc') return av.sellingPrice - bv.sellingPrice;
      if (sortBy === 'price-desc') return bv.sellingPrice - av.sellingPrice;
      if (sortBy === 'discount') {
        return (
          getDiscountPercent(bv.mrp, bv.sellingPrice) -
          getDiscountPercent(av.mrp, av.sellingPrice)
        );
      }
      if (sortBy === 'name-asc') {
        return getProductDisplayName(a).localeCompare(getProductDisplayName(b));
      }
      return Number(b.featured) - Number(a.featured);
    });
  }, [
    activeProducts,
    selectedCategory,
    selectedCollection,
    needsReviewOnly,
    selectedBrand,
    searchQuery,
    warehouseFilter,
    maxPrice,
    sortBy,
  ]);

  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  const resetFilters = () => {
    setCataloguePreset({
      category: 'All',
      brand: 'All',
      search: '',
      collection: 'All',
      needsReviewOnly: false,
    });
    setWarehouseFilter('all');
    setMaxPrice(DEFAULT_MAX_PRICE);
    setSortBy('featured');
  };

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedCollection !== 'All' ||
    needsReviewOnly ||
    selectedBrand !== 'All' ||
    searchQuery.trim() !== '' ||
    warehouseFilter !== 'all' ||
    maxPrice < DEFAULT_MAX_PRICE;

  const formatCollectionLabel = (col: string) => {
    if (col === 'All') return 'All';
    return col
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const heading =
    selectedCollection !== 'All'
      ? formatCollectionLabel(selectedCollection)
      : selectedCategory === 'All'
      ? 'All Products'
      : formatCategoryLabel(selectedCategory);

  return (
    <main className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-9 min-w-0">
      {/* Catalogue Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E7E4DE]">
        <div className="min-w-0">
          <p className="text-xs text-[#5C6268]">
            MANOGYAM · Public catalogue import ({activeProducts.length} unique products · prices &amp; stock awaiting verification)
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1B] mt-1 truncate">
            {heading}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#181A1B] bg-white border border-[#D8D4CC] rounded-lg cursor-pointer whitespace-nowrap"
          >
            {showMobileFilters ? (
              <X className="w-3.5 h-3.5" />
            ) : (
              <SlidersHorizontal className="w-3.5 h-3.5" />
            )}
            <span>{showMobileFilters ? 'Hide Filters' : 'Filters'}</span>
          </button>

          <label className="flex items-center gap-2 text-xs text-[#525860]">
            <span className="hidden sm:inline">Sort</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort products"
              className="px-3 py-2 text-xs font-medium text-[#181A1B] bg-white border border-[#D8D4CC] rounded-lg cursor-pointer"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="discount">Highest Discount</option>
              <option value="name-asc">Name: A to Z</option>
            </select>
          </label>
        </div>
      </div>

      {/* Collection quick-filter chips */}
      <div className="mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {COLLECTION_OPTIONS.map((col) => {
          const active = selectedCollection === col;
          const count = counts.byCollection[col] ?? 0;
          return (
            <button
              key={col}
              type="button"
              onClick={() =>
                setCataloguePreset((prev) => ({ ...prev, collection: col }))
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#15573E] border-[#15573E] text-white'
                  : 'bg-white border-[#E7E4DE] text-[#374151] hover:border-[#181A1B]'
              }`}
            >
              {col === 'All' ? 'All Collections' : formatCollectionLabel(col)} ({count})
            </button>
          );
        })}
      </div>

      {/* Main layout: Sidebar filters + Responsive Product Grid */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        <aside
          className={`lg:col-span-3 space-y-5 min-w-0 ${
            showMobileFilters
              ? 'block bg-white border border-[#E7E4DE] rounded-xl p-4 lg:bg-transparent lg:border-0 lg:p-0'
              : 'hidden lg:block'
          }`}
        >
          {/* Search box */}
          <div className="space-y-2">
            <label
              htmlFor="catalogue-search"
              className="text-xs font-semibold text-[#181A1B] block"
            >
              Search products, colour or SKU
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#8C939C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="catalogue-search"
                type="text"
                value={searchQuery}
                onChange={(e) =>
                  setCataloguePreset((prev) => ({
                    ...prev,
                    search: e.target.value,
                  }))
                }
                placeholder="Gripper, badminton, cone, band..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D8D4CC] rounded-lg focus:border-[#15573E]"
              />
            </div>
          </div>

          {/* Category Filter */}
          <div className="space-y-2 pt-4 border-t border-[#E7E4DE]">
            <p className="text-xs font-semibold text-[#181A1B]">Category</p>
            <div className="space-y-1">
              {categoryList.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setCataloguePreset((prev) => ({ ...prev, category: cat }))
                  }
                  className={`w-full flex items-center justify-between gap-2 text-left px-3 py-2 text-xs sm:text-sm rounded-lg transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#181A1B] text-white font-medium'
                      : 'text-[#4A4F55] hover:bg-[#EFECE6] hover:text-[#181A1B]'
                  }`}
                >
                  <span className="truncate">
                    {cat === 'All' ? 'All Categories' : formatCategoryLabel(cat)}
                  </span>
                  <span
                    className={`text-[11px] tabular-nums shrink-0 ${
                      selectedCategory === cat ? 'text-white/80' : 'text-[#6B7280]'
                    }`}
                  >
                    {counts.byCategory[cat] ?? 0}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Owner Review Filter */}
          <div className="space-y-2 pt-4 border-t border-[#E7E4DE]">
            <label className="flex items-start gap-2.5 text-xs text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={needsReviewOnly}
                onChange={(e) =>
                  setCataloguePreset((prev) => ({
                    ...prev,
                    needsReviewOnly: e.target.checked,
                  }))
                }
                className="mt-0.5 accent-[#92400E]"
              />
              <span>
                Flagged for owner review ({counts.needsReview})
                <span className="block text-[11px] text-[#6B7280] mt-0.5">
                  Missing HSN, blank brand, category check, or unverified price/stock.
                </span>
              </span>
            </label>
          </div>

          {/* Warehouse Hub Availability Filter */}
          <div className="space-y-2 pt-4 border-t border-[#E7E4DE]">
            <p className="text-xs font-semibold text-[#181A1B]">
              Verified Warehouse Stock
            </p>
            <div className="space-y-1">
              {(
                [
                  { id: 'all', label: 'Show All Catalogue Items' },
                  { id: 'noida', label: 'Verified · Dadri / UP Hub' },
                  { id: 'bangalore', label: 'Verified · Malur / Bengaluru Hub' },
                ] as { id: 'all' | WarehouseId; label: string }[]
              ).map((hub) => (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => setWarehouseFilter(hub.id)}
                  className={`w-full text-left px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    warehouseFilter === hub.id
                      ? 'bg-[#15573E]/10 text-[#15573E]'
                      : 'text-[#4A4F55] hover:bg-[#EFECE6]'
                  }`}
                >
                  {hub.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#6B7280] leading-relaxed">
              Hub filters show owner-verified stock only. Unverified imports stay
              hidden from hub stock counts until confirmed in Seller Admin.
            </p>
          </div>

          {/* Price Ceiling Slider */}
          <div className="space-y-2 pt-4 border-t border-[#E7E4DE]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#181A1B]">Max Price</span>
              <span className="font-mono tabular-nums text-[#374151]">
                Up to ₹{maxPrice.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={5000}
              step={100}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              aria-label="Maximum price filter"
              className="w-full accent-[#15573E] cursor-pointer"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#374151] bg-white border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Filters</span>
            </button>
          )}
        </aside>

        {/* Results Grid */}
        <section className="lg:col-span-9 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5C6268] mb-4 flex-wrap">
            <span className="tabular-nums">
              Showing {displayedProducts.length} of {filteredProducts.length} matching
              {' '}({activeProducts.length} total products)
            </span>
            {warehouseFilter !== 'all' && (
              <span>
                Filtered by verified{' '}
                {warehouseFilter === 'noida' ? 'Dadri / UP Hub' : 'Malur / Bengaluru Hub'}{' '}
                stock
              </span>
            )}
          </div>

          {isLoadingCatalog ? (
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-[#E7E4DE] rounded-xl overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-[#EFECE6]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 bg-[#EFECE6] rounded w-1/3" />
                    <div className="h-4 bg-[#EFECE6] rounded w-3/4" />
                    <div className="h-4 bg-[#EFECE6] rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : catalogError ? (
            <div className="bg-white border border-[#FCA5A5] rounded-xl p-8 text-center space-y-4">
              <p className="font-display text-lg font-semibold text-[#991B1B]">
                Unable to load catalogue
              </p>
              <p className="text-sm text-[#5C6268] max-w-md mx-auto">
                {catalogError}
              </p>
              <button
                type="button"
                onClick={() => void refreshCatalog()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg transition-colors cursor-pointer"
              >
                Retry Loading Catalogue
              </button>
            </div>
          ) : activeProducts.length === 0 ? (
            <div className="bg-white border border-[#E7E4DE] rounded-xl p-10 text-center space-y-3">
              <p className="font-display text-lg font-semibold text-[#181A1B]">
                Catalogue is currently empty
              </p>
              <p className="text-sm text-[#5C6268] max-w-md mx-auto">
                No active retail products have been published yet.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E7E4DE] rounded-xl p-10 text-center space-y-4">
              <p className="font-display text-lg font-semibold text-[#181A1B]">
                No products match your filters
              </p>
              <p className="text-sm text-[#5C6268] max-w-md mx-auto">
                {warehouseFilter !== 'all'
                  ? 'Imported catalogue items currently have unverified stock. Switch back to "Show All Catalogue Items" or verify hub counts in Seller Admin.'
                  : 'Try raising the price ceiling, clearing the search query, or switching categories.'}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
                {displayedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {visibleCount < filteredProducts.length && (
                <div className="flex flex-col items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((prev) => prev + PAGE_SIZE)
                    }
                    className="px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#181A1B] bg-white border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg transition-colors cursor-pointer"
                  >
                    Show More ({filteredProducts.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
