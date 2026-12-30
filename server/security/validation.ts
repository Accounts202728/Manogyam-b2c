import { z } from 'zod';
import {
  isValidApprovedVideoUrl,
  normalizeApprovedVideoUrl,
} from '../../src/utils/video';

const SAFE_LOCAL_IMAGE_RE =
  /^\/(?:src\/assets\/images|assets\/aistudio|assets\/catalogue)\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/;
const INDIAN_PIN_RE = /^[1-9][0-9]{5}$/;
const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|172\.(1[6-9]|2\d|3[0-1])\.)/i;

export function isValidMediaUrl(value: string | undefined | null): boolean {
  if (!value || value.trim() === '') return true;
  const trimmed = value.trim();
  if (trimmed.includes('..') || /[\s<>'"`]/.test(trimmed)) return false;
  if (SAFE_LOCAL_IMAGE_RE.test(trimmed)) return true;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (PRIVATE_HOST_RE.test(parsed.hostname)) return false;
    return /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export const mediaUrlSchema = z
  .string()
  .trim()
  .max(400)
  .optional()
  .refine((val) => isValidMediaUrl(val), {
    message:
      'Image URL must be a valid local /src/assets/images/* asset or a public HTTPS image URL.',
  });

export const approvedVideoUrlSchema = z
  .string()
  .trim()
  .max(300)
  .optional()
  .refine((val) => isValidApprovedVideoUrl(val), {
    message:
      'Video URL must be an approved HTTPS YouTube or Vimeo link without autoplay or arbitrary embed code.',
  })
  .transform((val) => normalizeApprovedVideoUrl(val));

export const productGuideFaqSchema = z.object({
  question: z.string().trim().min(3, 'FAQ question is too short.').max(220),
  answer: z.string().trim().min(3, 'FAQ answer is too short.').max(600),
});

export const adminProductGuideSchema = z
  .object({
    summary: z.string().trim().min(10, 'Guide summary must be at least 10 characters.').max(500),
    howToUseSteps: z.array(z.string().trim().min(3).max(320)).min(1, 'Add at least one How to Use step.').max(12),
    assemblySteps: z.array(z.string().trim().min(3).max(320)).max(12).optional().default([]),
    careAndMaintenance: z.array(z.string().trim().min(3).max(320)).min(1, 'Add at least one Care & Maintenance note.').max(12),
    safetyNotes: z.array(z.string().trim().min(3).max(320)).min(1, 'Add at least one Safety note.').max(12),
    faqs: z.array(productGuideFaqSchema).max(10).optional().default([]),
    approvedVideoUrl: approvedVideoUrlSchema,
    videoTitle: z.string().trim().max(140).optional().transform((v) => (v && v.length > 0 ? v : undefined)),
    isDemoGuide: z.boolean().optional().default(true),
  })
  .strict();

export const retailUnitSchema = z.enum(['piece', 'set'], {
  error: 'Retail unit must be piece or set (cartons are not permitted in B2C).',
});

export const brandSchema = z.enum(['Manogyam', 'Quick Fit']);
export const categorySchema = z.enum([
  'Sports',
  'Fitness',
  'Needs category review',
  'Fitness Accessories',
  'Sports Goods',
  'Home & Kitchen',
]);
export const warehouseSchema = z.enum(['noida', 'bangalore']);
export const gstRateSchema = z.union([z.literal(12), z.literal(18)]);

export const pinCodeSchema = z
  .string()
  .trim()
  .regex(INDIAN_PIN_RE, 'Enter a valid 6-digit Indian PIN code.');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(150),
    phone: z.string().trim().min(8).max(20),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128),
    defaultPin: pinCodeSchema.optional().default('201301'),
    city: z.string().trim().min(2).max(80).optional().default('Noida'),
    state: z.string().trim().min(2).max(80).optional().default('Uttar Pradesh'),
  })
  .strict();

export const loginSchema = z.object({
  email: z.string().trim().email().max(150),
  password: z.string().min(1).max(128),
});

