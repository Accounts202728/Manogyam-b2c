import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AuthUser, Product } from '../src/types/store';
import {
  checkPinCodeServiceability,
  getAvailableStock,
  getDiscountPercent,
} from '../src/utils/commerce';
import { DomainError, StoreEngine } from './db/storeEngine';
import { sanitizeCsvCell, ScryptOverloadError } from './security/crypto';
import {
  AuthRateLimitConfig,
  DEFAULT_AUTH_RATE_LIMITS,
  hashRateLimitKey,
  RateLimitPolicy,
  resolveTrustedClientIp,
  resolveTrustedProxyHops,
} from './security/rateLimit';
import {
  addressSchema,
  adminCatalogImportCommitSchema,
  adminCatalogImportPreviewSchema,
  adminCsvImportPreviewSchema,
  adminCustomerBlockSchema,
  adminOrderHubSchema,
  adminOrderStatusSchema,
  adminOrderTrackingUpdateSchema,
  adminProductCreateSchema,
  adminProductGuideSchema,
  adminProductMetadataUpdateSchema,
  adminPromoCreateSchema,
  adminStaffCreateSchema,
  adminStaffUpdateSchema,
  adminStockAdjustSchema,
  adminStockTransferSchema,
  cartMutationSchema,
  checkoutSchema,
  erpMappingUpdateSchema,
  firstOrderSignupSchema,
  locationScopeSchema,
  loginSchema,
  marketingConfigUpdateSchema,
  pinCodeSchema,
  registerSchema,
  returnRequestSchema,
  socialChannelsUpdateSchema,
  websiteConfigUpdateSchema,
} from './security/validation';
import {
  generateRobotsTxt,
  generateSitemapXml,
  parseCsvToCatalogRows,
} from './db/sellerHelpers';
import { getPublicCatalogueSummary } from './db/publicCatalogue';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  authToken?: string;
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export interface ApiAppOptions {
  rateLimits?: Partial<AuthRateLimitConfig>;
  trustedProxyHops?: number;
}

