import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';

const TEST_ADMIN_EMAIL = 'ops-admin@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'PilotAdmin!2026#Secure';

describe('Server-Authoritative Checkout, Concurrency, Two Warehouses, Returns & Audit', () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  const prevAdminPass = process.env.ADMIN_PASSWORD;

  let engine: SyntheticDemoStoreEngine;
  let app: ReturnType<typeof createApiApp>;
  let customerToken: string;
  let adminToken: string;

  const noidaAddress = {
    fullName: 'Ananya Sharma',
    phone: '+91 98111 22334',
    email: 'ananya@example.com',
    line1: 'Sector 62, Block B',
    city: 'Noida',
    state: 'Uttar Pradesh',
    pinCode: '201301',
  };

  const bangaloreAddress = {
    fullName: 'Karthik Nair',
    phone: '+91 98450 11223',
    email: 'karthik@example.com',
    line1: 'Indiranagar 100ft Rd',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560001',
  };

  beforeEach(async () => {
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASS;
    engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    app = createApiApp(engine);

    const cust = await request(app).post('/api/auth/register').send({
      fullName: 'Ananya Sharma',
      email: 'ananya@example.com',
      phone: '+91 98111 22334',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    customerToken = cust.body.token as string;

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

  it('enforces positive integer quantities, rejects card/tampered price fields, and records honest mock payment status', async () => {
    // Reject quantity 0, negative, float, > 50
    for (const badQty of [0, -2, 1.5, 51]) {
      const res = await request(app)
        .post('/api/orders/checkout')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', `idem-bad-qty-${badQty}`)
        .send({
          items: [
            { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: badQty },
          ],
          paymentMethod: 'Mock UPI (Demo)',
          address: noidaAddress,
        });
      expect(res.status).toBe(400);
    }

    // Reject card number or tampered grandTotal fields (.strict())
    const cardRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-card-reject-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: noidaAddress,
        cardNumber: '4111111111111111',
      });
    expect(cardRes.status).toBe(400);

    const tamperRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-tamper-reject-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 1 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: noidaAddress,
        grandTotal: 1,
      });
    expect(tamperRes.status).toBe(400);

    // Valid server-authoritative checkout with promo WELCOME15 (15% off up to ₹750)
    const okRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-valid-quote-01')
      .send({
        items: [
          { productId: 'prod-qf-cork-yogamat', variantId: 'var-qf-ym-5mm', quantity: 2 },
        ],
        promoCode: 'WELCOME15',
        paymentMethod: 'Mock UPI (Demo)',
        address: noidaAddress,
      });
    expect(okRes.status).toBe(201);
    const order = okRes.body.order;
    // var-qf-ym-5mm is ₹1899 * 2 = ₹3798; 15% = ₹570; shipping ₹0 (>= ₹999); grandTotal = ₹3228
    expect(order.subtotal).toBe(3798);
    expect(order.promoCode).toBe('WELCOME15');
    expect(order.promoDiscount).toBe(570);
    expect(order.shippingFee).toBe(0);
    expect(order.grandTotal).toBe(3228);
    expect(order.paymentStatus).toBe('Mock Payment Pending Verification');
    expect(order.paymentStatus).not.toBe('Paid');
    expect(order.items[0].unitPrice).toBe(1899);
    expect(order.items[0].mrp).toBe(2999);
    expect(order.items[0].unitType).toBe('piece');

    // Updating product metadata/price afterward does NOT mutate the immutable order snapshot OR live stock
    const prodBefore = await engine.getProduct('prod-qf-cork-yogamat', true);
    const v0 = prodBefore!.variants[0];
    const updateRes = await request(app)
      .put('/api/admin/products/prod-qf-cork-yogamat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: prodBefore!.name,
        brand: prodBefore!.brand,
        category: prodBefore!.category,
        unitType: prodBefore!.unitType,
        shortDescription: prodBefore!.shortDescription,
        description: prodBefore!.description,
        hsnCode: prodBefore!.hsnCode,
        image: prodBefore!.image,
        featured: prodBefore!.featured,
        warranty: prodBefore!.warranty,
        status: prodBefore!.status,
        variants: prodBefore!.variants.map((v, idx) => ({
          id: v.id,
          sku: v.sku,
          label: v.label,
          attribute: v.attribute,
          unitType: v.unitType,
          mrp: v.mrp,
          sellingPrice: idx === 0 ? 2199 : v.sellingPrice,
          gstRate: v.gstRate,
          weightKg: v.weightKg,
          reorderThreshold: v.stock.reorderThreshold,
        })),
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.liveStockPreserved).toBe(true);
    expect(updateRes.body.product.variants[0].stock).toEqual(v0.stock);
    expect(v0.sellingPrice).toBe(1899);

    const fetchedOrder = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(fetchedOrder.status).toBe(200);
    expect(fetchedOrder.body.order.items[0].unitPrice).toBe(1899);
    expect(fetchedOrder.body.order.grandTotal).toBe(3228);
  });

  it('deduplicates idempotent checkout retries and deducts stock strictly once', async () => {
    const beforeProd = await engine.getProduct('prod-qf-dumbbell-set', true);
    const beforeNoida = beforeProd!.variants[0].stock.noida;

    const payload = {
      items: [
        { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-5kg', quantity: 3 },
      ],
      paymentMethod: 'Cash on Delivery (Mock)',
      address: noidaAddress,
    };

    const first = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-retry-exact-once-01')
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.replayed).toBe(false);
    expect(first.body.order.paymentStatus).toBe('COD Scheduled (Mock)');

    const retry = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-retry-exact-once-01')
      .send(payload);
    expect(retry.status).toBe(200);
    expect(retry.body.replayed).toBe(true);
    expect(retry.body.order.id).toBe(first.body.order.id);

    const afterProd = await engine.getProduct('prod-qf-dumbbell-set', true);
    expect(afterProd!.variants[0].stock.noida).toBe(beforeNoida - 3);
  });

  it('prevents overselling under concurrent checkout races (5 parallel requests for 2 remaining units)', async () => {
    // Set var-qf-db-5kg stock to 2 in Noida and 0 in Bangalore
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

    const parallelResponses = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        request(app)
          .post('/api/orders/checkout')
          .set('Authorization', `Bearer ${customerToken}`)
          .set('Idempotency-Key', `idem-race-key-${n}`)
          .send({
            items: [
              { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-5kg', quantity: 1 },
            ],
            paymentMethod: 'Mock UPI (Demo)',
            address: noidaAddress,
          })
      )
    );

    const successes = parallelResponses.filter((r) => r.status === 201);
    const conflicts = parallelResponses.filter(
      (r) => r.status === 409 && r.body.code === 'INSUFFICIENT_STOCK'
    );
    expect(successes).toHaveLength(2);
    expect(conflicts).toHaveLength(3);

    const afterProd = await engine.getProduct('prod-qf-dumbbell-set', true);
    expect(afterProd!.variants[0].stock.noida).toBe(0);
    expect(afterProd!.variants[0].stock.bangalore).toBe(0);
  });

  it('handles two-warehouse allocation, cross-hub fallback, and inter-hub transfers', async () => {
    // var-qf-db-75kg has 18 in Noida and 0 in Bangalore in synthetic seed
    const crossHubOrder = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-cross-hub-blr-01')
      .send({
        items: [
          { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-75kg', quantity: 2 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: bangaloreAddress,
      });
    expect(crossHubOrder.status).toBe(201);
    expect(crossHubOrder.body.order.warehouse).toBe('noida');

    // Admin transfers 5 units of var-qf-db-75kg from Noida to Bangalore
    const transferRes = await request(app)
      .post('/api/admin/inventory/transfer')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: 'prod-qf-dumbbell-set',
        variantId: 'var-qf-db-75kg',
        fromWarehouse: 'noida',
        toWarehouse: 'bangalore',
        quantity: 5,
      });
    expect(transferRes.status).toBe(200);
    const v75 = transferRes.body.product.variants.find(
      (v: { id: string }) => v.id === 'var-qf-db-75kg'
    );
    expect(v75.stock.noida).toBe(11); // 18 - 2 (order) - 5 (transfer)
    expect(v75.stock.bangalore).toBe(5);

    // Next Bangalore checkout now allocates directly from Bangalore hub
    const blrDirectOrder = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-direct-hub-blr-02')
      .send({
        items: [
          { productId: 'prod-qf-dumbbell-set', variantId: 'var-qf-db-75kg', quantity: 2 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: bangaloreAddress,
      });
    expect(blrDirectOrder.status).toBe(201);
    expect(blrDirectOrder.body.order.warehouse).toBe('bangalore');

    const afterProd = await engine.getProduct('prod-qf-dumbbell-set', true);
    const finalV75 = afterProd!.variants.find((v) => v.id === 'var-qf-db-75kg')!;
    expect(finalV75.stock.bangalore).toBe(3);
    expect(finalV75.stock.noida).toBe(11);
  });

  it('restores warehouse stock strictly once on cancellation and strictly once across return approval + refund', async () => {
    const startProd = await engine.getProduct('prod-mng-thermosteel-flask', true);
    const startNoida = startProd!.variants[0].stock.noida;

    // 1. Cancellation path (double cancel must not double-restore)
    const order1Res = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-cancel-once-01')
      .send({
        items: [
          { productId: 'prod-mng-thermosteel-flask', variantId: 'var-mng-fl-750', quantity: 4 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: noidaAddress,
      });
    expect(order1Res.status).toBe(201);
    const order1Id = order1Res.body.order.id as string;

    const afterOrder1 = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterOrder1!.variants[0].stock.noida).toBe(startNoida - 4);

    const cancel1 = await request(app)
      .post(`/api/orders/${order1Id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(cancel1.status).toBe(200);
    expect(cancel1.body.order.status).toBe('Cancelled');
    expect(cancel1.body.order.stockRestoredAt).toBeTruthy();

    // Repeat cancel attempt must NOT restore a second time
    const cancel2 = await request(app)
      .post(`/api/orders/${order1Id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(cancel2.status).toBe(200);

    const afterDoubleCancel = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterDoubleCancel!.variants[0].stock.noida).toBe(startNoida);

    // 2. Return approval -> Refunded path (stock must restore once on Return Approved, NOT again on Refunded)
    const order2Res = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'idem-return-once-02')
      .send({
        items: [
          { productId: 'prod-mng-thermosteel-flask', variantId: 'var-mng-fl-750', quantity: 3 },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: noidaAddress,
      });
    const order2Id = order2Res.body.order.id as string;

    // Admin marks order Delivered
    const deliveredRes = await request(app)
      .patch(`/api/admin/orders/${order2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Delivered' });
    expect(deliveredRes.status).toBe(200);

    // Customer submits return request
    const returnReqRes = await request(app)
      .post(`/api/orders/${order2Id}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        reason: 'Received dented cap',
        resolution: 'Mock Refund Adjustment',
        notes: 'Outer box was crushed in transit.',
      });
    expect(returnReqRes.status).toBe(200);
    expect(returnReqRes.body.order.status).toBe('Return Requested');

    // Admin approves return -> restores 3 units once
    const approveRes = await request(app)
      .patch(`/api/admin/orders/${order2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Return Approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.order.stockRestoredAt).toBeTruthy();

    const afterApprove = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterApprove!.variants[0].stock.noida).toBe(startNoida);

    // Admin marks Refunded -> must NOT restore a second time
    const refundRes = await request(app)
      .patch(`/api/admin/orders/${order2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Refunded' });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.order.paymentStatus).toBe('Mock Refund Recorded');

    const afterRefund = await engine.getProduct('prod-mng-thermosteel-flask', true);
    expect(afterRefund!.variants[0].stock.noida).toBe(startNoida);
  });

  it('validates admin catalog import/export, neutralizes CSV formula injection, and records audit trail', async () => {
    const rows = [
      {
        name: '=CMD|Quick Fit Gripper',
        brand: 'Quick Fit',
        category: 'Fitness Accessories',
        unitType: 'piece',
        sku: 'QF-GRIP-999',
        variantLabel: '40kg Adjustable (1 piece)',
        hsnCode: '95069190',
        mrp: 599,
        sellingPrice: 399,
        gstRate: 18,
        status: 'draft',
      },
    ];

    // Step 1: Preview & obtain actor-scoped reviewDigest
    const previewRes = await request(app)
      .post('/api/admin/catalog/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows, allowDuplicateUpdate: false });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.valid).toBe(true);
    expect(typeof previewRes.body.reviewDigest).toBe('string');

    // Step 2: Commit staged draft using reviewDigest
    const impRes = await request(app)
      .post('/api/admin/catalog/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows,
        allowDuplicateUpdate: false,
        reviewDigest: previewRes.body.reviewDigest,
      });
    expect(impRes.status).toBe(201);
    expect(impRes.body).toMatchObject({
      created: 1,
      updated: 0,
      liveStockPreserved: true,
    });

    // CSV export escapes leading '=' to prevent spreadsheet formula injection
    const csvRes = await request(app)
      .get('/api/admin/catalog/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain("'=CMD|Quick Fit Gripper");

    // Audit logs recorded both import and export actions
    const auditRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.auditLogs.map((a: { action: string }) => a.action);
    expect(actions).toContain('CATALOG_IMPORTED');
    expect(actions).toContain('CATALOG_EXPORTED');
  });
});
