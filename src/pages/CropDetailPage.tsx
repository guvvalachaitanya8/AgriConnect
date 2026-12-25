import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CropImage } from '../components/CropImage.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatINR } from '../shared/units.ts';

export function CropDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { appUser, signIn } = useAuth();
  const { t, language } = useLanguage();

  const [selectedImage, setSelectedImage] = useState(0);
  const [offerQty, setOfferQty] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [deliveryPref, setDeliveryPref] = useState('Farm pickup');
  const [offerNotes, setOfferNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const detailQuery = useQuery({
    queryKey: ['listing-detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await fetch(`/api/v1/listings/${id}`);
      if (!res.ok) throw new Error('Listing not found.');
      return res.json() as Promise<{
        listing: {
          id: string;
          title: string;
          varietyName: string;
          description: string;
          quantityKgTotal: number;
          quantityKgAvailable: number;
          qualityGrade: string;
          harvestDate: string;
          availableFrom: string;
          expectedPricePerKg: number;
          state: string;
          district: string;
          mandal: string;
          village: string;
          status: string;
          crop: { id: string; name: string; nameTe: string; category: string };
          farmer: { id: string; name: string; isVerified: boolean; isSampleListing: boolean };
          images: Array<{ id: string; imageUrl: string; caption?: string }>;
        };
        referencePrices: Array<{
          market: string;
          district: string;
          arrivalDate: string;
          modalPricePerQuintal: number;
          modalPricePerKg: number;
          isSample: boolean;
        }>;
      }>;
    },
  });

  const listing = detailQuery.data?.listing;
  const referencePrices = detailQuery.data?.referencePrices ?? [];

  const handleOfferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/v1/offers', {
        method: 'POST',
        body: JSON.stringify({
          listingId: listing.id,
          quantityKg: Number(offerQty),
          pricePerKg: Number(offerPrice),
          deliveryPreference: deliveryPref,
          notes: offerNotes,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'error', text: body.error || 'Could not submit offer.' });
      } else {
        setFeedback({
          kind: 'success',
          text: 'Offer submitted and sent to the farmer. Opening your dashboard negotiations...',
        });
        await queryClient.invalidateQueries({ queryKey: ['listing-detail', id] });
        setTimeout(() => navigate('/dashboard'), 1200);
      }
    } catch {
      setFeedback({ kind: 'error', text: 'Network error submitting offer.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (detailQuery.isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-96 rounded-xl bg-[#EAECE0] dark:bg-[#16241D] animate-pulse" />
      </div>
    );
  }

  if (detailQuery.isError || !listing) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">Crop listing not found</h1>
        <Link to="/marketplace" className="mt-4 inline-block text-sm font-medium text-[#123B2A] dark:text-[#84CC16] hover:underline">
          Return to Marketplace
        </Link>
      </div>
    );
  }

  const activeImage = listing.images[selectedImage]?.imageUrl ?? listing.images[0]?.imageUrl;
  const computedTotal =
    Number(offerQty) > 0 && Number(offerPrice) > 0
      ? Number(offerQty) * Number(offerPrice)
      : 0;
  const canSendOffer = appUser && (appUser.role === 'distributor' || appUser.role === 'admin') && appUser.id !== listing.farmer.id;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <Link
        to="/marketplace"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4F6255] dark:text-[#98ABA0] hover:text-[#123B2A] dark:hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Marketplace
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Photos + Description + Mandi Comparison */}
        <div className="lg:col-span-7 space-y-6">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] bg-[#EAECE0] dark:bg-[#192821]">
            <CropImage
              src={activeImage}
              alt={listing.title}
              label={language === 'te' ? listing.crop.nameTe : listing.crop.name}
              className="w-full h-full"
            />
          </div>

          {listing.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {listing.images.map((img, i) => (
                <button
                  key={img.id || i}
                  type="button"
                  onClick={() => setSelectedImage(i)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                    i === selectedImage ? 'border-[#123B2A] dark:border-[#65A30D]' : 'border-transparent'
                  }`}
                >
                  <CropImage src={img.imageUrl} alt={listing.title} className="w-full h-full" />
                </button>
              ))}
            </div>
          )}

          <div className="bg-[#FFFFFF] dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-6">
            <h2 className="text-lg font-semibold text-[#123B2A] dark:text-white">Lot Description</h2>
            <p className="mt-2 text-sm text-[#4F6255] dark:text-[#B5C6BC] leading-relaxed">
              {listing.description || 'Harvested crop lot available for direct pickup or agreed transport.'}
            </p>
            <dl className="mt-6 pt-5 border-t border-[#ECEEE4] dark:border-[#22342B] grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Variety</dt>
                <dd className="font-medium mt-0.5">{listing.varietyName}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Quality Grade</dt>
                <dd className="font-medium mt-0.5">Grade {listing.qualityGrade}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Harvest Date</dt>
                <dd className="font-mono tabular-nums mt-0.5">{listing.harvestDate}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7E71] dark:text-[#8DA195]">District</dt>
                <dd className="font-medium mt-0.5">{listing.district}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Mandal / Village</dt>
                <dd className="font-medium mt-0.5">{[listing.mandal, listing.village].filter(Boolean).join(', ') || 'Shared after confirmation'}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Total Lot Size</dt>
                <dd className="font-mono tabular-nums mt-0.5">{Math.round(listing.quantityKgTotal).toLocaleString('en-IN')} kg</dd>
              </div>
            </dl>
          </div>

          {referencePrices.length > 0 && (
            <div className="bg-[#FFFFFF] dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <h2 className="text-lg font-semibold text-[#123B2A] dark:text-white">
                  Mandi Reference Prices
                </h2>
                <span className="text-xs text-[#6B7E71] dark:text-[#8DA195]">
                  {referencePrices[0].isSample ? 'Sample reference data' : 'AGMARKNET feed'}
                </span>
              </div>
              <div className="divide-y divide-[#ECEEE4] dark:divide-[#22342B]">
                {referencePrices.map((rp, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <span className="font-medium">{rp.market}</span>
                      <span className="text-xs text-[#6B7E71] dark:text-[#8DA195] ml-2">
                        {rp.district} · {rp.arrivalDate}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-medium">
                      {formatINR(rp.modalPricePerKg, 2)}/kg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Purchase / Offer Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-[#FFFFFF] dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-6 space-y-5">
          <div>
            <div className="text-xs text-[#5B6E61] dark:text-[#90A498]">
              <span>{language === 'te' ? listing.crop.nameTe : listing.crop.name}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{listing.district}, {listing.state}</span>
              {listing.farmer.isSampleListing && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{t.common.sampleListing}</span>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#123B2A] dark:text-white leading-tight">
              {listing.title}
            </h1>
            <p className="mt-2 text-xs text-[#5B6E61] dark:text-[#90A498]">
              Listed by {listing.farmer.name} · {listing.farmer.isVerified ? t.common.verified : t.common.pendingVerification} · Private phone hidden until confirmed
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#ECEEE4] dark:border-[#22342B]">
            <div>
              <div className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Asking Price</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#123B2A] dark:text-[#A3E635]">
                {formatINR(listing.expectedPricePerKg)}/kg
              </div>
              <div className="font-mono tabular-nums text-xs text-[#6B7E71] dark:text-[#8DA195]">
                {formatINR(listing.expectedPricePerKg * 100)} / quintal
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7E71] dark:text-[#8DA195]">Available Stock</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#123B2A] dark:text-white">
                {Math.round(listing.quantityKgAvailable).toLocaleString('en-IN')} kg
              </div>
              <div className="text-xs text-[#6B7E71] dark:text-[#8DA195]">
                Partial quantities accepted
              </div>
            </div>
          </div>

          {canSendOffer ? (
            <form onSubmit={handleOfferSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] mb-1">
                    Quantity (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={listing.quantityKgAvailable}
                    value={offerQty}
                    onChange={(e) => setOfferQty(e.target.value)}
                    placeholder={`Up to ${Math.round(listing.quantityKgAvailable)}`}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] mb-1">
                    Your Offer (₹/kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    min="1"
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(e.target.value)}
                    placeholder={String(listing.expectedPricePerKg)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] mb-1">
                  Transport / Pickup Preference
                </label>
                <select
                  value={deliveryPref}
                  onChange={(e) => setDeliveryPref(e.target.value)}
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                >
                  <option value="Farm pickup">Buyer arranges farm pickup</option>
                  <option value="Shared transport">Shared transport cost</option>
                  <option value="Seller delivery">Request seller delivery</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] mb-1">
                  Message to Farmer (optional)
                </label>
                <textarea
                  rows={2}
                  value={offerNotes}
                  onChange={(e) => setOfferNotes(e.target.value)}
                  placeholder="Preferred pickup date, grading notes, or payment schedule..."
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-sm"
                />
              </div>

              {computedTotal > 0 && (
                <div className="flex items-center justify-between text-sm py-2 px-3 rounded-lg bg-[#F5F5E9] dark:bg-[#192821]">
                  <span className="text-[#4F6255] dark:text-[#98ABA0]">Estimated Offer Value</span>
                  <span className="font-mono tabular-nums font-semibold text-[#123B2A] dark:text-white">
                    {formatINR(computedTotal)}
                  </span>
                </div>
              )}

              {feedback && (
                <div
                  className={`rounded-lg p-3 text-xs ${
                    feedback.kind === 'success'
                      ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-[#132C22] dark:text-[#6EE7B7]'
                      : 'bg-[#FEF2F2] text-[#991B1B] dark:bg-[#2F1616] dark:text-[#FCA5A5]'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-lg bg-[#123B2A] text-white font-semibold text-sm hover:bg-[#0E2F21] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting...' : t.marketplace.sendOffer}
              </button>
            </form>
          ) : !appUser ? (
            <div className="space-y-3">
              <p className="text-sm text-[#4F6255] dark:text-[#98ABA0]">
                {t.marketplace.signInToOffer}
              </p>
              <button
                type="button"
                onClick={signIn}
                className="w-full py-3 rounded-lg bg-[#123B2A] text-white font-semibold text-sm hover:bg-[#0E2F21] cursor-pointer"
              >
                {t.nav.signIn}
              </button>
            </div>
          ) : (
            <div className="rounded-lg bg-[#F5F5E9] dark:bg-[#192821] p-4 text-sm text-[#4F6255] dark:text-[#B5C6BC]">
              {appUser.id === listing.farmer.id
                ? 'This is your own crop listing. Manage offers from your Farmer Dashboard.'
                : 'Purchase offers are submitted from Distributor accounts.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
