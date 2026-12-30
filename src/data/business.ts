import { WarehouseId } from '../types/store';

export type InfoPageId =
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'shipping'
  | 'returns';

export const BUSINESS_INFO = {
  brandName: 'MANOGYAM',
  legalName: 'Manogyam E-Commerce Private Limited',
  supportPhone: '+91 8512828888',
  supportPhoneHref: 'tel:+918512828888',
  supportEmail: 'info@manogyam.com',
  supportEmailHref: 'mailto:info@manogyam.com',
  whatsappStatus: 'Setup pending',
  websiteUrl: 'https://manogyam.com',
  topProductsUrl: 'https://manogyam.com/TOP-PRODUCTS/collection/TdoyWwhQ',
  collectionUrl: 'https://manogyam.com/collection/8RLkJqM4',
  supportHours: 'Monday to Saturday (order processing days; confirm hours before launch)',
};

export interface WarehouseHubInfo {
  id: WarehouseId;
  shortName: string;
  regionLabel: string;
  displayLabel: string;
  address: string;
  pinCode: string;
  phone: string;
  phoneHref: string;
  coverage: string;
}

export const WAREHOUSE_HUBS: Record<WarehouseId, WarehouseHubInfo> = {
  noida: {
    id: 'noida',
    shortName: 'Dadri / UP',
    regionLabel: 'North & East Hub',
    displayLabel: 'UP Hub — Sadopur, Dadri (203207)',
    address:
      'Ground Floor, Khata 00183, Khasra 562m, Village Sadopur, JHS Deri Machha, Dadri, Near Badalpur PS, Next to Vertex Hyundai, Gautambuddha Nagar, UP 203207',
    pinCode: '203207',
    phone: '+91 9780408888',
    phoneHref: 'tel:+919780408888',
    coverage: 'North, Central & East India dispatch',
  },
  bangalore: {
    id: 'bangalore',
    shortName: 'Malur / Bengaluru',
    regionLabel: 'South & West Hub',
    displayLabel: 'Bengaluru Hub — Malur, Kolar (563130)',
    address:
      'Dock 3, South Part of Plot 251, Malur Industrial Area Phase 3, Kasaba Hobli, Kolar, Bengaluru 563130, Karnataka',
    pinCode: '563130',
    phone: '+91 9780048888',
    phoneHref: 'tel:+919780048888',
    coverage: 'South & West India dispatch',
  },
};

export const WAREHOUSE_HUB_LIST: WarehouseHubInfo[] = [
  WAREHOUSE_HUBS.noida,
  WAREHOUSE_HUBS.bangalore,
];

export interface PublicCatalogExtraItem {
  id: string;
  name: string;
  category: string;
  note: string;
  sourceUrl: string;
  image?: string;
  imageAlt?: string;
}

/**
 * Additional real accessories referenced from public manogyam.com collections
 * shown as catalogue reference cards without inventing prices, stock, or specs.
 */
export const PUBLIC_CATALOG_EXTRAS: PublicCatalogExtraItem[] = [
  {
    id: 'extra-tummy-trimmer',
    name: 'Double-Spring Tummy Trimmer & Core Twister',
    category: 'Fitness Accessories',
    note: 'Listed in public manogyam.com catalogue. Verify SKU variants, MRP, stock, and specifications before enabling checkout.',
    sourceUrl: BUSINESS_INFO.topProductsUrl,
    image: '/src/assets/images/real_mng_tummy_trimmer_1798566669444.webp',
    imageAlt:
      'Illustrative demo studio photo of a double-spring tummy trimmer and core twister',
  },
  {
    id: 'extra-pushup-bars',
    name: 'Push Up Bars / Stands',
    category: 'Fitness Accessories',
    note: 'Public manogyam.com reference item — awaiting verified price, finish options, and box contents.',
    sourceUrl: BUSINESS_INFO.collectionUrl,
  },
  {
    id: 'extra-ab-roller',
    name: 'Ab Roller Wheel',
    category: 'Fitness Accessories',
    note: 'Public manogyam.com reference item — awaiting verified dimensions, grip specs, and live stock.',
    sourceUrl: BUSINESS_INFO.topProductsUrl,
  },
  {
    id: 'extra-finger-exerciser',
    name: 'Finger Exercisers & Grip Trainers',
    category: 'Fitness Accessories',
    note: 'Public manogyam.com reference item — awaiting verified resistance levels and retail pack counts.',
    sourceUrl: BUSINESS_INFO.collectionUrl,
  },
  {
    id: 'extra-gallon-bottle',
    name: '1.5L+ Gym Gallon Bottles',
    category: 'Hydration & Kitchen',
    note: 'Public manogyam.com reference item — awaiting verified capacity variants, material spec, and MRP.',
    sourceUrl: BUSINESS_INFO.collectionUrl,
  },
  {
    id: 'extra-kitchen-utilities',
    name: 'Electric Kettles, Portable Blenders & Steamers',
    category: 'Home & Kitchen',
    note: 'Public manogyam.com reference range — awaiting model specs, warranty confirmation, and BIS compliance notes.',
    sourceUrl: BUSINESS_INFO.collectionUrl,
  },
];

export const POLICY_DRAFT_BANNER =
  'Draft for owner review — compiled from public manogyam.com pages and owner-provided warehouse/contact details. Legal review and final sign-off are required before publishing this storefront live.';

export const INFO_PAGE_NAV: Array<{ id: InfoPageId; label: string }> = [
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
  { id: 'shipping', label: 'Shipping' },
  { id: 'returns', label: 'Returns' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'terms', label: 'Terms' },
];
