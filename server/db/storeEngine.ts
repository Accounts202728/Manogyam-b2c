import crypto from 'crypto';
import { Pool } from 'pg';
import {
  AdminAnalyticsSummary,
  AdminCustomerRecord,
  AuditLogEntry,
  AuthUser,
  CartItem,
  CustomerAddress,
  CustomerCartItemPreview,
  ErpDryRunPreview,
  ErpMappingConfig,
  FinanceSettlementSummary,
  FirstOrderSubscriber,
  IntegrationStatusCard,
  LocationScope,
  MarketingConfig,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductGuide,
  ProductVariant,
  PromoCode,
  PublicWebsiteConfig,
  ReturnRequest,
  RuntimeStatus,
  SavedAddress,
  ScopedInventoryItem,
  ScopedInventoryResponse,
  SocialChannelsConfig,
  StorageMode,
  UserRole,
  WarehouseId,
  WarehouseStaffRecord,
  WebsiteConfig,
} from '../../src/types/store';
import {
  checkPinCodeServiceability,
  getAvailableStock,
} from '../../src/utils/commerce';
import {
  burnDummyPasswordCheckAsync,
  computeCredentialFingerprint,
  constantTimeStringEquals,
  generateSessionToken,
  hashPasswordAsync,
  hashPasswordSyncForSeed,
  hashSessionToken,
  verifyPasswordAsync,
} from '../security/crypto';
import {
  BoundedMemoryRateLimitStore,
  PostgresRateLimitStore,
  RateLimitStore,
} from '../security/rateLimit';
import type { AdminProductMetadataUpdate } from '../security/validation';
import {
  buildExistingSkuMap,
  CatalogImportCommitResult,
  CatalogImportPreviewResult,
  evaluateCatalogImport,
  ExistingSkuSnapshot,
} from './catalogImport';
import {
  aggregateCartItemsDeterministic,
  computeCheckoutRequestHash,
  computeQuoteFromResolvedLines,
} from './checkoutHelpers';
import { loadMigrationFiles, runPostgresMigrations } from './migrate';
import {
  ProvisionAdminInput,
  ProvisionAdminResult,
  provisionPostgresAdminAccount,
} from './provisionAdmin';
import {
  buildPilotOrdersForPublicCatalogue,
  PUBLIC_CATALOGUE_PRODUCTS,
} from './publicCatalogue';
import {
  buildSyntheticSellerPilotData,
  SYNTHETIC_PRODUCTS,
  SYNTHETIC_PROMOS,
} from './syntheticSeed';
import {
  buildIntegrationStatuses,
  computeFinanceSettlementReport,
  computeSellerAnalytics,
  createDefaultErpMappingConfig,
  createDefaultMarketingConfig,
  createDefaultSocialChannelsConfig,
  createDefaultWebsiteConfig,
  toPublicWebsiteConfig,
} from './sellerHelpers';

export class DomainError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function resolveMetadataVariantTargets<T extends { id: string; sku: string }>(
  existingVariants: T[],
  patchVariants: AdminProductMetadataUpdate['variants']
): Map<string, AdminProductMetadataUpdate['variants'][number]> {
  const byId = new Map<string, T>();
  const bySku = new Map<string, T>();
  for (const ev of existingVariants) {
    byId.set(ev.id, ev);
    bySku.set(ev.sku.toUpperCase(), ev);
  }
  const updatesByVariantId = new Map<
    string,
    AdminProductMetadataUpdate['variants'][number]
  >();
  for (const pv of patchVariants) {
    let target: T | undefined;
    if (pv.id) {
      target = byId.get(pv.id);
      if (!target) {
        throw new DomainError(
          404,
          'VARIANT_NOT_FOUND',
          `Variant "${pv.id}" does not belong to this product.`
        );
      }
    } else {
      target =
        bySku.get(pv.sku.toUpperCase()) ??
        (existingVariants.length === 1 && patchVariants.length === 1
          ? existingVariants[0]
          : undefined);
      if (!target) {
        throw new DomainError(
          404,
          'VARIANT_NOT_FOUND',
          `Variant id is required to update SKU "${pv.sku}".`
        );
      }
    }
    if (updatesByVariantId.has(target.id)) {
      throw new DomainError(
        400,
        'DUPLICATE_VARIANT_IN_PAYLOAD',
        `Variant "${target.id}" appears multiple times in the update payload.`
      );
    }
    updatesByVariantId.set(target.id, pv);
  }
  return updatesByVariantId;
}

export interface ServerQuote {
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

export interface CheckoutInput {
  items: CartItem[];
  address: CustomerAddress;
  paymentMethod: PaymentMethod;
  promoCode?: string;
  idempotencyKey: string;
}

export interface CheckoutResult {
  order: Order;
  replayed: boolean;
}

export interface StoreEngine {
  readonly mode: StorageMode;
  getRuntimeStatus(): RuntimeStatus;
  getRateLimitStore(): RateLimitStore;

  // Auth, provisioning & sessions
  registerCustomer(input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    defaultPin: string;
    city: string;
    state: string;
  }): Promise<{ user: AuthUser; token: string }>;
  login(
    email: string,
    password: string,
    options?: { requiredRole?: UserRole; allowedRoles?: UserRole[] }
  ): Promise<{ user: AuthUser; token: string }>;
  provisionAdminAccount(input: ProvisionAdminInput): Promise<ProvisionAdminResult>;
  rotateUserCredentials(userId: string, newPassword: string): Promise<{ sessionVersion: number; revokedSessions: number }>;
  changeUserRoleTransactional(userId: string, nextRole: UserRole): Promise<{ sessionVersion: number; revokedSessions: number }>;
  verifySession(token: string): Promise<AuthUser | null>;
  logout(token: string): Promise<void>;

  // Public & admin catalog
  listProducts(includeDrafts?: boolean): Promise<Product[]>;
  getProduct(productId: string, includeDrafts?: boolean): Promise<Product | null>;
  listPromos(activeOnly?: boolean): Promise<PromoCode[]>;

  // Customer cart, wishlist & saved addresses
  getCart(userId: string): Promise<CartItem[]>;
  setCartItem(userId: string, item: CartItem): Promise<CartItem[]>;
  removeCartItem(userId: string, variantId: string): Promise<CartItem[]>;
  clearCart(userId: string): Promise<void>;
  computeQuote(items: CartItem[], promoCode?: string): Promise<ServerQuote>;

  getWishlist(userId: string): Promise<string[]>;
  toggleWishlist(userId: string, productId: string): Promise<string[]>;

  listAddresses(userId: string): Promise<SavedAddress[]>;
  createAddress(
    userId: string,
    input: Omit<SavedAddress, 'id' | 'createdAt'>
  ): Promise<SavedAddress>;
  deleteAddress(userId: string, addressId: string): Promise<void>;

  // Orders & returns
  checkoutOrder(user: AuthUser, input: CheckoutInput): Promise<CheckoutResult>;
  listOrdersForCustomer(userId: string): Promise<Order[]>;
  getOrderById(orderId: string, requester: AuthUser): Promise<Order>;
  cancelCustomerOrder(user: AuthUser, orderId: string): Promise<Order>;
  requestOrderReturn(
    user: AuthUser,
    orderId: string,
    payload: {
      reason: string;
      resolution: ReturnRequest['resolution'];
      notes: string;
    }
  ): Promise<Order>;

  // Admin operations (all audited)
  listAllOrders(): Promise<Order[]>;
  createProduct(actor: AuthUser, product: Product): Promise<Product>;
  updateProduct(
    actor: AuthUser,
    productId: string,
    patch: AdminProductMetadataUpdate
  ): Promise<Product>;
  updateProductGuide(
    actor: AuthUser,
    productId: string,
    guide: ProductGuide
  ): Promise<Product>;
  deleteProduct(actor: AuthUser, productId: string): Promise<void>;
  adjustWarehouseStock(
    actor: AuthUser,
    productId: string,
    variantId: string,
    hub: WarehouseId,
    newQty: number,
    expectedStockVersion?: number,
    reason?: string
  ): Promise<Product>;
  transferWarehouseStock(
    actor: AuthUser,
    productId: string,
    variantId: string,
    fromHub: WarehouseId,
    toHub: WarehouseId,
    qty: number
  ): Promise<Product>;
  updateOrderStatusAdmin(
    actor: AuthUser,
    orderId: string,
    status: OrderStatus,
    trackingStatus?: string
  ): Promise<Order>;
  reassignOrderWarehouseAdmin(
    actor: AuthUser,
    orderId: string,
    hub: WarehouseId
  ): Promise<Order>;
  createPromo(
    actor: AuthUser,
    promo: Omit<PromoCode, 'id' | 'usageCount'>
  ): Promise<PromoCode>;
  togglePromo(actor: AuthUser, promoId: string): Promise<PromoCode>;
  deletePromo(actor: AuthUser, promoId: string): Promise<void>;
  previewCatalogImport(
    actor: AuthUser,
    rawRows: unknown,
    allowDuplicateUpdate?: boolean
  ): Promise<CatalogImportPreviewResult>;
  commitCatalogImport(
    actor: AuthUser,
    rawRows: unknown,
    allowDuplicateUpdate: boolean,
    reviewDigest: string
  ): Promise<CatalogImportCommitResult>;
  listAuditLogs(limit?: number): Promise<AuditLogEntry[]>;
  recordAudit(
    actor: AuthUser,
    action: string,
    entityType: string,
    entityId: string,
    summary: string,
    metadata?: Record<string, unknown>
  ): Promise<void>;
  resetSyntheticDemo(actor: AuthUser): Promise<void>;

  // Seller / Admin Panel: CRM, blocklist, analytics, finance, website/SEO, marketing, integrations
  getPublicWebsiteConfig(): Promise<PublicWebsiteConfig>;
  getWebsiteConfig(): Promise<WebsiteConfig>;
  updateWebsiteConfig(
    actor: AuthUser,
    config: Omit<WebsiteConfig, 'updatedAt'>
  ): Promise<WebsiteConfig>;
  getMarketingConfig(): Promise<MarketingConfig>;
  updateMarketingConfig(
    actor: AuthUser,
    config: Omit<MarketingConfig, 'updatedAt' | 'isDemo'>
  ): Promise<MarketingConfig>;
  getIntegrationStatuses(): Promise<IntegrationStatusCard[]>;
  getAdminAnalytics(periodDays?: number): Promise<AdminAnalyticsSummary>;
  getFinanceSettlementReport(periodDays?: number): Promise<FinanceSettlementSummary>;
  listAdminCustomers(): Promise<AdminCustomerRecord[]>;
  blockCustomer(
    actor: AuthUser,
    customerId: string,
    reason: string
  ): Promise<AdminCustomerRecord>;
  unblockCustomer(actor: AuthUser, customerId: string): Promise<AdminCustomerRecord>;
  updateOrderTrackingAdmin(
    actor: AuthUser,
    orderId: string,
    trackingNumber: string,
    trackingStatus: string
  ): Promise<Order>;
  recordFirstOrderSignup(
    contact: string,
    source?: string
  ): Promise<{ subscriber: FirstOrderSubscriber; promoCode: string; discountPercent: number; alreadyRegistered: boolean }>;
  listFirstOrderSignups(): Promise<FirstOrderSubscriber[]>;

  // Location-scoped warehouse staff RBAC, ERP 1:1 mapping & social channels
  listWarehouseStaff(): Promise<WarehouseStaffRecord[]>;
  createWarehouseStaff(
    actor: AuthUser,
    input: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      assignedLocations: WarehouseId[];
      active: boolean;
    }
  ): Promise<WarehouseStaffRecord>;
  updateWarehouseStaff(
    actor: AuthUser,
    staffId: string,
    patch: {
      fullName?: string;
      phone?: string;
      assignedLocations?: WarehouseId[];
      active?: boolean;
      newPassword?: string;
    }
  ): Promise<{ staff: WarehouseStaffRecord; revokedSessions: number }>;
  deleteWarehouseStaff(actor: AuthUser, staffId: string): Promise<void>;
  getScopedInventory(
    actor: AuthUser,
    requestedLocation?: LocationScope,
    search?: string,
    filter?: 'all' | 'low-stock'
  ): Promise<ScopedInventoryResponse>;
  listInventoryAuditLogs(
    actor: AuthUser,
    requestedLocation?: LocationScope,
    limit?: number
  ): Promise<AuditLogEntry[]>;
  getErpMappingConfig(): Promise<ErpMappingConfig>;
  updateErpMappingConfig(
    actor: AuthUser,
    patch: {
      providerName: string;
      connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
      mappings: {
        hub: WarehouseId;
        erpLocationCode: string;
        erpLocationLabel: string;
        notes: string;
      }[];
    }
  ): Promise<ErpMappingConfig>;
  runErpDryRunPreview(actor: AuthUser): Promise<ErpDryRunPreview>;
  getSocialChannelsConfig(): Promise<SocialChannelsConfig>;
  updateSocialChannelsConfig(
    actor: AuthUser,
    config: Omit<SocialChannelsConfig, 'updatedAt'>
  ): Promise<SocialChannelsConfig>;
  close(): Promise<void>;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function getEnvAdminCredentials(): { email: string; password: string } | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}

function evaluatePricingAndPromo(
  products: Product[],
  promos: PromoCode[],
  items: CartItem[],
  promoCode?: string
): {
  quote: ServerQuote;
  resolvedLines: {
    product: Product;
    variant: ProductVariant;
    quantity: number;
  }[];
} {
  const aggregated = aggregateCartItemsDeterministic(items);
  if (!aggregated.ok) {
    throw new DomainError(
      aggregated.error.status,
      aggregated.error.code,
      aggregated.error.message
    );
  }

  const resolvedLines: {
    product: Product;
    variant: ProductVariant;
    quantity: number;
  }[] = [];

  for (const item of aggregated.items) {
    const product = products.find(
      (p) => p.id === item.productId && p.status === 'active'
    );
    if (!product) {
      throw new DomainError(
        404,
        'PRODUCT_NOT_FOUND',
        `Product ${item.productId} is unavailable.`
      );
    }
    const variant = product.variants.find((v) => v.id === item.variantId);
    if (!variant) {
      throw new DomainError(
        404,
        'VARIANT_NOT_FOUND',
        `Variant ${item.variantId} is unavailable.`
      );
    }
    resolvedLines.push({ product, variant, quantity: item.quantity });
  }

  const cleanCode = (promoCode ?? '').trim().toUpperCase();
  const foundPromo = cleanCode
    ? promos.find((p) => p.code.toUpperCase() === cleanCode) ?? null
    : null;

  const quote = computeQuoteFromResolvedLines(
    resolvedLines.map((line) => ({
      sellingPrice: line.variant.sellingPrice,
      mrp: line.variant.mrp,
      gstRate: line.variant.gstRate,
      quantity: line.quantity,
    })),
    foundPromo,
    promoCode
  );

  return {
    quote,
    resolvedLines,
  };
}

function resolveCancelledPaymentStatus(current: string): Order['paymentStatus'] {
  if (
    current === 'Mock Payment Pending Verification' ||
    current === 'COD Scheduled (Mock)' ||
    current === 'Cancelled — No Payment Collected'
  ) {
    return 'Cancelled — No Payment Collected';
  }
  return current as Order['paymentStatus'];
}

function defaultTrackingMessage(status: OrderStatus, hub: WarehouseId): string {
  const hubName = hub === 'noida' ? 'Dadri / UP Hub (203207)' : 'Malur / Bengaluru Hub (563130)';
  switch (status) {
    case 'Confirmed':
      return `Allocated to ${hubName} — Not Yet Dispatched (Mock)`;
    case 'Packed':
      return `Packed & QC Checked at ${hubName} — Not Yet Dispatched (Mock)`;
    case 'Dispatched':
      return `Simulated dispatch from ${hubName} via Mock Courier`;
    case 'Delivered':
      return `Delivered to Customer PIN (Mock Simulation)`;
    case 'Return Requested':
      return `Return Pickup Requested (Mock)`;
    case 'Return Approved':
      return `Return Approved & Mock Stock Restored to ${hubName}`;
    case 'Refunded':
      return `Mock Refund Adjustment Recorded`;
    case 'Cancelled':
      return `Order Cancelled (No Dispatch) — Mock Stock Restored to ${hubName}`;
  }
}

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  fullName: string;
  phone: string;
  role: UserRole;
  sessionVersion: number;
  credentialFingerprint?: string;
  defaultPin: string;
  city: string;
  state: string;
  createdAt?: string;
  updatedAt?: string;
  blockedAt?: string | null;
  blockedReason?: string | null;
  blockedBy?: string | null;
  assignedLocations?: WarehouseId[];
  staffActive?: boolean;
  isDemoStaff?: boolean;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  role: UserRole;
  sessionVersion: number;
  expiresAt: number;
}

