export const HERO_IMAGE_PATH =
  '/src/assets/images/banner_home_fitness_pushup_1798569603685.webp';

export const BUNDLE_SHOWCASE_IMAGE_PATH =
  '/src/assets/images/real_mng_fitness_combo_1798566668748.webp';

export const SEASONAL_TERRACE_IMAGE_PATH =
  '/src/assets/images/banner_seasonal_terrace_1798569605509.webp';

export const SEASONAL_TERRACE_IMAGE_SM_PATH =
  '/src/assets/images/banner_seasonal_terrace_1798569605509_sm.webp';

export const SEASONAL_KITCHEN_IMAGE_PATH =
  '/src/assets/images/banner_hydration_kitchen_1798569605291.webp';

export const SEASONAL_KITCHEN_IMAGE_SM_PATH =
  '/src/assets/images/banner_hydration_kitchen_1798569605291_sm.webp';

export const ARTWORK_PHOTO_MAP: Record<string, string> = {
  'jump-rope': '/src/assets/images/prod_speed_jump_rope_1798566008407.webp',
  'cast-iron-skillet':
    '/src/assets/images/prod_cast_iron_skillet_1798566010045.webp',
};

export interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  secondaryCtaLabel: string;
  image: string;
  imageSm: string;
  imageAlt: string;
  targetCategory: 'All' | 'Fitness Accessories' | 'Sports Goods' | 'Home & Kitchen';
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'fitness-studio',
    eyebrow: 'MANOGYAM · Home Fitness Accessories (Demo Preview)',
    title: 'Everyday Strength & Conditioning Gear for Home.',
    subtitle:
      '14-in-1 foldable push up boards, adjustable hand grippers, resistance tubes, and starter combos inspired by manogyam.com.',
    ctaLabel: 'Shop Fitness',
    secondaryCtaLabel: 'Explore All Gear',
    image: '/src/assets/images/banner_home_fitness_pushup_1798569603685.webp',
    imageSm: '/src/assets/images/banner_home_fitness_pushup_1798569603685_sm.webp',
    imageAlt:
      'Illustrative demo scene showing a foldable colour-coded push up board, adjustable hand gripper, and coiled resistance toning tubes on a wooden apartment floor',
    targetCategory: 'Fitness Accessories',
  },
  {
    id: 'sports-court',
    eyebrow: 'MANOGYAM · Resistance & Cardio Conditioning',
    title: 'Train Agility, Grip & Core Without Clutter.',
    subtitle:
      'Toning tube kits, speed skipping ropes, and core accessories with simulated routing from Sadopur (Dadri) and Malur (Bengaluru).',
    ctaLabel: 'Shop Sports',
    secondaryCtaLabel: 'How-to Guides',
    image: '/src/assets/images/banner_conditioning_cardio_1798569603928.webp',
    imageSm: '/src/assets/images/banner_conditioning_cardio_1798569603928_sm.webp',
    imageAlt:
      'Illustrative demo scene showing a speed skipping rope, braided resistance toning tubes with handles and door anchor, and a double-spring tummy trimmer on a studio floor',
    targetCategory: 'Sports Goods',
  },
  {
    id: 'home-kitchen',
    eyebrow: 'MANOGYAM · Hydration & Home Kitchen',
    title: 'Practical Hydration & Daily Kitchen Utilities.',
    subtitle:
      'Workout shaker bottles alongside Home & Kitchen preview items. Demo pricing, specs, and stock require owner verification before launch.',
    ctaLabel: 'Shop Home & Kitchen',
    secondaryCtaLabel: 'View Top Deals',
    image: '/src/assets/images/banner_hydration_kitchen_1798569605291.webp',
    imageSm: '/src/assets/images/banner_hydration_kitchen_1798569605291_sm.webp',
    imageAlt:
      'Illustrative demo scene showing a matte black flip-cap workout shaker bottle, glass spice jars with wood lids, and a cast iron skillet on a kitchen counter',
    targetCategory: 'Home & Kitchen',
  },
];

export const CATEGORY_TILES = [
  {
    id: 'fitness' as const,
    label: 'Fitness',
    caption: 'Push up boards & grippers',
    image: '/src/assets/images/real_mng_pushup_board_1798566668119.webp',
    alt: 'Illustrative demo studio photo of a foldable colour-coded push up board',
    category: 'Fitness Accessories' as const,
    search: '',
  },
  {
    id: 'sports' as const,
    label: 'Sports',
    caption: 'Toning tubes & jump ropes',
    image: '/src/assets/images/real_mng_resistance_tubes_1798566667399.webp',
    alt: 'Illustrative demo studio photo of a resistance band and toning tube kit',
    category: 'Sports Goods' as const,
    search: '',
  },
  {
    id: 'kitchen' as const,
    label: 'Home & Kitchen',
    caption: 'Shaker bottles & preview items',
    image: '/src/assets/images/real_mng_shaker_bottle_1798566668333.webp',
    alt: 'Illustrative demo studio photo of a workout shaker and gym bottle',
    category: 'Home & Kitchen' as const,
    search: '',
  },
  {
    id: 'bundles' as const,
    label: 'Bundles & Sets',
    caption: 'Home fitness combos',
    image: '/src/assets/images/real_mng_fitness_combo_1798566668748.webp',
    alt: 'Illustrative demo studio photo of a home fitness starter combo',
    category: 'All' as const,
    search: 'Combo',
  },
];
