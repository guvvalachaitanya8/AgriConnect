import { Link } from 'react-router-dom';

export function HowItWorksPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div>
        <h1 className="font-display text-4xl font-semibold text-[#123B2A] dark:text-white">
          How AgriConnect Works
        </h1>
        <p className="mt-3 text-base text-[#4F6255] dark:text-[#98ABA0]">
          Transparent farmer-to-distributor trading designed around Telangana mandis and farm-gate pickups.
        </p>
      </div>

      <div className="space-y-8 border-t border-[#DCDFD2] dark:border-[#22342B] pt-8">
        <div>
          <div className="font-mono text-sm text-[#65A30D]">01. For Farmers</div>
          <h2 className="text-xl font-semibold mt-1 text-[#123B2A] dark:text-white">
            Compare benchmarks, upload harvest lots, and stay in control of pricing.
          </h2>
          <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
            Before travelling to a distant wholesale yard, review reference mandi rates for your district. List your crop with photographs, harvest date, quality grade, weight in kg/quintals/tonnes, and asking price. Private contact information remains shielded until terms are finalized.
          </p>
        </div>

        <div>
          <div className="font-mono text-sm text-[#65A30D]">02. For Distributors</div>
          <h2 className="text-xl font-semibold mt-1 text-[#123B2A] dark:text-white">
            Source graded produce directly from Telangana growing belts.
          </h2>
          <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
            Filter active lots by crop, variety, district, proximity radius, grade, and asking price. Submit purchase offers for full or partial quantities directly on the listing page and coordinate transport once confirmed.
          </p>
        </div>

        <div>
          <div className="font-mono text-sm text-[#65A30D]">03. Direct Price Negotiation</div>
          <h2 className="text-xl font-semibold mt-1 text-[#123B2A] dark:text-white">
            Permanent offer histories and atomic stock protection.
          </h2>
          <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
            Every offer and counteroffer is recorded in PostgreSQL with an expiry timestamp. When either party accepts the latest terms, stock deduction and order creation occur inside a single locked database transaction to prevent overselling.
          </p>
        </div>
      </div>

      <Link
        to="/marketplace"
        className="inline-block px-6 py-3 rounded-lg bg-[#123B2A] text-white text-sm font-medium hover:bg-[#0E2F21]"
      >
        Explore Active Listings
      </Link>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
      <h1 className="font-display text-4xl font-semibold text-[#123B2A] dark:text-white">
        About AgriConnect
      </h1>
      <p className="text-base text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
        AgriConnect reduces wasted transport trips and intermediary opacity for farmers across Telangana—from tomato belts in Rangareddy and Siddipet to chilli yards in Khammam, turmeric hubs in Nizamabad, paddy regions in Nalgonda, and cotton markets in Adilabad.
      </p>
      <p className="text-base text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
        By combining normalized market-price references, verified participant profiles, bilingual English/Telugu workflows, and recorded offer negotiations, both growers and bulk buyers trade with greater confidence.
      </p>
    </div>
  );
}

export function ContactPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-5">
      <h1 className="font-display text-4xl font-semibold text-[#123B2A] dark:text-white">
        Contact AgriConnect
      </h1>
      <p className="text-sm text-[#4F6255] dark:text-[#98ABA0]">
        For marketplace onboarding, distributor verification, or Telangana FPO partnerships, reach out to our regional operations desk.
      </p>
      <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-6 space-y-2 text-sm">
        <div><strong>Operations Hub:</strong> Hyderabad, Telangana, India</div>
        <div><strong>Support Desk:</strong> support@agriconnect-telangana.example</div>
        <div><strong>Hours:</strong> Monday – Saturday, 07:00 – 19:00 IST</div>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-4">
      <h1 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-white">
        Terms of Trade
      </h1>
      <p className="text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
        Reference mandi rates displayed on AgriConnect are benchmark guides and do not constitute guaranteed distributor bids. Final trade terms—including quantity, price per kg, pickup schedule, and settlement—are strictly determined by the accepted offer recorded in the immutable order agreement.
      </p>
      <p className="text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
        Users must provide accurate harvest grades, quantities, and business registration details. Fraudulent listings or repeated order defaults may result in account suspension.
      </p>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-4">
      <h1 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-white">
        Privacy Policy
      </h1>
      <p className="text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
        AgriConnect protects farmer and buyer privacy by withholding exact street addresses, mobile numbers, and private email addresses from public marketplace listings. Approximate district and mandal information is displayed for discovery until a purchase order is confirmed.
      </p>
    </div>
  );
}