export const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20),
  email: z.string().trim().email().max(150),
  line1: z.string().trim().min(4).max(200),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pinCode: pinCodeSchema,
  isDefault: z.boolean().optional().default(false),
});

export const positiveQtySchema = z
  .number()
  .int('Quantity must be a whole integer.')
  .min(1, 'Quantity must be at least 1.')
  .max(50, 'Maximum 50 retail units per line item.');

export const cartMutationSchema = z.object({
  productId: z.string().trim().min(1).max(100),
  variantId: z.string().trim().min(1).max(100),
  quantity: positiveQtySchema,
});

export const paymentMethodSchema = z.enum([
  'Mock UPI (Demo)',
  'Mock NetBanking (Demo)',
  'Cash on Delivery (Mock)',
]);

export const checkoutSchema = z
  .object({
    items: z
      .array(
        z.object({
          productId: z.string().trim().min(1).max(100),
          variantId: z.string().trim().min(1).max(100),
          quantity: positiveQtySchema,
        })
      )
      .min(1, 'At least one item is required for checkout.')
      .max(25),
    address: z.object({
      fullName: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(8).max(20),
      email: z.string().trim().email().max(150),
      line1: z.string().trim().min(4).max(200),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      pinCode: pinCodeSchema,
    }),
    paymentMethod: paymentMethodSchema,
    promoCode: z.string().trim().max(40).optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, 'Idempotency key is required (min 8 chars).')
      .max(128),
  })
  .strict();

export const returnRequestSchema = z.object({
  reason: z.string().trim().min(3).max(200),
  resolution: z.enum([
    'Mock Refund Adjustment',
    'Replacement Dispatch (Mock)',
  ]),
  notes: z.string().trim().max(500).optional().default(''),
});

export const adminVariantInputSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    sku: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[A-Z0-9-]+$/i, 'SKU may only contain letters, digits, and hyphens.'),
    label: z.string().trim().min(2).max(120),
    attribute: z.string().trim().min(1).max(60),
    unitType: retailUnitSchema,
    colorHex: z.string().trim().max(16).optional(),
    mrp: z.number().int().min(1).max(500000),
    sellingPrice: z.number().int().min(1).max(500000),
    gstRate: gstRateSchema,
    weightKg: z.number().positive().max(200).optional(),
    noidaStock: z.number().int().min(0).max(100000),
    bangaloreStock: z.number().int().min(0).max(100000),
    reorderThreshold: z.number().int().min(0).max(10000).optional().default(10),
  })
  .refine((v) => v.sellingPrice <= v.mrp, {
    message: 'Selling price cannot exceed MRP.',
    path: ['sellingPrice'],
  });

export const adminProductCreateSchema = z.object({
  name: z.string().trim().min(3).max(220),
  brand: brandSchema,
  category: categorySchema,
  unitType: retailUnitSchema,
  shortDescription: z.string().trim().min(5).max(300),
  description: z.string().trim().min(5).max(2000),
  image: mediaUrlSchema,
  featured: z.boolean().optional().default(false),
  hsnCode: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[0-9]{4,12}$/.test(v), {
      message: 'HSN code must be empty (awaiting verification) or 4–12 numeric digits.',
    }),
  warranty: z.string().trim().min(2).max(200).optional(),
  status: z.enum(['active', 'draft']).optional().default('draft'),
  highlights: z.array(z.string().trim().min(1).max(200)).max(10).optional().default([]),
  specs: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        value: z.string().trim().min(1).max(160),
      })
    )
    .max(15)
    .optional()
    .default([]),
  variants: z.array(adminVariantInputSchema).min(1).max(12),
  guide: adminProductGuideSchema.optional(),
});

const FORBIDDEN_METADATA_STOCK_KEYS = new Set([
  'noidaStock',
  'bangaloreStock',
  'reservedNoida',
  'reservedBangalore',
  'stockVersion',
  'stock',
]);

