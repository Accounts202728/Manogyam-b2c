import crypto from 'crypto';
import {
  CartItem,
  CustomerAddress,
  PaymentMethod,
  PromoCode,
} from '../../src/types/store';
import {
  computeGstBreakdown,
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
} from '../../src/utils/commerce';

export const MAX_RETAIL_UNITS_PER_VARIANT = 50;

export interface PricedLineSpec {
  sellingPrice: number;
  mrp: number;
  gstRate: 12 | 18;
  quantity: number;
}

export interface ComputedQuoteSummary {
  subtotal: number;
  mrpTotal: number;
  productSavings: number;
  promoDiscount: number;
  promoError: string | null;
  appliedPromo: PromoCode | null;
  shippingFee: number;
  gstIncluded: number;
  grandTotal: number;
}

export interface CheckoutAggregationError {
  status: number;
  code: string;
  message: string;
}

/**
 * Aggregates duplicate cart lines by variantId in deterministic variantId ASC order,
 * enforcing positive integer quantities and the 50-unit retail cap on the aggregated total.
 * Returns either normalized lines or a structured validation error descriptor.
 */
export function aggregateCartItemsDeterministic(
  items: CartItem[],
  options: { allowEmpty?: boolean } = {}
): { ok: true; items: CartItem[] } | { ok: false; error: CheckoutAggregationError } {
  if (!Array.isArray(items) || items.length === 0) {
    if (options.allowEmpty) {
      return { ok: true, items: [] };
    }
    return {
      ok: false,
      error: {
        status: 400,
        code: 'EMPTY_CART',
        message: 'Cart must contain at least one item.',
      },
    };
  }

  const byVariant = new Map<string, CartItem>();

  for (const raw of items) {
    const productId = typeof raw.productId === 'string' ? raw.productId.trim() : '';
    const variantId = typeof raw.variantId === 'string' ? raw.variantId.trim() : '';
    const quantity = raw.quantity;

    if (!productId || !variantId) {
      return {
        ok: false,
        error: {
          status: 400,
          code: 'INVALID_CART_ITEM',
          message: 'Each cart line must include valid productId and variantId.',
        },
      };
    }

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_RETAIL_UNITS_PER_VARIANT
    ) {
      return {
        ok: false,
        error: {
          status: 400,
          code: 'INVALID_QUANTITY',
          message: `Quantity must be a positive integer between 1 and ${MAX_RETAIL_UNITS_PER_VARIANT}.`,
        },
      };
    }

    const existing = byVariant.get(variantId);
    if (existing) {
      if (existing.productId !== productId) {
        return {
          ok: false,
          error: {
            status: 400,
            code: 'DUPLICATE_VARIANT_MISMATCH',
            message: `Conflicting productId values submitted for variant ${variantId}.`,
          },
        };
      }
      const nextQuantity = existing.quantity + quantity;
      if (nextQuantity > MAX_RETAIL_UNITS_PER_VARIANT) {
        return {
          ok: false,
          error: {
            status: 400,
            code: 'INVALID_QUANTITY',
            message: `Aggregated quantity for variant ${variantId} cannot exceed ${MAX_RETAIL_UNITS_PER_VARIANT} retail units.`,
          },
        };
      }
      existing.quantity = nextQuantity;
    } else {
      byVariant.set(variantId, { productId, variantId, quantity });
    }
  }

  // Deterministic code-point sort matching SQL ORDER BY v.id ASC
  const normalized = Array.from(byVariant.values()).sort((a, b) =>
    a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0
  );

  return { ok: true, items: normalized };
}

/**
 * Computes a stable, actor-scoped SHA-256 canonical fingerprint for a checkout request.
 * Caller must pass items already aggregated & sorted via aggregateCartItemsDeterministic
 * (or this helper normalizes them again to guarantee canonical stability).
 */
export function computeCheckoutRequestHash(params: {
  userId: string;
  items: CartItem[];
  address: CustomerAddress;
  paymentMethod: PaymentMethod;
  promoCode?: string;
}): string {
  const sortedItems = [...params.items]
    .map((i) => ({
      productId: i.productId.trim(),
      variantId: i.variantId.trim(),
      quantity: i.quantity,
    }))
    .sort((a, b) =>
      a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0
    );

  const canonical = {
    v: 1,
    userId: params.userId.trim(),
    items: sortedItems,
    address: {
      fullName: params.address.fullName.trim(),
      phone: params.address.phone.trim(),
      email: params.address.email.trim().toLowerCase(),
      line1: params.address.line1.trim(),
      city: params.address.city.trim(),
      state: params.address.state.trim(),
      pinCode: params.address.pinCode.trim(),
    },
    paymentMethod: params.paymentMethod,
    promoCode: (params.promoCode ?? '').trim().toUpperCase(),
  };

  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex');
}

/**
 * Computes authoritative subtotal, MRP savings, GST-inclusive breakdown, promo discount,
 * and shipping fee strictly from server-resolved variant prices and promo record.
 */
export function computeQuoteFromResolvedLines(
  lines: PricedLineSpec[],
  promo: PromoCode | null,
  requestedPromoCode?: string
): ComputedQuoteSummary {
  let subtotal = 0;
  let mrpTotal = 0;
  let gstRaw = 0;

  for (const line of lines) {
    const lineSell = line.sellingPrice * line.quantity;
    const lineMrp = line.mrp * line.quantity;
    subtotal += lineSell;
    mrpTotal += lineMrp;
    gstRaw += computeGstBreakdown(lineSell, line.gstRate).gstAmount;
  }

  let promoDiscount = 0;
  let promoError: string | null = null;
  let appliedPromo: PromoCode | null = null;
  const cleanCode = (requestedPromoCode ?? '').trim().toUpperCase();

  if (cleanCode) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (!promo || !promo.active) {
      promoError = `Promo code "${cleanCode}" is invalid or inactive.`;
    } else if (promo.expiresAt < todayIso) {
      promoError = `Promo code "${promo.code}" has expired.`;
    } else if (subtotal < promo.minOrderValue) {
      promoError = `Minimum order of ₹${promo.minOrderValue.toLocaleString('en-IN')} required for ${promo.code}.`;
    } else {
      appliedPromo = promo;
      if (promo.type === 'flat') {
        promoDiscount = Math.min(promo.value, subtotal);
      } else {
        const pctOff = Math.round((subtotal * promo.value) / 100);
        promoDiscount = promo.maxDiscount
          ? Math.min(pctOff, promo.maxDiscount)
          : pctOff;
      }
    }
  }

  const discountedSubtotal = Math.max(0, subtotal - promoDiscount);
  const shippingFee =
    subtotal === 0 || discountedSubtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : STANDARD_SHIPPING_FEE;
  const discountRatio = subtotal > 0 ? discountedSubtotal / subtotal : 1;
  const gstIncluded = Number((gstRaw * discountRatio).toFixed(2));

  return {
    subtotal,
    mrpTotal,
    productSavings: Math.max(0, mrpTotal - subtotal),
    promoDiscount,
    promoError,
    appliedPromo,
    shippingFee,
    gstIncluded,
    grandTotal: discountedSubtotal + shippingFee,
  };
}