class AsyncMutex {
  private chain: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    const previous = this.chain;
    let release!: () => void;
    this.chain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export class SyntheticDemoStoreEngine implements StoreEngine {
  readonly mode: StorageMode = 'SYNTHETIC_DEMO';
  private readonly seeded: boolean;
  private readonly mutex = new AsyncMutex();
  private readonly rateLimitStore = new BoundedMemoryRateLimitStore(5000);

  private users = new Map<string, StoredUser>();
  private sessions = new Map<string, StoredSession>();
  private products: Product[] = [];
  private promos: PromoCode[] = [];
  private carts = new Map<string, CartItem[]>();
  private wishlists = new Map<string, Set<string>>();
  private addresses = new Map<string, SavedAddress[]>();
  private orders: Order[] = [];
  private idempotency = new Map<
    string,
    { orderId: string; requestHash: string | null }
  >(); // `${userId}:${key}` -> { orderId, requestHash }
  private auditLogs: AuditLogEntry[] = [];
  private orderCounter = 1060;
  private websiteConfig: WebsiteConfig = createDefaultWebsiteConfig();
  private marketingConfig: MarketingConfig = createDefaultMarketingConfig();
  private erpMappingConfig: ErpMappingConfig = createDefaultErpMappingConfig();
  private socialChannelsConfig: SocialChannelsConfig = createDefaultSocialChannelsConfig();
  private firstOrderSubscribers: FirstOrderSubscriber[] = [];

  private readonly seedMode: 'public-106' | 'legacy-v1-fixture';

  constructor(options: {
    seed: boolean;
    snapshot?: string;
    seedMode?: 'public-106' | 'legacy-v1-fixture';
  }) {
    this.seeded = options.seed;
    this.seedMode = options.seedMode ?? 'public-106';
    if (options.snapshot) {
      this.restoreFromSnapshot(options.snapshot);
    } else {
      this.initializeState(options.seed);
    }
  }

  getRateLimitStore(): RateLimitStore {
    return this.rateLimitStore;
  }

  /**
   * Serializes the current synthetic store state (including users, sessions, orders,
   * stock, and idempotency fingerprints) so restart-recovery tests can verify stable
   * idempotent replay across fresh engine instances.
   */
  exportSnapshot(): string {
    return JSON.stringify({
      users: Array.from(this.users.entries()),
      sessions: Array.from(this.sessions.entries()),
      products: this.products,
      promos: this.promos,
      carts: Array.from(this.carts.entries()),
      wishlists: Array.from(this.wishlists.entries()).map(([k, v]) => [
        k,
        Array.from(v),
      ]),
      addresses: Array.from(this.addresses.entries()),
      orders: this.orders,
      idempotency: Array.from(this.idempotency.entries()),
      auditLogs: this.auditLogs,
      orderCounter: this.orderCounter,
    });
  }

  private restoreFromSnapshot(raw: string) {
    const parsed = JSON.parse(raw) as {
      users: [string, StoredUser][];
      sessions: [string, StoredSession][];
      products: Product[];
      promos: PromoCode[];
      carts: [string, CartItem[]][];
      wishlists: [string, string[]][];
      addresses: [string, SavedAddress[]][];
      orders: Order[];
      idempotency: [string, { orderId: string; requestHash: string | null }][];
      auditLogs: AuditLogEntry[];
      orderCounter: number;
    };
    this.users = new Map(parsed.users);
    this.sessions = new Map(parsed.sessions);
    this.products = deepClone(parsed.products);
    this.promos = deepClone(parsed.promos);
    this.carts = new Map(parsed.carts);
    this.wishlists = new Map(
      parsed.wishlists.map(([k, v]) => [k, new Set<string>(v)])
    );
    this.addresses = new Map(parsed.addresses);
    this.orders = deepClone(parsed.orders);
    this.idempotency = new Map(parsed.idempotency);
    this.auditLogs = deepClone(parsed.auditLogs);
    this.orderCounter = parsed.orderCounter;
  }

  /**
   * Simulates a pre-migration-004 idempotency record lacking a canonical request_hash
   * for regression testing of safe-migration conflict behavior.
   */
  seedLegacyIdempotencyRecordWithoutHash(
    userId: string,
    idempotencyKey: string,
    orderId: string
  ): void {
    this.idempotency.set(`${userId}:${idempotencyKey}`, {
      orderId,
      requestHash: null,
    });
  }

  private initializeState(seed: boolean) {
    const sourceProducts =
      this.seedMode === 'legacy-v1-fixture'
        ? SYNTHETIC_PRODUCTS
        : PUBLIC_CATALOGUE_PRODUCTS;
    this.products = seed
      ? deepClone(sourceProducts).map((p) => ({
          ...p,
          variants: p.variants.map((v) => ({
            ...v,
            stock: { ...v.stock, stockVersion: v.stock.stockVersion ?? 1 },
          })),
        }))
      : [];
    this.promos = seed ? deepClone(SYNTHETIC_PROMOS) : [];
    this.orders = [];
    this.idempotency.clear();
    this.auditLogs = [];
    this.orderCounter = 1060;
    this.websiteConfig = createDefaultWebsiteConfig();
    this.marketingConfig = createDefaultMarketingConfig();
    this.erpMappingConfig = createDefaultErpMappingConfig();
    this.socialChannelsConfig = createDefaultSocialChannelsConfig();
    this.firstOrderSubscribers = [];

    if (seed) {
      const demoEmail = 'priya.demo@manogyam.local';
      if (!Array.from(this.users.values()).some((u) => u.email === demoEmail)) {
        const seedPass =
          process.env.DEMO_CUSTOMER_PASSWORD || crypto.randomBytes(16).toString('hex');
        const { hash, salt } = hashPasswordSyncForSeed(seedPass);
        const demoId = 'cust-synthetic-01';
        this.users.set(demoId, {
          id: demoId,
          email: demoEmail,
          passwordHash: hash,
          passwordSalt: salt,
          fullName: 'Priya Sharma (Demo)',
          phone: '+91 98110 44210',
          role: 'customer',
          sessionVersion: 1,
          defaultPin: '201301',
          city: 'Noida',
          state: 'Uttar Pradesh',
          createdAt: new Date(Date.now() - 14 * 86400000).toISOString(),
        });
        this.addresses.set(demoId, [
          {
            id: 'addr-synth-01',
            label: 'Home (Noida)',
            fullName: 'Priya Sharma (Demo)',
            phone: '+91 98110 44210',
            email: demoEmail,
            line1: 'Tower B, Flat 1104, Sector 75',
            city: 'Noida',
            state: 'Uttar Pradesh',
            pinCode: '201301',
            isDefault: true,
            createdAt: new Date().toISOString(),
          },
        ]);
        this.orders =
          this.seedMode === 'legacy-v1-fixture'
            ? []
            : buildPilotOrdersForPublicCatalogue(demoId, this.products);
      }

      // Populate fictional customers, abandoned carts, blocked customer & leads (zero private customer/order/cost data)
      const pilot = buildSyntheticSellerPilotData();
      const pilotCartProducts = [
        this.products.find((p) => p.collections?.includes('BEST SELLERS')) ?? this.products[0],
        this.products.find((p) => p.collections?.includes('TOP PRODUCTS')) ?? this.products[1],
        this.products.find((p) => p.collections?.includes('AMAZING DEALS')) ?? this.products[2],
      ].filter(Boolean);

      for (const pc of pilot.customers) {
        if (!Array.from(this.users.values()).some((u) => u.email === pc.email)) {
          const randPass = crypto.randomBytes(16).toString('hex');
          const { hash, salt } = hashPasswordSyncForSeed(randPass);
          this.users.set(pc.id, {
            id: pc.id,
            email: pc.email,
            passwordHash: hash,
            passwordSalt: salt,
            fullName: pc.fullName,
            phone: pc.phone,
            role: 'customer',
            sessionVersion: 1,
            defaultPin: pc.defaultPin,
            city: pc.city,
            state: pc.state,
            createdAt: pc.createdAt,
            blockedAt: pc.blockedAt ?? null,
            blockedReason: pc.blockedReason ?? null,
            blockedBy: pc.blockedBy ?? null,
          });
          this.addresses.set(pc.id, [
            {
              id: `addr-${pc.id}`,
              label: `Primary (${pc.city})`,
              fullName: pc.fullName,
              phone: pc.phone,
              email: pc.email,
              line1: pc.line1,
              city: pc.city,
              state: pc.state,
              pinCode: pc.defaultPin,
              isDefault: true,
              createdAt: pc.createdAt,
            },
          ]);
          if (pc.abandonedCart?.length && pilotCartProducts.length >= 2) {
            const mapped =
              pc.id === 'cust-synthetic-04'
                ? [
                    {
                      productId: pilotCartProducts[0].id,
                      variantId: pilotCartProducts[0].variants[0].id,
                      quantity: 1,
                    },
                    {
                      productId: pilotCartProducts[1].id,
                      variantId: pilotCartProducts[1].variants[0].id,
                      quantity: 1,
                    },
                  ]
                : [
                    {
                      productId: (pilotCartProducts[2] ?? pilotCartProducts[0]).id,
                      variantId: (pilotCartProducts[2] ?? pilotCartProducts[0]).variants[0].id,
                      quantity: 2,
                    },
                  ];
            this.carts.set(pc.id, mapped);
          }
        }
      }
      this.orders.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      this.firstOrderSubscribers = deepClone(pilot.subscribers);

      // Seed fictional demo warehouse staff records (CSPRNG boot passwords — owner can reset password in Staff Access)
      const demoStaffSeeds: {
        id: string;
        email: string;
        fullName: string;
        phone: string;
        assignedLocations: WarehouseId[];
        defaultPin: string;
        city: string;
        state: string;
      }[] = [
        {
          id: 'staff-demo-noida',
          email: 'noida.staff.demo@manogyam.local',
          fullName: 'Amit Verma (Noida Staff Demo)',
          phone: '+91 9780408888',
          assignedLocations: ['noida'],
          defaultPin: '203207',
          city: 'Dadri / Noida',
          state: 'Uttar Pradesh',
        },
        {
          id: 'staff-demo-bangalore',
          email: 'blr.staff.demo@manogyam.local',
          fullName: 'Kavya Nair (Bangalore Staff Demo)',
          phone: '+91 9780048888',
          assignedLocations: ['bangalore'],
          defaultPin: '563130',
          city: 'Malur / Bengaluru',
          state: 'Karnataka',
        },
      ];
      for (const s of demoStaffSeeds) {
        if (!Array.from(this.users.values()).some((u) => u.email === s.email)) {
          const { hash, salt } = hashPasswordSyncForSeed(
            crypto.randomBytes(16).toString('hex')
          );
          this.users.set(s.id, {
            id: s.id,
            email: s.email,
            passwordHash: hash,
            passwordSalt: salt,
            fullName: s.fullName,
            phone: s.phone,
            role: 'warehouse_staff',
            sessionVersion: 1,
            defaultPin: s.defaultPin,
            city: s.city,
            state: s.state,
            assignedLocations: s.assignedLocations,
            staffActive: true,
            isDemoStaff: true,
            createdAt: new Date(Date.now() - 10 * 86400000).toISOString(),
          });
        }
      }
    }
  }

  private toAuthUser(u: StoredUser): AuthUser {
    return {
      id: u.id,
      name: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      defaultPin: u.defaultPin,
      city: u.city,
      state: u.state,
      ...(u.role === 'warehouse_staff'
        ? {
            assignedLocations: deepClone(u.assignedLocations ?? []),
            staffActive: u.staffActive !== false,
          }
        : {}),
    };
  }

  private toStaffRecord(u: StoredUser): WarehouseStaffRecord {
    return {
      id: u.id,
      name: u.fullName,
      email: u.email,
      phone: u.phone,
      role: 'warehouse_staff',
      assignedLocations: deepClone(u.assignedLocations ?? []),
      active: u.staffActive !== false,
      isDemoStaff: Boolean(u.isDemoStaff),
      createdAt: u.createdAt ?? new Date().toISOString(),
      updatedAt: u.updatedAt,
    };
  }

  private revokeAllSessionsForUser(userId: string): number {
    let count = 0;
    for (const [tokenHash, session] of this.sessions.entries()) {
      if (session.userId === userId) {
        this.sessions.delete(tokenHash);
        count += 1;
      }
    }
    return count;
  }

  getRuntimeStatus(): RuntimeStatus {
    const hasProvisionedAdmin = Array.from(this.users.values()).some(
      (u) => u.role === 'admin'
    );
    return {
      mode: this.mode,
      syntheticSeeded: this.seeded,
      mockIntegrationsOnly: true,
      adminConfigured: Boolean(getEnvAdminCredentials()) || hasProvisionedAdmin,
      migrationsApplied: loadMigrationFiles().map((m) => m.version),
    };
  }

  async provisionAdminAccount(
    input: ProvisionAdminInput
  ): Promise<ProvisionAdminResult> {
    const email = input.email.trim().toLowerCase();
    const password = input.password;
    const fullName = (input.fullName ?? 'Manogyam Operations Admin').trim();
    const phone = (input.phone ?? '+91 120 400 0000').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new DomainError(
        400,
        'INVALID_ADMIN_EMAIL',
        'A valid administrator email address is required.'
      );
    }
    if (!password || password.length < 10 || password.length > 128) {
      throw new DomainError(
        400,
        'INVALID_ADMIN_PASSWORD',
        'Administrator password must be between 10 and 128 characters.'
      );
    }

    // Perform async bounded scrypt outside exclusive mutex to avoid blocking concurrent reads/writes
    const { hash, salt } = await hashPasswordAsync(password);
    const fingerprint = computeCredentialFingerprint(email, password);

    return this.mutex.runExclusive(() => {
      const byEmail = Array.from(this.users.values()).find(
        (u) => u.email === email
      );
      const byPrimaryId = this.users.get('admin-primary');

      // CRITICAL: Never promote an existing customer account by email
      if (byEmail && byEmail.role !== 'admin') {
        throw new DomainError(
          409,
          'ADMIN_EMAIL_CONFLICT',
          'Refusing to promote an existing customer account to admin. Provision a dedicated administrator email.'
        );
      }
      if (byPrimaryId && byPrimaryId.role !== 'admin') {
        throw new DomainError(
          409,
          'ADMIN_IDENTITY_MISMATCH',
          'Target admin identity has an unexpected non-admin role.'
        );
      }

      let target: StoredUser;
      let created = false;
      if (byEmail && byEmail.role === 'admin') {
        target = byEmail;
        target.passwordHash = hash;
        target.passwordSalt = salt;
        target.fullName = fullName;
        target.phone = phone;
        target.credentialFingerprint = fingerprint;
        target.sessionVersion += 1;
      } else if (byPrimaryId && byPrimaryId.role === 'admin') {
        target = byPrimaryId;
        target.email = email;
        target.passwordHash = hash;
        target.passwordSalt = salt;
        target.fullName = fullName;
        target.phone = phone;
        target.credentialFingerprint = fingerprint;
        target.sessionVersion += 1;
      } else {
        target = {
          id: 'admin-primary',
          email,
          passwordHash: hash,
          passwordSalt: salt,
          fullName,
          phone,
          role: 'admin',
          sessionVersion: 1,
          credentialFingerprint: fingerprint,
          defaultPin: '201301',
          city: 'Noida',
          state: 'Uttar Pradesh',
        };
        this.users.set(target.id, target);
        created = true;
      }

      const revokedSessions = this.revokeAllSessionsForUser(target.id);
      return {
        id: target.id,
        email: target.email,
        role: 'admin',
        sessionVersion: target.sessionVersion,
        revokedSessions,
        created,
      };
    });
  }