const ALLOWED_VARIANT_METADATA_KEYS = new Set([
  'id',
  'sku',
  'label',
  'attribute',
  'unitType',
  'colorHex',
  'mrp',
  'sellingPrice',
  'gstRate',
  'weightKg',
  'reorderThreshold',
]);

export const adminVariantMetadataUpdateSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    sku: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[A-Z0-9-]+$/i, 'SKU may only contain letters, digits, and hyphens.'),
    label: z.string().trim().min(2).max(120),
    attribute: z.string().trim().min(1).max(60),
    unitType: retailUnitSchema,
    colorHex: z.string().trim().max(16).optional(),
    mrp: z.number().int().min(1).max(500000),
    sellingPrice: z.number().int().min(1).max(500000),
    gstRate: gstRateSchema,
    weightKg: z.number().positive().max(200).optional(),
    reorderThreshold: z.number().int().min(0).max(10000).optional(),
  })
  .passthrough()
  .superRefine((val, ctx) => {
    if (val.sellingPrice > val.mrp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selling price cannot exceed MRP.',
        path: ['sellingPrice'],
      });
    }
    for (const key of Object.keys(val)) {
      if (FORBIDDEN_METADATA_STOCK_KEYS.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Inventory field "${key}" cannot be updated via product metadata edit. Use /api/admin/inventory/adjust with expectedStockVersion.`,
          path: [key],
        });
      } else if (!ALLOWED_VARIANT_METADATA_KEYS.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Unrecognized field "${key}" in variant metadata update.`,
          path: [key],
        });
      }
    }
  })
  .transform((v) => ({
    id: v.id,
    sku: v.sku.toUpperCase(),
    label: v.label,
    attribute: v.attribute,
    unitType: v.unitType,
    colorHex: v.colorHex,
    mrp: v.mrp,
    sellingPrice: v.sellingPrice,
    gstRate: v.gstRate,
    weightKg: v.weightKg,
    reorderThreshold: v.reorderThreshold,
  }));

export const adminProductMetadataUpdateSchema = z
  .object({
    name: z.string().trim().min(3).max(220),
    brand: brandSchema,
    category: categorySchema,
    unitType: retailUnitSchema,
    shortDescription: z.string().trim().min(5).max(300),
    description: z.string().trim().min(5).max(2000),
    image: mediaUrlSchema,
    featured: z.boolean().optional(),
    hsnCode: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[0-9]{4,12}$/.test(v), {
        message: 'HSN code must be empty (awaiting verification) or 4–12 numeric digits.',
      }),
    warranty: z.string().trim().min(2).max(200).optional(),
    status: z.enum(['active', 'draft']).optional(),
    highlights: z.array(z.string().trim().min(1).max(200)).max(10).optional(),
    specs: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(80),
          value: z.string().trim().min(1).max(160),
        })
      )
      .max(15)
      .optional(),
    variants: z.array(adminVariantMetadataUpdateSchema).min(1).max(12),
  })
  .strict();

export type AdminProductMetadataUpdate = z.infer<
  typeof adminProductMetadataUpdateSchema
>;

export const adminStockAdjustSchema = z
  .object({
    productId: z.string().trim().min(1).max(100),
    variantId: z.string().trim().min(1).max(100),
    warehouse: warehouseSchema,
    newQuantity: z.number().int().min(0).max(100000),
    expectedStockVersion: z.number().int().min(1).optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

export const adminStockTransferSchema = z
  .object({
    productId: z.string().trim().min(1).max(100),
    variantId: z.string().trim().min(1).max(100),
    fromWarehouse: warehouseSchema,
    toWarehouse: warehouseSchema,
    quantity: z.number().int().min(1).max(10000),
  })
  .refine((d) => d.fromWarehouse !== d.toWarehouse, {
    message: 'Source and destination warehouses must be different.',
  });

export const adminOrderStatusSchema = z.object({
  status: z.enum([
    'Confirmed',
    'Packed',
    'Dispatched',
    'Delivered',
    'Return Requested',
    'Return Approved',
    'Refunded',
    'Cancelled',
  ]),
  trackingStatus: z.string().trim().min(2).max(200).optional(),
});

export const adminOrderHubSchema = z.object({
  warehouse: warehouseSchema,
});

export const adminPromoCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[A-Z0-9_-]+$/i, 'Promo code must be alphanumeric.'),
  description: z.string().trim().min(3).max(200),
  type: z.enum(['percent', 'flat']),
  value: z.number().int().min(1).max(50000),
  minOrderValue: z.number().int().min(0).max(500000),
  maxDiscount: z.number().int().min(1).max(50000).optional(),
  active: z.boolean().optional().default(true),
  expiresAt: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date.'),
});

