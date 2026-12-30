import { describe, expect, it } from 'vitest';
import {
  checkPinCodeServiceability,
  computeGstBreakdown,
  FREE_SHIPPING_THRESHOLD,
  getAvailableStock,
  getDiscountPercent,
  STANDARD_SHIPPING_FEE,
} from '../src/utils/commerce';
import { evaluateCatalogImport } from '../server/db/catalogImport';
import { adminProductCreateSchema } from '../server/security/validation';
import { WarehouseStock } from '../src/types/store';

describe('Commerce Calculations, GST & Dual-Hub PIN Routing', () => {
  it('calculates discount percentage accurately from MRP and selling price', () => {
    expect(getDiscountPercent(4299, 2899)).toBe(33);
    expect(getDiscountPercent(1000, 1000)).toBe(0);
    expect(getDiscountPercent(0, 500)).toBe(0);
    expect(getDiscountPercent(1000, 1200)).toBe(0);
  });

  it('decomposes GST-inclusive pricing accurately for 12% and 18% slabs', () => {
    const gst18 = computeGstBreakdown(1180, 18);
    expect(gst18.basePrice).toBe(1000);
    expect(gst18.gstAmount).toBe(180);
    expect(Number((gst18.basePrice + gst18.gstAmount).toFixed(2))).toBe(1180);

    const gst12 = computeGstBreakdown(1120, 12);
    expect(gst12.basePrice).toBeCloseTo(1000, 2);
    expect(gst12.gstAmount).toBeCloseTo(120, 2);
    expect(Number((gst12.basePrice + gst12.gstAmount).toFixed(2))).toBe(1120);

    const odd18 = computeGstBreakdown(2899, 18);
    expect(Number((odd18.basePrice + odd18.gstAmount).toFixed(2))).toBe(2899);
    expect(odd18.gstAmount).toBeGreaterThan(400);
  });

  it('enforces India B2C free-shipping threshold constants', () => {
    expect(FREE_SHIPPING_THRESHOLD).toBe(999);
    expect(STANDARD_SHIPPING_FEE).toBe(79);
  });

  it('routes North/East PIN codes to Noida hub and South/West PIN codes to Bangalore hub', () => {
    const balancedStock: WarehouseStock = {
      noida: 15,
      bangalore: 12,
      reservedNoida: 0,
      reservedBangalore: 0,
      reorderThreshold: 5,
    };

    const noidaRes = checkPinCodeServiceability('201301', balancedStock);
    expect(noidaRes.valid).toBe(true);
    expect(noidaRes.serviceable).toBe(true);
    expect(noidaRes.assignedHub).toBe('noida');
    expect(noidaRes.crossHubFallback).toBe(false);
    expect(noidaRes.codEligible).toBe(true);

    const delhiRes = checkPinCodeServiceability('110001', balancedStock);
    expect(delhiRes.assignedHub).toBe('noida');

    const blrRes = checkPinCodeServiceability('560001', balancedStock);
    expect(blrRes.valid).toBe(true);
    expect(blrRes.serviceable).toBe(true);
    expect(blrRes.assignedHub).toBe('bangalore');
    expect(blrRes.crossHubFallback).toBe(false);

    const mumbaiRes = checkPinCodeServiceability('400001', balancedStock);
    expect(mumbaiRes.assignedHub).toBe('bangalore');
  });

  it('falls back to cross-hub fulfillment when local hub is out of stock', () => {
    const noidaOnlyStock: WarehouseStock = {
      noida: 18,
      bangalore: 0,
      reservedNoida: 0,
      reservedBangalore: 0,
      reorderThreshold: 6,
    };

    const blrCheck = checkPinCodeServiceability('560001', noidaOnlyStock);
    expect(blrCheck.serviceable).toBe(true);
    expect(blrCheck.preferredHub).toBe('bangalore');
    expect(blrCheck.assignedHub).toBe('noida');
    expect(blrCheck.crossHubFallback).toBe(true);
    expect(blrCheck.estimatedDaysMin).toBe(3);
    expect(blrCheck.estimatedDaysMax).toBe(4);
  });

  it('rejects invalid 6-digit PINs, unserviceable 9xx PINs, and fully out-of-stock SKUs', () => {
    const invalidPin = checkPinCodeServiceability('1234');
    expect(invalidPin.valid).toBe(false);
    expect(invalidPin.serviceable).toBe(false);

    const apoPin = checkPinCodeServiceability('900001');
    expect(apoPin.valid).toBe(true);
    expect(apoPin.serviceable).toBe(false);
    expect(apoPin.assignedHub).toBeNull();

    const zeroStock: WarehouseStock = {
      noida: 2,
      bangalore: 1,
      reservedNoida: 2,
      reservedBangalore: 1,
      reorderThreshold: 5,
    };
    expect(getAvailableStock(zeroStock)).toBe(0);
    const oosRes = checkPinCodeServiceability('201301', zeroStock);
    expect(oosRes.assignedHub).toBeNull();
    expect(oosRes.estimatedDeliveryLabel).toBe('Currently out of stock');
  });

  it('enforces retail unit types (piece/set) and rejects B2B carton units and invalid pricing', () => {
    const validEval = evaluateCatalogImport({
      actorUserId: 'admin-test',
      allowDuplicateUpdate: false,
      existingSkus: new Map(),
      rawRows: [
        {
          name: 'Quick Fit Skipping Rope',
          brand: 'Quick Fit',
          category: 'Fitness Accessories',
          unitType: 'piece',
          sku: 'QF-ROPE-01',
          variantLabel: 'Weighted Matte Black (1 piece)',
          hsnCode: '95069190',
          mrp: 699,
          sellingPrice: 499,
          gstRate: 18,
        },
      ],
    });
    expect(validEval.valid).toBe(true);

    const cartonEval = evaluateCatalogImport({
      actorUserId: 'admin-test',
      allowDuplicateUpdate: false,
      existingSkus: new Map(),
      rawRows: [
        {
          name: 'TrendBuy Wholesale Box',
          brand: 'Manogyam',
          category: 'Home & Kitchen',
          unitType: 'carton',
          sku: 'TB-CTN-99',
          variantLabel: 'Master Carton of 48',
          hsnCode: '73239390',
          mrp: 9999,
          sellingPrice: 7999,
          gstRate: 18,
        },
      ],
    });
    expect(cartonEval.valid).toBe(false);
    expect(cartonEval.errors.some((e) => e.code === 'INVALID_UNIT_TYPE')).toBe(true);

    const badPriceProduct = adminProductCreateSchema.safeParse({
      name: 'Bad Pricing Item',
      brand: 'Manogyam',
      category: 'Sports Goods',
      unitType: 'set',
      shortDescription: 'Selling price exceeds MRP should be blocked.',
      description: 'Detailed retail product description exceeding twelve characters.',
      hsnCode: '95066990',
      variants: [
        {
          sku: 'MNG-BAD-01',
          label: 'Standard Set',
          attribute: 'Set of 2',
          unitType: 'set',
          mrp: 999,
          sellingPrice: 1299,
          gstRate: 12,
          weightKg: 0.5,
          noidaStock: 5,
          bangaloreStock: 5,
        },
      ],
    });
    expect(badPriceProduct.success).toBe(false);
  });
});
