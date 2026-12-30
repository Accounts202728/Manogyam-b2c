import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { createApiApp } from '../server/app';
import { runPostgresMigrations } from '../server/db/migrate';
import { provisionPostgresAdminAccount } from '../server/db/provisionAdmin';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';
import { hashPasswordAsync, verifyPasswordAsync } from '../server/security/crypto';
import {
  BoundedMemoryRateLimitStore,
  resolveTrustedClientIp,
  resolveTrustedProxyHops,
} from '../server/security/rateLimit';

describe('Release Security & Catalogue Import Correctness (Synthetic Pilot)', () => {
  const savedAdminEmail = process.env.ADMIN_EMAIL;
  const savedAdminPassword = process.env.ADMIN_PASSWORD;

  beforeEach(() => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
  });

  afterEach(() => {
    if (savedAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = savedAdminEmail;
    if (savedAdminPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = savedAdminPassword;
  });

  it('NEVER elevates a pre-existing customer or old token when ADMIN_EMAIL conflicts with their email', async () => {
    const engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    const app = createApiApp(engine);

    // 1. Customer registers normally
    const regRes = await request(app).post('/api/auth/register').send({
      fullName: 'Alice Customer',
      email: 'alice.customer@example.com',
      phone: '+91 98111 22334',
      password: 'CustomerPassword#2026',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    expect(regRes.status).toBe(201);
    const aliceOldToken = regRes.body.token as string;
    expect(regRes.body.user.role).toBe('customer');

    // Confirm Alice cannot access admin endpoints
    const beforeAdminCheck = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${aliceOldToken}`);
    expect(beforeAdminCheck.status).toBe(403);

    // 2. Misconfigured env sets ADMIN_EMAIL to Alice's existing customer email!
    process.env.ADMIN_EMAIL = 'alice.customer@example.com';
    process.env.ADMIN_PASSWORD = 'EnvAdminPassword#9999';

    // 3. Explicit admin provisioning MUST refuse to promote Alice's customer account
    await expect(
      engine.provisionAdminAccount({
        email: 'alice.customer@example.com',
        password: 'DedicatedAdminPassword#9999',
      })
    ).rejects.toMatchObject({ status: 409, code: 'ADMIN_EMAIL_CONFLICT' });

    // 4. Attempting admin login with Alice's email + env admin password MUST fail generically
    const hijackLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'alice.customer@example.com',
      password: 'EnvAdminPassword#9999',
    });
    expect(hijackLogin.status).toBe(401);
    expect(hijackLogin.body.code).toBe('INVALID_CREDENTIALS');

    // Also attempting standard login with env admin password MUST fail
    const hijackStdLogin = await request(app).post('/api/auth/login').send({
      email: 'alice.customer@example.com',
      password: 'EnvAdminPassword#9999',
    });
    expect(hijackStdLogin.status).toBe(401);

    // 5. Alice's pre-existing token MUST STILL be non-admin (403 on admin routes)
    const afterAdminCheck = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${aliceOldToken}`);
    expect(afterAdminCheck.status).toBe(403);

    // 6. Alice logging in with her own customer password remains strictly customer
    const aliceRelogin = await request(app).post('/api/auth/login').send({
      email: 'alice.customer@example.com',
      password: 'CustomerPassword#2026',
    });
    expect(aliceRelogin.status).toBe(200);
    expect(aliceRelogin.body.user.role).toBe('customer');

    // 7. Customer account cannot log into /api/auth/admin/login even with valid customer password
    const custOnAdminGate = await request(app).post('/api/auth/admin/login').send({
      email: 'alice.customer@example.com',
      password: 'CustomerPassword#2026',
    });
    expect(custOnAdminGate.status).toBe(401);
    expect(custOnAdminGate.body.code).toBe('INVALID_CREDENTIALS');

    await engine.close();
  });

  it('allows proper scoped admin login and transactionally revokes ALL old sessions on credential/role/config changes', async () => {
    const engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    const app = createApiApp(engine);

    // 1. Explicit scoped admin provisioning succeeds for a dedicated admin email
    const prov1 = await engine.provisionAdminAccount({
      email: 'ops.admin@manogyam.local',
      password: 'OpsAdminStrong#2026',
      fullName: 'Manogyam Ops Admin',
    });
    expect(prov1.role).toBe('admin');
    expect(prov1.created).toBe(true);
    expect(prov1.sessionVersion).toBe(1);

    // 2. Scoped admin login succeeds and accesses admin overview
    const login1 = await request(app).post('/api/auth/admin/login').send({
      email: 'ops.admin@manogyam.local',
      password: 'OpsAdminStrong#2026',
    });
    expect(login1.status).toBe(200);
    expect(login1.body.user.role).toBe('admin');
    const adminToken1 = login1.body.token as string;

    const ov1 = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken1}`);
    expect(ov1.status).toBe(200);

    // 3. Re-provisioning / rotating admin password increments sessionVersion & revokes ALL old tokens
    const prov2 = await engine.provisionAdminAccount({
      email: 'ops.admin@manogyam.local',
      password: 'RotatedOpsAdmin#2027',
    });
    expect(prov2.sessionVersion).toBe(2);
    expect(prov2.revokedSessions).toBe(1);

    const staleAfterRotate = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken1}`);
    expect(staleAfterRotate.status).toBe(401);

    // New password logs in cleanly
    const login2 = await request(app).post('/api/auth/admin/login').send({
      email: 'ops.admin@manogyam.local',
      password: 'RotatedOpsAdmin#2027',
    });
    expect(login2.status).toBe(200);
    const adminToken2 = login2.body.token as string;

    // 4. Transactional role change immediately revokes ALL sessions (old admin token fails 401)
    const roleChange = await engine.changeUserRoleTransactional(prov2.id, 'customer');
    expect(roleChange.sessionVersion).toBe(3);
    expect(roleChange.revokedSessions).toBe(1);

    const staleAfterRoleDemote = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken2}`);
    expect(staleAfterRoleDemote.status).toBe(401);

    // 5. Env-admin config rotation immediately invalidates stale env-admin token
    process.env.ADMIN_EMAIL = 'env.admin@manogyam.local';
    process.env.ADMIN_PASSWORD = 'EnvFirstPassword#2026';

    const envLogin1 = await request(app).post('/api/auth/admin/login').send({
      email: 'env.admin@manogyam.local',
      password: 'EnvFirstPassword#2026',
    });
    expect(envLogin1.status).toBe(200);
    const envToken1 = envLogin1.body.token as string;

    const envOv1 = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${envToken1}`);
    expect(envOv1.status).toBe(200);

    // Rotate ADMIN_PASSWORD in environment -> old envToken1 MUST be rejected immediately
    process.env.ADMIN_PASSWORD = 'EnvSecondPassword#2027';
    const envStale = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${envToken1}`);
    expect(envStale.status).toBe(401);

    await engine.close();
  });

  it('enforces bounded rate limits per normalized account & trusted IP without X-Forwarded-For spoofing', async () => {
    const engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    const app = createApiApp(engine, {
      trustedProxyHops: 0,
      rateLimits: {
        loginAccount: { windowMs: 60_000, maxAttempts: 3, blockDurationMs: 60_000 },
        loginIp: { windowMs: 60_000, maxAttempts: 5, blockDurationMs: 60_000 },
        adminLoginAccount: { windowMs: 60_000, maxAttempts: 2, blockDurationMs: 60_000 },
        adminLoginIp: { windowMs: 60_000, maxAttempts: 4, blockDurationMs: 60_000 },
        registerAccount: { windowMs: 60_000, maxAttempts: 2, blockDurationMs: 60_000 },
        registerIp: { windowMs: 60_000, maxAttempts: 3, blockDurationMs: 60_000 },
      },
    });

    // 1. Account rate limit trips on normalized email (case/whitespace normalized)
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`) // spoofed header MUST be ignored when hops=0
        .send({ email: i % 2 === 0 ? ' Target@Example.com ' : 'target@example.com', password: 'WrongPassword1!' });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    }

    const acctLimited = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({ email: 'TARGET@example.com', password: 'WrongPassword1!' });
    expect(acctLimited.status).toBe(429);
    expect(acctLimited.body.code).toBe('RATE_LIMITED');
    expect(Number(acctLimited.headers['retry-after'])).toBeGreaterThanOrEqual(1);

    // 2. IP rate limit trips even when rotating emails AND spoofing X-Forwarded-For
    const r4 = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({ email: 'other1@example.com', password: 'WrongPassword1!' });
    expect(r4.status).toBe(401);

    // 5th total attempt from the same real socket IP already happened on acctLimited above, so next MUST be 429
    const ipLimited = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.11')
      .send({ email: 'other2@example.com', password: 'WrongPassword1!' });
    expect(ipLimited.status).toBe(429);
    expect(ipLimited.body.code).toBe('RATE_LIMITED');

    // 3. Admin login endpoint also enforces its own stricter account & IP limits
    for (let i = 0; i < 2; i += 1) {
      const res = await request(app)
        .post('/api/auth/admin/login')
        .send({ email: 'admin.probe@manogyam.local', password: 'WrongPassword1!' });
      expect(res.status).toBe(401);
    }
    const adminLimited = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: 'admin.probe@manogyam.local', password: 'WrongPassword1!' });
    expect(adminLimited.status).toBe(429);

    // 4. Register endpoint enforces bounded rate limits
    for (let i = 0; i < 3; i += 1) {
      await request(app).post('/api/auth/register').send({
        fullName: `Flood User ${i}`,
        email: `flood.${i}@example.com`,
        phone: '+91 98110 00001',
        password: 'ValidPassword123',
        defaultPin: '201301',
        city: 'Noida',
        state: 'Uttar Pradesh',
      });
    }
    const regLimited = await request(app).post('/api/auth/register').send({
      fullName: 'Flood User 4',
      email: 'flood.4@example.com',
      phone: '+91 98110 00004',
      password: 'ValidPassword123',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    expect(regLimited.status).toBe(429);

    // 5. Proxy hop extraction unit verification & bounded memory eviction
    expect(resolveTrustedProxyHops({})).toBe(0);
    expect(resolveTrustedProxyHops({ TRUSTED_PROXY_HOPS: '1' })).toBe(1);
    expect(() => resolveTrustedProxyHops({ TRUSTED_PROXY_HOPS: '99' })).toThrow();

    const fakeReq = {
      headers: { 'x-forwarded-for': '1.1.1.1, 198.51.100.42' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Parameters<typeof resolveTrustedClientIp>[0];
    // hops=0 ignores XFF completely
    expect(resolveTrustedClientIp(fakeReq, 0)).toBe('127.0.0.1');
    // hops=1 reads rightmost trusted hop (ignores attacker's leftmost 1.1.1.1)
    expect(resolveTrustedClientIp(fakeReq, 1)).toBe('198.51.100.42');

    // Bounded memory store caps bucket count under flood
    const memStore = new BoundedMemoryRateLimitStore(50);
    for (let i = 0; i < 120; i += 1) {
      await memStore.consume(`flood:${i}`, {
        windowMs: 60_000,
        maxAttempts: 5,
        blockDurationMs: 60_000,
      });
    }
    expect(await memStore.size()).toBeLessThanOrEqual(50);

    // Async bounded scrypt hashes and verifies concurrently
    const hashes = await Promise.all([
      hashPasswordAsync('ConcurrentPass#1'),
      hashPasswordAsync('ConcurrentPass#2'),
      hashPasswordAsync('ConcurrentPass#3'),
    ]);
    const checks = await Promise.all([
      verifyPasswordAsync('ConcurrentPass#1', hashes[0].hash, hashes[0].salt),
      verifyPasswordAsync('WrongPass', hashes[1].hash, hashes[1].salt),
      verifyPasswordAsync('ConcurrentPass#3', hashes[2].hash, hashes[2].salt),
    ]);
    expect(checks).toEqual([true, false, true]);

    await engine.close();
  });

  it('enforces staged draft import validation, scoped reviewDigest, atomic rollback, and omits unknown fields', async () => {
    const engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    const app = createApiApp(engine);

    await engine.provisionAdminAccount({
      email: 'catalog.admin@manogyam.local',
      password: 'CatalogAdmin#2026',
    });
    const adminLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'catalog.admin@manogyam.local',
      password: 'CatalogAdmin#2026',
    });
    const adminToken = adminLogin.body.token as string;
    const initialCount = (await engine.listProducts(true)).length;

    // 1. Rejects forbidden stock overwrite, invented rating, invalid prices/weight/HSN/GST/URL/publish states, duplicate SKU in batch
    const badBatch = [
      {
        name: 'Valid Draft Kettlebell',
        brand: 'Quick Fit',
        category: 'Fitness Accessories',
        unitType: 'piece',
        sku: 'QF-KB-VALID-01',
        variantLabel: '8kg Cast Iron (1 Piece)',
        hsnCode: '95069190',
        mrp: 1999,
        sellingPrice: 1499,
        gstRate: 18,
      },
      {
        name: 'Bad Row Bundle',
        brand: 'Quick Fit',
        category: 'Fitness Accessories',
        unitType: 'piece',
        sku: 'QF-KB-VALID-01', // duplicate SKU in batch
        variantLabel: 'Bad',
        hsnCode: 'ABC', // invalid HSN
        mrp: 1000,
        sellingPrice: 1500, // exceeds MRP
        gstRate: 5, // invalid GST
        weightKg: -2, // invalid weight
        image: 'javascript:alert(1)', // unsafe URL
        status: 'active', // new product cannot publish directly active
        noidaStock: 50, // forbidden live stock overwrite
        rating: 5, // forbidden fabricated rating
      },
    ];

    const badPreview = await request(app)
      .post('/api/admin/catalog/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows: badBatch, allowDuplicateUpdate: false });
    expect(badPreview.status).toBe(200);
    expect(badPreview.body.valid).toBe(false);
    expect(badPreview.body.reviewDigest).toBeNull();
    const errorCodes = badPreview.body.errors.map((e: { code: string }) => e.code);
    expect(errorCodes).toContain('STOCK_OVERWRITE_PROHIBITED');
    expect(errorCodes).toContain('UNVERIFIED_RATING_PROHIBITED');
    expect(errorCodes).toContain('DUPLICATE_SKU_IN_BATCH');
    expect(errorCodes).toContain('INVALID_HSN');
    expect(errorCodes).toContain('PRICE_EXCEEDS_MRP');
    expect(errorCodes).toContain('INVALID_GST_RATE');
    expect(errorCodes).toContain('INVALID_WEIGHT');
    expect(errorCodes).toContain('INVALID_IMAGE_URL');
    expect(errorCodes).toContain('NEW_PRODUCT_MUST_BE_DRAFT');

    // Atomic rollback: attempting commit with invalid batch leaves catalog completely unchanged (ZERO rows created)
    const badCommit = await request(app)
      .post('/api/admin/catalog/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: badBatch,
        allowDuplicateUpdate: false,
        reviewDigest: 'a'.repeat(64),
      });
    expect(badCommit.status).toBe(400);
    expect(badCommit.body.code).toBe('CATALOG_IMPORT_INVALID');
    expect((await engine.listProducts(true)).length).toBe(initialCount);

    // 2. Clean new product preview + tampered digest rejection + valid staged draft commit
    const cleanRow = [
      {
        name: 'Manogyam Silicone Spatula Set',
        brand: 'Manogyam',
        category: 'Home & Kitchen',
        unitType: 'set',
        sku: 'MNG-KIT-SPAT-01',
        variantLabel: '3-Piece Heat-Resistant Set',
        hsnCode: '39241090',
        mrp: 899,
        sellingPrice: 599,
        gstRate: 18,
      },
    ];

    const okPreview = await request(app)
      .post('/api/admin/catalog/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows: cleanRow, allowDuplicateUpdate: false });
    expect(okPreview.status).toBe(200);
    expect(okPreview.body.valid).toBe(true);
    expect(okPreview.body.summary).toMatchObject({
      totalRows: 1,
      toCreateDraft: 1,
      toUpdateMetadata: 0,
      liveStockProtected: true,
    });
    const digest = okPreview.body.reviewDigest as string;
    expect(digest).toMatch(/^[a-f0-9]{64}$/);

    // Tampered payload with original digest MUST fail 409 IMPORT_DIGEST_MISMATCH
    const tamperedCommit = await request(app)
      .post('/api/admin/catalog/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: [{ ...cleanRow[0], sellingPrice: 499 }],
        allowDuplicateUpdate: false,
        reviewDigest: digest,
      });
    expect(tamperedCommit.status).toBe(409);
    expect(tamperedCommit.body.code).toBe('IMPORT_DIGEST_MISMATCH');
    expect((await engine.listProducts(true)).length).toBe(initialCount);

    // Valid commit creates staged draft with 0 hub stock & omitted weightKg/warranty/rating
    const okCommit = await request(app)
      .post('/api/admin/catalog/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: cleanRow,
        allowDuplicateUpdate: false,
        reviewDigest: digest,
      });
    expect(okCommit.status).toBe(201);
    expect(okCommit.body).toMatchObject({
      created: 1,
      updated: 0,
      liveStockPreserved: true,
    });

    const allProducts = await engine.listProducts(true);
    const created = allProducts.find((p) =>
      p.variants.some((v) => v.sku === 'MNG-KIT-SPAT-01')
    );
    expect(created).toBeDefined();
    expect(created!.status).toBe('draft');
    expect(created!.rating).toBeUndefined();
    expect(created!.warranty).toBeUndefined();
    expect(created!.variants[0].weightKg).toBeUndefined();
    expect(created!.variants[0].stock.noida).toBe(0);
    expect(created!.variants[0].stock.bangalore).toBe(0);

    // Public catalog does NOT expose newly staged draft
    const pubCat = await request(app).get('/api/catalog/products');
    expect(
      pubCat.body.products.some((p: { id: string }) => p.id === created!.id)
    ).toBe(false);

    await engine.close();
  });

  it('protects live Noida/Bangalore stock during metadata reimport, concurrent checkout, and versioned stock adjustments', async () => {
    const engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    const app = createApiApp(engine);

    await engine.provisionAdminAccount({
      email: 'inv.admin@manogyam.local',
      password: 'InvAdminStrong#2026',
    });
    const adminLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'inv.admin@manogyam.local',
      password: 'InvAdminStrong#2026',
    });
    const adminToken = adminLogin.body.token as string;

    const custReg = await request(app).post('/api/auth/register').send({
      fullName: 'Rohan Buyer',
      email: 'rohan.buyer@example.com',
      phone: '+91 98110 77889',
      password: 'RohanPassword#2026',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    const custToken = custReg.body.token as string;

    // Pick an active SKU with live Noida & Bangalore stock
    const targetProd = (await engine.listProducts(true)).find(
      (p) =>
        p.status === 'active' &&
        p.variants.some((v) => v.stock.noida >= 5 && v.stock.bangalore >= 5)
    )!;
    expect(targetProd).toBeDefined();
    const targetVar = targetProd.variants.find(
      (v) => v.stock.noida >= 5 && v.stock.bangalore >= 5
    )!;
    const startNoida = targetVar.stock.noida;
    const startBlr = targetVar.stock.bangalore;
    const startVersion = targetVar.stock.stockVersion ?? 1;

    const reimportRows = [
      {
        name: `${targetProd.name} (Metadata Refreshed)`,
        brand: targetProd.brand,
        category: targetProd.category,
        unitType: targetVar.unitType,
        sku: targetVar.sku,
        variantLabel: targetVar.label,
        hsnCode: targetProd.hsnCode,
        mrp: targetVar.mrp,
        sellingPrice: targetVar.sellingPrice,
        gstRate: targetVar.gstRate,
      },
    ];

    // 1. Existing SKU reimport fails unless allowDuplicateUpdate is explicitly true
    const blockedPreview = await request(app)
      .post('/api/admin/catalog/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows: reimportRows, allowDuplicateUpdate: false });
    expect(blockedPreview.status).toBe(200);
    expect(blockedPreview.body.valid).toBe(false);
    expect(blockedPreview.body.errors[0].code).toBe('DUPLICATE_SKU_UPDATE_REQUIRED');

    // 2. Preview with explicit allowDuplicateUpdate: true succeeds
    const updatePreview = await request(app)
      .post('/api/admin/catalog/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows: reimportRows, allowDuplicateUpdate: true });
    expect(updatePreview.status).toBe(200);
    expect(updatePreview.body.valid).toBe(true);
    const updateDigest = updatePreview.body.reviewDigest as string;

    // 3. Run concurrent checkout (deducts 2 units from Noida) AND metadata reimport in parallel!
    const [checkoutRes, reimportRes] = await Promise.all([
      request(app)
        .post('/api/orders/checkout')
        .set('Authorization', `Bearer ${custToken}`)
        .send({
          idempotencyKey: 'idem-concurrent-meta-reimport-01',
          paymentMethod: 'Mock UPI (Demo)',
          items: [
            {
              productId: targetProd.id,
              variantId: targetVar.id,
              quantity: 2,
            },
          ],
          address: {
            fullName: 'Rohan Buyer',
            phone: '+91 98110 77889',
            email: 'rohan.buyer@example.com',
            line1: 'Sector 62, Noida',
            city: 'Noida',
            state: 'Uttar Pradesh',
            pinCode: '201301',
          },
        }),
      request(app)
        .post('/api/admin/catalog/import/commit')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rows: reimportRows,
          allowDuplicateUpdate: true,
          reviewDigest: updateDigest,
        }),
    ]);

    expect(checkoutRes.status).toBe(201);
    expect(reimportRes.status).toBe(201);
    expect(reimportRes.body.updated).toBe(1);
    expect(reimportRes.body.liveStockPreserved).toBe(true);

    // Verify metadata updated AND live stock reflects the exact 2-unit checkout deduction (never clobbered!)
    const afterConcurrent = (await engine.getProduct(targetProd.id, true))!;
    const afterVar = afterConcurrent.variants.find((v) => v.id === targetVar.id)!;
    expect(afterConcurrent.name).toBe(`${targetProd.name} (Metadata Refreshed)`);
    expect(afterVar.stock.noida).toBe(startNoida - 2);
    expect(afterVar.stock.bangalore).toBe(startBlr);
    expect(afterVar.stock.stockVersion).toBe(startVersion + 1);

    // 4. Separate authorized versioned stock adjustment rejects stale stockVersion (409) and succeeds with current version
    const staleAdjust = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: targetProd.id,
        variantId: targetVar.id,
        warehouse: 'noida',
        newQuantity: 40,
        expectedStockVersion: startVersion, // stale!
      });
    expect(staleAdjust.status).toBe(409);
    expect(staleAdjust.body.code).toBe('STOCK_VERSION_CONFLICT');

    const freshAdjust = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: targetProd.id,
        variantId: targetVar.id,
        warehouse: 'noida',
        newQuantity: 40,
        expectedStockVersion: afterVar.stock.stockVersion,
      });
    expect(freshAdjust.status).toBe(200);
    const adjustedVar = freshAdjust.body.product.variants.find(
      (v: { id: string }) => v.id === targetVar.id
    );
    expect(adjustedVar.stock.noida).toBe(40);
    expect(adjustedVar.stock.stockVersion).toBe(afterVar.stock.stockVersion! + 1);

    await engine.close();
  });

  it('preserves live Noida/Bangalore stock, reservations, and stockVersion during ordinary product metadata edits after checkout, and keeps stock changes exclusively on versioned adjustment', async () => {
    const engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    const app = createApiApp(engine);

    await engine.provisionAdminAccount({
      email: 'meta.admin@manogyam.local',
      password: 'MetaAdminStrong#2026',
    });
    const adminLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'meta.admin@manogyam.local',
      password: 'MetaAdminStrong#2026',
    });
    const adminToken = adminLogin.body.token as string;

    const custReg = await request(app).post('/api/auth/register').send({
      fullName: 'Meera Shopper',
      email: 'meera.shopper@example.com',
      phone: '+91 98110 88990',
      password: 'MeeraPassword#2026',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    const custToken = custReg.body.token as string;

    // Choose a multi-variant active product so we verify BOTH stock preservation AND sibling variant retention
    const targetProd = (await engine.listProducts(true)).find(
      (p) =>
        p.status === 'active' &&
        p.variants.length >= 2 &&
        p.variants[0].stock.noida >= 6 &&
        p.variants[0].stock.bangalore >= 4
    )!;
    expect(targetProd).toBeDefined();
    const primaryVar = targetProd.variants[0];
    const siblingVar = targetProd.variants[1];
    const initialNoida = primaryVar.stock.noida;
    const initialBlr = primaryVar.stock.bangalore;
    const initialReservedNoida = primaryVar.stock.reservedNoida;
    const initialReservedBlr = primaryVar.stock.reservedBangalore;
    const initialVersion = primaryVar.stock.stockVersion ?? 1;

    // 1. Complete a customer demo checkout that deducts 3 units from Noida
    const checkoutRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        idempotencyKey: 'idem-meta-edit-after-checkout-01',
        paymentMethod: 'Mock UPI (Demo)',
        items: [
          {
            productId: targetProd.id,
            variantId: primaryVar.id,
            quantity: 3,
          },
        ],
        address: {
          fullName: 'Meera Shopper',
          phone: '+91 98110 88990',
          email: 'meera.shopper@example.com',
          line1: 'Sector 62, Noida',
          city: 'Noida',
          state: 'Uttar Pradesh',
          pinCode: '201301',
        },
      });
    expect(checkoutRes.status).toBe(201);

    const afterCheckout = (await engine.getProduct(targetProd.id, true))!;
    const afterCheckoutVar0 = afterCheckout.variants.find(
      (v) => v.id === primaryVar.id
    )!;
    expect(afterCheckoutVar0.stock.noida).toBe(initialNoida - 3);
    expect(afterCheckoutVar0.stock.bangalore).toBe(initialBlr);
    expect(afterCheckoutVar0.stock.stockVersion).toBe(initialVersion + 1);

    // 2. Stale client attempting to send old noidaStock/bangaloreStock in PUT /api/admin/products/:id is REJECTED (400)
    const staleStockAttempt = await request(app)
      .put(`/api/admin/products/${targetProd.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `${targetProd.name} (Stale Stock Attempt)`,
        brand: targetProd.brand,
        category: targetProd.category,
        unitType: targetProd.unitType,
        shortDescription: targetProd.shortDescription,
        description: targetProd.description,
        image: targetProd.image,
        featured: targetProd.featured,
        hsnCode: targetProd.hsnCode,
        warranty: targetProd.warranty,
        status: targetProd.status,
        variants: [
          {
            id: primaryVar.id,
            sku: primaryVar.sku,
            label: primaryVar.label,
            attribute: primaryVar.attribute,
            unitType: primaryVar.unitType,
            mrp: primaryVar.mrp,
            sellingPrice: primaryVar.sellingPrice,
            gstRate: primaryVar.gstRate,
            noidaStock: initialNoida, // stale pre-checkout value!
            bangaloreStock: initialBlr,
          },
        ],
      });
    expect(staleStockAttempt.status).toBe(400);
    expect(staleStockAttempt.body.code).toBe('VALIDATION_ERROR');
    expect(staleStockAttempt.body.error).toMatch(/inventory\/adjust/i);

    // 3. Valid metadata-only PUT /api/admin/products/:id updates metadata, keeps sibling variants,
    //    and leaves post-checkout Noida/Bangalore stock, reservations, and stockVersion 100% unchanged!
    const nextPrice = Math.max(100, primaryVar.sellingPrice - 50);
    const metaUpdateRes = await request(app)
      .put(`/api/admin/products/${targetProd.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `${targetProd.name} — Metadata Edited`,
        brand: targetProd.brand,
        category: targetProd.category,
        unitType: targetProd.unitType,
        shortDescription: `${targetProd.shortDescription} (Updated copy)`,
        description: targetProd.description,
        image: targetProd.image,
        featured: targetProd.featured,
        hsnCode: targetProd.hsnCode,
        warranty: targetProd.warranty,
        status: targetProd.status,
        variants: [
          {
            id: primaryVar.id,
            sku: primaryVar.sku,
            label: primaryVar.label,
            attribute: primaryVar.attribute,
            unitType: primaryVar.unitType,
            mrp: primaryVar.mrp,
            sellingPrice: nextPrice,
            gstRate: primaryVar.gstRate,
            weightKg: primaryVar.weightKg,
            reorderThreshold: primaryVar.stock.reorderThreshold,
          },
        ],
      });
    expect(metaUpdateRes.status).toBe(200);
    expect(metaUpdateRes.body.liveStockPreserved).toBe(true);

    const afterMetaEdit = (await engine.getProduct(targetProd.id, true))!;
    expect(afterMetaEdit.name).toBe(`${targetProd.name} — Metadata Edited`);
    expect(afterMetaEdit.variants.length).toBe(targetProd.variants.length);
    const editedVar0 = afterMetaEdit.variants.find((v) => v.id === primaryVar.id)!;
    const preservedSibling = afterMetaEdit.variants.find(
      (v) => v.id === siblingVar.id
    )!;
    expect(editedVar0.sellingPrice).toBe(nextPrice);
    expect(editedVar0.stock).toEqual({
      noida: initialNoida - 3,
      bangalore: initialBlr,
      reservedNoida: initialReservedNoida,
      reservedBangalore: initialReservedBlr,
      reorderThreshold: primaryVar.stock.reorderThreshold,
      stockVersion: initialVersion + 1,
    });
    expect(preservedSibling.stock).toEqual(siblingVar.stock);

    // 4. Separate authorized versioned stock adjustment rejects stale version and succeeds with current version
    const staleAdjust = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: targetProd.id,
        variantId: primaryVar.id,
        warehouse: 'noida',
        newQuantity: 28,
        expectedStockVersion: initialVersion, // stale pre-checkout version
      });
    expect(staleAdjust.status).toBe(409);
    expect(staleAdjust.body.code).toBe('STOCK_VERSION_CONFLICT');

    const validAdjust = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: targetProd.id,
        variantId: primaryVar.id,
        warehouse: 'noida',
        newQuantity: 28,
        expectedStockVersion: initialVersion + 1,
      });
    expect(validAdjust.status).toBe(200);
    const afterAdjustVar0 = validAdjust.body.product.variants.find(
      (v: { id: string }) => v.id === primaryVar.id
    );
    expect(afterAdjustVar0.stock.noida).toBe(28);
    expect(afterAdjustVar0.stock.bangalore).toBe(initialBlr);
    expect(afterAdjustVar0.stock.stockVersion).toBe(initialVersion + 2);

    // 5. Staged catalogue reimport after metadata edit + stock adjustment ALSO preserves live stock & stockVersion
    const reimportRows = [
      {
        name: `${targetProd.name} — Reimported Copy`,
        brand: targetProd.brand,
        category: targetProd.category,
        unitType: primaryVar.unitType,
        sku: primaryVar.sku,
        variantLabel: primaryVar.label,
        hsnCode: targetProd.hsnCode,
        mrp: primaryVar.mrp,
        sellingPrice: nextPrice,
        gstRate: primaryVar.gstRate,
      },
    ];
    const previewRes = await request(app)
      .post('/api/admin/catalog/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows: reimportRows, allowDuplicateUpdate: true });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.valid).toBe(true);

    const commitRes = await request(app)
      .post('/api/admin/catalog/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: reimportRows,
        allowDuplicateUpdate: true,
        reviewDigest: previewRes.body.reviewDigest,
      });
    expect(commitRes.status).toBe(201);
    expect(commitRes.body.liveStockPreserved).toBe(true);

    const afterReimport = (await engine.getProduct(targetProd.id, true))!;
    const finalVar0 = afterReimport.variants.find((v) => v.id === primaryVar.id)!;
    expect(afterReimport.name).toBe(`${targetProd.name} — Reimported Copy`);
    expect(finalVar0.stock.noida).toBe(28);
    expect(finalVar0.stock.bangalore).toBe(initialBlr);
    expect(finalVar0.stock.stockVersion).toBe(initialVersion + 2);

    await engine.close();
  });

  it('guarantees PostgresStoreEngine.updateProduct SQL never writes stock quantities, reservations, or stock_version', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'server/db/storeEngine.ts'),
      'utf8'
    );
    const pgClassStart = src.indexOf('export class PostgresStoreEngine');
    expect(pgClassStart).toBeGreaterThan(-1);
    const pgUpdateStart = src.indexOf('async updateProduct(', pgClassStart);
    const pgUpdateGuideStart = src.indexOf('async updateProductGuide(', pgUpdateStart);
    expect(pgUpdateStart).toBeGreaterThan(-1);
    expect(pgUpdateGuideStart).toBeGreaterThan(pgUpdateStart);

    const pgUpdateBody = src.slice(pgUpdateStart, pgUpdateGuideStart);
    expect(pgUpdateBody).toContain('FOR UPDATE');
    expect(pgUpdateBody).toContain('UPDATE product_variants');
    expect(pgUpdateBody).not.toMatch(/noida_stock\s*=/);
    expect(pgUpdateBody).not.toMatch(/bangalore_stock\s*=/);
    expect(pgUpdateBody).not.toMatch(/reserved_noida\s*=/);
    expect(pgUpdateBody).not.toMatch(/reserved_bangalore\s*=/);
    expect(pgUpdateBody).not.toMatch(/stock_version\s*=/);
  });
});

describe.skipIf(!process.env.DATABASE_URL)(
  'PostgreSQL Live Provisioning & Migration 005 Verification',
  () => {
    it('applies migration 005 and blocks customer-to-admin promotion in PostgreSQL', async () => {
      const pool = new Pool({ connectionString: process.env.DATABASE_URL });
      try {
        await runPostgresMigrations(pool);
        const testEmail = `pg.cust.guard.${Date.now()}@example.com`;
        const { hash, salt } = await hashPasswordAsync('PgCustomerPass#2026');
        await pool.query(
          `INSERT INTO users (id, email, password_hash, password_salt, full_name, phone, role, session_version)
           VALUES ($1, $2, $3, $4, 'PG Customer', '+91 98110 00099', 'customer', 1)`,
          [`cust-pg-${Date.now()}`, testEmail, hash, salt]
        );
        await expect(
          provisionPostgresAdminAccount(pool, {
            email: testEmail,
            password: 'AttemptedAdminPass#2026',
          })
        ).rejects.toMatchObject({ code: 'ADMIN_EMAIL_CONFLICT' });
      } finally {
        await pool.end();
      }
    });
  }
);
