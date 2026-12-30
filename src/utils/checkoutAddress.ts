import { AuthUser, CustomerAddress, SavedAddress } from '../types/store';

export type CheckoutAddressSource =
  | { kind: 'saved'; id: string; label: string }
  | { kind: 'profile' }
  | { kind: 'manual' }
  | { kind: 'empty' };

export interface ResolvedCheckoutAddress {
  address: CustomerAddress;
  source: CheckoutAddressSource;
}

export const EMPTY_CUSTOMER_ADDRESS: CustomerAddress = {
  fullName: '',
  phone: '',
  email: '',
  line1: '',
  city: '',
  state: '',
  pinCode: '',
};

/**
 * Resolves checkout address strictly from the authenticated customer's saved/default
 * address or profile default PIN. Never falls back to a guest estimator PIN or
 * hardcoded warehouse city/PIN (e.g., Dadri 203207).
 */
export function resolveInitialCheckoutAddress(
  user: AuthUser | null,
  addresses: SavedAddress[],
  preferredSavedId?: string | null
): ResolvedCheckoutAddress {
  if (!user) {
    return {
      address: { ...EMPTY_CUSTOMER_ADDRESS },
      source: { kind: 'empty' },
    };
  }

  const chosenSaved =
    (preferredSavedId
      ? addresses.find((a) => a.id === preferredSavedId)
      : undefined) ??
    addresses.find((a) => a.isDefault) ??
    addresses[0];

  if (chosenSaved) {
    return {
      address: {
        fullName: chosenSaved.fullName,
        phone: chosenSaved.phone,
        email: chosenSaved.email,
        line1: chosenSaved.line1,
        city: chosenSaved.city,
        state: chosenSaved.state,
        pinCode: chosenSaved.pinCode,
      },
      source: {
        kind: 'saved',
        id: chosenSaved.id,
        label: chosenSaved.label,
      },
    };
  }

  return {
    address: {
      fullName: user.name ?? '',
      phone: user.phone ?? '',
      email: user.email ?? '',
      line1: '',
      city: user.city ?? '',
      state: user.state ?? '',
      pinCode: user.defaultPin ?? '',
    },
    source: { kind: 'profile' },
  };
}

export function describeCheckoutAddressSource(
  source: CheckoutAddressSource
): string {
  switch (source.kind) {
    case 'saved':
      return `Saved address: ${source.label}`;
    case 'profile':
      return 'Account default profile & PIN';
    case 'manual':
      return 'Entered at checkout';
    case 'empty':
      return 'No address selected';
  }
}