export const adminCatalogImportPreviewSchema = z
  .object({
    rows: z.array(z.unknown()).min(1).max(200),
    allowDuplicateUpdate: z.boolean().optional().default(false),
  })
  .strict();

export const adminCatalogImportCommitSchema = z
  .object({
    rows: z.array(z.unknown()).min(1).max(200),
    allowDuplicateUpdate: z.boolean().optional().default(false),
    reviewDigest: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/i, 'A valid 64-character SHA-256 preview reviewDigest is required.'),
  })
  .strict();

export const adminCsvImportPreviewSchema = z
  .object({
    csvText: z.string().min(10, 'CSV text is required.').max(500_000, 'CSV exceeds 500 KB limit.'),
    allowDuplicateUpdate: z.boolean().optional().default(false),
  })
  .strict();

export const adminOrderTrackingUpdateSchema = z
  .object({
    trackingNumber: z
      .string()
      .trim()
      .min(3, 'Tracking number must be at least 3 characters.')
      .max(64)
      .regex(/^[A-Z0-9_-]+$/i, 'Tracking number may only contain letters, digits, hyphens, and underscores.'),
    trackingStatus: z.string().trim().min(3).max(200),
  })
  .strict();

export const adminCustomerBlockSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(4, 'Provide a brief reason for blocking this customer.')
      .max(240),
  })
  .strict();

const SAFE_INTERNAL_PATH_RE = /^\/[a-zA-Z0-9/_?=&+%.-]*$/;

export const seoRedirectSchema = z.object({
  id: z.string().trim().min(1).max(80),
  fromPath: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((p) => SAFE_INTERNAL_PATH_RE.test(p) && !p.startsWith('//'), {
      message: 'Redirect source must be an internal path starting with "/".',
    }),
  toPath: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .refine((p) => SAFE_INTERNAL_PATH_RE.test(p) && !p.startsWith('//'), {
      message: 'Redirect target must be an internal path starting with "/".',
    }),
  statusCode: z.union([z.literal(301), z.literal(302)]),
  active: z.boolean(),
});

export const websiteConfigUpdateSchema = z
  .object({
    brandDisplayName: z.string().trim().min(2).max(40),
    logoUrl: z
      .string()
      .trim()
      .max(400)
      .refine((v) => v === '' || isValidMediaUrl(v), {
        message: 'Logo URL must be empty, a local /src/assets/images/* asset, or a public HTTPS image URL.',
      }),
    announcementMessages: z
      .array(z.string().trim().min(4).max(160))
      .min(1)
      .max(5),
    heroHeadline: z.string().trim().min(4).max(120),
    heroSubheadline: z.string().trim().min(8).max(280),
    firstOrderPopupEnabled: z.boolean(),
    firstOrderDiscountPercent: z.number().int().min(1).max(50),
    firstOrderPromoCode: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .regex(/^[A-Z0-9_-]+$/i, 'Promo code must be alphanumeric.'),
    firstOrderHeadline: z.string().trim().min(4).max(100),
    firstOrderSubtext: z.string().trim().min(6).max(240),
    seoSiteTitle: z.string().trim().min(4).max(90),
    seoMetaDescription: z.string().trim().min(10).max(220),
    canonicalBaseUrl: z
      .string()
      .trim()
      .max(200)
      .refine((raw) => {
        try {
          const parsed = new URL(raw);
          return parsed.protocol === 'https:' && !PRIVATE_HOST_RE.test(parsed.hostname);
        } catch {
          return false;
        }
      }, { message: 'Canonical base URL must be a public HTTPS URL.' }),
    robotsIndexable: z.boolean(),
    sitemapEnabled: z.boolean(),
    ogImageUrl: z
      .string()
      .trim()
      .max(400)
      .refine((v) => v === '' || isValidMediaUrl(v), {
        message: 'OG image must be empty, a local /src/assets/images/* asset, or a public HTTPS image URL.',
      }),
    redirects: z.array(seoRedirectSchema).max(50),
  })
  .strict();

