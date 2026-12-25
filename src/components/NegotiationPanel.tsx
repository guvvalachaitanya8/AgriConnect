import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatINR } from '../shared/units.ts';

interface OfferSummary {
  id: string;
  listingId: string;
  listingTitle: string;
  listingDistrict: string;
  listingAvailableKg: number;
  listingExpectedPricePerKg: number;
  cropName: string;
  currentQtyKg: number;
  currentPricePerKg: number;
  currentTotalAmount: number;
  lastActorRole: string;
  status: string;
  farmerName: string;
  distributorName: string;
  expiresAt: string;
  updatedAt: string;
}

export function NegotiationPanel() {
  const { appUser } = useAuth();
  const queryClient = useQueryClient();
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [counterQty, setCounterQty] = useState('');
  const [counterPrice, setCounterPrice] = useState('');
  const [counterMsg, setCounterMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const offersQuery = useQuery({
    queryKey: ['my-offers'],
    queryFn: async () => {
      const res = await authFetch('/api/v1/offers');
      if (!res.ok) throw new Error('Unable to load offers.');
      return res.json() as Promise<{ offers: OfferSummary[] }>;
    },
  });

  const offers = offersQuery.data?.offers ?? [];
  const activeOfferId = selectedOfferId ?? offers[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ['offer-detail', activeOfferId],
    enabled: Boolean(activeOfferId),
    queryFn: async () => {
      const res = await authFetch(`/api/v1/offers/${activeOfferId}`);
      if (!res.ok) throw new Error('Unable to load negotiation history.');
      return res.json() as Promise<{
        offer: OfferSummary;
        listing: { title: string; quantityKgAvailable: number; expectedPricePerKg: number; district: string } | null;
        messages: Array<{
          id: string;
          senderRole: string;
          senderName: string;
          action: string;
          proposedQtyKg: number;
          proposedPricePerKg: number;
          message: string;
          createdAt: string;
        }>;
      }>;
    },
  });

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['my-offers'] });
    await queryClient.invalidateQueries({ queryKey: ['offer-detail', activeOfferId] });
    await queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    await queryClient.invalidateQueries({ queryKey: ['farmer-dashboard'] });
    await queryClient.invalidateQueries({ queryKey: ['distributor-dashboard'] });
    await queryClient.invalidateQueries({ queryKey: ['farmer-listings'] });
  };

  const runAction = async (endpoint: string, payload?: Record<string, unknown>, okMessage = 'Updated.') => {
    if (!activeOfferId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/v1/offers/${activeOfferId}/${endpoint}`, {
        method: 'POST',
        body: payload ? JSON.stringify(payload) : undefined,
      });
      const body = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: body.error || 'Action failed.' });
      } else {
        setFeedback({
          kind: 'ok',
          text:
            endpoint === 'accept' && body.order?.orderNumber
              ? `Order ${body.order.orderNumber} confirmed! Remaining stock: ${body.remainingListingKg} kg.`
              : okMessage,
        });
        setCounterMsg('');
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const activeOffer = detailQuery.data?.offer;
  const isMyTurn =
    activeOffer &&
    appUser &&
    ['pending', 'countered'].includes(activeOffer.status) &&
    appUser.role !== activeOffer.lastActorRole;

  if (offersQuery.isLoading) {
    return <div className="h-64 rounded-xl bg-[#EAECE0] dark:bg-[#16241D] animate-pulse" />;
  }

  if (offers.length === 0) {
    return (
      <div className="rounded-xl border border-[#DCDFD2] dark:border-[#22342B] bg-white dark:bg-[#13201A] p-12 text-center">
        <h3 className="text-lg font-semibold text-[#123B2A] dark:text-white">No active negotiations yet</h3>
        <p className="text-sm text-[#5B6E61] dark:text-[#98ABA0] mt-1">
          {appUser?.role === 'farmer'
            ? 'Distributor offers on your published crop listings will appear here.'
            : 'Browse the marketplace and send your first purchase offer on a harvest lot.'}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Offer list */}
      <div className="lg:col-span-5 space-y-2.5">
        {offers.map((offer) => (
          <button
            key={offer.id}
            type="button"
            onClick={() => {
              setSelectedOfferId(offer.id);
              setCounterQty(String(offer.currentQtyKg));
              setCounterPrice(String(offer.currentPricePerKg));
              setFeedback(null);
            }}
            className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
              activeOfferId === offer.id
                ? 'border-[#123B2A] bg-[#EEF4EB] dark:border-[#65A30D] dark:bg-[#1A2E23]'
                : 'border-[#DCDFD2] dark:border-[#22342B] bg-white dark:bg-[#13201A] hover:border-[#9EB0A2]'
            }`}
          >
            <div className="flex items-baseline justify-between gap-2 text-xs text-[#5B6E61] dark:text-[#90A498]">
              <span className="capitalize font-medium">{offer.status}</span>
              <span className="font-mono tabular-nums">{formatINR(offer.currentTotalAmount)}</span>
            </div>
            <div className="mt-1 font-semibold text-sm text-[#123B2A] dark:text-white truncate">
              {offer.listingTitle}
            </div>
            <div className="mt-0.5 text-xs text-[#4F6255] dark:text-[#98ABA0]">
              {Math.round(offer.currentQtyKg).toLocaleString('en-IN')} kg @ {formatINR(offer.currentPricePerKg, 2)}/kg ·{' '}
              {appUser?.role === 'farmer' ? offer.distributorName : offer.farmerName}
            </div>
          </button>
        ))}
      </div>

      {/* Negotiation thread & actions */}
      <div className="lg:col-span-7 bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-6 space-y-5">
        {activeOffer && (
          <>
            <div className="border-b border-[#ECEEE4] dark:border-[#22342B] pb-4">
              <div className="text-xs text-[#5B6E61] dark:text-[#90A498]">
                Status: <span className="capitalize font-medium">{activeOffer.status}</span>
                {detailQuery.data?.listing && (
                  <span> · {Math.round(detailQuery.data.listing.quantityKgAvailable).toLocaleString('en-IN')} kg left in lot</span>
                )}
              </div>
              <h3 className="mt-1 text-xl font-semibold text-[#123B2A] dark:text-white">
                {detailQuery.data?.listing?.title}
              </h3>
              <div className="mt-2 font-mono tabular-nums text-sm">
                Latest terms: <strong>{Math.round(activeOffer.currentQtyKg).toLocaleString('en-IN')} kg</strong> @{' '}
                <strong>{formatINR(activeOffer.currentPricePerKg, 2)}/kg</strong> ={' '}
                <strong>{formatINR(activeOffer.currentTotalAmount)}</strong>
              </div>
            </div>

            {feedback && (
              <div
                className={`rounded-lg p-3 text-xs ${
                  feedback.kind === 'ok'
                    ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-[#132C22] dark:text-[#6EE7B7]'
                    : 'bg-[#FEF2F2] text-[#991B1B] dark:bg-[#2F1616] dark:text-[#FCA5A5]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Permanent message log */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {(detailQuery.data?.messages ?? []).map((msg) => (
                <div
                  key={msg.id}
                  className="p-3.5 rounded-xl bg-[#F5F5E9] dark:bg-[#192821] text-sm"
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs text-[#5B6E61] dark:text-[#90A498]">
                    <span>
                      <strong className="text-[#123B2A] dark:text-white">{msg.senderName}</strong> ({msg.senderRole}) ·{' '}
                      <span className="capitalize">{msg.action}</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {Math.round(msg.proposedQtyKg)} kg @ {formatINR(msg.proposedPricePerKg, 2)}/kg
                    </span>
                  </div>
                  {msg.message && <p className="mt-1 text-xs text-[#3C4F42] dark:text-[#C4D6C8]">{msg.message}</p>}
                </div>
              ))}
            </div>

            {/* Active controls */}
            {['pending', 'countered'].includes(activeOffer.status) && (
              <div className="pt-4 border-t border-[#ECEEE4] dark:border-[#22342B] space-y-4">
                {isMyTurn ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction('accept')}
                      className="px-5 py-2.5 rounded-lg bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0E2F21] cursor-pointer"
                    >
                      Accept Terms & Confirm Order
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction('reject', undefined, 'Offer declined.')}
                      className="px-4 py-2.5 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium text-[#991B1B] dark:text-[#FCA5A5] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#5B6E61] dark:text-[#98ABA0]">
                    Waiting for the counterparty to accept or counter your last terms.
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(
                      'counter',
                      {
                        quantityKg: Number(counterQty || activeOffer.currentQtyKg),
                        pricePerKg: Number(counterPrice || activeOffer.currentPricePerKg),
                        message: counterMsg,
                      },
                      'Counteroffer recorded and sent.',
                    );
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium mb-1">Counter Qty (kg)</label>
                    <input
                      type="number"
                      min="1"
                      max={detailQuery.data?.listing?.quantityKgAvailable || 100000}
                      value={counterQty || activeOffer.currentQtyKg}
                      onChange={(e) => setCounterQty(e.target.value)}
                      className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Counter Price (₹/kg)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={counterPrice || activeOffer.currentPricePerKg}
                      onChange={(e) => setCounterPrice(e.target.value)}
                      className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-[#65A30D] text-[#0B140F] font-semibold text-sm hover:bg-[#77BD13] cursor-pointer"
                  >
                    Send Counteroffer
                  </button>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={counterMsg}
                      onChange={(e) => setCounterMsg(e.target.value)}
                      placeholder="Optional note explaining your counteroffer..."
                      className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-xs"
                    />
                  </div>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
