import { ProductGuide, RetailUnitType } from '../types/store';

export interface StorefrontVariantOverride {
  demoSku: string;
  label: string;
  attribute: string;
  unitType: RetailUnitType;
  colorHex: string;
  colorLabel: string;
  weightDisplay: string;
}

export interface StorefrontProductOverride {
  displayName: string;
  image: string;
  shortDescription: string;
  description: string;
  sourceLabel: string;
  sourceUrl?: string;
  isIllustrativePhoto: boolean;
  isDemoPricing: boolean;
  hsnDisplay: string;
  warrantyDisplay: string;
  unitSummary: string;
  highlights: string[];
  specs: { label: string; value: string }[];
  variants: Record<string, StorefrontVariantOverride>;
  guide: ProductGuide;
}

/**
 * Complete end-to-end storefront projection keyed by backend product ID and variant ID.
 * Keeps DB IDs, SQL enum constraints, concurrency/RBAC tests, and backend SKU lookups intact
 * while ensuring every customer-facing name, photo, variant option, demo SKU, colour/finish,
 * description, specification, warranty, and how-to/care guide matches the actual product
 * shown to shoppers — with zero inherited claims from legacy seed items.
 */
export const STOREFRONT_PRODUCT_OVERRIDES: Record<string, StorefrontProductOverride> = {
  'prod-qf-dumbbell-set': {
    displayName: 'MANOGYAM Adjustable Hand Gripper & Strength Set',
    image: '/src/assets/images/real_mng_hand_gripper_1798566667544.webp',
    shortDescription:
      'Adjustable hand & forearm grip trainer aligned with the public manogyam.com range. Demo price, mock stock & unverified specs.',
    description:
      'Representative storefront listing aligned with adjustable and countable hand grippers on manogyam.com. Exact resistance range (10–40 kg or heavy-duty models), counter mechanism, spring material, grip finish, MRP, HSN, and warranty are awaiting verification against physical inventory.',
    sourceLabel: 'manogyam.com Public Catalogue Reference',
    sourceUrl: 'https://manogyam.com/TOP-PRODUCTS/collection/TdoyWwhQ',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Piece / Set (verify pack count)',
    highlights: [
      'Compact hand & forearm grip trainer referenced from manogyam.com',
      'Exact resistance range (kg/lbs), spring grade & counter spec — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
      'Verify included accessories and printed box leaflet before enabling live checkout',
    ],
    specs: [
      { label: 'Product Type', value: 'Adjustable Hand Gripper (Reference Item)' },
      { label: 'Resistance Range', value: 'Awaiting verification (10–40 kg ref.)' },
      { label: 'Counter Feature', value: 'Awaiting verification (varies by option)' },
      { label: 'Spring & Body Material', value: 'Awaiting verification' },
      { label: 'Dimensions / Weight', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 18%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-qf-db-5kg': {
        demoSku: 'DEMO-MNG-HG-STD',
        label: 'Standard Adjustable Gripper (1 Piece · Demo Option)',
        attribute: 'Standard Gripper',
        unitType: 'piece',
        colorHex: '#1F2326',
        colorLabel: 'Matte Black (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-qf-db-75kg': {
        demoSku: 'DEMO-MNG-HG-CNT',
        label: 'Countable Gripper Option (1 Piece · Awaiting Verification)',
        attribute: 'Countable Option',
        unitType: 'piece',
        colorHex: '#374151',
        colorLabel: 'Graphite Slate (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-qf-db-10kg': {
        demoSku: 'DEMO-MNG-HG-SET',
        label: 'Heavy-Duty / Pair Option (Set · Awaiting Verification)',
        attribute: 'Heavy-Duty / Pair',
        unitType: 'set',
        colorHex: '#15573E',
        colorLabel: 'Forest Green (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering basic grip adjustment, everyday use, care, and safety reminders for the MANOGYAM Adjustable Hand Gripper.',
      howToUseSteps: [
        'Start at a comfortable resistance setting and warm up wrists and fingers briefly.',
        'Place the handles squarely across your palm and fingers with even grip pressure.',
        'Squeeze smoothly and release slowly under control without snapping the spring back.',
        'Switch hands between sets and avoid training to sharp discomfort or joint pain.',
      ],
      assemblySteps: [
        'Unpack the hand gripper and confirm the adjustment dial and spring appear firmly seated.',
        'If your model includes a mechanical rep counter, confirm the reset button responds smoothly (verify feature on actual box).',
      ],
      careAndMaintenance: [
        'Wipe handles dry with a clean soft cloth after use to remove sweat.',
        'Keep the metal spring dry and store indoors away from damp environments.',
        'Avoid submerging the gripper or mechanical counter in water.',
      ],
      safetyNotes: [
        'Demo reference only — follow the printed instructions and resistance ratings supplied with the physical product.',
        'Check the spring and adjustment knob for looseness or cracks before each session.',
        'Keep fingers clear of the coil spring pinch zone while squeezing or adjusting resistance.',
      ],
      faqs: [
        {
          question: 'Is the resistance range verified for each option?',
          answer:
            'Not yet — exact kg/lbs ratings, spring steel grade, and whether a rep counter is included are awaiting verification against physical stock before launch.',
        },
        {
          question: 'Are the prices and stock numbers shown live?',
          answer:
            'No. This private preview displays mock stock counts and demo pricing solely for testing browsing, variant selection, and checkout flows.',
        },
      ],
      videoTitle: 'Adjustable Hand Gripper Setup & Form (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-qf-cork-yogamat': {
    displayName: 'MANOGYAM 14-in-1 Foldable Push Up Board',
    image: '/src/assets/images/real_mng_pushup_board_1798566668119.webp',
    shortDescription:
      'Foldable colour-coded push up board with detachable handles inspired by manogyam.com. Demo price, mock stock & unverified specs.',
    description:
      'Representative storefront listing aligned with the 14-in-1 Foldable Push Up Board featured on manogyam.com. Final board dimensions, material grade, handle grip material, load capacity, anti-slip pad count, exact colour-zone guide, MRP, HSN, and warranty are awaiting verification against the physical product.',
    sourceLabel: 'manogyam.com Public Catalogue Reference',
    sourceUrl: 'https://manogyam.com/TOP-PRODUCTS/collection/TdoyWwhQ',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Foldable Board + Handles Set (verify box contents)',
    highlights: [
      'Foldable push up board concept aligned with the public manogyam.com listing',
      'Detachable grip handles fit into colour-coded training slots (verify exact count on box)',
      'Board material, dimensions, weight limit & anti-slip pads — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: '14-in-1 Foldable Push Up Board (Reference Item)' },
      { label: 'Board Dimensions', value: 'Awaiting verification' },
      { label: 'Board & Handle Material', value: 'Awaiting verification' },
      { label: 'Load Capacity', value: 'Awaiting verification' },
      { label: 'Anti-Slip Base Pads', value: 'Awaiting verification (verify count in box)' },
      { label: 'Box Contents', value: '1 Foldable Board + 2 Detachable Handles (verify extras)' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 12%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-qf-ym-5mm': {
        demoSku: 'DEMO-MNG-PUB-14',
        label: '14-in-1 Foldable Board + 2 Handles (1 Set)',
        attribute: 'Board + Handles',
        unitType: 'set',
        colorHex: '#1F2326',
        colorLabel: 'Colour-Coded Board (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-qf-ym-6mm-kit': {
        demoSku: 'DEMO-MNG-PUB-CMB',
        label: 'Push Up Board + Accessory Option (Awaiting Verification)',
        attribute: 'Board Combo Option',
        unitType: 'set',
        colorHex: '#15573E',
        colorLabel: 'Multi-Zone Finish (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering unfolding, handle placement, floor setup, care, and safety reminders for the MANOGYAM 14-in-1 Foldable Push Up Board.',
      howToUseSteps: [
        'Place the unfolded push up board flat on a clean, dry, level floor surface.',
        'Insert both detachable handles fully into matching colour-coded slot pairs according to the printed board chart.',
        'Test handle stability gently with light weight before performing full push ups.',
        'Keep your core braced and wrists neutral while lowering and pressing with controlled form.',
      ],
      assemblySteps: [
        'Unfold the board until both halves lie completely flat with the center hinge aligned.',
        'Attach anti-slip pads underneath if supplied unattached in the box (verify pack contents).',
        'Seat both handles firmly into your chosen left/right slot positions until flush.',
      ],
      careAndMaintenance: [
        'Wipe the board and handle grips with a dry or lightly damp cloth after workouts.',
        'Let moisture dry completely before folding the board and storing indoors.',
        'Store away from direct harsh sunlight, heat sources, and heavy stacked objects.',
      ],
      safetyNotes: [
        'Demo reference only — confirm load capacity, slot instructions, and handle locking on the physical product leaflet.',
        'Never use the board on slippery wet tiles, loose rugs, or uneven surfaces.',
        'Inspect handles, slot sockets, and hinge alignment before every workout and stop use if cracked or unstable.',
      ],
      faqs: [
        {
          question: 'Are exact board dimensions and weight limit confirmed?',
          answer:
            'No — board dimensions, material grade, anti-slip pad count, and rated load limit are awaiting verification against physical inventory before live launch.',
        },
        {
          question: 'What comes in the Board Combo Option?',
          answer:
            'The second option is a demo placeholder for a bundled accessory pack (such as a gripper, rope, or toning tube). Exact included items are awaiting verification.',
        },
      ],
      videoTitle: '14-in-1 Push Up Board Setup & Handle Slots (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-qf-badminton-kit': {
    displayName: 'MANOGYAM Resistance Band & Toning Tube Kit',
    image: '/src/assets/images/real_mng_resistance_tubes_1798566667399.webp',
    shortDescription:
      'Resistance toning tubes & home pull-rope kit aligned with manogyam.com. Demo price, mock stock & unverified specs.',
    description:
      'Representative storefront listing aligned with MANOGYAM double toning tubes and multi-piece resistance band / pull rope sets on manogyam.com. Exact tube count, resistance levels, handle foam/clip material, door anchor inclusion, MRP, HSN, and warranty are awaiting verification.',
    sourceLabel: 'manogyam.com Public Catalogue Reference',
    sourceUrl: 'https://manogyam.com/collection/8RLkJqM4',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Single Tube / Multi-Piece Kit (verify contents)',
    highlights: [
      'Home resistance & toning tube kit referenced from manogyam.com',
      'Options distinguish single double-toning tube vs multi-piece kit placeholder',
      'Exact resistance ratings (lbs/kg), door anchor & ankle strap contents — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: 'Resistance Band & Toning Tube Kit (Reference Item)' },
      { label: 'Tube Material', value: 'Awaiting verification' },
      { label: 'Resistance Ratings', value: 'Awaiting verification' },
      { label: 'Handle & Clip Hardware', value: 'Awaiting verification' },
      { label: 'Included Accessories', value: 'Awaiting verification (verify anchor/straps/pouch)' },
      { label: 'Tube Length', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 12%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-qf-bd-single': {
        demoSku: 'DEMO-MNG-RT-DBL',
        label: 'Double Toning Tube (1 Piece · Demo Option)',
        attribute: 'Double Tube',
        unitType: 'piece',
        colorHex: '#15573E',
        colorLabel: 'Standard Finish (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-qf-bd-duo': {
        demoSku: 'DEMO-MNG-RT-11P',
        label: 'Multi-Piece Resistance Kit (11-Pc Ref. · Verify Contents)',
        attribute: 'Multi-Piece Kit',
        unitType: 'set',
        colorHex: '#1F2326',
        colorLabel: 'Assorted Bands (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering pre-use inspection, basic setup, care, and safety reminders for MANOGYAM Resistance Bands & Toning Tubes.',
      howToUseSteps: [
        'Inspect each tube, clip, handle, and anchor strap for nicks, fading, or tears before stretching.',
        'Stand firmly on the center of the tube or attach only to a solid, closed anchor point if included.',
        'Move smoothly through each repetition and return slowly under control without letting tubes snap back.',
      ],
      assemblySteps: [
        'Unpack the tube(s) and check all included handles, clips, or door anchors against the physical box list.',
        'When attaching clips (on multi-piece kits), verify each clip gate closes fully before applying tension.',
      ],
      careAndMaintenance: [
        'Wipe tubes and grips with a soft damp cloth and mild soap; avoid harsh solvents or oils.',
        'Air-dry thoroughly away from direct sunlight before storing.',
        'Store coiled loosely in a cool, dry place away from sharp edges and excessive heat.',
      ],
      safetyNotes: [
        'Demo reference only — confirm resistance ratings and anchor instructions on the physical packaging.',
        'Never stretch resistance tubes toward your face or eyes, and avoid sharp rough surfaces that can abrade tubing.',
        'Stop using any band or tube immediately if cracks, thinning, or fraying appear.',
      ],
      faqs: [
        {
          question: 'Are door anchors and ankle straps definitely included?',
          answer:
            'Not verified yet — exact contents for both the Double Tube and Multi-Piece Kit options are awaiting verification against physical inventory.',
        },
        {
          question: 'What are the exact resistance weights in kg or lbs?',
          answer:
            'Exact resistance ratings per colour/band are awaiting verification and will be published once confirmed from the manufacturer sheet.',
        },
      ],
      videoTitle: 'Toning Tube Inspection & Safe Setup (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-mng-thermosteel-flask': {
    displayName: 'MANOGYAM Typhoon Shaker & Gym Bottle',
    image: '/src/assets/images/real_mng_shaker_bottle_1798566668333.webp',
    shortDescription:
      'Workout shaker & gym hydration bottle aligned with manogyam.com. Demo price, mock stock & unverified specs.',
    description:
      'Representative storefront listing aligned with MANOGYAM Typhoon Shaker Bottles (500 ml / 750 ml) and gym bottles listed on manogyam.com. Exact bottle capacity, BPA-free certification, lid/mixing ball details, temperature rating, MRP, HSN, and warranty are awaiting verification.',
    sourceLabel: 'manogyam.com Public Catalogue Reference',
    sourceUrl: 'https://manogyam.com/collection/8RLkJqM4',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Single Shaker / Twin Set (verify capacity)',
    highlights: [
      'Everyday workout shaker & gym bottle concept referenced from manogyam.com',
      'Exact capacity (500 ml / 750 ml), mixer mesh/ball & compartment count — awaiting verification',
      'BPA-free declaration, dishwasher suitability & leak-proof rating — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: 'Workout Shaker & Gym Bottle (Reference Item)' },
      { label: 'Capacity', value: 'Awaiting verification (500 ml / 750 ml ref.)' },
      { label: 'Bottle Material', value: 'Awaiting verification' },
      { label: 'Mixer Attachment', value: 'Awaiting verification (mesh / whisk ball)' },
      { label: 'Temperature Suitability', value: 'Awaiting verification' },
      { label: 'Dimensions / Weight', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 18%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-mng-fl-750': {
        demoSku: 'DEMO-MNG-SHK-SGL',
        label: 'Single Shaker Bottle (500 ml / 750 ml Ref. · Verify)',
        attribute: 'Single Shaker',
        unitType: 'piece',
        colorHex: '#181A1C',
        colorLabel: 'Matte Black (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-mng-fl-duo': {
        demoSku: 'DEMO-MNG-SHK-SET',
        label: 'Twin Hydration Set Option (Awaiting Verification)',
        attribute: 'Twin Set Option',
        unitType: 'set',
        colorHex: '#2C3034',
        colorLabel: 'Graphite Slate (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering first wash, mixing, lid closure, care, and safety reminders for the MANOGYAM Typhoon Shaker & Gym Bottle.',
      howToUseSteps: [
        'Pour liquid in first before adding drink powder to help reduce clumping at the base.',
        'Insert the mixer mesh or ball if included with your model and secure the lid firmly.',
        'Close the flip cap until seated cleanly, hold the cap shut with a thumb, and shake gently.',
      ],
      assemblySteps: [
        'Wash the bottle body, lid, cap, and any mixer insert with mild soapy water before first use.',
        'Check that the lid threads align smoothly and any seal ring sits flat before filling.',
      ],
      careAndMaintenance: [
        'Rinse soon after protein or flavoured drinks and hand-wash with mild dish soap.',
        'Allow all parts to air-dry completely with the cap open between uses.',
        'Avoid harsh abrasive scrubbers that may scratch interior walls or printed markings.',
      ],
      safetyNotes: [
        'Demo reference only — follow the care label and temperature limits printed on the physical bottle.',
        'Do not use with hot or carbonated liquids unless the physical product explicitly rates them safe.',
        'Keep flip caps securely snapped before placing inside gym bags.',
      ],
      faqs: [
        {
          question: 'Is this shaker insulated for hot beverages?',
          answer:
            'Awaiting verification — treat this Typhoon Shaker & Gym Bottle as a standard workout hydration bottle until temperature ratings on physical stock are confirmed.',
        },
        {
          question: 'Is the bottle dishwasher safe?',
          answer:
            'Awaiting verification — hand-washing is recommended until manufacturer care markings on physical stock are confirmed.',
        },
      ],
      videoTitle: 'Shaker Bottle Wash & Seal Check (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-mng-spice-jars': {
    displayName: 'MANOGYAM Borosilicate Spice Jar Set (Preview Item)',
    image: '/src/assets/images/prod_kitchen_containers_1798403934950.webp',
    shortDescription:
      'Home & Kitchen preview placeholder — verify assortment inclusion, specs, capacity, price & stock before launch.',
    description:
      'Illustrative Home & Kitchen preview entry retained for category layout testing. Confirm whether this exact jar set is stocked in the live MANOGYAM assortment (alongside public kitchen utilities such as electric kettles, portable blenders, and steamers) and verify glass thickness, gasket material, capacities, MRP, HSN, and warranty before publishing.',
    sourceLabel: 'Preview Home & Kitchen Item (Pending Confirmation)',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: '4-Jar / 6-Jar Set (Preview Placeholder)',
    highlights: [
      'Home & Kitchen category layout placeholder — confirm live SKU availability first',
      'Glass grade, thickness, lid material & gasket seal spec — awaiting verification',
      'Exact jar capacity (ml), dishwasher safety & transit packaging — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: 'Glass Spice Jar Set (Preview Placeholder)' },
      { label: 'Assortment Status', value: 'Awaiting owner confirmation' },
      { label: 'Glass & Lid Material', value: 'Awaiting verification' },
      { label: 'Jar Capacity', value: 'Awaiting verification' },
      { label: 'Dishwasher / Microwave Use', value: 'Awaiting verification' },
      { label: 'Dimensions / Weight', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 18%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-mng-jar-4x500': {
        demoSku: 'DEMO-MNG-JAR-04',
        label: '4-Piece Jar Set (Demo Option · Capacity Pending)',
        attribute: '4-Jar Set',
        unitType: 'set',
        colorHex: '#C69F6B',
        colorLabel: 'Clear Glass / Wood Lid (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-mng-jar-6x850': {
        demoSku: 'DEMO-MNG-JAR-06',
        label: '6-Piece Jar Set (Demo Option · Capacity Pending)',
        attribute: '6-Jar Set',
        unitType: 'set',
        colorHex: '#B68A52',
        colorLabel: 'Clear Glass / Wood Lid (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering basic unpacking, dry pantry storage, and glass care reminders for the Home & Kitchen Spice Jar preview item.',
      howToUseSteps: [
        'Ensure jars and dry pantry contents are fully dry before sealing the lids.',
        'Seat lids evenly on the jar rim without forcing.',
        'Store in a cool, dry cabinet away from direct stove heat.',
      ],
      assemblySteps: [
        'Unpack jars carefully and inspect rims for any shipping chips before use.',
        'Wash glass bodies gently in mild soapy water and dry completely; wipe wood/bamboo lids with a damp cloth only.',
      ],
      careAndMaintenance: [
        'Avoid soaking natural wood/bamboo lids in water.',
        'Rinse and dry lid gaskets periodically so dry spice dust does not hinder closure.',
      ],
      safetyNotes: [
        'Demo reference only — confirm dishwasher, oven, and microwave suitability on actual packaging.',
        'Handle glassware with care and discontinue use if cracked or chipped.',
        'Keep non-glass lids away from open flames, ovens, and microwaves.',
      ],
      faqs: [
        {
          question: 'Is this jar set currently part of the live MANOGYAM catalogue?',
          answer:
            'Awaiting confirmation — this entry is a preview placeholder for Home & Kitchen layout testing alongside MANOGYAM kitchen utilities.',
        },
        {
          question: 'Are capacities and glass thickness verified?',
          answer:
            'No. Exact capacities, glass grade, and airtight specifications are awaiting verification before public launch.',
        },
      ],
      videoTitle: 'Glass Jar Care & Pantry Prep (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-mng-home-wellness-bundle': {
    displayName: 'MANOGYAM Home Fitness Starter Combo',
    image: '/src/assets/images/real_mng_fitness_combo_1798566668748.webp',
    shortDescription:
      'Bundled home workout combo concept aligned with manogyam.com combos. Demo price, mock stock & contents awaiting verification.',
    description:
      'Representative storefront combo aligned with MANOGYAM public fitness combos (such as Push Up Board + Hand Gripper + Skipping Rope, or Push Up Board + Toning Tube). Exact bundle items, savings vs individual MRP, shipping weight, HSN split, and warranty are awaiting verification against physical stock.',
    sourceLabel: 'manogyam.com Public Catalogue Reference',
    sourceUrl: 'https://manogyam.com/TOP-PRODUCTS/collection/TdoyWwhQ',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Multi-Item Combo Set (verify exact items)',
    highlights: [
      'Home fitness combo format aligned with public manogyam.com starter sets',
      'Exact included items (e.g. board + gripper + rope vs toning tube) — awaiting verification',
      'Bundle savings, combined GST/HSN split & dispatch weight — awaiting verification',
      'Demo price & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: 'Home Fitness Starter Combo (Reference Item)' },
      { label: 'Combo Contents', value: 'Awaiting verification (board / gripper / rope / tube ref.)' },
      { label: 'Individual MRP Savings', value: 'Awaiting verification' },
      { label: 'Dispatch Weight', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 18%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-mng-bnd-std': {
        demoSku: 'DEMO-MNG-CMB-01',
        label: 'Starter Combo Option (Verify Included Items · 1 Set)',
        attribute: 'Starter Combo',
        unitType: 'set',
        colorHex: '#0F5132',
        colorLabel: 'Standard Combo (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering basic unpacking, setup, and care reminders for the MANOGYAM Home Fitness Starter Combo.',
      howToUseSteps: [
        'Verify each component in the box matches your final confirmed combo packing slip.',
        'Set up the push up board on a flat, non-slip surface and check handle stability before pressing.',
        'Use grip trainers and skipping ropes / toning tubes with controlled form and clear floor space.',
      ],
      assemblySteps: [
        'Unpack all combo items together and inspect hinges, handles, springs, and rope stoppers before first use.',
        'Retain each individual item manual or printed care insert shipped inside the box.',
      ],
      careAndMaintenance: [
        'Wipe plastic, rubber, and metal contact areas dry after workouts.',
        'Coil skipping ropes or toning tubes loosely rather than folding sharply.',
        'Store the full combo indoors away from excess moisture and direct sunlight.',
      ],
      safetyNotes: [
        'Demo reference only — follow the printed instructions and limits supplied with each physical item in the combo.',
        'Check clear overhead and surrounding space before skipping or stretching resistance gear.',
        'Stop using any component immediately if damaged, loose, or cracked.',
      ],
      faqs: [
        {
          question: 'Which exact products are included in this combo?',
          answer:
            'Awaiting verification. Public manogyam.com listings include Push Up Board + Hand Gripper + Skipping Rope and Push Up Board + Toning Tube sets; final SKU contents must be confirmed before launch.',
        },
        {
          question: 'Are the demo price and discount verified savings?',
          answer:
            'No — all pricing, discount percentages, and stock counts in this private preview are demo placeholders only.',
        },
      ],
      videoTitle: 'Home Fitness Combo Overview & Care (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-qf-speed-rope': {
    displayName: 'MANOGYAM Pro-Speed Adjustable Skipping Rope',
    image: '/src/assets/images/prod_speed_jump_rope_1798566008407.webp',
    shortDescription:
      'Adjustable speed / pencil skipping rope aligned with manogyam.com. Demo price, mock stock & unverified specs.',
    description:
      'Representative storefront listing aligned with MANOGYAM Speed / Pencil Skipping Ropes (e.g. ~280 cm adjustable lengths) on manogyam.com. Exact rope length, cable material, handle grip material, bearing type, colour availability, MRP, HSN, and warranty are awaiting verification.',
    sourceLabel: 'manogyam.com Public Catalogue Reference',
    sourceUrl: 'https://manogyam.com/TOP-PRODUCTS/collection/TdoyWwhQ',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Single Adjustable Rope (verify box contents)',
    highlights: [
      'Lightweight speed / cardio skipping rope concept aligned with manogyam.com',
      'Exact rope length (~280 cm ref.), cord/cable material & bearing type — awaiting verification',
      'Extra weights, spare cable or pouch inclusions — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: 'Adjustable Skipping Rope (Reference Item)' },
      { label: 'Rope Length', value: 'Awaiting verification (~280 cm ref.)' },
      { label: 'Cord / Cable Material', value: 'Awaiting verification' },
      { label: 'Handle Material', value: 'Awaiting verification' },
      { label: 'Included Accessories', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 12%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-qf-jr-std': {
        demoSku: 'DEMO-MNG-SPR-BLK',
        label: 'Adjustable Skipping Rope — Black (Demo Option)',
        attribute: 'Black Rope',
        unitType: 'piece',
        colorHex: '#181A1C',
        colorLabel: 'Matte Black (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-qf-jr-emr': {
        demoSku: 'DEMO-MNG-SPR-GRN',
        label: 'Adjustable Skipping Rope — Green (Demo Option)',
        attribute: 'Green Rope',
        unitType: 'piece',
        colorHex: '#0F5132',
        colorLabel: 'Forest Green (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering length adjustment, basic skipping technique, care, and safety reminders for the MANOGYAM Adjustable Skipping Rope.',
      howToUseSteps: [
        'Stand on the center of the rope with one foot and size handle height comfortably according to your height.',
        'Keep elbows relaxed close to your torso and rotate primarily from your wrists.',
        'Jump on smooth indoor or cushioned flooring to reduce premature rope wear.',
      ],
      assemblySteps: [
        'Adjust length stoppers inside or at the handle tip and confirm they are secured firmly before jumping (verify adjustment mechanism on physical unit).',
        'Do not cut excess rope permanently until you have tested the fit comfortably.',
      ],
      careAndMaintenance: [
        'Wipe handles dry after workouts and keep any bearing assemblies away from water.',
        'Coil the rope in loose loops rather than tight folds to avoid kinks.',
        'Inspect the rope surface periodically for abrasion or cracks.',
      ],
      safetyNotes: [
        'Demo reference only — follow the printed instructions supplied with the physical skipping rope.',
        'Confirm length stoppers and end-caps are tightened before swinging.',
        'Ensure clear overhead and surrounding space away from bystanders and fragile objects.',
      ],
      faqs: [
        {
          question: 'Does this rope include removable handle weights or a spare cable?',
          answer:
            'Not verified — extra weights, spare cables, and travel pouches are awaiting verification against the physical MANOGYAM SKU before launch.',
        },
        {
          question: 'Are Black and Green colour variants definitely in stock?',
          answer:
            'Both colour options and their stock counts are demo placeholders awaiting verification from warehouse inventory.',
        },
      ],
      videoTitle: 'Skipping Rope Sizing & Care (Demo Slot)',
      isDemoGuide: true,
    },
  },

  'prod-mng-cast-iron-skillet': {
    displayName: 'MANOGYAM Pre-Seasoned Cast Iron Skillet (Preview Item)',
    image: '/src/assets/images/prod_cast_iron_skillet_1798566010045.webp',
    shortDescription:
      'Home & Kitchen preview placeholder — verify assortment inclusion, dimensions, seasoning, price & stock before launch.',
    description:
      'Illustrative Home & Kitchen preview entry retained for category layout testing. Confirm whether this exact cast iron skillet is stocked in the live MANOGYAM assortment and verify diameter, base thickness, seasoning oil, cooktop/oven compatibility, handle sleeve inclusion, MRP, HSN, and warranty before publishing.',
    sourceLabel: 'Preview Home & Kitchen Item (Pending Confirmation)',
    isIllustrativePhoto: true,
    isDemoPricing: true,
    hsnDisplay: 'Awaiting verification',
    warrantyDisplay: 'Awaiting verification',
    unitSummary: 'Single Skillet (Preview Placeholder)',
    highlights: [
      'Home & Kitchen category layout placeholder — confirm live SKU availability first',
      'Diameter, base thickness, weight & seasoning details — awaiting verification',
      'Cooktop/oven rating & silicone sleeve inclusion — awaiting verification',
      'Demo price, GST slab & mock hub stock shown for private preview testing only',
    ],
    specs: [
      { label: 'Product Type', value: 'Cast Iron Skillet (Preview Placeholder)' },
      { label: 'Assortment Status', value: 'Awaiting owner confirmation' },
      { label: 'Diameter & Thickness', value: 'Awaiting verification' },
      { label: 'Seasoning & Finish', value: 'Awaiting verification' },
      { label: 'Cooktop / Oven Rating', value: 'Awaiting verification' },
      { label: 'Included Accessories', value: 'Awaiting verification' },
      { label: 'HSN / GST Slab', value: 'Awaiting verification (demo calc uses 12%)' },
      { label: 'Warranty', value: 'Awaiting verification' },
      { label: 'Country of Origin', value: 'Awaiting verification' },
    ],
    variants: {
      'var-mng-sk-26': {
        demoSku: 'DEMO-MNG-SKL-MD',
        label: 'Medium Size Option (Demo · Verify cm)',
        attribute: 'Medium Option',
        unitType: 'piece',
        colorHex: '#202224',
        colorLabel: 'Matte Cast Iron (Demo)',
        weightDisplay: 'Awaiting verification',
      },
      'var-mng-sk-30': {
        demoSku: 'DEMO-MNG-SKL-LG',
        label: 'Large Size Option (Demo · Verify cm)',
        attribute: 'Large Option',
        unitType: 'piece',
        colorHex: '#181A1C',
        colorLabel: 'Matte Cast Iron (Demo)',
        weightDisplay: 'Awaiting verification',
      },
    },
    guide: {
      summary:
        'Demo reference guide covering basic care, drying, and heat-safety reminders for the Home & Kitchen Cast Iron Skillet preview item.',
      howToUseSteps: [
        'Preheat gradually over low-to-medium heat before adding cooking oil and food.',
        'Use a thick dry pot holder or heat-resistant glove whenever handling the skillet.',
      ],
      assemblySteps: [
        'Rinse briefly in warm water, dry completely with a clean cloth, and apply a thin coat of cooking oil before first use.',
      ],
      careAndMaintenance: [
        'Allow the skillet to cool before washing with warm water and a soft brush.',
        'Dry immediately and lightly oil the surface to help protect against moisture rust.',
        'Avoid soaking overnight or running cast iron through a dishwasher.',
      ],
      safetyNotes: [
        'Demo reference only — confirm exact cooktop, oven, and temperature limits on physical packaging.',
        'Metal handles get hot during cooking; always protect hands with a dry heat-resistant mitt.',
        'Lift rather than drag heavy cookware across glass induction or ceramic cooktops.',
      ],
      faqs: [
        {
          question: 'Is this skillet confirmed as part of the live MANOGYAM store?',
          answer:
            'Awaiting confirmation — this entry is retained solely as a Home & Kitchen preview placeholder during private design review.',
        },
        {
          question: 'Are exact sizes, seasoning oil, and oven limits verified?',
          answer:
            'No. All physical specifications, temperature ratings, and warranties are awaiting verification before public launch.',
        },
      ],
      videoTitle: 'Cast Iron Basic Care & Drying (Demo Slot)',
      isDemoGuide: true,
    },
  },
};
