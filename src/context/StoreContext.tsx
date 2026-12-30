import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AdminAnalyticsSummary,
  AdminCustomerRecord,
  AppView,
  AuditLogEntry,
  AuthUser,
  CartItem,
  CustomerAddress,
  ErpDryRunPreview,
  ErpMappingConfig,
  FinanceSettlementSummary,
  FirstOrderSubscriber,
  IntegrationStatusCard,
  LocationScope,
  MarketingConfig,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductGuide,
  PromoCode,
  PublicWebsiteConfig,
  ReturnRequest,
  RuntimeStatus,
  SavedAddress,
  ScopedInventoryResponse,
  SocialChannelsConfig,
  StoreToast,
  WarehouseId,
  WarehouseStaffRecord,
  WebsiteConfig,
} from '../types/store';
import { apiRequest } from '../utils/api';
import { getProductDisplayName } from '../utils/display';

interface CatalogueFilterPreset {
  category?: ProductCategory | 'All';
  collection?: string;
  needsReviewOnly?: boolean;
  brand?: 'All' | 'Manogyam' | 'Quick Fit';
  search?: string;
}

export interface GuidesFilterPreset {
  category?: ProductCategory | 'All';
  search?: string;
  productId?: string | null;
}

export interface CartQuoteState {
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

const EMPTY_QUOTE: CartQuoteState = {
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

interface StoreContextValue {
  // Runtime & loading/error state
  runtime: RuntimeStatus | null;
  publicWebsiteConfig: PublicWebsiteConfig | null;
  refreshPublicConfig: () => Promise<void>;
  isLoadingCatalog: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;

  // Navigation
  view: AppView;
  setView: (view: AppView) => void;
  selectedProductId: string | null;
  openProduct: (productId: string) => void;
  openCatalogue: (preset?: CatalogueFilterPreset) => void;
  cataloguePreset: CatalogueFilterPreset;
  setCataloguePreset: React.Dispatch<React.SetStateAction<CatalogueFilterPreset>>;
  openGuides: (preset?: GuidesFilterPreset) => void;
  guidesPreset: GuidesFilterPreset;
  setGuidesPreset: React.Dispatch<React.SetStateAction<GuidesFilterPreset>>;
  accountInitialTab: 'profile' | 'orders' | 'wishlist' | 'addresses';
  openAccount: (tab?: 'profile' | 'orders' | 'wishlist' | 'addresses') => void;

  // Cart Drawer
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;

  // Auth (Bearer token kept strictly in React memory — never localStorage)
  user: AuthUser | null;
  authToken: string | null;
  registerCustomer: (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    defaultPin: string;
    city: string;
    state: string;
  }) => Promise<AuthUser>;
  loginUser: (email: string, password: string) => Promise<AuthUser>;
  loginAdmin: (email: string, password: string) => Promise<AuthUser>;
  logoutUser: () => Promise<void>;

  // Public & Customer Data
  products: Product[];
  promos: PromoCode[];
  orders: Order[];
  addresses: SavedAddress[];
  cart: CartItem[];
  wishlist: string[];
  deliveryPin: string;
  setDeliveryPin: (pin: string) => void;
  appliedPromoCode: string;
  setAppliedPromoCode: (code: string) => void;

  // Server-authoritative cart metrics
  cartItemCount: number;
  cartSummary: CartQuoteState;
  cartQuoteStatus: 'idle' | 'loading' | 'ready' | 'error';
  retryCartQuote: () => void;

  // Storefront actions
  addToCart: (
    productId: string,
    variantId: string,
    qty?: number,
    openDrawer?: boolean
  ) => Promise<void>;
  updateCartQuantity: (
    productId: string,
    variantId: string,
    qty: number
  ) => Promise<void>;
  removeFromCart: (productId: string, variantId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  saveAddress: (input: {
    label: string;
    fullName: string;
    phone: string;
    email: string;
    line1: string;
    city: string;
    state: string;
    pinCode: string;
    isDefault: boolean;
  }) => Promise<SavedAddress>;
  deleteAddress: (addressId: string) => Promise<void>;
  placeOrder: (params: {
    address: CustomerAddress;
    paymentMethod: PaymentMethod;
    idempotencyKey: string;
  }) => Promise<{ order: Order; replayed: boolean }>;
  cancelOrder: (orderId: string) => Promise<void>;
  requestOrderReturn: (
    orderId: string,
    payload: {
      reason: string;
      resolution: ReturnRequest['resolution'];
      notes: string;
    }
  ) => Promise<void>;

  // Admin workspace data & actions (strictly requires admin role)
  adminProducts: Product[];
  adminOrders: Order[];
  adminPromos: PromoCode[];
  auditLogs: AuditLogEntry[];
  adminAnalytics: AdminAnalyticsSummary | null;
  adminFinanceReport: FinanceSettlementSummary | null;
  adminCustomers: AdminCustomerRecord[];
  adminSubscribers: FirstOrderSubscriber[];
  adminWebsiteConfig: WebsiteConfig | null;
  adminSitemapXml: string;
  adminRobotsTxt: string;
  adminMarketing: MarketingConfig | null;
  adminFeedSummary: {
    activeProducts: number;
    totalActiveSkus: number;
    skusWithImages: number;
    missingImageSkus: number;
  } | null;
  adminIntegrations: IntegrationStatusCard[];
  adminStaff: WarehouseStaffRecord[];
  adminErpMapping: ErpMappingConfig | null;
  adminSocialChannels: SocialChannelsConfig | null;
  adminLoading: boolean;
  adminError: string | null;
  refreshAdminData: () => Promise<void>;
  loadScopedInventory: (
    location?: LocationScope,
    search?: string,
    filter?: 'all' | 'low-stock'
  ) => Promise<ScopedInventoryResponse>;
  loadInventoryAuditLogs: (
    location?: LocationScope,
    limit?: number
  ) => Promise<AuditLogEntry[]>;
  adminCreateStaff: (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    assignedLocations: WarehouseId[];
    active: boolean;
  }) => Promise<WarehouseStaffRecord>;
  adminUpdateStaff: (
    staffId: string,
    patch: {
      fullName?: string;
      phone?: string;
      assignedLocations?: WarehouseId[];
      active?: boolean;
      newPassword?: string;
    }
  ) => Promise<{ staff: WarehouseStaffRecord; revokedSessions: number }>;
  adminDeleteStaff: (staffId: string) => Promise<void>;
  adminSaveErpMapping: (patch: {
    providerName: string;
    connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
    mappings: {
      hub: WarehouseId;
      erpLocationCode: string;
      erpLocationLabel: string;
      notes: string;
    }[];
  }) => Promise<ErpMappingConfig>;
  adminRunErpDryRun: () => Promise<ErpDryRunPreview>;
  adminSaveSocialChannels: (
    config: Omit<SocialChannelsConfig, 'updatedAt'>
  ) => Promise<SocialChannelsConfig>;
  loadAdminAnalytics: (days: 7 | 14 | 30) => Promise<void>;
  loadAdminFinance: (days: 7 | 30 | 90) => Promise<void>;
  exportAdminFinanceCsv: (days: 7 | 30 | 90) => Promise<void>;
  adminBlockCustomer: (customerId: string, reason: string) => Promise<void>;
  adminUnblockCustomer: (customerId: string) => Promise<void>;
  adminUpdateOrderTracking: (
    orderId: string,
    trackingNumber: string,
    trackingStatus: string
  ) => Promise<void>;
  adminSaveWebsiteConfig: (
    config: Omit<WebsiteConfig, 'updatedAt'>
  ) => Promise<void>;
  adminSaveMarketingConfig: (
    config: Omit<MarketingConfig, 'updatedAt' | 'isDemo'>
  ) => Promise<void>;
  adminCreateProduct: (payload: Record<string, unknown>) => Promise<void>;
  adminUpdateProduct: (productId: string, payload: Record<string, unknown>) => Promise<void>;
  adminUpdateProductGuide: (productId: string, guide: ProductGuide) => Promise<void>;
  adminDeleteProduct: (productId: string) => Promise<void>;
  adminAdjustStock: (
    productId: string,
    variantId: string,
    warehouse: WarehouseId,
    newQuantity: number,
    expectedStockVersion?: number,
    reason?: string
  ) => Promise<void>;
  adminTransferStock: (
    productId: string,
    variantId: string,
    fromWarehouse: WarehouseId,
    toWarehouse: WarehouseId,
    quantity: number
  ) => Promise<void>;
  adminUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    trackingStatus?: string
  ) => Promise<void>;
  adminReassignOrderHub: (orderId: string, warehouse: WarehouseId) => Promise<void>;
  adminCreatePromo: (payload: Record<string, unknown>) => Promise<void>;
  adminTogglePromo: (promoId: string) => Promise<void>;
  adminDeletePromo: (promoId: string) => Promise<void>;
  adminExportCatalog: (format: 'json' | 'csv') => Promise<string>;
  adminPreviewCatalogImport: (
    rows: unknown[],
    allowDuplicateUpdate: boolean
  ) => Promise<{
    valid: boolean;
    reviewDigest: string | null;
    allowDuplicateUpdate: boolean;
    errors: { rowIndex: number; sku?: string; field: string; code: string; message: string }[];
    summary: {
      totalRows: number;
      toCreateDraft: number;
      toUpdateMetadata: number;
      liveStockProtected: boolean;
    };
  }>;
  adminPreviewCsvCatalogImport: (
    csvText: string,
    allowDuplicateUpdate: boolean
  ) => Promise<{
    valid: boolean;
    reviewDigest: string | null;
    allowDuplicateUpdate: boolean;
    parsedRows: Record<string, unknown>[];
    errors: { rowIndex: number; sku?: string; field: string; code: string; message: string }[];
    summary: {
      totalRows: number;
      toCreateDraft: number;
      toUpdateMetadata: number;
      liveStockProtected: boolean;
    };
  }>;
  adminImportCatalog: (
    rows: unknown[],
    allowDuplicateUpdate: boolean,
    reviewDigest: string
  ) => Promise<{ created: number; updated: number; reviewDigest: string; liveStockPreserved: boolean }>;
  adminResetSyntheticDemo: () => Promise<void>;

