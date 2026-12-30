import { describe, expect, it } from 'vitest';
import { SYNTHETIC_PRODUCTS } from '../server/db/syntheticSeed';
import {
  getOrderItemDisplay,
  getProductDisplayDescription,
  getProductDisplayHighlights,
  getProductDisplayName,
  getProductDisplayShortDescription,
  getProductDisplaySpecs,
  getProductGuideDisplay,
  getProductHsnDisplay,
  getProductWarrantyDisplay,
  getStorefrontProductMeta,
  getVariantDisplay,
} from '../src/utils/display';

function serializeProjectedProduct(productId: string): string {
  const product = SYNTHETIC_PRODUCTS.find((p) => p.id === productId);
  if (!product) {
    throw new Error(`Missing synthetic product: ${productId}`);
  }

  const parts: string[] = [
    getProductDisplayName(product),
    getProductDisplayShortDescription(product),
    getProductDisplayDescription(product),
    getProductHsnDisplay(product),
    getProductWarrantyDisplay(product),
    ...getProductDisplayHighlights(product),
    ...getProductDisplaySpecs(product).flatMap((s) => [s.label, s.value]),
  ];

  for (const variant of product.variants) {
    const vd = getVariantDisplay(product.id, variant);
    parts.push(
      vd.demoSku,
      vd.label,
      vd.attribute,
      vd.colorLabel ?? '',
      vd.weightDisplay
    );
    const od = getOrderItemDisplay({
      productId: product.id,
      variantId: variant.id,
      productName: product.name,
      brand: product.brand,
      variantLabel: variant.label,
      sku: variant.sku,
      unitType: variant.unitType,
      quantity: 1,
      unitPrice: variant.sellingPrice,
      mrp: variant.mrp,
      gstRate: variant.gstRate,
      hsnCode: product.hsnCode,
      image: product.image,
      artworkKind: product.artworkKind,
    });
    parts.push(od.productName, od.variantLabel, od.sku, od.hsnDisplay);
  }

  const guide = getProductGuideDisplay(product);
  if (guide) {
    parts.push(
      guide.summary,
      guide.videoTitle ?? '',
      ...guide.howToUseSteps,
      ...guide.assemblySteps,
      ...guide.careAndMaintenance,
      ...guide.safetyNotes,
      ...guide.faqs.flatMap((f) => [f.question, f.answer])
    );
  }

  return parts.join('\n');
}

describe('Storefront Catalogue End-to-End Consistency (All 8 Demo Products)', () => {
  it('overrides every seeded product with illustrative photo flag, awaiting-verification HSN/warranty, and demo guide safety disclaimer', () => {
    expect(SYNTHETIC_PRODUCTS.length).toBe(8);

    const seenDemoSkus = new Set<string>();

    for (const product of SYNTHETIC_PRODUCTS) {
      const meta = getStorefrontProductMeta(product.id);
      expect(meta, `Missing storefront override for ${product.id}`).toBeDefined();
      expect(meta?.isIllustrativePhoto).toBe(true);
      expect(meta?.isDemoPricing).toBe(true);
      expect(getProductHsnDisplay(product)).toBe('Awaiting verification');
      expect(getProductWarrantyDisplay(product)).toBe('Awaiting verification');
      expect(getProductDisplayName(product)).toMatch(/^MANOGYAM\b/);
      expect(getProductDisplaySpecs(product).length).toBeGreaterThan(0);
      expect(getProductDisplayHighlights(product).length).toBeGreaterThan(0);

      const guide = getProductGuideDisplay(product);
      expect(guide, `Missing guide for ${product.id}`).toBeDefined();
      expect(guide?.isDemoGuide).toBe(true);
      expect(
        guide?.safetyNotes.some((n) => n.startsWith('Demo reference only — '))
      ).toBe(true);

      for (const variant of product.variants) {
        const vd = getVariantDisplay(product.id, variant);
        expect(vd.demoSku).toMatch(/^DEMO-MNG-/);
        expect(seenDemoSkus.has(vd.demoSku)).toBe(false);
        seenDemoSkus.add(vd.demoSku);
        expect(vd.weightDisplay).toBe('Awaiting verification');
      }
    }
  });

  it('removes all unrelated inherited yoga-mat, dumbbell, badminton, vacuum-flask, bundle, and rope claims', () => {
    const pushUpText = serializeProjectedProduct('prod-qf-cork-yogamat');
    expect(pushUpText).toContain('Push Up Board');
    expect(pushUpText).not.toMatch(
      /yoga\s*mat|cork|tree\s*rubber|5\s*mm|6\s*mm|strap|185\s*×\s*66|quick\s*fit/i
    );

    const gripperText = serializeProjectedProduct('prod-qf-dumbbell-set');
    expect(gripperText).toContain('Hand Gripper');
    expect(gripperText).not.toMatch(
      /dumbbell|knurled|cast-iron\s*core|hex\s*rubber|quick\s*fit/i
    );

    const tubesText = serializeProjectedProduct('prod-qf-badminton-kit');
    expect(tubesText).toContain('Toning Tube');
    expect(tubesText).not.toMatch(
      /badminton|racket|shuttlecock|aerocarbon|26\s*lbs|g4\s*grip|quick\s*fit/i
    );

    const shakerText = serializeProjectedProduct('prod-mng-thermosteel-flask');
    expect(shakerText).toContain('Shaker');
    expect(shakerText).not.toMatch(
      /vacuum\s*flask|ss-304|copper|bamboo\s*lid|24\s*h|12\s*h|quick\s*fit/i
    );

    const comboText = serializeProjectedProduct('prod-mng-home-wellness-bundle');
    expect(comboText).toContain('Starter Combo');
    expect(comboText).not.toMatch(
      /dumbbell|cork\s*mat|thermosteel|1,048|quick\s*fit/i
    );

    const ropeText = serializeProjectedProduct('prod-qf-speed-rope');
    expect(ropeText).toContain('Skipping Rope');
    expect(ropeText).not.toMatch(
      /cnc|anodized|120\s*g|spare\s*3\.0|quick\s*fit/i
    );

    const spiceText = serializeProjectedProduct('prod-mng-spice-jars');
    expect(spiceText).toContain('Spice Jar');
    expect(spiceText).not.toMatch(/quick\s*fit/i);

    const skilletText = serializeProjectedProduct('prod-mng-cast-iron-skillet');
    expect(skilletText).toContain('Cast Iron Skillet');
    expect(skilletText).not.toMatch(/quick\s*fit/i);
  });

  it('preserves admin-approved non-demo guides and live approved video URLs', () => {
    const product = SYNTHETIC_PRODUCTS[0];
    const withVideo = {
      ...product,
      guide: {
        ...product.guide!,
        approvedVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
        videoTitle: 'Owner Approved Setup Video',
        isDemoGuide: true,
      },
    };
    const projectedWithVideo = getProductGuideDisplay(withVideo);
    expect(projectedWithVideo?.approvedVideoUrl).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
    expect(projectedWithVideo?.videoTitle).toBe('Owner Approved Setup Video');

    const withOwnerGuide = {
      ...product,
      guide: {
        ...product.guide!,
        summary: 'Verified owner-approved guide summary',
        isDemoGuide: false,
      },
    };
    const projectedOwner = getProductGuideDisplay(withOwnerGuide);
    expect(projectedOwner?.summary).toBe('Verified owner-approved guide summary');
    expect(projectedOwner?.isDemoGuide).toBe(false);
  });
});
