export type BrandName = 'Manogyam' | 'Quick Fit';

export type ProductCategory =
  | 'Sports'
  | 'Fitness'
  | 'Needs category review'
  | 'Fitness Accessories'
  | 'Sports Goods'
  | 'Home & Kitchen';

export type RetailUnitType = 'piece' | 'set';

export type WarehouseId = 'noida' | 'bangalore';

export type UserRole = 'customer' | 'admin' | 'warehouse_staff';

export type LocationScope = WarehouseId | 'all';

export type StorageMode = 'POSTGRESQL' | 'SYNTHETIC_DEMO';

export interface ProductImageRef {
  sourceUrl: string;
  localAsset: string;
}

export interface WarehouseStock {
  noida: number;
  bangalore: number;
  reservedNoida: number;
  reservedBangalore: number;
  reorderThreshold: number;
  stockVersion?: number;
}

export interface ProductVariant {
  id: string;
  sku: string;
  label: string;
  attribute: string;
  unitType: RetailUnitType;
  colorHex?: string;
  mrp: number;
  sellingPrice: number;
  gstRate: 12 | 18;
  weightKg?: number;
  stock: WarehouseStock;
}

export type ArtworkKind = 'jump-rope' | 'cast-iron-skillet';

export interface ProductGuideFaq {
  question: string;
  answer: string;
}

export interface ProductGuide {
  summary: string;
  howToUseSteps: string[];
  assemblySteps: string[];
  careAndMaintenance: string[];
  safetyNotes: string[];
  faqs: ProductGuideFaq[];
  approvedVideoUrl?: string;
  videoTitle?: string;
  isDemoGuide: boolean;
  updatedAt?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand: BrandName;
  category: ProductCategory;
  unitType: RetailUnitType;
  shortDescription: string;
  description: string;
  image?: string;
  images?: ProductImageRef[];
  artworkKind?: ArtworkKind;
  featured: boolean;
  rating?: number;
  reviewCount: number;
  hsnCode: string;
  warranty?: string;
  highlights: string[];
  specs: { label: string; value: string }[];
  variants: ProductVariant[];
  status: 'active' | 'draft';
  guide?: ProductGuide;
  // Optional metadata for verified public catalogue imports
  collections?: string[];
  sourceProductType?: string;
  availabilityLabel?: string;
  stockVerified?: boolean;
  priceStatus?: string;
  needsOwnerReview?: boolean;
  reviewReasons?: string[];
  color?: string;
  size?: string;
  material?: string;
  countryOfOrigin?: string;
  idealFor?: string;
  setOf?: string;
  returnExchangeDays?: string;
  sourceBrandBlank?: boolean;
  isPublicImport?: boolean;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  type: 'percent' | 'flat';
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
  active: boolean;
  expiresAt: string;
  usageCount: number;
}

export interface PinCheckResult {
  pin: string;
  valid: boolean;
  serviceable: boolean;
  city: string;
  state: string;
  zone: 'North & Central' | 'East & Northeast' | 'South' | 'West' | 'Unserviceable';
  preferredHub: WarehouseId;
  assignedHub: WarehouseId | null;
  crossHubFallback: boolean;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  estimatedDeliveryLabel: string;
  codEligible: boolean;
  message: string;
}

