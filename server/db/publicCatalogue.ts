import fs from 'node:fs';
import path from 'node:path';
import {
  Order,
  Product,
  ProductCategory,
  ProductGuide,
  ProductImageRef,
  RetailUnitType,
} from '../../src/types/store';

export const PUBLIC_CATALOGUE_RELATIVE_PATH =
  'public/assets/aistudio/public-catalogue-106-products_2b319a99.json';

export const ORIGINAL_MANOGYAM_LOGO_URL =
  '/assets/aistudio/Manogyam-original-logo_ebafe938.png';

interface RawPublicCatalogueImage {
  sourceUrl: string;
  localAsset: string;
}

interface RawPublicCatalogueProduct {
  id: string;
  name: string;
  description?: string;
  cataloguePriceINR: number;
  mrpINR: number;
  category: string;
  sourceProductType?: string;
  brand?: string;
  sizeType?: string;
  size?: string;
  color?: string;
  material?: string;
  countryOfOrigin?: string;
  idealFor?: string;
  setOf?: string;
  returnExchangeCondition?: string;
  hsn?: string;
  gstPercent?: string | number;
  collections?: string[];
  images?: RawPublicCatalogueImage[];
  availability?: string;
  priceStatus?: string;
}

interface RawPublicCatalogueExport {
  brand: string;
  source: string;
  sourceRows: number;
  uniqueProducts: number;
  uniqueImages: number;
  note: string;
  products: RawPublicCatalogueProduct[];
}

export interface PublicCatalogueSummary {
  source: string;
  sourceRows: number;
  uniqueProducts: number;
  uniqueImages: number;
  categoryCounts: Record<string, number>;
  collectionCounts: Record<string, number>;
  needsReviewCount: number;
  missingHsnCount: number;
  blankBrandCount: number;
  blankSetOfCount: number;
  htmlCleanedCount: number;
  logoUrl: string;
}

const VALID_CATEGORIES = new Set<ProductCategory>([
  'Sports',
  'Fitness',
  'Needs category review',
  'Fitness Accessories',
  'Sports Goods',
  'Home & Kitchen',
]);

const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&ndash;': '–',
  '&mdash;': '—',
  '&times;': '×',
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|ndash|mdash|times|#39);/gi, (m) => {
      return ENTITY_MAP[m.toLowerCase()] ?? m;
    })
    .replace(/&#(\d+);/g, (_m, codeStr) => {
      const code = Number(codeStr);
      return Number.isFinite(code) && code >= 32 && code <= 126
        ? String.fromCharCode(code)
        : ' ';
    });
}

function stripTagsToText(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|li|ul|ol|h[1-6])\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/**
 * Safely converts raw HTML or plain-text product descriptions into structured plain-text
 * bullets and clean prose. Never renders or preserves raw HTML tags.
 */
