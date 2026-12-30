import {
  AdminAnalyticsSummary,
  AdminCustomerRecord,
  ErpMappingConfig,
  FinanceSettlementRow,
  FinanceSettlementSummary,
  IntegrationStatusCard,
  MarketingConfig,
  Order,
  PaymentMethod,
  Product,
  ProductCategory,
  PublicWebsiteConfig,
  SalesTimeSeriesPoint,
  SocialChannelsConfig,
  WarehouseId,
  WebsiteConfig,
} from '../../src/types/store';
import { getAvailableStock, getWarehouseShortName } from '../../src/utils/commerce';

export const DEMO_COGS_RATIO = 0.58; // Illustrative demo cost ratio until actual landed SKU costs are supplied
export const DEMO_GATEWAY_FEE_RATE = 0.02; // Illustrative 2% prepaid fee estimate (Razorpay disconnected)
export const DEMO_LOGISTICS_COST_PER_ORDER = 65; // Illustrative average courier charge estimate

export function createDefaultWebsiteConfig(): WebsiteConfig {
  return {
    brandDisplayName: 'MANOGYAM',
    logoUrl: '/assets/aistudio/Manogyam-original-logo_ebafe938.png',
    announcementMessages: [
      'Private preview · 106 public catalogue items (verify price & warehouse stock before launch)',
      'Dispatched from Sadopur (Dadri, UP) & Malur (Bengaluru) hubs',
      'Support: +91 8512828888 · info@manogyam.com · WhatsApp setup pending',
    ],
    heroHeadline: 'Built for Everyday Strength & Home Fitness',
    heroSubheadline:
      'Explore 106 MANOGYAM sports and fitness accessories with pan-India dispatch planned from Dadri (UP) and Malur (Bengaluru).',
    firstOrderPopupEnabled: true,
    firstOrderDiscountPercent: 10,
    firstOrderPromoCode: 'WELCOME10',
    firstOrderHeadline: 'Get 10% Off Your First Order',
    firstOrderSubtext:
      'Enter your email or mobile number to unlock a preview coupon code. Demo mode only — no WhatsApp or email is sent.',
    seoSiteTitle: 'MANOGYAM India — Sports & Fitness Accessories',
    seoMetaDescription:
      'Browse the MANOGYAM public catalogue of sports and fitness accessories dispatched from Sadopur (Dadri, UP) and Malur (Bengaluru).',
    canonicalBaseUrl: 'https://manogyam.com',
    robotsIndexable: false,
    sitemapEnabled: true,
    ogImageUrl: '',
    redirects: [
      {
        id: 'redir-demo-1',
        fromPath: '/fitness-gear',
        toPath: '/catalogue?category=Fitness',
        statusCode: 301,
        active: true,
      },
      {
        id: 'redir-demo-2',
        fromPath: '/sports-goods',
        toPath: '/catalogue?category=Sports',
        statusCode: 301,
        active: true,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function toPublicWebsiteConfig(
  cfg: WebsiteConfig,
  social?: SocialChannelsConfig
): PublicWebsiteConfig {
  return {
    brandDisplayName: cfg.brandDisplayName,
    logoUrl: cfg.logoUrl,
    announcementMessages: cfg.announcementMessages,
    heroHeadline: cfg.heroHeadline,
    heroSubheadline: cfg.heroSubheadline,
    firstOrderPopupEnabled: cfg.firstOrderPopupEnabled,
    firstOrderDiscountPercent: cfg.firstOrderDiscountPercent,
    firstOrderPromoCode: cfg.firstOrderPromoCode,
    firstOrderHeadline: cfg.firstOrderHeadline,
    firstOrderSubtext: cfg.firstOrderSubtext,
    seoSiteTitle: cfg.seoSiteTitle,
    seoMetaDescription: cfg.seoMetaDescription,
    canonicalBaseUrl: cfg.canonicalBaseUrl,
    ogImageUrl: cfg.ogImageUrl,
    instagramUrl: social?.instagram.url || undefined,
    instagramHandle: social?.instagram.handle || undefined,
    youtubeUrl: social?.youtube.url || undefined,
    youtubeHandle: social?.youtube.handle || undefined,
  };
}

export function createDefaultErpMappingConfig(): ErpMappingConfig {
  return {
    providerName: 'ECOM528 ERP',
    connectionMode: 'DISCONNECTED',
    authoritativeSource: 'ERP',
    mappings: [
      {
        hub: 'noida',
        storeHubCode: 'DEL-NOI-01',
        storeHubLabel: 'Noida / Dadri Hub (UP)',
        pinCode: '203207',
        erpLocationCode: 'ERP-NOI-DADRI-01',
        erpLocationLabel: 'Noida / Dadri Primary ERP Warehouse',
        authority: 'ERP_AUTHORITATIVE',
        strictOneToOne: true,
        lastMockCheckAt: null,
        lastSyncStatus: 'DISCONNECTED',
        notes: 'Noida-to-Noida strict mapping. Verify final ERP warehouse code before authorizing live sync.',
      },
      {
        hub: 'bangalore',
        storeHubCode: 'BLR-EKY-02',
        storeHubLabel: 'Bangalore / Malur Hub (KA)',
        pinCode: '563130',
        erpLocationCode: 'ERP-BLR-MALUR-02',
        erpLocationLabel: 'Bangalore / Malur Primary ERP Warehouse',
        authority: 'ERP_AUTHORITATIVE',
        strictOneToOne: true,
        lastMockCheckAt: null,
        lastSyncStatus: 'DISCONNECTED',
        notes: 'Bangalore-to-Bangalore strict mapping. Verify final ERP warehouse code before authorizing live sync.',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultSocialChannelsConfig(): SocialChannelsConfig {
  return {
    instagram: {
      handle: '',
      url: '',
      mode: 'DISCONNECTED',
      note: 'Public profile link only. Automated posting, DMs, and Meta Graph sync stay disconnected in private pilot.',
    },
    youtube: {
      handle: '',
      url: '',
      mode: 'DISCONNECTED',
      note: 'Public channel link only. Video uploads stay disconnected; link approved HTTPS product guide videos in Guides & Videos.',
    },
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultMarketingConfig(): MarketingConfig {
  return {
    metaBusinessId: '',
    metaAdAccountId: '',
    metaCatalogId: '',
    metaPixelId: '',
    testEventCode: '',
    catalogFeedEnabled: false,
    autoSyncEnabled: false,
    connectionMode: 'DISCONNECTED',
    isDemo: true,
    updatedAt: new Date().toISOString(),
    campaigns: [
      {
        id: 'camp-demo-retarget',
        name: '[DEMO] Fitness Accessories — Catalogue Retargeting',
        objective: 'Retargeting',
        status: 'Paused (Demo)',
        dailyBudgetInr: 1200,
        spendInr: 8400,
        impressions: 92400,
        clicks: 2480,
        purchases: 24,
        revenueInr: 31800,
        roas: 3.79,
        cpaInr: 350,
        isDemo: true,
      },
      {
        id: 'camp-demo-advantage',
        name: '[DEMO] Advantage+ Shopping — North & South Hubs',
        objective: 'Advantage+ Shopping',
        status: 'Paused (Demo)',
        dailyBudgetInr: 2000,
        spendInr: 14200,
        impressions: 168500,
        clicks: 4120,
        purchases: 36,
        revenueInr: 48600,
        roas: 3.42,
        cpaInr: 394,
        isDemo: true,
      },
      {
        id: 'camp-demo-welcome',
        name: '[DEMO] First Order 10% (WELCOME10) — Cold Traffic',
        objective: 'Traffic',
        status: 'Draft',
        dailyBudgetInr: 800,
        spendInr: 0,
        impressions: 0,
        clicks: 0,
        purchases: 0,
        revenueInr: 0,
        roas: 0,
        cpaInr: 0,
        isDemo: true,
      },
    ],
  };
}

export function buildIntegrationStatuses(
  marketing: MarketingConfig,
  erpMapping?: ErpMappingConfig,
  social?: SocialChannelsConfig
): IntegrationStatusCard[] {
  const razorpayKeySet = Boolean(process.env.RAZORPAY_KEY_ID?.trim());
  const razorpaySecretSet = Boolean(process.env.RAZORPAY_KEY_SECRET?.trim());
  const whatsappTokenSet = Boolean(process.env.WHATSAPP_OTP_API_TOKEN?.trim());
  const whatsappPhoneSet = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
  const metaTokenSet = Boolean(process.env.META_ADS_ACCESS_TOKEN?.trim());
  const erpUrlSet = Boolean(process.env.ECOM528_API_URL?.trim());
  const erpKeySet = Boolean(process.env.ECOM528_API_KEY?.trim());
  const igTokenSet = Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim());
  const ytKeySet = Boolean(process.env.YOUTUBE_DATA_API_KEY?.trim());
  const noidaErpCode =
    erpMapping?.mappings.find((m) => m.hub === 'noida')?.erpLocationCode ?? 'ERP-NOI-DADRI-01';
  const blrErpCode =
    erpMapping?.mappings.find((m) => m.hub === 'bangalore')?.erpLocationCode ?? 'ERP-BLR-MALUR-02';
  const igSetting = social?.instagram;
  const ytSetting = social?.youtube;

  return [
    {
      id: 'razorpay',
      name: 'Razorpay Payments',
      category: 'Payments & Refunds',
      mode: razorpayKeySet && razorpaySecretSet ? 'TEST_MODE' : 'DISCONNECTED',
      description:
        'Live UPI, cards, netbanking, webhook signature verification, and automated refunds stay disabled in this private pilot. Mock checkout records unverified demo orders only.',
      envFlags: [
        { key: 'RAZORPAY_KEY_ID', configured: razorpayKeySet },
        { key: 'RAZORPAY_KEY_SECRET', configured: razorpaySecretSet },
        { key: 'RAZORPAY_WEBHOOK_SECRET', configured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) },
      ],
      checklist: [
        'Complete KYC and enable Test Mode keys first',
        'Store secrets only in server environment variables',
        'Verify webhook HMAC signatures before marking orders Paid',
      ],
      lastActivityLabel: 'Mock checkout only (no real charges)',
    },
    {
      id: 'whatsapp_otp',
      name: 'WhatsApp OTP & Alerts',
      category: 'Messaging & Login',
      mode: whatsappTokenSet && whatsappPhoneSet ? 'TEST_MODE' : 'DISCONNECTED',
      description:
        'WhatsApp Business setup is pending. OTP sign-in, abandoned cart nudges, and order dispatch messages are simulated inside the admin panel without sending real messages.',
      envFlags: [
        { key: 'WHATSAPP_OTP_API_TOKEN', configured: whatsappTokenSet },
        { key: 'WHATSAPP_PHONE_NUMBER_ID', configured: whatsappPhoneSet },
      ],
      checklist: [
        'Verify Meta Business Manager & WhatsApp sender number',
        'Approve OTP, dispatch, and abandoned-cart message templates',
        'Keep rate limits enabled for OTP requests',
      ],
      lastActivityLabel: 'Setup pending (no outbound messages)',
    },
    {
      id: 'meta_ads',
      name: 'Meta Ads, Catalogue & Pixel',
      category: 'Marketing & Attribution',
      mode:
        metaTokenSet || (marketing.metaPixelId && marketing.connectionMode === 'TEST_MODE')
          ? 'TEST_MODE'
          : 'DISCONNECTED',
      description:
        'Connect your existing Meta Business account, Product Catalogue, and Pixel ID in Test Mode before enabling live spend or Conversions API events. Campaign rows shown are fictional demo records.',
      envFlags: [
        { key: 'META_ADS_ACCESS_TOKEN', configured: metaTokenSet },
        { key: 'META_PIXEL_ID (UI setting)', configured: Boolean(marketing.metaPixelId.trim()) },
        { key: 'META_CATALOG_ID (UI setting)', configured: Boolean(marketing.metaCatalogId.trim()) },
      ],
      checklist: [
        'Paste existing Business, Ad Account, Catalogue & Pixel IDs in Marketing',
        'Verify product feed SKU parity and high-res HTTPS product images',
        'Test Purchase & AddToCart events with Meta Test Event Code before live ads',
      ],
      lastActivityLabel: 'Disconnected · Demo ROAS figures only',
    },
    {
      id: 'erp_ecom528',
      name: 'ECOM528 ERP Order Sync',
      category: 'Fulfillment & Inventory',
      mode: erpUrlSet && erpKeySet ? 'TEST_MODE' : 'DISCONNECTED',
      description: `Strict 1:1 authoritative stock mapping: Noida (DEL-NOI-01) ↔ ${noidaErpCode} and Bangalore (BLR-EKY-02) ↔ ${blrErpCode}. ERP remains authoritative; integration stays disconnected/mock until authorized.`,
      envFlags: [
        { key: 'ECOM528_API_URL', configured: erpUrlSet },
        { key: 'ECOM528_API_KEY', configured: erpKeySet },
        { key: 'ECOM528_WEBHOOK_SECRET', configured: Boolean(process.env.ECOM528_WEBHOOK_SECRET?.trim()) },
      ],
      checklist: [
        `Confirm Noida ↔ ${noidaErpCode} and Bangalore ↔ ${blrErpCode} location codes`,
        'Enable HMAC-SHA256 verification on inventory delta webhooks',
        'Run mock dry-run preview before authorizing any live ERP sync',
      ],
      lastActivityLabel:
        erpMapping?.connectionMode === 'MOCK_ONLY'
          ? 'Mock dry-run enabled · ERP authoritative'
          : 'Disconnected · ERP authoritative',
    },
    {
      id: 'instagram',
      name: 'Instagram',
      category: 'Social Profile & Content',
      mode:
        igTokenSet || igSetting?.mode === 'TEST_MODE'
          ? 'TEST_MODE'
          : 'DISCONNECTED',
      description:
        'Public Instagram profile link for Manogyam storefront and product reels reference. Automated publishing, comments, DMs, and Meta Graph tokens remain disconnected/test only.',
      publicLink: igSetting?.url || undefined,
      publicHandle: igSetting?.handle || undefined,
      envFlags: [
        { key: 'INSTAGRAM_ACCESS_TOKEN', configured: igTokenSet },
        { key: 'INSTAGRAM_PROFILE_URL (UI setting)', configured: Boolean(igSetting?.url?.trim()) },
      ],
      checklist: [
        'Add verified public https://instagram.com/... profile link below',
        'Keep auto-posting and DM automation disabled in private pilot',
        'Connect Meta Business Graph credentials server-side only after owner approval',
      ],
      lastActivityLabel: igSetting?.url
        ? 'Public link configured · Disconnected'
        : 'Disconnected · No public link saved',
    },
    {
      id: 'youtube',
      name: 'YouTube',
      category: 'Channel & Product Guide Videos',
      mode:
        ytKeySet || ytSetting?.mode === 'TEST_MODE'
          ? 'TEST_MODE'
          : 'DISCONNECTED',
      description:
        'Public YouTube channel link and on-demand product how-to video management (manual click-to-play embeds only, no autoplay). Channel API sync and uploads remain disconnected/test only.',
      publicLink: ytSetting?.url || undefined,
      publicHandle: ytSetting?.handle || undefined,
      envFlags: [
        { key: 'YOUTUBE_DATA_API_KEY', configured: ytKeySet },
        { key: 'YOUTUBE_CHANNEL_URL (UI setting)', configured: Boolean(ytSetting?.url?.trim()) },
      ],
      checklist: [
        'Add verified public https://youtube.com/... channel link below',
        'Attach approved HTTPS YouTube/Vimeo links per SKU inside Guides & Videos',
        'Keep channel uploads and OAuth connection disabled until authorized',
      ],
      lastActivityLabel: ytSetting?.url
        ? 'Public channel linked · Manual guide videos'
        : 'Disconnected · Manual guide videos ready',
    },
  ];
}

function toDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function formatShortDate(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function computeSellerAnalytics(params: {
  products: Product[];
  orders: Order[];
  customers: AdminCustomerRecord[];
  firstOrderSignupsCount: number;
  periodDays?: number;
}): AdminAnalyticsSummary {
  const periodDays = Math.min(90, Math.max(7, params.periodDays ?? 14));
  const now = new Date();
  const cutoff = new Date(now.getTime() - (periodDays - 1) * 86400000);
  cutoff.setUTCHours(0, 0, 0, 0);

  const periodOrders = params.orders.filter(
    (o) => new Date(o.createdAt).getTime() >= cutoff.getTime()
  );

  // Build dense date buckets so graphs never have gaps
  const bucketMap = new Map<string, SalesTimeSeriesPoint>();
  for (let i = periodDays - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getTime() - i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    bucketMap.set(key, {
      dateKey: key,
      label: formatShortDate(key),
      sales: 0,
      estimatedProfit: 0,
      orders: 0,
    });
  }

  let grossSales = 0;
  let netSales = 0;
  let pendingDispatchCount = 0;
  let deliveredCount = 0;
  let openReturnsCount = 0;
  let cancelledCount = 0;

  const hubStats: Record<WarehouseId, { orders: number; revenue: number; units: number }> = {
    noida: { orders: 0, revenue: 0, units: 0 },
    bangalore: { orders: 0, revenue: 0, units: 0 },
  };
  const catStats = new Map<ProductCategory, { revenue: number; unitsSold: number }>();
  const payStats = new Map<PaymentMethod, { orders: number; amount: number }>();
  const productCatById = new Map<string, ProductCategory>(
    params.products.map((p) => [p.id, p.category])
  );

  for (const o of periodOrders) {
    grossSales += o.grandTotal;
    const isExcluded = o.status === 'Cancelled' || o.status === 'Refunded';
    if (!isExcluded) {
      netSales += o.grandTotal;
      hubStats[o.warehouse].orders += 1;
      hubStats[o.warehouse].revenue += o.grandTotal;
    }

    if (o.status === 'Confirmed' || o.status === 'Packed') pendingDispatchCount += 1;
    if (o.status === 'Delivered') deliveredCount += 1;
    if (o.status === 'Return Requested' || o.status === 'Return Approved') openReturnsCount += 1;
    if (o.status === 'Cancelled') cancelledCount += 1;

    const pEntry = payStats.get(o.paymentMethod) ?? { orders: 0, amount: 0 };
    pEntry.orders += 1;
    if (!isExcluded) pEntry.amount += o.grandTotal;
    payStats.set(o.paymentMethod, pEntry);

    for (const item of o.items) {
      if (!isExcluded) {
        const cat = productCatById.get(item.productId) ?? 'Sports';
        const cEntry = catStats.get(cat) ?? { revenue: 0, unitsSold: 0 };
        cEntry.revenue += item.unitPrice * item.quantity;
        cEntry.unitsSold += item.quantity;
        catStats.set(cat, cEntry);
      }
    }

    const bucket = bucketMap.get(toDateKey(o.createdAt));
    if (bucket) {
      bucket.orders += 1;
      if (!isExcluded) {
        const estCost = Math.round(o.subtotal * DEMO_COGS_RATIO);
        const estGateway =
          o.paymentMethod === 'Cash on Delivery (Mock)'
            ? 0
            : Math.round(o.grandTotal * DEMO_GATEWAY_FEE_RATE);
        const estProfit = o.grandTotal - estCost - estGateway - DEMO_LOGISTICS_COST_PER_ORDER;
        bucket.sales += o.grandTotal;
        bucket.estimatedProfit += estProfit;
      }
    }
  }

  let noidaUnits = 0;
  let bangaloreUnits = 0;
  let lowStockSkuCount = 0;
  for (const p of params.products) {
    for (const v of p.variants) {
      const n = getAvailableStock(v.stock, 'noida');
      const b = getAvailableStock(v.stock, 'bangalore');
      noidaUnits += n;
      bangaloreUnits += b;
      if (n <= v.stock.reorderThreshold || b <= v.stock.reorderThreshold) {
        lowStockSkuCount += 1;
      }
    }
  }
  hubStats.noida.units = noidaUnits;
  hubStats.bangalore.units = bangaloreUnits;

  const activeOrderCount = periodOrders.filter(
    (o) => o.status !== 'Cancelled' && o.status !== 'Refunded'
  ).length;
  const estimatedCogs = Math.round(netSales * DEMO_COGS_RATIO);
  const estimatedGateway = Math.round(
    periodOrders
      .filter(
        (o) =>
          o.status !== 'Cancelled' &&
          o.status !== 'Refunded' &&
          o.paymentMethod !== 'Cash on Delivery (Mock)'
      )
      .reduce((s, o) => s + o.grandTotal * DEMO_GATEWAY_FEE_RATE, 0)
  );
  const estimatedLogistics = activeOrderCount * DEMO_LOGISTICS_COST_PER_ORDER;
  const estimatedGrossProfit =
    netSales - estimatedCogs - estimatedGateway - estimatedLogistics;
  const estimatedMarginPercent =
    netSales > 0 ? Math.round((estimatedGrossProfit / netSales) * 1000) / 10 : 0;

  return {
    periodDays,
    grossSales,
    netSales,
    estimatedCogs,
    estimatedGrossProfit,
    estimatedMarginPercent,
    totalOrders: periodOrders.length,
    averageOrderValue: activeOrderCount > 0 ? Math.round(netSales / activeOrderCount) : 0,
    pendingDispatchCount,
    deliveredCount,
    openReturnsCount,
    cancelledCount,
    registeredCustomers: params.customers.length,
    purchasedCustomers: params.customers.filter((c) => c.completedOrderCount > 0).length,
    abandonedCartCount: params.customers.filter((c) => c.abandonedCartItems.length > 0).length,
    abandonedCartValue: params.customers.reduce((s, c) => s + c.abandonedCartValue, 0),
    blockedCustomersCount: params.customers.filter((c) => c.isBlocked).length,
    firstOrderSignupsCount: params.firstOrderSignupsCount,
    noidaUnits,
    bangaloreUnits,
    lowStockSkuCount,
    timeSeries: Array.from(bucketMap.values()),
    hubBreakdown: (['noida', 'bangalore'] as WarehouseId[]).map((hub) => ({
      hub,
      label: getWarehouseShortName(hub),
      orders: hubStats[hub].orders,
      revenue: hubStats[hub].revenue,
      units: hubStats[hub].units,
    })),
    categoryBreakdown: Array.from(catStats.entries()).map(([category, vals]) => ({
      category,
      revenue: vals.revenue,
      unitsSold: vals.unitsSold,
    })),
    paymentBreakdown: Array.from(payStats.entries()).map(([method, vals]) => ({
      method,
      orders: vals.orders,
      amount: vals.amount,
    })),
    demoNote:
      'Demo preview analytics: profit uses an illustrative 58% COGS ratio, 2% prepaid gateway fee, and ₹65/order courier estimate until real SKU costs & live settlements are connected.',
  };
}

export function computeFinanceSettlementReport(
  orders: Order[],
  periodDays = 30
): FinanceSettlementSummary {
  const days = Math.min(365, Math.max(7, periodDays));
  const cutoff = Date.now() - days * 86400000;
  const scoped = orders.filter((o) => new Date(o.createdAt).getTime() >= cutoff);

  let grossSales = 0;
  let promoDiscounts = 0;
  let netOrderValue = 0;
  let gstCollected = 0;
  let shippingRevenue = 0;
  let cancellationsValue = 0;
  let refundsValue = 0;
  let estimatedGatewayFees = 0;
  let estimatedLogisticsCost = 0;
  let estimatedCogs = 0;
  let netSettlementEstimate = 0;

  const rows: FinanceSettlementRow[] = scoped.map((o) => {
    grossSales += o.subtotal;
    promoDiscounts += o.promoDiscount;

    if (o.status === 'Cancelled') {
      cancellationsValue += o.grandTotal;
      return {
        orderId: o.id,
        createdAt: o.createdAt,
        customerName: o.customer.fullName,
        warehouse: o.warehouse,
        paymentMethod: o.paymentMethod,
        status: o.status,
        grossTotal: o.grandTotal,
        promoDiscount: o.promoDiscount,
        gstIncluded: 0,
        shippingFee: 0,
        estimatedGatewayFee: 0,
        estimatedLogisticsCost: 0,
        netSettlement: 0,
        settlementStatus: 'No Settlement (Cancelled)',
      };
    }

    if (o.status === 'Refunded') {
      refundsValue += o.grandTotal;
      return {
        orderId: o.id,
        createdAt: o.createdAt,
        customerName: o.customer.fullName,
        warehouse: o.warehouse,
        paymentMethod: o.paymentMethod,
        status: o.status,
        grossTotal: o.grandTotal,
        promoDiscount: o.promoDiscount,
        gstIncluded: o.gstIncluded,
        shippingFee: o.shippingFee,
        estimatedGatewayFee: 0,
        estimatedLogisticsCost: DEMO_LOGISTICS_COST_PER_ORDER,
        netSettlement: -DEMO_LOGISTICS_COST_PER_ORDER,
        settlementStatus: 'Refund Adjusted',
      };
    }

    const isCod = o.paymentMethod === 'Cash on Delivery (Mock)';
    const gatewayFee = isCod ? 0 : Math.round(o.grandTotal * DEMO_GATEWAY_FEE_RATE);
    const logisticsCost = DEMO_LOGISTICS_COST_PER_ORDER;
    const settlement = Math.max(0, o.grandTotal - gatewayFee - logisticsCost);

    netOrderValue += o.grandTotal;
    gstCollected += o.gstIncluded;
    shippingRevenue += o.shippingFee;
    estimatedGatewayFees += gatewayFee;
    estimatedLogisticsCost += logisticsCost;
    estimatedCogs += Math.round(o.subtotal * DEMO_COGS_RATIO);
    netSettlementEstimate += settlement;

    return {
      orderId: o.id,
      createdAt: o.createdAt,
      customerName: o.customer.fullName,
      warehouse: o.warehouse,
      paymentMethod: o.paymentMethod,
      status: o.status,
      grossTotal: o.grandTotal,
      promoDiscount: o.promoDiscount,
      gstIncluded: o.gstIncluded,
      shippingFee: o.shippingFee,
      estimatedGatewayFee: gatewayFee,
      estimatedLogisticsCost: logisticsCost,
      netSettlement: settlement,
      settlementStatus: isCod ? 'COD Pending' : 'Estimated (Unsettled)',
    };
  });

  return {
    periodDays: days,
    grossSales,
    promoDiscounts,
    netOrderValue,
    gstCollected: Math.round(gstCollected * 100) / 100,
    shippingRevenue,
    cancellationsValue,
    refundsValue,
    estimatedGatewayFees,
    estimatedLogisticsCost,
    estimatedCogs,
    estimatedNetProfit: netSettlementEstimate - estimatedCogs,
    netSettlementEstimate,
    rows,
    demoNote:
      'Demo settlement report (no live bank payout or Razorpay settlement connected). Estimates deduct illustrative 2% prepaid fee, ₹65 courier charge, and 58% COGS.',
  };
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateSitemapXml(
  config: WebsiteConfig,
  products: Product[]
): string {
  const base = config.canonicalBaseUrl.replace(/\/+$/, '');
  const staticPaths = [
    '/',
    '/catalogue',
    '/guides',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/shipping',
    '/returns',
  ];
  const activeProductPaths = products
    .filter((p) => p.status === 'active')
    .map((p) => `/product/${encodeURIComponent(p.slug)}`);

  const allUrls = [...staticPaths, ...activeProductPaths];
  const lastMod = (config.updatedAt || new Date().toISOString()).slice(0, 10);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...allUrls.map(
      (p) =>
        `  <url><loc>${escapeXml(`${base}${p}`)}</loc><lastmod>${escapeXml(
          lastMod
        )}</lastmod><changefreq>weekly</changefreq></url>`
    ),
    '</urlset>',
  ].join('\n');
}

export function generateRobotsTxt(config: WebsiteConfig): string {
  const base = config.canonicalBaseUrl.replace(/\/+$/, '');
  if (!config.robotsIndexable) {
    return ['User-agent: *', 'Disallow: /'].join('\n');
  }
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    config.sitemapEnabled ? `Sitemap: ${base}/sitemap.xml` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Dependency-free RFC-4180 CSV parser converting uploaded catalog CSV into raw rows
 * for the existing two-step staged import preview & SHA-256 digest commit pipeline.
 */
export function parseCsvToCatalogRows(csvText: string): Record<string, unknown>[] {
  const trimmed = csvText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('CSV input is empty.');
  }

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (inQuotes) {
      throw new Error('Malformed CSV: unclosed quote detected.');
    }
    out.push(current.trim());
    return out;
  };

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one product row.');
  }
  if (lines.length > 201) {
    throw new Error('CSV exceeds the maximum of 200 rows per staged import batch.');
  }

  const headers = parseLine(lines[0]);
  const numericFields = new Set(['mrp', 'sellingPrice', 'gstRate', 'weightKg']);
  const ignoredExportFields = new Set(['noidaStock', 'bangaloreStock']);

  return lines.slice(1).map((line) => {
    const values = parseLine(line);
    const row: Record<string, unknown> = {};
    headers.forEach((rawHeader, idx) => {
      const header = rawHeader.trim();
      if (!header || ignoredExportFields.has(header)) return;
      const rawVal = (values[idx] ?? '').trim();
      if (rawVal === '') return;
      if (numericFields.has(header)) {
        const num = Number(rawVal);
        row[header] = Number.isFinite(num) ? num : rawVal;
      } else {
        row[header] = rawVal;
      }
    });
    return row;
  });
}