  // Toasts
  toasts: StoreToast[];
  pushToast: (title: string, detail?: string, tone?: StoreToast['tone']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [runtime, setRuntime] = useState<RuntimeStatus | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const isAdminHash = () =>
    typeof window !== 'undefined' &&
    (window.location.hash === '#admin' ||
      window.location.pathname === '/admin' ||
      new URLSearchParams(window.location.search).get('panel') === 'admin');

  const [view, setViewState] = useState<AppView>(() =>
    isAdminHash() ? 'admin' : 'home'
  );
  const setView = useCallback((nextView: AppView) => {
    setViewState(nextView);
    if (typeof window !== 'undefined') {
      if (nextView === 'admin' && window.location.hash !== '#admin') {
        window.history.replaceState(null, '', '#admin');
      } else if (nextView !== 'admin' && window.location.hash === '#admin') {
        window.history.replaceState(
          null,
          '',
          window.location.pathname === '/admin' ? '/' : window.location.pathname + window.location.search
        );
      }
    }
  }, []);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [cataloguePreset, setCataloguePreset] = useState<CatalogueFilterPreset>({
    category: 'All',
    brand: 'All',
    search: '',
  });
  const [guidesPreset, setGuidesPreset] = useState<GuidesFilterPreset>({
    category: 'All',
    search: '',
    productId: null,
  });
  const [accountInitialTab, setAccountInitialTab] = useState<
    'profile' | 'orders' | 'wishlist' | 'addresses'
  >('orders');
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      if (isAdminHash()) {
        setView('admin');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Auth state held strictly in memory (never localStorage/sessionStorage)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  // Server-authoritative store state
  const [products, setProducts] = useState<Product[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [deliveryPin, setDeliveryPin] = useState<string>('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('');
  const [cartSummary, setCartSummary] = useState<CartQuoteState>(EMPTY_QUOTE);
  const [cartQuoteStatus, setCartQuoteStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const [quoteRetryTick, setQuoteRetryTick] = useState(0);
  const retryCartQuote = useCallback(() => setQuoteRetryTick((n) => n + 1), []);

  // Public storefront config (logo, announcements, SEO, first-order popup)
  const [publicWebsiteConfig, setPublicWebsiteConfig] =
    useState<PublicWebsiteConfig | null>(null);

  // Admin state
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [adminPromos, setAdminPromos] = useState<PromoCode[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminAnalytics, setAdminAnalytics] = useState<AdminAnalyticsSummary | null>(
    null
  );
  const [adminFinanceReport, setAdminFinanceReport] =
    useState<FinanceSettlementSummary | null>(null);
  const [adminCustomers, setAdminCustomers] = useState<AdminCustomerRecord[]>([]);
  const [adminSubscribers, setAdminSubscribers] = useState<FirstOrderSubscriber[]>([]);
  const [adminWebsiteConfig, setAdminWebsiteConfig] = useState<WebsiteConfig | null>(
    null
  );
  const [adminSitemapXml, setAdminSitemapXml] = useState('');
  const [adminRobotsTxt, setAdminRobotsTxt] = useState('');
  const [adminMarketing, setAdminMarketing] = useState<MarketingConfig | null>(null);
  const [adminFeedSummary, setAdminFeedSummary] = useState<{
    activeProducts: number;
    totalActiveSkus: number;
    skusWithImages: number;
    missingImageSkus: number;
  } | null>(null);
  const [adminIntegrations, setAdminIntegrations] = useState<IntegrationStatusCard[]>(
    []
  );
  const [adminStaff, setAdminStaff] = useState<WarehouseStaffRecord[]>([]);
  const [adminErpMapping, setAdminErpMapping] = useState<ErpMappingConfig | null>(
    null
  );
  const [adminSocialChannels, setAdminSocialChannels] =
    useState<SocialChannelsConfig | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const [toasts, setToasts] = useState<StoreToast[]>([]);

  const pushToast = useCallback(
    (title: string, detail?: string, tone: StoreToast['tone'] = 'default') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, detail, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const cfgRes = await apiRequest<{ config: PublicWebsiteConfig }>(
        '/api/config/public'
      );
      setPublicWebsiteConfig(cfgRes.config);
    } catch {
      // Keep storefront running cleanly with built-in defaults
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    setIsLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [healthRes, prodRes, promoRes] = await Promise.all([
        apiRequest<{ ok: boolean; runtime: RuntimeStatus }>('/api/health'),
        apiRequest<{ products: Product[] }>('/api/catalog/products'),
        apiRequest<{ promos: PromoCode[] }>('/api/catalog/promos/public'),
      ]);
      setRuntime(healthRes.runtime);
      setProducts(prodRes.products);
      setPromos(promoRes.promos);
      setSelectedProductId((prev) => prev ?? prodRes.products[0]?.id ?? null);
      void refreshPublicConfig();
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to reach storefront server.'
      );
    } finally {
      setIsLoadingCatalog(false);
    }
  }, [refreshPublicConfig]);

  const loadCustomerPrivateData = useCallback(
    async (token: string, profileDefaultPin?: string) => {
      try {
        const [cartRes, wishRes, addrRes, ordRes] = await Promise.all([
          apiRequest<{ items: CartItem[] }>('/api/cart', { token }),
          apiRequest<{ wishlist: string[] }>('/api/wishlist', { token }),
          apiRequest<{ addresses: SavedAddress[] }>('/api/addresses', { token }),
          apiRequest<{ orders: Order[] }>('/api/orders', { token }),
        ]);
        setCart(cartRes.items);
        setWishlist(wishRes.wishlist);
        setAddresses(addrRes.addresses);
        setOrders(ordRes.orders);
        const defaultSaved =
          addrRes.addresses.find((a) => a.isDefault) ?? addrRes.addresses[0];
        if (defaultSaved?.pinCode) {
          setDeliveryPin(defaultSaved.pinCode);
        } else if (profileDefaultPin) {
          setDeliveryPin(profileDefaultPin);
        }
      } catch (err) {
        pushToast(
          'Sync warning',
          err instanceof Error ? err.message : 'Could not sync account data.',
          'warning'
        );
      }
    },
    [pushToast]
  );

  const loadAdminAnalytics = useCallback(
    async (days: 7 | 14 | 30) => {
      if (!authToken || user?.role !== 'admin') return;
      const res = await apiRequest<{ analytics: AdminAnalyticsSummary }>(
        `/api/admin/analytics?days=${days}`,
        { token: authToken }
      );
      setAdminAnalytics(res.analytics);
    },
    [authToken, user?.role]
  );

  const loadAdminFinance = useCallback(
    async (days: 7 | 30 | 90) => {
      if (!authToken || user?.role !== 'admin') return;
      const res = await apiRequest<{ report: FinanceSettlementSummary }>(
        `/api/admin/finance/settlement?days=${days}`,
        { token: authToken }
      );
      setAdminFinanceReport(res.report);
    },
    [authToken, user?.role]
  );

  const refreshAdminData = useCallback(async () => {
    if (!authToken || user?.role !== 'admin') return;
    setAdminLoading(true);
    setAdminError(null);
    try {
      const [
        res,
        analyticsRes,
        financeRes,
        customersRes,
        webRes,
        mktRes,
        intRes,
        staffRes,
        erpRes,
        socialRes,
      ] = await Promise.all([
        apiRequest<{
          products: Product[];
          orders: Order[];
          promos: PromoCode[];
          auditLogs: AuditLogEntry[];
          runtime: RuntimeStatus;
        }>('/api/admin/overview', { token: authToken }),
        apiRequest<{ analytics: AdminAnalyticsSummary }>(
          '/api/admin/analytics?days=14',
          { token: authToken }
        ),
        apiRequest<{ report: FinanceSettlementSummary }>(
          '/api/admin/finance/settlement?days=30',
          { token: authToken }
        ),
        apiRequest<{
          customers: AdminCustomerRecord[];
          subscribers: FirstOrderSubscriber[];
        }>('/api/admin/customers', { token: authToken }),
        apiRequest<{
          config: WebsiteConfig;
          sitemapXml: string;
          robotsTxt: string;
        }>('/api/admin/website-config', { token: authToken }),
        apiRequest<{
          marketing: MarketingConfig;
          catalogFeedSummary: {
            activeProducts: number;
            totalActiveSkus: number;
            skusWithImages: number;
            missingImageSkus: number;
          };
        }>('/api/admin/marketing', { token: authToken }),
        apiRequest<{ integrations: IntegrationStatusCard[] }>(
          '/api/admin/integrations',
          { token: authToken }
        ),
        apiRequest<{ staff: WarehouseStaffRecord[] }>('/api/admin/staff', {
          token: authToken,
        }),
        apiRequest<{ erpMapping: ErpMappingConfig }>('/api/admin/erp-mapping', {
          token: authToken,
        }),
        apiRequest<{ socialChannels: SocialChannelsConfig }>(
          '/api/admin/social-channels',
          { token: authToken }
        ),
      ]);
      setAdminProducts(res.products);
      setAdminOrders(res.orders);
      setAdminPromos(res.promos);
      setAuditLogs(res.auditLogs);
      setRuntime(res.runtime);
      setAdminAnalytics(analyticsRes.analytics);
      setAdminFinanceReport(financeRes.report);
      setAdminCustomers(customersRes.customers);
      setAdminSubscribers(customersRes.subscribers);
      setAdminWebsiteConfig(webRes.config);
      setAdminSitemapXml(webRes.sitemapXml);
      setAdminRobotsTxt(webRes.robotsTxt);
      setAdminMarketing(mktRes.marketing);
      setAdminFeedSummary(mktRes.catalogFeedSummary);
      setAdminIntegrations(intRes.integrations);
      setAdminStaff(staffRes.staff);
      setAdminErpMapping(erpRes.erpMapping);
      setAdminSocialChannels(socialRes.socialChannels);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Failed to load admin workspace.'
      );
    } finally {
      setAdminLoading(false);
    }
  }, [authToken, user?.role]);

  const loadScopedInventory = useCallback(
    async (
      location?: LocationScope,
      search?: string,
      filter?: 'all' | 'low-stock'
    ) => {
      if (!authToken) {
        throw new Error('Authentication required to view warehouse stock.');
      }
      const params = new URLSearchParams();
      if (location) params.set('location', location);
      if (search && search.trim()) params.set('search', search.trim());
      if (filter && filter !== 'all') params.set('filter', filter);
      const qs = params.toString();
      return apiRequest<ScopedInventoryResponse>(
        `/api/admin/inventory${qs ? `?${qs}` : ''}`,
        { token: authToken }
      );
    },
    [authToken]
  );

  const loadInventoryAuditLogs = useCallback(
    async (location?: LocationScope, limit = 40) => {
      if (!authToken) return [];
      const params = new URLSearchParams();
      if (location) params.set('location', location);
      params.set('limit', String(limit));
      const res = await apiRequest<{ auditLogs: AuditLogEntry[] }>(
        `/api/admin/inventory/audit-logs?${params.toString()}`,
        { token: authToken }
      );
      return res.auditLogs;
    },
    [authToken]
  );

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  // Keep server-authoritative cart quote synced whenever cart or promo changes
  useEffect(() => {
    if (cart.length === 0) {
      setCartSummary(EMPTY_QUOTE);
      setCartQuoteStatus('idle');
      return;
    }
    let cancelled = false;
    setCartQuoteStatus('loading');
    apiRequest<{ quote: CartQuoteState }>('/api/cart/quote', {
      method: 'POST',
      body: { items: cart, promoCode: appliedPromoCode || undefined },
    })
      .then((res) => {
        if (!cancelled) {
          setCartSummary(res.quote);
          setCartQuoteStatus('ready');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCartSummary(EMPTY_QUOTE);
          setCartQuoteStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cart, appliedPromoCode, quoteRetryTick]);

  const openProduct = (productId: string) => {
    setSelectedProductId(productId);
    setView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCatalogue = (preset?: CatalogueFilterPreset) => {
    setCataloguePreset({
      category: preset?.category ?? 'All',
      brand: preset?.brand ?? 'All',
      search: preset?.search ?? '',
      collection: preset?.collection ?? 'All',
      needsReviewOnly: Boolean(preset?.needsReviewOnly),
    });
    setView('catalogue');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openGuides = (preset?: GuidesFilterPreset) => {
    setGuidesPreset({
      category: preset?.category ?? 'All',
      search: preset?.search ?? '',
      productId: preset?.productId ?? null,
    });
    setView('guides');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAccount = (
    tab: 'profile' | 'orders' | 'wishlist' | 'addresses' = 'orders'
  ) => {
    setAccountInitialTab(tab);
    setView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const syncGuestCartToServer = async (token: string, guestCart: CartItem[]) => {
    for (const item of guestCart) {
      try {
        await apiRequest('/api/cart/item', {
          method: 'PUT',
          token,
          body: item,
        });
      } catch {
        // Ignore items that exceed current stock during merge
      }
    }
  };

  const registerCustomer = async (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    defaultPin: string;
    city: string;
    state: string;
  }) => {
    const res = await apiRequest<{ user: AuthUser; token: string }>(
      '/api/auth/register',
      { method: 'POST', body: input }
    );
    setUser(res.user);
    setAuthToken(res.token);
    setDeliveryPin(res.user.defaultPin);
    if (cart.length > 0) {
      await syncGuestCartToServer(res.token, cart);
    }
    await loadCustomerPrivateData(res.token, res.user.defaultPin);
    pushToast('Account created', `Signed in as ${res.user.name}`, 'success');
    return res.user;
  };

  const loginUser = async (email: string, password: string) => {
    const res = await apiRequest<{ user: AuthUser; token: string }>(
      '/api/auth/login',
      { method: 'POST', body: { email, password } }
    );
    setUser(res.user);
    setAuthToken(res.token);
    setDeliveryPin(res.user.defaultPin);
    if (res.user.role === 'customer') {
      if (cart.length > 0) {
        await syncGuestCartToServer(res.token, cart);
      }
      await loadCustomerPrivateData(res.token, res.user.defaultPin);
    } else if (res.user.role === 'admin') {
      const adminRes = await apiRequest<{
        products: Product[];
        orders: Order[];
        promos: PromoCode[];
        auditLogs: AuditLogEntry[];
        runtime: RuntimeStatus;
      }>('/api/admin/overview', { token: res.token });
      setAdminProducts(adminRes.products);
      setAdminOrders(adminRes.orders);
      setAdminPromos(adminRes.promos);
      setAuditLogs(adminRes.auditLogs);
      setRuntime(adminRes.runtime);
    }
    pushToast(
      'Signed in',
      `${res.user.name} (${
        res.user.role === 'admin'
          ? 'Owner / Administrator'
          : res.user.role === 'warehouse_staff'
          ? 'Warehouse Staff'
          : 'Customer'
      })`,
      'success'
    );
    return res.user;
  };

  const loginAdmin = async (email: string, password: string) => {
    const res = await apiRequest<{ user: AuthUser; token: string }>(
      '/api/auth/admin/login',
      { method: 'POST', body: { email, password } }
    );
    setUser(res.user);
    setAuthToken(res.token);
    setDeliveryPin(res.user.defaultPin);
    if (res.user.role === 'admin') {
      const adminRes = await apiRequest<{
        products: Product[];
        orders: Order[];
        promos: PromoCode[];
        auditLogs: AuditLogEntry[];
        runtime: RuntimeStatus;
      }>('/api/admin/overview', { token: res.token });
      setAdminProducts(adminRes.products);
      setAdminOrders(adminRes.orders);
      setAdminPromos(adminRes.promos);
      setAuditLogs(adminRes.auditLogs);
      setRuntime(adminRes.runtime);
      pushToast('Owner signed in', `${res.user.name} (Administrator)`, 'success');
    } else {
      const locs = (res.user.assignedLocations ?? [])
        .map((h) => (h === 'noida' ? 'Noida / Dadri' : 'Bangalore / Malur'))
        .join(', ');
      pushToast(
        'Warehouse staff signed in',
        `${res.user.name} · ${locs || 'No hub assigned'}`,
        'success'
      );
    }
    return res.user;
  };

  const logoutUser = async () => {
    if (authToken) {
      await apiRequest('/api/auth/logout', {
        method: 'POST',
        token: authToken,
      }).catch(() => {});
    }
    setUser(null);
    setAuthToken(null);
    setOrders([]);
    setAddresses([]);
    setCart([]);
    setWishlist([]);
    setAdminProducts([]);
    setAdminOrders([]);
    setAdminPromos([]);
    setAuditLogs([]);
    setAdminAnalytics(null);
    setAdminFinanceReport(null);
    setAdminCustomers([]);
    setAdminSubscribers([]);
    setAdminWebsiteConfig(null);
    setAdminSitemapXml('');
    setAdminRobotsTxt('');
    setAdminMarketing(null);
    setAdminFeedSummary(null);
    setAdminIntegrations([]);
    setAdminStaff([]);
    setAdminErpMapping(null);
    setAdminSocialChannels(null);
    setAppliedPromoCode('');
    setDeliveryPin('');
    pushToast('Signed out', 'Your server session has been terminated.');
  };

  const addToCart = async (
    productId: string,
    variantId: string,
    qty = 1,
    openDrawer = true
  ) => {
    const cleanQty = Math.max(1, Math.floor(qty));
    const existing = cart.find(
      (i) => i.productId === productId && i.variantId === variantId
    );
    const nextQty = (existing?.quantity ?? 0) + cleanQty;

    if (authToken) {
      try {
        const res = await apiRequest<{ items: CartItem[] }>('/api/cart/item', {
          method: 'PUT',
          token: authToken,
          body: { productId, variantId, quantity: nextQty },
        });
        setCart(res.items);
      } catch (err) {
        pushToast(
          'Unable to add item',
          err instanceof Error ? err.message : 'Stock validation failed.',
          'warning'
        );
        return;
      }
    } else {
      // Guest in-memory preview cart validated via server quote
      const prod = products.find((p) => p.id === productId);
      const variant = prod?.variants.find((v) => v.id === variantId);
      if (!prod || !variant) return;
      if (prod.stockVerified !== false) {
        const totalAvail = variant.stock.noida + variant.stock.bangalore;
        if (nextQty > totalAvail) {
          pushToast(
            'Stock limit reached',
            `Only ${totalAvail} unit(s) currently available.`,
            'warning'
          );
          return;
        }
      } else if (nextQty > 50) {
        pushToast(
          'Demo quantity limit',
          'Mock pilot orders allow up to 50 units per item.',
          'warning'
        );
        return;
      }
      setCart((prev) =>
        existing
          ? prev.map((i) =>
              i.variantId === variantId ? { ...i, quantity: nextQty } : i
            )
          : [...prev, { productId, variantId, quantity: nextQty }]
      );
    }

    const prod = products.find((p) => p.id === productId);
    pushToast(
      'Added to bag',
      prod ? getProductDisplayName(prod) : undefined,
      'success'
    );
    if (openDrawer) setIsCartOpen(true);
  };

  const updateCartQuantity = async (
    productId: string,
    variantId: string,
    qty: number
  ) => {
    if (qty <= 0) {
      await removeFromCart(productId, variantId);
      return;
    }
    const cleanQty = Math.floor(qty);
    if (authToken) {
      try {
        const res = await apiRequest<{ items: CartItem[] }>('/api/cart/item', {
          method: 'PUT',
          token: authToken,
          body: { productId, variantId, quantity: cleanQty },
        });
        setCart(res.items);
      } catch (err) {
        pushToast(
          'Quantity rejected',
          err instanceof Error ? err.message : 'Unable to update quantity.',
          'warning'
        );
      }
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.variantId === variantId ? { ...i, quantity: cleanQty } : i
      )
    );
  };

  const removeFromCart = async (_productId: string, variantId: string) => {
    if (authToken) {
      const res = await apiRequest<{ items: CartItem[] }>(
        `/api/cart/item/${encodeURIComponent(variantId)}`,
        { method: 'DELETE', token: authToken }
      );
      setCart(res.items);
      return;
    }
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const clearCart = async () => {
    if (authToken) {
      await apiRequest('/api/cart', { method: 'DELETE', token: authToken });
    }
    setCart([]);
    setAppliedPromoCode('');
  };

  const toggleWishlist = async (productId: string) => {
    if (authToken) {
      const res = await apiRequest<{ wishlist: string[] }>(
        `/api/wishlist/${encodeURIComponent(productId)}`,
        { method: 'POST', token: authToken }
      );
      setWishlist(res.wishlist);
      pushToast(
        res.wishlist.includes(productId)
          ? 'Saved to wishlist'
          : 'Removed from wishlist',
        undefined,
        'success'
      );
      return;
    }
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      pushToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const saveAddress = async (input: {
    label: string;
    fullName: string;
    phone: string;
    email: string;
    line1: string;
    city: string;
    state: string;
    pinCode: string;
    isDefault: boolean;
  }) => {
    const res = await apiRequest<{ address: SavedAddress }>('/api/addresses', {
      method: 'POST',
      token: authToken,
      body: input,
    });
    if (authToken) {
      const list = await apiRequest<{ addresses: SavedAddress[] }>('/api/addresses', {
        token: authToken,
      });
      setAddresses(list.addresses);
      const preferred =
        list.addresses.find((a) => a.isDefault) ?? list.addresses[0];
      if (preferred?.pinCode) {
        setDeliveryPin(preferred.pinCode);
      }
    }
    pushToast('Address saved', `${input.label} (${input.pinCode})`, 'success');
    return res.address;
  };

  const deleteAddress = async (addressId: string) => {
    await apiRequest(`/api/addresses/${encodeURIComponent(addressId)}`, {
      method: 'DELETE',
      token: authToken,
    });
    setAddresses((prev) => prev.filter((a) => a.id !== addressId));
    pushToast('Address removed');
  };

  const placeOrder = async ({
    address,
    paymentMethod,
    idempotencyKey,
  }: {
    address: CustomerAddress;
    paymentMethod: PaymentMethod;
    idempotencyKey: string;
  }) => {
    const res = await apiRequest<{ order: Order; replayed: boolean }>(
      '/api/orders/checkout',
      {
        method: 'POST',
        token: authToken,
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          items: cart,
          address,
          paymentMethod,
          promoCode: appliedPromoCode || undefined,
          idempotencyKey,
        },
      }
    );

    setCart([]);
    setAppliedPromoCode('');
    setDeliveryPin(address.pinCode);
    await refreshCatalog();
    if (authToken) {
      await loadCustomerPrivateData(authToken);
    }
    pushToast(
      res.replayed ? 'Duplicate submission prevented' : 'Order recorded (Mock)',
      `Order ${res.order.id} allocated to ${
        res.order.warehouse === 'noida' ? 'Dadri / UP' : 'Malur / Bengaluru'
      } Hub`,
      'success'
    );
    return res;
  };

  const cancelOrder = async (orderId: string) => {
    const res = await apiRequest<{ order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/cancel`,
      { method: 'POST', token: authToken }
    );
    await refreshCatalog();
    if (authToken) await loadCustomerPrivateData(authToken);
    pushToast(
      'Order cancelled',
      `${orderId} · ${res.order.paymentStatus} · mock stock restored`,
      'success'
    );
  };

  const requestOrderReturn = async (
    orderId: string,
    payload: {
      reason: string;
      resolution: ReturnRequest['resolution'];
      notes: string;
    }
  ) => {
    await apiRequest<{ order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/return`,
      { method: 'POST', token: authToken, body: payload }
    );
    if (authToken) await loadCustomerPrivateData(authToken);
    pushToast('Return requested', `Return logged for ${orderId}`, 'success');
  };

  // ==================== ADMIN MUTATIONS ====================
  const adminCreateProduct = async (payload: Record<string, unknown>) => {
    await apiRequest('/api/admin/products', {
      method: 'POST',
      token: authToken,
      body: payload,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Product created', undefined, 'success');
  };

  const adminUpdateProduct = async (
    productId: string,
    payload: Record<string, unknown>
  ) => {
    await apiRequest(`/api/admin/products/${encodeURIComponent(productId)}`, {
      method: 'PUT',
      token: authToken,
      body: payload,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Product updated', undefined, 'success');
  };

  const adminUpdateProductGuide = async (
    productId: string,
    guide: ProductGuide
  ) => {
    await apiRequest(`/api/admin/products/${encodeURIComponent(productId)}/guide`, {
      method: 'PUT',
      token: authToken,
      body: {
        summary: guide.summary,
        howToUseSteps: guide.howToUseSteps,
        assemblySteps: guide.assemblySteps,
        careAndMaintenance: guide.careAndMaintenance,
        safetyNotes: guide.safetyNotes,
        faqs: guide.faqs,
        approvedVideoUrl: guide.approvedVideoUrl || '',
        videoTitle: guide.videoTitle || '',
        isDemoGuide: guide.isDemoGuide,
      },
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Product guide saved', 'Storefront guide & video updated.', 'success');
  };

  const adminDeleteProduct = async (productId: string) => {
    await apiRequest(`/api/admin/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      token: authToken,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Product removed');
  };

  const adminAdjustStock = async (
    productId: string,
    variantId: string,
    warehouse: WarehouseId,
    newQuantity: number,
    expectedStockVersion?: number,
    reason?: string
  ) => {
    await apiRequest('/api/admin/inventory/adjust', {
      method: 'POST',
      token: authToken,
      body: {
        productId,
        variantId,
        warehouse,
        newQuantity,
        ...(expectedStockVersion !== undefined ? { expectedStockVersion } : {}),
        ...(reason && reason.trim() ? { reason: reason.trim() } : {}),
      },
    });
    if (user?.role === 'admin') {
      await Promise.all([refreshAdminData(), refreshCatalog()]);
    } else {
      await refreshCatalog();
    }
  };

  const adminTransferStock = async (
    productId: string,
    variantId: string,
    fromWarehouse: WarehouseId,
    toWarehouse: WarehouseId,
    quantity: number
  ) => {
    await apiRequest('/api/admin/inventory/transfer', {
      method: 'POST',
      token: authToken,
      body: { productId, variantId, fromWarehouse, toWarehouse, quantity },
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Stock transferred', `${quantity} unit(s) moved cleanly`, 'success');
  };

  const adminUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    trackingStatus?: string
  ) => {
    await apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      token: authToken,
      body: { status, trackingStatus },
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Order updated', `${orderId} → ${status}`, 'success');
  };

  const adminReassignOrderHub = async (orderId: string, warehouse: WarehouseId) => {
    await apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/warehouse`, {
      method: 'PATCH',
      token: authToken,
      body: { warehouse },
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Hub reassigned', `${orderId} → ${warehouse}`, 'success');
  };

  const adminCreatePromo = async (payload: Record<string, unknown>) => {
    await apiRequest('/api/admin/promos', {
      method: 'POST',
      token: authToken,
      body: payload,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Promotion created', undefined, 'success');
  };

  const adminTogglePromo = async (promoId: string) => {
    await apiRequest(`/api/admin/promos/${encodeURIComponent(promoId)}/toggle`, {
      method: 'PATCH',
      token: authToken,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
  };

  const adminDeletePromo = async (promoId: string) => {
    await apiRequest(`/api/admin/promos/${encodeURIComponent(promoId)}`, {
      method: 'DELETE',
      token: authToken,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Promotion deleted');
  };

  const adminExportCatalog = async (format: 'json' | 'csv') => {
    const res = await apiRequest<unknown>(
      `/api/admin/catalog/export?format=${format}`,
      { token: authToken }
    );
    await refreshAdminData();
    return typeof res === 'string' ? res : JSON.stringify(res, null, 2);
  };

  const adminPreviewCatalogImport = async (
    rows: unknown[],
    allowDuplicateUpdate: boolean
  ) => {
    return apiRequest<{
      valid: boolean;
      reviewDigest: string | null;
      allowDuplicateUpdate: boolean;
      errors: { rowIndex: number; sku?: string; field: string; code: string; message: string }[];
      summary: {
        totalRows: number;
        toCreateDraft: number;
        toUpdateMetadata: number;
        liveStockProtected: boolean;
      };
    }>('/api/admin/catalog/import/preview', {
      method: 'POST',
      token: authToken,
      body: { rows, allowDuplicateUpdate },
    });
  };

  const adminImportCatalog = async (
    rows: unknown[],
    allowDuplicateUpdate: boolean,
    reviewDigest: string
  ) => {
    const res = await apiRequest<{
      created: number;
      updated: number;
      reviewDigest: string;
      liveStockPreserved: boolean;
    }>('/api/admin/catalog/import/commit', {
      method: 'POST',
      token: authToken,
      body: { rows, allowDuplicateUpdate, reviewDigest },
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast(
      'Catalog import committed',
      `${res.created} draft created, ${res.updated} metadata updated (live hub stock preserved)`,
      'success'
    );
    return res;
  };

  const exportAdminFinanceCsv = async (days: 7 | 30 | 90) => {
    if (!authToken) return;
    const response = await fetch(`/api/admin/finance/export?days=${days}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!response.ok) {
      throw new Error(`Export failed (${response.status})`);
    }
    const csvText = await response.text();
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `manogyam-settlement-estimate-${days}d.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast('Settlement CSV exported', `${days}-day demo estimate report downloaded.`, 'success');
    await refreshAdminData();
  };

  const adminBlockCustomer = async (customerId: string, reason: string) => {
    await apiRequest(`/api/admin/customers/${encodeURIComponent(customerId)}/block`, {
      method: 'POST',
      token: authToken,
      body: { reason },
    });
    await refreshAdminData();
    pushToast('Customer blocked', 'Storefront login and checkout restricted.', 'warning');
  };

  const adminUnblockCustomer = async (customerId: string) => {
    await apiRequest(`/api/admin/customers/${encodeURIComponent(customerId)}/unblock`, {
      method: 'POST',
      token: authToken,
    });
    await refreshAdminData();
    pushToast('Customer unblocked', 'Access restored for this storefront.', 'success');
  };

  const adminUpdateOrderTracking = async (
    orderId: string,
    trackingNumber: string,
    trackingStatus: string
  ) => {
    await apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/tracking`, {
      method: 'PATCH',
      token: authToken,
      body: { trackingNumber, trackingStatus },
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Tracking updated', `${orderId} · ${trackingNumber}`, 'success');
  };

  const adminSaveWebsiteConfig = async (
    config: Omit<WebsiteConfig, 'updatedAt'>
  ) => {
    const res = await apiRequest<{
      config: WebsiteConfig;
      sitemapXml: string;
      robotsTxt: string;
    }>('/api/admin/website-config', {
      method: 'PUT',
      token: authToken,
      body: config,
    });
    setAdminWebsiteConfig(res.config);
    setAdminSitemapXml(res.sitemapXml);
    setAdminRobotsTxt(res.robotsTxt);
    await refreshPublicConfig();
    pushToast('Website & SEO saved', 'Storefront logo, SEO & popup updated live.', 'success');
  };

  const adminSaveMarketingConfig = async (
    config: Omit<MarketingConfig, 'updatedAt' | 'isDemo'>
  ) => {
    const res = await apiRequest<{ marketing: MarketingConfig }>(
      '/api/admin/marketing',
      {
        method: 'PUT',
        token: authToken,
        body: config,
      }
    );
    setAdminMarketing(res.marketing);
    await refreshAdminData();
    pushToast('Marketing settings saved', 'Meta Ads workspace updated (disconnected/test mode).', 'success');
  };

  const adminPreviewCsvCatalogImport = async (
    csvText: string,
    allowDuplicateUpdate: boolean
  ) => {
    return apiRequest<{
      valid: boolean;
      reviewDigest: string | null;
      allowDuplicateUpdate: boolean;
      parsedRows: Record<string, unknown>[];
      errors: { rowIndex: number; sku?: string; field: string; code: string; message: string }[];
      summary: {
        totalRows: number;
        toCreateDraft: number;
        toUpdateMetadata: number;
        liveStockProtected: boolean;
      };
    }>('/api/admin/catalog/import/csv-preview', {
      method: 'POST',
      token: authToken,
      body: { csvText, allowDuplicateUpdate },
    });
  };

  const adminSaveSocialChannels = async (
    config: Omit<SocialChannelsConfig, 'updatedAt'>
  ) => {
    const res = await apiRequest<{ socialChannels: SocialChannelsConfig }>(
      '/api/admin/social-channels',
      { method: 'PUT', token: authToken, body: config }
    );
    setAdminSocialChannels(res.socialChannels);
    const [intRes] = await Promise.all([
      apiRequest<{ integrations: IntegrationStatusCard[] }>(
        '/api/admin/integrations',
        { token: authToken }
      ),
      refreshPublicConfig(),
    ]);
    setAdminIntegrations(intRes.integrations);
    pushToast(
      'Social channels saved',
      'Instagram & YouTube links updated (disconnected/test mode).',
      'success'
    );
    return res.socialChannels;
  };

  const adminCreateStaff = async (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    assignedLocations: WarehouseId[];
    active: boolean;
  }) => {
    const res = await apiRequest<{ staff: WarehouseStaffRecord }>(
      '/api/admin/staff',
      { method: 'POST', token: authToken, body: input }
    );
    await refreshAdminData();
    pushToast('Staff account created', `${res.staff.name}`, 'success');
    return res.staff;
  };

  const adminUpdateStaff = async (
    staffId: string,
    patch: {
      fullName?: string;
      phone?: string;
      assignedLocations?: WarehouseId[];
      active?: boolean;
      newPassword?: string;
    }
  ) => {
    const res = await apiRequest<{
      staff: WarehouseStaffRecord;
      revokedSessions: number;
    }>(`/api/admin/staff/${encodeURIComponent(staffId)}`, {
      method: 'PUT',
      token: authToken,
      body: patch,
    });
    await refreshAdminData();
    pushToast(
      'Staff access updated',
      res.revokedSessions > 0
        ? `Updated ${res.staff.name} (${res.revokedSessions} active session(s) signed out)`
        : `Updated ${res.staff.name}`,
      'success'
    );
    return res;
  };

  const adminDeleteStaff = async (staffId: string) => {
    await apiRequest(`/api/admin/staff/${encodeURIComponent(staffId)}`, {
      method: 'DELETE',
      token: authToken,
    });
    await refreshAdminData();
    pushToast('Staff account removed');
  };

  const adminSaveErpMapping = async (patch: {
    providerName: string;
    connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
    mappings: {
      hub: WarehouseId;
      erpLocationCode: string;
      erpLocationLabel: string;
      notes: string;
    }[];
  }) => {
    const res = await apiRequest<{ erpMapping: ErpMappingConfig }>(
      '/api/admin/erp-mapping',
      { method: 'PUT', token: authToken, body: patch }
    );
    setAdminErpMapping(res.erpMapping);
    await refreshAdminData();
    pushToast(
      'ERP mapping saved',
      'Strict 1:1 Noida/Bangalore hub mapping updated (mock/disconnected).',
      'success'
    );
    return res.erpMapping;
  };

  const adminRunErpDryRun = async () => {
    const res = await apiRequest<{ preview: ErpDryRunPreview }>(
      '/api/admin/erp-mapping/dry-run',
      { method: 'POST', token: authToken }
    );
    await refreshAdminData();
    pushToast(
      'ERP dry-run completed',
      'Preview only — no live stock or external ERP updated.',
      'success'
    );
    return res.preview;
  };

  const adminResetSyntheticDemo = async () => {
    await apiRequest('/api/admin/synthetic/reset', {
      method: 'POST',
      token: authToken,
    });
    await Promise.all([refreshAdminData(), refreshCatalog()]);
    pushToast('Synthetic demo reset', 'Seed catalog and stock restored.', 'success');
  };

  const cartItemCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );

  return (
    <StoreContext.Provider
      value={{
        runtime,
        publicWebsiteConfig,
        refreshPublicConfig,
        isLoadingCatalog,
        catalogError,
        refreshCatalog,
        view,
        setView,
        selectedProductId,
        openProduct,
        openCatalogue,
        cataloguePreset,
        setCataloguePreset,
        openGuides,
        guidesPreset,
        setGuidesPreset,
        accountInitialTab,
        openAccount,
        isCartOpen,
        setIsCartOpen,
        user,
        authToken,
        registerCustomer,
        loginUser,
        loginAdmin,
        logoutUser,
        products,
        promos,
        orders,
        addresses,
        cart,
        wishlist,
        deliveryPin,
        setDeliveryPin,
        appliedPromoCode,
        setAppliedPromoCode,
        cartItemCount,
        cartSummary,
        cartQuoteStatus,
        retryCartQuote,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        toggleWishlist,
        saveAddress,
        deleteAddress,
        placeOrder,
        cancelOrder,
        requestOrderReturn,
        adminProducts,
        adminOrders,
        adminPromos,
        auditLogs,
        adminAnalytics,
        adminFinanceReport,
        adminCustomers,
        adminSubscribers,
        adminWebsiteConfig,
        adminSitemapXml,
        adminRobotsTxt,
        adminMarketing,
        adminFeedSummary,
        adminIntegrations,
        adminStaff,
        adminErpMapping,
        adminSocialChannels,
        adminLoading,
        adminError,
        refreshAdminData,
        loadScopedInventory,
        loadInventoryAuditLogs,
        adminCreateStaff,
        adminUpdateStaff,
        adminDeleteStaff,
        adminSaveErpMapping,
        adminRunErpDryRun,
        adminSaveSocialChannels,
        loadAdminAnalytics,
        loadAdminFinance,
        exportAdminFinanceCsv,
        adminBlockCustomer,
        adminUnblockCustomer,
        adminUpdateOrderTracking,
        adminSaveWebsiteConfig,
        adminSaveMarketingConfig,
        adminCreateProduct,
        adminUpdateProduct,
        adminUpdateProductGuide,
        adminDeleteProduct,
        adminAdjustStock,
        adminTransferStock,
        adminUpdateOrderStatus,
        adminReassignOrderHub,
        adminCreatePromo,
        adminTogglePromo,
        adminDeletePromo,
        adminExportCatalog,
        adminPreviewCatalogImport,
        adminPreviewCsvCatalogImport,
        adminImportCatalog,
        adminResetSyntheticDemo,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
