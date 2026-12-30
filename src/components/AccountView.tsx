import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Heart,
  LogOut,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order, ReturnRequest } from '../types/store';
import {
  checkPinCodeServiceability,
  formatINR,
  formatINRWithPaise,
  getWarehouseLabel,
} from '../utils/commerce';
import { getOrderItemDisplay } from '../utils/display';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';

const RETURN_REASONS = [
  'Size / weight variant mismatch',
  'Item arrived damaged in transit',
  'Missing accessory or component',
  'Product did not match expectations',
];

function getOrderDocumentMeta(order: Order) {
  if (order.status === 'Cancelled') {
    return {
      buttonLabel: 'Cancellation Summary',
      dispatchLabel: 'Not Dispatched (Cancelled)',
      invoiceLabel: 'Not Issued (Cancelled)',
      modalEyebrow: 'ORDER CANCELLATION SUMMARY (DEMO — NOT A TAX INVOICE)',
      fulfillmentLine: 'Not dispatched — order cancelled before dispatch',
      totalLabel:
        order.paymentStatus === 'Cancelled — No Payment Collected'
          ? 'Cancelled Order Value (Not Charged)'
          : 'Cancelled Order Value (Snapshot)',
      notice: `Payment status: ${order.paymentStatus}. No tax invoice was issued because this order was cancelled.`,
    };
  }

  if (order.status === 'Confirmed' || order.status === 'Packed') {
    return {
      buttonLabel: 'Order Summary',
      dispatchLabel: 'Not Yet Dispatched',
      invoiceLabel: 'Pending Dispatch',
      modalEyebrow: 'ORDER SUMMARY (DEMO — NOT YET DISPATCHED)',
      fulfillmentLine: `Allocated hub (not yet dispatched): ${getWarehouseLabel(order.warehouse)}`,
      totalLabel: 'Order Total (Demo Snapshot)',
      notice:
        'Not a valid tax invoice — in a live storefront, a GST tax invoice is issued only after dispatch. Demo pricing, HSN codes, and GST slabs are awaiting verification.',
    };
  }

  return {
    buttonLabel: 'Demo Dispatch Summary',
    dispatchLabel: order.status,
    invoiceLabel: 'Demo Summary Only',
    modalEyebrow: 'DEMO DISPATCH SUMMARY (NOT A REAL TAX INVOICE)',
    fulfillmentLine: `Simulated dispatch hub: ${getWarehouseLabel(order.warehouse)}`,
    totalLabel: 'Demo Order Total (Snapshot)',
    notice:
      'Private preview snapshot only — pricing, HSN codes, and GST slabs are awaiting owner verification. This is not a legally valid GST tax invoice.',
  };
}

