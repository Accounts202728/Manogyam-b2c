import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { PUBLIC_CATALOGUE_PRODUCTS } from '../server/db/publicCatalogue';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';

const TEST_PROD = PUBLIC_CATALOGUE_PRODUCTS[0];
const TEST_VAR = TEST_PROD.variants[0];
import { AuthUser, SavedAddress } from '../src/types/store';
import {
  describeCheckoutAddressSource,
  resolveInitialCheckoutAddress,
} from '../src/utils/checkoutAddress';

const ROOT = path.resolve(__dirname, '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const MALUR_CUSTOMER: AuthUser = {
  id: 'usr-malur-1',
  name: 'Kavya Nair',
  email: 'kavya-malur@synthetic.test',
  phone: '+91 98450 11223',
  role: 'customer',
  defaultPin: '563130',
  city: 'Malur',
  state: 'Karnataka',
};

const SAVED_MALUR: SavedAddress = {
  id: 'addr-malur',
  label: 'Malur Factory Gate',
  fullName: 'Kavya Nair',
  phone: '+91 98450 11223',
  email: 'kavya-malur@synthetic.test',
  line1: 'Plot 251, Malur Industrial Area',
  city: 'Malur',
  state: 'Karnataka',
  pinCode: '563130',
  isDefault: true,
  createdAt: '2026-12-29T00:00:00.000Z',
};

const SAVED_DADRI: SavedAddress = {
  id: 'addr-dadri',
  label: 'Dadri Alternate',
  fullName: 'Kavya Nair',
  phone: '+91 98450 11223',
  email: 'kavya-malur@synthetic.test',
  line1: 'Village Sadopur Road',
  city: 'Dadri',
  state: 'Uttar Pradesh',
  pinCode: '203207',
  isDefault: false,
  createdAt: '2026-12-29T00:00:00.000Z',
};

describe('Checkout address prefill resolution (no silent Dadri fallback)', () => {
  it('returns empty fields for guests instead of Dadri 203207', () => {
    const res = resolveInitialCheckoutAddress(null, [SAVED_DADRI]);
    expect(res.source).toEqual({ kind: 'empty' });
    expect(res.address.pinCode).toBe('');
    expect(res.address.city).toBe('');
    expect(res.address.state).toBe('');
    expect(describeCheckoutAddressSource(res.source)).toBe('No address selected');
  });

  it('prefills a newly registered Malur customer from their profile PIN 563130', () => {
    const res = resolveInitialCheckoutAddress(MALUR_CUSTOMER, []);
    expect(res.source).toEqual({ kind: 'profile' });
    expect(res.address.pinCode).toBe('563130');
    expect(res.address.city).toBe('Malur');
    expect(res.address.state).toBe('Karnataka');
    expect(res.address.fullName).toBe('Kavya Nair');
    expect(res.address.email).toBe('kavya-malur@synthetic.test');
    expect(describeCheckoutAddressSource(res.source)).toBe(
      'Account default profile & PIN'
    );
  });

  it('prefers the default saved address for returning customers and allows explicit override', () => {
    const withDefault = resolveInitialCheckoutAddress(MALUR_CUSTOMER, [
      SAVED_DADRI,
      SAVED_MALUR,
    ]);
    expect(withDefault.source).toEqual({
      kind: 'saved',
      id: 'addr-malur',
      label: 'Malur Factory Gate',
    });
    expect(withDefault.address.pinCode).toBe('563130');
    expect(withDefault.address.city).toBe('Malur');
    expect(describeCheckoutAddressSource(withDefault.source)).toBe(
      'Saved address: Malur Factory Gate'
    );

    const withSelected = resolveInitialCheckoutAddress(
      MALUR_CUSTOMER,
      [SAVED_DADRI, SAVED_MALUR],
      'addr-dadri'
    );
    expect(withSelected.source).toEqual({
      kind: 'saved',
      id: 'addr-dadri',
      label: 'Dadri Alternate',
    });
    expect(withSelected.address.pinCode).toBe('203207');
    expect(withSelected.address.city).toBe('Dadri');
  });

  it('ignores stale preferredSavedId and falls back to default saved address', () => {
    const res = resolveInitialCheckoutAddress(
      MALUR_CUSTOMER,
      [SAVED_DADRI, SAVED_MALUR],
      'addr-deleted-999'
    );
    expect(res.source).toEqual({
      kind: 'saved',
      id: 'addr-malur',
      label: 'Malur Factory Gate',
    });
    expect(res.address.pinCode).toBe('563130');
  });
});