export interface CustomerAddress {
  fullName: string;
  phone: string;
  email: string;
  line1: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface SavedAddress extends CustomerAddress {
  id: string;
  label: string;
  isDefault: boolean;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  defaultPin: string;
  city: string;
  state: string;
  assignedLocations?: WarehouseId[];
  staffActive?: boolean;
}

export interface WarehouseStaffRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'warehouse_staff';
  assignedLocations: WarehouseId[];
  active: boolean;
  isDemoStaff?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ScopedInventoryItem {
  productId: string;
  productName: string;
  brand: BrandName;
  category: ProductCategory;
  stockVerified: boolean;
  availabilityLabel?: string;
  variantId: string;
  sku: string;
  label: string;
  attribute: string;
  unitType: RetailUnitType;
  reorderThreshold: number;
  stockVersion: number;
  hubs: Partial<
    Record<
      WarehouseId,
      {
        onHand: number;
        reserved: number;
        available: number;
      }
    >
  >;
}

export interface ErpWarehouseMapping {
  hub: WarehouseId;
  storeHubCode: string;
  storeHubLabel: string;
  pinCode: string;
  erpLocationCode: string;
  erpLocationLabel: string;
  authority: 'ERP_AUTHORITATIVE';
  strictOneToOne: true;
  lastMockCheckAt: string | null;
  lastSyncStatus: 'DISCONNECTED' | 'MOCK_DRY_RUN_OK';
  notes: string;
}

export interface ErpMappingConfig {
  providerName: string;
  connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
  authoritativeSource: 'ERP';
  mappings: ErpWarehouseMapping[];
  updatedAt: string;
}

export interface ErpDryRunPreview {
  ranAt: string;
  connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
  authoritativeSource: 'ERP';
  liveCallsMade: false;
  hubs: {
    hub: WarehouseId;
    storeHubCode: string;
    erpLocationCode: string;
    totalSkus: number;
    storeUnitsOnHand: number;
    unverifiedSkuCount: number;
    status: string;
  }[];
  note: string;
}

export interface ScopedInventoryResponse {
  selectedLocation: LocationScope;
  allowedLocations: WarehouseId[];
  canViewAll: boolean;
  canTransfer: boolean;
  totalMatchingSkus: number;
  summary: Partial<
    Record<
      WarehouseId,
      {
        totalOnHand: number;
        totalReserved: number;
        totalAvailable: number;
        lowOrZeroSkuCount: number;
      }
    >
  >;
  erpMappings: ErpWarehouseMapping[];
  items: ScopedInventoryItem[];
}

export interface SocialChannelSetting {
  handle: string;
  url: string;
  mode: 'DISCONNECTED' | 'TEST_MODE';
  note: string;
}

export interface SocialChannelsConfig {
  instagram: SocialChannelSetting;
  youtube: SocialChannelSetting;
  updatedAt: string;
}

export type OrderStatus =
  | 'Confirmed'
  | 'Packed'
  | 'Dispatched'
  | 'Delivered'
  | 'Return Requested'
  | 'Return Approved'
  | 'Refunded'
  | 'Cancelled';

export type PaymentMethod =
  | 'Mock UPI (Demo)'
  | 'Mock NetBanking (Demo)'
  | 'Cash on Delivery (Mock)';

export type PaymentStatus =
  | 'Mock Payment Pending Verification'
  | 'COD Scheduled (Mock)'
  | 'Cancelled — No Payment Collected'
  | 'Mock Refund Recorded';

export interface OrderItem {
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  variantLabel: string;
  brand: BrandName;
  unitType: RetailUnitType;
  hsnCode: string;
  quantity: number;
  mrp: number;
  unitPrice: number;
  gstRate: 12 | 18;
  image?: string;
  artworkKind?: ArtworkKind;
}

export interface ReturnRequest {
  id: string;
  requestedAt: string;
  reason: string;
  resolution: 'Mock Refund Adjustment' | 'Replacement Dispatch (Mock)';
  notes: string;
  status: 'Requested' | 'Approved' | 'Refunded';
}

export interface Order {
  id: string;
  createdAt: string;
  customerId: string;
  customer: CustomerAddress;
  items: OrderItem[];
  warehouse: WarehouseId;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal: number;
  promoCode?: string;
  promoDiscount: number;
  shippingFee: number;
  gstIncluded: number;
  grandTotal: number;
  trackingNumber: string;
  trackingStatus: string;
  stockDeductedAt?: string | null;
  stockRestoredAt?: string | null;
  unverifiedStockMock?: boolean;
  returnRequest?: ReturnRequest;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RuntimeStatus {
  mode: StorageMode;
  syntheticSeeded: boolean;
  mockIntegrationsOnly: boolean;
  adminConfigured: boolean;
  migrationsApplied: string[];
}

export type AppView =
  | 'home'
  | 'catalogue'
  | 'guides'
  | 'product'
  | 'account'
  | 'admin'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'shipping'
  | 'returns';

export interface StoreToast {
  id: string;
  title: string;
  detail?: string;
  tone?: 'default' | 'success' | 'warning';
}

// ==================== SELLER / ADMIN PANEL TYPES ====================

export type CustomerSegment =
  | 'registered'
  | 'purchased'
  | 'abandoned'
  | 'blocked';

export interface CustomerCartItemPreview {
  productId: string;
  variantId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  defaultPin: string;
  city: string;
  state: string;
  createdAt: string;
  orderCount: number;
  completedOrderCount: number;
  totalSpent: number;
  lastOrderAt?: string | null;
  lastOrderStatus?: OrderStatus | null;
  abandonedCartItems: CustomerCartItemPreview[];
  abandonedCartValue: number;
  isBlocked: boolean;
  blockedReason?: string | null;
  blockedAt?: string | null;
  blockedBy?: string | null;
}

export interface FirstOrderSubscriber {
  id: string;
  contact: string;
  channel: 'email' | 'phone';
  promoCode: string;
  source: string;
  createdAt: string;
}

export interface SeoRedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  active: boolean;
}

export interface WebsiteConfig {
  brandDisplayName: string;
  logoUrl: string;
  announcementMessages: string[];
  heroHeadline: string;
  heroSubheadline: string;
  firstOrderPopupEnabled: boolean;
  firstOrderDiscountPercent: number;
  firstOrderPromoCode: string;
  firstOrderHeadline: string;
  firstOrderSubtext: string;
  seoSiteTitle: string;
  seoMetaDescription: string;
  canonicalBaseUrl: string;
  robotsIndexable: boolean;
  sitemapEnabled: boolean;
  ogImageUrl: string;
  redirects: SeoRedirectRule[];
  updatedAt: string;
}

export type PublicWebsiteConfig = Pick<
  WebsiteConfig,
  | 'brandDisplayName'
  | 'logoUrl'
  | 'announcementMessages'
  | 'heroHeadline'
  | 'heroSubheadline'
  | 'firstOrderPopupEnabled'
  | 'firstOrderDiscountPercent'
  | 'firstOrderPromoCode'
  | 'firstOrderHeadline'
  | 'firstOrderSubtext'
  | 'seoSiteTitle'
  | 'seoMetaDescription'
  | 'canonicalBaseUrl'
  | 'ogImageUrl'
> & {
  instagramUrl?: string;
  instagramHandle?: string;
  youtubeUrl?: string;
  youtubeHandle?: string;
};

export interface MetaCampaignRecord {
  id: string;
  name: string;
  objective: 'Sales (Catalogue)' | 'Traffic' | 'Retargeting' | 'Advantage+ Shopping';
  status: 'Paused (Demo)' | 'Draft' | 'Test Only';
  dailyBudgetInr: number;
  spendInr: number;
  impressions: number;
  clicks: number;
  purchases: number;
  revenueInr: number;
  roas: number;
  cpaInr: number;
  isDemo: boolean;
}

export interface MarketingConfig {
  metaBusinessId: string;
  metaAdAccountId: string;
  metaCatalogId: string;
  metaPixelId: string;
  testEventCode: string;
  catalogFeedEnabled: boolean;
  autoSyncEnabled: boolean;
  connectionMode: 'DISCONNECTED' | 'TEST_MODE';
  campaigns: MetaCampaignRecord[];
  isDemo: boolean;
  updatedAt: string;
}

export interface IntegrationStatusCard {
  id: 'razorpay' | 'whatsapp_otp' | 'meta_ads' | 'erp_ecom528' | 'instagram' | 'youtube';
  name: string;
  category: string;
  mode: 'DISCONNECTED' | 'TEST_MODE';
  description: string;
  publicLink?: string;
  publicHandle?: string;
  envFlags: { key: string; configured: boolean }[];
  checklist: string[];
  lastActivityLabel: string;
}

export interface SalesTimeSeriesPoint {
  dateKey: string;
  label: string;
  sales: number;
  estimatedProfit: number;
  orders: number;
}

export interface AdminAnalyticsSummary {
  periodDays: number;
  grossSales: number;
  netSales: number;
  estimatedCogs: number;
  estimatedGrossProfit: number;
  estimatedMarginPercent: number;
  totalOrders: number;
  averageOrderValue: number;
  pendingDispatchCount: number;
  deliveredCount: number;
  openReturnsCount: number;
  cancelledCount: number;
  registeredCustomers: number;
  purchasedCustomers: number;
  abandonedCartCount: number;
  abandonedCartValue: number;
  blockedCustomersCount: number;
  firstOrderSignupsCount: number;
  noidaUnits: number;
  bangaloreUnits: number;
  lowStockSkuCount: number;
  timeSeries: SalesTimeSeriesPoint[];
  hubBreakdown: { hub: WarehouseId; label: string; orders: number; revenue: number; units: number }[];
  categoryBreakdown: { category: ProductCategory; revenue: number; unitsSold: number }[];
  paymentBreakdown: { method: PaymentMethod; orders: number; amount: number }[];
  demoNote: string;
}

export interface FinanceSettlementRow {
  orderId: string;
  createdAt: string;
  customerName: string;
  warehouse: WarehouseId;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  grossTotal: number;
  promoDiscount: number;
  gstIncluded: number;
  shippingFee: number;
  estimatedGatewayFee: number;
  estimatedLogisticsCost: number;
  netSettlement: number;
  settlementStatus: 'Estimated (Unsettled)' | 'Refund Adjusted' | 'No Settlement (Cancelled)' | 'COD Pending';
}

export interface FinanceSettlementSummary {
  periodDays: number;
  grossSales: number;
  promoDiscounts: number;
  netOrderValue: number;
  gstCollected: number;
  shippingRevenue: number;
  cancellationsValue: number;
  refundsValue: number;
  estimatedGatewayFees: number;
  estimatedLogisticsCost: number;
  estimatedCogs: number;
  estimatedNetProfit: number;
  netSettlementEstimate: number;
  rows: FinanceSettlementRow[];
  demoNote: string;
}

