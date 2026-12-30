import crypto from 'crypto';
import {
  BrandName,
  Product,
  ProductCategory,
  RetailUnitType,
} from '../../src/types/store';
import { isValidMediaUrl } from '../security/validation';

export interface CatalogImportRowError {
  rowIndex: number; // 0-based index
  sku?: string;
  field: string;
  code: string;
  message: string;
}

export interface NormalizedImportRow {
  rowIndex: number;
  action: 'create_draft' | 'update_metadata';
  existingProductId?: string;
  existingVariantId?: string;
  name: string;
  brand: BrandName;
  category: ProductCategory;
  unitType: RetailUnitType;
  sku: string;
  variantLabel: string;
  hsnCode: string;
  mrp: number;
  sellingPrice: number;
  gstRate: 12 | 18;
  weightKg?: number;
  warranty?: string;
  image?: string;
  shortDescription?: string;
  description?: string;
  specs?: { label: string; value: string }[];
  status: 'draft' | 'active';
  stockPreserved: boolean;
}

export interface CatalogImportPreviewResult {
  valid: boolean;
  reviewDigest: string | null;
  allowDuplicateUpdate: boolean;
  errors: CatalogImportRowError[];
  summary: {
    totalRows: number;
    toCreateDraft: number;
    toUpdateMetadata: number;
    liveStockProtected: boolean;
  };
  stagedRows: NormalizedImportRow[];
}

export interface CatalogImportCommitResult {
  created: number;
  updated: number;
  reviewDigest: string;
  liveStockPreserved: boolean;
}

export interface ExistingSkuSnapshot {
  sku: string;
  productId: string;
  variantId: string;
  productStatus: 'active' | 'draft';
  hasVisual: boolean;
  productName: string;
  mrp: number;
  sellingPrice: number;
  hsnCode: string;
  gstRate: 12 | 18;
}

const VALID_BRANDS = new Set<BrandName>(['Manogyam', 'Quick Fit']);
const VALID_CATEGORIES = new Set<ProductCategory>([
  'Sports',
  'Fitness',
  'Needs category review',
  'Fitness Accessories',
  'Sports Goods',
  'Home & Kitchen',
]);
const VALID_UNITS = new Set<RetailUnitType>(['piece', 'set']);
const SKU_RE = /^[A-Z0-9-]+$/i;
const HSN_RE = /^[0-9]{4,12}$/;

const ALLOWED_ROW_KEYS = new Set([
  'name',
  'brand',
  'category',
  'unitType',
  'sku',
  'variantLabel',
  'hsnCode',
  'mrp',
  'sellingPrice',
  'gstRate',
  'weightKg',
  'warranty',
  'image',
  'shortDescription',
  'description',
  'specs',
  'status',
]);

const FORBIDDEN_LIVE_STOCK_KEYS = new Set([
  'noidaStock',
  'bangaloreStock',
  'reservedNoida',
  'reservedBangalore',
  'stock',
  'noida_stock',
  'bangalore_stock',
]);

const FORBIDDEN_INVENTED_CLAIM_KEYS = new Set(['rating', 'reviewCount']);

export function buildExistingSkuMap(
  products: Product[]
): Map<string, ExistingSkuSnapshot> {
  const map = new Map<string, ExistingSkuSnapshot>();
  for (const p of products) {
    for (const v of p.variants) {
      const normSku = v.sku.trim().toUpperCase();
      map.set(normSku, {
        sku: normSku,
        productId: p.id,
        variantId: v.id,
        productStatus: p.status,
        hasVisual: Boolean(p.image || p.artworkKind),
        productName: p.name,
        mrp: v.mrp,
        sellingPrice: v.sellingPrice,
        hsnCode: p.hsnCode,
        gstRate: v.gstRate,
      });
    }
  }
  return map;
}

function asTrimmedOptionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Single authoritative validator for BOTH preview and commit of catalogue imports.
 * - Rejects malformed rows, unknown/stock/rating fields, duplicate SKUs in batch,
 *   implicit existing-SKU overwrites (requires explicit allowDuplicateUpdate: true),
 *   invalid pricing/weight/HSN/GST/image URL/publish states.
 * - New products are strictly staged as 'draft' with unknown weight/warranty/rating omitted.
 * - Existing SKU updates strictly preserve live Noida/Bangalore stock & reservations.
 * - Computes an actor-scoped, catalog-state-bound SHA-256 reviewDigest when valid.
 */
