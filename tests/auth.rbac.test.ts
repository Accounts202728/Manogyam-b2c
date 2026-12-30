import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { PUBLIC_CATALOGUE_PRODUCTS } from '../server/db/publicCatalogue';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';

const TEST_PROD = PUBLIC_CATALOGUE_PRODUCTS[0];
const TEST_VAR = TEST_PROD.variants[0];

const TEST_ADMIN_EMAIL = 'ops-admin@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'PilotAdmin!2026#Secure';

describe('Authentication, RBAC, Ownership & Input Security', () => {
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

  it('registers customers with forced customer role, rejects role escalation, and invalidates token on logout', async () => {
    // Rejects unknown fields like role: 'admin' due to .strict() schema
    const escalationRes = await request(app).post('/api/auth/register').send({
      fullName: 'Attacker User',
      email: 'attacker@example.com',
      phone: '+91 98111 00001',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
      role: 'admin',
    });
    expect(escalationRes.status).toBe(400);
    expect(escalationRes.body.code).toBe('VALIDATION_ERROR');

    // Valid customer registration
    const regRes = await request(app).post('/api/auth/register').send({
      fullName: 'Riya Verma',
      email: 'riya@example.com',
      phone: '+91 98111 22334',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('customer');
    expect(typeof regRes.body.token).toBe('string');

    const token = regRes.body.token as string;
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('riya@example.com');

    // Logout invalidates the Bearer token server-side
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  it('blocks unauthenticated and customer access to /api/admin/* and exposes no public bootstrap route', async () => {
    const anonAdmin = await request(app).get('/api/admin/overview');
    expect(anonAdmin.status).toBe(401);

    // Ensure no public admin bootstrap route exists
    const bootstrapAttempt = await request(app).post('/api/admin/bootstrap').send({});
    expect(bootstrapAttempt.status).toBe(404);

    // Register a customer and verify 403 on all admin mutations/reads
    const cust = await request(app).post('/api/auth/register').send({
      fullName: 'Vikram Singh',
      email: 'vikram@example.com',
      phone: '+91 98111 33445',
      password: 'Password123!',
      defaultPin: '560001',
      city: 'Bengaluru',
      state: 'Karnataka',
    });
    const custToken = cust.body.token as string;

    const custOverview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${custToken}`);
    expect(custOverview.status).toBe(403);
    expect(custOverview.body.code).toBe('ADMIN_ROLE_REQUIRED');

    const custStockAdjust = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        productId: 'prod-qf-dumbbell-set',
        variantId: 'var-qf-db-5kg',
        warehouse: 'noida',
        newQuantity: 999,
      });
    expect(custStockAdjust.status).toBe(403);

    // Authorized server-configured admin login succeeds
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASS,
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    const adminOverview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminOverview.status).toBe(200);
    expect(Array.isArray(adminOverview.body.products)).toBe(true);
    expect(Array.isArray(adminOverview.body.auditLogs)).toBe(true);
  });

  it('strictly isolates private orders and saved addresses between customers', async () => {
    const custA = await request(app).post('/api/auth/register').send({
      fullName: 'Customer A',
      email: 'a@example.com',
      phone: '+91 98111 44556',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    const custB = await request(app).post('/api/auth/register').send({
      fullName: 'Customer B',
      email: 'b@example.com',
      phone: '+91 98111 55667',
      password: 'Password123!',
      defaultPin: '560001',
      city: 'Bengaluru',
      state: 'Karnataka',
    });
    const tokenA = custA.body.token as string;
    const tokenB = custB.body.token as string;

    // Customer A creates a saved address
    const addrRes = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        label: 'Home',
        fullName: 'Customer A',
        phone: '+91 98111 44556',
        email: 'a@example.com',
        line1: 'B-12 Sector 62',
        city: 'Noida',
        state: 'Uttar Pradesh',
        pinCode: '201301',
        isDefault: true,
      });
    expect(addrRes.status).toBe(201);
    const addrId = addrRes.body.address.id as string;

    // Customer B cannot list or delete Customer A's address
    const listB = await request(app)
      .get('/api/addresses')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(listB.status).toBe(200);
    expect(listB.body.addresses).toHaveLength(0);

    const deleteAttemptB = await request(app)
      .delete(`/api/addresses/${addrId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(deleteAttemptB.status).toBe(404);

    // Customer A places an order
    const orderRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-ownership-test-001')
      .send({
        items: [
          {
            productId: TEST_PROD.id,
            variantId: TEST_VAR.id,
            quantity: 1,
          },
        ],
        paymentMethod: 'Mock UPI (Demo)',
        address: {
          fullName: 'Customer A',
          phone: '+91 98111 44556',
          email: 'a@example.com',
          line1: 'B-12 Sector 62',
          city: 'Noida',
          state: 'Uttar Pradesh',
          pinCode: '201301',
        },
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id as string;

    // Customer B cannot read, cancel, or return Customer A's order
    const getB = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getB.status).toBe(403);

    const cancelB = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(cancelB.status).toBe(403);

    const returnB = await request(app)
      .post(`/api/orders/${orderId}/return`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        reason: 'Damaged product received',
        resolution: 'Mock Refund Adjustment',
        notes: 'Unauthorized attempt',
      });
    expect(returnB.status).toBe(403);
  });

  it('rejects unsafe media URLs (javascript:, data:, loopback, path traversal) on admin product creation', async () => {
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASS,
    });
    const adminToken = adminLogin.body.token as string;

    const maliciousUrls = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://127.0.0.1:3000/secret.png',
      'https://169.254.169.254/latest/meta-data/',
      '/src/assets/images/../../etc/passwd',
    ];

    for (const badUrl of maliciousUrls) {
      const res = await request(app)
        .post('/api/admin/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Unsafe Media Test Product',
          brand: 'Quick Fit',
          category: 'Fitness Accessories',
          unitType: 'piece',
          shortDescription: 'Testing media URL allowlist enforcement.',
          description: 'Detailed product description for security validation test.',
          hsnCode: '95069190',
          image: badUrl,
          variants: [
            {
              sku: `QF-SEC-${Math.floor(Math.random() * 99999)}`,
              label: 'Standard (1 piece)',
              attribute: 'Standard',
              unitType: 'piece',
              mrp: 999,
              sellingPrice: 799,
              gstRate: 18,
              weightKg: 0.5,
              noidaStock: 5,
              bangaloreStock: 5,
            },
          ],
        });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }

    // Valid local asset path passes
    const validRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Quick Fit Safe Asset Product',
        brand: 'Quick Fit',
        category: 'Fitness Accessories',
        unitType: 'piece',
        shortDescription: 'Testing valid local asset image path.',
        description: 'Detailed product description with verified local asset image.',
        hsnCode: '95069190',
        image: '/src/assets/images/product_yoga_mat.jpg',
        variants: [
          {
            sku: 'QF-SAFE-IMG-01',
            label: 'Standard (1 piece)',
            attribute: 'Standard',
            unitType: 'piece',
            mrp: 999,
            sellingPrice: 799,
            gstRate: 18,
            weightKg: 0.5,
            noidaStock: 5,
            bangaloreStock: 5,
          },
        ],
      });
    expect(validRes.status).toBe(201);
  });
});
