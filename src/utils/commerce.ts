import { PinCheckResult, WarehouseId, WarehouseStock } from '../types/store';

export const FREE_SHIPPING_THRESHOLD = 999;
export const STANDARD_SHIPPING_FEE = 79;

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatINRWithPaise(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getDiscountPercent(mrp: number, sellingPrice: number): number {
  if (mrp <= 0 || sellingPrice >= mrp) return 0;
  return Math.round(((mrp - sellingPrice) / mrp) * 100);
}

export function computeGstBreakdown(inclusiveAmount: number, gstRate: number) {
  const basePrice = inclusiveAmount / (1 + gstRate / 100);
  const gstAmount = inclusiveAmount - basePrice;
  return {
    basePrice,
    gstAmount,
    cgst: gstAmount / 2,
    sgst: gstAmount / 2,
    igst: gstAmount,
  };
}

export function getAvailableStock(stock: WarehouseStock, hub?: WarehouseId): number {
  const noidaAvail = Math.max(0, stock.noida - stock.reservedNoida);
  const blrAvail = Math.max(0, stock.bangalore - stock.reservedBangalore);
  if (hub === 'noida') return noidaAvail;
  if (hub === 'bangalore') return blrAvail;
  return noidaAvail + blrAvail;
}

export function getWarehouseLabel(hub: WarehouseId): string {
  return hub === 'noida'
    ? 'UP Hub — Sadopur, Dadri (203207)'
    : 'Bengaluru Hub — Malur, Kolar (563130)';
}

export function getWarehouseShortName(hub: WarehouseId): string {
  return hub === 'noida' ? 'Dadri / UP' : 'Malur / Bengaluru';
}

interface PinRegionInfo {
  city: string;
  state: string;
  zone: PinCheckResult['zone'];
  preferredHub: WarehouseId;
  baseDaysMin: number;
  baseDaysMax: number;
  codEligible: boolean;
}

const KNOWN_PINS: Record<string, PinRegionInfo> = {
  '203207': {
    city: 'Dadri / Gautambuddha Nagar',
    state: 'Uttar Pradesh',
    zone: 'North & Central',
    preferredHub: 'noida',
    baseDaysMin: 1,
    baseDaysMax: 2,
    codEligible: true,
  },
  '201301': {
    city: 'Noida',
    state: 'Uttar Pradesh',
    zone: 'North & Central',
    preferredHub: 'noida',
    baseDaysMin: 1,
    baseDaysMax: 2,
    codEligible: true,
  },
  '563130': {
    city: 'Malur / Kolar',
    state: 'Karnataka',
    zone: 'South',
    preferredHub: 'bangalore',
    baseDaysMin: 1,
    baseDaysMax: 2,
    codEligible: true,
  },
  '110001': {
    city: 'New Delhi',
    state: 'Delhi',
    zone: 'North & Central',
    preferredHub: 'noida',
    baseDaysMin: 1,
    baseDaysMax: 2,
    codEligible: true,
  },
  '122001': {
    city: 'Gurugram',
    state: 'Haryana',
    zone: 'North & Central',
    preferredHub: 'noida',
    baseDaysMin: 1,
    baseDaysMax: 2,
    codEligible: true,
  },
  '560001': {
    city: 'Bengaluru',
    state: 'Karnataka',
    zone: 'South',
    preferredHub: 'bangalore',
    baseDaysMin: 1,
    baseDaysMax: 2,
    codEligible: true,
  },
  '400001': {
    city: 'Mumbai',
    state: 'Maharashtra',
    zone: 'West',
    preferredHub: 'bangalore',
    baseDaysMin: 2,
    baseDaysMax: 4,
    codEligible: true,
  },
  '500001': {
    city: 'Hyderabad',
    state: 'Telangana',
    zone: 'South',
    preferredHub: 'bangalore',
    baseDaysMin: 2,
    baseDaysMax: 3,
    codEligible: true,
  },
  '600001': {
    city: 'Chennai',
    state: 'Tamil Nadu',
    zone: 'South',
    preferredHub: 'bangalore',
    baseDaysMin: 2,
    baseDaysMax: 3,
    codEligible: true,
  },
  '700001': {
    city: 'Kolkata',
    state: 'West Bengal',
    zone: 'East & Northeast',
    preferredHub: 'noida',
    baseDaysMin: 3,
    baseDaysMax: 5,
    codEligible: true,
  },
  '302001': {
    city: 'Jaipur',
    state: 'Rajasthan',
    zone: 'North & Central',
    preferredHub: 'noida',
    baseDaysMin: 2,
    baseDaysMax: 3,
    codEligible: true,
  },
  '411001': {
    city: 'Pune',
    state: 'Maharashtra',
    zone: 'West',
    preferredHub: 'bangalore',
    baseDaysMin: 2,
    baseDaysMax: 4,
    codEligible: true,
  },
  '781001': {
    city: 'Guwahati',
    state: 'Assam',
    zone: 'East & Northeast',
    preferredHub: 'noida',
    baseDaysMin: 4,
    baseDaysMax: 6,
    codEligible: false,
  },
};

function resolveRegionFromPrefix(pin: string): PinRegionInfo {
  if (KNOWN_PINS[pin]) return KNOWN_PINS[pin];
  const prefix2 = parseInt(pin.slice(0, 2), 10);
  const prefix1 = parseInt(pin.slice(0, 1), 10);

  if (prefix2 >= 11 && prefix2 <= 28) {
    return {
      city: prefix2 === 11 ? 'Delhi NCR' : prefix2 >= 20 ? 'Uttar Pradesh' : 'North India',
      state: prefix2 === 11 ? 'Delhi' : prefix2 >= 20 ? 'Uttar Pradesh' : 'North Region',
      zone: 'North & Central',
      preferredHub: 'noida',
      baseDaysMin: 2,
      baseDaysMax: 3,
      codEligible: true,
    };
  }
  if (prefix1 === 3) {
    return {
      city: prefix2 >= 36 ? 'Gujarat Metro' : 'Rajasthan',
      state: prefix2 >= 36 ? 'Gujarat' : 'Rajasthan',
      zone: prefix2 >= 36 ? 'West' : 'North & Central',
      preferredHub: prefix2 >= 36 ? 'bangalore' : 'noida',
      baseDaysMin: 3,
      baseDaysMax: 4,
      codEligible: true,
    };
  }
  if (prefix1 === 4) {
    return {
      city: prefix2 <= 44 ? 'Maharashtra' : 'Madhya Pradesh',
      state: prefix2 <= 44 ? 'Maharashtra' : 'Madhya Pradesh',
      zone: prefix2 <= 44 ? 'West' : 'North & Central',
      preferredHub: prefix2 <= 44 ? 'bangalore' : 'noida',
      baseDaysMin: 2,
      baseDaysMax: 4,
      codEligible: true,
    };
  }
  if (prefix1 === 5 || prefix1 === 6) {
    return {
      city: prefix2 === 56 ? 'Bengaluru' : prefix1 === 5 ? 'South India' : 'Tamil Nadu / Kerala',
      state: prefix2 === 56 ? 'Karnataka' : prefix1 === 5 ? 'Karnataka / AP / TS' : 'Tamil Nadu / Kerala',
      zone: 'South',
      preferredHub: 'bangalore',
      baseDaysMin: 2,
      baseDaysMax: 4,
      codEligible: true,
    };
  }
  if (prefix1 === 7 || prefix1 === 8) {
    const isNortheast = prefix2 >= 78 && prefix2 <= 79;
    return {
      city: isNortheast ? 'Northeast Region' : 'East India',
      state: isNortheast ? 'Assam / NE' : 'West Bengal / Bihar / Odisha',
      zone: 'East & Northeast',
      preferredHub: 'noida',
      baseDaysMin: isNortheast ? 4 : 3,
      baseDaysMax: isNortheast ? 6 : 5,
      codEligible: !isNortheast,
    };
  }
  return {
    city: 'India',
    state: 'Serviceable Area',
    zone: 'North & Central',
    preferredHub: 'noida',
    baseDaysMin: 4,
    baseDaysMax: 6,
    codEligible: true,
  };
}

function addDaysFormatted(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function checkPinCodeServiceability(
  rawPin: string,
  stock?: WarehouseStock
): PinCheckResult {
  const pin = rawPin.trim().replace(/\D/g, '');
  if (pin.length !== 6 || !/^[1-9][0-9]{5}$/.test(pin)) {
    return {
      pin,
      valid: false,
      serviceable: false,
      city: '',
      state: '',
      zone: 'Unserviceable',
      preferredHub: 'noida',
      assignedHub: null,
      crossHubFallback: false,
      estimatedDaysMin: 0,
      estimatedDaysMax: 0,
      estimatedDeliveryLabel: '',
      codEligible: false,
      message: 'Enter a valid 6-digit Indian PIN code (e.g., 201301 or 560001).',
    };
  }

  // Simulate non-serviceable remote/invalid postal series (900000+ army postal or 000000)
  if (pin.startsWith('9')) {
    return {
      pin,
      valid: true,
      serviceable: false,
      city: 'APO / Special Postal Zone',
      state: 'India',
      zone: 'Unserviceable',
      preferredHub: 'noida',
      assignedHub: null,
      crossHubFallback: false,
      estimatedDaysMin: 0,
      estimatedDaysMax: 0,
      estimatedDeliveryLabel: '',
      codEligible: false,
      message: `PIN ${pin} is currently outside standard courier coverage.`,
    };
  }

  const region = resolveRegionFromPrefix(pin);
  let assignedHub: WarehouseId | null = region.preferredHub;
  let crossHubFallback = false;
  let daysMin = region.baseDaysMin;
  let daysMax = region.baseDaysMax;

  if (stock) {
    const preferredAvail = getAvailableStock(stock, region.preferredHub);
    const alternateHub: WarehouseId = region.preferredHub === 'noida' ? 'bangalore' : 'noida';
    const alternateAvail = getAvailableStock(stock, alternateHub);

    if (preferredAvail > 0) {
      assignedHub = region.preferredHub;
    } else if (alternateAvail > 0) {
      assignedHub = alternateHub;
      crossHubFallback = true;
      daysMin += 2;
      daysMax += 2;
    } else {
      assignedHub = null;
    }
  }

  if (!assignedHub) {
    return {
      pin,
      valid: true,
      serviceable: true,
      city: region.city,
      state: region.state,
      zone: region.zone,
      preferredHub: region.preferredHub,
      assignedHub: null,
      crossHubFallback: false,
      estimatedDaysMin: 0,
      estimatedDaysMax: 0,
      estimatedDeliveryLabel: 'Currently out of stock',
      codEligible: false,
      message: `Serviceable in ${region.city}, but this variant is out of stock across both Dadri / UP and Malur / Bengaluru hubs.`,
    };
  }

  const label = `${addDaysFormatted(daysMin)} – ${addDaysFormatted(daysMax)}`;
  const hubText = getWarehouseShortName(assignedHub);
  const message = crossHubFallback
    ? `Delivering to ${region.city} (${pin}) by ${label} via ${hubText} Hub (cross-hub dispatch while local hub restocks).`
    : `Delivering to ${region.city} (${pin}) by ${label} from our nearest ${hubText} Hub.`;

  return {
    pin,
    valid: true,
    serviceable: true,
    city: region.city,
    state: region.state,
    zone: region.zone,
    preferredHub: region.preferredHub,
    assignedHub,
    crossHubFallback,
    estimatedDaysMin: daysMin,
    estimatedDaysMax: daysMax,
    estimatedDeliveryLabel: label,
    codEligible: region.codEligible,
    message,
  };
}

export const SAMPLE_PINS = [
  { pin: '203207', label: 'Dadri / UP' },
  { pin: '563130', label: 'Malur / Kolar' },
  { pin: '400001', label: 'Mumbai' },
  { pin: '110001', label: 'Delhi' },
  { pin: '700001', label: 'Kolkata' },
];