export function AccountView() {
  const {
    user,
    registerCustomer,
    loginUser,
    logoutUser,
    orders,
    addresses,
    saveAddress,
    deleteAddress,
    wishlist,
    products,
    accountInitialTab,
    cancelOrder,
    requestOrderReturn,
    openCatalogue,
    setView,
  } = useStore();

  const [tab, setTab] = useState<'orders' | 'wishlist' | 'addresses' | 'profile'>(
    accountInitialTab
  );
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [defaultPin, setDefaultPin] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Saved address form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrError, setAddrError] = useState<string | null>(null);

  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [returnTargetOrder, setReturnTargetOrder] = useState<Order | null>(null);
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [returnResolution, setReturnResolution] = useState<
    ReturnRequest['resolution']
  >('Mock Refund Adjustment');
  const [returnNotes, setReturnNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setTab(accountInitialTab);
  }, [accountInitialTab]);

  useEffect(() => {
    if (!user) {
      setAddrPin('');
      setAddrCity('');
      setAddrState('');
      return;
    }
    setAddrPin(user.defaultPin ?? '');
    setAddrCity(user.city ?? '');
    setAddrState(user.state ?? '');
  }, [user?.id, user?.defaultPin, user?.city, user?.state]);

  const handleRegisterPinChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    setDefaultPin(clean);
    if (clean.length === 6) {
      const check = checkPinCodeServiceability(clean);
      if (check.valid && check.serviceable) {
        if (check.city) setCity(check.city);
        if (check.state) setStateName(check.state);
      } else {
        setCity('');
        setStateName('');
      }
    }
  };

  const handleAddrPinChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    setAddrPin(clean);
    if (clean.length === 6) {
      const check = checkPinCodeServiceability(clean);
      if (check.valid && check.serviceable) {
        setAddrCity(check.city ?? '');
        setAddrState(check.state ?? '');
      } else {
        setAddrCity('');
        setAddrState('');
      }
    }
  };

  const wishlistedProducts = products.filter(
    (p) => p.status === 'active' && wishlist.includes(p.id)
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (authMode === 'register') {
        await registerCustomer({
          fullName,
          email,
          phone,
          password,
          defaultPin,
          city,
          state: stateName,
        });
      } else {
        await loginUser(email, password);
      }
      setPassword('');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAddrError(null);
    try {
      await saveAddress({
        label: addrLabel.trim() || 'Home',
        fullName: user.name,
        phone: user.phone,
        email: user.email,
        line1: addrLine1.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        pinCode: addrPin.trim(),
        isDefault: addresses.length === 0,
      });
      setAddrLine1('');
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Could not save address.');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setActionError(null);
    try {
      await cancelOrder(orderId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not cancel order.'
      );
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTargetOrder) return;
    setActionError(null);
    try {
      await requestOrderReturn(returnTargetOrder.id, {
        reason: returnReason,
        resolution: returnResolution,
        notes: returnNotes.trim(),
      });
      setReturnTargetOrder(null);
      setReturnNotes('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not submit return request.'
      );
    }
  };

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      {/* Top Account Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <p className="text-xs text-[#6B7280]">
            Customer Account · Server-Authenticated Session
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111315] mt-1">
            {user ? `Hello, ${user.name}` : 'Customer Sign In & Registration'}
          </h1>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE6] rounded-lg shrink-0">
            {(
              [
                { id: 'orders', label: `Orders (${orders.length})` },
                { id: 'wishlist', label: `Wishlist (${wishlistedProducts.length})` },
                { id: 'addresses', label: `Addresses (${addresses.length})` },
                { id: 'profile', label: 'Profile' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === t.id
                    ? 'bg-white text-[#181A1B] shadow-xs'
                    : 'text-[#525860] hover:text-[#181A1B]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {(user?.role === 'admin' || user?.role === 'warehouse_staff') && (
            <button
              type="button"
              onClick={() => setView('admin')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>
                {user.role === 'admin' ? 'Admin Console' : 'Warehouse Portal'}
              </span>
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={logoutUser}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#525860] hover:text-[#181A1B] border border-[#E7E4DE] rounded-lg bg-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="mt-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
          {actionError}
        </div>
      )}

      {/* Wishlist is viewable anytime */}
      {tab === 'wishlist' ? (
        <section className="mt-8">
          {wishlistedProducts.length === 0 ? (
            <div className="bg-white border border-[#E7E4DE] rounded-xl p-10 sm:p-12 text-center space-y-4">
              <Heart className="w-7 h-7 text-[#8C939C] mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-[#181A1B]">
                  Your wishlist is empty
                </p>
                <p className="text-sm text-[#5C6268]">
                  Save MANOGYAM items to compare variants and pricing later.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCatalogue({ category: 'All', brand: 'All' })}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg cursor-pointer"
              >
                Explore Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {wishlistedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      ) : !user ? (
        /* Real Server-Authenticated Sign-In / Registration Form */
        <section className="mt-8 max-w-md mx-auto bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEFEF] rounded-lg text-xs">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`py-2 font-semibold rounded-md cursor-pointer ${
                authMode === 'register'
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#525860]'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`py-2 font-semibold rounded-md cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#525860]'
              }`}
            >
              Sign In
            </button>
          </div>

          <p className="text-xs text-[#6B7280] leading-relaxed">
            {authMode === 'register'
              ? 'Create a customer account protected by server-side scrypt password hashing and in-memory Bearer sessions.'
              : 'Sign in with your registered customer credentials to view private orders and saved shipping addresses.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5 text-xs">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block font-semibold text-[#111315] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Verma"
                    className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-[#111315] mb-1">
                      Mobile (+91)
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#111315] mb-1">
                      Default PIN
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={defaultPin}
                      onChange={(e) => handleRegisterPinChange(e.target.value)}
                      placeholder="e.g. 563130"
                      className="w-full px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Malur"
                    className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Karnataka"
                    className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.in"
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111315] mb-1">
                Password {authMode === 'register' ? '(min 8 characters)' : ''}
              </label>
              <input
                type="password"
                required
                minLength={authMode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>

            {authError && (
              <p className="text-xs font-medium text-[#B91C1C]">{authError}</p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : authMode === 'register'
                ? 'Create Customer Account'
                : 'Sign In'}
            </button>
          </form>
        </section>
      ) : tab === 'addresses' ? (
        /* Saved Customer Addresses (Strictly Ownership Protected) */
        <section className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddAddress}
            className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4 text-xs"
          >
            <h2 className="font-display text-base font-bold text-[#111315]">
              Add Shipping Address
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                required
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Label (e.g. Home, Office)"
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
              />
              <input
                type="text"
                required
                value={addrLine1}
                onChange={(e) => setAddrLine1(e.target.value)}
                placeholder="House / Flat, Street, Sector"
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={addrPin}
                  onChange={(e) => handleAddrPinChange(e.target.value)}
                  placeholder="PIN"
                  className="px-3 py-2 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  placeholder="City"
                  className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={addrState}
                  onChange={(e) => setAddrState(e.target.value)}
                  placeholder="State"
                  className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              {addrError && (
                <p className="text-xs font-medium text-[#B91C1C]">{addrError}</p>
              )}
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#0F5132] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Address</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {addresses.length === 0 ? (
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center space-y-2">
                <MapPin className="w-6 h-6 text-[#8C939C] mx-auto" />
                <p className="font-display text-base font-semibold text-[#111315]">
                  No saved addresses yet
                </p>
                <p className="text-xs text-[#6B7280]">
                  Save a delivery address for faster PIN routing at checkout.
                </p>
              </div>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex items-start justify-between gap-4 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-sm text-[#111315]">
                      {addr.label}{' '}
                      {addr.isDefault && (
                        <span className="text-xs font-medium text-[#0F5132]">
                          · Default
                        </span>
                      )}
                    </p>
                    <p className="text-[#374151]">
                      {addr.fullName} · {addr.phone}
                    </p>
                    <p className="text-[#525860]">
                      {addr.line1}, {addr.city}, {addr.state} —{' '}
                      <span className="font-mono font-semibold text-[#111315]">
                        {addr.pinCode}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAddress(addr.id)}
                    aria-label={`Delete ${addr.label}`}
                    className="p-1.5 text-[#8C939C] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      ) : tab === 'profile' ? (
        <section className="mt-8 max-w-2xl bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-[#111315] text-white flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#111315]">
                {user.name}
              </h2>
              <p className="text-xs text-[#6B7280]">
                {user.email} · {user.phone} · Role: {user.role}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E5E7EB] text-sm">
            <div className="p-4 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
              <p className="text-xs font-semibold text-[#6B7280]">
                Default Delivery PIN
              </p>
              <p className="font-mono font-semibold text-[#111315] mt-1">
                {user.defaultPin}
              </p>
              <p className="text-xs text-[#525860] mt-0.5">
                {user.city}, {user.state}
              </p>
            </div>
            <div className="p-4 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg">
              <p className="text-xs font-semibold text-[#6B7280]">
                Session Security
              </p>
              <p className="font-semibold text-[#111315] mt-1">
                In-Memory Bearer Session
              </p>
              <p className="text-xs text-[#525860] mt-0.5">
                Verified server-side with SHA-256 token hashing; never stored in
                localStorage.
              </p>
            </div>
          </div>
        </section>
      ) : (
        /* Order History & Self-Service Cancellations / Returns */
        <section className="mt-8 space-y-5">
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center space-y-4">
              <Package className="w-7 h-7 text-[#8C939C] mx-auto" />
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-[#111315]">
                  No orders on this account yet
                </p>
                <p className="text-xs text-[#6B7280]">
                  Place a mock order from your bag to test dual-warehouse allocation
                  and GST invoicing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCatalogue({ category: 'All', brand: 'All' })}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg cursor-pointer"
              >
                Start Shopping
              </button>
            </div>
          ) : (
            orders.map((order) => {
              const dateLabel = new Date(order.createdAt).toLocaleDateString(
                'en-IN',
                { day: 'numeric', month: 'short', year: 'numeric' }
              );
              const canCancel = order.status === 'Confirmed';
              const canReturn = order.status === 'Delivered' && !order.returnRequest;

              return (
                <article
                  key={order.id}
                  className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden"
                >
                  <div className="px-5 sm:px-6 py-4 bg-[#FAFAFA] border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                      <div>
                        <span className="text-[#6B7280]">Order ID: </span>
                        <span className="font-mono font-semibold text-[#111315]">
                          {order.id}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6B7280]">Placed: </span>
                        <span className="font-medium text-[#111315]">
                          {dateLabel}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6B7280]">Hub: </span>
                        <span className="font-medium text-[#111315]">
                          {getWarehouseLabel(order.warehouse)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <span
                        className={`font-semibold ${
                          order.status === 'Delivered'
                            ? 'text-[#0F5132]'
                            : order.status === 'Cancelled'
                            ? 'text-[#B91C1C]'
                            : order.status.includes('Return') ||
                              order.status === 'Refunded'
                            ? 'text-[#B45309]'
                            : 'text-[#111315]'
                        }`}
                      >
                        Status: {order.status}
                      </span>
                      <span className="font-bold text-sm tabular-nums text-[#111315]">
                        {formatINR(order.grandTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="divide-y divide-[#F0F1F3]">
                      {order.items.map((item) => {
                        const od = getOrderItemDisplay(item);
                        return (
                          <div
                            key={`${order.id}-${item.variantId}`}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="w-16 h-12 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden shrink-0">
                                <ProductVisual
                                  productId={item.productId}
                                  image={item.image}
                                  artworkKind={item.artworkKind}
                                  alt={od.productName}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#111315] truncate">
                                  {od.productName}
                                </p>
                                <p className="text-xs text-[#6B7280]">
                                  MANOGYAM · <span className="font-mono">{od.sku}</span> ·{' '}
                                  {od.variantLabel} · Qty {item.quantity} ({od.unitType})
                                </p>
                              </div>
                            </div>
                            <p className="text-sm font-semibold tabular-nums text-[#111315] shrink-0">
                              {formatINR(item.unitPrice * item.quantity)}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 bg-[#FAF8F5] border border-[#EFECE6] rounded-lg text-xs">
                      <div>
                        <p className="text-[11px] text-[#6B7280]">Payment Status</p>
                        <p className="font-semibold text-[#111315] mt-0.5">
                          {order.paymentStatus}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          {order.paymentMethod}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6B7280]">Dispatch Status</p>
                        <p className="font-semibold text-[#111315] mt-0.5">
                          {getOrderDocumentMeta(order).dispatchLabel}
                        </p>
                        <p className="text-[11px] text-[#525860]">
                          {order.trackingStatus}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6B7280]">Invoice / Summary</p>
                        <p className="font-semibold text-[#92400E] mt-0.5">
                          {getOrderDocumentMeta(order).invoiceLabel}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          {order.unverifiedStockMock
                            ? 'Unverified stock · mock pilot'
                            : 'Demo preview only'}
                        </p>
                      </div>
                    </div>

                    {order.unverifiedStockMock && (
                      <p className="text-[11px] text-[#92400E] bg-[#FFFDF7] border border-[#F2E3BE] rounded-lg px-3 py-2">
                        Unverified stock — mock pilot order only (no real inventory reserved).
                      </p>
                    )}

                    {order.returnRequest && (
                      <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] space-y-1">
                        <p className="font-semibold">
                          Return {order.returnRequest.id} ·{' '}
                          {order.returnRequest.status}
                        </p>
                        <p>
                          Reason: {order.returnRequest.reason} · Resolution:{' '}
                          {order.returnRequest.resolution}
                        </p>
                      </div>
                    )}

                    <div className="pt-4 border-t border-[#F0F1F3] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <p className="text-[#6B7280]">
                        Demo Tracking Ref:{' '}
                        <span className="font-mono text-[#111315]">
                          {order.trackingNumber}
                        </span>
                      </p>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111315] bg-white border border-[#D1D5DB] hover:border-[#111315] rounded-lg cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{getOrderDocumentMeta(order).buttonLabel}</span>
                        </button>

                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg cursor-pointer"
                          >
                            <span>Cancel Order</span>
                          </button>
                        )}

                        {canReturn && (
                          <button
                            type="button"
                            onClick={() => setReturnTargetOrder(order)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F5132] bg-[#0F5132]/10 hover:bg-[#0F5132]/15 rounded-lg cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Request Return</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* State-aware Demo Order / Cancellation / Dispatch Summary Modal */}
      {invoiceOrder && (() => {
        const docMeta = getOrderDocumentMeta(invoiceOrder);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/45"
              onClick={() => setInvoiceOrder(null)}
            />
            <div className="relative z-10 w-full max-w-lg bg-white rounded-xl shadow-2xl p-6 space-y-5">
              <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-4 gap-3">
                <div>
                  <p className="text-[11px] font-mono text-[#92400E]">
                    {docMeta.modalEyebrow}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#111315] mt-0.5">
                    MANOGYAM Retail (Demo Preview)
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {docMeta.fulfillmentLine}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  aria-label="Close summary"
                  className="p-1.5 text-[#525860] hover:text-[#111315] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[11px] text-[#92400E] leading-relaxed">
                {docMeta.notice}
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[#111315]">Customer &amp; Address</p>
                  <p className="text-[#4B5563] mt-1">
                    {invoiceOrder.customer.fullName}
                    <br />
                    {invoiceOrder.customer.line1}
                    <br />
                    {invoiceOrder.customer.city}, {invoiceOrder.customer.state} —{' '}
                    {invoiceOrder.customer.pinCode}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-[#111315]">Order Reference</p>
                  <p className="font-mono text-[#4B5563] mt-1">{invoiceOrder.id}</p>
                  <p className="text-[#6B7280] mt-0.5">
                    {new Date(invoiceOrder.createdAt).toLocaleDateString('en-IN')}
                  </p>
                  <p className="text-[#111315] font-medium mt-1">
                    {invoiceOrder.paymentStatus}
                  </p>
                </div>
              </div>

              <div className="border-t border-b border-[#E5E7EB] py-3 space-y-2 text-xs">
                {invoiceOrder.items.map((item) => {
                  const od = getOrderItemDisplay(item);
                  return (
                    <div
                      key={item.variantId}
                      className="flex justify-between gap-4"
                    >
                      <span className="text-[#374151]">
                        {od.productName} ({od.variantLabel}) × {item.quantity} ·{' '}
                        <span className="font-mono">{od.sku}</span> · HSN:{' '}
                        {od.hsnDisplay} · demo {item.gstRate}% GST slab
                      </span>
                      <span className="font-mono tabular-nums font-medium text-[#111315] shrink-0">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#525860]">
                  <span>Subtotal (Demo, Est. GST)</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(invoiceOrder.subtotal)}
                  </span>
                </div>
                {invoiceOrder.promoDiscount > 0 && (
                  <div className="flex justify-between text-[#0F5132]">
                    <span>Promo Snapshot ({invoiceOrder.promoCode})</span>
                    <span className="font-mono tabular-nums">
                      −{formatINR(invoiceOrder.promoDiscount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#525860]">
                  <span>Shipping (Demo Rule)</span>
                  <span className="font-mono tabular-nums">
                    {invoiceOrder.shippingFee === 0
                      ? 'Free (₹0)'
                      : formatINR(invoiceOrder.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-[#525860]">
                  <span>Simulated GST Component</span>
                  <span className="font-mono tabular-nums">
                    {formatINRWithPaise(invoiceOrder.gstIncluded)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#111315] pt-2 border-t border-[#E5E7EB]">
                  <span>{docMeta.totalLabel}</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(invoiceOrder.grandTotal)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="w-full py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg cursor-pointer"
              >
                Close Summary
              </button>
            </div>
          </div>
        );
      })()}

      {/* Self-Service Return Modal */}
      {returnTargetOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setReturnTargetOrder(null)}
          />
          <form
            onSubmit={handleSubmitReturn}
            className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#111315]">
                  Request Return · {returnTargetOrder.id}
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Pickup scheduled from {returnTargetOrder.customer.city} (
                  {returnTargetOrder.customer.pinCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReturnTargetOrder(null)}
                className="p-1 text-[#525860]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#111315] mb-1">
                  Reason for Return
                </label>
                <select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                >
                  {RETURN_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111315] mb-1">
                  Preferred Resolution
                </label>
                <select
                  value={returnResolution}
                  onChange={(e) =>
                    setReturnResolution(
                      e.target.value as ReturnRequest['resolution']
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                >
                  <option value="Mock Refund Adjustment">
                    Mock Refund Adjustment
                  </option>
                  <option value="Replacement Dispatch (Mock)">
                    Replacement Dispatch from Nearest Hub (Mock)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111315] mb-1">
                  Additional Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Share packaging condition or preferred pickup slot..."
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setReturnTargetOrder(null)}
                className="flex-1 py-2.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Submit Return</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
