import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Boxes,
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  Globe,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Package,
  PlugZap,
  Plus,
  ReceiptIndianRupee,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../utils/api';
import { AdminGuidesPanel } from './AdminGuidesPanel';
import { AdminCustomersPanel } from './admin/AdminCustomersPanel';
import { AdminFinancePanel } from './admin/AdminFinancePanel';
import { AdminIntegrationsPanel } from './admin/AdminIntegrationsPanel';
import { AdminMarketingPanel } from './admin/AdminMarketingPanel';
import { AdminOverviewPanel } from './admin/AdminOverviewPanel';
import { AdminStaffPanel } from './admin/AdminStaffPanel';
import { AdminWarehouseStockPanel } from './admin/AdminWarehouseStockPanel';
import { AdminWebsiteSeoPanel } from './admin/AdminWebsiteSeoPanel';
import { parseApprovedVideoUrl } from '../utils/video';
import {
  BrandName,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  RetailUnitType,
  WarehouseId,
} from '../types/store';
import {
  formatINR,
  getAvailableStock,
  getDiscountPercent,
} from '../utils/commerce';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'returns'
  | 'inventory'
  | 'customers'
  | 'products'
  | 'guides'
  | 'import-export'
  | 'marketing'
  | 'promotions'
  | 'finance'
  | 'website-seo'
  | 'integrations'
  | 'staff'
  | 'audit';

type OrderFilter =
  | 'all'
  | 'pending'
  | 'in_transit'
  | 'delivered'
  | 'returns'
  | 'cancelled';

interface VariantFormRow {
  id?: string;
  sku: string;
  label: string;
  attribute: string;
  mrp: string;
  sellingPrice: string;
  gstRate: 12 | 18;
  noidaStock: string;
  bangaloreStock: string;
  reorderThreshold: number;
  existingNoida?: number;
  existingBangalore?: number;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Packed',
  'Dispatched',
  'Delivered',
  'Return Requested',
  'Return Approved',
  'Refunded',
  'Cancelled',
];

const SAMPLE_IMPORT_CSV = [
  'name,brand,category,unitType,sku,variantLabel,hsnCode,mrp,sellingPrice,gstRate,image,status',
  'Manogyam Core Ab Roller Wheel,Manogyam,Fitness Accessories,piece,MNG-ABR-001-BLK,Dual-Wheel Grip (1 Piece),95069190,1299,799,18,,draft',
  'Manogyam Skipping Rope Weighted,Manogyam,Fitness Accessories,piece,MNG-SRP-002-BLK,Foam Handle Steel Cable,95069190,699,399,18,,draft',
].join('\n');

const SAMPLE_IMPORT_JSON = JSON.stringify(
  [
    {
      name: 'Manogyam Core Ab Roller Wheel',
      brand: 'Manogyam',
      category: 'Fitness Accessories',
      unitType: 'piece',
      sku: 'MNG-ABR-001-BLK',
      variantLabel: 'Dual-Wheel Grip (1 Piece)',
      hsnCode: '95069190',
      mrp: 1299,
      sellingPrice: 799,
      gstRate: 18,
      status: 'draft',
    },
  ],
  null,
  2
);

interface NavItemDef {
  id: AdminTab;
  label: string;
  icon: React.ReactNode;
}

interface NavGroupDef {
  title: string;
  items: NavItemDef[];
}

