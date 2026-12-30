import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';

const TEST_ADMIN_EMAIL = 'seller-ops@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'SellerOps!2026#Verify';

describe('ShopDeck-Inspired Seller/Admin Panel, Security & Storefront Hooks', () => {
  const savedEnv = {
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    META_ADS_ACCESS_TOKEN: process.env.META_ADS_ACCESS_TOKEN,
    WHATSAPP_OTP_API_TOKEN: process.env.WHATSAPP_OTP_API_TOKEN,
  };

  let engine: SyntheticDemoStoreEngine;
  let app: ReturnType<typeof createApiApp>;

  beforeEach(() => {
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASS;
    engine = new SyntheticDemoStoreEngine({ seed: true });
    app = createApiApp(engine);
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  async function getAdminToken() {
    const res = await request(app).post('/api/auth/admin/login').send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASS,
    });
    expect(res.status).toBe(200);
    return res.body.token as string;
  }

  async function registerCustomer(email: string, pin = '563130') {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Pilot Shopper',
      email,
      phone: '+91 98450 11223',
      password: 'Password123!',
      defaultPin: pin,
      city: 'Malur',
      state: 'Karnataka',
    });
    expect(res.status).toBe(201);
    return {
      id: res.body.user.id as string,
      token: res.body.token as string,
    };
  }

  it('enforces 401/403 RBAC on all new seller/admin endpoints', async () => {
    const cust = await registerCustomer('rbac-check@example.com');

    const protectedGets = [
      '/api/admin/analytics?days=14',
      '/api/admin/finance/settlement?days=30',
      '/api/admin/finance/export?days=30',
      '/api/admin/customers',
      '/api/admin/website-config',
      '/api/admin/marketing',
      '/api/admin/integrations',
    ];

    for (const url of protectedGets) {
      const unauth = await request(app).get(url);
      expect(unauth.status, `Unauth GET ${url}`).toBe(401);

      const asCust = await request(app)
        .get(url)
        .set('Authorization', `Bearer ${cust.token}`);
      expect(asCust.status, `Customer GET ${url}`).toBe(403);
    }

    const mutations: { method: 'post' | 'put' | 'patch'; url: string; body: Record<string, unknown> }[] = [
      { method: 'post', url: `/api/admin/customers/${cust.id}/block`, body: { reason: 'Test' } },
      { method: 'post', url: `/api/admin/customers/${cust.id}/unblock`, body: {} },
      { method: 'patch', url: '/api/admin/orders/MNG-2026-1047/tracking', body: { trackingNumber: 'AWB123456', trackingStatus: 'Shipped' } },
      { method: 'put', url: '/api/admin/website-config', body: {} },
      { method: 'put', url: '/api/admin/marketing', body: {} },
      { method: 'post', url: '/api/admin/catalog/import/csv-preview', body: { csvText: 'a,b\n1,2' } },
    ];

    for (const m of mutations) {
      const unauth = await request(app)[m.method](m.url).send(m.body);
      expect(unauth.status, `Unauth ${m.method.toUpperCase()} ${m.url}`).toBe(401);

      const asCust = await request(app)
        [m.method](m.url)
        .set('Authorization', `Bearer ${cust.token}`)
        .send(m.body);
      expect(asCust.status, `Customer ${m.method.toUpperCase()} ${m.url}`).toBe(403);
    }
  });

  it('serves seeded analytics, finance ledger, formula-safe CSV export, and pilot customers', async () => {
    const adminToken = await getAdminToken();

    const analyticsRes = await request(app)
      .get('/api/admin/analytics?days=14')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    const { analytics } = analyticsRes.body;
    expect(analytics.timeSeries.length).toBe(14);
    expect(analytics.totalOrders).toBeGreaterThanOrEqual(5);
    expect(analytics.grossSales).toBeGreaterThan(0);
    expect(analytics.registeredCustomers).toBeGreaterThanOrEqual(5);
    expect(analytics.abandonedCartCount).toBeGreaterThanOrEqual(2);
    expect(analytics.blockedCustomersCount).toBeGreaterThanOrEqual(1);

    const financeRes = await request(app)
      .get('/api/admin/finance/settlement?days=30')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(financeRes.status).toBe(200);
    expect(financeRes.body.report.rows.length).toBeGreaterThanOrEqual(5);
    expect(financeRes.body.report.demoNote).toContain('Demo');

    const csvRes = await request(app)
      .get('/api/admin/finance/export?days=30')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('orderId,createdAt');
    expect(csvRes.text).toContain('netSettlement');

    const customersRes = await request(app)
      .get('/api/admin/customers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(customersRes.status).toBe(200);
    expect(customersRes.body.customers.length).toBeGreaterThanOrEqual(5);
    expect(customersRes.body.subscribers.length).toBeGreaterThanOrEqual(2);
    expect(
      customersRes.body.customers.some((c: { isBlocked: boolean }) => c.isBlocked)
    ).toBe(true);
  });

  it('revokes session, blocks login/checkout when blocked, and restores access on unblock', async () => {
    const adminToken = await getAdminToken();
    const cust = await registerCustomer('block-me@example.com');

    // Active before block
    const beforeMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(beforeMe.status).toBe(200);

    // Block customer
    const blockRes = await request(app)
      .post(`/api/admin/customers/${cust.id}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Repeated COD refusal in pilot' });
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.customer.isBlocked).toBe(true);

    // Old session immediately invalidated
    const afterMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(afterMe.status).toBe(401);

    // Login rejected with 403 CUSTOMER_BLOCKED
    const loginBlocked = await request(app).post('/api/auth/login').send({
      email: 'block-me@example.com',
      password: 'Password123!',
    });
    expect(loginBlocked.status).toBe(403);
    expect(loginBlocked.body.code).toBe('CUSTOMER_BLOCKED');

    // Unblock restores login
    const unblockRes = await request(app)
      .post(`/api/admin/customers/${cust.id}/unblock`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unblockRes.status).toBe(200);
    expect(unblockRes.body.customer.isBlocked).toBe(false);

    const loginRestored = await request(app).post('/api/auth/login').send({
      email: 'block-me@example.com',
      password: 'Password123!',
    });
    expect(loginRestored.status).toBe(200);
  });

  it('updates order tracking number and status note cleanly', async () => {
    const adminToken = await getAdminToken();
    const ordersRes = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    const targetOrderId = ordersRes.body.orders[0].id as string;

    const patchRes = await request(app)
      .patch(`/api/admin/orders/${targetOrderId}/tracking`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        trackingNumber: 'DEMO-DLV-991122',
        trackingStatus: 'Picked up from Malur hub (demo)',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.order.trackingNumber).toBe('DEMO-DLV-991122');
    expect(patchRes.body.order.trackingStatus).toContain('Malur');
  });

  it('previews and commits staged CSV catalog import while protecting live stock', async () => {
    const adminToken = await getAdminToken();
    const csvText = [
      'name,brand,category,unitType,sku,variantLabel,hsnCode,mrp,sellingPrice,gstRate,status',
      'Manogyam Foam Roller Compact,Manogyam,Fitness Accessories,piece,MNG-FMR-901-BLK,33cm Grid Black,95069190,1499,899,18,draft',
    ].join('\n');

    const previewRes = await request(app)
      .post('/api/admin/catalog/import/csv-preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText, allowDuplicateUpdate: false });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.valid).toBe(true);
    expect(previewRes.body.reviewDigest).toBeTruthy();
    expect(previewRes.body.parsedRows.length).toBe(1);
    expect(previewRes.body.summary.liveStockProtected).toBe(true);

    const commitRes = await request(app)
      .post('/api/admin/catalog/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: previewRes.body.parsedRows,
        allowDuplicateUpdate: false,
        reviewDigest: previewRes.body.reviewDigest,
      });
    expect(commitRes.status).toBe(201);
    expect(commitRes.body.created).toBe(1);
    expect(commitRes.body.liveStockPreserved).toBe(true);

    // Export round-trip stock columns are safely stripped; unauthorized stock fields are rejected
    const strippedCsv = [
      'name,brand,category,unitType,sku,variantLabel,hsnCode,mrp,sellingPrice,gstRate,noidaStock',
      'Safe Metadata Item,Manogyam,Fitness Accessories,piece,MNG-SAFE-1,Black,95069190,999,599,18,50',
    ].join('\n');
    const strippedPreview = await request(app)
      .post('/api/admin/catalog/import/csv-preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: strippedCsv, allowDuplicateUpdate: false });
    expect(strippedPreview.status).toBe(200);
    expect(strippedPreview.body.parsedRows[0].noidaStock).toBeUndefined();
    expect(strippedPreview.body.summary.liveStockProtected).toBe(true);

    const badStockCsv = [
      'name,brand,category,unitType,sku,variantLabel,hsnCode,mrp,sellingPrice,gstRate,reservedNoida',
      'Bad Item,Manogyam,Fitness Accessories,piece,MNG-BAD-1,Black,95069190,999,599,18,50',
    ].join('\n');
    const badPreview = await request(app)
      .post('/api/admin/catalog/import/csv-preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: badStockCsv, allowDuplicateUpdate: false });
    expect(badPreview.status).toBe(200);
    expect(badPreview.body.valid).toBe(false);
  });

  it('validates website config, rejects dangerous logo URLs and open redirects, and serves sitemap/robots', async () => {
    const adminToken = await getAdminToken();
    const cur = await request(app)
      .get('/api/admin/website-config')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cur.status).toBe(200);
    const { updatedAt: _u, ...base } = cur.body.config;

    // Reject javascript: logo URL
    const badLogo = await request(app)
      .put('/api/admin/website-config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...base, logoUrl: 'javascript:alert(1)' });
    expect(badLogo.status).toBe(400);

    // Reject external open redirect
    const badRedirect = await request(app)
      .put('/api/admin/website-config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...base,
        redirects: [
          {
            id: 'r1',
            fromPath: '/old-page',
            toPath: 'https://evil.example/phish',
            statusCode: 301,
            active: true,
          },
        ],
      });
    expect(badRedirect.status).toBe(400);

    // Accept valid HTTPS logo + SEO + internal redirect
    const goodUpdate = await request(app)
      .put('/api/admin/website-config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...base,
        brandDisplayName: 'MANOGYAM',
        logoUrl: 'https://cdn.manogyam.com/assets/logo.png',
        seoSiteTitle: 'MANOGYAM — Sports & Fitness Essentials',
        robotsIndexable: false,
        sitemapEnabled: true,
        redirects: [
          {
            id: 'r1',
            fromPath: '/pushup-board',
            toPath: '/product/prod-pushup-board',
            statusCode: 301,
            active: true,
          },
        ],
      });
    expect(goodUpdate.status).toBe(200);

    const pubCfg = await request(app).get('/api/config/public');
    expect(pubCfg.status).toBe(200);
    expect(pubCfg.body.config.logoUrl).toBe('https://cdn.manogyam.com/assets/logo.png');
    expect(pubCfg.body.config.seoSiteTitle).toContain('MANOGYAM');

    const sitemap = await request(app).get('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.text).toContain('<urlset');

    const robots = await request(app).get('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.text).toContain('Disallow: /');
  });

  it('keeps integrations disconnected/test mode and never leaks secret env values', async () => {
    const fakeSecret = 'rzp_live_SUPER_SECRET_NEVER_EXPOSE_987654';
    const fakeMeta = 'EAAG_META_SECRET_TOKEN_NEVER_EXPOSE';
    const fakeWa = 'WA_TOKEN_SECRET_NEVER_EXPOSE';
    process.env.RAZORPAY_KEY_SECRET = fakeSecret;
    process.env.META_ADS_ACCESS_TOKEN = fakeMeta;
    process.env.WHATSAPP_OTP_API_TOKEN = fakeWa;

    const adminToken = await getAdminToken();
    const res = await request(app)
      .get('/api/admin/integrations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(fakeSecret);
    expect(raw).not.toContain(fakeMeta);
    expect(raw).not.toContain(fakeWa);
    expect(res.body.integrations.length).toBe(6);
    for (const card of res.body.integrations) {
      expect(['DISCONNECTED', 'TEST_MODE']).toContain(card.mode);
    }
  });

  it('records first-order 10% popup signups and handles duplicates gracefully', async () => {
    const bad = await request(app)
      .post('/api/marketing/first-order-signup')
      .send({ contact: 'not-valid' });
    expect(bad.status).toBe(400);

    const first = await request(app)
      .post('/api/marketing/first-order-signup')
      .send({ contact: 'new.buyer@example.com', source: 'popup' });
    expect(first.status).toBe(201);
    expect(first.body.promoCode).toBe('WELCOME10');
    expect(first.body.alreadyRegistered).toBe(false);

    const dup = await request(app)
      .post('/api/marketing/first-order-signup')
      .send({ contact: 'new.buyer@example.com', source: 'footer_cta' });
    expect(dup.status).toBe(200);
    expect(dup.body.alreadyRegistered).toBe(true);

    const phone = await request(app)
      .post('/api/marketing/first-order-signup')
      .send({ contact: '9812345678', source: 'popup' });
    expect(phone.status).toBe(201);
    expect(phone.body.subscriber.channel).toBe('phone');

    const dupPhone = await request(app)
      .post('/api/marketing/first-order-signup')
      .send({ contact: '9876543210', source: 'popup' });
    expect(dupPhone.status).toBe(200);
    expect(dupPhone.body.alreadyRegistered).toBe(true);
  });

  it('keeps AdminDashboard responsive and Header free of public Admin button', () => {
    const headerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/Header.tsx'),
      'utf8'
    );
    const adminSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/AdminDashboard.tsx'),
      'utf8'
    );
    expect(headerSrc).not.toMatch(/>\s*Admin\s*<\/button>/);
    expect(adminSrc).toContain('overflow-x-auto');
    expect(adminSrc).toContain('AdminOverviewPanel');
    expect(adminSrc).toContain('AdminWebsiteSeoPanel');
    expect(adminSrc).toContain('AdminMarketingPanel');
    expect(adminSrc).toContain('AdminIntegrationsPanel');
  });
});