export function createApiApp(
  engine: StoreEngine,
  options: ApiAppOptions = {}
): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const rateLimitStore = engine.getRateLimitStore();
  const rateLimits: AuthRateLimitConfig = {
    ...DEFAULT_AUTH_RATE_LIMITS,
    ...options.rateLimits,
  };
  const trustedProxyHops =
    options.trustedProxyHops ??
    options.rateLimits?.trustedProxyHops ??
    resolveTrustedProxyHops();

  const enforceAuthRateLimit = async (
    req: Request,
    res: Response,
    scope: 'login' | 'admin_login' | 'register',
    ipPolicy: RateLimitPolicy,
    acctPolicy: RateLimitPolicy
  ): Promise<{ allowed: boolean; acctBucketKey: string | null }> => {
    const clientIp = resolveTrustedClientIp(req, trustedProxyHops);
    const ipBucketKey = hashRateLimitKey(`${scope}:ip`, clientIp);
    const ipCheck = await rateLimitStore.consume(ipBucketKey, ipPolicy);

    const rawEmail =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as { email?: unknown }).email
        : undefined;
    const normalizedEmail =
      typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    const acctBucketKey = normalizedEmail
      ? hashRateLimitKey(`${scope}:acct`, normalizedEmail)
      : null;

    let acctCheck = { allowed: true, retryAfterSeconds: 0, remaining: 1 };
    if (acctBucketKey) {
      acctCheck = await rateLimitStore.consume(acctBucketKey, acctPolicy);
    }

    if (!ipCheck.allowed || !acctCheck.allowed) {
      const retryAfter = Math.max(
        1,
        ipCheck.retryAfterSeconds,
        acctCheck.retryAfterSeconds
      );
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many authentication attempts. Please wait and try again.',
        retryAfterSeconds: retryAfter,
      });
      return { allowed: false, acctBucketKey };
    }

    return { allowed: true, acctBucketKey };
  };

  // Baseline security headers compatible with AI Studio preview iframe
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const requireAuth = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const token = extractBearer(req);
      if (!token) {
        res.status(401).json({
          code: 'UNAUTHORIZED',
          error: 'Authentication required. Sign in to continue.',
        });
        return;
      }
      const user = await engine.verifySession(token);
      if (!user) {
        res.status(401).json({
          code: 'SESSION_EXPIRED',
          error: 'Your session is invalid or expired. Please sign in again.',
        });
        return;
      }
      req.user = user;
      req.authToken = token;
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAdmin = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (!req.user) {
      res.status(401).json({ code: 'UNAUTHORIZED', error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== 'admin') {
      res.status(403).json({
        code: 'ADMIN_ROLE_REQUIRED',
        error: 'Authorized administrator privileges are required for this action.',
      });
      return;
    }
    next();
  };

  const requireInventoryStaffOrAdmin = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (!req.user) {
      res.status(401).json({ code: 'UNAUTHORIZED', error: 'Authentication required.' });
      return;
    }
    if (req.user.role === 'admin') {
      next();
      return;
    }
    if (req.user.role === 'warehouse_staff') {
      if (req.user.staffActive === false) {
        res.status(403).json({
          code: 'STAFF_DISABLED',
          error: 'This warehouse staff account has been disabled.',
        });
        return;
      }
      if (!req.user.assignedLocations || req.user.assignedLocations.length === 0) {
        res.status(403).json({
          code: 'LOCATION_ACCESS_DENIED',
          error: 'No warehouse locations are assigned to this staff account.',
        });
        return;
      }
      next();
      return;
    }
    res.status(403).json({
      code: 'ADMIN_ROLE_REQUIRED',
      error: 'Authorized administrator or warehouse staff privileges are required.',
    });
  };

  const stripUnassignedProductStock = (
    product: Product,
    user: AuthUser
  ): Product | Record<string, unknown> => {
    if (user.role === 'admin') return product;
    const assigned = new Set(user.assignedLocations ?? []);
    const canNoida = assigned.has('noida');
    const canBlr = assigned.has('bangalore');
    return {
      ...product,
      variants: product.variants.map((v) => {
        const safeStock: Record<string, unknown> = {
          reorderThreshold: v.stock.reorderThreshold,
          stockVersion: v.stock.stockVersion,
        };
        if (canNoida) {
          safeStock.noida = v.stock.noida;
          safeStock.reservedNoida = v.stock.reservedNoida;
        }
        if (canBlr) {
          safeStock.bangalore = v.stock.bangalore;
          safeStock.reservedBangalore = v.stock.reservedBangalore;
        }
        return {
          ...v,
          stock: safeStock,
        };
      }),
    };
  };

  // ==================== HEALTH & RUNTIME MODE ====================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      runtime: engine.getRuntimeStatus(),
    });
  });

  // Public storefront configuration (logo, hero copy, popup settings, SEO metadata)
  app.get('/api/config/public', async (_req, res, next) => {
    try {
      const config = await engine.getPublicWebsiteConfig();
      res.json({ config });
    } catch (err) {
      next(err);
    }
  });

  // Public dynamic sitemap & robots generated from editable SEO configuration
  app.get('/sitemap.xml', async (_req, res, next) => {
    try {
      const [config, products] = await Promise.all([
        engine.getWebsiteConfig(),
        engine.listProducts(false),
      ]);
      if (!config.sitemapEnabled) {
        res.status(404).type('text/plain').send('Sitemap disabled in Website & SEO settings.');
        return;
      }
      res.type('application/xml; charset=utf-8').send(generateSitemapXml(config, products));
    } catch (err) {
      next(err);
    }
  });

  app.get('/robots.txt', async (_req, res, next) => {
    try {
      const config = await engine.getWebsiteConfig();
      res.type('text/plain; charset=utf-8').send(generateRobotsTxt(config));
    } catch (err) {
      next(err);
    }
  });

  // Public rate-limited first-order 10% signup popup capture (demo only — no outbound message sent)
  app.post('/api/marketing/first-order-signup', async (req, res, next) => {
    try {
      const clientIp = resolveTrustedClientIp(req, trustedProxyHops);
      const bucketKey = hashRateLimitKey('first_order_signup:ip', clientIp);
      const check = await rateLimitStore.consume(bucketKey, {
        windowMs: 15 * 60 * 1000,
        maxAttempts: 15,
        blockDurationMs: 15 * 60 * 1000,
      });
      if (!check.allowed) {
        res.setHeader('Retry-After', String(Math.max(1, check.retryAfterSeconds)));
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: 'Too many signup attempts. Please wait a moment and try again.',
        });
        return;
      }
      const parsed = firstOrderSignupSchema.parse(req.body);
      const result = await engine.recordFirstOrderSignup(parsed.contact, parsed.source);
      res.status(result.alreadyRegistered ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // ==================== AUTHENTICATION ====================
  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const rl = await enforceAuthRateLimit(
        req,
        res,
        'register',
        rateLimits.registerIp,
        rateLimits.registerAccount
      );
      if (!rl.allowed) return;
      const parsed = registerSchema.parse(req.body);
      const result = await engine.registerCustomer(parsed);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const rl = await enforceAuthRateLimit(
        req,
        res,
        'login',
        rateLimits.loginIp,
        rateLimits.loginAccount
      );
      if (!rl.allowed) return;
      const parsed = loginSchema.parse(req.body);
      const result = await engine.login(parsed.email, parsed.password);
      if (rl.acctBucketKey) {
        await rateLimitStore.reset(rl.acctBucketKey);
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/admin/login', async (req, res, next) => {
    try {
      const rl = await enforceAuthRateLimit(
        req,
        res,
        'admin_login',
        rateLimits.adminLoginIp,
        rateLimits.adminLoginAccount
      );
      if (!rl.allowed) return;
      const parsed = loginSchema.parse(req.body);
      const result = await engine.login(parsed.email, parsed.password, {
        allowedRoles: ['admin', 'warehouse_staff'],
      });
      if (rl.acctBucketKey) {
        await rateLimitStore.reset(rl.acctBucketKey);
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/logout', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      if (req.authToken) await engine.logout(req.authToken);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ==================== PUBLIC CATALOG & PIN CHECK ====================
  app.get('/api/catalog/summary', (_req, res) => {
    res.json({ summary: getPublicCatalogueSummary() });
  });

  app.get('/api/catalog/products', async (req, res, next) => {
    try {
      const search = String(req.query.search ?? '').trim().toLowerCase();
      const category = String(req.query.category ?? 'All');
      const collection = String(req.query.collection ?? 'All');
      const brand = String(req.query.brand ?? 'All');
      const warehouse = String(req.query.warehouse ?? 'all');
      const maxPrice = Number(req.query.maxPrice ?? 0);
      const sort = String(req.query.sort ?? 'featured');

      let list = await engine.listProducts(false);

      list = list.filter((p) => {
        if (category !== 'All' && p.category !== category) return false;
        if (
          collection !== 'All' &&
          !(p.collections ?? []).includes(collection)
        ) {
          return false;
        }
        if (brand !== 'All' && p.brand !== brand) return false;
        if (maxPrice > 0) {
          const minP = Math.min(...p.variants.map((v) => v.sellingPrice));
          if (minP > maxPrice) return false;
        }
        if (warehouse === 'noida' || warehouse === 'bangalore') {
          if (!p.variants.some((v) => getAvailableStock(v.stock, warehouse) > 0)) {
            return false;
          }
        }
        if (search) {
          const hit =
            p.name.toLowerCase().includes(search) ||
            p.brand.toLowerCase().includes(search) ||
            p.category.toLowerCase().includes(search) ||
            p.shortDescription.toLowerCase().includes(search) ||
            p.variants.some(
              (v) =>
                v.sku.toLowerCase().includes(search) ||
                v.label.toLowerCase().includes(search)
            );
          if (!hit) return false;
        }
        return true;
      });

      list.sort((a, b) => {
        const av = a.variants[0];
        const bv = b.variants[0];
        if (!av || !bv) return 0;
        if (sort === 'price-asc') return av.sellingPrice - bv.sellingPrice;
        if (sort === 'price-desc') return bv.sellingPrice - av.sellingPrice;
        if (sort === 'discount') {
          return (
            getDiscountPercent(bv.mrp, bv.sellingPrice) -
            getDiscountPercent(av.mrp, av.sellingPrice)
          );
        }
        if (sort === 'rating') return (b.rating ?? 0) - (a.rating ?? 0);
        return Number(b.featured) - Number(a.featured);
      });

      res.json({ products: list });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/catalog/products/:id', async (req, res, next) => {
    try {
      const product = await engine.getProduct(String(req.params.id), false);
      if (!product) {
        res.status(404).json({ code: 'PRODUCT_NOT_FOUND', error: 'Product not found.' });
        return;
      }
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/catalog/guides', async (req, res, next) => {
    try {
      const search = String(req.query.search ?? '').trim().toLowerCase();
      const category = String(req.query.category ?? 'All');

      let products = await engine.listProducts(false);
      products = products.filter((p) => {
        if (!p.guide) return false;
        if (category !== 'All' && p.category !== category) return false;
        if (search) {
          const g = p.guide;
          const haystack = [
            p.name,
            p.brand,
            p.category,
            g.summary,
            g.videoTitle ?? '',
            ...p.variants.map((v) => `${v.sku} ${v.label}`),
            ...g.howToUseSteps,
            ...g.assemblySteps,
            ...g.careAndMaintenance,
            ...g.safetyNotes,
            ...g.faqs.map((f) => `${f.question} ${f.answer}`),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      });

      res.json({
        guides: products.map((p) => ({
          productId: p.id,
          slug: p.slug,
          productName: p.name,
          brand: p.brand,
          category: p.category,
          unitType: p.unitType,
          image: p.image,
          artworkKind: p.artworkKind,
          skus: p.variants.map((v) => v.sku),
          guide: p.guide!,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/catalog/promos/public', async (_req, res, next) => {
    try {
      const promos = await engine.listPromos(true);
      res.json({ promos });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/shipping/pin-check', async (req, res, next) => {
    try {
      const pin = pinCodeSchema.parse(String(req.body?.pin ?? ''));
      const productId = req.body?.productId ? String(req.body.productId) : undefined;
      const variantId = req.body?.variantId ? String(req.body.variantId) : undefined;

      let stock = undefined;
      if (productId && variantId) {
        const prod = await engine.getProduct(productId, false);
        const variant = prod?.variants.find((v) => v.id === variantId);
        stock = variant?.stock;
      }
      const result = checkPinCodeServiceability(pin, stock);
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  // Public server quote endpoint (calculates authoritative prices, promo, GST, shipping)
  app.post('/api/cart/quote', async (req, res, next) => {
    try {
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const parsedItems = rawItems.map((it: unknown) => cartMutationSchema.parse(it));
      const promoCode =
        typeof req.body?.promoCode === 'string' ? req.body.promoCode : undefined;
      const quote = await engine.computeQuote(parsedItems, promoCode);
      res.json({ quote });
    } catch (err) {
      next(err);
    }
  });

  // ==================== AUTHENTICATED CUSTOMER CART, WISHLIST, ADDRESSES ====================
  app.get('/api/cart', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const items = await engine.getCart(req.user!.id);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/cart/item', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = cartMutationSchema.parse(req.body);
      const items = await engine.setCartItem(req.user!.id, parsed);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  app.delete(
    '/api/cart/item/:variantId',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const items = await engine.removeCartItem(
          req.user!.id,
          String(req.params.variantId)
        );
        res.json({ items });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete('/api/cart', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      await engine.clearCart(req.user!.id);
      res.json({ items: [] });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/wishlist', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const wishlist = await engine.getWishlist(req.user!.id);
      res.json({ wishlist });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/wishlist/:productId',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const wishlist = await engine.toggleWishlist(
          req.user!.id,
          String(req.params.productId)
        );
        res.json({ wishlist });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/addresses', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const addresses = await engine.listAddresses(req.user!.id);
      res.json({ addresses });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/addresses', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = addressSchema.parse(req.body);
      const address = await engine.createAddress(req.user!.id, parsed);
      res.status(201).json({ address });
    } catch (err) {
      next(err);
    }
  });

  app.delete(
    '/api/addresses/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        await engine.deleteAddress(req.user!.id, String(req.params.id));
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  // ==================== ORDERS & RETURNS (OWNERSHIP-PROTECTED) ====================
  app.post(
    '/api/orders/checkout',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const headerIdem = req.headers['idempotency-key'];
        const bodyObj =
          req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? (req.body as Record<string, unknown>)
            : null;
        if (!bodyObj) {
          res.status(400).json({
            code: 'INVALID_JSON',
            error: 'Checkout request body must be a valid JSON object.',
          });
          return;
        }
        const payload = {
          ...bodyObj,
          idempotencyKey:
            bodyObj.idempotencyKey ??
            (typeof headerIdem === 'string' ? headerIdem : undefined),
        };
        const parsed = checkoutSchema.parse(payload);
        const result = await engine.checkoutOrder(req.user!, parsed);
        res.status(result.replayed ? 200 : 201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/orders', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const orders = await engine.listOrdersForCustomer(req.user!.id);
      res.json({ orders });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const order = await engine.getOrderById(String(req.params.id), req.user!);
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/orders/:id/cancel',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const order = await engine.cancelCustomerOrder(
          req.user!,
          String(req.params.id)
        );
        res.json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/orders/:id/return',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = returnRequestSchema.parse(req.body);
        const order = await engine.requestOrderReturn(
          req.user!,
          String(req.params.id),
          parsed
        );
        res.json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  // ==================== ADMIN ROUTES (STRICTLY RBAC-PROTECTED, NO PUBLIC BOOTSTRAP) ====================
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const [products, orders, promos, auditLogs] = await Promise.all([
          engine.listProducts(true),
          engine.listAllOrders(),
          engine.listPromos(false),
          engine.listAuditLogs(50),
        ]);
        res.json({
          products,
          orders,
          promos,
          auditLogs,
          runtime: engine.getRuntimeStatus(),
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/products',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const products = await engine.listProducts(true);
        res.json({ products });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/products',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminProductCreateSchema.parse(req.body);
        const id = `prod-${crypto.randomBytes(5).toString('hex')}`;
        const product: Product = {
          id,
          slug: `${parsed.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(-4)}`,
          name: parsed.name,
          brand: parsed.brand,
          category: parsed.category,
          unitType: parsed.unitType,
          shortDescription: parsed.shortDescription,
          description: parsed.description,
          image: parsed.image || undefined,
          featured: parsed.featured,
          rating: undefined,
          reviewCount: 0,
          hsnCode: parsed.hsnCode,
          warranty: parsed.warranty,
          highlights: parsed.highlights,
          specs: parsed.specs,
          status: parsed.status,
          guide: parsed.guide,
          variants: parsed.variants.map((v) => ({
            id: v.id || `var-${crypto.randomBytes(4).toString('hex')}`,
            sku: v.sku.toUpperCase(),
            label: v.label,
            attribute: v.attribute,
            unitType: v.unitType,
            colorHex: v.colorHex,
            mrp: v.mrp,
            sellingPrice: v.sellingPrice,
            gstRate: v.gstRate,
            weightKg: v.weightKg,
            stock: {
              noida: v.noidaStock,
              bangalore: v.bangaloreStock,
              reservedNoida: 0,
              reservedBangalore: 0,
              reorderThreshold: v.reorderThreshold,
              stockVersion: 1,
            },
          })),
        };
        const created = await engine.createProduct(req.user!, product);
        res.status(201).json({ product: created });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/products/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const productId = String(req.params.id);
        const parsed = adminProductMetadataUpdateSchema.parse(req.body);
        const updated = await engine.updateProduct(req.user!, productId, parsed);
        res.json({ product: updated, liveStockPreserved: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/products/:id/guide',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const productId = String(req.params.id);
        const parsedGuide = adminProductGuideSchema.parse(req.body);
        const updated = await engine.updateProductGuide(
          req.user!,
          productId,
          parsedGuide
        );
        res.json({ product: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/admin/products/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        await engine.deleteProduct(req.user!, String(req.params.id));
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/inventory',
    requireAuth,
    requireInventoryStaffOrAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const rawLoc = req.query.location ? String(req.query.location).trim() : undefined;
        const parsedLoc = rawLoc ? locationScopeSchema.parse(rawLoc) : undefined;
        const search = req.query.search ? String(req.query.search) : undefined;
        const rawFilter = req.query.filter === 'low-stock' ? 'low-stock' : 'all';
        const data = await engine.getScopedInventory(
          req.user!,
          parsedLoc,
          search,
          rawFilter
        );
        res.json(data);
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/inventory/audit-logs',
    requireAuth,
    requireInventoryStaffOrAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const rawLoc = req.query.location ? String(req.query.location).trim() : undefined;
        const parsedLoc = rawLoc ? locationScopeSchema.parse(rawLoc) : undefined;
        const rawLimit = Number(req.query.limit ?? 50);
        const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
        const auditLogs = await engine.listInventoryAuditLogs(
          req.user!,
          parsedLoc,
          limit
        );
        res.json({ auditLogs });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/inventory/adjust',
    requireAuth,
    requireInventoryStaffOrAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminStockAdjustSchema.parse(req.body);
        const product = await engine.adjustWarehouseStock(
          req.user!,
          parsed.productId,
          parsed.variantId,
          parsed.warehouse,
          parsed.newQuantity,
          parsed.expectedStockVersion,
          parsed.reason
        );
        res.json({ product: stripUnassignedProductStock(product, req.user!) });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/inventory/transfer',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminStockTransferSchema.parse(req.body);
        const product = await engine.transferWarehouseStock(
          req.user!,
          parsed.productId,
          parsed.variantId,
          parsed.fromWarehouse,
          parsed.toWarehouse,
          parsed.quantity
        );
        res.json({ product });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/orders',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const orders = await engine.listAllOrders();
        res.json({ orders });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/orders/:id/status',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminOrderStatusSchema.parse(req.body);
        const order = await engine.updateOrderStatusAdmin(
          req.user!,
          String(req.params.id),
          parsed.status,
          parsed.trackingStatus
        );
        res.json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/orders/:id/warehouse',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminOrderHubSchema.parse(req.body);
        const order = await engine.reassignOrderWarehouseAdmin(
          req.user!,
          String(req.params.id),
          parsed.warehouse
        );
        res.json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/promos',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const promos = await engine.listPromos(false);
        res.json({ promos });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/promos',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminPromoCreateSchema.parse(req.body);
        const promo = await engine.createPromo(req.user!, parsed);
        res.status(201).json({ promo });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/promos/:id/toggle',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const promo = await engine.togglePromo(req.user!, String(req.params.id));
        res.json({ promo });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/admin/promos/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        await engine.deletePromo(req.user!, String(req.params.id));
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/audit-logs',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const auditLogs = await engine.listAuditLogs(100);
        res.json({ auditLogs });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/catalog/export',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const format = String(req.query.format ?? 'json').toLowerCase();
        const products = await engine.listProducts(true);
        const rows = products.flatMap((p) =>
          p.variants.map((v) => ({
            name: p.name,
            brand: p.brand,
            category: p.category,
            unitType: v.unitType,
            sku: v.sku,
            variantLabel: v.label,
            hsnCode: p.hsnCode,
            mrp: v.mrp,
            sellingPrice: v.sellingPrice,
            gstRate: v.gstRate,
            noidaStock: v.stock.noida,
            bangaloreStock: v.stock.bangalore,
            image: p.image ?? '',
            status: p.status,
          }))
        );

        await engine.recordAudit(
          req.user!,
          'CATALOG_EXPORTED',
          'catalog',
          format,
          `Exported ${rows.length} variant rows as ${format.toUpperCase()}`
        );

        if (format === 'csv') {
          const headers = [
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
            'noidaStock',
            'bangaloreStock',
            'image',
            'status',
          ];
          const csvLines = [
            headers.join(','),
            ...rows.map((r) =>
              headers
                .map((h) => sanitizeCsvCell((r as Record<string, unknown>)[h] as string))
                .join(',')
            ),
          ];
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader(
            'Content-Disposition',
            'attachment; filename="manogyam-b2c-catalog.csv"'
          );
          res.send(csvLines.join('\n'));
          return;
        }

        res.json({ exportedAt: new Date().toISOString(), rows });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/catalog/import/preview',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminCatalogImportPreviewSchema.parse(req.body);
        const preview = await engine.previewCatalogImport(
          req.user!,
          parsed.rows,
          parsed.allowDuplicateUpdate
        );
        res.json(preview);
      } catch (err) {
        next(err);
      }
    }
  );

  const handleCatalogImportCommit = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const parsed = adminCatalogImportCommitSchema.parse(req.body);
      const summary = await engine.commitCatalogImport(
        req.user!,
        parsed.rows,
        parsed.allowDuplicateUpdate,
        parsed.reviewDigest
      );
      res.status(201).json(summary);
    } catch (err) {
      next(err);
    }
  };

  app.post(
    '/api/admin/catalog/import/commit',
    requireAuth,
    requireAdmin,
    handleCatalogImportCommit
  );

  app.post(
    '/api/admin/catalog/import',
    requireAuth,
    requireAdmin,
    handleCatalogImportCommit
  );

  app.post(
    '/api/admin/synthetic/reset',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        await engine.resetSyntheticDemo(req.user!);
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  // ==================== SELLER PANEL EXTENDED ADMIN ROUTES ====================
  app.get(
    '/api/admin/analytics',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const rawDays = Number(req.query.days ?? 14);
        const days = Number.isFinite(rawDays) ? rawDays : 14;
        const analytics = await engine.getAdminAnalytics(days);
        res.json({ analytics });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/finance/settlement',
    requireAuth,
    requireAdmin,
    async (req, res, next) => {
      try {
        const rawDays = Number(req.query.days ?? 30);
        const days = Number.isFinite(rawDays) ? rawDays : 30;
        const report = await engine.getFinanceSettlementReport(days);
        res.json({ report });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/finance/export',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const rawDays = Number(req.query.days ?? 30);
        const days = Number.isFinite(rawDays) ? rawDays : 30;
        const report = await engine.getFinanceSettlementReport(days);
        const headers = [
          'orderId',
          'createdAt',
          'customerName',
          'warehouse',
          'paymentMethod',
          'status',
          'grossTotal',
          'promoDiscount',
          'gstIncluded',
          'shippingFee',
          'estimatedGatewayFee',
          'estimatedLogisticsCost',
          'netSettlement',
          'settlementStatus',
        ];
        const lines = [
          headers.join(','),
          ...report.rows.map((row) =>
            headers
              .map((h) => sanitizeCsvCell(String((row as unknown as Record<string, unknown>)[h] ?? '')))
              .join(',')
          ),
        ];
        await engine.recordAudit(
          req.user!,
          'FINANCE_REPORT_EXPORTED',
          'finance',
          `${days}d`,
          `Exported settlement report CSV (${report.rows.length} rows, demo estimates)`
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="manogyam-settlement-estimate.csv"'
        );
        res.send(lines.join('\n'));
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/customers',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const [customers, subscribers] = await Promise.all([
          engine.listAdminCustomers(),
          engine.listFirstOrderSignups(),
        ]);
        res.json({ customers, subscribers });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/customers/:id/block',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminCustomerBlockSchema.parse(req.body);
        const customer = await engine.blockCustomer(
          req.user!,
          String(req.params.id),
          parsed.reason
        );
        res.json({ customer });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/customers/:id/unblock',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const customer = await engine.unblockCustomer(
          req.user!,
          String(req.params.id)
        );
        res.json({ customer });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/orders/:id/tracking',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminOrderTrackingUpdateSchema.parse(req.body);
        const order = await engine.updateOrderTrackingAdmin(
          req.user!,
          String(req.params.id),
          parsed.trackingNumber,
          parsed.trackingStatus
        );
        res.json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/website-config',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const [config, products] = await Promise.all([
          engine.getWebsiteConfig(),
          engine.listProducts(false),
        ]);
        res.json({
          config,
          sitemapXml: generateSitemapXml(config, products),
          robotsTxt: generateRobotsTxt(config),
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/website-config',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = websiteConfigUpdateSchema.parse(req.body);
        const config = await engine.updateWebsiteConfig(req.user!, parsed);
        const products = await engine.listProducts(false);
        res.json({
          config,
          sitemapXml: generateSitemapXml(config, products),
          robotsTxt: generateRobotsTxt(config),
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/marketing',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const [marketing, products] = await Promise.all([
          engine.getMarketingConfig(),
          engine.listProducts(true),
        ]);
        const activeProducts = products.filter((p) => p.status === 'active');
        const readySkus = activeProducts.reduce(
          (s, p) => s + (p.image ? p.variants.length : 0),
          0
        );
        const totalActiveSkus = activeProducts.reduce(
          (s, p) => s + p.variants.length,
          0
        );
        res.json({
          marketing,
          catalogFeedSummary: {
            activeProducts: activeProducts.length,
            totalActiveSkus,
            skusWithImages: readySkus,
            missingImageSkus: totalActiveSkus - readySkus,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/marketing',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = marketingConfigUpdateSchema.parse(req.body);
        const marketing = await engine.updateMarketingConfig(req.user!, parsed);
        res.json({ marketing });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/integrations',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const integrations = await engine.getIntegrationStatuses();
        res.json({ integrations });
      } catch (err) {
        next(err);
      }
    }
  );

  // ==================== WAREHOUSE STAFF RBAC (OWNER ONLY) ====================
  app.get(
    '/api/admin/staff',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const staff = await engine.listWarehouseStaff();
        res.json({ staff });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/staff',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminStaffCreateSchema.parse(req.body);
        const staff = await engine.createWarehouseStaff(req.user!, parsed);
        res.status(201).json({ staff });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/staff/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminStaffUpdateSchema.parse(req.body);
        const result = await engine.updateWarehouseStaff(
          req.user!,
          String(req.params.id),
          parsed
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/admin/staff/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        await engine.deleteWarehouseStaff(req.user!, String(req.params.id));
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  // ==================== ERP 1:1 WAREHOUSE MAPPING (OWNER ONLY) ====================
  app.get(
    '/api/admin/erp-mapping',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const erpMapping = await engine.getErpMappingConfig();
        res.json({ erpMapping });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/erp-mapping',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = erpMappingUpdateSchema.parse(req.body);
        const erpMapping = await engine.updateErpMappingConfig(req.user!, parsed);
        res.json({ erpMapping });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/erp-mapping/dry-run',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const preview = await engine.runErpDryRunPreview(req.user!);
        res.json({ preview });
      } catch (err) {
        next(err);
      }
    }
  );

  // ==================== SOCIAL CHANNELS (OWNER ONLY) ====================
  app.get(
    '/api/admin/social-channels',
    requireAuth,
    requireAdmin,
    async (_req, res, next) => {
      try {
        const socialChannels = await engine.getSocialChannelsConfig();
        res.json({ socialChannels });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/admin/social-channels',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = socialChannelsUpdateSchema.parse(req.body);
        const socialChannels = await engine.updateSocialChannelsConfig(
          req.user!,
          parsed
        );
        res.json({ socialChannels });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/catalog/import/csv-preview',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = adminCsvImportPreviewSchema.parse(req.body);
        let rows: Record<string, unknown>[];
        try {
          rows = parseCsvToCatalogRows(parsed.csvText);
        } catch (csvErr) {
          res.status(400).json({
            code: 'INVALID_CSV',
            error: csvErr instanceof Error ? csvErr.message : 'Unable to parse CSV.',
          });
          return;
        }
        const preview = await engine.previewCatalogImport(
          req.user!,
          rows,
          parsed.allowDuplicateUpdate
        );
        res.json({ ...preview, parsedRows: rows });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/catalog/media-manifest',
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res, next) => {
      try {
        const products = await engine.listProducts(true);
        const assets: {
          productId: string;
          productName: string;
          index: number;
          sourceUrl: string;
          localAsset: string;
          targetLocalPath: string;
        }[] = [];
        for (const p of products) {
          (p.images ?? []).forEach((img, idx) => {
            assets.push({
              productId: p.id,
              productName: p.name,
              index: idx,
              sourceUrl: img.sourceUrl,
              localAsset: img.localAsset,
              targetLocalPath: `/assets/catalogue/${img.localAsset}`,
            });
          });
        }
        res.json({
          summary: getPublicCatalogueSummary(),
          totalAssetRefs: assets.length,
          hostingMode: 'CLOUDFRONT_CDN_TEMPORARY',
          targetLocalDirectory: 'public/assets/catalogue/',
          assets,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // Unknown API route handler (returns 404 JSON instead of HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'API route not found.' });
  });

  // Centralized error handler (never leaks stack traces or internal parser/DB details)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const bodyErr = err as {
      type?: string;
      status?: number;
      statusCode?: number;
      expose?: boolean;
    };

    // Malformed JSON from express.json() / body-parser -> safe actionable 400 (never 500)
    if (
      bodyErr?.type === 'entity.parse.failed' ||
      (err instanceof SyntaxError &&
        (bodyErr?.status === 400 || bodyErr?.statusCode === 400))
    ) {
      res.status(400).json({
        code: 'INVALID_JSON',
        error:
          'Malformed JSON request body. Please check your JSON syntax and try again.',
      });
      return;
    }

    if (
      bodyErr?.type === 'entity.too.large' ||
      bodyErr?.status === 413 ||
      bodyErr?.statusCode === 413
    ) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload exceeds the maximum allowed size.',
      });
      return;
    }

    if (
      bodyErr?.type === 'charset.unsupported' ||
      bodyErr?.type === 'encoding.unsupported'
    ) {
      res.status(415).json({
        code: 'UNSUPPORTED_MEDIA_ENCODING',
        error: 'Unsupported request content encoding or charset.',
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        code: 'VALIDATION_ERROR',
        error: err.issues[0]?.message || 'Invalid request payload.',
        details: err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    if (err instanceof ScryptOverloadError) {
      res.status(503).json({
        code: err.code,
        error: err.message,
      });
      return;
    }
    if (err instanceof DomainError) {
      res.status(err.status).json({
        code: err.code,
        error: err.message,
        details: err.details,
      });
      return;
    }
    console.error('[Manogyam API Error]', err);
    res.status(500).json({
      code: 'INTERNAL_SERVER_ERROR',
      error: 'An unexpected server error occurred.',
    });
  });

  return app;
}
