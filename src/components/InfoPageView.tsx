import {
  AlertCircle,
  ArrowLeft,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Shield,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  BUSINESS_INFO,
  INFO_PAGE_NAV,
  InfoPageId,
  POLICY_DRAFT_BANNER,
  WAREHOUSE_HUB_LIST,
} from '../data/business';

interface InfoPageViewProps {
  page: InfoPageId;
}

const PAGE_TITLES: Record<InfoPageId, { title: string; subtitle: string }> = {
  about: {
    title: 'About MANOGYAM',
    subtitle:
      'Company overview for Manogyam E-Commerce Private Limited and our fitness, sports, and home utility assortment.',
  },
  contact: {
    title: 'Contact & Warehouse Hubs',
    subtitle:
      'Verified customer support contacts and dispatch warehouse addresses in Uttar Pradesh and Karnataka.',
  },
  shipping: {
    title: 'Shipping Policy',
    subtitle:
      'Dispatch timelines, pan-India delivery windows, and dual-hub fulfillment notes based on public manogyam.com terms.',
  },
  returns: {
    title: 'Returns & Refunds Policy',
    subtitle:
      '7-day return/replacement rules, exclusions, cancellation window, and refund processing timeline.',
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle:
      'Overview of customer order data collection, usage, and protection practices for owner review.',
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle:
      'Storefront usage rules, pricing notice, intellectual property, and mock-preview disclaimer.',
  },
};

