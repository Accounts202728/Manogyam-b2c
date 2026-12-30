import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { loadMigrationFiles } from '../server/db/migrate';
import { SyntheticDemoStoreEngine } from '../server/db/storeEngine';
import {
  isValidApprovedVideoUrl,
  parseApprovedVideoUrl,
} from '../src/utils/video';

const ROOT = path.resolve(__dirname, '..');
const TEST_ADMIN_EMAIL = 'guides-admin@manogyam-pilot.test';
const TEST_ADMIN_PASS = 'GuidesAdmin!2026#Safe';

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Product Guides, Allowlisted Video Validation, Admin RBAC & Navigation', () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  const prevAdminPass = process.env.ADMIN_PASSWORD;

  let engine: SyntheticDemoStoreEngine;
  let app: ReturnType<typeof createApiApp>;

  beforeEach(() => {
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASS;
    engine = new SyntheticDemoStoreEngine({
      seed: true,
      seedMode: 'legacy-v1-fixture',
    });
    app = createApiApp(engine);
  });

  afterEach(() => {
    if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdminEmail;

    if (prevAdminPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevAdminPass;
  });

  it('validates allowlisted HTTPS YouTube/Vimeo video URLs and rejects unsafe or autoplay links', () => {
    // Empty values are valid (signals honest "Video coming soon")
    expect(parseApprovedVideoUrl('')).toBeNull();
    expect(parseApprovedVideoUrl('   ')).toBeNull();
    expect(parseApprovedVideoUrl(undefined)).toBeNull();
    expect(isValidApprovedVideoUrl('')).toBe(true);

    // Valid allowlisted YouTube & Vimeo URLs normalize to non-autoplay embeds
    const ytWatch = parseApprovedVideoUrl(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(ytWatch).not.toBe('INVALID');
    expect(ytWatch).not.toBeNull();
    if (ytWatch && ytWatch !== 'INVALID') {
      expect(ytWatch.provider).toBe('YouTube');
      expect(ytWatch.watchUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      expect(ytWatch.embedUrl).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
      expect(ytWatch.embedUrl).toContain('autoplay=0');
    }

    const ytShort = parseApprovedVideoUrl('https://youtu.be/abcDEF123_-');
    expect(ytShort).not.toBe('INVALID');
    expect(ytShort && ytShort !== 'INVALID' ? ytShort.videoId : '').toBe('abcDEF123_-');

    const vimeo = parseApprovedVideoUrl('https://vimeo.com/76979871');
    expect(vimeo).not.toBe('INVALID');
    if (vimeo && vimeo !== 'INVALID') {
      expect(vimeo.provider).toBe('Vimeo');
      expect(vimeo.embedUrl).toBe('https://player.vimeo.com/video/76979871?autoplay=0&dnt=1');
    }

    // Disallowed protocols, hosts, autoplay, embedded creds, and raw embed HTML are rejected
    const badUrls = [
      'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://evil.example.com/watch?v=dQw4w9WgXcQ',
      'https://127.0.0.1/watch?v=dQw4w9WgXcQ',
      'https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&autoplay=1',
      'https://vimeo.com/76979871?autoplay=true',
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
      'https://www.youtube.com/watch?v=too-short',
      'https://vimeo.com/not-a-number',
    ];

    for (const bad of badUrls) {
      expect(parseApprovedVideoUrl(bad)).toBe('INVALID');
      expect(isValidApprovedVideoUrl(bad)).toBe(false);
    }
  });

  it('serves searchable, category-filtered demo guides linked to products and SKUs with honest missing video state', async () => {
    const allRes = await request(app).get('/api/catalog/guides');
    expect(allRes.status).toBe(200);
    expect(allRes.body.guides.length).toBe(8);

    // Every seeded guide links to a real product + SKU, preserves Quick Fit / Manogyam brand labels,
    // is labeled as a Demo Guide, and has no fake video URL
    const brands = new Set<string>();
    const categories = new Set<string>();
    for (const item of allRes.body.guides) {
      expect(typeof item.productId).toBe('string');
      expect(Array.isArray(item.skus)).toBe(true);
      expect(item.skus.length).toBeGreaterThan(0);
      expect(item.guide.isDemoGuide).toBe(true);
      expect(item.guide.approvedVideoUrl).toBeUndefined();
      expect(item.guide.howToUseSteps.length).toBeGreaterThan(0);
      expect(item.guide.careAndMaintenance.length).toBeGreaterThan(0);
      expect(item.guide.safetyNotes.length).toBeGreaterThan(0);
      expect(
        item.guide.safetyNotes.some((n: string) =>
          n.toLowerCase().includes('demo reference only')
        )
      ).toBe(true);
      const combinedText = [
        ...item.guide.howToUseSteps,
        ...item.guide.assemblySteps,
        ...item.guide.careAndMaintenance,
        ...item.guide.safetyNotes,
      ].join(' ');
      expect(combinedText).not.toMatch(/2 m × 2 m|1\.5 cm|2–3 cm|wire cutters|30 lbs maximum/i);
      brands.add(item.brand);
      categories.add(item.category);
    }
    expect(brands.has('Quick Fit')).toBe(true);
    expect(brands.has('Manogyam')).toBe(true);
    expect(categories.has('Fitness Accessories')).toBe(true);
    expect(categories.has('Sports Goods')).toBe(true);
    expect(categories.has('Home & Kitchen')).toBe(true);

    // Category filter works
    const kitchenRes = await request(app)
      .get('/api/catalog/guides')
      .query({ category: 'Home & Kitchen' });
    expect(kitchenRes.status).toBe(200);
    expect(kitchenRes.body.guides.length).toBeGreaterThan(0);
    expect(
      kitchenRes.body.guides.every(
        (g: { category: string }) => g.category === 'Home & Kitchen'
      )
    ).toBe(true);

    // SKU search links directly to matching product
    const skuSearchRes = await request(app)
      .get('/api/catalog/guides')
      .query({ search: 'QF-DBH-050' });
    expect(skuSearchRes.status).toBe(200);
    expect(skuSearchRes.body.guides).toHaveLength(1);
    expect(skuSearchRes.body.guides[0].productId).toBe('prod-qf-dumbbell-set');
  });

  it('enforces admin RBAC, server video allowlist validation, and audit logging on PUT /api/admin/products/:id/guide', async () => {
    const validGuideBody = {
      summary: 'Updated approved guide for Quick Fit hex rubber dumbbells and bands.',
      howToUseSteps: ['Warm up 5 minutes before training.', 'Keep wrists neutral during curls.'],
      assemblySteps: ['Unpack matched pair and wipe with a damp cloth.'],
      careAndMaintenance: ['Wipe handles dry after use.'],
      safetyNotes: ['Do not drop weights onto bare tiles.'],
      faqs: [
        {
          question: 'Are dumbbells sold as a pair?',
          answer: 'Yes, each SKU is a matched pair set.',
        },
      ],
      approvedVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      videoTitle: 'Quick Fit Dumbbell Basics',
      isDemoGuide: false,
    };

    // 1. Unauthenticated rejected with 401
    const anonRes = await request(app)
      .put('/api/admin/products/prod-qf-dumbbell-set/guide')
      .send(validGuideBody);
    expect(anonRes.status).toBe(401);

    // 2. Customer role rejected with 403
    const custReg = await request(app).post('/api/auth/register').send({
      fullName: 'Guide Customer',
      email: 'guide-cust@example.com',
      phone: '+91 98111 77889',
      password: 'Password123!',
      defaultPin: '201301',
      city: 'Noida',
      state: 'Uttar Pradesh',
    });
    const custToken = custReg.body.token as string;

    const custRes = await request(app)
      .put('/api/admin/products/prod-qf-dumbbell-set/guide')
      .set('Authorization', `Bearer ${custToken}`)
      .send(validGuideBody);
    expect(custRes.status).toBe(403);
    expect(custRes.body.code).toBe('ADMIN_ROLE_REQUIRED');

    // 3. Admin login
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASS,
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.token as string;

    // 4. Rejects disallowed video provider / autoplay / iframe HTML
    for (const badUrl of [
      'https://untrusted.example.org/video.mp4',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&autoplay=1',
      'javascript:alert(1)',
      '<iframe src="https://evil.test"></iframe>',
    ]) {
      const badRes = await request(app)
        .put('/api/admin/products/prod-qf-dumbbell-set/guide')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...validGuideBody, approvedVideoUrl: badUrl });
      expect(badRes.status).toBe(400);
      expect(badRes.body.code).toBe('VALIDATION_ERROR');
    }

    // 5. Authorized admin update with approved YouTube URL succeeds and normalizes URL
    const okRes = await request(app)
      .put('/api/admin/products/prod-qf-dumbbell-set/guide')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validGuideBody);
    expect(okRes.status).toBe(200);
    expect(okRes.body.product.guide.approvedVideoUrl).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(okRes.body.product.guide.isDemoGuide).toBe(false);

    // Persists to public PDP product endpoint
    const pdpRes = await request(app).get('/api/catalog/products/prod-qf-dumbbell-set');
    expect(pdpRes.status).toBe(200);
    expect(pdpRes.body.product.guide.approvedVideoUrl).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );

    // 6. Clearing video URL reverts cleanly to undefined (Video coming soon)
    const clearRes = await request(app)
      .put('/api/admin/products/prod-qf-dumbbell-set/guide')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...validGuideBody, approvedVideoUrl: '', isDemoGuide: true });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.product.guide.approvedVideoUrl).toBeUndefined();

    // 7. Audit log captured PRODUCT_GUIDE_UPDATED
    const auditRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(
      auditRes.body.auditLogs.some(
        (a: { action: string; entityId: string }) =>
          a.action === 'PRODUCT_GUIDE_UPDATED' &&
          a.entityId === 'prod-qf-dumbbell-set'
      )
    ).toBe(true);
  });

  it('includes versioned SQL migration 003_product_guides for PostgreSQL persistence', () => {
    const migrations = loadMigrationFiles();
    expect(migrations.map((m) => m.version)).toContain('003_product_guides');
    const guideMigration = migrations.find((m) => m.version === '003_product_guides');
    expect(guideMigration?.sql).toContain('guide_json JSONB');
  });

  it('replaces standalone Quick Fit nav/promo with Product Guides and exposes How to Use & honest missing video UI', () => {
    const header = readFile('src/components/Header.tsx');
    const footer = readFile('src/components/Footer.tsx');
    const home = readFile('src/components/HomeView.tsx');
    const guidesView = readFile('src/components/ProductGuidesView.tsx');
    const pdp = readFile('src/components/ProductDetailView.tsx');
    const videoPlayer = readFile('src/components/ApprovedVideoPlayer.tsx');

    // Desktop & mobile navigation: Product Guides present, standalone Quick Fit nav removed
    expect(header).toContain('Product Guides');
    expect(header).toContain('Product Guides (How to Use)');
    expect(header).not.toMatch(/>\s*Quick Fit\s*<\/button>/);
    expect(header).not.toContain('Quick Fit Collection');
    expect(footer).toContain('Product Guides (How to Use)');
    expect(footer).not.toContain('Quick Fit Brand');

    // Homepage: Short How-to Guides CTA & compact guides section
    expect(home).toContain('Short How-to Guides');
    expect(home).toContain('Explore All Product Guides');

    // Guides page: search, wrapping category tabs (no mobile clipping), SKU/product linking, Demo Guide, Video coming soon, demo safety framing
    expect(guidesView).toContain('Search guides by product, SKU');
    expect(guidesView).toContain('flex flex-wrap items-center gap-1.5');
    expect(guidesView).toContain('Fitness Accessories');
    expect(guidesView).toContain('Sports Goods');
    expect(guidesView).toContain('Home & Kitchen');
    expect(guidesView).toContain('openProduct(product.id)');
    expect(guidesView).toContain('Demo Guide');
    expect(guidesView).toContain('Video coming soon');
    expect(guidesView).toContain('Demo reference only — not verified safety limits');

    // PDP: How to Use / Watch Video exposure & Product Guides linking
    expect(pdp).toContain('Watch Video & How to Use');
    expect(pdp).toContain('How to Use & Care Guide');
    expect(pdp).toContain('openGuides(');

    // Safe non-autoplay player & honest Video coming soon fallback
    expect(videoPlayer).toContain('Video coming soon');
    expect(videoPlayer).toContain('Watch Video');
    expect(videoPlayer).not.toContain('autoplay=1');
    expect(videoPlayer).toContain('sandbox="allow-scripts allow-same-origin allow-presentation"');
  });
});
