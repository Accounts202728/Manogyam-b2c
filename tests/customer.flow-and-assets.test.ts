import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';
import {
  BUSINESS_INFO,
  INFO_PAGE_NAV,
  PUBLIC_CATALOG_EXTRAS,
  WAREHOUSE_HUBS,
} from '../src/data/business';
import {
  CATEGORY_TILES,
  HERO_SLIDES,
  SEASONAL_KITCHEN_IMAGE_PATH,
  SEASONAL_KITCHEN_IMAGE_SM_PATH,
  SEASONAL_TERRACE_IMAGE_PATH,
  SEASONAL_TERRACE_IMAGE_SM_PATH,
} from '../src/data/catalog';
import { STOREFRONT_PRODUCT_OVERRIDES } from '../src/data/manogyamCatalog';

const ROOT = path.resolve(__dirname, '..');
const TEST_ADMIN_EMAIL = 'ops-admin@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'PilotAdmin!2026#Secure';

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function getAssetSizeBytes(urlPath: string): number {
  const fullPath = path.join(ROOT, urlPath.replace(/^\//, ''));
  expect(fs.existsSync(fullPath), `Asset missing on disk: ${urlPath}`).toBe(true);
  return fs.statSync(fullPath).size;
}

describe('Homepage Imagery Alignment & Lightweight WebP Payload Budget', () => {
  it('uses existing optimized WebP assets for all hero slides, seasonal banners, category tiles, and products', () => {
    // First mobile hero banner must be genuinely lightweight (< 40 KB)
    const firstHeroSmBytes = getAssetSizeBytes(HERO_SLIDES[0].imageSm);
    const firstHeroLgBytes = getAssetSizeBytes(HERO_SLIDES[0].image);
    expect(HERO_SLIDES[0].imageSm.endsWith('.webp')).toBe(true);
    expect(HERO_SLIDES[0].image.endsWith('.webp')).toBe(true);
    expect(firstHeroSmBytes).toBeLessThan(40 * 1024);
    expect(firstHeroLgBytes).toBeLessThan(80 * 1024);

    for (const slide of HERO_SLIDES) {
      expect(slide.image.endsWith('.webp')).toBe(true);
      expect(slide.imageSm.endsWith('.webp')).toBe(true);
      expect(getAssetSizeBytes(slide.imageSm)).toBeLessThan(55 * 1024);
      expect(getAssetSizeBytes(slide.image)).toBeLessThan(100 * 1024);
      expect(slide.imageAlt).not.toMatch(/dumbbell|yoga\s*mat|badminton|shuttlecock|vacuum\s*flask/i);
    }

    // Seasonal banners
    expect(getAssetSizeBytes(SEASONAL_TERRACE_IMAGE_SM_PATH)).toBeLessThan(60 * 1024);
    expect(getAssetSizeBytes(SEASONAL_TERRACE_IMAGE_PATH)).toBeLessThan(130 * 1024);
    expect(getAssetSizeBytes(SEASONAL_KITCHEN_IMAGE_SM_PATH)).toBeLessThan(40 * 1024);
    expect(getAssetSizeBytes(SEASONAL_KITCHEN_IMAGE_PATH)).toBeLessThan(80 * 1024);

    // Category tiles & extra reference photo
    for (const tile of CATEGORY_TILES) {
      expect(tile.image.endsWith('.webp')).toBe(true);
      expect(getAssetSizeBytes(tile.image)).toBeLessThan(55 * 1024);
    }
    for (const extra of PUBLIC_CATALOG_EXTRAS) {
      if (extra.image) {
        expect(extra.image.endsWith('.webp')).toBe(true);
        expect(getAssetSizeBytes(extra.image)).toBeLessThan(55 * 1024);
      }
    }

    // All 8 product overrides
    for (const [productId, override] of Object.entries(STOREFRONT_PRODUCT_OVERRIDES)) {
      expect(override.image?.endsWith('.webp'), `Expected WebP for ${productId}`).toBe(true);
      expect(getAssetSizeBytes(override.image!)).toBeLessThan(55 * 1024);
      expect(override.isIllustrativePhoto).toBe(true);
    }

    // Ensure no obsolete heavy .jpg files remain in src/assets/images
    const imgDir = path.join(ROOT, 'src/assets/images');
    const files = fs.readdirSync(imgDir);
    const jpgFiles = files.filter((f) => /\.jpe?g$/i.test(f));
    expect(jpgFiles).toEqual([]);

    const totalBytes = files.reduce(
      (sum, f) => sum + fs.statSync(path.join(imgDir, f)).size,
      0
    );
    expect(totalBytes).toBeLessThan(800 * 1024);
  });

  it('keeps lightweight responsive WebP hero/seasonal assets and accurate public catalogue metadata', () => {
    const home = readText('src/components/HomeView.tsx');
    const catalog = readText('src/data/catalog.ts');
    const html = readText('index.html');

    for (const source of [home, catalog]) {
      expect(source).not.toMatch(
        /hero_banner_fitness_lifestyle|hero_banner_sports_court|hero_banner_home_kitchen|banner_seasonal_recovery/i
      );
    }
    expect(home).toContain('unique public products');
    expect(home).toContain('source photo references');
    expect(home).toContain('srcSet=');
    expect(html).toContain('rel="preload"');
    expect(html).toContain(HERO_SLIDES[0].imageSm);
    expect(html).toContain('Sadopur (Dadri, UP)');
    expect(html).toContain('Malur (Bengaluru)');
  });

  it('keeps all 6 draft policy pages, business details, and mobile/desktop navigation wired', () => {
    const header = readText('src/components/Header.tsx');
    const footer = readText('src/components/Footer.tsx');
    const infoView = readText('src/components/InfoPageView.tsx');
    const app = readText('src/App.tsx');

    expect(INFO_PAGE_NAV.map((p) => p.id)).toEqual([
      'about',
      'contact',
      'shipping',
      'returns',
      'privacy',
      'terms',
    ]);

    for (const item of INFO_PAGE_NAV) {
      expect(header).toContain(`'${item.id}'`);
      expect(app).toContain(`'${item.id}'`);
    }
    expect(footer).toContain('INFO_PAGE_NAV');
    expect(infoView).toContain('POLICY_DRAFT_BANNER');
    expect(WAREHOUSE_HUBS.noida.phone).toBe('+91 9780408888');
    expect(WAREHOUSE_HUBS.noida.pinCode).toBe('203207');
    expect(WAREHOUSE_HUBS.bangalore.phone).toBe('+91 9780048888');
    expect(WAREHOUSE_HUBS.bangalore.pinCode).toBe('563130');
    expect(BUSINESS_INFO.supportPhone).toBe('+91 8512828888');
    expect(BUSINESS_INFO.supportEmail).toBe('info@manogyam.com');
    expect(BUSINESS_INFO.whatsappStatus).toBe('Setup pending');

    // Desktop & mobile navigation controls
    expect(header).toContain('Shop All');
    expect(header).toContain('Fitness');
    expect(header).toContain('Sports');
    expect(header).toContain('Amazing Deals');
    expect(header).toContain('Product Guides');
    expect(header).toContain('id="mobile-nav-search"');
    expect(header).toContain('Open navigation menu');
    expect(header).toContain('Close navigation menu');
  });

  it('guards AccountView document labels and CartDrawer/MobileStickyBagBar against misleading invoice or ₹0/Free flicker', () => {
    const account = readText('src/components/AccountView.tsx');
    const cart = readText('src/components/CartDrawer.tsx');
    const app = readText('src/App.tsx');

    expect(account).not.toContain('TAX INVOICE SNAPSHOT');
    expect(account).not.toContain('Dispatched from {getWarehouseLabel');
    expect(account).toContain('Cancellation Summary');
    expect(account).toContain('Not Dispatched (Cancelled)');
    expect(account).toContain('Not Issued (Cancelled)');
    expect(account).toContain('Not Yet Dispatched');
    expect(account).toContain('Pending Dispatch');
    expect(account).toContain('NOT A TAX INVOICE');
    expect(account).toContain('NOT A REAL TAX INVOICE');

    expect(cart).toContain('cartQuoteStatus');
    expect(cart).toContain('Calculating shipping &amp; demo totals from server...');
    expect(cart).toContain('Retry Pricing');
    expect(cart).toContain('Order Summary Only (Not a Tax Invoice)');
    expect(cart).toContain('Private Demo (Mock Only)');
    expect(app).toContain('cartQuoteStatus');
    expect(app).toContain('Calculating...');
  });
});

describe('Full Private Synthetic Customer Checkout, Tracking, Return & Isolation Flow', () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  const prevAdminPass = process.env.ADMIN_PASSWORD;

  let engine: SyntheticDemoStoreEngine;
  let app: ReturnType<typeof createApiApp>;

  beforeEach(() => {
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASS;
    engine = new SyntheticDemoStoreEngine({ seed: true });
    app = createApiApp(engine);
  });

  afterEach(() => {
    if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdminEmail;
    if (prevAdminPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevAdminPass;
  });

  it('completes register → PIN routing → cart → quote → mock UPI checkout → idempotent replay → tracking → cancel/restock → COD → admin dispatch/deliver → return → logout', async () => {
    // 1. Catalog loads all 106 unique imported public products
    const catRes = await request(app).get('/api/catalog/products').expect(200);
    expect(catRes.body.products).toHaveLength(106);
    const firstProd = catRes.body.products[0];
    const firstVar = firstProd.variants[0];
    const secondProd = catRes.body.products[1];
    const secondVar = secondProd.variants[0];

    // Admin explicitly verifies stock on firstProd so this end-to-end flow verifies deduction + restock
    const adminSeedLogin = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASS })
      .expect(200);
    await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminSeedLogin.body.token}`)
      .send({
        productId: firstProd.id,
        variantId: firstVar.id,
        warehouse: 'noida',
        newQuantity: 10,
      })
      .expect(200);
    const initialNoidaStock = 10;

    // 2. Register two isolated synthetic customers
    const regA = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Synthetic Buyer A',
        email: 'buyer-a@synthetic.test',
        phone: '+91 98111 00001',
        password: 'SyntheticPassword!2026',
        defaultPin: '203207',
        city: 'Dadri',
        state: 'Uttar Pradesh',
      })
      .expect(201);
    expect(regA.body.user.role).toBe('customer');
    const tokenA = regA.body.token as string;

    const regB = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Synthetic Buyer B',
        email: 'buyer-b@synthetic.test',
        phone: '+91 98450 00002',
        password: 'SyntheticPassword!2026',
        defaultPin: '563130',
        city: 'Kolar',
        state: 'Karnataka',
      })
      .expect(201);
    const tokenB = regB.body.token as string;

    // 3. PIN routing matches both verified hub PINs
    const upPin = await request(app)
      .post('/api/shipping/pin-check')
      .send({ pin: '203207' })
      .expect(200);
    expect(upPin.body.result.assignedHub).toBe('noida');
    expect(upPin.body.result.serviceable).toBe(true);

    const blrPin = await request(app)
      .post('/api/shipping/pin-check')
      .send({ pin: '563130' })
      .expect(200);
    expect(blrPin.body.result.assignedHub).toBe('bangalore');
    expect(blrPin.body.result.serviceable).toBe(true);

    // 4. Add items to server-side cart & quote with promo
    await request(app)
      .put('/api/cart/item')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: firstProd.id, variantId: firstVar.id, quantity: 2 })
      .expect(200);

    const cartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(cartRes.body.items).toHaveLength(1);
    expect(cartRes.body.items[0].quantity).toBe(2);

    const quoteRes = await request(app)
      .post('/api/cart/quote')
      .send({
        items: [{ productId: firstProd.id, variantId: firstVar.id, quantity: 2 }],
        promoCode: 'MANOGYAM200',
      })
      .expect(200);
    expect(quoteRes.body.quote.subtotal).toBeGreaterThan(0);
    expect(quoteRes.body.quote.grandTotal).toBeGreaterThan(0);

    // 5. Checkout with Mock UPI (Demo) — never records Paid
    const checkoutPayload = {
      items: [{ productId: firstProd.id, variantId: firstVar.id, quantity: 2 }],
      address: {
        fullName: 'Synthetic Buyer A',
        phone: '+91 98111 00001',
        email: 'buyer-a@synthetic.test',
        line1: 'Village Sadopur Demo Lane',
        city: 'Dadri',
        state: 'Uttar Pradesh',
        pinCode: '203207',
      },
      paymentMethod: 'Mock UPI (Demo)',
      idempotencyKey: 'synthetic-flow-upi-001',
    };

    const order1 = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(checkoutPayload)
      .expect(201);
    expect(order1.body.replayed).toBe(false);
    expect(order1.body.order.warehouse).toBe('noida');
    expect(order1.body.order.paymentStatus).toMatch(/Pending/i);
    expect(order1.body.order.paymentStatus).not.toBe('Paid');
    expect(order1.body.order.trackingNumber).toBeTruthy();
    const order1Id = order1.body.order.id as string;

    // 6. Replay exact same idempotencyKey -> no double deduction
    const replay = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(checkoutPayload)
      .expect(200);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.order.id).toBe(order1Id);

    // 7. Customer B cannot read Customer A's private order
    const forbidden = await request(app)
      .get(`/api/orders/${order1Id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect([403, 404]).toContain(forbidden.status);

    // 8. Cancel order1 & verify stock restored
    const catMid = await request(app).get(`/api/catalog/products/${firstProd.id}`).expect(200);
    const midVar = catMid.body.product.variants.find((v: { id: string }) => v.id === firstVar.id);
    expect(midVar.stock.noida - midVar.stock.reservedNoida).toBe(initialNoidaStock - 2);

    const cancelRes = await request(app)
      .post(`/api/orders/${order1Id}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(cancelRes.body.order.status).toBe('Cancelled');
    // Unverified Mock UPI cancellation MUST NOT claim a refund occurred
    expect(cancelRes.body.order.paymentStatus).toBe(
      'Cancelled — No Payment Collected'
    );
    expect(cancelRes.body.order.paymentStatus).not.toMatch(/refund/i);
    expect(cancelRes.body.order.trackingStatus).toMatch(/No Dispatch/i);

    const catRestored = await request(app).get(`/api/catalog/products/${firstProd.id}`).expect(200);
    const restoredVar = catRestored.body.product.variants.find((v: { id: string }) => v.id === firstVar.id);
    expect(restoredVar.stock.noida - restoredVar.stock.reservedNoida).toBe(initialNoidaStock);

    // 8b. Admin cancelling an unverified COD order also must not claim a refund
    const codCancelTarget = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        items: [{ productId: secondProd.id, variantId: secondVar.id, quantity: 1 }],
        address: {
          fullName: 'Synthetic Buyer A',
          phone: '+91 98111 00001',
          email: 'buyer-a@synthetic.test',
          line1: 'Sadopur Test Street',
          city: 'Dadri',
          state: 'Uttar Pradesh',
          pinCode: '203207',
        },
        paymentMethod: 'Cash on Delivery (Mock)',
        idempotencyKey: 'synthetic-flow-cod-cancel-001b',
      })
      .expect(201);
    const adminCancelLogin = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASS })
      .expect(200);
    const adminCancelled = await request(app)
      .patch(`/api/admin/orders/${codCancelTarget.body.order.id}/status`)
      .set('Authorization', `Bearer ${adminCancelLogin.body.token}`)
      .send({ status: 'Cancelled' })
      .expect(200);
    expect(adminCancelled.body.order.paymentStatus).toBe(
      'Cancelled — No Payment Collected'
    );

    // 9. Second order with Cash on Delivery (Mock) -> Admin dispatches & delivers -> Customer tracks & requests return
    const order2 = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        items: [{ productId: secondProd.id, variantId: secondVar.id, quantity: 1 }],
        address: {
          fullName: 'Synthetic Buyer A',
          phone: '+91 98111 00001',
          email: 'buyer-a@synthetic.test',
          line1: 'Malur Industrial Demo Road',
          city: 'Kolar',
          state: 'Karnataka',
          pinCode: '563130',
        },
        paymentMethod: 'Cash on Delivery (Mock)',
        idempotencyKey: 'synthetic-flow-cod-002',
      })
      .expect(201);
    const order2Id = order2.body.order.id as string;
    expect(order2.body.order.warehouse).toBe('bangalore');

    const adminLogin = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASS })
      .expect(200);
    const adminToken = adminLogin.body.token as string;

    await request(app)
      .patch(`/api/admin/orders/${order2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'Dispatched',
        trackingStatus: 'Mock courier departed Malur / Bengaluru hub',
      })
      .expect(200);

    const trackedDispatched = await request(app)
      .get(`/api/orders/${order2Id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(trackedDispatched.body.order.status).toBe('Dispatched');
    expect(trackedDispatched.body.order.trackingStatus).toBe(
      'Mock courier departed Malur / Bengaluru hub'
    );

    await request(app)
      .patch(`/api/admin/orders/${order2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'Delivered',
        trackingStatus: 'Mock delivery completed',
      })
      .expect(200);

    const returnRes = await request(app)
      .post(`/api/orders/${order2Id}/return`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        reason: 'Size / weight variant mismatch',
        resolution: 'Mock Refund Adjustment',
        notes: 'Synthetic test return',
      })
      .expect(200);
    expect(returnRes.body.order.returnRequest).toBeDefined();
    expect(returnRes.body.order.returnRequest.resolution).toBe('Mock Refund Adjustment');

    // 10. Logout invalidates token
    await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(401);
  });
});
