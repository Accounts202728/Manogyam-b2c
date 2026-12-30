import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import {
  getPublicCatalogueSummary,
  ORIGINAL_MANOGYAM_LOGO_URL,
  PUBLIC_CATALOGUE_PRODUCTS,
} from '../server/db/publicCatalogue';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';
import { SYNTHETIC_PRODUCTS } from '../server/db/syntheticSeed';

const TEST_ADMIN_EMAIL = 'ops-admin@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'PilotAdmin!2026#Secure';

describe('Public Manogyam Catalogue (106 Unique Products, 607 Verified Photo Refs & Original Logo)', () => {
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

  it('imports exactly 106 unique products and 607 unique CloudFront photo refs with zero duplicates', () => {
    expect(PUBLIC_CATALOGUE_PRODUCTS).toHaveLength(106);

    const ids = new Set<string>();
    const imageUrls = new Set<string>();

    for (const p of PUBLIC_CATALOGUE_PRODUCTS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);

      // Zero invented ratings or reviews
      expect(p.rating).toBeUndefined();
      expect(p.reviewCount).toBe(0);

      // Zero invented live stock
      expect(p.stockVerified).toBe(false);
      for (const v of p.variants) {
        expect(v.stock.noida).toBe(0);
        expect(v.stock.bangalore).toBe(0);
        expect(v.sellingPrice).toBeGreaterThan(0);
        expect(v.mrp).toBeGreaterThanOrEqual(v.sellingPrice);
      }

      // Clean text (zero raw HTML markup leaked into rendered fields)
      expect(p.description).not.toMatch(/<\/?[a-z][^>]*>/i);
      expect(p.shortDescription).not.toMatch(/<\/?[a-z][^>]*>/i);
      for (const h of p.highlights) {
        expect(h).not.toMatch(/<\/?[a-z][^>]*>/i);
      }

      // Matching verified HTTPS CloudFront photo refs
      expect(p.images && p.images.length > 0).toBe(true);
      for (const img of p.images ?? []) {
        expect(img.sourceUrl).toMatch(/^https:\/\/d2osvuifmjbsao\.cloudfront\.net\//i);
        expect(img.localAsset.length).toBeGreaterThan(0);
        expect(imageUrls.has(img.sourceUrl)).toBe(false);
        imageUrls.add(img.sourceUrl);
      }
    }

    expect(imageUrls.size).toBe(607);
  });

  it('preserves exact category, collection, and owner-review summary counts via /api/catalog/summary', async () => {
    const summary = getPublicCatalogueSummary();
    expect(summary.uniqueProducts).toBe(106);
    expect(summary.uniqueImages).toBe(607);
    expect(summary.categoryCounts.Sports).toBe(85);
    expect(summary.categoryCounts.Fitness).toBe(14);
    expect(summary.categoryCounts['Needs category review']).toBe(7);
    expect(summary.collectionCounts['AMAZING DEALS']).toBe(34);
    expect(summary.collectionCounts['BEST SELLERS']).toBe(8);
    expect(summary.collectionCounts['TOP PRODUCTS']).toBe(7);

    const apiSummary = await request(app).get('/api/catalog/summary').expect(200);
    expect(apiSummary.body.summary.uniqueProducts).toBe(106);
    expect(apiSummary.body.summary.uniqueImages).toBe(607);

    const dealsRes = await request(app)
      .get('/api/catalog/products')
      .query({ collection: 'AMAZING DEALS' })
      .expect(200);
    expect(dealsRes.body.products).toHaveLength(34);

    const bestRes = await request(app)
      .get('/api/catalog/products')
      .query({ collection: 'BEST SELLERS' })
      .expect(200);
    expect(bestRes.body.products).toHaveLength(8);

    const topRes = await request(app)
      .get('/api/catalog/products')
      .query({ collection: 'TOP PRODUCTS' })
      .expect(200);
    expect(topRes.body.products).toHaveLength(7);
  });

  it('wires the original Manogyam logo asset and preserves the legacy 8-product v1 archive untouched', async () => {
    const logoDiskPath = path.resolve(
      process.cwd(),
      'public',
      ORIGINAL_MANOGYAM_LOGO_URL.replace(/^\/+/, '')
    );
    expect(fs.existsSync(logoDiskPath)).toBe(true);

    const cfgRes = await request(app).get('/api/config/public').expect(200);
    expect(cfgRes.body.config.logoUrl).toBe(ORIGINAL_MANOGYAM_LOGO_URL);

    expect(
      fs.existsSync(path.resolve(process.cwd(), 'archive/legacy-demo-v1/README.md'))
    ).toBe(true);
    expect(SYNTHETIC_PRODUCTS).toHaveLength(8);
  });

  it('protects /api/admin/catalog/media-manifest with RBAC and returns all 607 photo migration entries', async () => {
    await request(app).get('/api/admin/catalog/media-manifest').expect(401);

    const cust = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Media Test Buyer',
        email: 'media-buyer@synthetic.test',
        phone: '+91 98111 66778',
        password: 'Password123!',
        defaultPin: '203207',
        city: 'Dadri',
        state: 'Uttar Pradesh',
      })
      .expect(201);

    await request(app)
      .get('/api/admin/catalog/media-manifest')
      .set('Authorization', `Bearer ${cust.body.token}`)
      .expect(403);

    const admin = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASS })
      .expect(200);

    const manifest = await request(app)
      .get('/api/admin/catalog/media-manifest')
      .set('Authorization', `Bearer ${admin.body.token}`)
      .expect(200);

    expect(manifest.body.summary.uniqueProducts).toBe(106);
    expect(manifest.body.totalAssetRefs).toBe(607);
    expect(manifest.body.assets).toHaveLength(607);
    expect(manifest.body.hostingMode).toBe('CLOUDFRONT_CDN_TEMPORARY');
    expect(manifest.body.targetLocalDirectory).toBe('public/assets/catalogue/');
  });

  it('supports honest unverified-stock mock checkout and cancellation without inventing or restoring stock', async () => {
    const sampleProduct = PUBLIC_CATALOGUE_PRODUCTS[0];
    const sampleVariant = sampleProduct.variants[0];

    const cust = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Pilot Mock Buyer',
        email: 'pilot-mock@synthetic.test',
        phone: '+91 98450 22334',
        password: 'Password123!',
        defaultPin: '563130',
        city: 'Malur',
        state: 'Karnataka',
      })
      .expect(201);

    const orderRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${cust.body.token}`)
      .set('Idempotency-Key', 'idem-public-unverified-001')
      .send({
        items: [
          {
            productId: sampleProduct.id,
            variantId: sampleVariant.id,
            quantity: 1,
          },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: {
          fullName: 'Pilot Mock Buyer',
          phone: '+91 98450 22334',
          email: 'pilot-mock@synthetic.test',
          line1: 'Malur Industrial Area Phase 3',
          city: 'Malur',
          state: 'Karnataka',
          pinCode: '563130',
        },
      })
      .expect(201);

    expect(orderRes.body.order.warehouse).toBe('bangalore');
    expect(orderRes.body.order.unverifiedStockMock).toBe(true);
    expect(orderRes.body.order.paymentStatus).toMatch(/Pending/i);

    const cancelRes = await request(app)
      .post(`/api/orders/${orderRes.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${cust.body.token}`)
      .expect(200);

    expect(cancelRes.body.order.status).toBe('Cancelled');
    expect(cancelRes.body.order.paymentStatus).toBe(
      'Cancelled — No Payment Collected'
    );

    // Stock MUST remain 0 (never invented on cancellation)
    const afterProd = await request(app)
      .get(`/api/catalog/products/${sampleProduct.id}`)
      .expect(200);
    expect(afterProd.body.product.variants[0].stock.noida).toBe(0);
    expect(afterProd.body.product.variants[0].stock.bangalore).toBe(0);
  });
});
