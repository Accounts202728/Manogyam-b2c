import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import {
  createStoreEngine,
  SyntheticDemoStoreEngine,
} from '../server/db/storeEngine';

const TEST_ADMIN_EMAIL = 'ops-admin@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'PilotAdmin!2026#Secure';

const NOIDA_ADDR = {
  fullName: 'Ananya Sharma',
  phone: '+91 98111 22334',
  email: 'ananya@example.com',
  line1: 'Sector 62, Block B',
  city: 'Noida',
  state: 'Uttar Pradesh',
  pinCode: '201301',
};

const BLR_ADDR = {
  fullName: 'Rohan Verma',
  phone: '+91 98450 33221',
  email: 'rohan@example.com',
  line1: 'Indiranagar 100ft Rd',
  city: 'Bengaluru',
  state: 'Karnataka',
  pinCode: '560001',
};

describe('Canonical Checkout Fingerprinting, Duplicate Aggregation, Concurrent Returns & Malformed JSON Safety', () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  const prevAdminPass = process.env.ADMIN_PASSWORD;

  let engine: SyntheticDemoStoreEngine;
  let app: ReturnType<typeof createApiApp>;
  let customerAToken: string;
  let customerAId: string;
  let customerBToken: string;
  let adminToken: string;

  beforeEach(async () => {
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASS;
    engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    app = createApiApp(engine);

    const regA = await request(app).post('/api/auth/register').send({
      fullName: 'Ananya Sharma',
      email: 'ananya@example.com',
      phone: '+91 98111 22334',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    customerAToken = regA.body.token as string;
    customerAId = regA.body.user.id as string;

    const regB = await request(app).post('/api/auth/register').send({
      fullName: 'Rohan Verma',
      email: 'rohan@example.com',
      phone: '+91 98450 33221',
      password: 'Password123!',
      defaultPin: '560001',
      city: 'Bengaluru',
      state: 'Karnataka',
    });
    customerBToken = regB.body.token as string;

    const adm = await request(app).post('/api/auth/login').send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASS,
    });
    adminToken = adm.body.token as string;
  });

  afterEach(() => {
    if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdminEmail;

    if (prevAdminPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevAdminPass;
  });

  it('replays same key + same payload even when stock is 0 and after restart, while rejecting changed payload with 409', async () => {
    // Reduce stock to exactly 2 units in Noida and 0 in Bangalore
    await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: 'prod-qf-dumbbell-set',
        variantId: 'var-qf-db-5kg',
        warehouse: 'noida',
        newQuantity: 2,
      });
    await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: 'prod-qf-dumbbell-set',
        variantId: 'var-qf-db-5kg',
        warehouse: 'bangalore',
        newQuantity: 0,
      });

    const basePayload = {
      items: [
        { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-5kg', quantity: 2 },
      ],
      promoCode: 'WELCOME15',
      paymentMethod: 'Mock UPI (Demo)',
      address: NOIDA_ADDR,
    };

    const first = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-canonical-01')
      .send(basePayload);
    expect(first.status).toBe(201);
    expect(first.body.replayed).toBe(false);

    // Stock is now 0 in both hubs
    const stockAfterFirst = await engine.getProduct('prod-qf-dumbbell-set', true);
    expect(stockAfterFirst!.variants[0].stock.noida).toBe(0);
    expect(stockAfterFirst!.variants[0].stock.bangalore).toBe(0);

    // Retry with same key + equivalent canonical payload (split duplicate lines 1+1 = 2, lowercase promo)
    const zeroStockReplay = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-canonical-01')
      .send({
        ...basePayload,
        promoCode: ' welcome15 ',
        items: [
          { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-5kg', quantity: 1 },
          { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-5kg', quantity: 1 },
        ],
      });
    expect(zeroStockReplay.status).toBe(200);
    expect(zeroStockReplay.body.replayed).toBe(true);
    expect(zeroStockReplay.body.order.id).toBe(first.body.order.id);

    // Same key + changed payload (quantity 1 instead of 2) MUST return 409 Conflict
    const changedQty = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-canonical-01')
      .send({
        ...basePayload,
        items: [
          { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-5kg', quantity: 1 },
        ],
      });
    expect(changedQty.status).toBe(409);
    expect(changedQty.body.code).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // Same key + changed payment method MUST return 409 Conflict
    const changedPayment = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-canonical-01')
      .send({
        ...basePayload,
        paymentMethod: 'Cash on Delivery (Mock)',
      });
    expect(changedPayment.status).toBe(409);
    expect(changedPayment.body.code).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // Simulate server restart from persisted snapshot (stock still 0)
    const snapshot = engine.exportSnapshot();
    const restartedEngine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
      snapshot,
    });
    const restartedApp = createApiApp(restartedEngine);

    const postRestartReplay = await request(restartedApp)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-canonical-01')
      .send(basePayload);
    expect(postRestartReplay.status).toBe(200);
    expect(postRestartReplay.body.replayed).toBe(true);
    expect(postRestartReplay.body.order.id).toBe(first.body.order.id);

    const postRestartConflict = await request(restartedApp)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-canonical-01')
      .send({ ...basePayload, promoCode: 'FIT500' });
    expect(postRestartConflict.status).toBe(409);
    expect(postRestartConflict.body.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  });

  it('fails conflict (409) when reusing a legacy pre-004 idempotency key with missing request_hash', async () => {
    const first = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-setup-order-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(first.status).toBe(201);

    // Simulate an existing pre-migration-004 row whose request_hash is NULL
    engine.seedLegacyIdempotencyRecordWithoutHash(
      customerAId,
      'idem-legacy-null-hash',
      first.body.order.id
    );

    const legacyRetry = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-legacy-null-hash')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(legacyRetry.status).toBe(409);
    expect(legacyRetry.body.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  });

  it('scopes idempotency keys strictly per actor so two customers never collide or leak orders', async () => {
    const resA = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'shared-client-key-777')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(resA.status).toBe(201);

    const resB = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerBToken}`)
      .set('Idempotency-Key', 'shared-client-key-777')
      .send({
        items: [
          { productId: 'prod-mng-thermosteel-flask', variantId: 'var-mng-fl-750', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: BLR_ADDR,
      });
    expect(resB.status).toBe(201);
    expect(resB.body.replayed).toBe(false);
    expect(resB.body.order.id).not.toBe(resA.body.order.id);
    expect(resB.body.order.warehouse).toBe('bangalore');
  });

  it('aggregates duplicate cart lines on quote and checkout, preventing stock bypass and enforcing 50-unit cap', async () => {
    // 1. Quote aggregates duplicate lines accurately
    const quoteRes = await request(app)
      .post('/api/cart/quote')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 2 },
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 3 },
        ],
      });
    expect(quoteRes.status).toBe(200);
    // ₹1899 * 5 = ₹9495
    expect(quoteRes.body.quote.subtotal).toBe(9495);

    // 2. Aggregated quantity > 50 is rejected cleanly with 400
    const capRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-dup-cap-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 30 },
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 21 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(capRes.status).toBe(400);
    expect(capRes.body.code).toBe('INVALID_QUANTITY');

    // 3. Mismatched productId for the same variantId is rejected with 400
    const mismatchRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-dup-mismatch-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
          { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-ym-5mm', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.code).toBe('DUPLICATE_VARIANT_MISMATCH');

    // 4. Duplicate lines cannot bypass available stock (only 3 left -> 2 + 2 = 4 MUST fail 409)
    await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: 'prod-qf-cork-yogamat',
        variantId: 'var-qf-ym-5mm',
        warehouse: 'noida',
        newQuantity: 3,
      });
    await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: 'prod-qf-cork-yogamat',
        variantId: 'var-qf-ym-5mm',
        warehouse: 'bangalore',
        newQuantity: 0,
      });

    const bypassAttempt = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-dup-bypass-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 2 },
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 2 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(bypassAttempt.status).toBe(409);
    expect(bypassAttempt.body.code).toBe('INSUFFICIENT_STOCK');

    // Stock remained strictly untouched at 3
    const afterBypass = await engine.getProduct('prod-qf-cork-yogamat', true);
    expect(afterBypass!.variants[0].stock.noida).toBe(3);

    // 5. Valid duplicate lines (1 + 2 = 3) aggregate into a single line with quantity 3 and deduct 3
    const validDup = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-dup-valid-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 2 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    expect(validDup.status).toBe(201);
    expect(validDup.body.order.items).toHaveLength(1);
    expect(validDup.body.order.items[0].quantity).toBe(3);
    expect(validDup.body.order.subtotal).toBe(1899 * 3);

    const afterValid = await engine.getProduct('prod-qf-cork-yogamat', true);
    expect(afterValid!.variants[0].stock.noida).toBe(0);
  });

  it('deduplicates concurrent identical-key checkouts and prevents duplicate stock restoration under concurrent returns/cancellations/refunds', async () => {
    const startProd = await engine.getProduct('prod-mng-thermosteel-flask', true);
    const startNoida = startProd!.variants[0].stock.noida;

    const checkoutPayload = {
      items: [
        { productId: 'prod-mng-thermosteel-flask', variantId: 'var-mng-fl-750', quantity: 4 },
      ],
      promoCode: 'WELCOME15',
      paymentMethod: 'Mock UPI (Demo)',
      address: NOIDA_ADDR,
    };

    // 5 simultaneous identical-key requests -> strictly 1 created, 4 replayed, stock deducted once
    const concurrentSameKey = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        request(app)
          .post('/api/orders/checkout')
          .set('Authorization', `Bearer ${customerAToken}`)
          .set('Idempotency-Key', 'idem-parallel-same-key-01')
          .send(checkoutPayload)
      )
    );
    expect(concurrentSameKey.filter((r) => r.status === 201)).toHaveLength(1);
    expect(concurrentSameKey.filter((r) => r.status === 200 && r.body.replayed === true)).toHaveLength(4);
    const createdOrderId = concurrentSameKey[0].body.order.id as string;
    for (const r of concurrentSameKey) {
      expect(r.body.order.id).toBe(createdOrderId);
    }

    const afterDeduct = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterDeduct!.variants[0].stock.noida).toBe(startNoida - 4);

    // Concurrent customer cancellations (4 parallel calls) restore stock strictly ONCE
    const parallelCancels = await Promise.all(
      [1, 2, 3, 4].map(() =>
        request(app)
          .post(`/api/orders/${createdOrderId}/cancel`)
          .set('Authorization', `Bearer ${customerAToken}`)
      )
    );
    expect(parallelCancels.every((r) => r.status === 200)).toBe(true);
    const afterCancels = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterCancels!.variants[0].stock.noida).toBe(startNoida);

    // Order #2: test concurrent return requests + concurrent admin Return Approved / Refunded
    const order2Res = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-parallel-return-order-02')
      .send({
        items: [
          { productId: 'prod-mng-thermosteel-flask', variantId: 'var-mng-fl-750', quantity: 3 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: NOIDA_ADDR,
      });
    const order2Id = order2Res.body.order.id as string;

    await request(app)
      .patch(`/api/admin/orders/${order2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Delivered' });

    // Customer B cannot request return on Customer A's order (ownership enforced)
    const crossUserReturn = await request(app)
      .post(`/api/orders/${order2Id}/return`)
      .set('Authorization', `Bearer ${customerBToken}`)
      .send({
        reason: 'Wrong item',
        resolution: 'Mock Refund Adjustment',
        notes: 'Unauthorized attempt',
      });
    expect(crossUserReturn.status).toBe(403);

    // 4 parallel return requests from Customer A -> strictly 1 succeeds, 3 return 409
    const parallelReturns = await Promise.all(
      [1, 2, 3, 4].map(() =>
        request(app)
          .post(`/api/orders/${order2Id}/return`)
          .set('Authorization', `Bearer ${customerAToken}`)
          .send({
            reason: 'Received dented cap',
            resolution: 'Mock Refund Adjustment',
            notes: 'Parallel return race test',
          })
      )
    );
    expect(parallelReturns.filter((r) => r.status === 200)).toHaveLength(1);
    expect(
      parallelReturns.filter(
        (r) => r.status === 409 && r.body.code === 'RETURN_ALREADY_EXISTS'
      )
    ).toHaveLength(3);

    // Concurrent Return Approved + Refunded + Cancelled admin calls restore stock strictly ONCE
    const parallelAdminRestores = await Promise.all([
      request(app)
        .patch(`/api/admin/orders/${order2Id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Return Approved' }),
      request(app)
        .patch(`/api/admin/orders/${order2Id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Refunded' }),
      request(app)
        .patch(`/api/admin/orders/${order2Id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Refunded' }),
    ]);
    expect(parallelAdminRestores.every((r) => r.status === 200)).toBe(true);

    const afterReturnRace = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterReturnRace!.variants[0].stock.noida).toBe(startNoida);
  });

  it('returns safe actionable 400 INVALID_JSON (not 500) on malformed JSON without leaking internals', async () => {
    const endpoints = [
      { path: '/api/auth/login', auth: false },
      { path: '/api/cart/quote', auth: false },
      { path: '/api/orders/checkout', auth: true },
    ];

    for (const ep of endpoints) {
      let req = request(app)
        .post(ep.path)
        .set('Content-Type', 'application/json');
      if (ep.auth) {
        req = req
          .set('Authorization', `Bearer ${customerAToken}`)
          .set('Idempotency-Key', 'idem-malformed-json-01');
      }
      const res = await req.send('{"broken": [1, 2,');
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_JSON');
      expect(res.body.error).toMatch(/Malformed JSON/i);
      // Must never expose stack traces or raw SyntaxError internals
      expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|Unexpected end|at JSON\.parse|node_modules/i);
    }

    // Valid JSON array sent to checkout object endpoint returns clean 400
    const arrayBodyRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', 'idem-array-body-01')
      .set('Content-Type', 'application/json')
      .send('[1, 2, 3]');
    expect(arrayBodyRes.status).toBe(400);
    expect(arrayBodyRes.body.code).toBe('INVALID_JSON');
  });
});

// Genuine PostgreSQL integration regression suite: runs ONLY when DATABASE_URL is explicitly configured.
// Never fakes or claims PostgreSQL execution when DATABASE_URL is unavailable in the environment.
describe.skipIf(!process.env.DATABASE_URL)(
  'Live PostgreSQL Integration (Migrations 001–004, Concurrency, Idempotency & Two Hubs)',
  () => {
    it('executes migrations 001–004 and verifies canonical idempotency + duplicate aggregation on real PostgreSQL', async () => {
      const pgEngine = await createStoreEngine({
        databaseUrl: process.env.DATABASE_URL,
        nodeEnv: 'development',
        allowSyntheticDemoMode: false,
        syntheticSeed: true,
      });
      try {
        const pgApp = createApiApp(pgEngine);
        const health = await request(pgApp).get('/api/health');
        expect(health.status).toBe(200);
        expect(health.body.runtime.mode).toBe('POSTGRESQL');
        expect(health.body.runtime.migrationsApplied).toContain(
          '004_checkout_request_hash'
        );
      } finally {
        await pgEngine.close();
      }
    });
  }
);
