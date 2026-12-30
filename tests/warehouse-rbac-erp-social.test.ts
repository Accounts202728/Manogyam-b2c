import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { PUBLIC_CATALOGUE_PRODUCTS } from '../server/db/publicCatalogue';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';

const TEST_ADMIN_EMAIL = 'owner-ops@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'OwnerPilot!2026#Secure';
const NOIDA_STAFF_PASS = 'NoidaStaff!2026#Test';
const BLR_STAFF_PASS = 'BlrStaff!2026#Test';

const SAMPLE_PROD = PUBLIC_CATALOGUE_PRODUCTS[0];
const SAMPLE_VAR = SAMPLE_PROD.variants[0];

describe('Warehouse Staff Location RBAC, ERP 1:1 Mapping & Social Channels', () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  const prevAdminPass = process.env.ADMIN_PASSWORD;

  let engine: SyntheticDemoStoreEngine;
  let app: ReturnType<typeof createApiApp>;

  async function loginOwner() {
    const res = await request(app).post('/api/auth/admin/login').send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASS,
    });
    expect(res.status).toBe(200);
    return res.body.token as string;
  }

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

  it('creates location-assigned staff without leaking passwords and enforces strict duplicate rejection', async () => {
    const ownerToken = await loginOwner();

    const createRes = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Dadri Inventory Clerk',
        email: 'dadri.clerk@manogyam.test',
        phone: '9876543210',
        password: NOIDA_STAFF_PASS,
        assignedLocations: ['noida'],
        active: true,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.staff.role).toBe('warehouse_staff');
    expect(createRes.body.staff.assignedLocations).toEqual(['noida']);
    expect(createRes.body.staff.password).toBeUndefined();
    expect(createRes.body.staff.passwordHash).toBeUndefined();

    const dupRes = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Duplicate Clerk',
        email: 'dadri.clerk@manogyam.test',
        phone: '9876543211',
        password: NOIDA_STAFF_PASS,
        assignedLocations: ['bangalore'],
        active: true,
      });
    expect(dupRes.status).toBe(409);

    const listRes = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    for (const s of listRes.body.staff) {
      expect(s.password).toBeUndefined();
      expect(s.passwordHash).toBeUndefined();
    }
  });

  it('strictly isolates Noida staff to Noida inventory, strips Bangalore fields, audits adjustments, and blocks cross-hub access', async () => {
    const ownerToken = await loginOwner();

    await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Noida Staff',
        email: 'noida.only@manogyam.test',
        phone: '9876500001',
        password: NOIDA_STAFF_PASS,
        assignedLocations: ['noida'],
        active: true,
      });

    const staffLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'noida.only@manogyam.test',
      password: NOIDA_STAFF_PASS,
    });
    expect(staffLogin.status).toBe(200);
    expect(staffLogin.body.user.role).toBe('warehouse_staff');
    expect(staffLogin.body.user.assignedLocations).toEqual(['noida']);
    const staffToken = staffLogin.body.token as string;

    // Allowed location query: Noida only — no Bangalore data anywhere in response
    const invOk = await request(app)
      .get('/api/admin/inventory?location=noida')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(invOk.status).toBe(200);
    expect(invOk.body.canViewAll).toBe(false);
    expect(invOk.body.canTransfer).toBe(false);
    expect(invOk.body.selectedLocation).toBe('noida');
    expect(Object.keys(invOk.body.summary)).toEqual(['noida']);
    expect(invOk.body.erpMappings.every((m: { hub: string }) => m.hub === 'noida')).toBe(true);
    expect(invOk.body.items[0].hubs.bangalore).toBeUndefined();

    // Forbidden queries: bangalore and all
    const invBlr = await request(app)
      .get('/api/admin/inventory?location=bangalore')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(invBlr.status).toBe(403);
    expect(invBlr.body.code).toBe('LOCATION_ACCESS_DENIED');

    const invAll = await request(app)
      .get('/api/admin/inventory?location=all')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(invAll.status).toBe(403);
    expect(invAll.body.code).toBe('LOCATION_ACCESS_DENIED');

    // Permitted Noida stock adjustment with reason
    const adjOk = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        productId: SAMPLE_PROD.id,
        variantId: SAMPLE_VAR.id,
        warehouse: 'noida',
        newQuantity: 24,
        reason: 'Physical cycle count Dadri',
      });
    expect(adjOk.status).toBe(200);
    const updatedVar = adjOk.body.product.variants.find(
      (v: { id: string }) => v.id === SAMPLE_VAR.id
    );
    expect(updatedVar.stock.noida).toBe(24);
    expect(updatedVar.stock.bangalore).toBeUndefined();
    expect(updatedVar.stock.reservedBangalore).toBeUndefined();

    // Cross-hub Bangalore adjustment blocked & logged
    const adjDeny = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        productId: SAMPLE_PROD.id,
        variantId: SAMPLE_VAR.id,
        warehouse: 'bangalore',
        newQuantity: 99,
        reason: 'Unauthorized cross-hub attempt',
      });
    expect(adjDeny.status).toBe(403);
    expect(adjDeny.body.code).toBe('LOCATION_ACCESS_DENIED');

    // Confirm Bangalore stock stayed untouched via owner check
    const ownerCheck = await request(app)
      .get('/api/admin/inventory?location=bangalore')
      .set('Authorization', `Bearer ${ownerToken}`);
    const sampleBlr = ownerCheck.body.items.find(
      (i: { variantId: string }) => i.variantId === SAMPLE_VAR.id
    );
    expect(sampleBlr.hubs.bangalore.onHand).toBe(SAMPLE_VAR.stock.bangalore);

    // Scoped audit logs work for Noida and deny Bangalore / All
    const staffLogs = await request(app)
      .get('/api/admin/inventory/audit-logs?location=noida')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffLogs.status).toBe(200);
    expect(staffLogs.body.auditLogs.some((l: { action: string; summary: string }) =>
      l.action === 'STOCK_ADJUSTED' && l.summary.includes('Physical cycle count Dadri')
    )).toBe(true);

    const staffLogsBlr = await request(app)
      .get('/api/admin/inventory/audit-logs?location=bangalore')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffLogsBlr.status).toBe(403);

    // Owner sees STOCK_ADJUST_DENIED audit entry
    const ownerLogs = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(
      ownerLogs.body.auditLogs.some((l: { action: string }) => l.action === 'STOCK_ADJUST_DENIED')
    ).toBe(true);

    // Owner-only endpoints blocked for warehouse_staff
    for (const [method, url] of [
      ['get', '/api/admin/overview'],
      ['post', '/api/admin/inventory/transfer'],
      ['get', '/api/admin/staff'],
      ['get', '/api/admin/erp-mapping'],
      ['get', '/api/admin/social-channels'],
      ['get', '/api/admin/integrations'],
      ['get', '/api/admin/customers'],
      ['get', '/api/admin/finance/settlement'],
    ] as const) {
      const r = await request(app)[method](url).set('Authorization', `Bearer ${staffToken}`);
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('ADMIN_ROLE_REQUIRED');
    }
  });

  it('mirrors isolation for Bangalore staff and revokes sessions immediately when owner changes access or disables staff', async () => {
    const ownerToken = await loginOwner();

    const created = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Bangalore Staff',
        email: 'blr.only@manogyam.test',
        phone: '9876500002',
        password: BLR_STAFF_PASS,
        assignedLocations: ['bangalore'],
        active: true,
      });
    const staffId = created.body.staff.id as string;

    const blrLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'blr.only@manogyam.test',
      password: BLR_STAFF_PASS,
    });
    const blrToken = blrLogin.body.token as string;

    const invBlr = await request(app)
      .get('/api/admin/inventory?location=bangalore')
      .set('Authorization', `Bearer ${blrToken}`);
    expect(invBlr.status).toBe(200);
    expect(invBlr.body.items[0].hubs.noida).toBeUndefined();

    const invNoi = await request(app)
      .get('/api/admin/inventory?location=noida')
      .set('Authorization', `Bearer ${blrToken}`);
    expect(invNoi.status).toBe(403);

    // Owner updates assignedLocations -> old token must fail immediately
    const reassignRes = await request(app)
      .put(`/api/admin/staff/${staffId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ assignedLocations: ['noida'] });
    expect(reassignRes.status).toBe(200);
    expect(reassignRes.body.revokedSessions).toBeGreaterThanOrEqual(1);

    const oldTokenCheck = await request(app)
      .get('/api/admin/inventory?location=bangalore')
      .set('Authorization', `Bearer ${blrToken}`);
    expect(oldTokenCheck.status).toBe(401);

    // Owner disables staff -> login fails with STAFF_DISABLED
    await request(app)
      .put(`/api/admin/staff/${staffId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ active: false });

    const disabledLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'blr.only@manogyam.test',
      password: BLR_STAFF_PASS,
    });
    expect(disabledLogin.status).toBe(403);
    expect(disabledLogin.body.code).toBe('STAFF_DISABLED');
  });

  it('enforces strict 1:1 Noida-to-Noida and Bangalore-to-Bangalore ERP mapping and non-mutating mock dry-run', async () => {
    const ownerToken = await loginOwner();

    // Rejects swapped BLR code in Noida slot
    const swappedRes = await request(app)
      .put('/api/admin/erp-mapping')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        providerName: 'ECOM528',
        connectionMode: 'MOCK_ONLY',
        mappings: [
          { hub: 'noida', erpLocationCode: 'ERP-BLR-01', erpLocationLabel: 'Wrong', notes: '' },
          { hub: 'bangalore', erpLocationCode: 'ERP-NOI-02', erpLocationLabel: 'Wrong', notes: '' },
        ],
      });
    expect(swappedRes.status).toBe(400);

    // Rejects duplicate ERP codes across hubs
    const dupRes = await request(app)
      .put('/api/admin/erp-mapping')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        providerName: 'ECOM528',
        connectionMode: 'DISCONNECTED',
        mappings: [
          { hub: 'noida', erpLocationCode: 'SAME-CODE-01', erpLocationLabel: 'Hub A', notes: '' },
          { hub: 'bangalore', erpLocationCode: 'SAME-CODE-01', erpLocationLabel: 'Hub B', notes: '' },
        ],
      });
    expect(dupRes.status).toBe(400);

    // Accepts valid strict 1:1 update
    const okRes = await request(app)
      .put('/api/admin/erp-mapping')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        providerName: 'ECOM528 ERP',
        connectionMode: 'MOCK_ONLY',
        mappings: [
          { hub: 'noida', erpLocationCode: 'ERP-NOI-DADRI-01', erpLocationLabel: 'Dadri WH1', notes: 'Authoritative Noida' },
          { hub: 'bangalore', erpLocationCode: 'ERP-BLR-MALUR-02', erpLocationLabel: 'Malur WH2', notes: 'Authoritative Bangalore' },
        ],
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.erpMapping.authoritativeSource).toBe('ERP');

    const beforeInv = await request(app)
      .get('/api/admin/inventory?location=all')
      .set('Authorization', `Bearer ${ownerToken}`);
    const beforeNoida = beforeInv.body.summary.noida.totalOnHand;

    const dryRun = await request(app)
      .post('/api/admin/erp-mapping/dry-run')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(dryRun.status).toBe(200);
    expect(dryRun.body.preview.liveCallsMade).toBe(false);
    expect(dryRun.body.preview.authoritativeSource).toBe('ERP');

    const afterInv = await request(app)
      .get('/api/admin/inventory?location=all')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(afterInv.body.summary.noida.totalOnHand).toBe(beforeNoida);
  });

  it('includes Instagram & YouTube in integrations, enforces strict HTTPS allowlist, and exposes saved public links', async () => {
    const ownerToken = await loginOwner();

    const intRes = await request(app)
      .get('/api/admin/integrations')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(intRes.status).toBe(200);
    const ids = intRes.body.integrations.map((c: { id: string }) => c.id);
    expect(ids).toEqual(
      expect.arrayContaining(['razorpay', 'whatsapp_otp', 'meta_ads', 'erp_ecom528', 'instagram', 'youtube'])
    );

    // Rejects javascript:, http://, and spoofed hostnames
    for (const badUrl of [
      'javascript:alert(1)',
      'http://www.instagram.com/manogyam',
      'https://evil-instagram.com/manogyam',
    ]) {
      const badRes = await request(app)
        .put('/api/admin/social-channels')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          instagram: { handle: '@test', url: badUrl, mode: 'DISCONNECTED', note: '' },
          youtube: { handle: '', url: '', mode: 'DISCONNECTED', note: '' },
        });
      expect(badRes.status).toBe(400);
    }

    // Valid HTTPS Instagram & YouTube URLs pass and appear in public config
    const goodRes = await request(app)
      .put('/api/admin/social-channels')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        instagram: {
          handle: '@manogyam.demo',
          url: 'https://www.instagram.com/manogyam.demo/',
          mode: 'TEST_MODE',
          note: 'Preview link only',
        },
        youtube: {
          handle: '@manogyamdemo',
          url: 'https://www.youtube.com/@manogyamdemo',
          mode: 'DISCONNECTED',
          note: 'Channel reserved',
        },
      });
    expect(goodRes.status).toBe(200);

    const pubRes = await request(app).get('/api/config/public');
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.config.instagramUrl).toBe('https://www.instagram.com/manogyam.demo/');
    expect(pubRes.body.config.youtubeUrl).toBe('https://www.youtube.com/@manogyamdemo');
  });

  it('blocks regular customers from scoped inventory and audit endpoints', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Customer One',
      email: 'cust.inv.block@example.com',
      phone: '9811122233',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    expect(reg.status).toBe(201);
    const custToken = reg.body.token as string;

    const r1 = await request(app)
      .get('/api/admin/inventory?location=noida')
      .set('Authorization', `Bearer ${custToken}`);
    expect(r1.status).toBe(403);

    const r2 = await request(app)
      .get('/api/admin/inventory/audit-logs?location=noida')
      .set('Authorization', `Bearer ${custToken}`);
    expect(r2.status).toBe(403);

    const r3 = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        productId: SAMPLE_PROD.id,
        variantId: SAMPLE_VAR.id,
        warehouse: 'noida',
        newQuantity: 10,
      });
    expect(r3.status).toBe(403);
  });
});