describe('Malur customer registration, saved addresses & warehouse routing API', () => {
  let app: ReturnType<typeof createApiApp>;

  beforeEach(() => {
    const engine = new SyntheticDemoStoreEngine({ seed: true });
    app = createApiApp(engine);
  });

  it('routes Malur customer checkout to Bengaluru hub and preserves distinct saved addresses', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Kavya Nair',
        email: 'kavya-malur@synthetic.test',
        phone: '+91 98450 11223',
        password: 'MalurPilotPassword!2026',
        defaultPin: '563130',
        city: 'Malur',
        state: 'Karnataka',
      })
      .expect(201);

    const token = reg.body.token as string;
    expect(reg.body.user.defaultPin).toBe('563130');
    expect(reg.body.user.city).toBe('Malur');
    expect(reg.body.user.state).toBe('Karnataka');

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body.user.defaultPin).toBe('563130');

    // Resolve checkout address using the actual helper + API payload
    const resolvedInitial = resolveInitialCheckoutAddress(me.body.user, []);
    expect(resolvedInitial.address.pinCode).toBe('563130');

    const orderMalur = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          {
            productId: TEST_PROD.id,
            variantId: TEST_VAR.id,
            quantity: 1,
          },
        ],
        address: {
          ...resolvedInitial.address,
          line1: 'Dock 3, Plot 251, Malur Industrial Area',
        },
        paymentMethod: 'Mock UPI (Demo)',
        idempotencyKey: 'malur-prefill-check-001',
      })
      .expect(201);

    expect(orderMalur.body.order.warehouse).toBe('bangalore');
    expect(orderMalur.body.order.customer.pinCode).toBe('563130');

    // Save Malur default + alternate Dadri address and verify persistence
    await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Malur Home',
        fullName: 'Kavya Nair',
        phone: '+91 98450 11223',
        email: 'kavya-malur@synthetic.test',
        line1: 'Dock 3, Plot 251, Malur Industrial Area',
        city: 'Malur',
        state: 'Karnataka',
        pinCode: '563130',
        isDefault: true,
      })
      .expect(201);

    const dadriSave = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Dadri Relative',
        fullName: 'Kavya Nair',
        phone: '+91 98450 11223',
        email: 'kavya-malur@synthetic.test',
        line1: 'Village Sadopur, Dadri',
        city: 'Dadri',
        state: 'Uttar Pradesh',
        pinCode: '203207',
        isDefault: false,
      })
      .expect(201);

    const listRes = await request(app)
      .get('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(listRes.body.addresses).toHaveLength(2);

    const defaultAddr = resolveInitialCheckoutAddress(
      me.body.user,
      listRes.body.addresses
    );
    expect(defaultAddr.address.pinCode).toBe('563130');
    expect(defaultAddr.source.kind).toBe('saved');

    // Explicit saved address selection switches routing cleanly to UP Hub
    const dadriAddr = resolveInitialCheckoutAddress(
      me.body.user,
      listRes.body.addresses,
      dadriSave.body.address.id
    );
    expect(dadriAddr.address.pinCode).toBe('203207');

    const orderDadri = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          {
            productId: TEST_PROD.id,
            variantId: TEST_VAR.id,
            quantity: 1,
          },
        ],
        address: dadriAddr.address,
        paymentMethod: 'Mock UPI (Demo)',
        idempotencyKey: 'dadri-saved-override-002',
      })
      .expect(201);

    expect(orderDadri.body.order.warehouse).toBe('noida');
    expect(orderDadri.body.order.customer.pinCode).toBe('203207');
  });
});

describe('Source guardrails preventing silent Dadri/guest PIN override', () => {
  it('ensures CartDrawer, StoreContext, and AccountView never force hardcoded Dadri/Noida defaults', () => {
    const cartDrawer = readText('src/components/CartDrawer.tsx');
    expect(cartDrawer).not.toMatch(/deliveryPin\s*\|\|\s*['"]203207['"]/);
    expect(cartDrawer).not.toMatch(/prev\.pinCode\s*\|\|\s*user\.defaultPin/);
    expect(cartDrawer).not.toMatch(/user\?\.city\s*\?\?\s*['"]Dadri['"]/);
    expect(cartDrawer).toContain('Chosen warehouse (demo simulation):');
    expect(cartDrawer).toContain('resolveInitialCheckoutAddress');
    expect(cartDrawer).toContain('describeCheckoutAddressSource');

    const storeContext = readText('src/context/StoreContext.tsx');
    expect(storeContext).not.toMatch(/useState\(['"]203207['"]\)/);
    expect(storeContext).toMatch(/setDeliveryPin\(['"]['"]\)/);

    const accountView = readText('src/components/AccountView.tsx');
    expect(accountView).not.toMatch(/useState\(['"]201301['"]\)/);
    expect(accountView).not.toMatch(/useState\(['"]Noida['"]\)/);
    expect(accountView).not.toMatch(/useState\(['"]Uttar Pradesh['"]\)/);
  });
});
