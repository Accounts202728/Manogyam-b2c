# Legacy 8-Product Demo Catalogue Archive (v1)

This archive documents the preserved pre-import storefront version (8 fictional/demo-aligned products) replaced on 2026-12-30 by the verified public Manogyam catalogue export (106 unique products, 607 unique image references).

## Preserved Files (Untouched)
- `server/db/syntheticSeed.ts` — keeps the original `SYNTHETIC_PRODUCTS` array (all 8 demo products, variants, demo SKUs, guides, and pricing) intact for reference and rollback.
- `src/data/manogyamCatalog.ts` — keeps the original `STOREFRONT_PRODUCT_OVERRIDES` mapping for the 8 legacy demo IDs.
- `src/assets/images/*` — keeps the lightweight WebP hero/seasonal lifestyle banners intact.

## Active Replacement (v2 — Public Catalogue)
- Source file: `public/assets/aistudio/public-catalogue-106-products_2b319a99.json`
- Loader & HTML sanitizer: `server/db/publicCatalogue.ts`
- Brand logo: `public/assets/aistudio/Manogyam-original-logo_ebafe938.png`
- Zero fabricated stock counts, zero fabricated ratings/reviews, zero private customer/order/cost data.

## How to Revert to v1 (If Needed)
In `server/db/storeEngine.ts`, replace `PUBLIC_CATALOGUE_PRODUCTS` with `SYNTHETIC_PRODUCTS` inside `initializeState(seed)`.