export const metaCampaignSchema = z.object({
  id: z.string().trim().min(2).max(80),
  name: z.string().trim().min(3).max(120),
  objective: z.enum([
    'Sales (Catalogue)',
    'Traffic',
    'Retargeting',
    'Advantage+ Shopping',
  ]),
  status: z.enum(['Paused (Demo)', 'Draft', 'Test Only']),
  dailyBudgetInr: z.number().int().min(100).max(500000),
  spendInr: z.number().min(0).max(50000000),
  impressions: z.number().int().min(0).max(500000000),
  clicks: z.number().int().min(0).max(50000000),
  purchases: z.number().int().min(0).max(5000000),
  revenueInr: z.number().min(0).max(500000000),
  roas: z.number().min(0).max(100),
  cpaInr: z.number().min(0).max(100000),
  isDemo: z.boolean(),
});

export const marketingConfigUpdateSchema = z
  .object({
    metaBusinessId: z.string().trim().max(64).regex(/^[0-9]*$/, 'Business ID must contain digits only.'),
    metaAdAccountId: z.string().trim().max(64).regex(/^(act_)?[0-9]*$/, 'Ad Account ID must be numeric (optional act_ prefix).'),
    metaCatalogId: z.string().trim().max(64).regex(/^[0-9]*$/, 'Catalogue ID must contain digits only.'),
    metaPixelId: z.string().trim().max(64).regex(/^[0-9]*$/, 'Pixel ID must contain digits only.'),
    testEventCode: z.string().trim().max(40).regex(/^[A-Z0-9_-]*$/i, 'Test event code must be alphanumeric.'),
    catalogFeedEnabled: z.boolean(),
    autoSyncEnabled: z.boolean(),
    connectionMode: z.enum(['DISCONNECTED', 'TEST_MODE']),
    campaigns: z.array(metaCampaignSchema).max(30),
  })
  .strict();

export const firstOrderSignupSchema = z
  .object({
    contact: z.string().trim().min(5, 'Enter a valid email or 10-digit Indian mobile number.').max(150),
    source: z.string().trim().max(40).optional().default('popup'),
  })
  .strict()
  .refine(
    (d) => {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact);
      const digits = d.contact.replace(/\D/g, '');
      const phoneOk = digits.length === 10 || (digits.length === 12 && digits.startsWith('91'));
      return emailOk || phoneOk;
    },
    { message: 'Enter a valid email address or 10-digit Indian mobile number.' }
  );

export const locationScopeSchema = z.enum(['noida', 'bangalore', 'all']);

export const adminStaffCreateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(150),
    phone: z.string().trim().min(8).max(20).optional().default('+91 00000 00000'),
    password: z
      .string()
      .min(8, 'Staff password must be at least 8 characters.')
      .max(128),
    assignedLocations: z
      .array(warehouseSchema)
      .min(1, 'Assign at least one warehouse location.')
      .max(2)
      .transform((arr) => Array.from(new Set(arr))),
    active: z.boolean().optional().default(true),
  })
  .strict();

export const adminStaffUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(8).max(20).optional(),
    assignedLocations: z
      .array(warehouseSchema)
      .min(1, 'Assign at least one warehouse location.')
      .max(2)
      .transform((arr) => Array.from(new Set(arr)))
      .optional(),
    active: z.boolean().optional(),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128)
      .optional(),
  })
  .strict();