  async rotateUserCredentials(
    userId: string,
    newPassword: string
  ): Promise<{ sessionVersion: number; revokedSessions: number }> {
    const { hash, salt } = await hashPasswordAsync(newPassword);
    return this.mutex.runExclusive(() => {
      const user = this.users.get(userId);
      if (!user) {
        throw new DomainError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.credentialFingerprint = computeCredentialFingerprint(user.email, newPassword);
      user.sessionVersion += 1;
      const revokedSessions = this.revokeAllSessionsForUser(user.id);
      return { sessionVersion: user.sessionVersion, revokedSessions };
    });
  }

  async changeUserRoleTransactional(
    userId: string,
    nextRole: UserRole
  ): Promise<{ sessionVersion: number; revokedSessions: number }> {
    return this.mutex.runExclusive(() => {
      const user = this.users.get(userId);
      if (!user) {
        throw new DomainError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      user.role = nextRole;
      user.sessionVersion += 1;
      const revokedSessions = this.revokeAllSessionsForUser(user.id);
      return { sessionVersion: user.sessionVersion, revokedSessions };
    });
  }

  async registerCustomer(input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    defaultPin: string;
    city: string;
    state: string;
  }): Promise<{ user: AuthUser; token: string }> {
    const email = input.email.trim().toLowerCase();
    // Hash asynchronously with bounded scrypt before entering critical section
    const { hash, salt } = await hashPasswordAsync(input.password);

    return this.mutex.runExclusive(() => {
      const envAdmin = getEnvAdminCredentials();
      const emailTaken =
        (envAdmin && envAdmin.email === email) ||
        Array.from(this.users.values()).some((u) => u.email === email);
      if (emailTaken) {
        // Generic error to avoid enumerating admin vs existing customer accounts
        throw new DomainError(
          409,
          'REGISTRATION_UNAVAILABLE',
          'Unable to complete registration with the provided email.'
        );
      }

      const id = `cust-${crypto.randomBytes(6).toString('hex')}`;
      const stored: StoredUser = {
        id,
        email,
        passwordHash: hash,
        passwordSalt: salt,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        role: 'customer', // Strictly customer on self-registration
        sessionVersion: 1,
        defaultPin: input.defaultPin,
        city: input.city,
        state: input.state,
      };
      this.users.set(id, stored);

      const token = generateSessionToken();
      this.sessions.set(hashSessionToken(token), {
        tokenHash: hashSessionToken(token),
        userId: id,
        role: 'customer',
        sessionVersion: stored.sessionVersion,
        expiresAt: Date.now() + SESSION_TTL_MS,
      });

      return { user: this.toAuthUser(stored), token };
    });
  }

  async login(
    emailRaw: string,
    password: string,
    options: { requiredRole?: UserRole; allowedRoles?: UserRole[] } = {}
  ): Promise<{ user: AuthUser; token: string }> {
    const email = emailRaw.trim().toLowerCase();
    const envAdmin = getEnvAdminCredentials();
    const permittedRoles =
      options.allowedRoles ??
      (options.requiredRole ? [options.requiredRole] : null);

    // Check existing non-env-admin user first: an existing customer or staff email can NEVER be promoted by env config
    const existingByEmail = Array.from(this.users.values()).find(
      (u) => u.email === email
    );

    if (existingByEmail && existingByEmail.role !== 'admin') {
      if (permittedRoles && !permittedRoles.includes(existingByEmail.role)) {
        await burnDummyPasswordCheckAsync(password);
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      const ok = await verifyPasswordAsync(
        password,
        existingByEmail.passwordHash,
        existingByEmail.passwordSalt
      );
      if (!ok) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      return this.mutex.runExclusive(() => {
        const current = this.users.get(existingByEmail.id);
        if (!current || (permittedRoles && !permittedRoles.includes(current.role))) {
          throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }
        if (current.role === 'customer' && current.blockedAt) {
          throw new DomainError(
            403,
            'CUSTOMER_BLOCKED',
            'This account is currently blocked on this store. Contact support for assistance.'
          );
        }
        if (current.role === 'warehouse_staff' && current.staffActive === false) {
          throw new DomainError(
            403,
            'STAFF_DISABLED',
            'This warehouse staff account is deactivated. Contact the store owner.'
          );
        }
        const token = generateSessionToken();
        this.sessions.set(hashSessionToken(token), {
          tokenHash: hashSessionToken(token),
          userId: current.id,
          role: current.role,
          sessionVersion: current.sessionVersion,
          expiresAt: Date.now() + SESSION_TTL_MS,
        });
        return { user: this.toAuthUser(current), token };
      });
    }

    // Scoped env-admin login: strictly isolated to admin-env-primary and ONLY when no customer owns this email
    if (envAdmin && envAdmin.email === email && (!existingByEmail || existingByEmail.id === 'admin-env-primary')) {
      const passwordMatch = constantTimeStringEquals(password, envAdmin.password);
      if (!passwordMatch) {
        await burnDummyPasswordCheckAsync(password);
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      const desiredFingerprint = computeCredentialFingerprint(
        envAdmin.email,
        envAdmin.password
      );
      const existingEnvAdmin = this.users.get('admin-env-primary');
      const needsHash =
        !existingEnvAdmin ||
        existingEnvAdmin.email !== envAdmin.email ||
        existingEnvAdmin.credentialFingerprint !== desiredFingerprint;
      const hashed = needsHash ? await hashPasswordAsync(envAdmin.password) : null;

      return this.mutex.runExclusive(() => {
        // Re-verify inside lock that no customer owns this email
        const conflictingCustomer = Array.from(this.users.values()).find(
          (u) => u.email === envAdmin.email && u.role !== 'admin'
        );
        if (conflictingCustomer) {
          throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }

        const adminId = 'admin-env-primary';
        let adminUser = this.users.get(adminId);
        if (!adminUser) {
          adminUser = {
            id: adminId,
            email: envAdmin.email,
            passwordHash: hashed!.hash,
            passwordSalt: hashed!.salt,
            fullName: 'Manogyam Operations Admin',
            phone: '+91 120 400 0000',
            role: 'admin',
            sessionVersion: 1,
            credentialFingerprint: desiredFingerprint,
            defaultPin: '201301',
            city: 'Noida',
            state: 'Uttar Pradesh',
          };
          this.users.set(adminId, adminUser);
        } else if (
          adminUser.email !== envAdmin.email ||
          adminUser.credentialFingerprint !== desiredFingerprint
        ) {
          // Config rotated: transactionally increment sessionVersion & revoke ALL old sessions
          adminUser.email = envAdmin.email;
          if (hashed) {
            adminUser.passwordHash = hashed.hash;
            adminUser.passwordSalt = hashed.salt;
          }
          adminUser.credentialFingerprint = desiredFingerprint;
          adminUser.sessionVersion += 1;
          this.revokeAllSessionsForUser(adminId);
        }

        const token = generateSessionToken();
        this.sessions.set(hashSessionToken(token), {
          tokenHash: hashSessionToken(token),
          userId: adminUser.id,
          role: 'admin',
          sessionVersion: adminUser.sessionVersion,
          expiresAt: Date.now() + SESSION_TTL_MS,
        });
        return { user: this.toAuthUser(adminUser), token };
      });
    }

    // Standard provisioned admin or non-existent account check
    if (!existingByEmail) {
      await burnDummyPasswordCheckAsync(password);
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const ok = await verifyPasswordAsync(
      password,
      existingByEmail.passwordHash,
      existingByEmail.passwordSalt
    );
    if (!ok || (options.requiredRole && existingByEmail.role !== options.requiredRole)) {
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    return this.mutex.runExclusive(() => {
      const current = this.users.get(existingByEmail.id);
      if (!current || (options.requiredRole && current.role !== options.requiredRole)) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      const token = generateSessionToken();
      this.sessions.set(hashSessionToken(token), {
        tokenHash: hashSessionToken(token),
        userId: current.id,
        role: current.role,
        sessionVersion: current.sessionVersion,
        expiresAt: Date.now() + SESSION_TTL_MS,
      });
      return { user: this.toAuthUser(current), token };
    });
  }

  async verifySession(token: string): Promise<AuthUser | null> {
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const session = this.sessions.get(tokenHash);
    if (!session) return null;
    if (session.expiresAt < Date.now()) {
      this.sessions.delete(tokenHash);
      return null;
    }
    const user = this.users.get(session.userId);
    if (!user) {
      this.sessions.delete(tokenHash);
      return null;
    }

    // CRITICAL: Verify stored session role & sessionVersion against current user state
    if (
      session.role !== user.role ||
      session.sessionVersion !== user.sessionVersion ||
      (user.role === 'warehouse_staff' && user.staffActive === false)
    ) {
      this.sessions.delete(tokenHash);
      return null;
    }

    // If env-admin credentials changed or conflict with a customer, revoke immediately
    if (user.id === 'admin-env-primary') {
      const envAdmin = getEnvAdminCredentials();
      const conflictingCustomer = envAdmin
        ? Array.from(this.users.values()).some(
            (u) => u.email === envAdmin.email && u.role !== 'admin'
          )
        : false;
      if (
        !envAdmin ||
        conflictingCustomer ||
        envAdmin.email !== user.email ||
        !user.credentialFingerprint ||
        !constantTimeStringEquals(
          user.credentialFingerprint,
          computeCredentialFingerprint(envAdmin.email, envAdmin.password)
        )
      ) {
        this.revokeAllSessionsForUser(user.id);
        return null;
      }
    }

    return this.toAuthUser(user);
  }

  async logout(token: string): Promise<void> {
    if (!token) return;
    this.sessions.delete(hashSessionToken(token));
  }

  async listProducts(includeDrafts = false): Promise<Product[]> {
    const list = includeDrafts
      ? this.products
      : this.products.filter((p) => p.status === 'active');
    return deepClone(list);
  }

  async getProduct(productId: string, includeDrafts = false): Promise<Product | null> {
    const found = this.products.find(
      (p) => p.id === productId && (includeDrafts || p.status === 'active')
    );
    return found ? deepClone(found) : null;
  }

  async listPromos(activeOnly = false): Promise<PromoCode[]> {
    const list = activeOnly
      ? this.promos.filter((p) => p.active)
      : this.promos;
    return deepClone(list);
  }

  async getCart(userId: string): Promise<CartItem[]> {
    return deepClone(this.carts.get(userId) ?? []);
  }

  async setCartItem(userId: string, item: CartItem): Promise<CartItem[]> {
    return this.mutex.runExclusive(() => {
      const product = this.products.find(
        (p) => p.id === item.productId && p.status === 'active'
      );
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) {
        throw new DomainError(404, 'VARIANT_NOT_FOUND', 'Product variant not found.');
      }
      if (product.stockVerified !== false) {
        const totalAvail = getAvailableStock(variant.stock);
        if (item.quantity > totalAvail) {
          throw new DomainError(
            409,
            'INSUFFICIENT_STOCK',
            `Only ${totalAvail} retail unit(s) available across Noida & Bangalore hubs.`
          );
        }
      }

      const current = this.carts.get(userId) ?? [];
      const exists = current.some((c) => c.variantId === item.variantId);
      const next = exists
        ? current.map((c) => (c.variantId === item.variantId ? { ...item } : c))
        : [...current, { ...item }];
      this.carts.set(userId, next);
      return deepClone(next);
    });
  }

  async removeCartItem(userId: string, variantId: string): Promise<CartItem[]> {
    return this.mutex.runExclusive(() => {
      const next = (this.carts.get(userId) ?? []).filter(
        (c) => c.variantId !== variantId
      );
      this.carts.set(userId, next);
      return deepClone(next);
    });
  }

  async clearCart(userId: string): Promise<void> {
    this.carts.set(userId, []);
  }

  async computeQuote(items: CartItem[], promoCode?: string): Promise<ServerQuote> {
    if (items.length === 0) {
      return {
        subtotal: 0,
        mrpTotal: 0,
        productSavings: 0,
        promoDiscount: 0,
        promoError: null,
        appliedPromo: null,
        shippingFee: 0,
        gstIncluded: 0,
        grandTotal: 0,
      };
    }
    return evaluatePricingAndPromo(this.products, this.promos, items, promoCode).quote;
  }

  async getWishlist(userId: string): Promise<string[]> {
    return Array.from(this.wishlists.get(userId) ?? []);
  }

  async toggleWishlist(userId: string, productId: string): Promise<string[]> {
    return this.mutex.runExclusive(() => {
      const exists = this.products.some(
        (p) => p.id === productId && p.status === 'active'
      );
      if (!exists) {
        throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const set = this.wishlists.get(userId) ?? new Set<string>();
      if (set.has(productId)) set.delete(productId);
      else set.add(productId);
      this.wishlists.set(userId, set);
      return Array.from(set);
    });
  }

  async listAddresses(userId: string): Promise<SavedAddress[]> {
    return deepClone(this.addresses.get(userId) ?? []);
  }

  async createAddress(
    userId: string,
    input: Omit<SavedAddress, 'id' | 'createdAt'>
  ): Promise<SavedAddress> {
    return this.mutex.runExclusive(() => {
      const current = this.addresses.get(userId) ?? [];
      const created: SavedAddress = {
        ...input,
        id: `addr-${crypto.randomBytes(5).toString('hex')}`,
        createdAt: new Date().toISOString(),
      };
      const updated = input.isDefault
        ? [created, ...current.map((a) => ({ ...a, isDefault: false }))]
        : [created, ...current];
      this.addresses.set(userId, updated);
      return deepClone(created);
    });
  }

  async deleteAddress(userId: string, addressId: string): Promise<void> {
    return this.mutex.runExclusive(() => {
      const current = this.addresses.get(userId) ?? [];
      const exists = current.some((a) => a.id === addressId);
      if (!exists) {
        throw new DomainError(404, 'ADDRESS_NOT_FOUND', 'Saved address not found.');
      }
      this.addresses.set(
        userId,
        current.filter((a) => a.id !== addressId)
      );
    });
  }

  async checkoutOrder(
    user: AuthUser,
    input: CheckoutInput
  ): Promise<CheckoutResult> {
    const aggregated = aggregateCartItemsDeterministic(input.items);
    if (!aggregated.ok) {
      throw new DomainError(
        aggregated.error.status,
        aggregated.error.code,
        aggregated.error.message
      );
    }
    const normalizedItems = aggregated.items;
    const requestHash = computeCheckoutRequestHash({
      userId: user.id,
      items: normalizedItems,
      address: input.address,
      paymentMethod: input.paymentMethod,
      promoCode: input.promoCode,
    });

    return this.mutex.runExclusive(() => {
      const storedActor = this.users.get(user.id);
      if (storedActor?.blockedAt) {
        throw new DomainError(
          403,
          'CUSTOMER_BLOCKED',
          'This customer account is blocked from placing new orders on this store.'
        );
      }
      const idemComposite = `${user.id}:${input.idempotencyKey}`;
      const existingRecord = this.idempotency.get(idemComposite);
      if (existingRecord) {
        // Safe migration rule: legacy rows without request_hash cannot be safely replayed
        if (
          !existingRecord.requestHash ||
          !constantTimeStringEquals(existingRecord.requestHash, requestHash)
        ) {
          throw new DomainError(
            409,
            'IDEMPOTENCY_KEY_CONFLICT',
            'This idempotency key was already used with a different checkout payload or lacks a verified request fingerprint. Please use a new idempotency key.'
          );
        }
        const existing = this.orders.find((o) => o.id === existingRecord.orderId);
        if (!existing) {
          throw new DomainError(
            409,
            'IDEMPOTENCY_KEY_CONFLICT',
            'Original order for this idempotency key could not be verified.'
          );
        }
        // Stable replay: returns the prior order even if stock is now 0
        return { order: deepClone(existing), replayed: true };
      }

      const pinInfo = checkPinCodeServiceability(input.address.pinCode);
      if (!pinInfo.valid || !pinInfo.serviceable || !pinInfo.assignedHub) {
        throw new DomainError(
          400,
          'UNSERVICEABLE_PIN',
          pinInfo.message || 'Delivery PIN code is not serviceable.'
        );
      }

      if (
        input.paymentMethod === 'Cash on Delivery (Mock)' &&
        !pinInfo.codEligible
      ) {
        throw new DomainError(
          400,
          'COD_UNAVAILABLE',
          'Cash on Delivery is unavailable for this PIN code.'
        );
      }

      // Server-authoritative price, discount, and GST calculation on aggregated lines
      const { quote, resolvedLines } = evaluatePricingAndPromo(
        this.products,
        this.promos,
        normalizedItems,
        input.promoCode
      );
      if (input.promoCode && quote.promoError) {
        throw new DomainError(400, 'INVALID_PROMO', quote.promoError);
      }

      // Atomic warehouse selection: try preferred hub first, else alternate hub.
      // Products imported from the public export with stockVerified === false do NOT carry
      // invented warehouse counts; allow clearly labeled mock pilot checkout without fabricating stock.
      const preferredHub: WarehouseId = pinInfo.preferredHub;
      const alternateHub: WarehouseId =
        preferredHub === 'noida' ? 'bangalore' : 'noida';

      const verifiedLines = resolvedLines.filter(
        (line) => line.product.stockVerified !== false
      );
      const hasUnverifiedStock = resolvedLines.some(
        (line) => line.product.stockVerified === false
      );

      const canFulfillFrom = (hub: WarehouseId) =>
        verifiedLines.every(
          (line) => getAvailableStock(line.variant.stock, hub) >= line.quantity
        );

      let chosenHub: WarehouseId | null = null;
      if (canFulfillFrom(preferredHub)) {
        chosenHub = preferredHub;
      } else if (canFulfillFrom(alternateHub)) {
        chosenHub = alternateHub;
      }

      if (!chosenHub) {
        throw new DomainError(
          409,
          'INSUFFICIENT_STOCK',
          'Insufficient stock in Noida and Bangalore hubs to fulfill this order atomically.'
        );
      }

      // Atomic deduction ONLY for owner-verified stock lines
      const nowIso = new Date().toISOString();
      let deductedAny = false;
      for (const line of verifiedLines) {
        line.variant.stock[chosenHub] -= line.quantity;
        line.variant.stock.stockVersion =
          (line.variant.stock.stockVersion ?? 1) + 1;
        deductedAny = true;
      }

      if (quote.appliedPromo) {
        const p = this.promos.find((pr) => pr.id === quote.appliedPromo!.id);
        if (p) p.usageCount += 1;
      }

      this.orderCounter += 1;
      const orderId = `MNG-2026-${this.orderCounter}`;
      const trackingPrefix = chosenHub === 'noida' ? 'MNGNOI' : 'MNGBLR';
      const trackingNumber = `${trackingPrefix}${crypto.randomInt(1000000, 9999999)}`;

      const orderItems: OrderItem[] = resolvedLines.map((line) => ({
        productId: line.product.id,
        variantId: line.variant.id,
        sku: line.variant.sku,
        productName: line.product.name,
        variantLabel: line.variant.label,
        brand: line.product.brand,
        unitType: line.variant.unitType,
        hsnCode: line.product.hsnCode || 'PENDING',
        quantity: line.quantity,
        mrp: line.variant.mrp,
        unitPrice: line.variant.sellingPrice,
        gstRate: line.variant.gstRate,
        image: line.product.image,
        artworkKind: line.product.artworkKind,
      }));

      const order: Order = {
        id: orderId,
        createdAt: nowIso,
        customerId: user.id,
        customer: { ...input.address },
        items: orderItems,
        warehouse: chosenHub,
        paymentMethod: input.paymentMethod,
        paymentStatus:
          input.paymentMethod === 'Cash on Delivery (Mock)'
            ? 'COD Scheduled (Mock)'
            : 'Mock Payment Pending Verification',
        status: 'Confirmed',
        subtotal: quote.subtotal,
        promoCode: quote.appliedPromo?.code,
        promoDiscount: quote.promoDiscount,
        shippingFee: quote.shippingFee,
        gstIncluded: quote.gstIncluded,
        grandTotal: quote.grandTotal,
        trackingNumber,
        trackingStatus: hasUnverifiedStock
          ? `Mock pilot order routed to ${chosenHub === 'noida' ? 'Sadopur (Dadri, UP)' : 'Malur (Bengaluru)'} — verify warehouse stock before dispatch`
          : defaultTrackingMessage('Confirmed', chosenHub),
        stockDeductedAt: deductedAny ? nowIso : null,
        stockRestoredAt: null,
        unverifiedStockMock: hasUnverifiedStock,
      };

      this.orders.unshift(order);
      this.idempotency.set(idemComposite, { orderId: order.id, requestHash });
      this.carts.set(user.id, []);

      return { order: deepClone(order), replayed: false };
    });
  }

  private restoreOrderStockOnce(order: Order): boolean {
    if (!order.stockDeductedAt || order.stockRestoredAt) return false;
    for (const item of order.items) {
      const prod = this.products.find((p) => p.id === item.productId);
      const variant = prod?.variants.find((v) => v.id === item.variantId);
      if (variant && prod?.stockVerified !== false) {
        variant.stock[order.warehouse] += item.quantity;
        variant.stock.stockVersion = (variant.stock.stockVersion ?? 1) + 1;
      }
    }
    order.stockRestoredAt = new Date().toISOString();
    return true;
  }

  async listOrdersForCustomer(userId: string): Promise<Order[]> {
    return deepClone(this.orders.filter((o) => o.customerId === userId));
  }

  async getOrderById(orderId: string, requester: AuthUser): Promise<Order> {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) {
      throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    }
    if (requester.role !== 'admin' && order.customerId !== requester.id) {
      throw new DomainError(
        403,
        'FORBIDDEN_ORDER_ACCESS',
        'You are not authorized to access this order.'
      );
    }
    return deepClone(order);
  }

  async cancelCustomerOrder(user: AuthUser, orderId: string): Promise<Order> {
    return this.mutex.runExclusive(() => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      if (order.customerId !== user.id) {
        throw new DomainError(
          403,
          'FORBIDDEN_ORDER_ACCESS',
          'You can only cancel your own orders.'
        );
      }
      if (order.status === 'Cancelled') {
        return deepClone(order); // Idempotent: never restore twice
      }
      if (order.status !== 'Confirmed') {
        throw new DomainError(
          409,
          'CANNOT_CANCEL_ORDER',
          `Orders in "${order.status}" status cannot be cancelled directly.`
        );
      }
      this.restoreOrderStockOnce(order);
      order.status = 'Cancelled';
      order.paymentStatus = resolveCancelledPaymentStatus(order.paymentStatus);
      order.trackingStatus = defaultTrackingMessage('Cancelled', order.warehouse);
      return deepClone(order);
    });
  }

  async requestOrderReturn(
    user: AuthUser,
    orderId: string,
    payload: {
      reason: string;
      resolution: ReturnRequest['resolution'];
      notes: string;
    }
  ): Promise<Order> {
    return this.mutex.runExclusive(() => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      if (order.customerId !== user.id) {
        throw new DomainError(
          403,
          'FORBIDDEN_ORDER_ACCESS',
          'You can only request returns for your own orders.'
        );
      }
      if (order.returnRequest) {
        throw new DomainError(
          409,
          'RETURN_ALREADY_EXISTS',
          'A return request has already been logged for this order.'
        );
      }
      if (order.status !== 'Delivered') {
        throw new DomainError(
          409,
          'RETURN_NOT_ELIGIBLE',
          'Returns can only be requested after delivery.'
        );
      }
      const req: ReturnRequest = {
        id: `RET-${crypto.randomInt(10000, 99999)}`,
        requestedAt: new Date().toISOString(),
        reason: payload.reason,
        resolution: payload.resolution,
        notes: payload.notes,
        status: 'Requested',
      };
      order.returnRequest = req;
      order.status = 'Return Requested';
      order.trackingStatus = defaultTrackingMessage('Return Requested', order.warehouse);
      return deepClone(order);
    });
  }

  async listAllOrders(): Promise<Order[]> {
    return deepClone(this.orders);
  }

  async recordAudit(
    actor: AuthUser,
    action: string,
    entityType: string,
    entityId: string,
    summary: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    this.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(5).toString('hex')}`,
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action,
      entityType,
      entityId,
      summary,
      metadata,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 500) {
      this.auditLogs = this.auditLogs.slice(0, 500);
    }
  }

  async createProduct(actor: AuthUser, product: Product): Promise<Product> {
    return this.mutex.runExclusive(async () => {
      for (const v of product.variants) {
        const dup = this.products.some((p) =>
          p.variants.some((ev) => ev.sku.toUpperCase() === v.sku.toUpperCase())
        );
        if (dup) {
          throw new DomainError(
            409,
            'DUPLICATE_SKU',
            `SKU ${v.sku} already exists in the catalog.`
          );
        }
      }
      this.products.unshift(deepClone(product));
      await this.recordAudit(
        actor,
        'PRODUCT_CREATED',
        'product',
        product.id,
        `Created ${product.name} (${product.brand} · ${product.unitType})`,
        { skus: product.variants.map((v) => v.sku) }
      );
      return deepClone(product);
    });
  }

  async updateProduct(
    actor: AuthUser,
    productId: string,
    patch: AdminProductMetadataUpdate
  ): Promise<Product> {
    return this.mutex.runExclusive(async () => {
      const idx = this.products.findIndex((p) => p.id === productId);
      if (idx === -1) {
        throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const existing = this.products[idx];
      const updatesByVariantId = resolveMetadataVariantTargets(
        existing.variants,
        patch.variants
      );

      // Verify resulting SKUs do not collide with any other variant across the catalog
      const externalSkus = new Set<string>();
      for (const p of this.products) {
        if (p.id === productId) continue;
        for (const v of p.variants) {
          externalSkus.add(v.sku.toUpperCase());
        }
      }
      const productSkus = new Set<string>();
      const nextVariants: ProductVariant[] = existing.variants.map((ev) => {
        const pv = updatesByVariantId.get(ev.id);
        if (!pv) {
          const upper = ev.sku.toUpperCase();
          if (productSkus.has(upper) || externalSkus.has(upper)) {
            throw new DomainError(
              409,
              'DUPLICATE_SKU',
              `SKU "${upper}" is already assigned to another variant.`
            );
          }
          productSkus.add(upper);
          return deepClone(ev);
        }
        const nextSku = pv.sku.toUpperCase();
        if (productSkus.has(nextSku) || externalSkus.has(nextSku)) {
          throw new DomainError(
            409,
            'DUPLICATE_SKU',
            `SKU "${nextSku}" is already assigned to another variant.`
          );
        }
        productSkus.add(nextSku);
        return {
          ...deepClone(ev),
          sku: nextSku,
          label: pv.label,
          attribute: pv.attribute,
          unitType: pv.unitType,
          colorHex: pv.colorHex !== undefined ? pv.colorHex : ev.colorHex,
          mrp: pv.mrp,
          sellingPrice: pv.sellingPrice,
          gstRate: pv.gstRate,
          weightKg: pv.weightKg !== undefined ? pv.weightKg : ev.weightKg,
          // Strictly preserve live Noida/Bangalore stock, reservations, and stockVersion
          stock: {
            noida: ev.stock.noida,
            bangalore: ev.stock.bangalore,
            reservedNoida: ev.stock.reservedNoida,
            reservedBangalore: ev.stock.reservedBangalore,
            reorderThreshold:
              pv.reorderThreshold !== undefined
                ? pv.reorderThreshold
                : ev.stock.reorderThreshold,
            stockVersion: ev.stock.stockVersion ?? 1,
          },
        };
      });

      this.products[idx] = deepClone({
        ...existing,
        id: productId,
        name: patch.name,
        brand: patch.brand,
        category: patch.category,
        unitType: patch.unitType,
        shortDescription: patch.shortDescription,
        description: patch.description,
        image: patch.image || existing.image,
        featured: patch.featured !== undefined ? patch.featured : existing.featured,
        hsnCode: patch.hsnCode,
        warranty: patch.warranty !== undefined ? patch.warranty : existing.warranty,
        status: patch.status !== undefined ? patch.status : existing.status,
        highlights:
          patch.highlights !== undefined ? patch.highlights : existing.highlights,
        specs: patch.specs !== undefined ? patch.specs : existing.specs,
        variants: nextVariants,
      });

      await this.recordAudit(
        actor,
        'PRODUCT_UPDATED',
        'product',
        productId,
        `Updated metadata for ${this.products[idx].name} (status: ${this.products[idx].status}; live stock preserved)`,
        {
          liveStockPreserved: true,
          updatedVariantIds: Array.from(updatesByVariantId.keys()),
        }
      );
      return deepClone(this.products[idx]);
    });
  }

  async updateProductGuide(
    actor: AuthUser,
    productId: string,
    guide: ProductGuide
  ): Promise<Product> {
    return this.mutex.runExclusive(async () => {
      const idx = this.products.findIndex((p) => p.id === productId);
      if (idx === -1) {
        throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const nextGuide: ProductGuide = {
        ...deepClone(guide),
        updatedAt: new Date().toISOString(),
      };
      this.products[idx] = {
        ...this.products[idx],
        guide: nextGuide,
      };
      await this.recordAudit(
        actor,
        'PRODUCT_GUIDE_UPDATED',
        'product',
        productId,
        `Updated guide for ${this.products[idx].name}${
          nextGuide.approvedVideoUrl ? ' (approved video linked)' : ' (video coming soon)'
        }`,
        {
          hasApprovedVideo: Boolean(nextGuide.approvedVideoUrl),
          isDemoGuide: nextGuide.isDemoGuide,
        }
      );
      return deepClone(this.products[idx]);
    });
  }

  async deleteProduct(actor: AuthUser, productId: string): Promise<void> {
    return this.mutex.runExclusive(async () => {
      const target = this.products.find((p) => p.id === productId);
      if (!target) {
        throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      this.products = this.products.filter((p) => p.id !== productId);
      await this.recordAudit(
        actor,
        'PRODUCT_DELETED',
        'product',
        productId,
        `Deleted product ${target.name}`
      );
    });
  }

  async adjustWarehouseStock(
    actor: AuthUser,
    productId: string,
    variantId: string,
    hub: WarehouseId,
    newQty: number,
    expectedStockVersion?: number,
    reason?: string
  ): Promise<Product> {
    return this.mutex.runExclusive(async () => {
      if (actor.role === 'warehouse_staff') {
        const allowed = actor.assignedLocations ?? [];
        if (!allowed.includes(hub)) {
          await this.recordAudit(
            actor,
            'STOCK_ADJUST_DENIED',
            'warehouse',
            hub,
            `Denied cross-location stock adjustment attempt on ${hub.toUpperCase()} by ${actor.email} (assigned: ${allowed.join(', ') || 'none'})`,
            { hub, productId, variantId, assignedLocations: allowed }
          );
          throw new DomainError(
            403,
            'LOCATION_ACCESS_DENIED',
            `Access denied. Your staff account can only update stock for: ${allowed.map((h) => h.toUpperCase()).join(', ') || 'no assigned hub'}.`
          );
        }
      } else if (actor.role !== 'admin') {
        throw new DomainError(
          403,
          'ADMIN_ROLE_REQUIRED',
          'Authorized owner or assigned warehouse staff privileges are required.'
        );
      }

      const prod = this.products.find((p) => p.id === productId);
      const variant = prod?.variants.find((v) => v.id === variantId);
      if (!prod || !variant) {
        throw new DomainError(404, 'VARIANT_NOT_FOUND', 'Variant not found.');
      }
      const currentVersion = variant.stock.stockVersion ?? 1;
      if (
        expectedStockVersion !== undefined &&
        currentVersion !== expectedStockVersion
      ) {
        throw new DomainError(
          409,
          'STOCK_VERSION_CONFLICT',
          `Stock for ${variant.sku} was modified concurrently (expected version ${expectedStockVersion}, current version ${currentVersion}). Refresh and retry.`
        );
      }
      const reserved =
        hub === 'noida'
          ? variant.stock.reservedNoida
          : variant.stock.reservedBangalore;
      if (newQty < reserved) {
        throw new DomainError(
          409,
          'STOCK_BELOW_RESERVED',
          `Cannot set ${hub} stock to ${newQty} below ${reserved} reserved unit(s).`
        );
      }
      const prev = variant.stock[hub];
      const delta = newQty - prev;
      const cleanReason = reason?.trim() || 'Manual warehouse stock count update';
      variant.stock[hub] = newQty;
      variant.stock.stockVersion = currentVersion + 1;
      prod.stockVerified = true;
      prod.availabilityLabel = 'Warehouse-verified stock (ERP sync disconnected)';
      await this.recordAudit(
        actor,
        'STOCK_ADJUSTED',
        'variant',
        variant.sku,
        `${hub.toUpperCase()} stock for ${variant.sku}: ${prev} → ${newQty} (${delta >= 0 ? `+${delta}` : delta}, v${variant.stock.stockVersion}) · ${cleanReason}`,
        {
          hub,
          previous: prev,
          next: newQty,
          delta,
          reason: cleanReason,
          actorRole: actor.role,
          previousVersion: currentVersion,
          stockVersion: variant.stock.stockVersion,
        }
      );
      return deepClone(prod);
    });
  }

  async transferWarehouseStock(
    actor: AuthUser,
    productId: string,
    variantId: string,
    fromHub: WarehouseId,
    toHub: WarehouseId,
    qty: number
  ): Promise<Product> {
    return this.mutex.runExclusive(async () => {
      const prod = this.products.find((p) => p.id === productId);
      const variant = prod?.variants.find((v) => v.id === variantId);
      if (!prod || !variant) {
        throw new DomainError(404, 'VARIANT_NOT_FOUND', 'Variant not found.');
      }
      const availableFrom = getAvailableStock(variant.stock, fromHub);
      if (availableFrom < qty) {
        throw new DomainError(
          409,
          'INSUFFICIENT_HUB_STOCK',
          `Only ${availableFrom} available unit(s) in ${fromHub} hub.`
        );
      }
      variant.stock[fromHub] -= qty;
      variant.stock[toHub] += qty;
      variant.stock.stockVersion = (variant.stock.stockVersion ?? 1) + 1;
      await this.recordAudit(
        actor,
        'STOCK_TRANSFERRED',
        'variant',
        variant.sku,
        `Transferred ${qty} units of ${variant.sku} from ${fromHub} to ${toHub}`,
        { fromHub, toHub, qty, stockVersion: variant.stock.stockVersion }
      );
      return deepClone(prod);
    });
  }

  async updateOrderStatusAdmin(
    actor: AuthUser,
    orderId: string,
    status: OrderStatus,
    trackingStatus?: string
  ): Promise<Order> {
    return this.mutex.runExclusive(async () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      const prevStatus = order.status;
      let restoredNow = false;

      if (
        status === 'Cancelled' ||
        status === 'Return Approved' ||
        status === 'Refunded'
      ) {
        restoredNow = this.restoreOrderStockOnce(order);
      }

      order.status = status;
      if (status === 'Refunded') {
        order.paymentStatus = 'Mock Refund Recorded';
      } else if (status === 'Cancelled') {
        order.paymentStatus = resolveCancelledPaymentStatus(order.paymentStatus);
      }
      if (order.returnRequest) {
        if (status === 'Return Approved') order.returnRequest.status = 'Approved';
        if (status === 'Refunded') order.returnRequest.status = 'Refunded';
      }
      order.trackingStatus =
        trackingStatus?.trim() || defaultTrackingMessage(status, order.warehouse);

      await this.recordAudit(
        actor,
        'ORDER_STATUS_UPDATED',
        'order',
        order.id,
        `Order ${order.id}: ${prevStatus} → ${status}${restoredNow ? ' (stock restored once)' : ''}`,
        { prevStatus, nextStatus: status, stockRestoredNow: restoredNow }
      );
      return deepClone(order);
    });
  }

  async reassignOrderWarehouseAdmin(
    actor: AuthUser,
    orderId: string,
    hub: WarehouseId
  ): Promise<Order> {
    return this.mutex.runExclusive(async () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      if (order.warehouse === hub) return deepClone(order);
      const prevHub = order.warehouse;

      // Move stock reservation cleanly if order was not yet restored
      if (!order.stockRestoredAt) {
        for (const item of order.items) {
          const prod = this.products.find((p) => p.id === item.productId);
          const variant = prod?.variants.find((v) => v.id === item.variantId);
          if (!variant || getAvailableStock(variant.stock, hub) < item.quantity) {
            throw new DomainError(
              409,
              'INSUFFICIENT_HUB_STOCK',
              `Cannot reassign ${order.id}: target ${hub} hub lacks stock for ${item.sku}.`
            );
          }
        }
        for (const item of order.items) {
          const prod = this.products.find((p) => p.id === item.productId);
          const variant = prod?.variants.find((v) => v.id === item.variantId);
          if (variant) {
            variant.stock[prevHub] += item.quantity;
            variant.stock[hub] -= item.quantity;
            variant.stock.stockVersion = (variant.stock.stockVersion ?? 1) + 1;
          }
        }
      }

      order.warehouse = hub;
      order.trackingStatus = defaultTrackingMessage(order.status, hub);
      await this.recordAudit(
        actor,
        'ORDER_HUB_REASSIGNED',
        'order',
        order.id,
        `Reassigned ${order.id} fulfillment hub: ${prevHub} → ${hub}`
      );
      return deepClone(order);
    });
  }

  async createPromo(
    actor: AuthUser,
    promo: Omit<PromoCode, 'id' | 'usageCount'>
  ): Promise<PromoCode> {
    return this.mutex.runExclusive(async () => {
      const cleanCode = promo.code.trim().toUpperCase();
      if (this.promos.some((p) => p.code.toUpperCase() === cleanCode)) {
        throw new DomainError(
          409,
          'DUPLICATE_PROMO',
          `Promo code ${cleanCode} already exists.`
        );
      }
      const created: PromoCode = {
        ...promo,
        code: cleanCode,
        id: `promo-${crypto.randomBytes(4).toString('hex')}`,
        usageCount: 0,
      };
      this.promos.unshift(created);
      await this.recordAudit(
        actor,
        'PROMO_CREATED',
        'promotion',
        created.code,
        `Created promo ${created.code} (${created.type}: ${created.value})`
      );
      return deepClone(created);
    });
  }

  async togglePromo(actor: AuthUser, promoId: string): Promise<PromoCode> {
    return this.mutex.runExclusive(async () => {
      const target = this.promos.find((p) => p.id === promoId);
      if (!target) {
        throw new DomainError(404, 'PROMO_NOT_FOUND', 'Promotion not found.');
      }
      target.active = !target.active;
      await this.recordAudit(
        actor,
        'PROMO_TOGGLED',
        'promotion',
        target.code,
        `${target.code} marked ${target.active ? 'active' : 'paused'}`
      );
      return deepClone(target);
    });
  }

  async deletePromo(actor: AuthUser, promoId: string): Promise<void> {
    return this.mutex.runExclusive(async () => {
      const target = this.promos.find((p) => p.id === promoId);
      if (!target) {
        throw new DomainError(404, 'PROMO_NOT_FOUND', 'Promotion not found.');
      }
      this.promos = this.promos.filter((p) => p.id !== promoId);
      await this.recordAudit(
        actor,
        'PROMO_DELETED',
        'promotion',
        target.code,
        `Deleted promo ${target.code}`
      );
    });
  }

  async previewCatalogImport(
    actor: AuthUser,
    rawRows: unknown,
    allowDuplicateUpdate = false
  ): Promise<CatalogImportPreviewResult> {
    return this.mutex.runExclusive(() => {
      const existingSkus = buildExistingSkuMap(this.products);
      return evaluateCatalogImport({
        actorUserId: actor.id,
        rawRows,
        allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
        existingSkus,
      });
    });
  }

  async commitCatalogImport(
    actor: AuthUser,
    rawRows: unknown,
    allowDuplicateUpdate: boolean,
    reviewDigest: string
  ): Promise<CatalogImportCommitResult> {
    return this.mutex.runExclusive(async () => {
      const existingSkus = buildExistingSkuMap(this.products);
      const evaluation = evaluateCatalogImport({
        actorUserId: actor.id,
        rawRows,
        allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
        existingSkus,
      });

      if (!evaluation.valid || !evaluation.reviewDigest) {
        throw new DomainError(
          400,
          'CATALOG_IMPORT_INVALID',
          evaluation.errors[0]?.message ||
            'Catalogue import validation failed. Zero changes were applied.',
          { errors: evaluation.errors }
        );
      }

      if (
        !reviewDigest ||
        !constantTimeStringEquals(reviewDigest.trim(), evaluation.reviewDigest)
      ) {
        throw new DomainError(
          409,
          'IMPORT_DIGEST_MISMATCH',
          'Import review digest does not match the current staged payload, actor, or catalog state. Re-run preview before committing.'
        );
      }

      // Atomic application on cloned snapshot so any unexpected error leaves live state untouched
      let created = 0;
      let updated = 0;
      const nextProducts = deepClone(this.products);

      for (const row of evaluation.stagedRows) {
        if (row.action === 'update_metadata' && row.existingProductId && row.existingVariantId) {
          const existingProd = nextProducts.find(
            (p) => p.id === row.existingProductId
          );
          const variant = existingProd?.variants.find(
            (v) => v.id === row.existingVariantId
          );
          if (!existingProd || !variant) {
            throw new DomainError(
              409,
              'IMPORT_DIGEST_MISMATCH',
              'Target SKU changed since preview. Please re-run preview.'
            );
          }

          // Metadata-only update: live Noida/Bangalore stock, reservations, and stockVersion are NEVER touched!
          existingProd.name = row.name;
          existingProd.brand = row.brand;
          existingProd.category = row.category;
          existingProd.unitType = row.unitType;
          existingProd.hsnCode = row.hsnCode;
          existingProd.status = row.status;
          if (row.image !== undefined) existingProd.image = row.image;
          if (row.warranty !== undefined) existingProd.warranty = row.warranty;
          if (row.shortDescription !== undefined) {
            existingProd.shortDescription = row.shortDescription;
          }
          if (row.description !== undefined) {
            existingProd.description = row.description;
          }
          if (row.specs !== undefined) {
            existingProd.specs = row.specs;
          }

          variant.label = row.variantLabel;
          variant.attribute = row.variantLabel;
          variant.unitType = row.unitType;
          variant.mrp = row.mrp;
          variant.sellingPrice = row.sellingPrice;
          variant.gstRate = row.gstRate;
          if (row.weightKg !== undefined) {
            variant.weightKg = row.weightKg;
          }
          updated += 1;
        } else {
          // Newly imported product: strictly staged as 'draft', zero live stock, unknown fields omitted
          const id = `prod-imp-${crypto.randomBytes(4).toString('hex')}`;
          nextProducts.unshift({
            id,
            slug: `${row.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '')}-${row.sku.toLowerCase()}`,
            name: row.name,
            brand: row.brand,
            category: row.category,
            unitType: row.unitType,
            shortDescription:
              row.shortDescription ??
              `${row.brand} ${row.category} (${row.unitType}) — staged draft.`,
            description:
              row.description ??
              `${row.name} staged draft (${row.gstRate}% GST-inclusive MRP/selling price).`,
            image: row.image,
            featured: false,
            rating: undefined,
            reviewCount: 0,
            hsnCode: row.hsnCode,
            warranty: row.warranty,
            highlights: [
              `Sold per retail ${row.unitType}`,
              `GST ${row.gstRate}% inclusive`,
            ],
            specs: row.specs ?? [
              {
                label: 'Retail Unit',
                value: row.unitType === 'set' ? 'Set' : 'Piece',
              },
              { label: 'HSN / GST', value: `${row.hsnCode} · ${row.gstRate}%` },
            ],
            status: 'draft',
            variants: [
              {
                id: `var-imp-${crypto.randomBytes(4).toString('hex')}`,
                sku: row.sku,
                label: row.variantLabel,
                attribute: row.variantLabel,
                unitType: row.unitType,
                mrp: row.mrp,
                sellingPrice: row.sellingPrice,
                gstRate: row.gstRate,
                weightKg: row.weightKg,
                stock: {
                  noida: 0,
                  bangalore: 0,
                  reservedNoida: 0,
                  reservedBangalore: 0,
                  reorderThreshold: 10,
                  stockVersion: 1,
                },
              },
            ],
          });
          created += 1;
        }
      }

      this.products = nextProducts;

      await this.recordAudit(
        actor,
        'CATALOG_IMPORTED',
        'catalog',
        evaluation.reviewDigest.slice(0, 16),
        `Committed staged import (${created} draft created, ${updated} metadata updated; live hub stock preserved)`,
        {
          total: evaluation.stagedRows.length,
          created,
          updated,
          allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
          reviewDigest: evaluation.reviewDigest,
          liveStockPreserved: true,
        }
      );

      return {
        created,
        updated,
        reviewDigest: evaluation.reviewDigest,
        liveStockPreserved: true,
      };
    });
  }

  async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    return deepClone(this.auditLogs.slice(0, limit));
  }

  async resetSyntheticDemo(actor: AuthUser): Promise<void> {
    return this.mutex.runExclusive(async () => {
      this.initializeState(true);
      await this.recordAudit(
        actor,
        'SYNTHETIC_DEMO_RESET',
        'system',
        'synthetic-demo',
        'Reset synthetic demo catalog, warehouse stock, promos, and sample orders'
      );
    });
  }

  async getPublicWebsiteConfig(): Promise<PublicWebsiteConfig> {
    return toPublicWebsiteConfig(
      deepClone(this.websiteConfig),
      deepClone(this.socialChannelsConfig)
    );
  }

  async getWebsiteConfig(): Promise<WebsiteConfig> {
    return deepClone(this.websiteConfig);
  }

  async updateWebsiteConfig(
    actor: AuthUser,
    config: Omit<WebsiteConfig, 'updatedAt'>
  ): Promise<WebsiteConfig> {
    return this.mutex.runExclusive(async () => {
      this.websiteConfig = {
        ...deepClone(config),
        updatedAt: new Date().toISOString(),
      };
      await this.recordAudit(
        actor,
        'WEBSITE_CONFIG_UPDATED',
        'settings',
        'website_config',
        `Updated website, logo, popup & SEO configuration (${config.seoSiteTitle})`
      );
      return deepClone(this.websiteConfig);
    });
  }

  async getMarketingConfig(): Promise<MarketingConfig> {
    return deepClone(this.marketingConfig);
  }

  async updateMarketingConfig(
    actor: AuthUser,
    config: Omit<MarketingConfig, 'updatedAt' | 'isDemo'>
  ): Promise<MarketingConfig> {
    return this.mutex.runExclusive(async () => {
      this.marketingConfig = {
        ...deepClone(config),
        isDemo: true,
        updatedAt: new Date().toISOString(),
      };
      await this.recordAudit(
        actor,
        'MARKETING_CONFIG_UPDATED',
        'settings',
        'marketing_config',
        `Updated Meta Ads / Catalogue / Pixel settings (mode: ${config.connectionMode}, campaigns: ${config.campaigns.length})`
      );
      return deepClone(this.marketingConfig);
    });
  }

  async getIntegrationStatuses(): Promise<IntegrationStatusCard[]> {
    return buildIntegrationStatuses(
      this.marketingConfig,
      this.erpMappingConfig,
      this.socialChannelsConfig
    );
  }

  private buildAdminCustomerRecord(u: StoredUser): AdminCustomerRecord {
    const custOrders = this.orders.filter((o) => o.customerId === u.id);
    const completedOrders = custOrders.filter(
      (o) => o.status !== 'Cancelled' && o.status !== 'Refunded'
    );
    const totalSpent = completedOrders.reduce((s, o) => s + o.grandTotal, 0);
    const sortedOrders = [...custOrders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const rawCart = this.carts.get(u.id) ?? [];
    const abandonedCartItems: CustomerCartItemPreview[] = [];
    let abandonedCartValue = 0;
    for (const item of rawCart) {
      const prod = this.products.find((p) => p.id === item.productId);
      const variant = prod?.variants.find((v) => v.id === item.variantId);
      if (prod && variant) {
        const lineTotal = variant.sellingPrice * item.quantity;
        abandonedCartValue += lineTotal;
        abandonedCartItems.push({
          productId: prod.id,
          variantId: variant.id,
          productName: prod.name,
          sku: variant.sku,
          quantity: item.quantity,
          unitPrice: variant.sellingPrice,
          lineTotal,
        });
      }
    }

    return {
      id: u.id,
      name: u.fullName,
      email: u.email,
      phone: u.phone,
      defaultPin: u.defaultPin,
      city: u.city,
      state: u.state,
      createdAt: u.createdAt ?? new Date().toISOString(),
      orderCount: custOrders.length,
      completedOrderCount: completedOrders.length,
      totalSpent,
      lastOrderAt: sortedOrders[0]?.createdAt ?? null,
      lastOrderStatus: sortedOrders[0]?.status ?? null,
      abandonedCartItems,
      abandonedCartValue,
      isBlocked: Boolean(u.blockedAt),
      blockedReason: u.blockedReason ?? null,
      blockedAt: u.blockedAt ?? null,
      blockedBy: u.blockedBy ?? null,
    };
  }

  async listAdminCustomers(): Promise<AdminCustomerRecord[]> {
    return Array.from(this.users.values())
      .filter((u) => u.role === 'customer')
      .map((u) => this.buildAdminCustomerRecord(u))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async blockCustomer(
    actor: AuthUser,
    customerId: string,
    reason: string
  ): Promise<AdminCustomerRecord> {
    return this.mutex.runExclusive(async () => {
      const target = this.users.get(customerId);
      if (!target || target.role !== 'customer') {
        throw new DomainError(404, 'CUSTOMER_NOT_FOUND', 'Customer account not found.');
      }
      target.blockedAt = new Date().toISOString();
      target.blockedReason = reason.trim();
      target.blockedBy = actor.email;
      target.sessionVersion += 1;
      const revoked = this.revokeAllSessionsForUser(customerId);
      await this.recordAudit(
        actor,
        'CUSTOMER_BLOCKED',
        'customer',
        customerId,
        `Blocked customer ${target.email} (${reason.trim()}) and revoked ${revoked} active session(s)`
      );
      return this.buildAdminCustomerRecord(target);
    });
  }

  async unblockCustomer(actor: AuthUser, customerId: string): Promise<AdminCustomerRecord> {
    return this.mutex.runExclusive(async () => {
      const target = this.users.get(customerId);
      if (!target || target.role !== 'customer') {
        throw new DomainError(404, 'CUSTOMER_NOT_FOUND', 'Customer account not found.');
      }
      target.blockedAt = null;
      target.blockedReason = null;
      target.blockedBy = null;
      await this.recordAudit(
        actor,
        'CUSTOMER_UNBLOCKED',
        'customer',
        customerId,
        `Removed store block for customer ${target.email}`
      );
      return this.buildAdminCustomerRecord(target);
    });
  }

  async updateOrderTrackingAdmin(
    actor: AuthUser,
    orderId: string,
    trackingNumber: string,
    trackingStatus: string
  ): Promise<Order> {
    return this.mutex.runExclusive(async () => {
      const order = this.orders.find((o) => o.id === orderId);
      if (!order) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      order.trackingNumber = trackingNumber.trim().toUpperCase();
      order.trackingStatus = trackingStatus.trim();
      await this.recordAudit(
        actor,
        'ORDER_TRACKING_UPDATED',
        'order',
        orderId,
        `Updated tracking ref to ${order.trackingNumber}: ${order.trackingStatus}`
      );
      return deepClone(order);
    });
  }

  async getAdminAnalytics(periodDays = 14): Promise<AdminAnalyticsSummary> {
    const customers = await this.listAdminCustomers();
    return computeSellerAnalytics({
      products: this.products,
      orders: this.orders,
      customers,
      firstOrderSignupsCount: this.firstOrderSubscribers.length,
      periodDays,
    });
  }

  async getFinanceSettlementReport(periodDays = 30): Promise<FinanceSettlementSummary> {
    return computeFinanceSettlementReport(this.orders, periodDays);
  }

  async recordFirstOrderSignup(
    contactRaw: string,
    source = 'popup'
  ): Promise<{
    subscriber: FirstOrderSubscriber;
    promoCode: string;
    discountPercent: number;
    alreadyRegistered: boolean;
  }> {
    return this.mutex.runExclusive(() => {
      const isEmail = contactRaw.includes('@');
      const normalized = isEmail
        ? contactRaw.trim().toLowerCase()
        : `+91 ${contactRaw.replace(/\D/g, '').slice(-10)}`;
      const promoCode = this.websiteConfig.firstOrderPromoCode || 'WELCOME10';
      const discountPercent = this.websiteConfig.firstOrderDiscountPercent || 10;

      const existing = this.firstOrderSubscribers.find(
        (s) => s.contact.toLowerCase() === normalized.toLowerCase()
      );
      if (existing) {
        return {
          subscriber: deepClone(existing),
          promoCode,
          discountPercent,
          alreadyRegistered: true,
        };
      }

      const subscriber: FirstOrderSubscriber = {
        id: `sub-${crypto.randomBytes(5).toString('hex')}`,
        contact: normalized,
        channel: isEmail ? 'email' : 'phone',
        promoCode,
        source: source.slice(0, 40) || 'popup',
        createdAt: new Date().toISOString(),
      };
      this.firstOrderSubscribers.unshift(subscriber);
      return {
        subscriber: deepClone(subscriber),
        promoCode,
        discountPercent,
        alreadyRegistered: false,
      };
    });
  }

  async listFirstOrderSignups(): Promise<FirstOrderSubscriber[]> {
    return deepClone(this.firstOrderSubscribers);
  }

  async listWarehouseStaff(): Promise<WarehouseStaffRecord[]> {
    return Array.from(this.users.values())
      .filter((u) => u.role === 'warehouse_staff')
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .map((u) => this.toStaffRecord(u));
  }

  async createWarehouseStaff(
    actor: AuthUser,
    input: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      assignedLocations: WarehouseId[];
      active: boolean;
    }
  ): Promise<WarehouseStaffRecord> {
    const email = input.email.trim().toLowerCase();
    const { hash, salt } = await hashPasswordAsync(input.password);
    return this.mutex.runExclusive(async () => {
      const envAdmin = getEnvAdminCredentials();
      if (
        (envAdmin && envAdmin.email === email) ||
        Array.from(this.users.values()).some((u) => u.email === email)
      ) {
        throw new DomainError(
          409,
          'EMAIL_ALREADY_EXISTS',
          'An account with this email already exists.'
        );
      }
      const id = `staff-${crypto.randomBytes(5).toString('hex')}`;
      const primaryHub = input.assignedLocations[0] ?? 'noida';
      const now = new Date().toISOString();
      const stored: StoredUser = {
        id,
        email,
        passwordHash: hash,
        passwordSalt: salt,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        role: 'warehouse_staff',
        sessionVersion: 1,
        defaultPin: primaryHub === 'noida' ? '203207' : '563130',
        city: primaryHub === 'noida' ? 'Dadri / Noida' : 'Malur / Bengaluru',
        state: primaryHub === 'noida' ? 'Uttar Pradesh' : 'Karnataka',
        assignedLocations: [...input.assignedLocations],
        staffActive: input.active,
        isDemoStaff: false,
        createdAt: now,
        updatedAt: now,
      };
      this.users.set(id, stored);
      await this.recordAudit(
        actor,
        'STAFF_CREATED',
        'staff',
        email,
        `Created warehouse staff ${stored.fullName} with access to: ${stored.assignedLocations?.join(', ')}`,
        { staffId: id, assignedLocations: stored.assignedLocations, active: stored.staffActive }
      );
      return this.toStaffRecord(stored);
    });
  }

  async updateWarehouseStaff(
    actor: AuthUser,
    staffId: string,
    patch: {
      fullName?: string;
      phone?: string;
      assignedLocations?: WarehouseId[];
      active?: boolean;
      newPassword?: string;
    }
  ): Promise<{ staff: WarehouseStaffRecord; revokedSessions: number }> {
    const newHash = patch.newPassword
      ? await hashPasswordAsync(patch.newPassword)
      : null;
    return this.mutex.runExclusive(async () => {
      const target = this.users.get(staffId);
      if (!target || target.role !== 'warehouse_staff') {
        throw new DomainError(404, 'STAFF_NOT_FOUND', 'Warehouse staff account not found.');
      }
      if (patch.fullName !== undefined) target.fullName = patch.fullName.trim();
      if (patch.phone !== undefined) target.phone = patch.phone.trim();
      let securityChanged = false;
      if (patch.assignedLocations !== undefined) {
        target.assignedLocations = [...patch.assignedLocations];
        securityChanged = true;
      }
      if (patch.active !== undefined) {
        target.staffActive = patch.active;
        securityChanged = true;
      }
      if (newHash) {
        target.passwordHash = newHash.hash;
        target.passwordSalt = newHash.salt;
        securityChanged = true;
      }
      target.updatedAt = new Date().toISOString();
      let revokedSessions = 0;
      if (securityChanged) {
        target.sessionVersion += 1;
        revokedSessions = this.revokeAllSessionsForUser(target.id);
      }
      await this.recordAudit(
        actor,
        'STAFF_ACCESS_UPDATED',
        'staff',
        target.email,
        `Updated staff ${target.fullName} (locations: ${(target.assignedLocations ?? []).join(', ')}, active: ${target.staffActive !== false}, revokedSessions: ${revokedSessions})`,
        {
          staffId: target.id,
          assignedLocations: target.assignedLocations,
          active: target.staffActive !== false,
          passwordReset: Boolean(newHash),
          revokedSessions,
        }
      );
      return { staff: this.toStaffRecord(target), revokedSessions };
    });
  }

  async deleteWarehouseStaff(actor: AuthUser, staffId: string): Promise<void> {
    return this.mutex.runExclusive(async () => {
      const target = this.users.get(staffId);
      if (!target || target.role !== 'warehouse_staff') {
        throw new DomainError(404, 'STAFF_NOT_FOUND', 'Warehouse staff account not found.');
      }
      const revoked = this.revokeAllSessionsForUser(staffId);
      this.users.delete(staffId);
      await this.recordAudit(
        actor,
        'STAFF_REMOVED',
        'staff',
        target.email,
        `Removed warehouse staff ${target.fullName} and revoked ${revoked} session(s)`,
        { staffId, revokedSessions: revoked }
      );
    });
  }

  async getScopedInventory(
    actor: AuthUser,
    requestedLocation?: LocationScope,
    search?: string,
    filter: 'all' | 'low-stock' = 'all'
  ): Promise<ScopedInventoryResponse> {
    const isOwner = actor.role === 'admin';
    const allowedLocations: WarehouseId[] = isOwner
      ? ['noida', 'bangalore']
      : (actor.assignedLocations ?? []).filter(
          (l): l is WarehouseId => l === 'noida' || l === 'bangalore'
        );

    if (!isOwner && allowedLocations.length === 0) {
      throw new DomainError(
        403,
        'LOCATION_ACCESS_DENIED',
        'No warehouse location is assigned to this staff account.'
      );
    }

    let selectedLocation: LocationScope;
    if (requestedLocation === 'all') {
      if (!isOwner) {
        throw new DomainError(
          403,
          'LOCATION_ACCESS_DENIED',
          'Only the store owner can view All Locations inventory.'
        );
      }
      selectedLocation = 'all';
    } else if (requestedLocation === 'noida' || requestedLocation === 'bangalore') {
      if (!allowedLocations.includes(requestedLocation)) {
        throw new DomainError(
          403,
          'LOCATION_ACCESS_DENIED',
          `Access denied. Your account cannot view ${requestedLocation.toUpperCase()} inventory.`
        );
      }
      selectedLocation = requestedLocation;
    } else {
      selectedLocation = isOwner ? 'all' : allowedLocations[0];
    }

    const visibleHubs: WarehouseId[] =
      selectedLocation === 'all' ? ['noida', 'bangalore'] : [selectedLocation];

    const summary: ScopedInventoryResponse['summary'] = {};
    for (const h of visibleHubs) {
      summary[h] = {
        totalOnHand: 0,
        totalReserved: 0,
        totalAvailable: 0,
        lowOrZeroSkuCount: 0,
      };
    }

    const q = (search ?? '').trim().toLowerCase();
    const items: ScopedInventoryItem[] = [];

    for (const p of this.products) {
      for (const v of p.variants) {
        const hubsPayload: ScopedInventoryItem['hubs'] = {};
        let matchesLow = false;
        for (const h of visibleHubs) {
          const onHand = v.stock[h];
          const reserved = h === 'noida' ? v.stock.reservedNoida : v.stock.reservedBangalore;
          const available = Math.max(0, onHand - reserved);
          hubsPayload[h] = { onHand, reserved, available };
          summary[h]!.totalOnHand += onHand;
          summary[h]!.totalReserved += reserved;
          summary[h]!.totalAvailable += available;
          if (available <= v.stock.reorderThreshold) {
            summary[h]!.lowOrZeroSkuCount += 1;
            matchesLow = true;
          }
        }

        if (filter === 'low-stock' && !matchesLow) continue;
        if (
          q &&
          !(
            p.name.toLowerCase().includes(q) ||
            v.sku.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q)
          )
        ) {
          continue;
        }

        items.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          category: p.category,
          stockVerified: p.stockVerified !== false,
          availabilityLabel: p.availabilityLabel,
          variantId: v.id,
          sku: v.sku,
          label: v.label,
          attribute: v.attribute,
          unitType: v.unitType,
          reorderThreshold: v.stock.reorderThreshold,
          stockVersion: v.stock.stockVersion ?? 1,
          hubs: hubsPayload,
        });
      }
    }

    return {
      selectedLocation,
      allowedLocations,
      canViewAll: isOwner,
      canTransfer: isOwner,
      totalMatchingSkus: items.length,
      summary,
      erpMappings: deepClone(
        this.erpMappingConfig.mappings.filter((m) => visibleHubs.includes(m.hub))
      ),
      items,
    };
  }

  async listInventoryAuditLogs(
    actor: AuthUser,
    requestedLocation?: LocationScope,
    limit = 60
  ): Promise<AuditLogEntry[]> {
    const isOwner = actor.role === 'admin';
    const allowedLocations: WarehouseId[] = isOwner
      ? ['noida', 'bangalore']
      : actor.assignedLocations ?? [];

    if (requestedLocation === 'all' && !isOwner) {
      throw new DomainError(
        403,
        'LOCATION_ACCESS_DENIED',
        'Only the store owner can view audit logs for All Locations.'
      );
    }
    if (
      (requestedLocation === 'noida' || requestedLocation === 'bangalore') &&
      !allowedLocations.includes(requestedLocation)
    ) {
      throw new DomainError(
        403,
        'LOCATION_ACCESS_DENIED',
        `Access denied for ${requestedLocation.toUpperCase()} audit logs.`
      );
    }

    const visibleHubs =
      requestedLocation === 'noida' || requestedLocation === 'bangalore'
        ? [requestedLocation]
        : allowedLocations;

    const relevantActions = isOwner
      ? new Set([
          'STOCK_ADJUSTED',
          'STOCK_TRANSFERRED',
          'STOCK_ADJUST_DENIED',
          'ERP_MAPPING_UPDATED',
          'ERP_DRY_RUN_PREVIEWED',
        ])
      : new Set(['STOCK_ADJUSTED']);

    return deepClone(
      this.auditLogs
        .filter((entry) => {
          if (!relevantActions.has(entry.action)) return false;
          if (isOwner && !requestedLocation) return true;
          if (isOwner && requestedLocation === 'all') return true;
          const hubMeta = String(entry.metadata?.hub ?? '');
          const fromHub = String(entry.metadata?.fromHub ?? '');
          const toHub = String(entry.metadata?.toHub ?? '');
          return (
            visibleHubs.includes(hubMeta as WarehouseId) ||
            visibleHubs.includes(fromHub as WarehouseId) ||
            visibleHubs.includes(toHub as WarehouseId)
          );
        })
        .slice(0, limit)
    );
  }

  async getErpMappingConfig(): Promise<ErpMappingConfig> {
    return deepClone(this.erpMappingConfig);
  }

  async updateErpMappingConfig(
    actor: AuthUser,
    patch: {
      providerName: string;
      connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
      mappings: {
        hub: WarehouseId;
        erpLocationCode: string;
        erpLocationLabel: string;
        notes: string;
      }[];
    }
  ): Promise<ErpMappingConfig> {
    return this.mutex.runExclusive(async () => {
      const nextMappings = this.erpMappingConfig.mappings.map((existing) => {
        const update = patch.mappings.find((m) => m.hub === existing.hub);
        if (!update) return existing;
        return {
          ...existing,
          erpLocationCode: update.erpLocationCode.trim().toUpperCase(),
          erpLocationLabel: update.erpLocationLabel.trim(),
          notes: update.notes.trim(),
          lastSyncStatus:
            patch.connectionMode === 'MOCK_ONLY' ? existing.lastSyncStatus : 'DISCONNECTED',
        };
      });
      this.erpMappingConfig = {
        ...this.erpMappingConfig,
        providerName: patch.providerName.trim(),
        connectionMode: patch.connectionMode,
        authoritativeSource: 'ERP',
        mappings: nextMappings,
        updatedAt: new Date().toISOString(),
      };
      await this.recordAudit(
        actor,
        'ERP_MAPPING_UPDATED',
        'erp',
        'warehouse_mapping',
        `Updated 1:1 ERP mapping (${nextMappings.map((m) => `${m.hub}→${m.erpLocationCode}`).join(', ')}; mode: ${patch.connectionMode})`,
        {
          connectionMode: patch.connectionMode,
          mappings: nextMappings.map((m) => ({ hub: m.hub, erpLocationCode: m.erpLocationCode })),
        }
      );
      return deepClone(this.erpMappingConfig);
    });
  }

  async runErpDryRunPreview(actor: AuthUser): Promise<ErpDryRunPreview> {
    return this.mutex.runExclusive(async () => {
      const now = new Date().toISOString();
      const hubs = this.erpMappingConfig.mappings.map((m) => {
        let totalSkus = 0;
        let storeUnitsOnHand = 0;
        let unverifiedSkuCount = 0;
        for (const p of this.products) {
          for (const v of p.variants) {
            totalSkus += 1;
            storeUnitsOnHand += v.stock[m.hub];
            if (p.stockVerified === false) unverifiedSkuCount += 1;
          }
        }
        return {
          hub: m.hub,
          storeHubCode: m.storeHubCode,
          erpLocationCode: m.erpLocationCode,
          totalSkus,
          storeUnitsOnHand,
          unverifiedSkuCount,
          status: 'Mock mapping validated — awaiting authorized ERP feed (no live call made)',
        };
      });
      this.erpMappingConfig = {
        ...this.erpMappingConfig,
        mappings: this.erpMappingConfig.mappings.map((m) => ({
          ...m,
          lastMockCheckAt: now,
          lastSyncStatus: 'MOCK_DRY_RUN_OK',
        })),
        updatedAt: now,
      };
      await this.recordAudit(
        actor,
        'ERP_DRY_RUN_PREVIEWED',
        'erp',
        'warehouse_mapping',
        `Ran mock 1:1 ERP dry-run preview (${hubs.map((h) => `${h.storeHubCode}↔${h.erpLocationCode}`).join(', ')})`,
        { liveCallsMade: false, hubs }
      );
      return {
        ranAt: now,
        connectionMode: this.erpMappingConfig.connectionMode,
        authoritativeSource: 'ERP',
        liveCallsMade: false,
        hubs,
        note: 'Read-only mock preview only. ERP stock remains authoritative; no live sync, credential check, or stock mutation occurred.',
      };
    });
  }

  async getSocialChannelsConfig(): Promise<SocialChannelsConfig> {
    return deepClone(this.socialChannelsConfig);
  }

  async updateSocialChannelsConfig(
    actor: AuthUser,
    config: Omit<SocialChannelsConfig, 'updatedAt'>
  ): Promise<SocialChannelsConfig> {
    return this.mutex.runExclusive(async () => {
      this.socialChannelsConfig = {
        instagram: deepClone(config.instagram),
        youtube: deepClone(config.youtube),
        updatedAt: new Date().toISOString(),
      };
      await this.recordAudit(
        actor,
        'SOCIAL_CHANNELS_UPDATED',
        'settings',
        'social_channels',
        `Updated Instagram (${config.instagram.mode}) & YouTube (${config.youtube.mode}) public links`,
        {
          instagramUrl: config.instagram.url || null,
          instagramMode: config.instagram.mode,
          youtubeUrl: config.youtube.url || null,
          youtubeMode: config.youtube.mode,
        }
      );
      return deepClone(this.socialChannelsConfig);
    });
  }

  async close(): Promise<void> {
    // Nothing to release in synthetic mode
  }
}

/**
 * Real PostgreSQL Store Engine using parameterized SQL queries and SELECT ... FOR UPDATE transactions.
 * Activated whenever DATABASE_URL is configured.
 */
export class PostgresStoreEngine implements StoreEngine {
  readonly mode: StorageMode = 'POSTGRESQL';
  private readonly pool: Pool;
  private readonly rateLimitStore: PostgresRateLimitStore;
  private migrationsApplied: string[] = [];
  private envAdminVerifiedFingerprint: string | null = null;

  constructor(pool: Pool, migrationsApplied: string[]) {
    this.pool = pool;
    this.migrationsApplied = migrationsApplied;
    this.rateLimitStore = new PostgresRateLimitStore(pool);
  }

  getRateLimitStore(): RateLimitStore {
    return this.rateLimitStore;
  }

  getRuntimeStatus(): RuntimeStatus {
    return {
      mode: this.mode,
      syntheticSeeded: false,
      mockIntegrationsOnly: true,
      adminConfigured: Boolean(getEnvAdminCredentials()),
      migrationsApplied: this.migrationsApplied,
    };
  }

  private mapUser(row: Record<string, unknown>): AuthUser {
    const role = row.role as UserRole;
    const rawLocs = Array.isArray(row.assigned_locations)
      ? row.assigned_locations.filter((l): l is WarehouseId => l === 'noida' || l === 'bangalore')
      : [];
    return {
      id: String(row.id),
      name: String(row.full_name),
      email: String(row.email),
      phone: String(row.phone),
      role,
      defaultPin: String(row.default_pin),
      city: String(row.city),
      state: String(row.state),
      ...(role === 'warehouse_staff'
        ? {
            assignedLocations: rawLocs,
            staffActive: row.staff_active !== false,
          }
        : {}),
    };
  }

  async provisionAdminAccount(
    input: ProvisionAdminInput
  ): Promise<ProvisionAdminResult> {
    try {
      return await provisionPostgresAdminAccount(this.pool, input);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (
        code === 'ADMIN_EMAIL_CONFLICT' ||
        code === 'ADMIN_IDENTITY_MISMATCH'
      ) {
        throw new DomainError(409, code, (err as Error).message);
      }
      if (
        code === 'INVALID_ADMIN_EMAIL' ||
        code === 'INVALID_ADMIN_PASSWORD'
      ) {
        throw new DomainError(400, code, (err as Error).message);
      }
      throw err;
    }
  }

  async rotateUserCredentials(
    userId: string,
    newPassword: string
  ): Promise<{ sessionVersion: number; revokedSessions: number }> {
    const { hash, salt } = await hashPasswordAsync(newPassword);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const upd = await client.query(
        `UPDATE users
         SET password_hash = $2, password_salt = $3, session_version = session_version + 1
         WHERE id = $1
         RETURNING session_version`,
        [userId, hash, salt]
      );
      if (!upd.rows[0]) {
        throw new DomainError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      const del = await client.query('DELETE FROM sessions WHERE user_id = $1', [
        userId,
      ]);
      await client.query('COMMIT');
      if (userId === 'admin-env-primary') {
        this.envAdminVerifiedFingerprint = null;
      }
      return {
        sessionVersion: Number(upd.rows[0].session_version),
        revokedSessions: del.rowCount ?? 0,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async changeUserRoleTransactional(
    userId: string,
    nextRole: UserRole
  ): Promise<{ sessionVersion: number; revokedSessions: number }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const upd = await client.query(
        `UPDATE users
         SET role = $2, session_version = session_version + 1
         WHERE id = $1
         RETURNING session_version`,
        [userId, nextRole]
      );
      if (!upd.rows[0]) {
        throw new DomainError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      const del = await client.query('DELETE FROM sessions WHERE user_id = $1', [
        userId,
      ]);
      await client.query('COMMIT');
      if (userId === 'admin-env-primary') {
        this.envAdminVerifiedFingerprint = null;
      }
      return {
        sessionVersion: Number(upd.rows[0].session_version),
        revokedSessions: del.rowCount ?? 0,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async registerCustomer(input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    defaultPin: string;
    city: string;
    state: string;
  }): Promise<{ user: AuthUser; token: string }> {
    const email = input.email.trim().toLowerCase();
    const { hash, salt } = await hashPasswordAsync(input.password);

    const envAdmin = getEnvAdminCredentials();
    if (envAdmin && envAdmin.email === email) {
      throw new DomainError(
        409,
        'REGISTRATION_UNAVAILABLE',
        'Unable to complete registration with the provided email.'
      );
    }

    const existing = await this.pool.query('SELECT id FROM users WHERE email = $1', [
      email,
    ]);
    if (existing.rowCount && existing.rowCount > 0) {
      throw new DomainError(
        409,
        'REGISTRATION_UNAVAILABLE',
        'Unable to complete registration with the provided email.'
      );
    }

    const id = `cust-${crypto.randomBytes(6).toString('hex')}`;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO users (id, email, password_hash, password_salt, full_name, phone, role, session_version, default_pin, city, state)
         VALUES ($1, $2, $3, $4, $5, $6, 'customer', 1, $7, $8, $9)
         RETURNING *`,
        [
          id,
          email,
          hash,
          salt,
          input.fullName.trim(),
          input.phone.trim(),
          input.defaultPin,
          input.city,
          input.state,
        ]
      );
      const token = generateSessionToken();
      const expires = new Date(Date.now() + SESSION_TTL_MS);
      await client.query(
        `INSERT INTO sessions (token_hash, user_id, role, session_version, expires_at)
         VALUES ($1, $2, 'customer', 1, $3)`,
        [hashSessionToken(token), id, expires]
      );
      await client.query('COMMIT');
      return { user: this.mapUser(inserted.rows[0]), token };
    } catch (err) {
      await client.query('ROLLBACK');
      const pgCode = (err as { code?: string }).code;
      if (pgCode === '23505') {
        throw new DomainError(
          409,
          'REGISTRATION_UNAVAILABLE',
          'Unable to complete registration with the provided email.'
        );
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async login(
    emailRaw: string,
    password: string,
    options: { requiredRole?: UserRole; allowedRoles?: UserRole[] } = {}
  ): Promise<{ user: AuthUser; token: string }> {
    const email = emailRaw.trim().toLowerCase();
    const envAdmin = getEnvAdminCredentials();
    const permittedRoles =
      options.allowedRoles ??
      (options.requiredRole ? [options.requiredRole] : null);

    const existingRes = await this.pool.query('SELECT * FROM users WHERE email = $1', [
      email,
    ]);
    const existingRow = existingRes.rows[0];

    // CRITICAL: An existing customer or staff account can NEVER be promoted by env-admin configuration
    if (existingRow && existingRow.role !== 'admin') {
      if (permittedRoles && !permittedRoles.includes(existingRow.role as UserRole)) {
        await burnDummyPasswordCheckAsync(password);
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      const ok = await verifyPasswordAsync(
        password,
        existingRow.password_hash,
        existingRow.password_salt
      );
      if (!ok) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      if (existingRow.role === 'customer' && existingRow.blocked_at) {
        throw new DomainError(
          403,
          'CUSTOMER_BLOCKED',
          'This account is currently blocked on this store. Contact support for assistance.'
        );
      }
      if (existingRow.role === 'warehouse_staff' && existingRow.staff_active === false) {
        throw new DomainError(
          403,
          'STAFF_DISABLED',
          'This warehouse staff account is deactivated. Contact the store owner.'
        );
      }
      const user = this.mapUser(existingRow);
      const token = generateSessionToken();
      await this.pool.query(
        `INSERT INTO sessions (token_hash, user_id, role, session_version, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          hashSessionToken(token),
          user.id,
          user.role,
          Number(existingRow.session_version ?? 1),
          new Date(Date.now() + SESSION_TTL_MS),
        ]
      );
      return { user, token };
    }

    // Scoped env-admin login: strictly isolated to admin-env-primary when no customer owns email
    if (
      envAdmin &&
      envAdmin.email === email &&
      (!existingRow || existingRow.id === 'admin-env-primary')
    ) {
      if (!constantTimeStringEquals(password, envAdmin.password)) {
        await burnDummyPasswordCheckAsync(password);
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }

      const desiredFingerprint = computeCredentialFingerprint(
        envAdmin.email,
        envAdmin.password
      );
      const { hash, salt } = await hashPasswordAsync(envAdmin.password);

      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          'admin-env-primary:sync',
        ]);

        // Re-verify inside lock that no customer owns this email
        const conflictCheck = await client.query(
          'SELECT id, role FROM users WHERE email = $1 FOR UPDATE',
          [envAdmin.email]
        );
        if (conflictCheck.rows[0] && conflictCheck.rows[0].role !== 'admin') {
          throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }

        const primaryRes = await client.query(
          `SELECT * FROM users WHERE id = 'admin-env-primary' FOR UPDATE`
        );
        let adminRow = primaryRes.rows[0];
        if (!adminRow) {
          const ins = await client.query(
            `INSERT INTO users (id, email, password_hash, password_salt, full_name, phone, role, session_version)
             VALUES ('admin-env-primary', $1, $2, $3, 'Manogyam Operations Admin', '+91 120 400 0000', 'admin', 1)
             RETURNING *`,
            [envAdmin.email, hash, salt]
          );
          adminRow = ins.rows[0];
        } else {
          if (adminRow.role !== 'admin') {
            throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
          }
          const pwdStillValid = await verifyPasswordAsync(
            envAdmin.password,
            adminRow.password_hash,
            adminRow.password_salt
          );
          if (adminRow.email !== envAdmin.email || !pwdStillValid) {
            const upd = await client.query(
              `UPDATE users
               SET email = $1, password_hash = $2, password_salt = $3, session_version = session_version + 1
               WHERE id = 'admin-env-primary'
               RETURNING *`,
              [envAdmin.email, hash, salt]
            );
            adminRow = upd.rows[0];
            await client.query(`DELETE FROM sessions WHERE user_id = 'admin-env-primary'`);
          }
        }

        const user = this.mapUser(adminRow);
        const token = generateSessionToken();
        await client.query(
          `INSERT INTO sessions (token_hash, user_id, role, session_version, expires_at)
           VALUES ($1, $2, 'admin', $3, $4)`,
          [
            hashSessionToken(token),
            user.id,
            Number(adminRow.session_version ?? 1),
            new Date(Date.now() + SESSION_TTL_MS),
          ]
        );
        await client.query('COMMIT');
        this.envAdminVerifiedFingerprint = desiredFingerprint;
        return { user, token };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    // Standard provisioned admin or unknown account
    if (!existingRow) {
      await burnDummyPasswordCheckAsync(password);
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const ok = await verifyPasswordAsync(
      password,
      existingRow.password_hash,
      existingRow.password_salt
    );
    if (!ok || (options.requiredRole && existingRow.role !== options.requiredRole)) {
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const user = this.mapUser(existingRow);
    const token = generateSessionToken();
    await this.pool.query(
      `INSERT INTO sessions (token_hash, user_id, role, session_version, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        hashSessionToken(token),
        user.id,
        user.role,
        Number(existingRow.session_version ?? 1),
        new Date(Date.now() + SESSION_TTL_MS),
      ]
    );
    return { user, token };
  }

  async verifySession(token: string): Promise<AuthUser | null> {
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const res = await this.pool.query(
      `SELECT u.*, s.role AS session_role, s.session_version AS sess_version
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row) return null;

    // CRITICAL: Verify stored session role and session_version match current user row
    if (
      row.session_role !== row.role ||
      Number(row.sess_version) !== Number(row.session_version) ||
      (row.role === 'warehouse_staff' && row.staff_active === false)
    ) {
      await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
      return null;
    }

    // If env-admin credentials were rotated, cleared, or now conflict with a customer, revoke all sessions
    if (row.id === 'admin-env-primary') {
      const envAdmin = getEnvAdminCredentials();
      if (!envAdmin || envAdmin.email !== row.email) {
        this.envAdminVerifiedFingerprint = null;
        await this.pool.query(`DELETE FROM sessions WHERE user_id = 'admin-env-primary'`);
        return null;
      }
      const fp = computeCredentialFingerprint(envAdmin.email, envAdmin.password);
      if (this.envAdminVerifiedFingerprint !== fp) {
        const matchesDb = await verifyPasswordAsync(
          envAdmin.password,
          row.password_hash,
          row.password_salt
        );
        if (!matchesDb) {
          this.envAdminVerifiedFingerprint = null;
          await this.pool.query(`DELETE FROM sessions WHERE user_id = 'admin-env-primary'`);
          return null;
        }
        this.envAdminVerifiedFingerprint = fp;
      }
    }

    return this.mapUser(row);
  }

  async logout(token: string): Promise<void> {
    if (!token) return;
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [
      hashSessionToken(token),
    ]);
  }

  private async hydrateProducts(whereClause = '', params: unknown[] = []): Promise<Product[]> {
    const pRes = await this.pool.query(
      `SELECT * FROM products ${whereClause} ORDER BY featured DESC, created_at DESC`,
      params
    );
    if (pRes.rows.length === 0) return [];
    const ids = pRes.rows.map((r) => r.id);
    const vRes = await this.pool.query(
      `SELECT * FROM product_variants WHERE product_id = ANY($1::text[]) ORDER BY selling_price ASC`,
      [ids]
    );
    const variantsByProd = new Map<string, ProductVariant[]>();
    for (const vr of vRes.rows) {
      const list = variantsByProd.get(vr.product_id) ?? [];
      list.push({
        id: vr.id,
        sku: vr.sku,
        label: vr.label,
        attribute: vr.attribute,
        unitType: vr.unit_type,
        colorHex: vr.color_hex || undefined,
        mrp: Number(vr.mrp),
        sellingPrice: Number(vr.selling_price),
        gstRate: Number(vr.gst_rate) as 12 | 18,
        weightKg:
          vr.weight_kg !== null && vr.weight_kg !== undefined
            ? Number(vr.weight_kg)
            : undefined,
        stock: {
          noida: Number(vr.noida_stock),
          bangalore: Number(vr.bangalore_stock),
          reservedNoida: Number(vr.reserved_noida),
          reservedBangalore: Number(vr.reserved_bangalore),
          reorderThreshold: Number(vr.reorder_threshold),
          stockVersion: Number(vr.stock_version ?? 1),
        },
      });
      variantsByProd.set(vr.product_id, list);
    }

    return pRes.rows.map((pr) => ({
      id: pr.id,
      slug: pr.slug,
      name: pr.name,
      brand: pr.brand,
      category: pr.category,
      unitType: pr.unit_type,
      shortDescription: pr.short_description,
      description: pr.description,
      image: pr.image || undefined,
      artworkKind: pr.artwork_kind || undefined,
      featured: Boolean(pr.featured),
      rating:
        pr.rating !== null && pr.rating !== undefined
          ? Number(pr.rating)
          : undefined,
      reviewCount: Number(pr.review_count ?? 0),
      hsnCode: pr.hsn_code,
      warranty: pr.warranty || undefined,
      highlights: Array.isArray(pr.highlights_json) ? pr.highlights_json : [],
      specs: Array.isArray(pr.specs_json) ? pr.specs_json : [],
      status: pr.status,
      variants: variantsByProd.get(pr.id) ?? [],
      guide: pr.guide_json && typeof pr.guide_json === 'object' ? pr.guide_json : undefined,
    }));
  }

  async listProducts(includeDrafts = false): Promise<Product[]> {
    return this.hydrateProducts(includeDrafts ? '' : `WHERE status = 'active'`);
  }

  async getProduct(productId: string, includeDrafts = false): Promise<Product | null> {
    const list = await this.hydrateProducts(
      includeDrafts ? 'WHERE id = $1' : `WHERE id = $1 AND status = 'active'`,
      [productId]
    );
    return list[0] ?? null;
  }

  async listPromos(activeOnly = false): Promise<PromoCode[]> {
    const res = await this.pool.query(
      `SELECT * FROM promotions ${activeOnly ? 'WHERE active = TRUE' : ''} ORDER BY created_at DESC`
    );
    return res.rows.map((r) => ({
      id: r.id,
      code: r.code,
      description: r.description,
      type: r.type,
      value: Number(r.value),
      minOrderValue: Number(r.min_order_value),
      maxDiscount: r.max_discount ? Number(r.max_discount) : undefined,
      active: Boolean(r.active),
      expiresAt: new Date(r.expires_at).toISOString().slice(0, 10),
      usageCount: Number(r.usage_count),
    }));
  }

  async getCart(userId: string): Promise<CartItem[]> {
    const res = await this.pool.query(
      'SELECT product_id, variant_id, quantity FROM cart_items WHERE user_id = $1 ORDER BY updated_at ASC',
      [userId]
    );
    return res.rows.map((r) => ({
      productId: r.product_id,
      variantId: r.variant_id,
      quantity: Number(r.quantity),
    }));
  }

  async setCartItem(userId: string, item: CartItem): Promise<CartItem[]> {
    const vRes = await this.pool.query(
      `SELECT v.noida_stock, v.bangalore_stock, v.reserved_noida, v.reserved_bangalore
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       WHERE v.id = $1 AND p.id = $2 AND p.status = 'active'`,
      [item.variantId, item.productId]
    );
    if (!vRes.rows[0]) {
      throw new DomainError(404, 'VARIANT_NOT_FOUND', 'Product variant not found.');
    }
    const row = vRes.rows[0];
    const totalAvail =
      Math.max(0, row.noida_stock - row.reserved_noida) +
      Math.max(0, row.bangalore_stock - row.reserved_bangalore);
    if (item.quantity > totalAvail) {
      throw new DomainError(
        409,
        'INSUFFICIENT_STOCK',
        `Only ${totalAvail} retail unit(s) available across Noida & Bangalore hubs.`
      );
    }

    await this.pool.query(
      `INSERT INTO cart_items (user_id, product_id, variant_id, quantity, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (user_id, variant_id) DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()`,
      [userId, item.productId, item.variantId, item.quantity]
    );
    return this.getCart(userId);
  }

  async removeCartItem(userId: string, variantId: string): Promise<CartItem[]> {
    await this.pool.query(
      'DELETE FROM cart_items WHERE user_id = $1 AND variant_id = $2',
      [userId, variantId]
    );
    return this.getCart(userId);
  }

  async clearCart(userId: string): Promise<void> {
    await this.pool.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
  }

  async computeQuote(items: CartItem[], promoCode?: string): Promise<ServerQuote> {
    if (items.length === 0) {
      return {
        subtotal: 0,
        mrpTotal: 0,
        productSavings: 0,
        promoDiscount: 0,
        promoError: null,
        appliedPromo: null,
        shippingFee: 0,
        gstIncluded: 0,
        grandTotal: 0,
      };
    }
    const [products, promos] = await Promise.all([
      this.listProducts(false),
      this.listPromos(false),
    ]);
    return evaluatePricingAndPromo(products, promos, items, promoCode).quote;
  }

  async getWishlist(userId: string): Promise<string[]> {
    const res = await this.pool.query(
      'SELECT product_id FROM wishlists WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return res.rows.map((r) => r.product_id);
  }

  async toggleWishlist(userId: string, productId: string): Promise<string[]> {
    const del = await this.pool.query(
      'DELETE FROM wishlists WHERE user_id = $1 AND product_id = $2',
      [userId, productId]
    );
    if (!del.rowCount) {
      await this.pool.query(
        'INSERT INTO wishlists (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [userId, productId]
      );
    }
    return this.getWishlist(userId);
  }

  async listAddresses(userId: string): Promise<SavedAddress[]> {
    const res = await this.pool.query(
      'SELECT * FROM customer_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      label: r.label,
      fullName: r.full_name,
      phone: r.phone,
      email: r.email,
      line1: r.line1,
      city: r.city,
      state: r.state,
      pinCode: r.pin_code,
      isDefault: Boolean(r.is_default),
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async createAddress(
    userId: string,
    input: Omit<SavedAddress, 'id' | 'createdAt'>
  ): Promise<SavedAddress> {
    const id = `addr-${crypto.randomBytes(5).toString('hex')}`;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (input.isDefault) {
        await client.query(
          'UPDATE customer_addresses SET is_default = FALSE WHERE user_id = $1',
          [userId]
        );
      }
      const res = await client.query(
        `INSERT INTO customer_addresses (id, user_id, label, full_name, phone, email, line1, city, state, pin_code, is_default)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [
          id,
          userId,
          input.label,
          input.fullName,
          input.phone,
          input.email,
          input.line1,
          input.city,
          input.state,
          input.pinCode,
          input.isDefault,
        ]
      );
      await client.query('COMMIT');
      const r = res.rows[0];
      return {
        id: r.id,
        label: r.label,
        fullName: r.full_name,
        phone: r.phone,
        email: r.email,
        line1: r.line1,
        city: r.city,
        state: r.state,
        pinCode: r.pin_code,
        isDefault: Boolean(r.is_default),
        createdAt: new Date(r.created_at).toISOString(),
      };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async deleteAddress(userId: string, addressId: string): Promise<void> {
    const res = await this.pool.query(
      'DELETE FROM customer_addresses WHERE id = $1 AND user_id = $2',
      [addressId, userId]
    );
    if (!res.rowCount) {
      throw new DomainError(404, 'ADDRESS_NOT_FOUND', 'Saved address not found.');
    }
  }

  private async hydrateOrders(whereClause = '', params: unknown[] = []): Promise<Order[]> {
    const oRes = await this.pool.query(
      `SELECT * FROM orders ${whereClause} ORDER BY created_at DESC`,
      params
    );
    if (oRes.rows.length === 0) return [];
    const ids = oRes.rows.map((r) => r.id);
    const iRes = await this.pool.query(
      'SELECT * FROM order_items WHERE order_id = ANY($1::text[]) ORDER BY id ASC',
      [ids]
    );
    const itemsMap = new Map<string, OrderItem[]>();
    for (const ir of iRes.rows) {
      const list = itemsMap.get(ir.order_id) ?? [];
      list.push({
        productId: ir.product_id,
        variantId: ir.variant_id,
        sku: ir.sku,
        productName: ir.product_name,
        variantLabel: ir.variant_label,
        brand: ir.brand,
        unitType: ir.unit_type,
        hsnCode: ir.hsn_code,
        quantity: Number(ir.quantity),
        mrp: Number(ir.mrp_snapshot),
        unitPrice: Number(ir.unit_price_snapshot),
        gstRate: Number(ir.gst_rate_snapshot) as 12 | 18,
        image: ir.image || undefined,
        artworkKind: ir.artwork_kind || undefined,
      });
      itemsMap.set(ir.order_id, list);
    }

    return oRes.rows.map((or) => ({
      id: or.id,
      createdAt: new Date(or.created_at).toISOString(),
      customerId: or.customer_id,
      customer: or.customer_snapshot_json,
      items: itemsMap.get(or.id) ?? [],
      warehouse: or.warehouse,
      paymentMethod: or.payment_method,
      paymentStatus: or.payment_status,
      status: or.status,
      subtotal: Number(or.subtotal),
      promoCode: or.promo_code_snapshot || undefined,
      promoDiscount: Number(or.promo_discount_snapshot),
      shippingFee: Number(or.shipping_fee),
      gstIncluded: Number(or.gst_included),
      grandTotal: Number(or.grand_total),
      trackingNumber: or.tracking_number,
      trackingStatus: or.tracking_status,
      stockDeductedAt: or.stock_deducted_at
        ? new Date(or.stock_deducted_at).toISOString()
        : null,
      stockRestoredAt: or.stock_restored_at
        ? new Date(or.stock_restored_at).toISOString()
        : null,
      returnRequest: or.return_request_json || undefined,
    }));
  }

  async checkoutOrder(user: AuthUser, input: CheckoutInput): Promise<CheckoutResult> {
    const aggregated = aggregateCartItemsDeterministic(input.items);
    if (!aggregated.ok) {
      throw new DomainError(
        aggregated.error.status,
        aggregated.error.code,
        aggregated.error.message
      );
    }
    const normalizedItems = aggregated.items;
    const requestHash = computeCheckoutRequestHash({
      userId: user.id,
      items: normalizedItems,
      address: input.address,
      paymentMethod: input.paymentMethod,
      promoCode: input.promoCode,
    });

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const blockRes = await client.query('SELECT blocked_at FROM users WHERE id = $1', [
        user.id,
      ]);
      if (blockRes.rows[0]?.blocked_at) {
        throw new DomainError(
          403,
          'CUSTOMER_BLOCKED',
          'This customer account is blocked from placing new orders on this store.'
        );
      }

      // Serialize concurrent retries sharing the exact same actor + idempotency key
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `checkout:${user.id}:${input.idempotencyKey}`,
      ]);

      // Actor-scoped idempotency replay check with canonical request_hash verification
      const idemRes = await client.query(
        'SELECT order_id, request_hash FROM idempotency_keys WHERE key = $1 AND user_id = $2 FOR UPDATE',
        [input.idempotencyKey, user.id]
      );
      if (idemRes.rows[0]) {
        const storedHash = idemRes.rows[0].request_hash as string | null | undefined;
        // Safe migration: old rows with missing/NULL request_hash fail 409 rather than unsafe replay
        if (!storedHash || !constantTimeStringEquals(String(storedHash), requestHash)) {
          throw new DomainError(
            409,
            'IDEMPOTENCY_KEY_CONFLICT',
            'This idempotency key was already used with a different checkout payload or lacks a verified request fingerprint. Please use a new idempotency key.'
          );
        }
        await client.query('COMMIT');
        const replayedOrder = (
          await this.hydrateOrders('WHERE id = $1', [idemRes.rows[0].order_id])
        )[0];
        if (!replayedOrder) {
          throw new DomainError(
            409,
            'IDEMPOTENCY_KEY_CONFLICT',
            'Original order for this idempotency key could not be verified.'
          );
        }
        return { order: replayedOrder, replayed: true };
      }

      const pinInfo = checkPinCodeServiceability(input.address.pinCode);
      if (!pinInfo.valid || !pinInfo.serviceable || !pinInfo.assignedHub) {
        throw new DomainError(400, 'UNSERVICEABLE_PIN', pinInfo.message);
      }
      if (
        input.paymentMethod === 'Cash on Delivery (Mock)' &&
        !pinInfo.codEligible
      ) {
        throw new DomainError(
          400,
          'COD_UNAVAILABLE',
          'Cash on Delivery is unavailable for this PIN code.'
        );
      }

      // Lock requested variant rows in deterministic variantId ASC order to prevent deadlocks
      const variantIds = normalizedItems.map((i) => i.variantId);
      const lockedVariants = await client.query(
        `SELECT v.*, p.name AS product_name, p.brand, p.hsn_code, p.image, p.artwork_kind, p.status AS product_status
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         WHERE v.id = ANY($1::text[])
         ORDER BY v.id ASC
         FOR UPDATE OF v`,
        [variantIds]
      );

      const varMap = new Map(lockedVariants.rows.map((r) => [r.id as string, r]));
      for (const item of normalizedItems) {
        const r = varMap.get(item.variantId);
        if (!r || r.product_id !== item.productId || r.product_status !== 'active') {
          throw new DomainError(
            404,
            'VARIANT_NOT_FOUND',
            `Variant ${item.variantId} is unavailable.`
          );
        }
      }

      // Lock promo row inside transaction when a promo code is requested
      const cleanPromoCode = (input.promoCode ?? '').trim().toUpperCase();
      let lockedPromo: PromoCode | null = null;
      if (cleanPromoCode) {
        const pRes = await client.query(
          'SELECT * FROM promotions WHERE UPPER(code) = $1 FOR UPDATE',
          [cleanPromoCode]
        );
        if (pRes.rows[0]) {
          const pr = pRes.rows[0];
          lockedPromo = {
            id: pr.id,
            code: pr.code,
            description: pr.description,
            type: pr.type,
            value: Number(pr.value),
            minOrderValue: Number(pr.min_order_value),
            maxDiscount: pr.max_discount ? Number(pr.max_discount) : undefined,
            active: Boolean(pr.active),
            expiresAt: new Date(pr.expires_at).toISOString().slice(0, 10),
            usageCount: Number(pr.usage_count),
          };
        }
      }

      // Compute authoritative quote strictly from locked transaction rows
      const quote = computeQuoteFromResolvedLines(
        normalizedItems.map((item) => {
          const r = varMap.get(item.variantId)!;
          return {
            sellingPrice: Number(r.selling_price),
            mrp: Number(r.mrp),
            gstRate: Number(r.gst_rate) as 12 | 18,
            quantity: item.quantity,
          };
        }),
        lockedPromo,
        input.promoCode
      );
      if (input.promoCode && quote.promoError) {
        throw new DomainError(400, 'INVALID_PROMO', quote.promoError);
      }

      const preferredHub: WarehouseId = pinInfo.preferredHub;
      const alternateHub: WarehouseId = preferredHub === 'noida' ? 'bangalore' : 'noida';

      const stockCol = (hub: WarehouseId) =>
        hub === 'noida' ? 'noida_stock' : 'bangalore_stock';
      const resCol = (hub: WarehouseId) =>
        hub === 'noida' ? 'reserved_noida' : 'reserved_bangalore';

      const checkHub = (hub: WarehouseId) =>
        normalizedItems.every((item) => {
          const r = varMap.get(item.variantId)!;
          const avail = Number(r[stockCol(hub)]) - Number(r[resCol(hub)]);
          return avail >= item.quantity;
        });

      const chosenHub: WarehouseId | null = checkHub(preferredHub)
        ? preferredHub
        : checkHub(alternateHub)
        ? alternateHub
        : null;

      if (!chosenHub) {
        throw new DomainError(
          409,
          'INSUFFICIENT_STOCK',
          'Insufficient stock in Noida and Bangalore hubs to fulfill this order atomically.'
        );
      }

      // Deduct stock in deterministic variantId ASC order with non-negative guard
      const chosenCol = stockCol(chosenHub);
      const chosenResCol = resCol(chosenHub);
      for (const item of normalizedItems) {
        const upd = await client.query(
          `UPDATE product_variants
           SET ${chosenCol} = ${chosenCol} - $1, stock_version = stock_version + 1
           WHERE id = $2 AND (${chosenCol} - ${chosenResCol}) >= $1
           RETURNING id`,
          [item.quantity, item.variantId]
        );
        if (upd.rowCount !== 1) {
          throw new DomainError(
            409,
            'INSUFFICIENT_STOCK',
            'Insufficient stock in selected fulfillment hub.'
          );
        }
      }

      if (quote.appliedPromo) {
        await client.query(
          'UPDATE promotions SET usage_count = usage_count + 1 WHERE id = $1',
          [quote.appliedPromo.id]
        );
      }

      const orderId = `MNG-2026-${crypto.randomInt(2000, 99999)}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const trackingNumber = `${chosenHub === 'noida' ? 'MNGNOI' : 'MNGBLR'}${crypto.randomInt(
        1000000,
        9999999
      )}`;
      const paymentStatus =
        input.paymentMethod === 'Cash on Delivery (Mock)'
          ? 'COD Scheduled (Mock)'
          : 'Mock Payment Pending Verification';

      await client.query(
        `INSERT INTO orders (
          id, customer_id, customer_snapshot_json, warehouse, payment_method, payment_status,
          status, subtotal, promo_code_snapshot, promo_discount_snapshot, shipping_fee,
          gst_included, grand_total, tracking_number, tracking_status, stock_deducted_at
        ) VALUES ($1,$2,$3,$4,$5,$6,'Confirmed',$7,$8,$9,$10,$11,$12,$13,$14,NOW())`,
        [
          orderId,
          user.id,
          JSON.stringify(input.address),
          chosenHub,
          input.paymentMethod,
          paymentStatus,
          quote.subtotal,
          quote.appliedPromo?.code ?? null,
          quote.promoDiscount,
          quote.shippingFee,
          quote.gstIncluded,
          quote.grandTotal,
          trackingNumber,
          defaultTrackingMessage('Confirmed', chosenHub),
        ]
      );

      for (const item of normalizedItems) {
        const r = varMap.get(item.variantId)!;
        await client.query(
          `INSERT INTO order_items (
            order_id, product_id, variant_id, sku, product_name, variant_label, brand,
            unit_type, hsn_code, quantity, mrp_snapshot, unit_price_snapshot, gst_rate_snapshot,
            image, artwork_kind
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            orderId,
            r.product_id,
            r.id,
            r.sku,
            r.product_name,
            r.label,
            r.brand,
            r.unit_type,
            r.hsn_code,
            item.quantity,
            r.mrp,
            r.selling_price,
            r.gst_rate,
            r.image,
            r.artwork_kind,
          ]
        );
      }

      await client.query(
        'INSERT INTO idempotency_keys (key, user_id, order_id, request_hash) VALUES ($1, $2, $3, $4)',
        [input.idempotencyKey, user.id, orderId, requestHash]
      );
      await client.query('DELETE FROM cart_items WHERE user_id = $1', [user.id]);
      await client.query('COMMIT');

      const createdOrder = (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
      return { order: createdOrder, replayed: false };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listOrdersForCustomer(userId: string): Promise<Order[]> {
    return this.hydrateOrders('WHERE customer_id = $1', [userId]);
  }

  async getOrderById(orderId: string, requester: AuthUser): Promise<Order> {
    const order = (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
    if (!order) throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    if (requester.role !== 'admin' && order.customerId !== requester.id) {
      throw new DomainError(403, 'FORBIDDEN_ORDER_ACCESS', 'Forbidden.');
    }
    return order;
  }

  async cancelCustomerOrder(user: AuthUser, orderId: string): Promise<Order> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const oRes = await client.query(
        'SELECT * FROM orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const ord = oRes.rows[0];
      if (!ord) throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (ord.customer_id !== user.id) {
        throw new DomainError(403, 'FORBIDDEN_ORDER_ACCESS', 'Forbidden.');
      }
      if (ord.status === 'Cancelled') {
        await client.query('COMMIT');
        return (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
      }
      if (ord.status !== 'Confirmed') {
        throw new DomainError(409, 'CANNOT_CANCEL_ORDER', 'Order cannot be cancelled.');
      }
      if (!ord.stock_restored_at) {
        const items = await client.query(
          'SELECT variant_id, quantity FROM order_items WHERE order_id = $1 ORDER BY variant_id ASC',
          [orderId]
        );
        const variantIds = items.rows.map((r) => r.variant_id as string);
        if (variantIds.length > 0) {
          await client.query(
            'SELECT id FROM product_variants WHERE id = ANY($1::text[]) ORDER BY id ASC FOR UPDATE',
            [variantIds]
          );
        }
        const col = ord.warehouse === 'noida' ? 'noida_stock' : 'bangalore_stock';
        for (const it of items.rows) {
          await client.query(
            `UPDATE product_variants SET ${col} = ${col} + $1, stock_version = stock_version + 1 WHERE id = $2`,
            [it.quantity, it.variant_id]
          );
        }
      }
      const nextPaymentStatus = resolveCancelledPaymentStatus(ord.payment_status);
      await client.query(
        `UPDATE orders SET status = 'Cancelled', payment_status = $3,
         stock_restored_at = COALESCE(stock_restored_at, NOW()), tracking_status = $2 WHERE id = $1`,
        [orderId, defaultTrackingMessage('Cancelled', ord.warehouse), nextPaymentStatus]
      );
      await client.query('COMMIT');
      return (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async requestOrderReturn(
    user: AuthUser,
    orderId: string,
    payload: {
      reason: string;
      resolution: ReturnRequest['resolution'];
      notes: string;
    }
  ): Promise<Order> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const oRes = await client.query(
        'SELECT * FROM orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const ord = oRes.rows[0];
      if (!ord) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      if (ord.customer_id !== user.id) {
        throw new DomainError(
          403,
          'FORBIDDEN_ORDER_ACCESS',
          'You can only request returns for your own orders.'
        );
      }
      if (ord.return_request_json) {
        throw new DomainError(
          409,
          'RETURN_ALREADY_EXISTS',
          'A return request has already been logged for this order.'
        );
      }
      if (ord.status !== 'Delivered') {
        throw new DomainError(
          409,
          'RETURN_NOT_ELIGIBLE',
          'Returns can only be requested after delivery.'
        );
      }
      const req: ReturnRequest = {
        id: `RET-${crypto.randomInt(10000, 99999)}`,
        requestedAt: new Date().toISOString(),
        reason: payload.reason,
        resolution: payload.resolution,
        notes: payload.notes,
        status: 'Requested',
      };
      await client.query(
        `UPDATE orders SET status = 'Return Requested', return_request_json = $2, tracking_status = $3 WHERE id = $1`,
        [
          orderId,
          JSON.stringify(req),
          defaultTrackingMessage('Return Requested', ord.warehouse),
        ]
      );
      await client.query('COMMIT');
      return (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async listAllOrders(): Promise<Order[]> {
    return this.hydrateOrders();
  }

  async recordAudit(
    actor: AuthUser,
    action: string,
    entityType: string,
    entityId: string,
    summary: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO audit_logs (id, actor_user_id, actor_email, actor_role, action, entity_type, entity_id, summary, metadata_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        `aud-${crypto.randomBytes(5).toString('hex')}`,
        actor.id,
        actor.email,
        actor.role,
        action,
        entityType,
        entityId,
        summary,
        JSON.stringify(metadata ?? {}),
      ]
    );
  }

  async createProduct(actor: AuthUser, product: Product): Promise<Product> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO products (id, slug, name, brand, category, unit_type, short_description, description, image, artwork_kind, featured, rating, review_count, hsn_code, warranty, highlights_json, specs_json, status, guide_json)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [
          product.id,
          product.slug,
          product.name,
          product.brand,
          product.category,
          product.unitType,
          product.shortDescription,
          product.description,
          product.image ?? null,
          product.artworkKind ?? null,
          product.featured,
          product.rating ?? null,
          product.reviewCount,
          product.hsnCode,
          product.warranty ?? null,
          JSON.stringify(product.highlights),
          JSON.stringify(product.specs),
          product.status,
          product.guide ? JSON.stringify(product.guide) : null,
        ]
      );
      for (const v of product.variants) {
        await client.query(
          `INSERT INTO product_variants (id, product_id, sku, label, attribute, unit_type, color_hex, mrp, selling_price, gst_rate, weight_kg, noida_stock, bangalore_stock, reorder_threshold, stock_version)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,1)`,
          [
            v.id,
            product.id,
            v.sku,
            v.label,
            v.attribute,
            v.unitType,
            v.colorHex ?? null,
            v.mrp,
            v.sellingPrice,
            v.gstRate,
            v.weightKg ?? null,
            v.stock.noida,
            v.stock.bangalore,
            v.stock.reorderThreshold,
          ]
        );
      }
      await client.query('COMMIT');
      await this.recordAudit(actor, 'PRODUCT_CREATED', 'product', product.id, `Created ${product.name}`);
      return (await this.getProduct(product.id, true))!;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async updateProduct(
    actor: AuthUser,
    productId: string,
    patch: AdminProductMetadataUpdate
  ): Promise<Product> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const prodRes = await client.query<{
        id: string;
        image: string | null;
        featured: boolean;
        warranty: string | null;
        status: 'active' | 'draft';
        highlights_json: string[];
        specs_json: Array<{ label: string; value: string }>;
      }>(
        `SELECT id, image, featured, warranty, status, highlights_json, specs_json
         FROM products
         WHERE id = $1
         FOR UPDATE`,
        [productId]
      );
      if (!prodRes.rowCount) {
        throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const existingProd = prodRes.rows[0];

      const varRes = await client.query<{
        id: string;
        sku: string;
        color_hex: string | null;
        weight_kg: string | number | null;
        reorder_threshold: number;
      }>(
        `SELECT id, sku, color_hex, weight_kg, reorder_threshold
         FROM product_variants
         WHERE product_id = $1
         ORDER BY id ASC
         FOR UPDATE`,
        [productId]
      );

      const updatesByVariantId = resolveMetadataVariantTargets(
        varRes.rows,
        patch.variants
      );

      const nextStatus = patch.status ?? existingProd.status;
      await client.query(
        `UPDATE products
         SET name = $2,
             brand = $3,
             category = $4,
             unit_type = $5,
             short_description = $6,
             description = $7,
             image = $8,
             featured = $9,
             hsn_code = $10,
             warranty = $11,
             status = $12,
             highlights_json = $13,
             specs_json = $14,
             updated_at = NOW()
         WHERE id = $1`,
        [
          productId,
          patch.name,
          patch.brand,
          patch.category,
          patch.unitType,
          patch.shortDescription,
          patch.description,
          patch.image || existingProd.image,
          patch.featured !== undefined ? patch.featured : existingProd.featured,
          patch.hsnCode,
          patch.warranty !== undefined ? patch.warranty : existingProd.warranty,
          nextStatus,
          JSON.stringify(
            patch.highlights !== undefined
              ? patch.highlights
              : existingProd.highlights_json ?? []
          ),
          JSON.stringify(
            patch.specs !== undefined
              ? patch.specs
              : existingProd.specs_json ?? []
          ),
        ]
      );

      // Update variant metadata ONLY — never modify noida_stock, bangalore_stock,
      // reserved_noida, reserved_bangalore, or stock_version.
      for (const existingVar of varRes.rows) {
        const pv = updatesByVariantId.get(existingVar.id);
        if (!pv) continue;
        await client.query(
          `UPDATE product_variants
           SET sku = $2,
               label = $3,
               attribute = $4,
               unit_type = $5,
               color_hex = $6,
               mrp = $7,
               selling_price = $8,
               gst_rate = $9,
               weight_kg = $10,
               reorder_threshold = $11
           WHERE id = $1 AND product_id = $12`,
          [
            existingVar.id,
            pv.sku.toUpperCase(),
            pv.label,
            pv.attribute,
            pv.unitType,
            pv.colorHex !== undefined ? pv.colorHex : existingVar.color_hex,
            pv.mrp,
            pv.sellingPrice,
            pv.gstRate,
            pv.weightKg !== undefined
              ? pv.weightKg
              : existingVar.weight_kg !== null
                ? Number(existingVar.weight_kg)
                : null,
            pv.reorderThreshold !== undefined
              ? pv.reorderThreshold
              : existingVar.reorder_threshold,
            productId,
          ]
        );
      }

      await client.query('COMMIT');
      await this.recordAudit(
        actor,
        'PRODUCT_UPDATED',
        'product',
        productId,
        `Updated metadata for ${patch.name} (status: ${nextStatus}; live stock preserved)`,
        {
          liveStockPreserved: true,
          updatedVariantIds: Array.from(updatesByVariantId.keys()),
        }
      );
      return (await this.getProduct(productId, true))!;
    } catch (e) {
      await client.query('ROLLBACK');
      const pgCode = (e as { code?: string })?.code;
      if (pgCode === '23505') {
        throw new DomainError(
          409,
          'DUPLICATE_SKU',
          'A variant with this SKU already exists.'
        );
      }
      throw e;
    } finally {
      client.release();
    }
  }

  async updateProductGuide(
    actor: AuthUser,
    productId: string,
    guide: ProductGuide
  ): Promise<Product> {
    const nextGuide: ProductGuide = {
      ...guide,
      updatedAt: new Date().toISOString(),
    };
    const res = await this.pool.query(
      'UPDATE products SET guide_json = $2, updated_at = NOW() WHERE id = $1 RETURNING name',
      [productId, JSON.stringify(nextGuide)]
    );
    if (!res.rowCount) {
      throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    }
    await this.recordAudit(
      actor,
      'PRODUCT_GUIDE_UPDATED',
      'product',
      productId,
      `Updated guide for ${res.rows[0].name}${
        nextGuide.approvedVideoUrl ? ' (approved video linked)' : ' (video coming soon)'
      }`,
      {
        hasApprovedVideo: Boolean(nextGuide.approvedVideoUrl),
        isDemoGuide: nextGuide.isDemoGuide,
      }
    );
    return (await this.getProduct(productId, true))!;
  }

  async deleteProduct(actor: AuthUser, productId: string): Promise<void> {
    const res = await this.pool.query('DELETE FROM products WHERE id = $1 RETURNING name', [
      productId,
    ]);
    if (!res.rowCount) throw new DomainError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    await this.recordAudit(actor, 'PRODUCT_DELETED', 'product', productId, `Deleted ${res.rows[0].name}`);
  }

  async adjustWarehouseStock(
    actor: AuthUser,
    productId: string,
    variantId: string,
    hub: WarehouseId,
    newQty: number,
    expectedStockVersion?: number,
    reason?: string
  ): Promise<Product> {
    if (actor.role === 'warehouse_staff') {
      const allowed = actor.assignedLocations ?? [];
      if (!allowed.includes(hub)) {
        await this.recordAudit(
          actor,
          'STOCK_ADJUST_DENIED',
          'warehouse',
          hub,
          `Denied cross-location stock adjustment attempt on ${hub.toUpperCase()} by ${actor.email}`,
          { hub, productId, variantId, assignedLocations: allowed }
        );
        throw new DomainError(
          403,
          'LOCATION_ACCESS_DENIED',
          `Access denied. Your staff account can only update stock for: ${allowed.map((h) => h.toUpperCase()).join(', ') || 'no assigned hub'}.`
        );
      }
    } else if (actor.role !== 'admin') {
      throw new DomainError(
        403,
        'ADMIN_ROLE_REQUIRED',
        'Authorized owner or assigned warehouse staff privileges are required.'
      );
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const vRes = await client.query(
        `SELECT sku, noida_stock, bangalore_stock, reserved_noida, reserved_bangalore, stock_version
         FROM product_variants
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [variantId, productId]
      );
      const row = vRes.rows[0];
      if (!row) {
        throw new DomainError(404, 'VARIANT_NOT_FOUND', 'Variant not found.');
      }
      const currentVersion = Number(row.stock_version ?? 1);
      if (
        expectedStockVersion !== undefined &&
        currentVersion !== expectedStockVersion
      ) {
        throw new DomainError(
          409,
          'STOCK_VERSION_CONFLICT',
          `Stock for ${row.sku} was modified concurrently (expected version ${expectedStockVersion}, current version ${currentVersion}). Refresh and retry.`
        );
      }
      const reserved =
        hub === 'noida'
          ? Number(row.reserved_noida)
          : Number(row.reserved_bangalore);
      if (newQty < reserved) {
        throw new DomainError(
          409,
          'STOCK_BELOW_RESERVED',
          `Cannot set ${hub} stock to ${newQty} below ${reserved} reserved unit(s).`
        );
      }
      const col = hub === 'noida' ? 'noida_stock' : 'bangalore_stock';
      const prev = Number(row[col]);
      const delta = newQty - prev;
      const cleanReason = reason?.trim() || 'Manual warehouse stock count update';
      const upd = await client.query(
        `UPDATE product_variants
         SET ${col} = $1, stock_version = stock_version + 1
         WHERE id = $2 AND product_id = $3
         RETURNING sku, stock_version`,
        [newQty, variantId, productId]
      );
      await client.query('COMMIT');
      const nextVersion = Number(upd.rows[0].stock_version);
      await this.recordAudit(
        actor,
        'STOCK_ADJUSTED',
        'variant',
        row.sku,
        `${hub.toUpperCase()} stock for ${row.sku}: ${prev} → ${newQty} (${delta >= 0 ? `+${delta}` : delta}, v${nextVersion}) · ${cleanReason}`,
        {
          hub,
          previous: prev,
          next: newQty,
          delta,
          reason: cleanReason,
          actorRole: actor.role,
          previousVersion: currentVersion,
          stockVersion: nextVersion,
        }
      );
      return (await this.getProduct(productId, true))!;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async transferWarehouseStock(
    actor: AuthUser,
    productId: string,
    variantId: string,
    fromHub: WarehouseId,
    toHub: WarehouseId,
    qty: number
  ): Promise<Product> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const fromCol = fromHub === 'noida' ? 'noida_stock' : 'bangalore_stock';
      const fromResCol =
        fromHub === 'noida' ? 'reserved_noida' : 'reserved_bangalore';
      const toCol = toHub === 'noida' ? 'noida_stock' : 'bangalore_stock';
      const vRes = await client.query(
        'SELECT sku, noida_stock, bangalore_stock, reserved_noida, reserved_bangalore FROM product_variants WHERE id = $1 AND product_id = $2 FOR UPDATE',
        [variantId, productId]
      );
      if (!vRes.rows[0]) throw new DomainError(404, 'VARIANT_NOT_FOUND', 'Variant not found.');
      const avail =
        Number(vRes.rows[0][fromCol]) - Number(vRes.rows[0][fromResCol]);
      if (avail < qty) {
        throw new DomainError(409, 'INSUFFICIENT_HUB_STOCK', 'Insufficient source hub stock.');
      }
      await client.query(
        `UPDATE product_variants SET ${fromCol} = ${fromCol} - $1, ${toCol} = ${toCol} + $1, stock_version = stock_version + 1 WHERE id = $2`,
        [qty, variantId]
      );
      await client.query('COMMIT');
      await this.recordAudit(
        actor,
        'STOCK_TRANSFERRED',
        'variant',
        vRes.rows[0].sku,
        `Transferred ${qty} units from ${fromHub} to ${toHub}`
      );
      return (await this.getProduct(productId, true))!;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async updateOrderStatusAdmin(
    actor: AuthUser,
    orderId: string,
    status: OrderStatus,
    trackingStatus?: string
  ): Promise<Order> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const oRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [
        orderId,
      ]);
      const ord = oRes.rows[0];
      if (!ord) throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      const shouldRestore =
        (status === 'Cancelled' ||
          status === 'Return Approved' ||
          status === 'Refunded') &&
        !ord.stock_restored_at;

      if (shouldRestore) {
        const items = await client.query(
          'SELECT variant_id, quantity FROM order_items WHERE order_id = $1 ORDER BY variant_id ASC',
          [orderId]
        );
        const variantIds = items.rows.map((r) => r.variant_id as string);
        if (variantIds.length > 0) {
          await client.query(
            'SELECT id FROM product_variants WHERE id = ANY($1::text[]) ORDER BY id ASC FOR UPDATE',
            [variantIds]
          );
        }
        const col = ord.warehouse === 'noida' ? 'noida_stock' : 'bangalore_stock';
        for (const it of items.rows) {
          await client.query(
            `UPDATE product_variants SET ${col} = ${col} + $1, stock_version = stock_version + 1 WHERE id = $2`,
            [it.quantity, it.variant_id]
          );
        }
      }

      const nextPaymentStatus =
        status === 'Refunded'
          ? 'Mock Refund Recorded'
          : status === 'Cancelled'
          ? resolveCancelledPaymentStatus(ord.payment_status)
          : ord.payment_status;
      let nextReturn = ord.return_request_json;
      if (nextReturn) {
        if (status === 'Return Approved') nextReturn = { ...nextReturn, status: 'Approved' };
        if (status === 'Refunded') nextReturn = { ...nextReturn, status: 'Refunded' };
      }

      await client.query(
        `UPDATE orders SET status=$2, payment_status=$3, return_request_json=$4,
         stock_restored_at = CASE WHEN $5 THEN NOW() ELSE stock_restored_at END,
         tracking_status=$6 WHERE id=$1`,
        [
          orderId,
          status,
          nextPaymentStatus,
          nextReturn ? JSON.stringify(nextReturn) : null,
          shouldRestore,
          trackingStatus?.trim() || defaultTrackingMessage(status, ord.warehouse),
        ]
      );
      await client.query('COMMIT');
      await this.recordAudit(
        actor,
        'ORDER_STATUS_UPDATED',
        'order',
        orderId,
        `Order ${orderId} status updated to ${status}`
      );
      return (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async reassignOrderWarehouseAdmin(
    actor: AuthUser,
    orderId: string,
    hub: WarehouseId
  ): Promise<Order> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const oRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [
        orderId,
      ]);
      const ord = oRes.rows[0];
      if (!ord) {
        throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      const prevHub = ord.warehouse as WarehouseId;
      if (prevHub === hub) {
        await client.query('COMMIT');
        return (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
      }

      if (!ord.stock_restored_at) {
        const itemsRes = await client.query(
          'SELECT variant_id, sku, quantity FROM order_items WHERE order_id = $1 ORDER BY variant_id ASC',
          [orderId]
        );
        const variantIds = itemsRes.rows.map((r) => r.variant_id as string);
        if (variantIds.length > 0) {
          const lockedVars = await client.query(
            'SELECT id, noida_stock, bangalore_stock, reserved_noida, reserved_bangalore FROM product_variants WHERE id = ANY($1::text[]) ORDER BY id ASC FOR UPDATE',
            [variantIds]
          );
          const varMap = new Map(lockedVars.rows.map((r) => [r.id as string, r]));
          const prevCol = prevHub === 'noida' ? 'noida_stock' : 'bangalore_stock';
          const targetCol = hub === 'noida' ? 'noida_stock' : 'bangalore_stock';
          const targetResCol =
            hub === 'noida' ? 'reserved_noida' : 'reserved_bangalore';

          for (const it of itemsRes.rows) {
            const v = varMap.get(it.variant_id as string);
            const avail = v
              ? Number(v[targetCol]) - Number(v[targetResCol])
              : 0;
            if (!v || avail < Number(it.quantity)) {
              throw new DomainError(
                409,
                'INSUFFICIENT_HUB_STOCK',
                `Cannot reassign ${orderId}: target ${hub} hub lacks stock for ${it.sku}.`
              );
            }
          }

          for (const it of itemsRes.rows) {
            await client.query(
              `UPDATE product_variants
               SET ${prevCol} = ${prevCol} + $1, ${targetCol} = ${targetCol} - $1, stock_version = stock_version + 1
               WHERE id = $2`,
              [it.quantity, it.variant_id]
            );
          }
        }
      }

      await client.query(
        'UPDATE orders SET warehouse = $2, tracking_status = $3 WHERE id = $1',
        [orderId, hub, defaultTrackingMessage(ord.status as OrderStatus, hub)]
      );
      await client.query('COMMIT');
      await this.recordAudit(
        actor,
        'ORDER_HUB_REASSIGNED',
        'order',
        orderId,
        `Reassigned ${orderId} fulfillment hub: ${prevHub} → ${hub}`
      );
      return (await this.hydrateOrders('WHERE id = $1', [orderId]))[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async createPromo(
    actor: AuthUser,
    promo: Omit<PromoCode, 'id' | 'usageCount'>
  ): Promise<PromoCode> {
    const id = `promo-${crypto.randomBytes(4).toString('hex')}`;
    const res = await this.pool.query(
      `INSERT INTO promotions (id, code, description, type, value, min_order_value, max_discount, active, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        id,
        promo.code.trim().toUpperCase(),
        promo.description,
        promo.type,
        promo.value,
        promo.minOrderValue,
        promo.maxDiscount ?? null,
        promo.active,
        promo.expiresAt,
      ]
    );
    await this.recordAudit(actor, 'PROMO_CREATED', 'promotion', promo.code, `Created promo ${promo.code}`);
    const r = res.rows[0];
    return {
      id: r.id,
      code: r.code,
      description: r.description,
      type: r.type,
      value: Number(r.value),
      minOrderValue: Number(r.min_order_value),
      maxDiscount: r.max_discount ? Number(r.max_discount) : undefined,
      active: Boolean(r.active),
      expiresAt: new Date(r.expires_at).toISOString().slice(0, 10),
      usageCount: Number(r.usage_count),
    };
  }

  async togglePromo(actor: AuthUser, promoId: string): Promise<PromoCode> {
    const res = await this.pool.query(
      'UPDATE promotions SET active = NOT active WHERE id = $1 RETURNING *',
      [promoId]
    );
    if (!res.rows[0]) throw new DomainError(404, 'PROMO_NOT_FOUND', 'Promo not found.');
    const r = res.rows[0];
    await this.recordAudit(actor, 'PROMO_TOGGLED', 'promotion', r.code, `Toggled promo ${r.code}`);
    return {
      id: r.id,
      code: r.code,
      description: r.description,
      type: r.type,
      value: Number(r.value),
      minOrderValue: Number(r.min_order_value),
      maxDiscount: r.max_discount ? Number(r.max_discount) : undefined,
      active: Boolean(r.active),
      expiresAt: new Date(r.expires_at).toISOString().slice(0, 10),
      usageCount: Number(r.usage_count),
    };
  }

  async deletePromo(actor: AuthUser, promoId: string): Promise<void> {
    const res = await this.pool.query(
      'DELETE FROM promotions WHERE id = $1 RETURNING code',
      [promoId]
    );
    if (!res.rowCount) throw new DomainError(404, 'PROMO_NOT_FOUND', 'Promo not found.');
    await this.recordAudit(actor, 'PROMO_DELETED', 'promotion', res.rows[0].code, `Deleted ${res.rows[0].code}`);
  }

  async previewCatalogImport(
    actor: AuthUser,
    rawRows: unknown,
    allowDuplicateUpdate = false
  ): Promise<CatalogImportPreviewResult> {
    const products = await this.listProducts(true);
    const existingSkus = buildExistingSkuMap(products);
    return evaluateCatalogImport({
      actorUserId: actor.id,
      rawRows,
      allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
      existingSkus,
    });
  }

  async commitCatalogImport(
    actor: AuthUser,
    rawRows: unknown,
    allowDuplicateUpdate: boolean,
    reviewDigest: string
  ): Promise<CatalogImportCommitResult> {
    const candidateSkus: string[] = Array.isArray(rawRows)
      ? Array.from(
          new Set(
            rawRows
              .map((r) =>
                r && typeof r === 'object' && typeof (r as { sku?: unknown }).sku === 'string'
                  ? (r as { sku: string }).sku.trim().toUpperCase()
                  : ''
              )
              .filter(Boolean)
          )
        ).sort()
      : [];

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Lock matched variants & products in deterministic SKU order so concurrent checkout/imports serialize safely
      const existingSkus = new Map<string, ExistingSkuSnapshot>();
      if (candidateSkus.length > 0) {
        const lockedRes = await client.query(
          `SELECT v.id AS variant_id, v.sku, v.mrp, v.selling_price, v.gst_rate,
                  p.id AS product_id, p.name AS product_name, p.hsn_code, p.status AS product_status,
                  p.image, p.artwork_kind
           FROM product_variants v
           JOIN products p ON p.id = v.product_id
           WHERE UPPER(v.sku) = ANY($1::text[])
           ORDER BY UPPER(v.sku) ASC
           FOR UPDATE OF v, p`,
          [candidateSkus]
        );
        for (const r of lockedRes.rows) {
          const normSku = String(r.sku).trim().toUpperCase();
          existingSkus.set(normSku, {
            sku: normSku,
            productId: r.product_id,
            variantId: r.variant_id,
            productStatus: r.product_status,
            hasVisual: Boolean(r.image || r.artwork_kind),
            productName: r.product_name,
            mrp: Number(r.mrp),
            sellingPrice: Number(r.selling_price),
            hsnCode: r.hsn_code,
            gstRate: Number(r.gst_rate) as 12 | 18,
          });
        }
      }

      const evaluation = evaluateCatalogImport({
        actorUserId: actor.id,
        rawRows,
        allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
        existingSkus,
      });

      if (!evaluation.valid || !evaluation.reviewDigest) {
        throw new DomainError(
          400,
          'CATALOG_IMPORT_INVALID',
          evaluation.errors[0]?.message ||
            'Catalogue import validation failed. Zero changes were applied.',
          { errors: evaluation.errors }
        );
      }

      if (
        !reviewDigest ||
        !constantTimeStringEquals(reviewDigest.trim(), evaluation.reviewDigest)
      ) {
        throw new DomainError(
          409,
          'IMPORT_DIGEST_MISMATCH',
          'Import review digest does not match the current staged payload, actor, or catalog state. Re-run preview before committing.'
        );
      }

      let created = 0;
      let updated = 0;

      for (const row of evaluation.stagedRows) {
        if (row.action === 'update_metadata' && row.existingProductId && row.existingVariantId) {
          // Metadata-only update: NEVER touch noida_stock, bangalore_stock, reserved_*, or stock_version!
          await client.query(
            `UPDATE products
             SET name = $2,
                 brand = $3,
                 category = $4,
                 unit_type = $5,
                 hsn_code = $6,
                 status = $7,
                 image = COALESCE($8, image),
                 warranty = COALESCE($9, warranty),
                 short_description = COALESCE($10, short_description),
                 description = COALESCE($11, description),
                 specs_json = COALESCE($12::jsonb, specs_json),
                 updated_at = NOW()
             WHERE id = $1`,
            [
              row.existingProductId,
              row.name,
              row.brand,
              row.category,
              row.unitType,
              row.hsnCode,
              row.status,
              row.image ?? null,
              row.warranty ?? null,
              row.shortDescription ?? null,
              row.description ?? null,
              row.specs ? JSON.stringify(row.specs) : null,
            ]
          );

          await client.query(
            `UPDATE product_variants
             SET label = $2,
                 attribute = $3,
                 unit_type = $4,
                 mrp = $5,
                 selling_price = $6,
                 gst_rate = $7,
                 weight_kg = COALESCE($8, weight_kg)
             WHERE id = $1 AND product_id = $9`,
            [
              row.existingVariantId,
              row.variantLabel,
              row.variantLabel,
              row.unitType,
              row.mrp,
              row.sellingPrice,
              row.gstRate,
              row.weightKg ?? null,
              row.existingProductId,
            ]
          );
          updated += 1;
        } else {
          // Newly imported products strictly stage as 'draft' with 0 hub stock & omitted unknown fields
          const productId = `prod-imp-${crypto.randomBytes(4).toString('hex')}`;
          const variantId = `var-imp-${crypto.randomBytes(4).toString('hex')}`;
          const slug = `${row.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')}-${row.sku.toLowerCase()}`;

          await client.query(
            `INSERT INTO products (
              id, slug, name, brand, category, unit_type, short_description, description,
              image, artwork_kind, featured, rating, review_count, hsn_code, warranty,
              highlights_json, specs_json, status, guide_json
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,FALSE,NULL,0,$10,$11,$12,$13,'draft',NULL)`,
            [
              productId,
              slug,
              row.name,
              row.brand,
              row.category,
              row.unitType,
              row.shortDescription ??
                `${row.brand} ${row.category} (${row.unitType}) — staged draft.`,
              row.description ??
                `${row.name} staged draft (${row.gstRate}% GST-inclusive MRP/selling price).`,
              row.image ?? null,
              row.hsnCode,
              row.warranty ?? null,
              JSON.stringify([
                `Sold per retail ${row.unitType}`,
                `GST ${row.gstRate}% inclusive`,
              ]),
              JSON.stringify(
                row.specs ?? [
                  {
                    label: 'Retail Unit',
                    value: row.unitType === 'set' ? 'Set' : 'Piece',
                  },
                  {
                    label: 'HSN / GST',
                    value: `${row.hsnCode} · ${row.gstRate}%`,
                  },
                ]
              ),
            ]
          );

          await client.query(
            `INSERT INTO product_variants (
              id, product_id, sku, label, attribute, unit_type, color_hex,
              mrp, selling_price, gst_rate, weight_kg,
              noida_stock, bangalore_stock, reserved_noida, reserved_bangalore, reorder_threshold, stock_version
            ) VALUES ($1,$2,$3,$4,$5,$6,NULL,$7,$8,$9,$10,0,0,0,0,10,1)`,
            [
              variantId,
              productId,
              row.sku,
              row.variantLabel,
              row.variantLabel,
              row.unitType,
              row.mrp,
              row.sellingPrice,
              row.gstRate,
              row.weightKg ?? null,
            ]
          );
          created += 1;
        }
      }

      await client.query('COMMIT');

      await this.recordAudit(
        actor,
        'CATALOG_IMPORTED',
        'catalog',
        evaluation.reviewDigest.slice(0, 16),
        `Committed staged import (${created} draft created, ${updated} metadata updated; live hub stock preserved)`,
        {
          total: evaluation.stagedRows.length,
          created,
          updated,
          allowDuplicateUpdate: Boolean(allowDuplicateUpdate),
          reviewDigest: evaluation.reviewDigest,
          liveStockPreserved: true,
        }
      );

      return {
        created,
        updated,
        reviewDigest: evaluation.reviewDigest,
        liveStockPreserved: true,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    const res = await this.pool.query(
      'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    return res.rows.map((r) => ({
      id: r.id,
      actorUserId: r.actor_user_id,
      actorEmail: r.actor_email,
      actorRole: r.actor_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: r.summary,
      metadata: r.metadata_json,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async resetSyntheticDemo(): Promise<void> {
    throw new DomainError(
      400,
      'NOT_IN_SYNTHETIC_MODE',
      'Synthetic demo reset is disabled when connected to PostgreSQL.'
    );
  }

  private async readSetting<T>(key: string, fallback: T): Promise<T> {
    const res = await this.pool.query(
      'SELECT value, updated_at FROM store_settings WHERE key = $1',
      [key]
    );
    if (!res.rows[0]) return fallback;
    return {
      ...fallback,
      ...(res.rows[0].value as Partial<T>),
    };
  }

  private async writeSetting<T>(key: string, value: T, actorEmail: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO store_settings (key, value, updated_at, updated_by)
       VALUES ($1, $2::jsonb, NOW(), $3)
       ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by`,
      [key, JSON.stringify(value), actorEmail]
    );
  }

  async getPublicWebsiteConfig(): Promise<PublicWebsiteConfig> {
    const [cfg, social] = await Promise.all([
      this.getWebsiteConfig(),
      this.getSocialChannelsConfig(),
    ]);
    return toPublicWebsiteConfig(cfg, social);
  }

  async getWebsiteConfig(): Promise<WebsiteConfig> {
    return this.readSetting<WebsiteConfig>('website_config', createDefaultWebsiteConfig());
  }

  async updateWebsiteConfig(
    actor: AuthUser,
    config: Omit<WebsiteConfig, 'updatedAt'>
  ): Promise<WebsiteConfig> {
    const next: WebsiteConfig = {
      ...config,
      updatedAt: new Date().toISOString(),
    };
    await this.writeSetting('website_config', next, actor.email);
    await this.recordAudit(
      actor,
      'WEBSITE_CONFIG_UPDATED',
      'settings',
      'website_config',
      `Updated website, logo, popup & SEO configuration (${config.seoSiteTitle})`
    );
    return next;
  }

  async getMarketingConfig(): Promise<MarketingConfig> {
    return this.readSetting<MarketingConfig>('marketing_config', createDefaultMarketingConfig());
  }

  async updateMarketingConfig(
    actor: AuthUser,
    config: Omit<MarketingConfig, 'updatedAt' | 'isDemo'>
  ): Promise<MarketingConfig> {
    const next: MarketingConfig = {
      ...config,
      isDemo: true,
      updatedAt: new Date().toISOString(),
    };
    await this.writeSetting('marketing_config', next, actor.email);
    await this.recordAudit(
      actor,
      'MARKETING_CONFIG_UPDATED',
      'settings',
      'marketing_config',
      `Updated Meta Ads / Catalogue / Pixel settings (mode: ${config.connectionMode})`
    );
    return next;
  }

  async getIntegrationStatuses(): Promise<IntegrationStatusCard[]> {
    const [marketing, erp, social] = await Promise.all([
      this.getMarketingConfig(),
      this.getErpMappingConfig(),
      this.getSocialChannelsConfig(),
    ]);
    return buildIntegrationStatuses(marketing, erp, social);
  }

  async listWarehouseStaff(): Promise<WarehouseStaffRecord[]> {
    const res = await this.pool.query(
      `SELECT id, full_name, email, phone, assigned_locations, staff_active, created_at
       FROM users
       WHERE role = 'warehouse_staff'
       ORDER BY created_at DESC`
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.full_name),
      email: String(r.email),
      phone: String(r.phone),
      role: 'warehouse_staff' as const,
      assignedLocations: Array.isArray(r.assigned_locations)
        ? r.assigned_locations.filter(
            (l: unknown): l is WarehouseId => l === 'noida' || l === 'bangalore'
          )
        : [],
      active: r.staff_active !== false,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async createWarehouseStaff(
    actor: AuthUser,
    input: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      assignedLocations: WarehouseId[];
      active: boolean;
    }
  ): Promise<WarehouseStaffRecord> {
    const email = input.email.trim().toLowerCase();
    const { hash, salt } = await hashPasswordAsync(input.password);
    const id = `staff-${crypto.randomBytes(5).toString('hex')}`;
    const primaryHub = input.assignedLocations[0] ?? 'noida';
    const existing = await this.pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      throw new DomainError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists.');
    }
    const inserted = await this.pool.query(
      `INSERT INTO users (id, email, password_hash, password_salt, full_name, phone, role, session_version, default_pin, city, state, assigned_locations, staff_active)
       VALUES ($1,$2,$3,$4,$5,$6,'warehouse_staff',1,$7,$8,$9,$10::jsonb,$11)
       RETURNING id, full_name, email, phone, assigned_locations, staff_active, created_at`,
      [
        id,
        email,
        hash,
        salt,
        input.fullName.trim(),
        input.phone.trim(),
        primaryHub === 'noida' ? '203207' : '563130',
        primaryHub === 'noida' ? 'Dadri / Noida' : 'Malur / Bengaluru',
        primaryHub === 'noida' ? 'Uttar Pradesh' : 'Karnataka',
        JSON.stringify(input.assignedLocations),
        input.active,
      ]
    );
    await this.recordAudit(
      actor,
      'STAFF_CREATED',
      'staff',
      email,
      `Created warehouse staff ${input.fullName.trim()} with access to: ${input.assignedLocations.join(', ')}`,
      { staffId: id, assignedLocations: input.assignedLocations, active: input.active }
    );
    const r = inserted.rows[0];
    return {
      id: String(r.id),
      name: String(r.full_name),
      email: String(r.email),
      phone: String(r.phone),
      role: 'warehouse_staff',
      assignedLocations: input.assignedLocations,
      active: r.staff_active !== false,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async updateWarehouseStaff(
    actor: AuthUser,
    staffId: string,
    patch: {
      fullName?: string;
      phone?: string;
      assignedLocations?: WarehouseId[];
      active?: boolean;
      newPassword?: string;
    }
  ): Promise<{ staff: WarehouseStaffRecord; revokedSessions: number }> {
    const newHash = patch.newPassword ? await hashPasswordAsync(patch.newPassword) : null;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const curRes = await client.query(
        `SELECT id, full_name, email, phone, assigned_locations, staff_active, created_at
         FROM users WHERE id = $1 AND role = 'warehouse_staff' FOR UPDATE`,
        [staffId]
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainError(404, 'STAFF_NOT_FOUND', 'Warehouse staff account not found.');
      }
      const nextName = patch.fullName !== undefined ? patch.fullName.trim() : String(cur.full_name);
      const nextPhone = patch.phone !== undefined ? patch.phone.trim() : String(cur.phone);
      const nextLocs =
        patch.assignedLocations !== undefined
          ? patch.assignedLocations
          : Array.isArray(cur.assigned_locations)
          ? cur.assigned_locations
          : [];
      const nextActive = patch.active !== undefined ? patch.active : cur.staff_active !== false;
      const securityChanged =
        patch.assignedLocations !== undefined || patch.active !== undefined || Boolean(newHash);

      await client.query(
        `UPDATE users
         SET full_name = $2,
             phone = $3,
             assigned_locations = $4::jsonb,
             staff_active = $5,
             password_hash = COALESCE($6, password_hash),
             password_salt = COALESCE($7, password_salt),
             session_version = session_version + $8
         WHERE id = $1`,
        [
          staffId,
          nextName,
          nextPhone,
          JSON.stringify(nextLocs),
          nextActive,
          newHash?.hash ?? null,
          newHash?.salt ?? null,
          securityChanged ? 1 : 0,
        ]
      );
      let revokedSessions = 0;
      if (securityChanged) {
        const del = await client.query('DELETE FROM sessions WHERE user_id = $1', [staffId]);
        revokedSessions = del.rowCount ?? 0;
      }
      await client.query('COMMIT');
      await this.recordAudit(
        actor,
        'STAFF_ACCESS_UPDATED',
        'staff',
        String(cur.email),
        `Updated staff ${nextName} (locations: ${nextLocs.join(', ')}, active: ${nextActive}, revokedSessions: ${revokedSessions})`,
        { staffId, assignedLocations: nextLocs, active: nextActive, revokedSessions }
      );
      return {
        staff: {
          id: staffId,
          name: nextName,
          email: String(cur.email),
          phone: nextPhone,
          role: 'warehouse_staff',
          assignedLocations: nextLocs as WarehouseId[],
          active: nextActive,
          createdAt: new Date(cur.created_at).toISOString(),
          updatedAt: new Date().toISOString(),
        },
        revokedSessions,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteWarehouseStaff(actor: AuthUser, staffId: string): Promise<void> {
    const res = await this.pool.query(
      `DELETE FROM users WHERE id = $1 AND role = 'warehouse_staff' RETURNING email, full_name`,
      [staffId]
    );
    if (!res.rowCount) {
      throw new DomainError(404, 'STAFF_NOT_FOUND', 'Warehouse staff account not found.');
    }
    await this.recordAudit(
      actor,
      'STAFF_REMOVED',
      'staff',
      String(res.rows[0].email),
      `Removed warehouse staff ${res.rows[0].full_name}`
    );
  }

  async getScopedInventory(
    actor: AuthUser,
    requestedLocation?: LocationScope,
    search?: string,
    filter: 'all' | 'low-stock' = 'all'
  ): Promise<ScopedInventoryResponse> {
    const isOwner = actor.role === 'admin';
    const allowedLocations: WarehouseId[] = isOwner
      ? ['noida', 'bangalore']
      : (actor.assignedLocations ?? []).filter(
          (l): l is WarehouseId => l === 'noida' || l === 'bangalore'
        );
    if (!isOwner && allowedLocations.length === 0) {
      throw new DomainError(403, 'LOCATION_ACCESS_DENIED', 'No warehouse location is assigned.');
    }
    let selectedLocation: LocationScope;
    if (requestedLocation === 'all') {
      if (!isOwner) {
        throw new DomainError(403, 'LOCATION_ACCESS_DENIED', 'Only the owner can view All Locations.');
      }
      selectedLocation = 'all';
    } else if (requestedLocation === 'noida' || requestedLocation === 'bangalore') {
      if (!allowedLocations.includes(requestedLocation)) {
        throw new DomainError(
          403,
          'LOCATION_ACCESS_DENIED',
          `Access denied for ${requestedLocation.toUpperCase()} inventory.`
        );
      }
      selectedLocation = requestedLocation;
    } else {
      selectedLocation = isOwner ? 'all' : allowedLocations[0];
    }
    const visibleHubs: WarehouseId[] =
      selectedLocation === 'all' ? ['noida', 'bangalore'] : [selectedLocation];
    const [products, erp] = await Promise.all([
      this.listProducts(true),
      this.getErpMappingConfig(),
    ]);
    const summary: ScopedInventoryResponse['summary'] = {};
    for (const h of visibleHubs) {
      summary[h] = { totalOnHand: 0, totalReserved: 0, totalAvailable: 0, lowOrZeroSkuCount: 0 };
    }
    const q = (search ?? '').trim().toLowerCase();
    const items: ScopedInventoryItem[] = [];
    for (const p of products) {
      for (const v of p.variants) {
        const hubsPayload: ScopedInventoryItem['hubs'] = {};
        let matchesLow = false;
        for (const h of visibleHubs) {
          const onHand = v.stock[h];
          const reserved = h === 'noida' ? v.stock.reservedNoida : v.stock.reservedBangalore;
          const available = Math.max(0, onHand - reserved);
          hubsPayload[h] = { onHand, reserved, available };
          summary[h]!.totalOnHand += onHand;
          summary[h]!.totalReserved += reserved;
          summary[h]!.totalAvailable += available;
          if (available <= v.stock.reorderThreshold) {
            summary[h]!.lowOrZeroSkuCount += 1;
            matchesLow = true;
          }
        }
        if (filter === 'low-stock' && !matchesLow) continue;
        if (
          q &&
          !(
            p.name.toLowerCase().includes(q) ||
            v.sku.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q)
          )
        ) {
          continue;
        }
        items.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          category: p.category,
          stockVerified: p.stockVerified !== false,
          availabilityLabel: p.availabilityLabel,
          variantId: v.id,
          sku: v.sku,
          label: v.label,
          attribute: v.attribute,
          unitType: v.unitType,
          reorderThreshold: v.stock.reorderThreshold,
          stockVersion: v.stock.stockVersion ?? 1,
          hubs: hubsPayload,
        });
      }
    }
    return {
      selectedLocation,
      allowedLocations,
      canViewAll: isOwner,
      canTransfer: isOwner,
      totalMatchingSkus: items.length,
      summary,
      erpMappings: erp.mappings.filter((m) => visibleHubs.includes(m.hub)),
      items,
    };
  }

  async listInventoryAuditLogs(
    actor: AuthUser,
    requestedLocation?: LocationScope,
    limit = 60
  ): Promise<AuditLogEntry[]> {
    const isOwner = actor.role === 'admin';
    const allowedLocations: WarehouseId[] = isOwner
      ? ['noida', 'bangalore']
      : actor.assignedLocations ?? [];
    if (requestedLocation === 'all' && !isOwner) {
      throw new DomainError(403, 'LOCATION_ACCESS_DENIED', 'Only the owner can view All Locations audit logs.');
    }
    if (
      (requestedLocation === 'noida' || requestedLocation === 'bangalore') &&
      !allowedLocations.includes(requestedLocation)
    ) {
      throw new DomainError(403, 'LOCATION_ACCESS_DENIED', `Access denied for ${requestedLocation.toUpperCase()} audit logs.`);
    }
    const visibleHubs =
      requestedLocation === 'noida' || requestedLocation === 'bangalore'
        ? [requestedLocation]
        : allowedLocations;
    const all = await this.listAuditLogs(Math.max(limit * 3, 200));
    const allowedActions = isOwner
      ? new Set(['STOCK_ADJUSTED', 'STOCK_TRANSFERRED', 'STOCK_ADJUST_DENIED', 'ERP_MAPPING_UPDATED', 'ERP_DRY_RUN_PREVIEWED'])
      : new Set(['STOCK_ADJUSTED']);
    return all
      .filter((entry) => {
        if (!allowedActions.has(entry.action)) return false;
        if (isOwner && (!requestedLocation || requestedLocation === 'all')) return true;
        const hubMeta = String(entry.metadata?.hub ?? '');
        const fromHub = String(entry.metadata?.fromHub ?? '');
        const toHub = String(entry.metadata?.toHub ?? '');
        return (
          visibleHubs.includes(hubMeta as WarehouseId) ||
          visibleHubs.includes(fromHub as WarehouseId) ||
          visibleHubs.includes(toHub as WarehouseId)
        );
      })
      .slice(0, limit);
  }

  async getErpMappingConfig(): Promise<ErpMappingConfig> {
    return this.readSetting<ErpMappingConfig>('erp_mapping', createDefaultErpMappingConfig());
  }

  async updateErpMappingConfig(
    actor: AuthUser,
    patch: {
      providerName: string;
      connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
      mappings: {
        hub: WarehouseId;
        erpLocationCode: string;
        erpLocationLabel: string;
        notes: string;
      }[];
    }
  ): Promise<ErpMappingConfig> {
    const current = await this.getErpMappingConfig();
    const next: ErpMappingConfig = {
      ...current,
      providerName: patch.providerName.trim(),
      connectionMode: patch.connectionMode,
      authoritativeSource: 'ERP',
      mappings: current.mappings.map((existing) => {
        const update = patch.mappings.find((m) => m.hub === existing.hub);
        return update
          ? {
              ...existing,
              erpLocationCode: update.erpLocationCode.trim().toUpperCase(),
              erpLocationLabel: update.erpLocationLabel.trim(),
              notes: update.notes.trim(),
              lastSyncStatus:
                patch.connectionMode === 'MOCK_ONLY' ? existing.lastSyncStatus : 'DISCONNECTED',
            }
          : existing;
      }),
      updatedAt: new Date().toISOString(),
    };
    await this.writeSetting('erp_mapping', next, actor.email);
    await this.recordAudit(
      actor,
      'ERP_MAPPING_UPDATED',
      'erp',
      'warehouse_mapping',
      `Updated 1:1 ERP mapping (${next.mappings.map((m) => `${m.hub}→${m.erpLocationCode}`).join(', ')}; mode: ${patch.connectionMode})`
    );
    return next;
  }

  async runErpDryRunPreview(actor: AuthUser): Promise<ErpDryRunPreview> {
    const [current, products] = await Promise.all([
      this.getErpMappingConfig(),
      this.listProducts(true),
    ]);
    const now = new Date().toISOString();
    const hubs = current.mappings.map((m) => {
      let totalSkus = 0;
      let storeUnitsOnHand = 0;
      let unverifiedSkuCount = 0;
      for (const p of products) {
        for (const v of p.variants) {
          totalSkus += 1;
          storeUnitsOnHand += v.stock[m.hub];
          if (p.stockVerified === false) unverifiedSkuCount += 1;
        }
      }
      return {
        hub: m.hub,
        storeHubCode: m.storeHubCode,
        erpLocationCode: m.erpLocationCode,
        totalSkus,
        storeUnitsOnHand,
        unverifiedSkuCount,
        status: 'Mock mapping validated — awaiting authorized ERP feed (no live call made)',
      };
    });
    const next: ErpMappingConfig = {
      ...current,
      mappings: current.mappings.map((m) => ({
        ...m,
        lastMockCheckAt: now,
        lastSyncStatus: 'MOCK_DRY_RUN_OK',
      })),
      updatedAt: now,
    };
    await this.writeSetting('erp_mapping', next, actor.email);
    await this.recordAudit(
      actor,
      'ERP_DRY_RUN_PREVIEWED',
      'erp',
      'warehouse_mapping',
      `Ran mock 1:1 ERP dry-run preview (${hubs.map((h) => `${h.storeHubCode}↔${h.erpLocationCode}`).join(', ')})`
    );
    return {
      ranAt: now,
      connectionMode: next.connectionMode,
      authoritativeSource: 'ERP',
      liveCallsMade: false,
      hubs,
      note: 'Read-only mock preview only. ERP stock remains authoritative; no live sync, credential check, or stock mutation occurred.',
    };
  }

  async getSocialChannelsConfig(): Promise<SocialChannelsConfig> {
    return this.readSetting<SocialChannelsConfig>(
      'social_channels',
      createDefaultSocialChannelsConfig()
    );
  }

  async updateSocialChannelsConfig(
    actor: AuthUser,
    config: Omit<SocialChannelsConfig, 'updatedAt'>
  ): Promise<SocialChannelsConfig> {
    const next: SocialChannelsConfig = {
      ...config,
      updatedAt: new Date().toISOString(),
    };
    await this.writeSetting('social_channels', next, actor.email);
    await this.recordAudit(
      actor,
      'SOCIAL_CHANNELS_UPDATED',
      'settings',
      'social_channels',
      `Updated Instagram (${config.instagram.mode}) & YouTube (${config.youtube.mode}) public links`
    );
    return next;
  }

  async listAdminCustomers(): Promise<AdminCustomerRecord[]> {
    const [usersRes, orders, products, cartRes] = await Promise.all([
      this.pool.query(
        `SELECT id, full_name, email, phone, default_pin, city, state, created_at,
                blocked_at, blocked_reason, blocked_by
         FROM users WHERE role = 'customer' ORDER BY created_at DESC`
      ),
      this.listAllOrders(),
      this.listProducts(true),
      this.pool.query('SELECT user_id, product_id, variant_id, quantity FROM cart_items'),
    ]);

    const cartsByUser = new Map<string, CartItem[]>();
    for (const r of cartRes.rows) {
      const list = cartsByUser.get(r.user_id) ?? [];
      list.push({
        productId: r.product_id,
        variantId: r.variant_id,
        quantity: Number(r.quantity),
      });
      cartsByUser.set(r.user_id, list);
    }

    return usersRes.rows.map((u) => {
      const custOrders = orders.filter((o) => o.customerId === u.id);
      const completed = custOrders.filter(
        (o) => o.status !== 'Cancelled' && o.status !== 'Refunded'
      );
      const sorted = [...custOrders].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      const items: CustomerCartItemPreview[] = [];
      let cartVal = 0;
      for (const ci of cartsByUser.get(u.id) ?? []) {
        const p = products.find((prod) => prod.id === ci.productId);
        const v = p?.variants.find((vr) => vr.id === ci.variantId);
        if (p && v) {
          const lt = v.sellingPrice * ci.quantity;
          cartVal += lt;
          items.push({
            productId: p.id,
            variantId: v.id,
            productName: p.name,
            sku: v.sku,
            quantity: ci.quantity,
            unitPrice: v.sellingPrice,
            lineTotal: lt,
          });
        }
      }
      return {
        id: u.id,
        name: u.full_name,
        email: u.email,
        phone: u.phone,
        defaultPin: u.default_pin,
        city: u.city,
        state: u.state,
        createdAt: new Date(u.created_at).toISOString(),
        orderCount: custOrders.length,
        completedOrderCount: completed.length,
        totalSpent: completed.reduce((s, o) => s + o.grandTotal, 0),
        lastOrderAt: sorted[0]?.createdAt ?? null,
        lastOrderStatus: sorted[0]?.status ?? null,
        abandonedCartItems: items,
        abandonedCartValue: cartVal,
        isBlocked: Boolean(u.blocked_at),
        blockedReason: u.blocked_reason ?? null,
        blockedAt: u.blocked_at ? new Date(u.blocked_at).toISOString() : null,
        blockedBy: u.blocked_by ?? null,
      };
    });
  }

  async blockCustomer(
    actor: AuthUser,
    customerId: string,
    reason: string
  ): Promise<AdminCustomerRecord> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `UPDATE users
         SET blocked_at = NOW(), blocked_reason = $2, blocked_by = $3,
             session_version = session_version + 1
         WHERE id = $1 AND role = 'customer'
         RETURNING id, email`,
        [customerId, reason.trim(), actor.email]
      );
      if (!res.rows[0]) {
        throw new DomainError(404, 'CUSTOMER_NOT_FOUND', 'Customer account not found.');
      }
      await client.query('DELETE FROM sessions WHERE user_id = $1', [customerId]);
      await client.query('COMMIT');
      await this.recordAudit(
        actor,
        'CUSTOMER_BLOCKED',
        'customer',
        customerId,
        `Blocked customer ${res.rows[0].email} (${reason.trim()})`
      );
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    const all = await this.listAdminCustomers();
    const updated = all.find((c) => c.id === customerId);
    if (!updated) throw new DomainError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    return updated;
  }

  async unblockCustomer(actor: AuthUser, customerId: string): Promise<AdminCustomerRecord> {
    const res = await this.pool.query(
      `UPDATE users
       SET blocked_at = NULL, blocked_reason = NULL, blocked_by = NULL
       WHERE id = $1 AND role = 'customer'
       RETURNING id, email`,
      [customerId]
    );
    if (!res.rows[0]) {
      throw new DomainError(404, 'CUSTOMER_NOT_FOUND', 'Customer account not found.');
    }
    await this.recordAudit(
      actor,
      'CUSTOMER_UNBLOCKED',
      'customer',
      customerId,
      `Removed store block for customer ${res.rows[0].email}`
    );
    const all = await this.listAdminCustomers();
    const updated = all.find((c) => c.id === customerId);
    if (!updated) throw new DomainError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    return updated;
  }

  async updateOrderTrackingAdmin(
    actor: AuthUser,
    orderId: string,
    trackingNumber: string,
    trackingStatus: string
  ): Promise<Order> {
    const res = await this.pool.query(
      `UPDATE orders
       SET tracking_number = $2, tracking_status = $3
       WHERE id = $1
       RETURNING id`,
      [orderId, trackingNumber.trim().toUpperCase(), trackingStatus.trim()]
    );
    if (!res.rows[0]) {
      throw new DomainError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    }
    await this.recordAudit(
      actor,
      'ORDER_TRACKING_UPDATED',
      'order',
      orderId,
      `Updated tracking ref to ${trackingNumber.trim().toUpperCase()}: ${trackingStatus.trim()}`
    );
    return this.getOrderById(orderId, actor);
  }

  async getAdminAnalytics(periodDays = 14): Promise<AdminAnalyticsSummary> {
    const [products, orders, customers, subs] = await Promise.all([
      this.listProducts(true),
      this.listAllOrders(),
      this.listAdminCustomers(),
      this.listFirstOrderSignups(),
    ]);
    return computeSellerAnalytics({
      products,
      orders,
      customers,
      firstOrderSignupsCount: subs.length,
      periodDays,
    });
  }

  async getFinanceSettlementReport(periodDays = 30): Promise<FinanceSettlementSummary> {
    const orders = await this.listAllOrders();
    return computeFinanceSettlementReport(orders, periodDays);
  }

  async recordFirstOrderSignup(
    contactRaw: string,
    source = 'popup'
  ): Promise<{
    subscriber: FirstOrderSubscriber;
    promoCode: string;
    discountPercent: number;
    alreadyRegistered: boolean;
  }> {
    const cfg = await this.getWebsiteConfig();
    const isEmail = contactRaw.includes('@');
    const normalized = isEmail
      ? contactRaw.trim().toLowerCase()
      : `+91 ${contactRaw.replace(/\D/g, '').slice(-10)}`;
    const promoCode = cfg.firstOrderPromoCode || 'WELCOME10';
    const discountPercent = cfg.firstOrderDiscountPercent || 10;

    const existingRes = await this.pool.query(
      'SELECT * FROM first_order_subscribers WHERE LOWER(contact) = LOWER($1)',
      [normalized]
    );
    if (existingRes.rows[0]) {
      const r = existingRes.rows[0];
      return {
        subscriber: {
          id: r.id,
          contact: r.contact,
          channel: r.channel,
          promoCode: r.promo_code,
          source: r.source,
          createdAt: new Date(r.created_at).toISOString(),
        },
        promoCode,
        discountPercent,
        alreadyRegistered: true,
      };
    }

    const id = `sub-${crypto.randomBytes(5).toString('hex')}`;
    const insertRes = await this.pool.query(
      `INSERT INTO first_order_subscribers (id, contact, channel, promo_code, source)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, normalized, isEmail ? 'email' : 'phone', promoCode, source.slice(0, 40) || 'popup']
    );
    const r = insertRes.rows[0];
    return {
      subscriber: {
        id: r.id,
        contact: r.contact,
        channel: r.channel,
        promoCode: r.promo_code,
        source: r.source,
        createdAt: new Date(r.created_at).toISOString(),
      },
      promoCode,
      discountPercent,
      alreadyRegistered: false,
    };
  }

  async listFirstOrderSignups(): Promise<FirstOrderSubscriber[]> {
    const res = await this.pool.query(
      'SELECT * FROM first_order_subscribers ORDER BY created_at DESC LIMIT 200'
    );
    return res.rows.map((r) => ({
      id: r.id,
      contact: r.contact,
      channel: r.channel,
      promoCode: r.promo_code,
      source: r.source,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export interface StoreEngineOptions {
  databaseUrl?: string;
  nodeEnv?: string;
  allowSyntheticDemoMode?: boolean;
  syntheticSeed?: boolean;
}

export async function createStoreEngine(
  options: StoreEngineOptions = {}
): Promise<StoreEngine> {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL?.trim();
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const allowSynthetic =
    options.allowSyntheticDemoMode ??
    process.env.ALLOW_SYNTHETIC_DEMO_MODE !== 'false';
  const syntheticSeed =
    options.syntheticSeed ?? process.env.SYNTHETIC_SEED !== 'false';

  if (databaseUrl) {
    // Explicit PostgreSQL mode: fail fast on connection/migration error (never silently fall back!)
    const pool = new Pool({ connectionString: databaseUrl });
    try {
      await pool.query('SELECT 1');
      const applied = await runPostgresMigrations(pool);
      const allApplied = loadMigrationFiles().map((m) => m.version);
      if (applied.length > 0) {
        console.log(`[Manogyam DB] Applied PostgreSQL migrations: ${applied.join(', ')}`);
      }
      return new PostgresStoreEngine(pool, allApplied);
    } catch (err) {
      await pool.end().catch(() => {});
      throw new Error(
        `PostgreSQL connection failed with DATABASE_URL configured; refusing silent fallback to synthetic demo mode: ${(err as Error).message}`
      );
    }
  }

  if (nodeEnv === 'production' || !allowSynthetic) {
    throw new Error(
      'DATABASE_URL is required in production (or when ALLOW_SYNTHETIC_DEMO_MODE=false). Silent fallback to synthetic demo mode is prohibited.'
    );
  }

  return new SyntheticDemoStoreEngine({ seed: syntheticSeed });
}
