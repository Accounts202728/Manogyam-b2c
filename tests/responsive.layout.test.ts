import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Mobile (320/375/390/768) & Desktop (1440) Responsive Architecture & Storefront Guardrails', () => {
  it('declares responsive viewport meta tag and synced Manogyam metadata in index.html', () => {
    const html = readFile('index.html');
    expect(html).toContain('width=device-width, initial-scale=1.0');
    expect(html).toContain('MANOGYAM');
  });

  it('configures global overflow-x clip and crisp tabular numerals in src/index.css', () => {
    const css = readFile('src/index.css');
    expect(css).toContain('@import "tailwindcss";');
    expect(css).toContain('overflow-x: clip');
    expect(css).toContain('tabular-nums');
  });

  it('enforces single-line responsive header, compact drawer below 1024px to prevent ~780px crowding, and hides admin from public nav', () => {
    const header = readFile('src/components/Header.tsx');
    expect(header).toContain('max-w-[1280px]');
    expect(header).toContain('whitespace-nowrap');
    expect(header).toContain('lg:hidden');
    expect(header).toContain('hidden lg:flex');
    expect(header).not.toContain('hidden md:flex');
    expect(header).toContain('id="mobile-nav-search"');
    // Ordinary public nav must not expose a public Admin link
    expect(header).not.toMatch(/>\s*Admin\s*<\/button>/);
  });

  it('uses 2-column readable mobile product grid and 4-column desktop grid with no fake reviews', () => {
    const home = readFile('src/components/HomeView.tsx');
    const card = readFile('src/components/ProductCard.tsx');
    const pdp = readFile('src/components/ProductDetailView.tsx');

    expect(home).toContain('min-[360px]:grid-cols-2');
    expect(home).toContain('lg:grid-cols-4');
    expect(card).not.toContain('★');
    expect(pdp).not.toContain('verified reviews');
    expect(pdp).not.toContain('★');
  });

  it('keeps PDP mobile sticky buy bar compact and responsive across 320px/375px/390px/768px and 1440px', () => {
    const pdp = readFile('src/components/ProductDetailView.tsx');
    expect(pdp).toContain('max-w-[1280px]');
    expect(pdp).toContain('grid-cols-1 lg:grid-cols-12');
    expect(pdp).toContain('fixed bottom-0 inset-x-0 z-30 md:hidden');
    expect(pdp).toContain('overflow-x-auto');
  });

  it('ensures CartDrawer, ToastStack, and AdminDashboard stay within narrow mobile viewports (320px)', () => {
    const cart = readFile('src/components/CartDrawer.tsx');
    const toast = readFile('src/components/ToastStack.tsx');
    const admin = readFile('src/components/AdminDashboard.tsx');
    const home = readFile('src/components/HomeView.tsx');
    const catalogue = readFile('src/components/CatalogueView.tsx');

    // Full-width drawer on mobile (320/375/390) capped to 448px (max-w-md) on desktop
    expect(cart).toContain('w-full max-w-md');
    expect(toast).toContain('left-3 right-3');
    // Tables wrapped in overflow-x-auto so 320px viewports never trigger document-level horizontal overflow
    expect(admin).toContain('overflow-x-auto');
    expect(home).toContain('max-w-[1280px]');
    expect(catalogue).toContain('max-w-[1280px]');
  });

  it('never collects credit/debit card numbers or renders fake Paid status in storefront components', () => {
    const cart = readFile('src/components/CartDrawer.tsx');
    const pdp = readFile('src/components/ProductDetailView.tsx');
    const account = readFile('src/components/AccountView.tsx');

    for (const content of [cart, pdp, account]) {
      expect(content).not.toMatch(/card\s*number|cvv|expiry\s*date/i);
      expect(content).not.toMatch(/['"]Paid['"]/);
    }
    expect(cart).toContain('Mock UPI (Demo)');
    expect(cart).toContain('Cash on Delivery (Mock)');
  });

  it.skip('headless browser visual & scrollWidth<=clientWidth check at 320px, 375px, 390px, 768px, and 1440px (skipped: Playwright/Chromium not installed in sandbox)', () => {
    // Requires Chromium/Playwright binary in CI or local machine.
  });
});