export function AdminDashboard() {
  const {
    user,
    authToken,
    runtime,
    loginAdmin,
    logoutUser,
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
    setView,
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
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [analyticsDays, setAnalyticsDays] = useState<7 | 14 | 30>(14);
  const [financeDays, setFinanceDays] = useState<7 | 30 | 90>(30);
  const [searchQuery, setSearchQuery] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('All');
  const [productReviewOnly, setProductReviewOnly] = useState(false);
  const [productVisibleCount, setProductVisibleCount] = useState(25);
  const [hubFilter, setHubFilter] = useState<'all' | 'low-stock'>('all');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');

  // Admin Login Gate state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  // Tracking edit modal state
  const [trackingOrder, setTrackingOrder] = useState<Order | null>(null);
  const [trackingNumberInput, setTrackingNumberInput] = useState('');
  const [trackingStatusInput, setTrackingStatusInput] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  // Product modal state (multi-variant + photo URL preview + category)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formName, setFormName] = useState('');
  const [formBrand, setFormBrand] = useState<BrandName>('Manogyam');
  const [formCategory, setFormCategory] = useState<ProductCategory>(
    'Fitness Accessories'
  );
  const [formUnitType, setFormUnitType] = useState<RetailUnitType>('piece');
  const [formHsn, setFormHsn] = useState('95069190');
  const [formImage, setFormImage] = useState('');
  const [formShortDesc, setFormShortDesc] = useState('');
  const [formStatus, setFormStatus] = useState<'active' | 'draft'>('draft');
  const [formVariants, setFormVariants] = useState<VariantFormRow[]>([]);
  const [modalError, setModalError] = useState<string | null>(null);

  // Stock transfer modal
  const [transferTarget, setTransferTarget] = useState<{
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    noida: number;
    bangalore: number;
  } | null>(null);
  const [transferFrom, setTransferFrom] = useState<WarehouseId>('noida');
  const [transferQty, setTransferQty] = useState('5');

  // Promo create form
  const [promoCode, setPromoCode] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'flat'>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinOrder, setPromoMinOrder] = useState('999');
  const [promoExpiry, setPromoExpiry] = useState('2027-06-30');
  const [promoErr, setPromoErr] = useState<string | null>(null);

  // Import/Export state (staged CSV or JSON preview -> SHA-256 commit)
  const [importMode, setImportMode] = useState<'csv' | 'json'>('csv');
  const [importText, setImportText] = useState(SAMPLE_IMPORT_CSV);
  const [allowDuplicateUpdate, setAllowDuplicateUpdate] = useState(false);
  const [stagedRows, setStagedRows] = useState<unknown[] | null>(null);
  const [importPreview, setImportPreview] = useState<{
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
  } | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [exportedPreview, setExportedPreview] = useState<string | null>(null);
  const [mediaManifest, setMediaManifest] = useState<{
    summary: { uniqueProducts: number; uniqueImages: number };
    totalAssetRefs: number;
    hostingMode: string;
    targetLocalDirectory: string;
    assets: {
      productId: string;
      productName: string;
      index: number;
      sourceUrl: string;
      localAsset: string;
      targetLocalPath: string;
    }[];
  } | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);

  const isOwner = user?.role === 'admin';
  const isWarehouseStaff = user?.role === 'warehouse_staff';
  const isPortalAuthorized = isOwner || isWarehouseStaff;

  useEffect(() => {
    if (isOwner) {
      refreshAdminData();
    } else if (isWarehouseStaff) {
      setActiveTab('inventory');
    }
  }, [isOwner, isWarehouseStaff, refreshAdminData]);

  const linkedVideosCount = useMemo(
    () =>
      adminProducts.filter((p) => {
        const parsed = parseApprovedVideoUrl(p.guide?.approvedVideoUrl);
        return Boolean(parsed && parsed !== 'INVALID');
      }).length,
    [adminProducts]
  );

  // Derived KPIs (hooks before conditional return)
  const metrics = useMemo(() => {
    let totalSkus = 0;
    let noidaUnits = 0;
    let blrUnits = 0;
    let lowStockCount = 0;

    for (const p of adminProducts) {
      for (const v of p.variants) {
        totalSkus += 1;
        const nAvail = getAvailableStock(v.stock, 'noida');
        const bAvail = getAvailableStock(v.stock, 'bangalore');
        noidaUnits += nAvail;
        blrUnits += bAvail;
        if (
          nAvail <= v.stock.reorderThreshold ||
          bAvail <= v.stock.reorderThreshold
        ) {
          lowStockCount += 1;
        }
      }
    }

    const openReturns = adminOrders.filter(
      (o) => o.status === 'Return Requested' || o.status === 'Return Approved'
    ).length;

    return { totalSkus, noidaUnits, blrUnits, lowStockCount, openReturns };
  }, [adminProducts, adminOrders]);

  const inventoryRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminProducts
      .flatMap((p) =>
        p.variants.map((v) => {
          const noidaAvail = getAvailableStock(v.stock, 'noida');
          const blrAvail = getAvailableStock(v.stock, 'bangalore');
          const isLow =
            noidaAvail <= v.stock.reorderThreshold ||
            blrAvail <= v.stock.reorderThreshold;
          return {
            product: p,
            variant: v,
            noidaAvail,
            blrAvail,
            totalAvail: noidaAvail + blrAvail,
            isLow,
          };
        })
      )
      .filter((row) => {
        if (hubFilter === 'low-stock' && !row.isLow) return false;
        if (!q) return true;
        return (
          row.product.name.toLowerCase().includes(q) ||
          row.variant.sku.toLowerCase().includes(q) ||
          row.product.brand.toLowerCase().includes(q)
        );
      });
  }, [adminProducts, searchQuery, hubFilter]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminOrders.filter((ord) => {
      if (orderFilter === 'pending') {
        if (ord.status !== 'Confirmed' && ord.status !== 'Packed') return false;
      } else if (orderFilter === 'in_transit') {
        if (ord.status !== 'Dispatched') return false;
      } else if (orderFilter === 'delivered') {
        if (ord.status !== 'Delivered') return false;
      } else if (orderFilter === 'returns') {
        if (
          ord.status !== 'Return Requested' &&
          ord.status !== 'Return Approved' &&
          ord.status !== 'Refunded'
        ) {
          return false;
        }
      } else if (orderFilter === 'cancelled') {
        if (ord.status !== 'Cancelled') return false;
      }
      if (!q) return true;
      return (
        ord.id.toLowerCase().includes(q) ||
        ord.customer.fullName.toLowerCase().includes(q) ||
        ord.customer.pinCode.toLowerCase().includes(q) ||
        (ord.trackingNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [adminOrders, orderFilter, searchQuery]);

  const returnQueueOrders = useMemo(
    () =>
      adminOrders.filter(
        (o) =>
          o.status === 'Return Requested' ||
          o.status === 'Return Approved' ||
          o.status === 'Refunded' ||
          Boolean(o.returnRequest)
      ),
    [adminOrders]
  );

  const navGroups: NavGroupDef[] = useMemo(() => {
    if (isWarehouseStaff) {
      return [
        {
          title: 'Warehouse Operations',
          items: [
            {
              id: 'inventory',
              label: 'Warehouse Stock',
              icon: <Boxes className="w-4 h-4" />,
            },
          ],
        },
      ];
    }
    return [
      {
        title: 'Overview',
        items: [
          {
            id: 'overview',
            label: 'Summary',
            icon: <LayoutDashboard className="w-4 h-4" />,
          },
        ],
      },
      {
        title: 'Operations',
        items: [
          {
            id: 'orders',
            label: 'Orders & Tracking',
            icon: <ClipboardList className="w-4 h-4" />,
          },
          {
            id: 'returns',
            label: `Returns Queue${metrics.openReturns > 0 ? ` (${metrics.openReturns})` : ''}`,
            icon: <Undo2 className="w-4 h-4" />,
          },
          {
            id: 'inventory',
            label: 'Warehouse Stock',
            icon: <Boxes className="w-4 h-4" />,
          },
          {
            id: 'customers',
            label: 'Customers',
            icon: <Users className="w-4 h-4" />,
          },
        ],
      },
      {
        title: 'Catalogue',
        items: [
          {
            id: 'products',
            label: 'Products & Variants',
            icon: <Package className="w-4 h-4" />,
          },
          {
            id: 'guides',
            label: 'Guides & Videos',
            icon: <BookOpen className="w-4 h-4" />,
          },
          {
            id: 'import-export',
            label: 'CSV Import / Export',
            icon: <FileSpreadsheet className="w-4 h-4" />,
          },
        ],
      },
      {
        title: 'Growth',
        items: [
          {
            id: 'marketing',
            label: 'Marketing & Meta',
            icon: <Megaphone className="w-4 h-4" />,
          },
          {
            id: 'promotions',
            label: 'Promotions',
            icon: <Tag className="w-4 h-4" />,
          },
          {
            id: 'finance',
            label: 'Finance & Payouts',
            icon: <ReceiptIndianRupee className="w-4 h-4" />,
          },
        ],
      },
      {
        title: 'Store Setup',
        items: [
          {
            id: 'staff',
            label: 'Staff Access',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
          {
            id: 'website-seo',
            label: 'Website, Logo & SEO',
            icon: <Globe className="w-4 h-4" />,
          },
          {
            id: 'integrations',
            label: 'Integrations',
            icon: <PlugZap className="w-4 h-4" />,
          },
          {
            id: 'audit',
            label: 'Audit Trail',
            icon: <History className="w-4 h-4" />,
          },
        ],
      },
    ];
  }, [isWarehouseStaff, metrics.openReturns]);

  const flatNavItems = useMemo(
    () => navGroups.flatMap((g) => g.items),
    [navGroups]
  );

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      await loginAdmin(adminEmail, adminPassword);
      setAdminPassword('');
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Admin authentication failed.'
      );
    } finally {
      setLoginBusy(false);
    }
  };

  // Strict RBAC Gate: Never expose Seller/Warehouse UI without verified server session
  if (!isPortalAuthorized) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-lg bg-[#111315] text-white flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <button
              type="button"
              onClick={() => setView('home')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525860] hover:text-[#111315] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Storefront</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-[#111315]">
              Manogyam Seller &amp; Warehouse Portal Sign-In
            </h1>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              Owners sign in for full seller operations. Assigned warehouse staff sign in to view and update only their own hub inventory (Noida / Dadri or Bangalore / Malur), enforced on the server.
            </p>
          </div>

          {user && user.role === 'customer' && (
            <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] flex items-center justify-between gap-2">
              <span>Currently signed in as Customer ({user.email}).</span>
              <button
                type="button"
                onClick={logoutUser}
                className="underline font-semibold shrink-0 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          )}

          {runtime && !runtime.adminConfigured && (
            <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg text-xs text-[#4B5563] leading-relaxed">
              <strong className="text-[#111315]">Server setup note:</strong> Set{' '}
              <code className="font-mono">ADMIN_EMAIL</code> and{' '}
              <code className="font-mono">ADMIN_PASSWORD</code> in server secrets
              (or run <code className="font-mono">npm run admin:provision</code>{' '}
              with PostgreSQL) to sign in as owner.
            </div>
          )}

          <form onSubmit={handleAdminSignIn} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Owner or Staff Email
              </label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="owner@manogyam.local"
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>

            {loginError && (
              <p className="text-xs font-medium text-[#B91C1C]">{loginError}</p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#111315] hover:bg-[#0F5132] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {loginBusy ? 'Verifying Access...' : 'Sign In to Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const openCreateProductModal = () => {
    setEditingProduct(null);
    setModalError(null);
    setFormName('');
    setFormBrand('Manogyam');
    setFormCategory('Fitness Accessories');
    setFormUnitType('piece');
    setFormHsn('95069190');
    setFormImage('');
    setFormShortDesc('');
    setFormStatus('draft');
    setFormVariants([
      {
        sku: `MNG-NEW-${Math.floor(100 + Math.random() * 899)}`,
        label: 'Standard (1 Piece)',
        attribute: '1 Piece',
        mrp: '1499',
        sellingPrice: '999',
        gstRate: 18,
        noidaStock: '25',
        bangaloreStock: '20',
        reorderThreshold: 10,
      },
    ]);
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setModalError(null);
    setFormName(prod.name);
    setFormBrand(prod.brand);
    setFormCategory(prod.category);
    setFormUnitType(prod.unitType);
    setFormHsn(prod.hsnCode);
    setFormImage(prod.image ?? '');
    setFormShortDesc(prod.shortDescription ?? '');
    setFormStatus(prod.status);
    setFormVariants(
      prod.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        label: v.label,
        attribute: v.attribute,
        mrp: String(v.mrp),
        sellingPrice: String(v.sellingPrice),
        gstRate: v.gstRate,
        noidaStock: String(v.stock.noida),
        bangaloreStock: String(v.stock.bangalore),
        reorderThreshold: v.stock.reorderThreshold,
        existingNoida: v.stock.noida,
        existingBangalore: v.stock.bangalore,
      }))
    );
    setProductModalOpen(true);
  };

  const addVariantRow = () => {
    setFormVariants((prev) => [
      ...prev,
      {
        sku: `${(formBrand === 'Manogyam' ? 'MNG' : 'QF')}-VAR-${Math.floor(100 + Math.random() * 899)}`,
        label: `Option ${prev.length + 1}`,
        attribute: `Variant ${prev.length + 1}`,
        mrp: prev[0]?.mrp ?? '1499',
        sellingPrice: prev[0]?.sellingPrice ?? '999',
        gstRate: prev[0]?.gstRate ?? 18,
        noidaStock: '0',
        bangaloreStock: '0',
        reorderThreshold: 10,
      },
    ]);
  };

  const updateVariantRow = (idx: number, patch: Partial<VariantFormRow>) => {
    setFormVariants((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const removeVariantRow = (idx: number) => {
    if (formVariants.length <= 1) return;
    setFormVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    try {
      if (formVariants.length === 0) {
        setModalError('At least one variant/SKU is required.');
        return;
      }

      if (editingProduct) {
        // Metadata-only update: NEVER send stock quantities for existing variants.
        const metadataPayload = {
          name: formName.trim(),
          brand: formBrand,
          category: formCategory,
          unitType: formUnitType,
          shortDescription:
            formShortDesc.trim() ||
            `${formBrand} ${formCategory} sold per retail ${formUnitType}.`,
          description:
            editingProduct.description ||
            `${formName.trim()} — ${formBrand} retail ${formUnitType}.`,
          image: formImage.trim() || undefined,
          featured: editingProduct.featured,
          hsnCode: formHsn.trim(),
          warranty: editingProduct.warranty,
          status: formStatus,
          variants: formVariants.map((row) => ({
            ...(row.id ? { id: row.id } : {}),
            sku: row.sku.trim().toUpperCase(),
            label: row.label.trim() || `Standard (${formUnitType === 'set' ? 'Set' : '1 Piece'})`,
            attribute: row.attribute.trim() || (formUnitType === 'set' ? 'Standard Set' : '1 Piece'),
            unitType: formUnitType,
            mrp: Number(row.mrp),
            sellingPrice: Number(row.sellingPrice),
            gstRate: row.gstRate,
            reorderThreshold: row.reorderThreshold ?? 10,
          })),
        };
        await adminUpdateProduct(editingProduct.id, metadataPayload);
      } else {
        const createPayload = {
          name: formName.trim(),
          brand: formBrand,
          category: formCategory,
          unitType: formUnitType,
          shortDescription:
            formShortDesc.trim() ||
            `${formBrand} ${formCategory} sold per retail ${formUnitType}.`,
          description: `${formName.trim()} — ${formBrand} retail ${formUnitType}.`,
          image: formImage.trim() || undefined,
          featured: false,
          hsnCode: formHsn.trim(),
          status: formStatus,
          variants: formVariants.map((row) => ({
            sku: row.sku.trim().toUpperCase(),
            label: row.label.trim() || `Standard (${formUnitType === 'set' ? 'Set' : '1 Piece'})`,
            attribute: row.attribute.trim() || (formUnitType === 'set' ? 'Standard Set' : '1 Piece'),
            unitType: formUnitType,
            mrp: Number(row.mrp),
            sellingPrice: Number(row.sellingPrice),
            gstRate: row.gstRate,
            noidaStock: Number(row.noidaStock) || 0,
            bangaloreStock: Number(row.bangaloreStock) || 0,
            reorderThreshold: 10,
          })),
        };
        await adminCreateProduct(createPayload);
      }
      setProductModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Validation failed.');
    }
  };

  const handleOpenTrackingModal = (ord: Order) => {
    setTrackingOrder(ord);
    setTrackingNumberInput(ord.trackingNumber ?? '');
    setTrackingStatusInput(ord.trackingStatus ?? '');
    setTrackingError(null);
  };

  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingOrder) return;
    setTrackingBusy(true);
    setTrackingError(null);
    try {
      await adminUpdateOrderTracking(
        trackingOrder.id,
        trackingNumberInput.trim(),
        trackingStatusInput.trim()
      );
      setTrackingOrder(null);
    } catch (err) {
      setTrackingError(
        err instanceof Error ? err.message : 'Unable to update tracking details.'
      );
    } finally {
      setTrackingBusy(false);
    }
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    const toHub: WarehouseId = transferFrom === 'noida' ? 'bangalore' : 'noida';
    await adminTransferStock(
      transferTarget.productId,
      transferTarget.variantId,
      transferFrom,
      toHub,
      Math.max(1, Number(transferQty) || 1)
    );
    setTransferTarget(null);
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoErr(null);
    try {
      await adminCreatePromo({
        code: promoCode.trim().toUpperCase(),
        description:
          promoDesc.trim() ||
          `${promoType === 'percent' ? `${promoValue}%` : `₹${promoValue}`} off orders ₹${promoMinOrder}+`,
        type: promoType,
        value: Number(promoValue),
        minOrderValue: Number(promoMinOrder),
        maxDiscount: promoType === 'percent' ? 600 : undefined,
        active: true,
        expiresAt: promoExpiry,
      });
      setPromoCode('');
      setPromoDesc('');
    } catch (err) {
      setPromoErr(err instanceof Error ? err.message : 'Could not create promo.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const isJson =
        file.name.toLowerCase().endsWith('.json') ||
        text.trimStart().startsWith('[') ||
        text.trimStart().startsWith('{');
      setImportMode(isJson ? 'json' : 'csv');
      setImportText(text);
      setImportPreview(null);
      setStagedRows(null);
      setImportError(null);
      setImportStatus(`Loaded ${file.name}. Click "1. Preview & Validate" to stage.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_IMPORT_CSV], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'manogyam-catalog-template.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handlePreviewImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportStatus(null);
    setImportPreview(null);
    setStagedRows(null);
    try {
      if (importMode === 'csv') {
        const preview = await adminPreviewCsvCatalogImport(
          importText,
          allowDuplicateUpdate
        );
        setImportPreview(preview);
        setStagedRows(preview.parsedRows);
        if (!preview.valid) {
          setImportError(
            `CSV validation found ${preview.errors.length} issue(s). Fix them before committing.`
          );
        }
      } else {
        const parsed = JSON.parse(importText);
        let rows: unknown[] | undefined;
        if (Array.isArray(parsed)) {
          rows = parsed;
        } else if (Array.isArray(parsed?.rows)) {
          rows = parsed.rows;
        } else if (Array.isArray(parsed?.products)) {
          // Auto-convert ShopDeck-style { products: [...] } export into staged import rows
          rows = parsed.products.map((raw: Record<string, unknown>) => {
            const title = String(raw.title ?? raw.name ?? '')
              .replace(/🟢\s*SKU/gi, '')
              .trim();
            const catRaw = String(raw.category ?? '').toLowerCase();
            const category = catRaw.includes('fitness')
              ? 'Fitness'
              : catRaw.includes('sport')
              ? 'Sports'
              : 'Needs category review';
            const rawId = String(raw.id ?? '');
            const cleanId = rawId
              .toUpperCase()
              .replace(/[^A-Z0-9-]/g, '')
              .slice(0, 24);
            const sku = String(raw.sku ?? (cleanId ? `${cleanId}-STD` : `MNG-${Date.now()}`));
            const hsnClean = String(raw.hsn ?? raw.hsnCode ?? '').replace(/\D/g, '');
            const imgs = Array.isArray(raw.images) ? raw.images : [];
            const firstImg = imgs[0] as { sourceUrl?: string } | string | undefined;
            const image =
              typeof firstImg === 'string'
                ? firstImg
                : firstImg?.sourceUrl ?? String(raw.image ?? '');
            const mrp = Number(raw.mrp ?? 0);
            const sellingPrice = Number(raw.sellingPrice ?? mrp);
            return {
              name: title.slice(0, 220),
              brand: 'Manogyam',
              category,
              unitType: Number(raw.setOf ?? 1) > 1 ? 'set' : 'piece',
              sku,
              variantLabel:
                String(raw.color ?? raw.size ?? '').trim() || 'Standard (1 Unit)',
              hsnCode: hsnClean.length >= 4 && hsnClean.length <= 12 ? hsnClean : '',
              mrp: Number.isFinite(mrp) && mrp > 0 ? Math.round(mrp) : 1,
              sellingPrice:
                Number.isFinite(sellingPrice) && sellingPrice > 0
                  ? Math.round(sellingPrice)
                  : Math.round(mrp) || 1,
              gstRate: Number(raw.gstPercent ?? raw.gstRate ?? 18) === 12 ? 12 : 18,
              image,
              status: 'draft',
            };
          });
        }
        if (!Array.isArray(rows) || rows.length === 0) {
          throw new Error(
            'Provide a JSON array of rows, { rows: [...] }, or a ShopDeck { products: [...] } export.'
          );
        }
        const preview = await adminPreviewCatalogImport(rows, allowDuplicateUpdate);
        setImportPreview(preview);
        setStagedRows(rows);
        if (!preview.valid) {
          setImportError(
            `Validation found ${preview.errors.length} issue(s). Fix them before committing.`
          );
        } else if (Array.isArray(parsed?.products)) {
          setImportStatus(
            `Converted ${rows.length} ShopDeck product(s) to staged draft rows. Review digest and commit when ready.`
          );
        }
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Preview failed.');
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview?.valid || !importPreview.reviewDigest || !stagedRows) return;
    setImportError(null);
    setImportStatus(null);
    try {
      const res = await adminImportCatalog(
        stagedRows,
        allowDuplicateUpdate,
        importPreview.reviewDigest
      );
      setImportStatus(
        `Committed atomically: ${res.created} draft product(s) created, ${res.updated} existing SKU(s) metadata updated. Live Noida/Bangalore stock preserved.`
      );
      setImportPreview(null);
      setStagedRows(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import commit failed.');
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    const output = await adminExportCatalog(format);
    setExportedPreview(output);
    const blob = new Blob([output], {
      type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `manogyam-b2c-catalog.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleLoadMediaManifest = async (downloadAfter = false) => {
    if (!authToken) return;
    setMediaLoading(true);
    try {
      const data = await apiRequest<NonNullable<typeof mediaManifest>>(
        '/api/admin/catalog/media-manifest',
        { token: authToken }
      );
      setMediaManifest(data);
      if (downloadAfter) {
        const blob = new Blob([JSON.stringify(data, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'manogyam-media-migration-manifest.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Could not load photo manifest.'
      );
    } finally {
      setMediaLoading(false);
    }
  };

  const activeLabel =
    flatNavItems.find((n) => n.id === activeTab)?.label ?? 'Summary';

  const navigateFromOverview = (tab: string) => {
    if (flatNavItems.some((i) => i.id === tab)) {
      setActiveTab(tab as AdminTab);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* ShopDeck-inspired Grouped Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-[#E5E7EB] shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E7EB]">
          <div>
            <span className="font-display text-base font-bold text-[#111315] block leading-none">
              Manogyam Seller
            </span>
            <span className="text-[10px] text-[#6B7280] font-medium">
              Private Pilot Console
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                {group.title}
              </p>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-[#111315] text-white'
                      : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111315]'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#E5E7EB] space-y-2">
          <p className="text-[11px] font-semibold text-[#111315] truncate">{user.name}</p>
          <p className="text-[11px] text-[#525860] truncate">{user.email}</p>
          {isWarehouseStaff && (
            <p className="text-[10px] font-semibold text-[#075985] bg-[#E0F2FE] px-2 py-1 rounded">
              Hub:{' '}
              {(user.assignedLocations ?? [])
                .map((h) => (h === 'noida' ? 'Noida / Dadri' : 'Bangalore / Malur'))
                .join(', ') || 'None'}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setView('home')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#111315] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Store</span>
            </button>
            <button
              type="button"
              onClick={logoutUser}
              aria-label="Sign out admin"
              className="px-3 py-2 text-xs font-medium text-[#525860] border border-[#E5E7EB] hover:text-[#111315] rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <button
              type="button"
              onClick={() => setView('home')}
              className="lg:hidden p-1.5 -ml-1.5 text-[#525860] hover:text-[#111315]"
              aria-label="Back to storefront"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-[#6B7280] hidden sm:inline">
              {isWarehouseStaff ? 'Manogyam Warehouse' : 'Manogyam Seller'}
            </span>
            <span className="text-[#9CA3AF] hidden sm:inline">/</span>
            <span className="font-semibold text-[#111315] truncate">
              {activeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOwner && runtime?.mode === 'SYNTHETIC_DEMO' && (
              <button
                type="button"
                onClick={adminResetSyntheticDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4B5563] hover:text-[#111315] bg-white border border-[#D1D5DB] rounded-lg whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset Demo Seed</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('home')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg whitespace-nowrap cursor-pointer"
            >
              <span>View Storefront</span>
            </button>
          </div>
        </header>

        {/* Mobile Admin Tabs */}
        <div className="lg:hidden bg-white border-b border-[#E5E7EB] px-4 py-2 overflow-x-auto flex items-center gap-1">
          {flatNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id ? 'bg-[#111315] text-white' : 'text-[#525860]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto space-y-6">
          {adminError && (
            <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B]">
              {adminError}
            </div>
          )}

          {/* OVERVIEW / SUMMARY */}
          {activeTab === 'overview' && (
            <AdminOverviewPanel
              analytics={adminAnalytics}
              orders={adminOrders}
              periodDays={analyticsDays}
              onChangePeriod={(days) => {
                setAnalyticsDays(days);
                void loadAdminAnalytics(days);
              }}
              onNavigateTab={navigateFromOverview}
              loading={adminLoading}
            />
          )}

          {/* ORDERS & TRACKING */}
          {activeTab === 'orders' && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E7EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-bold text-[#111315]">
                    Orders &amp; Tracking ({filteredOrders.length})
                  </h2>
                  <div className="relative min-w-[200px] max-w-xs flex-1">
                    <Search className="w-4 h-4 text-[#8C939C] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search order ID, name, PIN, AWB..."
                      className="w-full pl-9 pr-3 py-2 text-xs border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'pending', label: 'Pending Dispatch' },
                      { id: 'in_transit', label: 'In Transit' },
                      { id: 'delivered', label: 'Delivered' },
                      { id: 'returns', label: 'Returns' },
                      { id: 'cancelled', label: 'Cancelled' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOrderFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                        orderFilter === f.id
                          ? 'bg-[#111315] text-white'
                          : 'bg-[#F3F4F6] text-[#4B5563] hover:text-[#111315]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280]">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Order</th>
                      <th className="py-3 px-4 font-semibold">Customer &amp; PIN</th>
                      <th className="py-3 px-4 font-semibold">Tracking</th>
                      <th className="py-3 px-4 font-semibold">Hub</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-5 font-semibold text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F1F3]">
                    {filteredOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3.5 px-5">
                          <p className="font-mono font-semibold text-[#111315]">
                            {order.id}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            {order.paymentStatus} ·{' '}
                            {order.stockRestoredAt ? 'Restored' : 'Stock Deducted'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[#111315]">
                            {order.customer.fullName}
                          </p>
                          <p className="text-[#6B7280]">
                            {order.customer.city} · PIN{' '}
                            <span className="font-mono">
                              {order.customer.pinCode}
                            </span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-mono text-[11px] text-[#111315]">
                            {order.trackingNumber || '—'}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleOpenTrackingModal(order)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F5132] hover:underline mt-0.5 cursor-pointer"
                          >
                            <Truck className="w-3 h-3" />
                            <span>Edit Tracking</span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={order.warehouse}
                            onChange={(e) =>
                              adminReassignOrderHub(
                                order.id,
                                e.target.value as WarehouseId
                              )
                            }
                            aria-label={`Hub for ${order.id}`}
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#D1D5DB] rounded-md"
                          >
                            <option value="noida">Noida (DEL-NOI-01)</option>
                            <option value="bangalore">Bangalore (BLR-EKY-02)</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={order.status}
                            onChange={(e) =>
                              adminUpdateOrderStatus(
                                order.id,
                                e.target.value as OrderStatus
                              )
                            }
                            aria-label={`Status for ${order.id}`}
                            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#D1D5DB] rounded-md"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums font-semibold text-right text-[#111315]">
                          {formatINR(order.grandTotal)}
                        </td>
                      </tr>
                    ))}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#6B7280]">
                          No orders match this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* RETURNS QUEUE */}
          {activeTab === 'returns' && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#111315]">
                    Returns &amp; Refund Queue ({returnQueueOrders.length})
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Approve return pickups, inspect stock restoration guard, and track refund status (demo — no real payout issued).
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280]">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Order</th>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Reason &amp; Resolution</th>
                      <th className="py-3 px-4 font-semibold">Hub</th>
                      <th className="py-3 px-4 font-semibold">Action / Status</th>
                      <th className="py-3 px-5 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F1F3]">
                    {returnQueueOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3.5 px-5 font-mono font-semibold text-[#111315]">
                          {ord.id}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[#111315]">
                            {ord.customer.fullName}
                          </p>
                          <p className="text-[#6B7280]">{ord.customer.city}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[#B45309]">
                            {ord.returnRequest?.reason ?? 'Customer return'}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            {ord.returnRequest?.resolution ?? 'Refund'}
                            {ord.returnRequest?.notes ? ` · ${ord.returnRequest.notes}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-[#374151]">
                          {ord.warehouse === 'noida' ? 'Noida' : 'Bangalore'}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={ord.status}
                            onChange={(e) =>
                              adminUpdateOrderStatus(
                                ord.id,
                                e.target.value as OrderStatus
                              )
                            }
                            aria-label={`Return status for ${ord.id}`}
                            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#D1D5DB] rounded-md"
                          >
                            <option value="Return Requested">Return Requested</option>
                            <option value="Return Approved">Return Approved</option>
                            <option value="Refunded">Refunded (Demo)</option>
                            <option value="Delivered">Close / Delivered</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums font-semibold text-right text-[#111315]">
                          {formatINR(ord.grandTotal)}
                        </td>
                      </tr>
                    ))}
                    {returnQueueOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#6B7280]">
                          No return requests in the queue.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PRODUCTS & VARIANTS MANAGER */}
          {activeTab === 'products' && (() => {
            const totalPhotoRefs = adminProducts.reduce(
              (sum, p) => sum + (p.images?.length ?? (p.image ? 1 : 0)),
              0
            );
            const reviewFlaggedCount = adminProducts.filter(
              (p) => p.needsOwnerReview
            ).length;
            const filteredAdminProducts = adminProducts.filter((p) => {
              if (
                productCategoryFilter !== 'All' &&
                p.category !== productCategoryFilter
              ) {
                return false;
              }
              if (productReviewOnly && !p.needsOwnerReview) return false;
              const q = searchQuery.trim().toLowerCase();
              if (!q) return true;
              return (
                p.id.toLowerCase().includes(q) ||
                p.name.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q) ||
                p.brand.toLowerCase().includes(q) ||
                p.variants.some((v) => v.sku.toLowerCase().includes(q))
              );
            });
            const visibleAdminProducts = filteredAdminProducts.slice(
              0,
              productVisibleCount
            );
            const categories = Array.from(
              new Set(adminProducts.map((p) => p.category))
            ).sort();
            return (
              <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 bg-[#FAFAFA] border-b border-[#E5E7EB] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#374151]">
                  <span>
                    <strong className="tabular-nums text-[#111315]">
                      {adminProducts.length}
                    </strong>{' '}
                    unique products
                  </span>
                  <span>
                    <strong className="tabular-nums text-[#111315]">
                      {totalPhotoRefs}
                    </strong>{' '}
                    photo references
                  </span>
                  <span className="text-[#92400E]">
                    <strong className="tabular-nums">{reviewFlaggedCount}</strong>{' '}
                    flagged for owner review
                  </span>
                </div>

                <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                      <Search className="w-4 h-4 text-[#8C939C] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setProductVisibleCount(25);
                        }}
                        placeholder="Filter products, categories or SKUs..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-[#D1D5DB] rounded-lg"
                      />
                    </div>
                    <select
                      value={productCategoryFilter}
                      onChange={(e) => {
                        setProductCategoryFilter(e.target.value);
                        setProductVisibleCount(25);
                      }}
                      aria-label="Filter admin products by category"
                      className="px-2.5 py-2 text-xs border border-[#D1D5DB] rounded-lg bg-white"
                    >
                      <option value="All">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#374151] cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={productReviewOnly}
                        onChange={(e) => {
                          setProductReviewOnly(e.target.checked);
                          setProductVisibleCount(25);
                        }}
                        className="accent-[#92400E]"
                      />
                      <span>Needs review</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateProductModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Retail Product</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280]">
                      <tr>
                        <th className="py-3 px-5 font-semibold">Product</th>
                        <th className="py-3 px-4 font-semibold">Category / Media</th>
                        <th className="py-3 px-4 font-semibold text-right">MRP</th>
                        <th className="py-3 px-4 font-semibold text-right">
                          Selling Price
                        </th>
                        <th className="py-3 px-4 font-semibold text-right">GST</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F1F3]">
                      {visibleAdminProducts.map((p) => {
                        const v = p.variants[0];
                        if (!v) return null;
                        const disc = getDiscountPercent(v.mrp, v.sellingPrice);
                        const photos = p.images?.length ?? (p.image ? 1 : 0);
                        return (
                          <tr key={p.id} className="hover:bg-[#FAFAFA]">
                            <td className="py-3 px-5 max-w-sm">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg border border-[#E5E7EB] bg-white overflow-hidden flex items-center justify-center shrink-0">
                                  {p.image ? (
                                    <img
                                      src={p.image}
                                      alt={p.name}
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-contain p-0.5"
                                    />
                                  ) : (
                                    <ImageIcon className="w-4 h-4 text-[#9CA3AF]" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#111315] line-clamp-1">
                                    {p.name}
                                  </p>
                                  <p className="font-mono text-[11px] text-[#6B7280] truncate">
                                    {v.sku} · HSN {p.hsnCode || 'Pending'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[#4B5563]">
                              <p>{p.category}</p>
                              <p className="text-[11px] text-[#6B7280]">
                                {photos} photo(s) · {p.variants.length} variant(s)
                              </p>
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right text-[#6B7280]">
                              {formatINR(v.mrp)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-[#111315]">
                              {formatINR(v.sellingPrice)}
                              {disc > 0 && (
                                <span className="text-[11px] text-[#0F5132] ml-1">
                                  ({disc}% off)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right text-[#4B5563]">
                              {v.gstRate}%
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`block font-medium ${
                                  p.status === 'active'
                                    ? 'text-[#0F5132]'
                                    : 'text-[#6B7280]'
                                }`}
                              >
                                {p.status === 'active' ? 'Active' : 'Draft'}
                              </span>
                              {p.needsOwnerReview && (
                                <span className="text-[10px] text-[#92400E]">
                                  Needs review
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditProductModal(p)}
                                aria-label={`Edit ${p.name}`}
                                className="p-1.5 text-[#525860] hover:text-[#111315] cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => adminDeleteProduct(p.id)}
                                aria-label={`Delete ${p.name}`}
                                className="p-1.5 text-[#8C939C] hover:text-[#B91C1C] ml-1 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#525860]">
                  <span className="tabular-nums">
                    Showing {visibleAdminProducts.length} of{' '}
                    {filteredAdminProducts.length} matching products
                  </span>
                  {productVisibleCount < filteredAdminProducts.length && (
                    <button
                      type="button"
                      onClick={() => setProductVisibleCount((c) => c + 25)}
                      className="px-4 py-1.5 font-semibold text-[#111315] bg-white border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer"
                    >
                      Show More ({filteredAdminProducts.length - productVisibleCount} left)
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* WAREHOUSE INVENTORY (LOCATION-SCOPED + 1:1 ERP MAPPING) */}
          {activeTab === 'inventory' && (
            <AdminWarehouseStockPanel
              isOwner={isOwner}
              assignedLocations={user?.assignedLocations}
              erpMapping={adminErpMapping}
              loadScopedInventory={loadScopedInventory}
              loadInventoryAuditLogs={loadInventoryAuditLogs}
              onAdjustStock={adminAdjustStock}
              onTransferStock={adminTransferStock}
              onSaveErpMapping={adminSaveErpMapping}
              onRunErpDryRun={adminRunErpDryRun}
            />
          )}

          {/* WAREHOUSE STAFF ACCESS (OWNER ONLY) */}
          {isOwner && activeTab === 'staff' && (
            <AdminStaffPanel
              staff={adminStaff}
              onCreateStaff={adminCreateStaff}
              onUpdateStaff={adminUpdateStaff}
              onDeleteStaff={adminDeleteStaff}
            />
          )}

          {/* CUSTOMERS & BLOCKLIST */}
          {activeTab === 'customers' && (
            <AdminCustomersPanel
              customers={adminCustomers}
              subscribers={adminSubscribers}
              onBlockCustomer={adminBlockCustomer}
              onUnblockCustomer={adminUnblockCustomer}
            />
          )}

          {/* PROMOTIONS */}
          {activeTab === 'promotions' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreatePromo}
                className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-[#111315]">
                  Create Promotion Code
                </h2>
                <div className="space-y-3 text-xs">
                  <input
                    type="text"
                    required
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="Coupon Code (e.g. FESTIVE15)"
                    className="w-full px-3 py-2 font-mono uppercase border border-[#D1D5DB] rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={promoType}
                      onChange={(e) =>
                        setPromoType(e.target.value as 'percent' | 'flat')
                      }
                      className="px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                    >
                      <option value="percent">Percent (%)</option>
                      <option value="flat">Flat INR (₹)</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      required
                      value={promoValue}
                      onChange={(e) => setPromoValue(e.target.value)}
                      className="px-3 py-2 font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      min={0}
                      value={promoMinOrder}
                      onChange={(e) => setPromoMinOrder(e.target.value)}
                      placeholder="Min Order ₹"
                      className="px-3 py-2 font-mono border border-[#D1D5DB] rounded-lg"
                    />
                    <input
                      type="date"
                      value={promoExpiry}
                      onChange={(e) => setPromoExpiry(e.target.value)}
                      className="px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={promoDesc}
                    onChange={(e) => setPromoDesc(e.target.value)}
                    placeholder="Description"
                    className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                {promoErr && <p className="text-xs text-[#B91C1C]">{promoErr}</p>}
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer"
                >
                  Publish Promo
                </button>
              </form>

              <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E5E7EB]">
                  <h2 className="font-display text-base font-bold text-[#111315]">
                    Campaigns ({adminPromos.length})
                  </h2>
                </div>
                <div className="divide-y divide-[#F0F1F3]">
                  {adminPromos.map((promo) => (
                    <div
                      key={promo.id}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#111315]">
                            {promo.code}
                          </span>
                          <span
                            className={`font-semibold ${
                              promo.active ? 'text-[#0F5132]' : 'text-[#6B7280]'
                            }`}
                          >
                            {promo.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <p className="text-[#525860]">{promo.description}</p>
                        <p className="text-[11px] text-[#6B7280] tabular-nums">
                          Min order {formatINR(promo.minOrderValue)} · Used{' '}
                          {promo.usageCount} times · Expires {promo.expiresAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => adminTogglePromo(promo.id)}
                          className="px-3 py-1.5 text-xs font-medium border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer"
                        >
                          {promo.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => adminDeletePromo(promo.id)}
                          aria-label={`Delete ${promo.code}`}
                          className="p-1.5 text-[#8C939C] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* FINANCE & SETTLEMENT REPORTS */}
          {activeTab === 'finance' && (
            <AdminFinancePanel
              report={adminFinanceReport}
              periodDays={financeDays}
              onChangePeriod={(days) => {
                setFinanceDays(days);
                void loadAdminFinance(days);
              }}
              onExportCsv={() => exportAdminFinanceCsv(financeDays)}
              loading={adminLoading}
            />
          )}

          {/* MARKETING & META ADS */}
          {activeTab === 'marketing' && (
            <AdminMarketingPanel
              marketing={adminMarketing}
              feedSummary={adminFeedSummary}
              onSave={adminSaveMarketingConfig}
            />
          )}

          {/* WEBSITE, LOGO & SEO */}
          {activeTab === 'website-seo' && (
            <AdminWebsiteSeoPanel
              config={adminWebsiteConfig}
              sitemapXml={adminSitemapXml}
              robotsTxt={adminRobotsTxt}
              onSave={adminSaveWebsiteConfig}
            />
          )}

          {/* INTEGRATIONS */}
          {isOwner && activeTab === 'integrations' && (
            <AdminIntegrationsPanel
              integrations={adminIntegrations}
              socialChannels={adminSocialChannels}
              totalProductsCount={adminProducts.length}
              linkedVideosCount={linkedVideosCount}
              onSaveSocialChannels={adminSaveSocialChannels}
              onOpenGuidesTab={() => setActiveTab('guides')}
            />
          )}

          {/* STAGED CSV / JSON IMPORT & EXPORT */}
          {activeTab === 'import-export' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
                  <h2 className="font-display text-base font-bold text-[#111315]">
                    Export Catalog &amp; Dual-Hub Stock
                  </h2>
                  <p className="text-xs text-[#525860] leading-relaxed">
                    Exports all SKUs, retail units (`piece`/`set`), GST rates, MRP,
                    selling prices, image URLs, and Noida/Bangalore counts. CSV output
                    automatically neutralizes spreadsheet formula injection.
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => handleExport('csv')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport('json')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-[#111315] border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export JSON</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="w-full py-2 text-xs font-medium text-[#0F5132] border border-[#D1E7DD] bg-[#F0F7F4] hover:bg-[#E2F1EA] rounded-lg cursor-pointer"
                  >
                    Download Blank CSV Template
                  </button>

                  {exportedPreview && (
                    <pre className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg text-[11px] font-mono max-h-60 overflow-auto text-[#374151]">
                      {exportedPreview.slice(0, 1400)}
                    </pre>
                  )}
                </div>

                <form
                  onSubmit={handlePreviewImport}
                  className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#111315]">
                      Staged CSV / JSON Import (Preview &amp; Commit)
                    </h2>
                    <div className="inline-flex p-0.5 bg-[#EFEFEF] rounded-md text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setImportMode('csv');
                          setImportText(SAMPLE_IMPORT_CSV);
                          setImportPreview(null);
                          setStagedRows(null);
                        }}
                        className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                          importMode === 'csv'
                            ? 'bg-white text-[#111315] shadow-xs'
                            : 'text-[#525860]'
                        }`}
                      >
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImportMode('json');
                          setImportText(SAMPLE_IMPORT_JSON);
                          setImportPreview(null);
                          setStagedRows(null);
                        }}
                        className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                          importMode === 'json'
                            ? 'bg-white text-[#111315] shadow-xs'
                            : 'text-[#525860]'
                        }`}
                      >
                        JSON
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#525860] leading-relaxed">
                    Upload a <strong>.csv</strong>, <strong>.json</strong> array, or
                    ShopDeck <strong>{`{ "products": [...] }`}</strong> export (auto-converted
                    to draft rows). Live Noida/Bangalore stock and reservations cannot
                    be overwritten by import.
                  </p>

                  <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#111315] bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#D1D5DB] rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload .csv or .json File</span>
                    <input
                      type="file"
                      accept=".csv,.json,text/csv,application/json"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <textarea
                    rows={10}
                    value={importText}
                    onChange={(e) => {
                      setImportText(e.target.value);
                      setImportPreview(null);
                      setStagedRows(null);
                    }}
                    className="w-full p-3 font-mono text-xs border border-[#D1D5DB] rounded-lg bg-[#FAFAFA] focus:bg-white"
                  />

                  <label className="flex items-start gap-2 text-xs text-[#374151] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDuplicateUpdate}
                      onChange={(e) => {
                        setAllowDuplicateUpdate(e.target.checked);
                        setImportPreview(null);
                        setStagedRows(null);
                      }}
                      className="mt-0.5 rounded border-[#D1D5DB]"
                    />
                    <span>
                      Allow updating existing SKUs (metadata only — live Noida/Bangalore
                      stock and reservations remain untouched)
                    </span>
                  </label>

                  {importPreview && (
                    <div
                      className={`p-3.5 rounded-lg border text-xs space-y-2 ${
                        importPreview.valid
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                          : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                      }`}
                    >
                      {importPreview.valid ? (
                        <>
                          <p className="font-semibold">
                            Preview validated: {importPreview.summary.toCreateDraft}{' '}
                            new draft(s), {importPreview.summary.toUpdateMetadata}{' '}
                            existing SKU metadata update(s). Live hub stock protected.
                          </p>
                          <p className="font-mono text-[11px] break-all">
                            Review digest: {importPreview.reviewDigest}
                          </p>
                        </>
                      ) : (
                        <ul className="space-y-1 list-disc pl-4">
                          {importPreview.errors.slice(0, 8).map((err, i) => (
                            <li key={`${err.rowIndex}-${err.field}-${i}`}>
                              Row {err.rowIndex + 1} ({err.field}): {err.message}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {importStatus && (
                    <p className="text-xs font-medium text-[#0F5132]">
                      {importStatus}
                    </p>
                  )}
                  {importError && (
                    <p className="text-xs font-medium text-[#B91C1C]">
                      {importError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#111315] bg-white border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>1. Preview &amp; Validate</span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        !importPreview?.valid ||
                        !importPreview.reviewDigest ||
                        !stagedRows
                      }
                      onClick={handleCommitImport}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] rounded-lg cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>2. Commit Staged Import</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Local Photo Hosting Migration Plan (Pre-ShopDeck Closure) */}
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#111315]">
                      Local Photo Hosting Migration Plan (Before ShopDeck Closure)
                    </h2>
                    <p className="text-xs text-[#525860] mt-0.5">
                      Product photos currently load from verified ShopDeck CloudFront
                      URLs. Archive every original locally before closing ShopDeck.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={mediaLoading}
                      onClick={() => handleLoadMediaManifest(false)}
                      className="px-3.5 py-2 text-xs font-semibold text-[#111315] bg-white border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      {mediaLoading ? 'Loading...' : 'Inspect Manifest'}
                    </button>
                    <button
                      type="button"
                      disabled={mediaLoading}
                      onClick={() => handleLoadMediaManifest(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download JSON Manifest</span>
                    </button>
                  </div>
                </div>

                <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#374151]">
                  <li className="p-3.5 bg-[#FAF8F5] border border-[#E7E4DE] rounded-lg space-y-1">
                    <p className="font-semibold text-[#111315]">1. Download Originals</p>
                    <p className="leading-relaxed text-[#525860]">
                      Use the manifest&apos;s <span className="font-mono">sourceUrl</span>{' '}
                      list to mirror all 607 verified images into{' '}
                      <span className="font-mono">public/assets/catalogue/</span>.
                    </p>
                  </li>
                  <li className="p-3.5 bg-[#FAF8F5] border border-[#E7E4DE] rounded-lg space-y-1">
                    <p className="font-semibold text-[#111315]">2. Verify Checksums &amp; Sizes</p>
                    <p className="leading-relaxed text-[#525860]">
                      Save using the deterministic{' '}
                      <span className="font-mono">localAsset</span> filename and
                      compress oversized images to WebP for fast mobile loads.
                    </p>
                  </li>
                  <li className="p-3.5 bg-[#FAF8F5] border border-[#E7E4DE] rounded-lg space-y-1">
                    <p className="font-semibold text-[#111315]">3. Cut Over Before Closure</p>
                    <p className="leading-relaxed text-[#525860]">
                      Switch <span className="font-mono">image</span> URLs to{' '}
                      <span className="font-mono">/assets/catalogue/...</span> and verify
                      zero broken images before shutting down ShopDeck.
                    </p>
                  </li>
                </ol>

                {mediaManifest && (
                  <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                    <p className="text-xs text-[#374151]">
                      Loaded <strong>{mediaManifest.totalAssetRefs}</strong> unique photo
                      references across <strong>{mediaManifest.summary.uniqueProducts}</strong>{' '}
                      products · Mode:{' '}
                      <span className="font-mono">{mediaManifest.hostingMode}</span> ·
                      Target:{' '}
                      <span className="font-mono">
                        {mediaManifest.targetLocalDirectory}
                      </span>
                    </p>
                    <div className="max-h-48 overflow-auto border border-[#E5E7EB] rounded-lg">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280]">
                          <tr>
                            <th className="py-2 px-3">Product ID</th>
                            <th className="py-2 px-3">Target Local Path</th>
                            <th className="py-2 px-3">Source URL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F1F3] font-mono">
                          {mediaManifest.assets.slice(0, 12).map((entry) => (
                            <tr key={`${entry.productId}-${entry.index}`}>
                              <td className="py-1.5 px-3 whitespace-nowrap">
                                {entry.productId}
                              </td>
                              <td className="py-1.5 px-3 whitespace-nowrap text-[#0F5132]">
                                {entry.targetLocalPath}
                              </td>
                              <td className="py-1.5 px-3 truncate max-w-xs text-[#6B7280]">
                                {entry.sourceUrl}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AUDIT TRAIL */}
          {activeTab === 'audit' && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#111315]">
                  Immutable Admin Audit Trail ({auditLogs.length})
                </h2>
                <button
                  type="button"
                  onClick={refreshAdminData}
                  className="text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280]">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Actor</th>
                      <th className="py-3 px-4 font-semibold">Action</th>
                      <th className="py-3 px-4 font-semibold">Entity</th>
                      <th className="py-3 px-5 font-semibold">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F1F3]">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 px-5 font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-[#111315]">{log.actorEmail}</td>
                        <td className="py-3 px-4 font-mono text-[11px] font-semibold text-[#0F5132]">
                          {log.action}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#525860]">
                          {log.entityType}:{log.entityId}
                        </td>
                        <td className="py-3 px-5 text-[#374151]">{log.summary}</td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#6B7280]">
                          No admin mutations logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {isOwner && activeTab === 'guides' && (
            <AdminGuidesPanel
              products={adminProducts}
              onSaveGuide={adminUpdateProductGuide}
              socialChannels={adminSocialChannels}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Multi-Variant Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setProductModalOpen(false)}
          />
          <form
            onSubmit={handleSaveProduct}
            className="relative z-10 w-full max-w-2xl bg-white rounded-xl shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="font-display text-lg font-bold text-[#111315]">
                {editingProduct
                  ? 'Edit Product & Variants'
                  : 'Add Retail Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1 text-[#525860] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <div className="sm:col-span-2 space-y-3">
                  <div>
                    <label className="block font-semibold text-[#111315] mb-1">
                      Product Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#111315] mb-1">
                      Photo URL (/src/assets/images/* or HTTPS image)
                    </label>
                    <input
                      type="text"
                      value={formImage}
                      onChange={(e) => setFormImage(e.target.value)}
                      placeholder="https://... or /src/assets/images/..."
                      className="w-full px-3 py-2 font-mono text-xs border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                </div>
                <div className="h-28 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] overflow-hidden flex items-center justify-center">
                  {formImage.trim() ? (
                    <img
                      src={formImage.trim()}
                      alt="Preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <span className="text-[11px] text-[#6B7280] flex flex-col items-center gap-1">
                      <ImageIcon className="w-5 h-5" />
                      No photo
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#111315] mb-1">
                    Brand
                  </label>
                  <select
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value as BrandName)}
                    className="w-full px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                  >
                    <option value="Manogyam">Manogyam</option>
                    <option value="Quick Fit">Quick Fit</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#111315] mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as ProductCategory)
                    }
                    className="w-full px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                  >
                    <option value="Sports">Sports</option>
                    <option value="Fitness">Fitness</option>
                    <option value="Needs category review">Needs category review</option>
                    <option value="Fitness Accessories">Fitness Accessories (Legacy)</option>
                    <option value="Sports Goods">Sports Goods (Legacy)</option>
                    <option value="Home & Kitchen">Home &amp; Kitchen (Legacy)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#111315] mb-1">
                    Unit
                  </label>
                  <select
                    value={formUnitType}
                    onChange={(e) =>
                      setFormUnitType(e.target.value as RetailUnitType)
                    }
                    className="w-full px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                  >
                    <option value="piece">Piece</option>
                    <option value="set">Set</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#111315] mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) =>
                      setFormStatus(e.target.value as 'active' | 'draft')
                    }
                    className="w-full px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#111315] mb-1">
                    HSN Code
                  </label>
                  <input
                    type="text"
                    required
                    value={formHsn}
                    onChange={(e) => setFormHsn(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 font-mono border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111315] mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={formShortDesc}
                    onChange={(e) => setFormShortDesc(e.target.value)}
                    placeholder="Concise line shown under product title"
                    className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
                  />
                </div>
              </div>

              {/* Variants Section */}
              <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#111315]">
                    Variants &amp; SKUs ({formVariants.length})
                  </p>
                  <button
                    type="button"
                    onClick={addVariantRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0F5132] bg-[#F0F7F4] border border-[#D1E7DD] rounded-md cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Variant</span>
                  </button>
                </div>

                {formVariants.map((row, idx) => (
                  <div
                    key={row.id ?? `new-${idx}`}
                    className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg space-y-2.5"
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        required
                        value={row.sku}
                        onChange={(e) =>
                          updateVariantRow(idx, { sku: e.target.value.toUpperCase() })
                        }
                        placeholder="SKU"
                        className="px-2.5 py-1.5 font-mono border border-[#D1D5DB] rounded bg-white"
                      />
                      <input
                        type="text"
                        required
                        value={row.label}
                        onChange={(e) =>
                          updateVariantRow(idx, { label: e.target.value })
                        }
                        placeholder="Variant label (e.g. Black / Medium)"
                        className="px-2.5 py-1.5 border border-[#D1D5DB] rounded bg-white"
                      />
                      <div className="flex gap-1.5 col-span-2 sm:col-span-1">
                        <input
                          type="text"
                          value={row.attribute}
                          onChange={(e) =>
                            updateVariantRow(idx, { attribute: e.target.value })
                          }
                          placeholder="Option text"
                          className="flex-1 min-w-0 px-2.5 py-1.5 border border-[#D1D5DB] rounded bg-white"
                        />
                        {formVariants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeVariantRow(idx)}
                            aria-label="Remove variant"
                            className="p-1.5 text-[#8C939C] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      <div>
                        <span className="text-[10px] text-[#6B7280] block">MRP (₹)</span>
                        <input
                          type="number"
                          min={1}
                          required
                          value={row.mrp}
                          onChange={(e) =>
                            updateVariantRow(idx, { mrp: e.target.value })
                          }
                          className="w-full px-2 py-1 font-mono border border-[#D1D5DB] rounded bg-white"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-[#6B7280] block">Sale Price</span>
                        <input
                          type="number"
                          min={1}
                          required
                          value={row.sellingPrice}
                          onChange={(e) =>
                            updateVariantRow(idx, { sellingPrice: e.target.value })
                          }
                          className="w-full px-2 py-1 font-mono border border-[#D1D5DB] rounded bg-white"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-[#6B7280] block">GST %</span>
                        <select
                          value={row.gstRate}
                          onChange={(e) =>
                            updateVariantRow(idx, {
                              gstRate: Number(e.target.value) as 12 | 18,
                            })
                          }
                          className="w-full px-2 py-1 border border-[#D1D5DB] rounded bg-white"
                        >
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                        </select>
                      </div>
                      {editingProduct ? (
                        <div className="col-span-3 sm:col-span-2 flex items-end text-[11px] text-[#0F5132] font-mono">
                          Stock protected (NOI {row.existingNoida ?? 0} / BLR{' '}
                          {row.existingBangalore ?? 0})
                        </div>
                      ) : (
                        <>
                          <div>
                            <span className="text-[10px] text-[#6B7280] block">
                              Noida Qty
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={row.noidaStock}
                              onChange={(e) =>
                                updateVariantRow(idx, { noidaStock: e.target.value })
                              }
                              className="w-full px-2 py-1 font-mono border border-[#D1D5DB] rounded bg-white"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-[#6B7280] block">
                              BLR Qty
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={row.bangaloreStock}
                              onChange={(e) =>
                                updateVariantRow(idx, {
                                  bangaloreStock: e.target.value,
                                })
                              }
                              className="w-full px-2 py-1 font-mono border border-[#D1D5DB] rounded bg-white"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {modalError && (
                <p className="text-xs font-medium text-[#B91C1C]">{modalError}</p>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="flex-1 py-2.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer"
              >
                {editingProduct ? 'Save Metadata & Variants' : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Tracking Modal */}
      {trackingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setTrackingOrder(null)}
          />
          <form
            onSubmit={handleSaveTracking}
            className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#111315]">
                  Update Order Tracking
                </h3>
                <p className="text-xs text-[#6B7280] font-mono mt-0.5">
                  {trackingOrder.id} · {trackingOrder.customer.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="p-1 text-[#525860] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111315] mb-1">
                  AWB / Tracking Number
                </label>
                <input
                  type="text"
                  required
                  value={trackingNumberInput}
                  onChange={(e) => setTrackingNumberInput(e.target.value)}
                  placeholder="e.g. DEMO-DLV-884210"
                  className="w-full px-3 py-2 font-mono border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111315] mb-1">
                  Tracking Status Note
                </label>
                <input
                  type="text"
                  required
                  value={trackingStatusInput}
                  onChange={(e) => setTrackingStatusInput(e.target.value)}
                  placeholder="Dispatched via demo courier from hub"
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
                />
              </div>
              {trackingError && (
                <p className="text-xs font-medium text-[#B91C1C]">{trackingError}</p>
              )}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="flex-1 py-2.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={trackingBusy}
                className="flex-1 py-2.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {trackingBusy ? 'Saving...' : 'Save Tracking'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Transfer Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setTransferTarget(null)}
          />
          <form
            onSubmit={handleConfirmTransfer}
            className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#111315]">
                  Transfer Stock Between Hubs
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {transferTarget.sku} · {transferTarget.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="p-1 text-[#525860] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
                <p className="text-[#6B7280]">Noida (DEL-NOI-01)</p>
                <p className="font-mono font-bold text-sm text-[#111315] mt-0.5">
                  {transferTarget.noida} units
                </p>
              </div>
              <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
                <p className="text-[#6B7280]">Bangalore (BLR-EKY-02)</p>
                <p className="font-mono font-bold text-sm text-[#111315] mt-0.5">
                  {transferTarget.bangalore} units
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111315] mb-1">
                  Transfer Direction
                </label>
                <select
                  value={transferFrom}
                  onChange={(e) => setTransferFrom(e.target.value as WarehouseId)}
                  className="w-full px-2.5 py-2 border border-[#D1D5DB] rounded-lg"
                >
                  <option value="noida">Noida → Bangalore</option>
                  <option value="bangalore">Bangalore → Noida</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#111315] mb-1">
                  Units to Move
                </label>
                <input
                  type="number"
                  min={1}
                  max={
                    transferFrom === 'noida'
                      ? Math.max(1, transferTarget.noida)
                      : Math.max(1, transferTarget.bangalore)
                  }
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-[#D1D5DB] rounded-lg"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="flex-1 py-2.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer"
              >
                Confirm Transfer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
