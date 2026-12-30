import { Heart, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import {
  formatINR,
  getAvailableStock,
  getDiscountPercent,
} from '../utils/commerce';
import {
  formatCategoryLabel,
  getProductDisplayName,
  getStorefrontProductMeta,
  getVariantDisplay,
  isRemoteCatalogPhoto,
} from '../utils/display';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  /** Optional quiet inline kicker such as "Best Seller", "Top Product", or "Amazing Deal" (unboxed, zero pills). */
  kicker?: string;
}

export function ProductCard({ product, kicker }: ProductCardProps) {
  const { openProduct, addToCart, wishlist, toggleWishlist } = useStore();
  const primaryVariant = product.variants[0];
  if (!primaryVariant) return null;

  const primaryVarDisplay = getVariantDisplay(product.id, primaryVariant);
  const displayName = getProductDisplayName(product);
  const meta = getStorefrontProductMeta(product.id);
  const categoryLabel = formatCategoryLabel(product.category);
  const isWishlisted = wishlist.includes(product.id);
  const discountPct = getDiscountPercent(
    primaryVariant.mrp,
    primaryVariant.sellingPrice
  );
  const savings = Math.max(0, primaryVariant.mrp - primaryVariant.sellingPrice);
  const isStockUnverified = product.stockVerified === false;
  const noidaAvail = getAvailableStock(primaryVariant.stock, 'noida');
  const blrAvail = getAvailableStock(primaryVariant.stock, 'bangalore');
  const totalAvail = noidaAvail + blrAvail;
  const canAddToBag = isStockUnverified || totalAvail > 0;
  const isRemotePhoto = isRemoteCatalogPhoto(product.image);
  const photoCount = product.images?.length ?? (product.image ? 1 : 0);

  // Deduplicated colour swatches across variants
  const colorSwatches = Array.from(
    new Map(
      product.variants
        .map((v) => getVariantDisplay(product.id, v))
        .filter((vd) => Boolean(vd.colorHex))
        .map((vd) => [
          vd.colorHex!.toLowerCase(),
          { hex: vd.colorHex!, label: vd.colorLabel ?? 'Standard Finish' },
        ])
    ).values()
  ).slice(0, 4);

  const derivedKicker =
    kicker ??
    (product.collections?.includes('BEST SELLERS')
      ? 'Best Seller'
      : product.collections?.includes('TOP PRODUCTS')
      ? 'Top Product'
      : product.collections?.includes('AMAZING DEALS')
      ? 'Amazing Deal'
      : undefined);

  const stockNote = isStockUnverified
    ? 'Verify price & stock'
    : totalAvail === 0
    ? 'Mock stock: Out'
    : totalAvail <= primaryVariant.stock.reorderThreshold
    ? `Mock stock: Low (${totalAvail})`
    : 'Mock stock: In stock';

  const photoCaption = product.isPublicImport
    ? photoCount > 1
      ? `Source photo · ${photoCount} photos`
      : 'Source catalogue photo'
    : meta?.isIllustrativePhoto
    ? 'Illustrative demo photo · specs awaiting verification'
    : 'Catalogue photo';

  return (
    <article className="group flex flex-col bg-white border border-[#E7E4DE] hover:border-[#CFC9BE] rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(24,26,27,0.06)] min-w-0">
      {/* Studio product image */}
      <div
        className={`relative aspect-[4/3] overflow-hidden ${
          isRemotePhoto ? 'bg-white' : 'bg-[#F2EFE9]'
        }`}
      >
        <button
          type="button"
          onClick={() => openProduct(product.id)}
          className="block w-full h-full text-left cursor-pointer"
          aria-label={`View details for ${displayName}`}
        >
          <ProductVisual
            productId={product.id}
            image={product.image}
            artworkKind={product.artworkKind}
            alt={displayName}
            className={
              isRemotePhoto
                ? 'w-full h-full object-contain bg-white p-2.5 transition-transform duration-300 group-hover:scale-[1.03]'
                : 'w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]'
            }
          />
        </button>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isWishlisted
              ? 'bg-[#181A1B] text-white'
              : 'bg-white/95 border border-[#E7E4DE] text-[#374151] hover:bg-white hover:text-[#181A1B]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Unboxed retail metadata, MRP/sale pricing, swatches, and primary Bag CTA */}
      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3 min-w-0 border-t border-[#F2EFE9]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5C6268] truncate">
            <span>{categoryLabel}</span>
            {derivedKicker && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#15573E] font-semibold">
                  {derivedKicker}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => openProduct(product.id)}
            className="block text-left cursor-pointer w-full"
          >
            <h3 className="text-sm sm:text-[15px] font-semibold text-[#181A1B] leading-snug group-hover:text-[#15573E] transition-colors line-clamp-2">
              {displayName}
            </h3>
          </button>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[11px] text-[#6B7280] truncate">
              {product.color
                ? product.color
                : product.variants.length > 1
                ? `${product.variants.length} options · ${primaryVarDisplay.attribute}`
                : primaryVarDisplay.attribute}
              {product.size ? ` · ${product.size}` : ''}
            </p>
            {colorSwatches.length > 0 && (
              <div
                className="flex items-center gap-1 shrink-0"
                aria-label="Colour indicator"
              >
                {colorSwatches.map((swatch) => (
                  <span
                    key={swatch.hex}
                    title={swatch.label}
                    className="w-3 h-3 rounded-full border border-black/15"
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2.5 pt-2.5 border-t border-[#F0EDE7] min-w-0">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 sm:gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-bold tabular-nums text-[#181A1B]">
                {formatINR(primaryVariant.sellingPrice)}
              </span>
              {primaryVariant.mrp > primaryVariant.sellingPrice && (
                <span className="text-[11px] sm:text-xs tabular-nums text-[#8C939C] line-through">
                  {formatINR(primaryVariant.mrp)}
                </span>
              )}
              {discountPct > 0 && (
                <span className="text-[11px] sm:text-xs font-semibold tabular-nums text-[#15573E]">
                  {discountPct}% off
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#5C6268] mt-0.5 truncate tabular-nums">
              {savings > 0 ? `Save ${formatINR(savings)} · ` : ''}
              <span
                className={
                  isStockUnverified
                    ? 'text-[#92400E] font-medium'
                    : totalAvail === 0
                    ? 'text-[#B91C1C] font-medium'
                    : totalAvail <= primaryVariant.stock.reorderThreshold
                    ? 'text-[#B45309] font-medium'
                    : ''
                }
              >
                {stockNote}
              </span>
            </p>
            <p className="text-[10px] text-[#7A8189] mt-0.5 truncate">
              {photoCaption}
              {product.needsOwnerReview && product.isPublicImport
                ? ' · Needs review'
                : ''}
            </p>
          </div>

          <button
            type="button"
            disabled={!canAddToBag}
            onClick={() => addToCart(product.id, primaryVariant.id, 1, true)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] disabled:bg-[#D8D4CC] disabled:text-[#6B7280] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>
              {!canAddToBag
                ? 'Out of Stock'
                : isStockUnverified
                ? 'Add to Bag (Mock)'
                : 'Add to Bag'}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
