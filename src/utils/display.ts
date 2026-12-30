import {
  OrderItem,
  Product,
  ProductCategory,
  ProductGuide,
  ProductVariant,
  RetailUnitType,
} from '../types/store';
import { ARTWORK_PHOTO_MAP } from '../data/catalog';
import {
  STOREFRONT_PRODUCT_OVERRIDES,
  StorefrontProductOverride,
  StorefrontVariantOverride,
} from '../data/manogyamCatalog';

/**
 * Formats internal category enum values into customer-facing labels.
 * Keeps backend schema/enum values unchanged while rendering "Sports" (not "Sports Goods").
 */
export function formatCategoryLabel(
  category: ProductCategory | 'All' | string
): string {
  if (category === 'All') return 'All';
  if (category === 'Sports Goods') return 'Sports';
  if (category === 'Fitness Accessories') return 'Fitness';
  if (category === 'Home & Kitchen') return 'Home & Kitchen';
  return category;
}

/**
 * Normalizes product/copy strings so only MANOGYAM branding is shown in the storefront UI
 * without breaking underlying backend IDs, SKUs, or SQL migration constraints.
 */
export function formatManogyamCopy(text: string): string {
  if (!text) return '';
  return text
    .replace(/Quick Fit\s*&\s*Manogyam/gi, 'MANOGYAM')
    .replace(/Manogyam\s*&\s*Quick Fit/gi, 'MANOGYAM')
    .replace(/Quick Fit\s+and\s+Manogyam/gi, 'MANOGYAM')
    .replace(/Manogyam\s+and\s+Quick Fit/gi, 'MANOGYAM')
    .replace(/Quick Fit/gi, 'MANOGYAM')
    .replace(/Sports Goods/g, 'Sports')
    .replace(/\bManogyam\b/g, 'MANOGYAM');
}

export function formatProductName(name: string): string {
  return formatManogyamCopy(name).trim();
}

export function getStorefrontProductMeta(
  productId?: string
): StorefrontProductOverride | undefined {
  if (!productId) return undefined;
  return STOREFRONT_PRODUCT_OVERRIDES[productId];
}

export function getProductDisplayName(
  product: Pick<Product, 'id' | 'name'>
): string {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.displayName ??
    formatProductName(product.name)
  );
}

export function getProductDisplayNameById(
  productId: string | undefined,
  fallbackName: string
): string {
  if (productId && STOREFRONT_PRODUCT_OVERRIDES[productId]) {
    return STOREFRONT_PRODUCT_OVERRIDES[productId].displayName;
  }
  return formatProductName(fallbackName);
}

export function getProductDisplayShortDescription(
  product: Pick<Product, 'id' | 'shortDescription'>
): string {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.shortDescription ??
    formatManogyamCopy(product.shortDescription)
  );
}

export function getProductDisplayDescription(
  product: Pick<Product, 'id' | 'description'>
): string {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.description ??
    formatManogyamCopy(product.description)
  );
}

export function getProductDisplayHighlights(product: Product): string[] {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.highlights ??
    product.highlights.map(formatManogyamCopy)
  );
}

export function getProductDisplaySpecs(
  product: Product
): { label: string; value: string }[] {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.specs ??
    product.specs.map((s) => ({
      label: formatManogyamCopy(s.label),
      value: formatManogyamCopy(s.value),
    }))
  );
}

export function getProductHsnDisplay(product: Pick<Product, 'id' | 'hsnCode'>): string {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.hsnDisplay ??
    (product.hsnCode ? `${product.hsnCode} (demo)` : 'Awaiting verification')
  );
}

export function getProductWarrantyDisplay(
  product: Pick<Product, 'id' | 'warranty'>
): string {
  return (
    STOREFRONT_PRODUCT_OVERRIDES[product.id]?.warrantyDisplay ??
    (product.warranty ? formatManogyamCopy(product.warranty) : 'Awaiting verification')
  );
}

export interface VariantDisplayInfo {
  demoSku: string;
  label: string;
  attribute: string;
  unitType: RetailUnitType;
  colorHex?: string;
  colorLabel: string | null;
  weightDisplay: string;
}

export function getVariantDisplay(
  productId: string,
  variant: Pick<ProductVariant, 'id' | 'sku' | 'label' | 'attribute' | 'unitType' | 'colorHex' | 'weightKg'>
): VariantDisplayInfo {
  const prodOverride = STOREFRONT_PRODUCT_OVERRIDES[productId];
  const varOverride: StorefrontVariantOverride | undefined =
    prodOverride?.variants[variant.id];

  if (varOverride) {
    return {
      demoSku: varOverride.demoSku,
      label: varOverride.label,
      attribute: varOverride.attribute,
      unitType: varOverride.unitType,
      colorHex: varOverride.colorHex,
      colorLabel: varOverride.colorLabel,
      weightDisplay: varOverride.weightDisplay,
    };
  }

  return {
    demoSku: variant.sku,
    label: formatManogyamCopy(variant.label),
    attribute: formatManogyamCopy(variant.attribute),
    unitType: variant.unitType,
    colorHex: variant.colorHex,
    colorLabel: getColorLabel(variant.colorHex),
    weightDisplay:
      variant.weightKg !== undefined ? `${variant.weightKg} kg (demo)` : 'Awaiting verification',
  };
}

