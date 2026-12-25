import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CropImage } from '../components/CropImage.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { formatINR } from '../shared/units.ts';

interface ListingCardData {
  id: string;
  title: string;
  varietyName: string;
  quantityKgAvailable: number;
  qualityGrade: string;
  expectedPricePerKg: number;
  district: string;
  harvestDate: string;
  crop: { name: string; nameTe: string; category: string };
  farmer: { name: string; isVerified: boolean; isSampleListing: boolean };
  images: Array<{ imageUrl: string; caption?: string }>;
}

const HERO_IMAGE = '/src/assets/images/hero_telangana_harvest_1798192407222.jpg';

export function HomePage() {
  const { t, language } = useLanguage();

  const listingsQuery = useQuery({
    queryKey: ['home-listings'],
    queryFn: async () => {
      const res = await fetch('/api/v1/listings?sort=newest');
      if (!res.ok) throw new Error('Failed to load listings');
      return res.json() as Promise<{ listings: ListingCardData[] }>;
    },
  });

  const pricesQuery = useQuery({
    queryKey: ['home-prices'],
    queryFn: async () => {
      const res = await fetch('/api/v1/market-prices/today');
      if (!res.ok) throw new Error('Failed to load prices');
      return res.json() as Promise<{
        isSample: boolean;
        arrivalDate: string;
        prices: Array<{
          id: string;
          commodity: string;
          district: string;
          market: string;
          modalPricePerQuintal: number;
          modalPricePerKg: number;
          changePct: number;
        }>;
      }>;
    },
  });

  const featured = listingsQuery.data?.listings.slice(0, 3) ?? [];
  const priceHighlights = pricesQuery.data?.prices.slice(0, 5) ?? [];

  return (
    <div>
      {/* 01. Editorial Hero */}
      <section className="relative overflow-hidden bg-[#123B2A]">
        <img
          src={HERO_IMAGE}
          alt="Sunlit agricultural farm fields in Telangana"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0C261B]/92 via-[#0C261B]/72 to-[#0C261B]/25" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#E6A23C] tracking-wide mb-4">
              {t.hero.eyebrow}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white leading-[1.08] tracking-tight">
              {t.hero.title}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#E3ECE6] leading-relaxed max-w-xl">
              {t.hero.subtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/marketplace"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#65A30D] text-[#0B140F] font-semibold text-sm hover:bg-[#77BD13] transition-colors whitespace-nowrap"
              >
                {t.hero.ctaPrimary}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/market-prices"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/40 text-white font-medium text-sm hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                {t.hero.ctaSecondary}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 02. Featured Harvest Lots */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-[#EBF1EC]">
              Available Harvest Lots
            </h2>
            <p className="mt-1.5 text-sm text-[#4F6255] dark:text-[#98ABA0]">
              Freshly listed produce across Telangana districts ready for direct distributor offers.
            </p>
          </div>
          <Link
            to="/marketplace"
            className="text-sm font-semibold text-[#123B2A] dark:text-[#84CC16] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Browse all lots <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {listingsQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-80 rounded-xl bg-[#EAECE0] dark:bg-[#16241D] animate-pulse"
              />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-xl border border-[#DCDFD2] dark:border-[#24372D] bg-white dark:bg-[#13201A] p-10 text-center">
            <p className="text-base font-medium">No crop listings yet.</p>
            <p className="text-sm text-[#5B6E61] dark:text-[#98ABA0] mt-1">
              Sign in as a farmer to publish your first harvest lot.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featured.map((lot) => (
              <Link
                key={lot.id}
                to={`/marketplace/${lot.id}`}
                className="group bg-[#FFFFFF] dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#EAECE0] dark:bg-[#192821]">
                  <CropImage
                    src={lot.images[0]?.imageUrl}
                    alt={lot.title}
                    label={language === 'te' ? lot.crop.nameTe : lot.crop.name}
                    className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs text-[#5B6E61] dark:text-[#90A498]">
                    <span>{lot.district}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Grade {lot.qualityGrade}</span>
                    {lot.farmer.isSampleListing && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{t.common.sampleListing}</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-lg font-semibold text-[#123B2A] dark:text-[#F0F5F2] leading-snug">
                    {lot.title}
                  </h3>
                  <p className="text-xs text-[#5B6E61] dark:text-[#90A498] mt-1">
                    {language === 'te' ? lot.crop.nameTe : lot.crop.name} · {lot.varietyName}
                  </p>
                  <div className="mt-auto pt-4 flex items-baseline justify-between border-t border-[#ECEEE4] dark:border-[#22342B]">
                    <span className="font-mono tabular-nums text-base font-semibold text-[#123B2A] dark:text-[#A3E635]">
                      {formatINR(lot.expectedPricePerKg)}/kg
                    </span>
                    <span className="font-mono tabular-nums text-xs text-[#4F6255] dark:text-[#98ABA0]">
                      {Math.round(lot.quantityKgAvailable).toLocaleString('en-IN')} kg {t.marketplace.available}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 03. How Direct Negotiation Works */}
      <section className="border-y border-[#DCDFD2] dark:border-[#1E2E26] bg-[#FFFFFF] dark:bg-[#101B16]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <h2 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-[#EBF1EC] mb-10">
            Direct trade in three steps
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <div className="font-mono text-sm font-medium text-[#65A30D] mb-2">01</div>
              <h3 className="text-lg font-semibold text-[#123B2A] dark:text-white">
                Check Mandi Benchmarks
              </h3>
              <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
                Compare normalized per-kg and per-quintal reference prices across Warangal, Khammam, Nizamabad, and Bowenpally before setting your asking price.
              </p>
            </div>
            <div>
              <div className="font-mono text-sm font-medium text-[#65A30D] mb-2">02</div>
              <h3 className="text-lg font-semibold text-[#123B2A] dark:text-white">
                Receive & Counter Offers
              </h3>
              <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
                Distributors send quantity and price offers directly. Farmers can accept, decline, or counteroffer with every round permanently recorded.
              </p>
            </div>
            <div>
              <div className="font-mono text-sm font-medium text-[#65A30D] mb-2">03</div>
              <h3 className="text-lg font-semibold text-[#123B2A] dark:text-white">
                Lock Terms & Coordinate Pickup
              </h3>
              <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] leading-relaxed">
                Once accepted, PostgreSQL locks available stock atomically, creates an immutable order record, and shares pickup logistics between buyer and seller.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 04. Mandi Reference Snapshot */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-[#EBF1EC]">
              Telangana Mandi Snapshot
            </h2>
            <p className="mt-1 text-sm text-[#4F6255] dark:text-[#98ABA0]">
              {pricesQuery.data?.isSample
                ? 'Sample reference dataset for development — connect a data.gov.in key for live government rates.'
                : `Updated ${pricesQuery.data?.arrivalDate ?? ''}`}
            </p>
          </div>
          <Link
            to="/market-prices"
            className="text-sm font-semibold text-[#123B2A] dark:text-[#84CC16] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            View full price board <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="overflow-x-auto bg-[#FFFFFF] dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#22342B] text-left text-xs font-medium text-[#5B6E61] dark:text-[#8DA195]">
                <th className="py-3 px-4">Commodity</th>
                <th className="py-3 px-4">Market</th>
                <th className="py-3 px-4">District</th>
                <th className="py-3 px-4 text-right">Modal (₹/qtl)</th>
                <th className="py-3 px-4 text-right">Modal (₹/kg)</th>
                <th className="py-3 px-4 text-right">Daily Change</th>
              </tr>
            </thead>
            <tbody>
              {priceHighlights.map((row) => (
                <tr
                  key={row.id}
                  className="border-b last:border-b-0 border-[#F0F2EA] dark:border-[#1D2D25] hover:bg-[#F9FAF5] dark:hover:bg-[#182720]"
                >
                  <td className="py-3.5 px-4 font-medium text-[#123B2A] dark:text-white">{row.commodity}</td>
                  <td className="py-3.5 px-4 text-[#4F6255] dark:text-[#98ABA0]">{row.market}</td>
                  <td className="py-3.5 px-4 text-[#4F6255] dark:text-[#98ABA0]">{row.district}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">{formatINR(row.modalPricePerQuintal)}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">{formatINR(row.modalPricePerKg, 2)}</td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono tabular-nums font-medium ${
                      row.changePct > 0
                        ? 'text-[#3F7A18] dark:text-[#84CC16]'
                        : row.changePct < 0
                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                          : 'text-[#5B6E61]'
                    }`}
                  >
                    {row.changePct > 0 ? `+${row.changePct}%` : `${row.changePct}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