export function evaluateCatalogImport(params: {
  actorUserId: string;
  rawRows: unknown;
  allowDuplicateUpdate: boolean;
  existingSkus: Map<string, ExistingSkuSnapshot>;
}): CatalogImportPreviewResult {
  const { actorUserId, rawRows, allowDuplicateUpdate, existingSkus } = params;
  const errors: CatalogImportRowError[] = [];
  const stagedRows: NormalizedImportRow[] = [];

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    errors.push({
      rowIndex: 0,
      field: 'rows',
      code: 'EMPTY_IMPORT',
      message: 'Import payload must contain between 1 and 200 rows.',
    });
    return {
      valid: false,
      reviewDigest: null,
      allowDuplicateUpdate,
      errors,
      summary: {
        totalRows: 0,
        toCreateDraft: 0,
        toUpdateMetadata: 0,
        liveStockProtected: true,
      },
      stagedRows: [],
    };
  }

  if (rawRows.length > 200) {
    errors.push({
      rowIndex: 0,
      field: 'rows',
      code: 'TOO_MANY_ROWS',
      message: 'A single import batch cannot exceed 200 rows.',
    });
    return {
      valid: false,
      reviewDigest: null,
      allowDuplicateUpdate,
      errors,
      summary: {
        totalRows: rawRows.length,
        toCreateDraft: 0,
        toUpdateMetadata: 0,
        liveStockProtected: true,
      },
      stagedRows: [],
    };
  }

  const seenBatchSkus = new Map<string, number>();

  for (let idx = 0; idx < rawRows.length; idx += 1) {
    const raw = rawRows[idx];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push({
        rowIndex: idx,
        field: 'row',
        code: 'MALFORMED_ROW',
        message: 'Each import row must be a JSON object.',
      });
      continue;
    }

    const rec = raw as Record<string, unknown>;
    const rowStartErrorCount = errors.length;

    // Explicitly block live stock fields & unverified rating injection in metadata import
    for (const key of Object.keys(rec)) {
      if (FORBIDDEN_LIVE_STOCK_KEYS.has(key)) {
        errors.push({
          rowIndex: idx,
          field: key,
          code: 'STOCK_OVERWRITE_PROHIBITED',
          message:
            'Catalogue metadata import cannot set or overwrite live Noida/Bangalore warehouse stock or reservations. Use the separate authorized versioned stock adjustment workflow.',
        });
      } else if (FORBIDDEN_INVENTED_CLAIM_KEYS.has(key)) {
        errors.push({
          rowIndex: idx,
          field: key,
          code: 'UNVERIFIED_RATING_PROHIBITED',
          message:
            'Ratings and review counts cannot be fabricated via catalogue import; leave them omitted.',
        });
      } else if (!ALLOWED_ROW_KEYS.has(key)) {
        errors.push({
          rowIndex: idx,
          field: key,
          code: 'UNKNOWN_FIELD',
          message: `Unsupported import field "${key}".`,
        });
      }
    }

    // SKU
    const rawSku = typeof rec.sku === 'string' ? rec.sku.trim().toUpperCase() : '';
    if (!rawSku || rawSku.length < 3 || rawSku.length > 40 || !SKU_RE.test(rawSku)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'sku',
        code: 'INVALID_SKU',
        message: 'SKU must be 3–40 alphanumeric/hyphen characters.',
      });
    } else if (seenBatchSkus.has(rawSku)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku,
        field: 'sku',
        code: 'DUPLICATE_SKU_IN_BATCH',
        message: `Duplicate SKU "${rawSku}" found in import batch (first seen at row ${seenBatchSkus.get(rawSku)! + 1}).`,
      });
    } else {
      seenBatchSkus.set(rawSku, idx);
    }

    // Name
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (name.length < 3 || name.length > 220) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'name',
        code: 'INVALID_NAME',
        message: 'Product name must be 3–220 characters.',
      });
    }

    // Brand
    const brand = rec.brand as BrandName;
    if (typeof rec.brand !== 'string' || !VALID_BRANDS.has(brand)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'brand',
        code: 'INVALID_BRAND',
        message: 'Brand must be "Manogyam" or "Quick Fit".',
      });
    }

    // Category
    const category = rec.category as ProductCategory;
    if (typeof rec.category !== 'string' || !VALID_CATEGORIES.has(category)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'category',
        code: 'INVALID_CATEGORY',
        message:
          'Category must be "Sports", "Fitness", "Needs category review", "Fitness Accessories", "Sports Goods", or "Home & Kitchen".',
      });
    }

    // Retail Unit Type (strictly piece or set, never cartons)
    const unitType = rec.unitType as RetailUnitType;
    if (typeof rec.unitType !== 'string' || !VALID_UNITS.has(unitType)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'unitType',
        code: 'INVALID_UNIT_TYPE',
        message: 'Retail unitType must be "piece" or "set" (cartons are prohibited).',
      });
    }

    // Variant label
    const variantLabel =
      typeof rec.variantLabel === 'string' ? rec.variantLabel.trim() : '';
    if (variantLabel.length < 1 || variantLabel.length > 120) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'variantLabel',
        code: 'INVALID_VARIANT_LABEL',
        message: 'variantLabel must be 1–120 characters.',
      });
    }

    // HSN Code (empty allowed when awaiting owner verification)
    const hsnCode = typeof rec.hsnCode === 'string' ? rec.hsnCode.trim() : '';
    if (hsnCode !== '' && !HSN_RE.test(hsnCode)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'hsnCode',
        code: 'INVALID_HSN',
        message: 'HSN code must be empty (awaiting verification) or 4–12 numeric digits.',
      });
    }

    // GST Rate
    const gstRate = rec.gstRate;
    if (gstRate !== 12 && gstRate !== 18) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'gstRate',
        code: 'INVALID_GST_RATE',
        message: 'GST rate must be 12 or 18.',
      });
    }

    // MRP & Selling Price
    const mrp = rec.mrp;
    const sellingPrice = rec.sellingPrice;
    const mrpOk =
      typeof mrp === 'number' && Number.isInteger(mrp) && mrp >= 1 && mrp <= 500000;
    const sellOk =
      typeof sellingPrice === 'number' &&
      Number.isInteger(sellingPrice) &&
      sellingPrice >= 1 &&
      sellingPrice <= 500000;
    if (!mrpOk) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'mrp',
        code: 'INVALID_MRP',
        message: 'MRP must be a positive integer between 1 and 500000.',
      });
    }
    if (!sellOk) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'sellingPrice',
        code: 'INVALID_SELLING_PRICE',
        message: 'Selling price must be a positive integer between 1 and 500000.',
      });
    }
    if (mrpOk && sellOk && (sellingPrice as number) > (mrp as number)) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'sellingPrice',
        code: 'PRICE_EXCEEDS_MRP',
        message: 'Selling price cannot exceed MRP.',
      });
    }

    // Optional Weight (omit if unknown; reject malformed/non-positive/out-of-range)
    let weightKg: number | undefined;
    if (rec.weightKg !== undefined && rec.weightKg !== null && rec.weightKg !== '') {
      if (
        typeof rec.weightKg !== 'number' ||
        !Number.isFinite(rec.weightKg) ||
        rec.weightKg <= 0 ||
        rec.weightKg > 200
      ) {
        errors.push({
          rowIndex: idx,
          sku: rawSku || undefined,
          field: 'weightKg',
          code: 'INVALID_WEIGHT',
          message: 'weightKg must be omitted when unknown or a positive number up to 200 kg.',
        });
      } else {
        weightKg = Number(rec.weightKg.toFixed(2));
      }
    }

    // Optional Warranty (omit if unknown; validate length when supplied)
    let warranty: string | undefined;
    if (rec.warranty !== undefined && rec.warranty !== null) {
      if (typeof rec.warranty !== 'string') {
        errors.push({
          rowIndex: idx,
          sku: rawSku || undefined,
          field: 'warranty',
          code: 'INVALID_WARRANTY',
          message: 'warranty must be a string or omitted when unknown.',
        });
      } else {
        const trimmedW = rec.warranty.trim();
        if (trimmedW.length > 0) {
          if (trimmedW.length < 2 || trimmedW.length > 200) {
            errors.push({
              rowIndex: idx,
              sku: rawSku || undefined,
              field: 'warranty',
              code: 'INVALID_WARRANTY',
              message: 'warranty must be 2–200 characters when provided.',
            });
          } else {
            warranty = trimmedW;
          }
        }
      }
    }

    // Optional Photo / Image URL (strict allowlist)
    let image: string | undefined;
    if (rec.image !== undefined && rec.image !== null) {
      if (typeof rec.image !== 'string') {
        errors.push({
          rowIndex: idx,
          sku: rawSku || undefined,
          field: 'image',
          code: 'INVALID_IMAGE_URL',
          message: 'image must be a string URL or omitted.',
        });
      } else {
        const trimmedImg = rec.image.trim();
        if (trimmedImg.length > 0) {
          if (trimmedImg.length > 400 || !isValidMediaUrl(trimmedImg)) {
            errors.push({
              rowIndex: idx,
              sku: rawSku || undefined,
              field: 'image',
              code: 'INVALID_IMAGE_URL',
              message:
                'Image URL must be a valid local /src/assets/images/* asset or a public HTTPS .jpg/.png/.webp URL.',
            });
          } else {
            image = trimmedImg;
          }
        }
      }
    }

    // Optional shortDescription / description / specs
    const shortDescription = asTrimmedOptionalString(rec.shortDescription);
    if (
      rec.shortDescription !== undefined &&
      rec.shortDescription !== null &&
      (typeof rec.shortDescription !== 'string' ||
        (shortDescription && shortDescription.length > 300))
    ) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'shortDescription',
        code: 'INVALID_DESCRIPTION',
        message: 'shortDescription must be a string up to 300 characters.',
      });
    }

    const description = asTrimmedOptionalString(rec.description);
    if (
      rec.description !== undefined &&
      rec.description !== null &&
      (typeof rec.description !== 'string' ||
        (description && description.length > 2000))
    ) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'description',
        code: 'INVALID_DESCRIPTION',
        message: 'description must be a string up to 2000 characters.',
      });
    }

    let specs: { label: string; value: string }[] | undefined;
    if (rec.specs !== undefined && rec.specs !== null) {
      if (!Array.isArray(rec.specs) || rec.specs.length > 15) {
        errors.push({
          rowIndex: idx,
          sku: rawSku || undefined,
          field: 'specs',
          code: 'INVALID_SPECS',
          message: 'specs must be an array of up to 15 { label, value } pairs.',
        });
      } else {
        const parsedSpecs: { label: string; value: string }[] = [];
        let specsValid = true;
        for (const s of rec.specs) {
          if (
            !s ||
            typeof s !== 'object' ||
            typeof (s as { label?: unknown }).label !== 'string' ||
            typeof (s as { value?: unknown }).value !== 'string'
          ) {
            specsValid = false;
            break;
          }
          const lbl = (s as { label: string }).label.trim();
          const val = (s as { value: string }).value.trim();
          if (!lbl || lbl.length > 80 || !val || val.length > 160) {
            specsValid = false;
            break;
          }
          parsedSpecs.push({ label: lbl, value: val });
        }
        if (!specsValid) {
          errors.push({
            rowIndex: idx,
            sku: rawSku || undefined,
            field: 'specs',
            code: 'INVALID_SPECS',
            message: 'Each spec entry must contain non-empty label (<=80) and value (<=160).',
          });
        } else {
          specs = parsedSpecs;
        }
      }
    }

    // Existing SKU check & Publish-state validation
    const existing = rawSku ? existingSkus.get(rawSku) : undefined;
    const rawStatus = rec.status;
    let resolvedStatus: 'draft' | 'active' = 'draft';

    if (
      rawStatus !== undefined &&
      rawStatus !== null &&
      rawStatus !== 'draft' &&
      rawStatus !== 'active'
    ) {
      errors.push({
        rowIndex: idx,
        sku: rawSku || undefined,
        field: 'status',
        code: 'INVALID_PUBLISH_STATE',
        message: 'Publish status must be "draft" or "active" (or omitted to stage as draft).',
      });
    } else if (existing) {
      if (!allowDuplicateUpdate) {
        errors.push({
          rowIndex: idx,
          sku: rawSku,
          field: 'sku',
          code: 'DUPLICATE_SKU_UPDATE_REQUIRED',
          message: `SKU "${rawSku}" already exists. Enable explicit duplicate update (allowDuplicateUpdate: true) to update its metadata while preserving live hub stock.`,
        });
      }
      resolvedStatus =
        rawStatus === 'draft' || rawStatus === 'active'
          ? rawStatus
          : existing.productStatus;

      if (resolvedStatus === 'active' && !image && !existing.hasVisual) {
        errors.push({
          rowIndex: idx,
          sku: rawSku,
          field: 'status',
          code: 'PUBLISH_REQUIRES_MEDIA',
          message: `SKU "${rawSku}" cannot be published active without a verified product image.`,
        });
      }
    } else {
      // Brand-new imported products MUST start as staged 'draft'
      if (rawStatus === 'active') {
        errors.push({
          rowIndex: idx,
          sku: rawSku || undefined,
          field: 'status',
          code: 'NEW_PRODUCT_MUST_BE_DRAFT',
          message:
            'Newly imported products must be staged as "draft" for review before publishing live.',
        });
      }
      resolvedStatus = 'draft';
    }

    if (errors.length === rowStartErrorCount) {
      stagedRows.push({
        rowIndex: idx,
        action: existing ? 'update_metadata' : 'create_draft',
        existingProductId: existing?.productId,
        existingVariantId: existing?.variantId,
        name,
        brand,
        category,
        unitType,
        sku: rawSku,
        variantLabel,
        hsnCode,
        mrp: mrp as number,
        sellingPrice: sellingPrice as number,
        gstRate: gstRate as 12 | 18,
        weightKg,
        warranty,
        image,
        shortDescription,
        description,
        specs,
        status: resolvedStatus,
        stockPreserved: true,
      });
    }
  }

  const valid = errors.length === 0 && stagedRows.length === rawRows.length;
  const toCreateDraft = stagedRows.filter((r) => r.action === 'create_draft').length;
  const toUpdateMetadata = stagedRows.filter(
    (r) => r.action === 'update_metadata'
  ).length;

  let reviewDigest: string | null = null;
  if (valid) {
    // Scoped to reviewing actor, duplicate-update opt-in, normalized rows, AND target SKU metadata snapshots
    const canonicalDigestPayload = {
      v: 1,
      actorUserId: actorUserId.trim(),
      allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
      rows: stagedRows.map((r) => {
        const snap = existingSkus.get(r.sku);
        return {
          action: r.action,
          sku: r.sku,
          name: r.name,
          brand: r.brand,
          category: r.category,
          unitType: r.unitType,
          variantLabel: r.variantLabel,
          hsnCode: r.hsnCode,
          mrp: r.mrp,
          sellingPrice: r.sellingPrice,
          gstRate: r.gstRate,
          weightKg: r.weightKg ?? null,
          warranty: r.warranty ?? null,
          image: r.image ?? null,
          shortDescription: r.shortDescription ?? null,
          description: r.description ?? null,
          specs: r.specs ?? null,
          status: r.status,
          existingTarget: snap
            ? {
                productId: snap.productId,
                variantId: snap.variantId,
                productStatus: snap.productStatus,
                mrp: snap.mrp,
                sellingPrice: snap.sellingPrice,
                hsnCode: snap.hsnCode,
                gstRate: snap.gstRate,
              }
            : null,
        };
      }),
    };
    reviewDigest = crypto
      .createHash('sha256')
      .update(JSON.stringify(canonicalDigestPayload))
      .digest('hex');
  }

  return {
    valid,
    reviewDigest,
    allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
    errors,
    summary: {
      totalRows: rawRows.length,
      toCreateDraft,
      toUpdateMetadata,
      liveStockProtected: true,
    },
    stagedRows: valid ? stagedRows : [],
  };
}