export function InfoPageView({ page }: InfoPageViewProps) {
  const { setView, openCatalogue } = useStore();
  const meta = PAGE_TITLES[page];

  const navigateInfo = (next: InfoPageId) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 min-w-0">
      <div className="mb-5">
        <button
          type="button"
          onClick={() => {
            setView('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525860] hover:text-[#181A1B] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </button>
      </div>

      {/* Header */}
      <header className="space-y-2 pb-6 border-b border-[#E7E4DE]">
        <p className="text-xs font-semibold text-[#15573E]">
          {BUSINESS_INFO.legalName}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1B] tracking-tight">
          {meta.title}
        </h1>
        <p className="text-sm text-[#525860] max-w-2xl leading-relaxed">
          {meta.subtitle}
        </p>
      </header>

      {/* Draft for Owner Review Banner */}
      <div
        role="note"
        className="mt-6 p-4 bg-[#FFFDF7] border border-[#F2E3BE] rounded-xl flex items-start gap-3 text-xs text-[#5C4410] leading-relaxed"
      >
        <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#7C4A03]">Draft for Owner Review</p>
          <p className="mt-0.5">{POLICY_DRAFT_BANNER}</p>
        </div>
      </div>

      {/* Tab Navigation across Info & Policy pages */}
      <nav
        aria-label="Business information and policies"
        className="mt-6 flex items-center gap-1.5 p-1.5 bg-[#EFECE6] rounded-lg overflow-x-auto no-scrollbar"
      >
        {INFO_PAGE_NAV.map((item) => {
          const active = item.id === page;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateInfo(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-[#181A1B] shadow-xs font-semibold'
                  : 'text-[#525860] hover:text-[#181A1B]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Page Body */}
      <article className="mt-8 bg-white border border-[#E7E4DE] rounded-xl p-5 sm:p-8 space-y-6 text-sm text-[#374151] leading-relaxed">
        {page === 'about' && (
          <>
            <section className="space-y-3">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Who We Are
              </h2>
              <p>
                <strong>{BUSINESS_INFO.brandName}</strong> is operated by{' '}
                <strong>{BUSINESS_INFO.legalName}</strong>. Our public catalogue
                at{' '}
                <a
                  href={BUSINESS_INFO.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#15573E] font-medium hover:underline inline-flex items-center gap-1"
                >
                  manogyam.com
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                focuses on everyday fitness accessories, home gym equipment,
                lifestyle essentials, and kitchen utility products.
              </p>
              <p>
                Core public product lines include foldable push up boards,
                adjustable and countable hand grippers, double toning tubes and
                resistance band kits, speed skipping ropes, tummy trimmers,
                shaker and gym bottles, fitness starter combos, and practical
                home &amp; kitchen appliances such as electric kettles, portable
                blenders, and steamers.
              </p>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                About This Private Storefront Preview
              </h2>
              <p>
                This application is a private B2C pilot preview designed to test
                product browsing, variant selection, dual-warehouse PIN routing,
                and mock checkout workflows before connecting live payment
                gateways, couriers, or final retail inventory feeds.
              </p>
              <p className="text-xs text-[#5C6268]">
                All studio images marked &ldquo;Illustrative demo photo&rdquo;
                are generated visual stand-ins. Prices, stock counts, HSN codes,
                GST slabs, and technical specifications shown in this preview
                are demo placeholders and must be verified against actual
                product packaging before launch.
              </p>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Fulfillment Footprint
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {WAREHOUSE_HUB_LIST.map((hub) => (
                  <div
                    key={hub.id}
                    className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl space-y-1.5 text-xs"
                  >
                    <p className="font-semibold text-[#181A1B]">
                      {hub.displayLabel}
                    </p>
                    <p className="text-[#525860]">{hub.address}</p>
                    <p className="text-[#15573E] font-medium pt-1">
                      <a href={hub.phoneHref} className="hover:underline">
                        {hub.phone}
                      </a>
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <div className="pt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => openCatalogue({ category: 'All', brand: 'All' })}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#181A1B] hover:bg-[#15573E] rounded-lg cursor-pointer"
              >
                Browse Preview Catalogue
              </button>
              <button
                type="button"
                onClick={() => navigateInfo('contact')}
                className="px-4 py-2.5 text-xs font-semibold text-[#181A1B] bg-white border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg cursor-pointer"
              >
                Contact Support
              </button>
            </div>
          </>
        )}

        {page === 'contact' && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#15573E]">
                  <Phone className="w-4 h-4" />
                  <span>Customer Support</span>
                </div>
                <a
                  href={BUSINESS_INFO.supportPhoneHref}
                  className="block font-mono text-sm font-semibold text-[#181A1B] hover:text-[#15573E]"
                >
                  {BUSINESS_INFO.supportPhone}
                </a>
                <p className="text-[11px] text-[#5C6268]">
                  Main customer care helpline
                </p>
              </div>

              <div className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#15573E]">
                  <Mail className="w-4 h-4" />
                  <span>Email Support</span>
                </div>
                <a
                  href={BUSINESS_INFO.supportEmailHref}
                  className="block text-sm font-semibold text-[#181A1B] hover:text-[#15573E] break-all"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>
                <p className="text-[11px] text-[#5C6268]">
                  Orders, product queries &amp; policy requests
                </p>
              </div>

              <div className="p-4 bg-[#FAF8F5] border border-[#E7E4DE] rounded-xl space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5C6268]">
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Support</span>
                </div>
                <p className="text-sm font-semibold text-[#181A1B]">
                  {BUSINESS_INFO.whatsappStatus}
                </p>
                <p className="text-[11px] text-[#5C6268]">
                  Dedicated WhatsApp business line will be linked once active.
                </p>
              </div>
            </section>

            <section className="space-y-4 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Warehouse &amp; Dispatch Locations
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {WAREHOUSE_HUB_LIST.map((hub) => (
                  <div
                    key={hub.id}
                    className="p-5 bg-white border border-[#E7E4DE] rounded-xl space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#15573E] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-[#15573E]">
                          {hub.regionLabel}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#181A1B]">
                          {hub.displayLabel}
                        </h3>
                      </div>
                    </div>
                    <p className="text-xs text-[#4A4F55] leading-relaxed pl-6">
                      {hub.address}
                    </p>
                    <div className="pl-6 pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <a
                        href={hub.phoneHref}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#181A1B] hover:text-[#15573E]"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#15573E]" />
                        {hub.phone}
                      </a>
                      <span className="text-[#6B7280]">{hub.coverage}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="pt-5 border-t border-[#EFECE6] flex items-start gap-2.5 text-xs text-[#5C6268]">
              <Clock className="w-4 h-4 text-[#15573E] shrink-0 mt-0.5" />
              <p>
                <strong>Processing Days:</strong> {BUSINESS_INFO.supportHours}.
                Reference public storefront:{' '}
                <a
                  href={BUSINESS_INFO.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#15573E] font-medium hover:underline"
                >
                  manogyam.com
                </a>
                .
              </p>
            </section>
          </>
        )}

        {page === 'shipping' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-[#15573E] text-xs font-semibold">
                <Truck className="w-4 h-4" />
                <span>Order Processing &amp; Dispatch</span>
              </div>
              <p>
                Based on public <strong>manogyam.com</strong> shipping terms,
                in-stock orders are typically processed within{' '}
                <strong>1–2 business days (Monday to Saturday)</strong>.
              </p>
              <p>
                Estimated pan-India delivery window is{' '}
                <strong>4–9 days</strong> depending on destination PIN code,
                courier partner coverage, and local hub stock availability.
              </p>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Shipping Charges
              </h2>
              <p>
                On the live storefront, shipping charges are calculated at
                checkout based on order value and destination. This private
                preview simulates free standard shipping on orders of ₹999 or
                above (and ₹79 below ₹999) for testing cart calculations — final
                shipping slabs must be confirmed by the business owner prior to
                launch.
              </p>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Dispatch Warehouses
              </h2>
              <ul className="space-y-2 text-xs text-[#4A4F55]">
                {WAREHOUSE_HUB_LIST.map((hub) => (
                  <li key={hub.id}>
                    <strong className="text-[#181A1B]">
                      {hub.displayLabel}:
                    </strong>{' '}
                    {hub.address} (Phone: {hub.phone})
                  </li>
                ))}
              </ul>
              <p className="text-xs text-[#5C6268] pt-1">
                Note: Live courier bookings, AWBs, and SMS tracking updates are
                disabled in this private preview.
              </p>
            </section>
          </>
        )}

        {page === 'returns' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-[#15573E] text-xs font-semibold">
                <RotateCcw className="w-4 h-4" />
                <span>7-Day Return &amp; Replacement Window</span>
              </div>
              <p>
                Based on public <strong>manogyam.com</strong> returns guidance,
                eligible items may be requested for return or replacement within{' '}
                <strong>7 days</strong> of delivery provided they are unused,
                unaltered, in original packaging, and accompanied by proof of
                purchase.
              </p>
            </section>

            <section className="space-y-2.5 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Exclusions
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-[#4A4F55]">
                <li>Damage caused by misuse, improper assembly, or wear and tear.</li>
                <li>Customized or made-to-order goods.</li>
                <li>Items returned without original packaging, tags, or accessories.</li>
                <li>Clearance or promotional items explicitly marked non-returnable.</li>
              </ul>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Refunds &amp; Cancellations
              </h2>
              <p>
                Orders may be cancelled prior to dispatch. Approved refunds are
                typically processed within <strong>7–10 working days</strong> to
                the original payment mode once returned items pass inspection.
              </p>
              <p className="text-xs text-[#5C6268]">
                In this private preview, order cancellations and return requests
                only record simulated status changes inside the demo database —
                no live bank refunds or reverse courier pickups occur. For
                support, contact{' '}
                <a
                  href={BUSINESS_INFO.supportPhoneHref}
                  className="text-[#15573E] font-medium hover:underline"
                >
                  {BUSINESS_INFO.supportPhone}
                </a>{' '}
                or{' '}
                <a
                  href={BUSINESS_INFO.supportEmailHref}
                  className="text-[#15573E] font-medium hover:underline"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>
                .
              </p>
            </section>
          </>
        )}

        {page === 'privacy' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-[#15573E] text-xs font-semibold">
                <Shield className="w-4 h-4" />
                <span>Information We Collect</span>
              </div>
              <p>
                Consistent with public <strong>manogyam.com</strong> privacy
                terms, when customers sign up or place an order, {BUSINESS_INFO.legalName}{' '}
                may collect contact and delivery details including name, shipping
                address, phone number, email address, and basic connection data
                such as IP address for security and fraud prevention.
              </p>
            </section>

            <section className="space-y-2.5 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                How Information Is Used
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-[#4A4F55]">
                <li>Processing and fulfilling orders and GST invoices.</li>
                <li>Coordinating courier delivery and customer support updates.</li>
                <li>Improving catalogue accuracy, storefront speed, and service quality.</li>
                <li>Communicating product offers where permitted by customer consent.</li>
              </ul>
              <p className="pt-2">
                {BUSINESS_INFO.legalName} does not sell or share personal data
                with unauthorized third parties.
              </p>
            </section>

            <section className="space-y-2 pt-5 border-t border-[#EFECE6] text-xs text-[#5C6268]">
              <p>
                <strong>Preview security note:</strong> In this private demo,
                passwords are hashed server-side with scrypt, auth tokens remain
                in browser memory only (not localStorage), and no card details
                or real payment instruments are collected. Please consult legal
                counsel regarding DPDP Act compliance and grievance officer
                disclosures before public launch.
              </p>
            </section>
          </>
        )}

        {page === 'terms' && (
          <>
            <section className="space-y-3">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Eligibility &amp; Use of Site
              </h2>
              <p>
                Based on public <strong>manogyam.com</strong> terms, users
                placing orders must be of legal age to enter into a binding
                contract under Indian law. Content, product copy, photography,
                and branding belonging to {BUSINESS_INFO.legalName} may not be
                copied, redistributed, or resold without prior written
                permission.
              </p>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Pricing, Availability &amp; Changes
              </h2>
              <p>
                Prices, product availability, specifications, services, and
                policy terms may be updated without prior notice prior to order
                confirmation. Orders remain subject to stock verification at our
                dispatch warehouses.
              </p>
            </section>

            <section className="space-y-3 pt-5 border-t border-[#EFECE6]">
              <h2 className="font-display text-lg font-bold text-[#181A1B]">
                Private Preview Disclaimer
              </h2>
              <p className="text-xs sm:text-sm text-[#5C6268]">
                This preview storefront operates strictly in mock/demo mode.
                Generated studio images, unverified MRPs/sale prices, demo stock
                counts, HSN codes, and placeholder specifications do not
                represent binding offers of sale. Contact{' '}
                <a
                  href={BUSINESS_INFO.supportEmailHref}
                  className="text-[#15573E] font-medium hover:underline"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>{' '}
                or{' '}
                <a
                  href={BUSINESS_INFO.supportPhoneHref}
                  className="text-[#15573E] font-medium hover:underline"
                >
                  {BUSINESS_INFO.supportPhone}
                </a>{' '}
                for verified commercial terms.
              </p>
            </section>
          </>
        )}
      </article>
    </main>
  );
}