export const erpMappingItemSchema = z
  .object({
    hub: warehouseSchema,
    erpLocationCode: z
      .string()
      .trim()
      .min(3, 'ERP location code must be at least 3 characters.')
      .max(60)
      .regex(/^[A-Z0-9_-]+$/i, 'ERP code may only contain letters, digits, hyphens, and underscores.'),
    erpLocationLabel: z.string().trim().min(3).max(120),
    notes: z.string().trim().max(240).optional().default(''),
  })
  .strict();

export const erpMappingUpdateSchema = z
  .object({
    providerName: z.string().trim().min(2).max(60).optional().default('ECOM528 ERP'),
    connectionMode: z.enum(['DISCONNECTED', 'MOCK_ONLY']),
    mappings: z.array(erpMappingItemSchema).length(2),
  })
  .strict()
  .superRefine((val, ctx) => {
    const hubs = new Set(val.mappings.map((m) => m.hub));
    if (!hubs.has('noida') || !hubs.has('bangalore')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Both Noida and Bangalore hub mappings are required (strict 1:1).',
        path: ['mappings'],
      });
    }
    const codes = val.mappings.map((m) => m.erpLocationCode.trim().toUpperCase());
    if (new Set(codes).size !== 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Noida and Bangalore must map to distinct ERP warehouse codes (cross-hub mixing is blocked).',
        path: ['mappings'],
      });
    }
    const noidaCode = val.mappings.find((m) => m.hub === 'noida')?.erpLocationCode.toUpperCase() ?? '';
    const blrCode = val.mappings.find((m) => m.hub === 'bangalore')?.erpLocationCode.toUpperCase() ?? '';
    if (/\b(BLR|BANGALORE|BENGALURU|MALUR)\b/.test(noidaCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Noida/Dadri hub must map to a Noida ERP location code, not Bangalore/Malur.',
        path: ['mappings'],
      });
    }
    if (/\b(NOI|NOIDA|DADRI|DEL)\b/.test(blrCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bangalore/Malur hub must map to a Bangalore ERP location code, not Noida/Dadri.',
        path: ['mappings'],
      });
    }
  });

const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com']);
const YOUTUBE_CHANNEL_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);

export function isValidSocialProfileUrl(
  raw: string | undefined | null,
  platform: 'instagram' | 'youtube'
): boolean {
  if (!raw || raw.trim() === '') return true;
  const trimmed = raw.trim();
  if (trimmed.length > 300 || /[\s<>'"`\\]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const allowed = platform === 'instagram' ? INSTAGRAM_HOSTS : YOUTUBE_CHANNEL_HOSTS;
    return allowed.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export const socialChannelsUpdateSchema = z
  .object({
    instagram: z
      .object({
        handle: z.string().trim().max(80).regex(/^[a-zA-Z0-9._@-]*$/, 'Use a valid Instagram handle.'),
        url: z
          .string()
          .trim()
          .max(300)
          .refine((v) => isValidSocialProfileUrl(v, 'instagram'), {
            message: 'Instagram link must be empty or a valid https://instagram.com/... URL.',
          }),
        mode: z.enum(['DISCONNECTED', 'TEST_MODE']),
        note: z.string().trim().max(240).optional().default(''),
      })
      .strict(),
    youtube: z
      .object({
        handle: z.string().trim().max(80).regex(/^[a-zA-Z0-9._@-]*$/, 'Use a valid YouTube handle.'),
        url: z
          .string()
          .trim()
          .max(300)
          .refine((v) => isValidSocialProfileUrl(v, 'youtube'), {
            message: 'YouTube link must be empty or a valid https://youtube.com/... URL.',
          }),
        mode: z.enum(['DISCONNECTED', 'TEST_MODE']),
        note: z.string().trim().max(240).optional().default(''),
      })
      .strict(),
  })
  .strict();



