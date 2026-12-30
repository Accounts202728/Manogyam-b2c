import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CustomerAddress, Order, PaymentMethod } from '../types/store';
import {
  checkPinCodeServiceability,
  formatINR,
  formatINRWithPaise,
  FREE_SHIPPING_THRESHOLD,
  getWarehouseLabel,
} from '../utils/commerce';
import {
  CheckoutAddressSource,
  describeCheckoutAddressSource,
  EMPTY_CUSTOMER_ADDRESS,
  resolveInitialCheckoutAddress,
} from '../utils/checkoutAddress';
import { getProductDisplayName, getVariantDisplay } from '../utils/display';
import { ProductVisual } from './ProductVisual';

type DrawerStep = 'cart' | 'checkout' | 'confirmed';

function makeIdempotencyKey(): string {
  return `mng-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function CartDrawer() {
  const {
    isCartOpen,
    setIsCartOpen,
    cart,
    products,
    promos,
    cartSummary,
    cartQuoteStatus,
    retryCartQuote,
    appliedPromoCode,
    setAppliedPromoCode,
    updateCartQuantity,
    removeFromCart,
    user,
    addresses,
    saveAddress,
    setDeliveryPin,
    placeOrder,
    openAccount,
    openCatalogue,
  } = useStore();

  const [step, setStep] = useState<DrawerStep>('cart');
  const [promoInput, setPromoInput] = useState(appliedPromoCode);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('Mock UPI (Demo)');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [saveForFuture, setSaveForFuture] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(makeIdempotencyKey);

  // Never initialize from guest estimator PIN or hardcoded Dadri 203207
  const [address, setAddress] = useState<CustomerAddress>(() =>
    resolveInitialCheckoutAddress(user, addresses).address
  );
  const [addressSource, setAddressSource] = useState<CheckoutAddressSource>(() =>
    resolveInitialCheckoutAddress(user, addresses).source
  );
  const [hasManualAddressEdit, setHasManualAddressEdit] = useState(false);
  const [lastUserId, setLastUserId] = useState<string | null>(user?.id ?? null);
  const [formError, setFormError] = useState<string | null>(null);

  // Refresh idempotency key whenever cart changes so a new cart gets a fresh checkout key
  useEffect(() => {
    setIdempotencyKey(makeIdempotencyKey());
  }, [cart.length]);

  const selectedSavedAddressId =
    addressSource.kind === 'saved' ? addressSource.id : '';

  // Reset and sync checkout address strictly from the authenticated customer's
  // saved/default address or profile default PIN (never guest estimator PIN).
  useEffect(() => {
    const currentUserId = user?.id ?? null;
    const userChanged = currentUserId !== lastUserId;

    if (userChanged) {
      setLastUserId(currentUserId);
      setHasManualAddressEdit(false);
      setSaveForFuture(false);
      setFormError(null);
      const resolved = resolveInitialCheckoutAddress(user, addresses);
      setAddress(resolved.address);
      setAddressSource(resolved.source);
      return;
    }

    if (!user) return;
    if (hasManualAddressEdit) return;

    const preferredId = selectedSavedAddressId || undefined;
    const resolved = resolveInitialCheckoutAddress(user, addresses, preferredId);
    setAddress(resolved.address);
    setAddressSource(resolved.source);
    // Keep global estimator aligned with confirmed saved/profile PIN
    if (resolved.address.pinCode) {
      setDeliveryPin(resolved.address.pinCode);
    }
  }, [
    user,
    addresses,
    lastUserId,
    hasManualAddressEdit,
    selectedSavedAddressId,
    setDeliveryPin,
  ]);

  if (!isCartOpen) return null;

  const pinStatus = checkPinCodeServiceability(address.pinCode);
  const remainingForFreeShip = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD - (cartSummary.subtotal - cartSummary.promoDiscount)
  );
  const activePromos = promos.filter((p) => p.active);

  const handleClose = () => {
    setIsCartOpen(false);
    setTimeout(() => {
      setStep('cart');
      setFormError(null);
      setHasManualAddressEdit(false);
      if (!user) {
        setAddress({ ...EMPTY_CUSTOMER_ADDRESS });
        setAddressSource({ kind: 'empty' });
      }
    }, 200);
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedPromoCode(promoInput.trim().toUpperCase());
  };

  const handleSelectSavedAddress = (saved: (typeof addresses)[number]) => {
    setAddress({
      fullName: saved.fullName,
      phone: saved.phone,
      email: saved.email,
      line1: saved.line1,
      city: saved.city,
      state: saved.state,
      pinCode: saved.pinCode,
    });
    setAddressSource({ kind: 'saved', id: saved.id, label: saved.label });
    setHasManualAddressEdit(false);
    setDeliveryPin(saved.pinCode);
    setFormError(null);
  };

  const handlePinChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    setHasManualAddressEdit(true);
    setAddressSource({ kind: 'manual' });
    if (clean.length === 6) {
      const check = checkPinCodeServiceability(clean);
      setAddress((prev) => ({
        ...prev,
        pinCode: clean,
        city: check.valid && check.serviceable && check.city ? check.city : '',
        state: check.valid && check.serviceable && check.state ? check.state : '',
      }));
      if (check.valid && check.serviceable) {
        setDeliveryPin(clean);
      }
    } else {
      setAddress((prev) => ({
        ...prev,
        pinCode: clean,
      }));
    }
  };

  const handleConfirmMockOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setFormError('Please sign in to your customer account before placing an order.');
      return;
    }
    if (!address.fullName.trim() || !address.phone.trim() || !address.line1.trim()) {
      setFormError('Please enter your name, phone number, and street address.');
      return;
    }
    if (!pinStatus.valid || !pinStatus.serviceable) {
      setFormError('Please enter a valid serviceable 6-digit Indian PIN code.');
      return;
    }
    if (paymentMethod === 'Cash on Delivery (Mock)' && !pinStatus.codEligible) {
      setFormError(
        'COD is unavailable for this PIN code. Choose Mock UPI or Mock NetBanking.'
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (saveForFuture) {
        await saveAddress({
          label: `${address.city} (${address.pinCode})`,
          ...address,
          isDefault: addresses.length === 0,
        }).catch(() => {});
      }
      const res = await placeOrder({
        address,
        paymentMethod,
        idempotencyKey,
      });
      setConfirmedOrder(res.order);
      setStep('confirmed');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to complete checkout.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={handleClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
        className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#E7E4DE] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Back to bag"
                className="p-1.5 -ml-1.5 text-[#525860] hover:text-[#181A1B] rounded cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-base sm:text-lg font-bold text-[#181A1B] truncate">
              {step === 'cart'
                ? `Your Bag (${cart.reduce((s, i) => s + i.quantity, 0)})`
                : step === 'checkout'
                ? 'Demo Checkout (Mock Only)'
                : 'Mock Demo Order Recorded'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close bag"
            className="w-9 h-9 -mr-1.5 inline-flex items-center justify-center text-[#525860] hover:text-[#181A1B] rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">
          {step === 'cart' && (
            <>
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-4">
                  <div className="w-12 h-12 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#525860]">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-display text-base font-bold text-[#111315]">
                      Your shopping bag is empty
                    </p>
                    <p className="text-xs text-[#6B7280] max-w-xs">
                      Explore MANOGYAM fitness, sports, and home essentials sold in
                      retail pieces and sets with free pan-India shipping above ₹999.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      openCatalogue({ category: 'All', brand: 'All' });
                    }}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg transition-colors cursor-pointer"
                  >
                    Browse Catalogue
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Free shipping indicator (never flash Free / ₹0 while server pricing loads) */}
                  <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg text-xs">
                    {cartQuoteStatus === 'error' ? (
                      <div className="flex items-center justify-between gap-2 text-[#B91C1C]">
                        <span>Could not load server pricing.</span>
                        <button
                          type="button"
                          onClick={retryCartQuote}
                          className="font-semibold underline cursor-pointer shrink-0"
                        >
                          Retry Pricing
                        </button>
                      </div>
                    ) : cartQuoteStatus !== 'ready' ? (
                      <p className="text-[#525860]">
                        Calculating shipping &amp; demo totals from server...
                      </p>
                    ) : remainingForFreeShip > 0 ? (
                      <p className="text-[#374151]">
                        Add{' '}
                        <span className="font-semibold tabular-nums text-[#111315]">
                          {formatINR(remainingForFreeShip)}
                        </span>{' '}
                        more for free shipping (demo rule).
                      </p>
                    ) : (
                      <p className="text-[#0F5132] font-medium">
                        Unlocked Free Standard Shipping (demo simulation).
                      </p>
                    )}
                  </div>

                  {/* Cart Items */}
                  <div className="divide-y divide-[#F0F1F3]">
                    {cart.map((item) => {
                      const prod = products.find((p) => p.id === item.productId);
                      const variant = prod?.variants.find(
                        (v) => v.id === item.variantId
                      );
                      if (!prod || !variant) return null;
                      const vd = getVariantDisplay(prod.id, variant);

                      return (
                        <div
                          key={`${item.productId}-${item.variantId}`}
                          className="py-4 first:pt-0 flex gap-3.5"
                        >
                          <div className="w-20 h-16 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden shrink-0">
                            <ProductVisual
                              productId={prod.id}
                              image={prod.image}
                              artworkKind={prod.artworkKind}
                              alt={getProductDisplayName(prod)}
                            />
                          </div>

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs text-[#6B7280] font-mono">
                                  MANOGYAM · {vd.demoSku}
                                </p>
                                <p className="text-sm font-semibold text-[#111315] truncate">
                                  {getProductDisplayName(prod)}
                                </p>
                                <p className="text-xs text-[#525860]">
                                  {vd.attribute} ·{' '}
                                  {vd.unitType === 'set' ? 'Set' : 'Piece'} (demo)
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  removeFromCart(item.productId, item.variantId)
                                }
                                aria-label="Remove item"
                                className="p-1 text-[#8C939C] hover:text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex items-center justify-between pt-1">
                              <div className="inline-flex items-center border border-[#D1D5DB] rounded-md">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() =>
                                    updateCartQuantity(
                                      item.productId,
                                      item.variantId,
                                      item.quantity - 1
                                    )
                                  }
                                  className="px-2 py-1 text-[#374151] hover:text-[#111315] cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2.5 text-xs font-semibold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() =>
                                    updateCartQuantity(
                                      item.productId,
                                      item.variantId,
                                      item.quantity + 1
                                    )
                                  }
                                  className="px-2 py-1 text-[#374151] hover:text-[#111315] cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="text-right">
                                <p className="text-sm font-bold tabular-nums text-[#111315]">
                                  {formatINR(variant.sellingPrice * item.quantity)}
                                </p>
                                <p className="text-[11px] text-[#6B7280] tabular-nums">
                                  Demo price · est. {variant.gstRate}% GST
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Promo Code Section */}
                  <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
                    <form onSubmit={handleApplyPromo} className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-3.5 h-3.5 text-[#8C939C] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) =>
                            setPromoInput(e.target.value.toUpperCase())
                          }
                          placeholder="Promo code (e.g. MANOGYAM200)"
                          className="w-full pl-8 pr-3 py-2 text-xs font-mono uppercase bg-[#FAFAFA] border border-[#D1D5DB] rounded-lg focus:bg-white focus:border-[#0F5132]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-[#111315] bg-white border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer"
                      >
                        Apply
                      </button>
                    </form>

                    {cartSummary.appliedPromo && (
                      <div className="flex items-center justify-between text-xs text-[#0F5132]">
                        <span>
                          Applied <strong>{cartSummary.appliedPromo.code}</strong>{' '}
                          (−{formatINR(cartSummary.promoDiscount)})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedPromoCode('');
                            setPromoInput('');
                          }}
                          className="underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}

                    {cartSummary.promoError && (
                      <p className="text-xs text-[#B91C1C]">
                        {cartSummary.promoError}
                      </p>
                    )}

                    {activePromos.length > 0 && !cartSummary.appliedPromo && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B7280]">
                        <span>Available codes:</span>
                        {activePromos
                          .filter((p) => !p.code.includes('QUICKFIT'))
                          .slice(0, 3)
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setPromoInput(p.code);
                                setAppliedPromoCode(p.code);
                              }}
                              className="font-mono font-medium text-[#374151] underline hover:text-[#0F5132] cursor-pointer"
                            >
                              {p.code}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'checkout' && !user && (
            <div className="py-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-full bg-[#F3F4F6] flex items-center justify-center mx-auto text-[#111315]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-[#111315]">
                  Sign In to Place Order
                </h3>
                <p className="text-xs text-[#525860] leading-relaxed max-w-xs mx-auto">
                  Orders, saved shipping addresses, and GST invoices are protected
                  by your server-authenticated customer session.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  openAccount('profile');
                }}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer"
              >
                Sign In or Create Account
              </button>
            </div>
          )}

          {step === 'checkout' && user && (
            <form
              id="mock-checkout-form"
              onSubmit={handleConfirmMockOrder}
              className="space-y-5"
            >
              <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg text-xs text-[#4B5563] leading-relaxed">
                <strong className="text-[#111315]">Mock Payment Pilot:</strong> No
                card details are collected and no live payment gateway, SMS, or
                courier API is invoked. Pricing, stock deduction, and GST totals
                are server-validated.
              </div>

              {addresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#111315]">
                    Saved Addresses
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {addresses.slice(0, 4).map((saved) => {
                      const isSelected =
                        addressSource.kind === 'saved' &&
                        addressSource.id === saved.id;
                      return (
                        <button
                          key={saved.id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(saved)}
                          className={`p-2.5 text-left text-xs border rounded-lg cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-[#0F5132] bg-[#0F5132]/5'
                              : 'border-[#E5E7EB] hover:border-[#0F5132] bg-[#FAFAFA]'
                          }`}
                        >
                          <p className="font-semibold text-[#111315] flex items-center justify-between gap-2">
                            <span>
                              {saved.label} ·{' '}
                              <span className="font-mono">{saved.pinCode}</span>
                            </span>
                            <span className="text-[11px] font-medium text-[#0F5132]">
                              {isSelected
                                ? 'Selected'
                                : saved.isDefault
                                ? 'Default'
                                : ''}
                            </span>
                          </p>
                          <p className="text-[#525860] truncate">
                            {saved.line1}, {saved.city}, {saved.state}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#111315]">
                    Shipping Details
                  </p>
                  <span className="text-[11px] text-[#5C6268]">
                    {describeCheckoutAddressSource(addressSource)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={address.fullName}
                    onChange={(e) => {
                      setHasManualAddressEdit(true);
                      setAddress((a) => ({ ...a, fullName: e.target.value }));
                    }}
                    placeholder="Full Name"
                    className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    type="tel"
                    required
                    value={address.phone}
                    onChange={(e) => {
                      setHasManualAddressEdit(true);
                      setAddress((a) => ({ ...a, phone: e.target.value }));
                    }}
                    placeholder="Mobile (+91)"
                    className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>

                <input
                  type="email"
                  required
                  value={address.email}
                  onChange={(e) => {
                    setHasManualAddressEdit(true);
                    setAddress((a) => ({ ...a, email: e.target.value }));
                  }}
                  placeholder="Email for order summary"
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />

                <input
                  type="text"
                  required
                  value={address.line1}
                  onChange={(e) => {
                    setHasManualAddressEdit(true);
                    setAddress((a) => ({ ...a, line1: e.target.value }));
                  }}
                  placeholder="House / Flat, Street, Sector"
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />

                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={address.pinCode}
                    onChange={(e) => handlePinChange(e.target.value)}
                    placeholder="PIN Code"
                    className="px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={address.city}
                    onChange={(e) => {
                      setHasManualAddressEdit(true);
                      setAddress((a) => ({ ...a, city: e.target.value }));
                    }}
                    placeholder="City"
                    className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={address.state}
                    onChange={(e) => {
                      setHasManualAddressEdit(true);
                      setAddress((a) => ({ ...a, state: e.target.value }));
                    }}
                    placeholder="State"
                    className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveForFuture}
                    onChange={(e) => setSaveForFuture(e.target.checked)}
                    className="accent-[#0F5132]"
                  />
                  <span>Save this address to my account</span>
                </label>

                {pinStatus.valid && pinStatus.serviceable && pinStatus.assignedHub ? (
                  <div className="p-3 rounded-lg bg-[#0F5132]/5 border border-[#0F5132]/20 text-xs space-y-1">
                    <p className="font-semibold text-[#0F5132]">
                      Chosen warehouse (demo simulation):{' '}
                      {getWarehouseLabel(pinStatus.assignedHub)}
                    </p>
                    <p className="text-[#374151]">
                      Delivery PIN{' '}
                      <span className="font-mono font-semibold">
                        {address.pinCode}
                      </span>{' '}
                      ({address.city || pinStatus.city},{' '}
                      {address.state || pinStatus.state}) ·{' '}
                      {pinStatus.estimatedDeliveryLabel}
                    </p>
                    <p className="text-[11px] text-[#5C6268]">
                      Source: {describeCheckoutAddressSource(addressSource)}
                    </p>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                    {address.pinCode.length === 0
                      ? 'Enter a valid 6-digit Indian delivery PIN to calculate warehouse routing.'
                      : pinStatus.message}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
                <p className="text-xs font-semibold text-[#111315]">
                  Mock Payment Selection (No Card Data Collected)
                </p>

                {(
                  [
                    {
                      id: 'Mock UPI (Demo)',
                      sub: 'Simulated UPI checkout — recorded as Pending Verification',
                    },
                    {
                      id: 'Mock NetBanking (Demo)',
                      sub: 'Simulated bank transfer — no real debit occurs',
                    },
                    {
                      id: 'Cash on Delivery (Mock)',
                      sub: pinStatus.codEligible
                        ? 'Pay on doorstep delivery (scheduled mock courier)'
                        : 'Unavailable for this PIN code',
                    },
                  ] as { id: PaymentMethod; sub: string }[]
                ).map((m) => {
                  const disabled =
                    m.id === 'Cash on Delivery (Mock)' && !pinStatus.codEligible;
                  return (
                    <label
                      key={m.id}
                      className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                        disabled
                          ? 'opacity-50 cursor-not-allowed bg-[#F9FAFB] border-[#E5E7EB]'
                          : paymentMethod === m.id
                          ? 'border-[#0F5132] bg-[#0F5132]/5'
                          : 'border-[#E5E7EB] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        disabled={disabled}
                        checked={paymentMethod === m.id}
                        onChange={() => setPaymentMethod(m.id)}
                        className="mt-1 accent-[#0F5132]"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#111315]">
                          {m.id}
                        </p>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          {m.sub}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {formError && (
                <p className="text-xs font-medium text-[#B91C1C]">{formError}</p>
              )}
            </form>
          )}

          {step === 'confirmed' && confirmedOrder && (
            <div className="py-5 space-y-5">
              <div className="space-y-2">
                <CheckCircle2 className="w-9 h-9 text-[#15573E]" />
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#181A1B]">
                  Mock Demo Order {confirmedOrder.id} Recorded
                </h3>
                <p className="text-xs text-[#4A4F55] leading-relaxed">
                  Server-validated demo pricing and GST snapshot saved.{' '}
                  {confirmedOrder.unverifiedStockMock ? (
                    <>
                      Routed to{' '}
                      <strong>{getWarehouseLabel(confirmedOrder.warehouse)}</strong>{' '}
                      as an unverified-stock mock pilot order (no real inventory
                      reserved).
                    </>
                  ) : (
                    <>
                      Demo stock allocated from{' '}
                      <strong>{getWarehouseLabel(confirmedOrder.warehouse)}</strong>.
                    </>
                  )}{' '}
                  No real payment, SMS, or live courier shipment was triggered.
                </p>
              </div>

              <div className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-lg space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6268]">Environment</span>
                  <span className="font-medium text-[#92400E] text-right">
                    Private Demo (Mock Only)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6268]">Demo Tracking Ref</span>
                  <span className="font-mono font-semibold text-[#181A1B]">
                    {confirmedOrder.trackingNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Payment Status</span>
                  <span className="font-medium text-[#111315] text-right">
                    {confirmedOrder.paymentStatus}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Dispatch Status</span>
                  <span className="font-medium text-[#111315] text-right">
                    Not Yet Dispatched
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Tracking Update</span>
                  <span className="text-[#374151] text-right max-w-[62%]">
                    {confirmedOrder.trackingStatus}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Invoice Status</span>
                  <span className="font-medium text-[#92400E] text-right">
                    Order Summary Only (Not a Tax Invoice)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Est. GST Component (Demo)</span>
                  <span className="font-mono tabular-nums text-[#111315]">
                    {formatINRWithPaise(confirmedOrder.gstIncluded)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#111315] pt-2 border-t border-[#E5E7EB]">
                  <span>Mock Order Total</span>
                  <span className="tabular-nums">
                    {formatINR(confirmedOrder.grandTotal)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    openAccount('orders');
                  }}
                  className="w-full py-3 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg transition-colors cursor-pointer"
                >
                  View Order Status &amp; Summary
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full py-2.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-lg hover:border-[#111315] transition-colors cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Totals & CTA */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="px-4 sm:px-6 py-4 border-t border-[#E7E4DE] bg-[#FAF8F5] space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#525860]">
                <span>Subtotal (Demo, Est. GST)</span>
                <span className="tabular-nums font-medium text-[#111315]">
                  {cartQuoteStatus === 'ready'
                    ? formatINR(cartSummary.subtotal)
                    : cartQuoteStatus === 'error'
                    ? '—'
                    : 'Calculating...'}
                </span>
              </div>
              {cartQuoteStatus === 'ready' && cartSummary.promoDiscount > 0 && (
                <div className="flex justify-between text-[#0F5132]">
                  <span>Promo ({cartSummary.appliedPromo?.code})</span>
                  <span className="tabular-nums font-medium">
                    −{formatINR(cartSummary.promoDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#525860]">
                <span>Shipping (Demo Rule)</span>
                <span className="tabular-nums font-medium text-[#111315]">
                  {cartQuoteStatus !== 'ready'
                    ? cartQuoteStatus === 'error'
                      ? '—'
                      : 'Calculating...'
                    : cartSummary.shippingFee === 0
                    ? 'Free'
                    : formatINR(cartSummary.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#6B7280]">
                <span>Simulated GST component (demo slab)</span>
                <span className="font-mono tabular-nums">
                  {cartQuoteStatus === 'ready'
                    ? formatINRWithPaise(cartSummary.gstIncluded)
                    : cartQuoteStatus === 'error'
                    ? '—'
                    : 'Calculating...'}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#111315] pt-2 border-t border-[#E5E7EB]">
                <span>Grand Total (Mock)</span>
                <span className="tabular-nums">
                  {cartQuoteStatus === 'ready'
                    ? formatINR(cartSummary.grandTotal)
                    : cartQuoteStatus === 'error'
                    ? '—'
                    : 'Calculating...'}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              cartQuoteStatus === 'error' ? (
                <button
                  type="button"
                  onClick={retryCartQuote}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg transition-colors cursor-pointer"
                >
                  <span>Retry Server Pricing</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cartQuoteStatus !== 'ready'}
                  onClick={() => setStep('checkout')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {cartQuoteStatus === 'ready'
                      ? 'Proceed to Pilot Checkout'
                      : 'Calculating Totals...'}
                  </span>
                </button>
              )
            ) : user ? (
              <button
                type="submit"
                disabled={
                  submitting ||
                  cartQuoteStatus !== 'ready' ||
                  !pinStatus.valid ||
                  !pinStatus.serviceable
                }
                form="mock-checkout-form"
                className="w-full py-3 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Validating Stock & Recording...'
                  : cartQuoteStatus !== 'ready'
                  ? 'Calculating Totals...'
                  : !pinStatus.valid || !pinStatus.serviceable
                  ? 'Enter Serviceable PIN to Continue'
                  : `Place Mock Order · ${formatINR(cartSummary.grandTotal)}`}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