export function parseSafeDescription(rawDescription: string | undefined): {
  plainText: string;
  shortDescription: string;
  bullets: string[];
  hadHtml: boolean;
} {
  const raw = (rawDescription ?? '').trim();
  if (!raw) {
    return {
      plainText: 'Product description awaiting owner verification.',
      shortDescription: 'Public Manogyam catalogue listing — verify specs before publishing.',
      bullets: [],
      hadHtml: false,
    };
  }

  const hadHtml = /<[a-z!/][^>]*>/i.test(raw);
  const bullets: string[] = [];

  if (hadHtml) {
    const liRegex = /<\s*li[^>]*>([\s\S]*?)<\s*\/\s*li\s*>/gi;
    let match: RegExpExecArray | null;
    while ((match = liRegex.exec(raw)) !== null) {
      const text = stripTagsToText(match[1]).replace(/\s+/g, ' ').trim();
      if (text.length >= 4) {
        bullets.push(text);
      }
    }
  }

  const plainText = stripTagsToText(raw).replace(/\s*\n\s*/g, '\n').trim();

  if (bullets.length === 0) {
    const lines = plainText
      .split(/\n+/)
      .map((l) => l.replace(/^[•*\-–—]+\s*/, '').trim())
      .filter((l) => l.length >= 12 && !/^product description$/i.test(l));
    for (const line of lines.slice(0, 8)) {
      if (line.length <= 280) {
        bullets.push(line);
      }
    }
  }

  const cleanOneLine = plainText
    .replace(/^Product Description\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const shortSource = bullets[0] || cleanOneLine;
  const shortDescription =
    shortSource.length > 200
      ? `${shortSource.slice(0, 197).trimEnd()}...`
      : shortSource;

  return {
    plainText: cleanOneLine || 'Product description awaiting owner verification.',
    shortDescription:
      shortDescription || 'Public Manogyam catalogue listing — verify specs before publishing.',
    bullets: bullets.slice(0, 12),
    hadHtml,
  };
}

function makeSlug(name: string, id: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `${base || 'product'}-${id.slice(-6)}`;
}

function mapColorHex(colorName?: string): string | undefined {
  if (!colorName) return undefined;
  const c = colorName.toLowerCase();
  if (c.includes('multicolor') || c.includes('multicolour')) return '#15573E';
  if (c.includes('black') && c.includes('red')) return '#7F1D1D';
  if (c.includes('black') && c.includes('orange')) return '#C2410C';
  if (c.includes('black')) return '#181A1C';
  if (c.includes('white')) return '#F3F4F6';
  if (c.includes('red')) return '#B91C1C';
  if (c.includes('blue')) return '#1D4ED8';
  if (c.includes('navy')) return '#1E3A8A';
  if (c.includes('green')) return '#15573E';
  if (c.includes('yellow')) return '#CA8A04';
  if (c.includes('orange')) return '#EA580C';
  if (c.includes('pink')) return '#DB2777';
  if (c.includes('purple')) return '#7E22CE';
  if (c.includes('grey') || c.includes('gray') || c.includes('silver')) return '#6B7280';
  if (c.includes('brown')) return '#78350F';
  return undefined;
}

const TITLE_COLOR_RE = /\((black|white|red|blue|green|yellow|orange|pink|purple|grey|gray|silver)\)/i;

function inferUnitType(raw: RawPublicCatalogueProduct): RetailUnitType {
  const setOfNum = Number((raw.setOf ?? '').trim());
  if (Number.isFinite(setOfNum) && setOfNum > 1) return 'set';
  if (/\b(set|combo|kit|pair|pack of\s*[2-9]|\d+\s*pcs?)\b/i.test(raw.name)) {
    return 'set';
  }
  return 'piece';
}

function isSafeCloudFrontImage(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'd2osvuifmjbsao.cloudfront.net' &&
      /\.(jpg|jpeg|png|webp)$/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function buildHonestGuide(
  raw: RawPublicCatalogueProduct,
  bullets: string[]
): ProductGuide {
  const careNotes: string[] = [
    'Clean gently with a soft dry or lightly damp cloth after use and air-dry completely before storing.',
    'Store indoors away from direct sunlight, sharp edges, and prolonged moisture.',
  ];
  if (raw.material) {
    careNotes.unshift(`Listed material: ${raw.material} — verify care instructions on physical packaging.`);
  }

  return {
    summary: `Reference overview for ${raw.name}. Product specs, weight limits, and packaging instructions should be verified before publishing live.`,
    howToUseSteps:
      bullets.length > 0
        ? bullets.slice(0, 4)
        : [
            'Inspect the product on arrival and confirm all components listed on the packaging are present.',
            'Follow the printed usage guide included with the physical retail unit.',
          ],
    assemblySteps: [],
    careAndMaintenance: careNotes,
    safetyNotes: [
      'Demo reference only — not verified safety limits or load ratings. Always follow the printed packaging insert.',
      'Inspect product integrity before every session and discontinue use if wear or damage is visible.',
    ],
    faqs: [
      {
        question: 'Is this product currently in stock?',
        answer:
          'Warehouse availability must be verified by the owner before live launch. Checkout in this private site is mock-only.',
      },
      {
        question: 'What is the return/exchange condition listed in the export?',
        answer: raw.returnExchangeCondition?.trim()
          ? `Historical export lists ${raw.returnExchangeCondition.trim()} day(s) return/exchange condition — confirm final policy before publishing.`
          : 'Awaiting owner verification against the final Returns & Refunds policy.',
      },
    ],
    videoTitle: 'How-to Video (Pending Owner Upload)',
    isDemoGuide: true,
  };
}

let cachedExport: RawPublicCatalogueExport | null = null;
let cachedProducts: Product[] | null = null;
let cachedSummary: PublicCatalogueSummary | null = null;

function readRawExport(): RawPublicCatalogueExport {
  if (cachedExport) return cachedExport;
  const fullPath = path.resolve(process.cwd(), PUBLIC_CATALOGUE_RELATIVE_PATH);
  const content = fs.readFileSync(fullPath, 'utf8');
  cachedExport = JSON.parse(content) as RawPublicCatalogueExport;
  return cachedExport;
}

export function loadPublicCatalogueProducts(): Product[] {
  if (cachedProducts) return cachedProducts;

  const rawExport = readRawExport();
  const seenIds = new Set<string>();
  const seenImageUrls = new Set<string>();
  const products: Product[] = [];

  const categoryCounts: Record<string, number> = {};
  const collectionCounts: Record<string, number> = {};
  let needsReviewCount = 0;
  let missingHsnCount = 0;
  let blankBrandCount = 0;
  let blankSetOfCount = 0;
  let htmlCleanedCount = 0;

  for (const raw of rawExport.products) {
    if (!raw.id || seenIds.has(raw.id)) continue;
    seenIds.add(raw.id);

    const parsedDesc = parseSafeDescription(raw.description);
    if (parsedDesc.hadHtml) htmlCleanedCount += 1;

    const category: ProductCategory = VALID_CATEGORIES.has(
      raw.category as ProductCategory
    )
      ? (raw.category as ProductCategory)
      : 'Needs category review';
    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;

    const collections = Array.isArray(raw.collections)
      ? Array.from(new Set(raw.collections.map((c) => c.trim()).filter(Boolean)))
      : [];
    for (const c of collections) {
      collectionCounts[c] = (collectionCounts[c] ?? 0) + 1;
    }

    const images: ProductImageRef[] = [];
    for (const img of raw.images ?? []) {
      const src = (img.sourceUrl ?? '').trim();
      if (!isSafeCloudFrontImage(src) || seenImageUrls.has(src)) continue;
      seenImageUrls.add(src);
      images.push({
        sourceUrl: src,
        localAsset: (img.localAsset ?? '').trim(),
      });
    }

    const hsnRaw = (raw.hsn ?? '').trim();
    const gstParsed = Number(raw.gstPercent);
    const gstRate: 12 | 18 = gstParsed === 12 ? 12 : 18;
    const brandRaw = (raw.brand ?? '').trim();
    const setOfRaw = (raw.setOf ?? '').trim();
    const unitType = inferUnitType(raw);
    const sku = `MNG-${raw.id.replace(/^mng-/i, '').slice(0, 10).toUpperCase()}`;

    const reviewReasons: string[] = [
      'Historical export price — verify before publishing',
      'Verify warehouse stock before publishing',
      `Verify GST rate (${gstRate}%) per HSN with accountant`,
    ];

    if (!hsnRaw) {
      missingHsnCount += 1;
      reviewReasons.push('Missing HSN code — awaiting verification');
    } else if (hsnRaw === '9505' || hsnRaw === '9509') {
      reviewReasons.push(`Unusual HSN (${hsnRaw}) — verify classification`);
    }

    if (!brandRaw) {
      blankBrandCount += 1;
      reviewReasons.push('Blank brand field in export — defaulted to Manogyam');
    }

    if (!setOfRaw) {
      blankSetOfCount += 1;
      reviewReasons.push('Blank setOf / pack count — verify piece vs set');
    }

    if (category === 'Needs category review') {
      reviewReasons.push('Missing source category — assigned Needs category review');
    }

    if (/SKU|🟢/.test(raw.name)) {
      reviewReasons.push('Title contains stray marker (emoji / "SKU") — clean before launch');
    }

    const titleColorMatch = raw.name.match(TITLE_COLOR_RE);
    if (
      titleColorMatch &&
      raw.color &&
      !raw.color.toLowerCase().includes(titleColorMatch[1].toLowerCase()) &&
      !/multi/i.test(raw.color)
    ) {
      reviewReasons.push(
        `Title mentions "${titleColorMatch[1]}" but color field says "${raw.color}" — verify`
      );
    }

    if (reviewReasons.length > 0) needsReviewCount += 1;

    const specs: { label: string; value: string }[] = [
      { label: 'Category', value: category },
      { label: 'Brand', value: brandRaw ? brandRaw : 'Manogyam (blank in export — verify)' },
      { label: 'Color', value: raw.color?.trim() || 'Awaiting verification' },
      { label: 'Size', value: raw.size?.trim() || 'Awaiting verification' },
      { label: 'Material', value: raw.material?.trim() || 'Awaiting verification' },
      {
        label: 'Set Of / Pack',
        value: setOfRaw ? `${setOfRaw} (${unitType})` : 'Awaiting verification',
      },
      { label: 'Ideal For', value: raw.idealFor?.trim() || 'Awaiting verification' },
      {
        label: 'Country of Origin',
        value: raw.countryOfOrigin?.trim() || 'Awaiting verification',
      },
      {
        label: 'Return / Exchange Window',
        value: raw.returnExchangeCondition?.trim()
          ? `${raw.returnExchangeCondition.trim()} day(s) (verify policy)`
          : 'Awaiting verification',
      },
      {
        label: 'HSN / GST',
        value: hsnRaw
          ? `${hsnRaw} · ${gstRate}% GST (verify)`
          : `Awaiting verification · ${gstRate}% GST (verify)`,
      },
      {
        label: 'Availability',
        value: raw.availability?.trim() || 'Verify warehouse stock before publishing',
      },
    ];

    const mrp = Math.max(Math.round(raw.mrpINR), Math.round(raw.cataloguePriceINR));
    const sellingPrice = Math.round(raw.cataloguePriceINR);
    const variantAttr = [raw.size?.trim(), raw.color?.trim()]
      .filter(Boolean)
      .join(' · ') || 'Standard';

    const product: Product = {
      id: raw.id,
      slug: makeSlug(raw.name, raw.id),
      name: raw.name.trim(),
      brand: 'Manogyam',
      category,
      unitType,
      shortDescription: parsedDesc.shortDescription,
      description: parsedDesc.plainText,
      image: images[0]?.sourceUrl,
      images,
      featured:
        collections.includes('BEST SELLERS') || collections.includes('TOP PRODUCTS'),
      // Strictly NO fabricated ratings or reviews
      rating: undefined,
      reviewCount: 0,
      hsnCode: hsnRaw,
      warranty: undefined,
      highlights:
        parsedDesc.bullets.length > 0
          ? parsedDesc.bullets.slice(0, 8)
          : ['Public Manogyam catalogue import — verify specs & packaging before publishing.'],
      specs,
      status: 'active',
      guide: buildHonestGuide(raw, parsedDesc.bullets),
      collections,
      sourceProductType: raw.sourceProductType ?? '',
      availabilityLabel:
        raw.availability?.trim() || 'Verify warehouse stock before publishing',
      // Zero invented warehouse stock counts!
      stockVerified: false,
      priceStatus:
        raw.priceStatus?.trim() ||
        'Historical catalog export; verify before publishing',
      needsOwnerReview: true,
      reviewReasons,
      color: raw.color?.trim() || undefined,
      size: raw.size?.trim() || undefined,
      material: raw.material?.trim() || undefined,
      countryOfOrigin: raw.countryOfOrigin?.trim() || undefined,
      idealFor: raw.idealFor?.trim() || undefined,
      setOf: setOfRaw || undefined,
      returnExchangeDays: raw.returnExchangeCondition?.trim() || undefined,
      sourceBrandBlank: !brandRaw,
      isPublicImport: true,
      variants: [
        {
          id: `var-${raw.id}`,
          sku,
          label: variantAttr,
          attribute: variantAttr,
          unitType,
          colorHex: mapColorHex(raw.color),
          mrp,
          sellingPrice,
          gstRate,
          weightKg: undefined,
          stock: {
            noida: 0,
            bangalore: 0,
            reservedNoida: 0,
            reservedBangalore: 0,
            reorderThreshold: 0,
            stockVersion: 1,
          },
        },
      ],
    };

    products.push(product);
  }

  cachedProducts = products;
  cachedSummary = {
    source: rawExport.source,
    sourceRows: rawExport.sourceRows,
    uniqueProducts: products.length,
    uniqueImages: seenImageUrls.size,
    categoryCounts,
    collectionCounts,
    needsReviewCount,
    missingHsnCount,
    blankBrandCount,
    blankSetOfCount,
    htmlCleanedCount,
    logoUrl: ORIGINAL_MANOGYAM_LOGO_URL,
  };

  return cachedProducts;
}

export function getPublicCatalogueSummary(): PublicCatalogueSummary {
  if (!cachedSummary) loadPublicCatalogueProducts();
  return cachedSummary!;
}

function daysAgoIso(daysAgo: number, hourUtc = 10, minuteUtc = 15): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  dt.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return dt.toISOString();
}

/**
 * Builds clearly labeled fictional pilot orders referencing imported public product IDs
 * so the Seller Panel charts/ledger stay usable in private preview WITHOUT fabricating
 * real stock, real customer PII, or real order/cost data.
 */
export function buildPilotOrdersForPublicCatalogue(
  primaryCustomerId: string,
  products: Product[]
): Order[] {
  const p0 = products[0];
  const p1 = products.find((p) => p.collections?.includes('BEST SELLERS')) ?? products[1];
  const p2 = products.find((p) => p.category === 'Fitness') ?? products[2];
  const p3 = products.find((p) => p.collections?.includes('TOP PRODUCTS')) ?? products[3];
  const p4 = products.find((p) => p.collections?.includes('AMAZING DEALS')) ?? products[4];
  if (!p0 || !p1 || !p2 || !p3 || !p4) return [];

  const mkItem = (prod: Product, qty: number) => {
    const v = prod.variants[0];
    return {
      productId: prod.id,
      variantId: v.id,
      sku: v.sku,
      productName: prod.name,
      variantLabel: v.label,
      brand: prod.brand,
      unitType: v.unitType,
      hsnCode: prod.hsnCode || 'PENDING',
      quantity: qty,
      mrp: v.mrp,
      unitPrice: v.sellingPrice,
      gstRate: v.gstRate,
      image: prod.image,
    };
  };

  const orderDefs: {
    id: string;
    daysAgo: number;
    customerId: string;
    fullName: string;
    email: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    pinCode: string;
    warehouse: 'noida' | 'bangalore';
    paymentMethod: Order['paymentMethod'];
    paymentStatus: Order['paymentStatus'];
    status: Order['status'];
    prod: Product;
    qty: number;
    trackingStatus: string;
    hasReturn?: boolean;
  }[] = [
    {
      id: 'MNG-2026-1047',
      daysAgo: 1,
      customerId: primaryCustomerId,
      fullName: 'Priya Sharma (Demo)',
      email: 'priya.demo@manogyam.local',
      phone: '+91 98110 44210',
      line1: 'Tower B, Flat 1104, Sector 75',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pinCode: '201301',
      warehouse: 'noida',
      paymentMethod: 'Mock UPI (Demo)',
      paymentStatus: 'Mock Payment Pending Verification',
      status: 'Confirmed',
      prod: p0,
      qty: 1,
      trackingStatus: 'Mock pilot order — awaiting stock verification (no live courier)',
    },
    {
      id: 'MNG-2026-1048',
      daysAgo: 11,
      customerId: 'cust-synthetic-02',
      fullName: 'Arjun Menon (Demo)',
      email: 'arjun.blr@manogyam.local',
      phone: '+91 98450 22104',
      line1: '18th Cross, Indiranagar 1st Stage',
      city: 'Bengaluru',
      state: 'Karnataka',
      pinCode: '560001',
      warehouse: 'bangalore',
      paymentMethod: 'Mock UPI (Demo)',
      paymentStatus: 'Mock Payment Pending Verification',
      status: 'Delivered',
      prod: p1,
      qty: 1,
      trackingStatus: 'Delivered (Synthetic Demo)',
    },
    {
      id: 'MNG-2026-1049',
      daysAgo: 8,
      customerId: 'cust-synthetic-03',
      fullName: 'Neha Kapoor (Demo)',
      email: 'neha.delhi@manogyam.local',
      phone: '+91 98112 77890',
      line1: 'Plot 42, Connaught Place Outer Circle',
      city: 'New Delhi',
      state: 'Delhi',
      pinCode: '110001',
      warehouse: 'noida',
      paymentMethod: 'Mock NetBanking (Demo)',
      paymentStatus: 'Mock Payment Pending Verification',
      status: 'Delivered',
      prod: p2,
      qty: 2,
      trackingStatus: 'Delivered (Synthetic Demo)',
    },
    {
      id: 'MNG-2026-1050',
      daysAgo: 6,
      customerId: 'cust-synthetic-02',
      fullName: 'Arjun Menon (Demo)',
      email: 'arjun.blr@manogyam.local',
      phone: '+91 98450 22104',
      line1: '18th Cross, Indiranagar 1st Stage',
      city: 'Bengaluru',
      state: 'Karnataka',
      pinCode: '560001',
      warehouse: 'bangalore',
      paymentMethod: 'Cash on Delivery (Mock)',
      paymentStatus: 'COD Scheduled (Mock)',
      status: 'Return Requested',
      prod: p3,
      qty: 1,
      trackingStatus: 'Return Requested — Pending QC Review (Demo)',
      hasReturn: true,
    },
    {
      id: 'MNG-2026-1051',
      daysAgo: 4,
      customerId: 'cust-synthetic-03',
      fullName: 'Neha Kapoor (Demo)',
      email: 'neha.delhi@manogyam.local',
      phone: '+91 98112 77890',
      line1: 'Plot 42, Connaught Place Outer Circle',
      city: 'New Delhi',
      state: 'Delhi',
      pinCode: '110001',
      warehouse: 'noida',
      paymentMethod: 'Mock UPI (Demo)',
      paymentStatus: 'Mock Payment Pending Verification',
      status: 'Packed',
      prod: p4,
      qty: 1,
      trackingStatus: 'Packed at UP Hub (Dadri 203207) — Demo Simulation',
    },
  ];

  return orderDefs.map((def) => {
    const item = mkItem(def.prod, def.qty);
    const subtotal = item.unitPrice * def.qty;
    const shippingFee = subtotal >= 999 ? 0 : 79;
    const grandTotal = subtotal + shippingFee;
    const gstIncluded = Math.round(((subtotal * item.gstRate) / (100 + item.gstRate)) * 100) / 100;
    const createdAt = daysAgoIso(def.daysAgo, 10, 15);
    return {
      id: def.id,
      createdAt,
      customerId: def.customerId,
      customer: {
        fullName: def.fullName,
        phone: def.phone,
        email: def.email,
        line1: def.line1,
        city: def.city,
        state: def.state,
        pinCode: def.pinCode,
      },
      items: [item],
      warehouse: def.warehouse,
      paymentMethod: def.paymentMethod,
      paymentStatus: def.paymentStatus,
      status: def.status,
      subtotal,
      promoDiscount: 0,
      shippingFee,
      gstIncluded,
      grandTotal,
      trackingNumber: `${def.warehouse === 'noida' ? 'MNGNOI' : 'MNGBLR'}${def.id.slice(-4)}101`,
      trackingStatus: def.trackingStatus,
      stockDeductedAt: null,
      stockRestoredAt: null,
      unverifiedStockMock: true,
      ...(def.hasReturn
        ? {
            returnRequest: {
              id: `ret-demo-${def.id.slice(-4)}`,
              requestedAt: daysAgoIso(2, 10, 0),
              reason: 'Size / colour mismatch (Demo)',
              resolution: 'Mock Refund Adjustment' as const,
              notes: 'Fictional demo return for Seller Panel preview.',
              status: 'Requested' as const,
            },
          }
        : {}),
    };
  });
}

export const PUBLIC_CATALOGUE_PRODUCTS: Product[] = loadPublicCatalogueProducts();
