import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Mail,
  MessageSquare,
  Search,
  ShoppingBag,
  ShoppingCart,
  Users,
} from 'lucide-react';
import {
  AdminCustomerRecord,
  CustomerSegment,
  FirstOrderSubscriber,
} from '../../types/store';
import { formatINR } from '../../utils/commerce';

interface Props {
  customers: AdminCustomerRecord[];
  subscribers: FirstOrderSubscriber[];
  onBlockCustomer: (customerId: string, reason: string) => Promise<void>;
  onUnblockCustomer: (customerId: string) => Promise<void>;
}

type CustomerTab = CustomerSegment | 'leads';

export function AdminCustomersPanel({
  customers,
  subscribers,
  onBlockCustomer,
  onUnblockCustomer,
}: Props) {
  const [segment, setSegment] = useState<CustomerTab>('registered');
  const [search, setSearch] = useState('');
  const [blockTarget, setBlockTarget] = useState<AdminCustomerRecord | null>(null);
  const [blockReason, setBlockReason] = useState('Repeated COD refusal / policy review');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      registered: customers.length,
      purchased: customers.filter((c) => c.completedOrderCount > 0).length,
      abandoned: customers.filter((c) => c.abandonedCartItems.length > 0).length,
      blocked: customers.filter((c) => c.isBlocked).length,
      leads: subscribers.length,
    }),
    [customers, subscribers]
  );

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (segment === 'purchased' && c.completedOrderCount === 0) return false;
      if (segment === 'abandoned' && c.abandonedCartItems.length === 0) return false;
      if (segment === 'blocked' && !c.isBlocked) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.defaultPin.includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [customers, segment, search]);

  const handleConfirmBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTarget) return;
    setBusyId(blockTarget.id);
    setError(null);
    setNotice(null);
    try {
      await onBlockCustomer(blockTarget.id, blockReason.trim());
      setNotice(`Blocked ${blockTarget.email} on this store and revoked active sessions.`);
      setBlockTarget(null);
      setBlockReason('Repeated COD refusal / policy review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to block customer.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (c: AdminCustomerRecord) => {
    setBusyId(c.id);
    setError(null);
    setNotice(null);
    try {
      await onUnblockCustomer(c.id);
      setNotice(`Unblocked ${c.email}. They may sign in and place orders again.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unblock customer.');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: { id: CustomerTab; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'registered', label: 'Registered', count: counts.registered, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'purchased', label: 'Purchased', count: counts.purchased, icon: <ShoppingBag className="w-3.5 h-3.5" /> },
    { id: 'abandoned', label: 'Abandoned Carts', count: counts.abandoned, icon: <ShoppingCart className="w-3.5 h-3.5" /> },
    { id: 'blocked', label: 'Blocked List', count: counts.blocked, icon: <Ban className="w-3.5 h-3.5" /> },
    { id: 'leads', label: '10% Popup Leads', count: counts.leads, icon: <Mail className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111315]">
          Customers &amp; Segments
        </h1>
        <p className="text-xs text-[#525860] mt-1">
          Registered buyers, abandoned carts, store-specific blocked accounts, and first-order 10% popup signups.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg text-xs text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Segment Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSegment(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                segment === t.id
                  ? 'bg-[#111315] text-white border-[#111315]'
                  : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:border-[#111315]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                  segment === t.id ? 'bg-white/20 text-white' : 'bg-[#F3F4F6] text-[#111315]'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {segment !== 'leads' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone, PIN..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#D1D5DB] rounded-lg"
            />
          </div>
        )}
      </div>

      {segment === 'abandoned' && (
        <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] flex items-start gap-2">
          <MessageSquare className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            WhatsApp OTP &amp; recovery reminders are <strong>Disconnected</strong> in this preview. Clicking &ldquo;Preview Reminder&rdquo; logs a safe demo toast instead of sending any message.
          </span>
        </div>
      )}

      {segment === 'leads' ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="bg-[#F8F9FA] text-[#6B7280] font-semibold">
                <tr>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Coupon Issued</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-5 py-3 text-right">Captured</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F1F1]">
                {subscribers.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAFAFA]">
                    <td className="px-5 py-3 font-medium text-[#111315]">{s.contact}</td>
                    <td className="px-4 py-3 uppercase text-[11px] text-[#525860]">{s.channel}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#0F5132]">
                      {s.promoCode}
                    </td>
                    <td className="px-4 py-3 text-[#525860]">{s.source}</td>
                    <td className="px-5 py-3 text-right text-[#6B7280] tabular-nums">
                      {new Date(s.createdAt).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))}
                {subscribers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#6B7280]">
                      No first-order popup signups recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-[#F8F9FA] text-[#6B7280] font-semibold">
                <tr>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-4 py-3">Location / PIN</th>
                  <th className="px-4 py-3">Orders &amp; Spent</th>
                  <th className="px-4 py-3">
                    {segment === 'abandoned' ? 'Cart Items' : 'Status'}
                  </th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F1F1]">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAFAFA] align-top">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#111315]">{c.name}</p>
                      <p className="text-[11px] text-[#525860]">{c.email}</p>
                      <p className="text-[11px] font-mono text-[#6B7280]">{c.phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-[#525860]">
                      <p>
                        {c.city}, {c.state}
                      </p>
                      <p className="font-mono text-[11px] text-[#111315]">{c.defaultPin}</p>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums">
                      <p className="font-semibold text-[#111315]">
                        {formatINR(c.totalSpent)}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {c.orderCount} total · {c.completedOrderCount} active/done
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      {segment === 'abandoned' ? (
                        <div className="space-y-1">
                          <p className="font-semibold text-[#92400E] tabular-nums">
                            {formatINR(c.abandonedCartValue)} ({c.abandonedCartItems.length} SKU)
                          </p>
                          {c.abandonedCartItems.slice(0, 2).map((item) => (
                            <p key={item.variantId} className="text-[11px] text-[#525860]">
                              {item.quantity}× {item.productName}
                            </p>
                          ))}
                        </div>
                      ) : c.isBlocked ? (
                        <div className="space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] font-semibold">
                            Blocked (Store Only)
                          </span>
                          <p className="text-[11px] text-[#6B7280] max-w-[220px]">
                            {c.blockedReason}
                          </p>
                        </div>
                      ) : c.completedOrderCount > 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] font-semibold">
                          Purchased Buyer
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded bg-[#F3F4F6] text-[#4B5563] font-medium">
                          Registered Only
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {segment === 'abandoned' && (
                        <button
                          type="button"
                          onClick={() =>
                            setNotice(
                              `Demo preview: simulated WhatsApp reminder queued for ${c.name} (${formatINR(c.abandonedCartValue)} cart). No live message sent.`
                            )
                          }
                          className="px-2.5 py-1.5 text-[11px] font-semibold border border-[#D1D5DB] rounded-lg hover:border-[#0F5132] cursor-pointer"
                        >
                          Preview Reminder
                        </button>
                      )}
                      {c.isBlocked ? (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleUnblock(c)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0F5132] border border-[#0F5132]/30 bg-[#ECFDF5] hover:bg-[#D1FAE5] rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          Unblock
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => setBlockTarget(c)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-[#991B1B] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          Block
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#6B7280]">
                      No customers match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Block customer confirmation modal */}
      {blockTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBlock}
            className="w-full max-w-md bg-white rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <h2 className="font-display text-lg font-bold text-[#111315]">
              Block Customer on This Store
            </h2>
            <p className="text-xs text-[#525860] leading-relaxed">
              Blocking <strong>{blockTarget.name}</strong> ({blockTarget.email}) revokes their active sessions and prevents future sign-in or checkout on Manogyam only. This action is audited and reversible.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#111315] mb-1">
                Reason for store block
              </label>
              <textarea
                required
                minLength={4}
                maxLength={240}
                rows={3}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-[#525860] border border-[#D1D5DB] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === blockTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {busyId === blockTarget.id ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
