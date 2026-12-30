import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Heart,
  HelpCircle,
  MapPin,
  MessageSquare,
  Minus,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BUSINESS_INFO, WAREHOUSE_HUBS } from '../data/business';
import {
  checkPinCodeServiceability,
  computeGstBreakdown,
  formatINR,
  formatINRWithPaise,
  getAvailableStock,
  getDiscountPercent,
  getWarehouseLabel,
  SAMPLE_PINS,
} from '../utils/commerce';
import {
  formatCategoryLabel,
  formatManogyamCopy,
  getProductDisplayDescription,
  getProductDisplayHighlights,
  getProductDisplayName,
  getProductDisplayShortDescription,
  getProductDisplaySpecs,
  getProductGuideDisplay,
  getProductHsnDisplay,
  getProductWarrantyDisplay,
  getStorefrontProductMeta,
  getVariantDisplay,
} from '../utils/display';
import { parseApprovedVideoUrl } from '../utils/video';
import { ApprovedVideoPlayer } from './ApprovedVideoPlayer';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';

type AccordionKey =
  | 'specs'
  | 'howToUse'
  | 'materialCare'
  | 'deliveryReturns'
  | 'reviews'
  | 'faqs';

function AccordionItem({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div id={id} className="border-b border-[#E7E4DE] last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full py-4 sm:py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
      >
        <div className="min-w-0">
          <span className="font-display text-base sm:text-lg font-bold text-[#181A1B] group-hover:text-[#15573E] transition-colors">
            {title}
          </span>
          {summary && !open && (
            <p className="text-xs text-[#6B7280] mt-0.5 truncate">{summary}</p>
          )}
        </div>
        <span className="w-8 h-8 rounded-full bg-[#FAF8F5] group-hover:bg-[#EFECE6] inline-flex items-center justify-center text-[#181A1B] shrink-0 transition-colors">
          {open ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>
      {open && <div className="pb-6 text-sm text-[#374151]">{children}</div>}
    </div>
  );
}

export function ProductDetailView() {
  const {
    products,
    selectedProductId,
    openCatalogue,
    openGuides,
    setView,
    addToCart,
    wishlist,
    toggleWishlist,
    deliveryPin,
    setDeliveryPin,
    setIsCartOpen,
  } = useStore();

  const product =
    products.find((p) => p.id === selectedProductId) ?? products[0];

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product?.variants[0]?.id ?? ''
  );
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [pinInput, setPinInput] = useState(deliveryPin || '203207');
  const [showGstBreakup, setShowGstBreakup] = useState(false);
  const [openSections, setOpenSections] = useState<Record<AccordionKey, boolean>>({
    specs: true,
    howToUse: false,
    materialCare: false,
    deliveryReturns: false,
    reviews: false,
    faqs: false,
  });

  useEffect(() => {
    if (product?.variants[0]) {
      setSelectedVariantId(product.variants[0].id);
      setActiveImageIndex(0);
      setQuantity(1);
      setShowGstBreakup(false);
      setOpenSections({
        specs: true,
        howToUse: false,
        materialCare: false,
        deliveryReturns: false,
        reviews: false,
        faqs: false,
      });
    }
  }, [product?.id]);

  useEffect(() => {
    if (deliveryPin) {
      setPinInput(deliveryPin);
    }
  }, [deliveryPin]);

  if (!product || !product.variants[0]) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center space-y-4">
          <p className="font-display text-xl font-bold text-[#111315]">
            Product Not Available
          </p>
          <p className="text-sm text-[#6B7280] max-w-md mx-auto">
            This item is currently unavailable or the catalogue has not been seeded yet.
          </p>
          <button
            type="button"
            onClick={() => openCatalogue({ category: 'All', brand: 'All' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg transition-colors cursor-pointer"
          >
            Back to Catalogue
          </button>
        </div>
      </main>
    );
  }

  const displayName = getProductDisplayName(product);
  const displayMeta = getStorefrontProductMeta(product.id);
  const categoryLabel = formatCategoryLabel(product.category);
  const variant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0];
  const variantDisplay = getVariantDisplay(product.id, variant);
  const displayHighlights = getProductDisplayHighlights(product);
  const displaySpecs = getProductDisplaySpecs(product);
  const hsnDisplay = getProductHsnDisplay(product);
  const warrantyDisplay = getProductWarrantyDisplay(product);

  const isWishlisted = wishlist.includes(product.id);
  const discountPct = getDiscountPercent(variant.mrp, variant.sellingPrice);
  const savings = Math.max(0, variant.mrp - variant.sellingPrice);
  const isStockUnverified = product.stockVerified === false;
  const noidaAvail = getAvailableStock(variant.stock, 'noida');
  const blrAvail = getAvailableStock(variant.stock, 'bangalore');
  const totalAvail = noidaAvail + blrAvail;
  const canAddToBag = isStockUnverified || totalAvail > 0;
  const galleryImages =
    product.images && product.images.length > 0
      ? product.images.map((img) => img.sourceUrl)
      : product.image
      ? [product.image]
      : [];
  const safeImageIndex =
    galleryImages.length > 0
      ? Math.min(activeImageIndex, galleryImages.length - 1)
      : 0;
  const activePhotoUrl = galleryImages[safeImageIndex] ?? product.image;
  const isRemoteGallery = Boolean(
    activePhotoUrl && /^https:\/\//i.test(activePhotoUrl)
  );

  const pinResult = checkPinCodeServiceability(
    pinInput,
    isStockUnverified ? undefined : variant.stock
  );
  const gst = computeGstBreakdown(variant.sellingPrice, variant.gstRate);
  const guide = getProductGuideDisplay(product);
  const parsedGuideVideo = parseApprovedVideoUrl(guide?.approvedVideoUrl);
  const hasApprovedVideo = Boolean(
    parsedGuideVideo && parsedGuideVideo !== 'INVALID'
  );

  // Deduplicated colour swatches across aligned storefront variants
  const uniqueColors = Array.from(
    new Map(
      product.variants
        .map((v) => ({ variantId: v.id, display: getVariantDisplay(product.id, v) }))
        .filter((entry) => Boolean(entry.display.colorHex))
        .map((entry) => [
          entry.display.colorHex!.toLowerCase(),
          {
            hex: entry.display.colorHex!,
            label: entry.display.colorLabel ?? 'Finish (Demo)',
            firstVariantId: entry.variantId,
          },
        ])
    ).values()
  );

  const selectedColorLabel = variantDisplay.colorLabel;

  const toggleSection = (key: AccordionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const jumpToHowToUse = () => {
    setOpenSections((prev) => ({ ...prev, howToUse: true }));
    requestAnimationFrame(() => {
      document
        .getElementById('pdp-section-how-to-use')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const relatedProducts = products
    .filter((p) => p.status === 'active' && p.id !== product.id && p.variants.length > 0)
    .sort((a, b) =>
      a.category === product.category
        ? -1
        : b.category === product.category
        ? 1
        : 0
    )
    .slice(0, 4);

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = checkPinCodeServiceability(pinInput, variant.stock);
    if (res.valid) setDeliveryPin(res.pin);
  };

  const handleBuyNow = () => {
    addToCart(product.id, variant.id, quantity, true);
    setIsCartOpen(true);
  };

  return (
    <main className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-5 lg:py-9 pb-24 md:pb-14 min-w-0">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[#6B7280] mb-5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => openCatalogue({ category: 'All', brand: 'All' })}
          className="inline-flex items-center gap-1 text-[#374151] hover:text-[#111315] font-medium whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Shop All</span>
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() =>
            openCatalogue({ category: product.category, brand: 'All' })
          }
          className="hover:text-[#111315] whitespace-nowrap cursor-pointer"
        >
          {categoryLabel}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#111315] truncate">{displayName}</span>
      </div>

      {/* 1441-Style Clean Two-Column Buying Page */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Product Photo Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-20 space-y-3 min-w-0">
          <div
            className={`relative aspect-[4/3] border border-[#E7E4DE] rounded-xl overflow-hidden ${
              isRemoteGallery ? 'bg-white' : 'bg-[#F2EFE9]'
            }`}
          >
            <ProductVisual
              productId={product.id}
              image={activePhotoUrl}
              artworkKind={product.artworkKind}
              alt={`${displayName} — photo ${safeImageIndex + 1}`}
              priority
              className={
                isRemoteGallery
                  ? 'w-full h-full object-contain bg-white p-4'
                  : 'w-full h-full object-cover'
              }
            />
            {galleryImages.length > 1 && (
              <span className="absolute bottom-3 right-3 px-2.5 py-1 text-[11px] font-mono tabular-nums font-semibold bg-[#181A1B]/80 text-white rounded-md">
                {safeImageIndex + 1} / {galleryImages.length}
              </span>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
              role="list"
              aria-label="Product photo thumbnails"
            >
              {galleryImages.map((src, idx) => (
                <button
                  key={`${product.id}-img-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`View photo ${idx + 1} of ${galleryImages.length}`}
                  aria-current={idx === safeImageIndex ? 'true' : undefined}
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-lg border bg-white overflow-hidden shrink-0 cursor-pointer transition-all ${
                    idx === safeImageIndex
                      ? 'border-[#15573E] ring-2 ring-[#15573E]/25'
                      : 'border-[#E7E4DE] hover:border-[#9CA3AF]'
                  }`}
                >
                  <img
                    src={src}
                    alt={`${displayName} thumbnail ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C6268] pt-1">
            <span>
              {product.isPublicImport
                ? `Source catalogue photo (${galleryImages.length} verified ref${galleryImages.length === 1 ? '' : 's'})`
                : `Illustrative demo photo${displayMeta?.sourceLabel ? ` · ${displayMeta.sourceLabel}` : ''}`}
              {' · '}HSN:{' '}
              <span className="font-medium text-[#181A1B]">
                {hsnDisplay}
              </span>
              {' · '}Weight:{' '}
              <span className="font-medium text-[#181A1B]">
                {variantDisplay.weightDisplay}
              </span>
            </span>
            {guide && (
              <button
                type="button"
                onClick={jumpToHowToUse}
                className="inline-flex items-center gap-1.5 font-semibold text-[#15573E] hover:underline whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{hasApprovedVideo ? 'Play how-to video' : 'How-to guide'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Simple Contiguous Purchase Module */}
        <div className="lg:col-span-5 bg-white border border-[#E7E4DE] rounded-xl p-4 sm:p-6 space-y-5 min-w-0">
          {/* Header */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5C6268] flex-wrap">
              <span className="font-medium">
                MANOGYAM · {categoryLabel}
              </span>
              <span className="font-mono tabular-nums text-[#525860]">
                {variantDisplay.demoSku}
              </span>
            </div>

            <h1 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold text-[#181A1B] leading-tight text-balance">
              {displayName}
            </h1>

            <p className="text-xs sm:text-sm text-[#525860] leading-relaxed">
              {getProductDisplayShortDescription(product)}
            </p>
            <p className="text-[11px] text-[#7A8189] leading-relaxed">
              {product.isPublicImport
                ? 'Imported from the verified public Manogyam catalogue. Price, HSN tax rate & warehouse availability require owner verification before live orders.'
                : 'Demo price, stock count & specifications shown for private preview only — verify against actual product packaging before launch.'}
            </p>
            {product.needsOwnerReview && product.reviewReasons && product.reviewReasons.length > 0 && (
              <div className="mt-2 p-3 bg-[#FFFDF7] border border-[#F2E3BE] rounded-lg space-y-1">
                <p className="text-[11px] font-semibold text-[#7C4A03] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  <span>Owner Review Needed ({product.reviewReasons.length})</span>
                </p>
                <ul className="text-[11px] text-[#6B4E1B] list-disc pl-4 space-y-0.5 leading-snug">
                  {product.reviewReasons.slice(0, 6).map((reason, idx) => (
                    <li key={`rev-${idx}`}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Pricing + Expandable GST Breakup */}
          <div className="pt-4 border-t border-[#E7E4DE] space-y-1.5">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl font-bold tabular-nums text-[#111315]">
                {formatINR(variant.sellingPrice)}
              </span>
              {variant.mrp > variant.sellingPrice && (
                <span className="text-base tabular-nums text-[#8C939C] line-through">
                  MRP {formatINR(variant.mrp)}
                </span>
              )}
              {discountPct > 0 && (
                <span className="text-sm font-semibold tabular-nums text-[#15573E]">
                  {discountPct}% off (Save {formatINR(savings)})
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-[#525860]">
              <span>Demo price · est. GST slab {variant.gstRate}% (awaiting verification)</span>
              <button
                type="button"
                onClick={() => setShowGstBreakup((v) => !v)}
                className="inline-flex items-center gap-1 text-[#15573E] font-medium hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>Demo GST Breakup</span>
                {showGstBreakup ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {showGstBreakup && (
              <div className="mt-2 p-3 bg-[#FAF8F5] border border-[#E7E4DE] rounded-lg text-xs space-y-1.5 text-[#374151]">
                <div className="flex justify-between">
                  <span>Taxable Base Value</span>
                  <span className="font-mono tabular-nums">
                    {formatINRWithPaise(gst.basePrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>GST ({variant.gstRate}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatINRWithPaise(gst.gstAmount)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-[#111315] pt-1.5 border-t border-[#E7E4DE]">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatINRWithPaise(variant.sellingPrice)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Clear Colour & Size/Weight Option Selectors */}
          <div className="pt-4 border-t border-[#E7E4DE] space-y-4">
            {uniqueColors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111315]">Finish / Colour (Demo)</span>
                  <span className="text-[#525860]">{selectedColorLabel}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {uniqueColors.map((swatch) => {
                    const active =
                      variantDisplay.colorHex?.toLowerCase() ===
                      swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(swatch.firstVariantId);
                          setQuantity(1);
                        }}
                        aria-label={`Select finish ${swatch.label}`}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#15573E] bg-[#15573E]/5 text-[#181A1B]'
                            : 'border-[#E7E4DE] text-[#525860] hover:border-[#9CA3AF]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span>{swatch.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#111315]">Demo Option</span>
                <span className="text-[#525860] truncate max-w-[220px]">
                  {variantDisplay.label}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {product.variants.map((v) => {
                  const vd = getVariantDisplay(product.id, v);
                  const avail = getAvailableStock(v.stock);
                  const selected = v.id === variant.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQuantity(1);
                      }}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#15573E] bg-[#15573E]/5'
                          : 'border-[#E7E4DE] hover:border-[#9CA3AF] bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111315] truncate">
                          {vd.attribute}
                        </span>
                        <span className="text-xs font-bold tabular-nums text-[#111315] shrink-0">
                          {formatINR(v.sellingPrice)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B7280] mt-0.5 tabular-nums truncate">
                        {isStockUnverified
                          ? 'Stock awaiting verification'
                          : avail > 0
                          ? `Mock stock: ${avail}`
                          : 'Mock stock: Out'}{' '}
                        · {vd.unitType === 'set' ? 'Set' : 'Piece'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quantity & Primary Purchase CTAs */}
          <div className="pt-4 border-t border-[#E7E4DE] space-y-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div className="inline-flex items-center border border-[#D8D4CC] rounded-lg bg-white shrink-0">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 h-10 inline-flex items-center justify-center text-[#374151] hover:text-[#181A1B] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-7 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() =>
                    setQuantity((q) =>
                      Math.min(50, isStockUnverified ? 50 : Math.max(1, totalAvail), q + 1)
                    )
                  }
                  className="w-9 h-10 inline-flex items-center justify-center text-[#374151] hover:text-[#181A1B] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canAddToBag}
                onClick={() => addToCart(product.id, variant.id, quantity, true)}
                className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 sm:px-5 h-10 text-xs sm:text-sm font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] disabled:bg-[#D8D4CC] disabled:text-[#6B7280] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>
                  {!canAddToBag
                    ? 'Out of Stock'
                    : isStockUnverified
                    ? 'Add to Bag (Mock)'
                    : 'Add to Bag'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className={`w-10 h-10 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  isWishlisted
                    ? 'bg-[#181A1B] border-[#181A1B] text-white'
                    : 'bg-white border-[#D8D4CC] text-[#374151] hover:border-[#181A1B]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              disabled={!canAddToBag}
              onClick={handleBuyNow}
              className="w-full py-3 text-sm font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] disabled:bg-[#D8D4CC] rounded-lg transition-colors cursor-pointer"
            >
              Demo Checkout · {formatINR(variant.sellingPrice * quantity)}
            </button>
            {isStockUnverified && (
              <p className="text-[11px] text-[#92400E] text-center">
                Unverified stock — mock pilot order only (no live inventory reserved).
              </p>
            )}
          </div>

          {/* Compact Delivery Check & Warehouse Availability */}
          <div className="pt-4 border-t border-[#E7E4DE] space-y-2.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#111315]">
                <MapPin className="w-3.5 h-3.5 text-[#15573E]" />
                Simulated Delivery Check
              </span>
              <span className="text-[#5C6268] tabular-nums text-right">
                {isStockUnverified
                  ? 'Hub stock awaiting verification'
                  : `Mock · Dadri/UP: ${noidaAvail} · Malur/BLR: ${blrAvail}`}
              </span>
            </div>

            <form onSubmit={handlePinSubmit} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit PIN"
                className="flex-1 px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF8F5] border border-[#D8D4CC] rounded-lg focus:bg-white focus:border-[#15573E]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[#111315] bg-white border border-[#D8D4CC] hover:border-[#111315] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Check
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PINS.map((s) => (
                <button
                  key={s.pin}
                  type="button"
                  onClick={() => {
                    setPinInput(s.pin);
                    setDeliveryPin(s.pin);
                  }}
                  className="px-2 py-0.5 text-[11px] font-medium text-[#4B5563] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded transition-colors cursor-pointer"
                >
                  {s.label} {s.pin}
                </button>
              ))}
            </div>

            <div className="text-xs leading-relaxed">
              {pinResult.serviceable && pinResult.assignedHub ? (
                <p className="text-[#15573E] font-medium">
                  Estimated (demo simulation): {pinResult.message}{' '}
                  <span className="text-[#525860] font-normal">
                    · {getWarehouseLabel(pinResult.assignedHub)}
                  </span>
                </p>
              ) : (
                <p className="text-[#B91C1C] font-medium">{pinResult.message}</p>
              )}
            </div>
          </div>

          {guide && (
            <div className="pt-3 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={jumpToHowToUse}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#15573E] bg-[#15573E]/8 hover:bg-[#15573E]/15 rounded-lg transition-colors cursor-pointer"
              >
                {hasApprovedVideo ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5" />
                )}
                <span>
                  {hasApprovedVideo
                    ? 'Watch Video & How to Use'
                    : 'How to Use & Care Guide'}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openGuides({
                    category: product.category,
                    productId: product.id,
                    search: '',
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#525860] hover:text-[#181A1B] cursor-pointer"
              >
                <span>Full Product Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Product Information Accordions */}
      <section
        id="product-details-accordions"
        className="mt-10 sm:mt-14 bg-white border border-[#E7E4DE] rounded-xl px-4 sm:px-8"
      >
        <AccordionItem
          id="pdp-section-specs"
          title="Specifications"
          summary="Material, dimensions, HSN, retail unit, and highlights"
          open={openSections.specs}
          onToggle={() => toggleSection('specs')}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
            <div className="lg:col-span-6 space-y-4">
              <p className="text-sm text-[#4B5563] leading-relaxed">
                {getProductDisplayDescription(product)}
              </p>
              <p className="text-[11px] text-[#7C4A03] bg-[#FFFDF7] border border-[#F2E3BE] rounded-lg px-3 py-2">
                Product-aligned preview fields below clearly mark every
                unverified item as <strong>Awaiting verification</strong>.
                Confirm packaging details before public launch.
              </p>
              <ul className="space-y-2 text-xs sm:text-sm text-[#374151]">
                {displayHighlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15573E] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6 divide-y divide-[#EFECE6]">
              {displaySpecs.map((spec) => (
                <div
                  key={spec.label}
                  className="py-2.5 first:pt-0 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 text-xs sm:text-sm"
                >
                  <span className="font-medium text-[#6B7280]">{spec.label}</span>
                  <span
                    className={`sm:col-span-2 font-medium ${
                      spec.value.toLowerCase().includes('awaiting')
                        ? 'text-[#7C4A03]'
                        : 'text-[#181A1B]'
                    }`}
                  >
                    {spec.value}
                  </span>
                </div>
              ))}
              <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 text-xs sm:text-sm">
                <span className="font-medium text-[#6B7280]">Selected Demo SKU</span>
                <span className="sm:col-span-2 font-mono tabular-nums text-[#181A1B] font-medium">
                  {variantDisplay.demoSku}
                </span>
              </div>
              <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 text-xs sm:text-sm">
                <span className="font-medium text-[#6B7280]">Item Weight</span>
                <span className="sm:col-span-2 text-[#7C4A03] font-medium">
                  {variantDisplay.weightDisplay}
                </span>
              </div>
              <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 text-xs sm:text-sm">
                <span className="font-medium text-[#6B7280]">Warranty</span>
                <span className="sm:col-span-2 text-[#7C4A03] font-medium">
                  {warrantyDisplay}
                </span>
              </div>
            </div>
          </div>
        </AccordionItem>

        {guide && (
          <AccordionItem
            id="pdp-section-how-to-use"
            title={
              hasApprovedVideo
                ? 'How to Use & Short Video'
                : 'How to Use'
            }
            summary="Step-by-step usage, setup, safety notes, and on-demand video"
            open={openSections.howToUse}
            onToggle={() => toggleSection('howToUse')}
          >
            <div className="space-y-5">
              <ApprovedVideoPlayer
                approvedVideoUrl={guide.approvedVideoUrl}
                videoTitle={
                  guide.videoTitle
                    ? formatManogyamCopy(guide.videoTitle)
                    : undefined
                }
                productName={displayName}
                isDemoGuide={guide.isDemoGuide}
                compact
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl space-y-2.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                    <CheckCircle2 className="w-4 h-4 text-[#15573E]" />
                    <span>Step-by-Step Usage</span>
                  </h3>
                  <ol className="space-y-2 text-xs sm:text-sm text-[#374151] list-decimal pl-5 leading-relaxed">
                    {guide.howToUseSteps.map((step, i) => (
                      <li key={`use-${i}`}>{formatManogyamCopy(step)}</li>
                    ))}
                  </ol>
                </div>

                <div className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl space-y-2.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                    <Wrench className="w-4 h-4 text-[#15573E]" />
                    <span>Setup &amp; Assembly</span>
                  </h3>
                  {guide.assemblySteps.length > 0 ? (
                    <ol className="space-y-2 text-xs sm:text-sm text-[#374151] list-decimal pl-5 leading-relaxed">
                      {guide.assemblySteps.map((step, i) => (
                        <li key={`asm-${i}`}>{formatManogyamCopy(step)}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-xs text-[#5C6268]">
                      Ready to use out of the box—no assembly required.
                    </p>
                  )}
                </div>
              </div>

              <div className="p-4 bg-[#FFFDF7] border border-[#F2E3BE] rounded-xl space-y-2">
                <h3 className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#7C4A03]">
                  <AlertTriangle className="w-4 h-4 text-[#B45309]" />
                  <span>Safety Reminders</span>
                </h3>
                <ul className="space-y-1.5 text-xs text-[#4A3B22] leading-relaxed list-disc pl-5">
                  {guide.safetyNotes.map((note, i) => (
                    <li key={`safe-${i}`}>{formatManogyamCopy(note)}</li>
                  ))}
                </ul>
              </div>
            </div>
          </AccordionItem>
        )}

        <AccordionItem
          id="pdp-section-material-care"
          title="Material & Care"
          summary="Cleaning, storage, and material durability instructions"
          open={openSections.materialCare}
          onToggle={() => toggleSection('materialCare')}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#181A1B]">
                <Sparkles className="w-4 h-4 text-[#15573E]" />
                <span>Care &amp; Maintenance</span>
              </h3>
              {guide?.careAndMaintenance && guide.careAndMaintenance.length > 0 ? (
                <ul className="space-y-2 text-xs sm:text-sm text-[#374151] leading-relaxed list-disc pl-5">
                  {guide.careAndMaintenance.map((note, i) => (
                    <li key={`care-${i}`}>{formatManogyamCopy(note)}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs sm:text-sm text-[#5C6268]">
                  Follow the care leaflet included inside your retail box.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#181A1B]">
                Material Summary
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-[#374151]">
                {displaySpecs
                  .filter((s) =>
                    /material|finish|seasoning|spring|tube|cord|glass|bottle|handle|body/i.test(
                      s.label
                    )
                  )
                  .map((s) => (
                    <li key={s.label}>
                      <span className="font-medium text-[#6B7280]">{s.label}:</span>{' '}
                      <span
                        className={`font-medium ${
                          s.value.toLowerCase().includes('awaiting')
                            ? 'text-[#7C4A03]'
                            : 'text-[#181A1B]'
                        }`}
                      >
                        {s.value}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </AccordionItem>

        <AccordionItem
          id="pdp-section-delivery-returns"
          title="Delivery & Returns"
          summary="Dadri (UP) & Malur (Bengaluru) hubs · 1–2 day processing · 7-day returns draft"
          open={openSections.deliveryReturns}
          onToggle={() => toggleSection('deliveryReturns')}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[#111315]">
                <Truck className="w-4 h-4 text-[#15573E]" />
                <span>Dual-Hub Dispatch</span>
              </div>
              <p className="text-xs text-[#525860] leading-relaxed">
                Per public manogyam.com terms: in-stock orders process in 1–2
                business days (Mon–Sat) with typical delivery in 4–9 days across
                India. Demo preview simulates free shipping on ₹999+.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[#111315]">
                <RotateCcw className="w-4 h-4 text-[#15573E]" />
                <span>7-Day Return Window (Draft)</span>
              </div>
              <p className="text-xs text-[#525860] leading-relaxed">
                Unused, unaltered items in original packaging with proof of
                purchase qualify within 7 days. Approved refunds take 7–10
                working days to the original payment mode.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[#111315]">
                <ShieldCheck className="w-4 h-4 text-[#15573E]" />
                <span>Support &amp; Policy Drafts</span>
              </div>
              <p className="text-xs text-[#525860] leading-relaxed">
                Support:{' '}
                <a
                  href={BUSINESS_INFO.supportPhoneHref}
                  className="font-mono text-[#15573E] hover:underline"
                >
                  {BUSINESS_INFO.supportPhone}
                </a>{' '}
                ·{' '}
                <a
                  href={BUSINESS_INFO.supportEmailHref}
                  className="text-[#15573E] hover:underline"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>
                . WhatsApp: {BUSINESS_INFO.whatsappStatus}.
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] font-semibold text-[#15573E]">
                <button
                  type="button"
                  onClick={() => {
                    setView('shipping');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:underline cursor-pointer"
                >
                  Shipping Policy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('returns');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:underline cursor-pointer"
                >
                  Returns Policy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('contact');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:underline cursor-pointer"
                >
                  Contact
                </button>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-[#EFECE6] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-[#FAF8F5] rounded-lg space-y-1">
              <p className="font-semibold text-[#181A1B] inline-flex items-center gap-1.5">
                <Warehouse className="w-3.5 h-3.5 text-[#15573E]" />
                {WAREHOUSE_HUBS.noida.displayLabel}
              </p>
              <p className="text-[11px] text-[#525860] leading-relaxed">
                {WAREHOUSE_HUBS.noida.address}
              </p>
              <p className="tabular-nums text-[#374151]">
                {isStockUnverified
                  ? 'Stock: Awaiting owner verification'
                  : `Demo stock: ${noidaAvail > 0 ? `${noidaAvail} ready` : 'Out of stock'}`}{' '}
                ·{' '}
                <a href={WAREHOUSE_HUBS.noida.phoneHref} className="font-mono text-[#15573E] hover:underline">
                  {WAREHOUSE_HUBS.noida.phone}
                </a>
              </p>
            </div>
            <div className="p-3.5 bg-[#FAF8F5] rounded-lg space-y-1">
              <p className="font-semibold text-[#181A1B] inline-flex items-center gap-1.5">
                <Warehouse className="w-3.5 h-3.5 text-[#15573E]" />
                {WAREHOUSE_HUBS.bangalore.displayLabel}
              </p>
              <p className="text-[11px] text-[#525860] leading-relaxed">
                {WAREHOUSE_HUBS.bangalore.address}
              </p>
              <p className="tabular-nums text-[#374151]">
                {isStockUnverified
                  ? 'Stock: Awaiting owner verification'
                  : `Demo stock: ${blrAvail > 0 ? `${blrAvail} ready` : 'Out of stock'}`}{' '}
                ·{' '}
                <a href={WAREHOUSE_HUBS.bangalore.phoneHref} className="font-mono text-[#15573E] hover:underline">
                  {WAREHOUSE_HUBS.bangalore.phone}
                </a>
              </p>
            </div>
          </div>
        </AccordionItem>

        <AccordionItem
          id="pdp-section-reviews"
          title="Customer Reviews"
          summary="Genuine buyer feedback only"
          open={openSections.reviews}
          onToggle={() => toggleSection('reviews')}
        >
          <div className="p-5 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-[#E7E4DE] inline-flex items-center justify-center text-[#15573E] shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#181A1B]">
                  No published customer reviews yet
                </p>
                <p className="text-xs text-[#525860] leading-relaxed max-w-lg">
                  This private preview never shows placeholder star ratings or
                  fabricated testimonials. Genuine reviews will appear here once
                  live customer orders are delivered.
                </p>
              </div>
            </div>
          </div>
        </AccordionItem>

        {guide && guide.faqs.length > 0 && (
          <AccordionItem
            id="pdp-section-faqs"
            title="Frequently Asked Questions"
            summary={`${guide.faqs.length} quick answers`}
            open={openSections.faqs}
            onToggle={() => toggleSection('faqs')}
          >
            <div className="divide-y divide-[#EFECE6]">
              {guide.faqs.map((faq, i) => (
                <div key={`faq-${i}`} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <p className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-[#181A1B]">
                    <HelpCircle className="w-4 h-4 text-[#15573E] shrink-0 mt-0.5" />
                    <span>{formatManogyamCopy(faq.question)}</span>
                  </p>
                  <p className="pl-6 text-xs sm:text-sm text-[#4A4F55] leading-relaxed">
                    {formatManogyamCopy(faq.answer)}
                  </p>
                </div>
              ))}
            </div>
          </AccordionItem>
        )}
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1B] mb-5">
            You Might Also Like
          </h2>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile-only compact sticky buy bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/95 backdrop-blur-md border-t border-[#E7E4DE] px-3 py-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold tabular-nums text-[#181A1B] leading-tight">
            {formatINR(variant.sellingPrice * quantity)}
          </p>
          <p className="text-[11px] text-[#5C6268] truncate">
            Demo price · {variantDisplay.attribute}
          </p>
        </div>
        <button
          type="button"
          disabled={!canAddToBag}
          onClick={() => addToCart(product.id, variant.id, quantity, true)}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] disabled:bg-[#D8D4CC] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {!canAddToBag
            ? 'Out of Stock'
            : isStockUnverified
            ? 'Add (Mock)'
            : 'Add to Bag'}
        </button>
      </div>
    </main>
  );
}
