import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CropImage } from '../components/CropImage.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { TELANGANA_DISTRICTS } from '../shared/locations.ts';
import { formatINR } from '../shared/units.ts';

interface ListingItem {
  id: string;
  title: string;
  varietyName: string;
  quantityKgAvailable: number;
  qualityGrade: string;
  harvestDate: string;
  expectedPricePerKg: number;
  district: string;
  mandal: string;
  status: string;
  distanceKm: number | null;
  crop: { id: string; name: string; nameTe: string; category: string };
  farmer: { name: string; isVerified: boolean; isSampleListing: boolean };
  images: Array<{ imageUrl: string }>;
}

export function MarketplacePage() {
  const { t, language } = useLanguage();
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const [cropId, setCropId] = useState('');
  const [grade, setGrade] = useState('');
  const [maxPriceKg, setMaxPriceKg] = useState('');
  const [sort, setSort] = useState('newest');
  const [nearDistrict, setNearDistrict] = useState('');
  const [radiusKm, setRadiusKm] = useState('150');

  const cropsQuery = useQuery({
    queryKey: ['crops'],
    queryFn: async () => {
      const res = await fetch('/api/v1/crops');
      return res.json() as Promise<{
        crops: Array<{ id: string; name: string; nameTe: string; category: string }>;
      }>;
    },
  });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (district) params.set('district', district);
    if (cropId) params.set('cropId', cropId);
    if (grade) params.set('grade', grade);
    if (maxPriceKg) params.set('maxPriceKg', maxPriceKg);
    if (sort) params.set('sort', sort);
    if (nearDistrict) {
      params.set('nearDistrict', nearDistrict);
      params.set('radiusKm', radiusKm || '150');
    }
    return params.toString();
  }, [search, district, cropId, grade, maxPriceKg, sort, nearDistrict, radiusKm]);

  const listingsQuery = useQuery({
    queryKey: ['marketplace-listings', queryString],
    queryFn: async () => {
      const res = await fetch(`/api/v1/listings?${queryString}`);
      if (!res.ok) throw new Error('Unable to load listings.');
      return res.json() as Promise<{ listings: ListingItem[]; total: number }>;
    },
  });

  const resetFilters = () => {
    setSearch('');
    setDistrict('');
    setCropId('');
    setGrade('');
    setMaxPriceKg('');
    setSort('newest');
    setNearDistrict('');
    setRadiusKm('150');
  };

  const listings = listingsQuery.data?.listings ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="max-w-2xl mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#123B2A] dark:text-[#EBF1EC]">
          {t.marketplace.title}
        </h1>
        <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0]">
          {t.marketplace.subtitle}
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-4 sm:p-5 mb-8 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="w-4 h-4 text-[#6B7E71] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.marketplace.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] focus:outline-none focus:ring-2 focus:ring-[#123B2A]/30"
            />
          </div>

          <select
            value={cropId}
            onChange={(e) => setCropId(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612]"
          >
            <option value="">{t.marketplace.allCrops}</option>
            {(cropsQuery.data?.crops ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {language === 'te' ? c.nameTe : c.name}
              </option>
            ))}
          </select>

          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612]"
          >
            <option value="">{t.marketplace.allDistricts}</option>
            {TELANGANA_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {language === 'te' ? d.nameTe : d.name}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612]"
          >
            <option value="newest">{t.marketplace.sortNewest}</option>
            <option value="price_asc">{t.marketplace.sortPriceAsc}</option>
            <option value="price_desc">{t.marketplace.sortPriceDesc}</option>
            <option value="qty_desc">{t.marketplace.sortQtyDesc}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#ECEEE4] dark:border-[#1E2E26] text-xs">
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FFFFFF] dark:bg-[#0D1612]"
          >
            <option value="">{t.marketplace.allGrades}</option>
            <option value="A+">Grade A+</option>
            <option value="A">Grade A</option>
            <option value="B">Grade B</option>
            <option value="C">Grade C</option>
          </select>

          <input
            type="number"
            min="1"
            value={maxPriceKg}
            onChange={(e) => setMaxPriceKg(e.target.value)}
            placeholder="Max ₹/kg"
            className="w-28 px-3 py-1.5 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FFFFFF] dark:bg-[#0D1612] tabular-nums"
          />

          <select
            value={nearDistrict}
            onChange={(e) => setNearDistrict(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FFFFFF] dark:bg-[#0D1612]"
          >
            <option value="">Distance from district...</option>
            {TELANGANA_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>Near {d.name}</option>
            ))}
          </select>

          {nearDistrict && (
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FFFFFF] dark:bg-[#0D1612]"
            >
              <option value="50">Within 50 km</option>
              <option value="100">Within 100 km</option>
              <option value="150">Within 150 km</option>
              <option value="250">Within 250 km</option>
            </select>
          )}

          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto font-medium text-[#123B2A] dark:text-[#84CC16] hover:underline cursor-pointer"
          >
            {t.marketplace.resetFilters}
          </button>
        </div>
      </div>

      {listingsQuery.isError && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4 text-sm text-amber-900 dark:text-amber-200 mb-6">
          {t.common.errorGeneric}
        </div>
      )}

      {listingsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-80 rounded-xl bg-[#EAECE0] dark:bg-[#16241D] animate-pulse" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="rounded-xl border border-[#DCDFD2] dark:border-[#22342B] bg-white dark:bg-[#13201A] p-14 text-center">
          <h3 className="text-lg font-semibold text-[#123B2A] dark:text-white">
            {t.marketplace.noResults}
          </h3>
          <p className="mt-1 text-sm text-[#5B6E61] dark:text-[#98ABA0]">
            {t.marketplace.noResultsSub}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 rounded-lg bg-[#123B2A] text-white text-sm font-medium cursor-pointer"
          >
            {t.marketplace.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((lot) => (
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
                  {lot.distanceKm !== null && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>~{lot.distanceKm} km</span>
                    </>
                  )}
                  {lot.farmer.isVerified && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="text-[#3F7A18] dark:text-[#84CC16]">{t.common.verified}</span>
                    </>
                  )}
                </div>

                <h2 className="mt-1.5 text-lg font-semibold text-[#123B2A] dark:text-white leading-snug">
                  {lot.title}
                </h2>
                <p className="text-xs text-[#5B6E61] dark:text-[#90A498] mt-1">
                  {language === 'te' ? lot.crop.nameTe : lot.crop.name} · {lot.varietyName} · Harvested {lot.harvestDate}
                </p>

                <div className="mt-auto pt-4 flex items-baseline justify-between border-t border-[#ECEEE4] dark:border-[#22342B]">
                  <div>
                    <span className="font-mono tabular-nums text-base font-semibold text-[#123B2A] dark:text-[#A3E635]">
                      {formatINR(lot.expectedPricePerKg)}/kg
                    </span>
                    <span className="ml-2 font-mono tabular-nums text-xs text-[#6B7E71] dark:text-[#8BA094]">
                      ({formatINR(lot.expectedPricePerKg * 100)}/qtl)
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-[#4F6255] dark:text-[#98ABA0]">
                    {Math.round(lot.quantityKgAvailable).toLocaleString('en-IN')} kg
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
