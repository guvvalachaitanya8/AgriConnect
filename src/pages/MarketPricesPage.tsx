import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { TELANGANA_DISTRICTS } from '../shared/locations.ts';
import { formatINR, type WeightUnit } from '../shared/units.ts';

function convertFromQuintal(valPerQuintal: number, unit: WeightUnit): number {
  if (unit === 'kg') return Number((valPerQuintal / 100).toFixed(2));
  if (unit === 'tonne') return Math.round(valPerQuintal * 10);
  return Math.round(valPerQuintal);
}

export function MarketPricesPage() {
  const { t } = useLanguage();
  const [unit, setUnit] = useState<WeightUnit>('quintal');
  const [district, setDistrict] = useState('');
  const [commodity, setCommodity] = useState('Tomato');

  const todayQuery = useQuery({
    queryKey: ['market-prices-today', district],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (district) params.set('district', district);
      const res = await fetch(`/api/v1/market-prices/today?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to load prices.');
      return res.json() as Promise<{
        isSample: boolean;
        staleWarning: boolean;
        source: string;
        arrivalDate: string;
        lastUpdated: string;
        prices: Array<{
          id: string;
          commodity: string;
          variety: string;
          district: string;
          market: string;
          minPricePerQuintal: number;
          maxPricePerQuintal: number;
          modalPricePerQuintal: number;
          changePct: number;
        }>;
      }>;
    },
  });

  const historyQuery = useQuery({
    queryKey: ['market-prices-history', commodity],
    queryFn: async () => {
      const res = await fetch(
        `/api/v1/market-prices/history?commodity=${encodeURIComponent(commodity)}`,
      );
      if (!res.ok) throw new Error('Unable to load history.');
      return res.json() as Promise<{
        commodity: string;
        series: Array<{ date: string; minPerQuintal: number; maxPerQuintal: number; modalPerQuintal: number }>;
      }>;
    },
  });

  const chartData = (historyQuery.data?.series ?? []).map((p) => ({
    date: p.date.slice(5),
    modal: convertFromQuintal(p.modalPerQuintal, unit),
    min: convertFromQuintal(p.minPerQuintal, unit),
    max: convertFromQuintal(p.maxPerQuintal, unit),
  }));

  const unitLabel = unit === 'kg' ? '₹/kg' : unit === 'tonne' ? '₹/tonne' : '₹/quintal';
  const commodities = ['Tomato', 'Paddy', 'Red Chilli', 'Turmeric', 'Cotton', 'Maize', 'Onion', 'Groundnut'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#123B2A] dark:text-[#EBF1EC]">
            {t.prices.title}
          </h1>
          <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0]">
            {t.prices.subtitle}
          </p>
        </div>

        {/* Unit Segmented Control */}
        <div className="inline-flex rounded-lg border border-[#DCDFD2] dark:border-[#24372D] p-1 bg-[#FFFFFF] dark:bg-[#13201A] shrink-0">
          {(['kg', 'quintal', 'tonne'] as WeightUnit[]).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUnit(u)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize ${
                unit === u
                  ? 'bg-[#123B2A] text-white dark:bg-[#65A30D] dark:text-[#0B140F]'
                  : 'text-[#4F6255] dark:text-[#98ABA0] hover:text-[#123B2A]'
              }`}
            >
              {u === 'quintal' ? 'Quintal (100 kg)' : u === 'tonne' ? 'Tonne (1,000 kg)' : 'Per kg'}
            </button>
          ))}
        </div>
      </div>

      {todayQuery.data?.staleWarning && (
        <div className="rounded-xl border border-[#E6A23C]/50 bg-[#FFF8EB] dark:bg-[#2A2112] dark:border-[#785620] px-4 py-3 text-sm text-[#784A0A] dark:text-[#F5D391]">
          {t.prices.sampleWarning}
        </div>
      )}

      {/* Trend Chart */}
      <div className="bg-[#FFFFFF] dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-[#123B2A] dark:text-white">
              {t.prices.trendTitle} — {commodity}
            </h2>
            <p className="text-xs text-[#6B7E71] dark:text-[#8DA195]">
              Average Telangana modal rate in {unitLabel}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {commodities.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCommodity(c)}
                className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  commodity === c
                    ? 'bg-[#123B2A] text-white border-[#123B2A] dark:bg-[#65A30D] dark:text-[#0B140F] dark:border-[#65A30D]'
                    : 'border-[#DCDFD2] dark:border-[#24372D] text-[#4F6255] dark:text-[#98ABA0] hover:border-[#123B2A]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="modalFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#65A30D" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#65A30D" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" strokeOpacity={0.5} />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#6B7E71" />
              <YAxis tick={{ fontSize: 12 }} stroke="#6B7E71" />
              <Tooltip
                formatter={(val) => [`${formatINR(Number(val ?? 0), unit === 'kg' ? 2 : 0)}`, `Modal (${unitLabel})`]}
              />
              <Area
                type="monotone"
                dataKey="modal"
                stroke="#123B2A"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#modalFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Price Comparison Table */}
      <div className="bg-[#FFFFFF] dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] overflow-hidden">
        <div className="p-5 border-b border-[#ECEEE4] dark:border-[#22342B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#123B2A] dark:text-white">
              District-wise Market Comparison ({unitLabel})
            </h2>
            <p className="text-xs text-[#6B7E71] dark:text-[#8DA195]">
              Arrival date: {todayQuery.data?.arrivalDate ?? '—'} · Source: {todayQuery.data?.source ?? '—'}
            </p>
          </div>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612]"
          >
            <option value="">All Telangana Districts</option>
            {TELANGANA_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>{d.name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#22342B] text-left text-xs font-medium text-[#5B6E61] dark:text-[#8DA195]">
                <th className="py-3 px-4">Commodity</th>
                <th className="py-3 px-4">Variety</th>
                <th className="py-3 px-4">Market Yard</th>
                <th className="py-3 px-4">District</th>
                <th className="py-3 px-4 text-right">{t.prices.minPrice}</th>
                <th className="py-3 px-4 text-right">{t.prices.modalPrice}</th>
                <th className="py-3 px-4 text-right">{t.prices.maxPrice}</th>
                <th className="py-3 px-4 text-right">{t.prices.change}</th>
              </tr>
            </thead>
            <tbody>
              {(todayQuery.data?.prices ?? []).map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setCommodity(row.commodity)}
                  className="border-b last:border-b-0 border-[#F0F2EA] dark:border-[#1D2D25] hover:bg-[#F9FAF5] dark:hover:bg-[#182720] cursor-pointer"
                >
                  <td className="py-3.5 px-4 font-medium text-[#123B2A] dark:text-white">{row.commodity}</td>
                  <td className="py-3.5 px-4 text-[#4F6255] dark:text-[#98ABA0]">{row.variety}</td>
                  <td className="py-3.5 px-4">{row.market}</td>
                  <td className="py-3.5 px-4 text-[#4F6255] dark:text-[#98ABA0]">{row.district}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {formatINR(convertFromQuintal(row.minPricePerQuintal, unit), unit === 'kg' ? 2 : 0)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#123B2A] dark:text-[#A3E635]">
                    {formatINR(convertFromQuintal(row.modalPricePerQuintal, unit), unit === 'kg' ? 2 : 0)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {formatINR(convertFromQuintal(row.maxPricePerQuintal, unit), unit === 'kg' ? 2 : 0)}
                  </td>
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
      </div>

      <p className="text-xs text-[#6B7E71] dark:text-[#8DA195]">{t.prices.disclaimer}</p>
    </div>
  );
}