/**
 * Resolves the customer-facing product guide.
 * If an administrator saves a non-demo approved guide (`isDemoGuide === false`),
 * the admin's guide takes precedence. For default demo records, uses the aligned
 * MANOGYAM override guide while still inheriting any live admin-uploaded `approvedVideoUrl`.
 */
export function getProductGuideDisplay(product: Product): ProductGuide | undefined {
  const override = STOREFRONT_PRODUCT_OVERRIDES[product.id]?.guide;
  const serverGuide = product.guide;

  if (serverGuide && serverGuide.isDemoGuide === false) {
    return serverGuide;
  }

  if (override) {
    return {
      ...override,
      approvedVideoUrl: serverGuide?.approvedVideoUrl || override.approvedVideoUrl,
      videoTitle: serverGuide?.approvedVideoUrl
        ? serverGuide.videoTitle || override.videoTitle
        : override.videoTitle,
      updatedAt: serverGuide?.updatedAt ?? override.updatedAt,
    };
  }

  return serverGuide;
}

export interface OrderItemDisplayInfo {
  productName: string;
  variantLabel: string;
  sku: string;
  unitType: RetailUnitType;
  hsnDisplay: string;
}

export function getOrderItemDisplay(item: OrderItem): OrderItemDisplayInfo {
  const prodOverride = STOREFRONT_PRODUCT_OVERRIDES[item.productId];
  const varOverride = prodOverride?.variants[item.variantId];

  return {
    productName: prodOverride?.displayName ?? formatProductName(item.productName),
    variantLabel: varOverride?.label ?? formatManogyamCopy(item.variantLabel),
    sku: varOverride?.demoSku ?? item.sku,
    unitType: varOverride?.unitType ?? item.unitType,
    hsnDisplay:
      prodOverride?.hsnDisplay ??
      (item.hsnCode ? `${item.hsnCode} (demo)` : 'Awaiting verification'),
  };
}

export function isRemoteCatalogPhoto(src?: string): boolean {
  return Boolean(src && /^https:\/\//i.test(src));
}

export function getProductImageSrc(
  product: Pick<Product, 'image' | 'artworkKind'> & { id?: string }
): string | undefined {
  if (product.id && STOREFRONT_PRODUCT_OVERRIDES[product.id]?.image) {
    return STOREFRONT_PRODUCT_OVERRIDES[product.id].image;
  }
  if (product.image) return product.image;
  if (product.artworkKind && ARTWORK_PHOTO_MAP[product.artworkKind]) {
    return ARTWORK_PHOTO_MAP[product.artworkKind];
  }
  return undefined;
}

/**
 * Derives a clear human-friendly colour label from a hex swatch when no explicit colour field exists.
 */
export function getColorLabel(hex?: string): string | null {
  if (!hex) return null;
  const normalized = hex.toLowerCase();
  const map: Record<string, string> = {
    '#1f2326': 'Matte Black (Demo)',
    '#232629': 'Matte Charcoal',
    '#181a1c': 'Obsidian Black',
    '#2c3034': 'Graphite Slate',
    '#374151': 'Graphite Slate',
    '#111315': 'Jet Black',
    '#202224': 'Matte Cast Iron',
    '#1f4d3a': 'Forest Green',
    '#163a2b': 'Deep Pine',
    '#152e24': 'Forest Green',
    '#15573e': 'Forest Green',
    '#0f5132': 'Forest Green',
    '#c69f6b': 'Clear Glass / Wood Lid',
    '#b68a52': 'Clear Glass / Wood Lid',
  };
  return map[normalized] ?? 'Standard Finish';
}

/**
 * Extracts a concise size / weight option label from variant attribute text.
 */
export function getVariantOptionLabel(attribute: string): string {
  return attribute.trim();
}

/**
 * Computes highest discount percentage across all variants of a product.
 */
export function getMaxVariantDiscountPercent(product: Product): number {
  let max = 0;
  for (const v of product.variants) {
    if (v.mrp > v.sellingPrice) {
      const pct = Math.round(((v.mrp - v.sellingPrice) / v.mrp) * 100);
      if (pct > max) max = pct;
    }
  }
  return max;
}
