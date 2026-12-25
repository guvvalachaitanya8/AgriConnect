import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NegotiationPanel } from '../components/NegotiationPanel.tsx';
import { NewListingModal } from '../components/NewListingModal.tsx';
import { OrdersPanel } from '../components/OrdersPanel.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { TELANGANA_DISTRICTS } from '../shared/locations.ts';
import { formatINR } from '../shared/units.ts';

type Tab = 'overview' | 'listings' | 'offers' | 'orders' | 'notifications' | 'profile' | 'admin';

export function DashboardPage() {
  const { appUser, farmerProfile, distributorProfile, loading, signIn, signOutUser, refreshProfile, setUnreadNotifications } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Tab>('overview');
  const [showNewListing, setShowNewListing] = useState(false);

  // Profile form states
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('');
  const [mandal, setMandal] = useState('');
  const [village, setVillage] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('Wholesaler');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const farmerDash = useQuery({
    queryKey: ['farmer-dashboard'],
    enabled: Boolean(appUser && appUser.role === 'farmer'),
    queryFn: async () => (await authFetch('/api/v1/farmers/dashboard')).json(),
  });

  const farmerListings = useQuery({
    queryKey: ['farmer-listings'],
    enabled: Boolean(appUser && (appUser.role === 'farmer' || appUser.role === 'admin')),
    queryFn: async () => (await authFetch('/api/v1/farmers/listings')).json(),
  });

  const distDash = useQuery({
    queryKey: ['distributor-dashboard'],
    enabled: Boolean(appUser && appUser.role === 'distributor'),
    queryFn: async () => (await authFetch('/api/v1/distributors/dashboard')).json(),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    enabled: Boolean(appUser && tab === 'notifications'),
    queryFn: async () => (await authFetch('/api/v1/notifications')).json(),
  });

  const adminDash = useQuery({
    queryKey: ['admin-dashboard'],
    enabled: Boolean(appUser && appUser.role === 'admin'),
    queryFn: async () => (await authFetch('/api/v1/admin/dashboard')).json(),
  });

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="h-64 rounded-xl bg-[#EAECE0] dark:bg-[#16241D] animate-pulse" />
      </div>
    );
  }

  if (!appUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-white">
          Sign in to access your dashboard
        </h1>
        <p className="text-sm text-[#4F6255] dark:text-[#98ABA0]">
          Manage crop listings, respond to distributor offers, track confirmed orders, or verify marketplace accounts.
        </p>
        <button
          type="button"
          onClick={signIn}
          className="px-6 py-3 rounded-lg bg-[#123B2A] text-white font-semibold text-sm hover:bg-[#0E2F21] cursor-pointer"
        >
          {t.nav.signIn}
        </button>
      </div>
    );
  }

  const isFarmer = appUser.role === 'farmer';
  const isDistributor = appUser.role === 'distributor';
  const isAdmin = appUser.role === 'admin';

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'overview', label: t.dashboard.overview },
    ...(isFarmer ? [{ id: 'listings' as Tab, label: t.dashboard.myListings }] : []),
    { id: 'offers', label: t.dashboard.myOffers },
    { id: 'orders', label: t.dashboard.myOrders },
    { id: 'notifications', label: t.dashboard.notifications },
    { id: 'profile', label: t.dashboard.profile },
    ...(isAdmin ? [{ id: 'admin' as Tab, label: 'Admin Controls' }] : []),
  ];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const endpoint = isDistributor ? '/api/v1/distributors/profile' : '/api/v1/farmers/profile';
    const payload = isDistributor
      ? {
          fullName: fullName || appUser.fullName,
          phone: phone || appUser.phone || '',
          businessName: businessName || String(distributorProfile?.businessName || `${appUser.fullName} Agro`),
          businessType,
          state: 'Telangana',
          district: district || String(distributorProfile?.district || 'Hyderabad'),
          serviceRadiusKm: 120,
        }
      : {
          fullName: fullName || appUser.fullName,
          phone: phone || appUser.phone || '',
          state: 'Telangana',
          district: district || String(farmerProfile?.district || 'Rangareddy'),
          mandal: mandal || String(farmerProfile?.mandal || ''),
          village: village || String(farmerProfile?.village || ''),
        };

    const res = await authFetch(endpoint, { method: 'PUT', body: JSON.stringify(payload) });
    if (res.ok) {
      await refreshProfile();
      setProfileMsg('Profile saved.');
    } else {
      const b = await res.json().catch(() => ({}));
      setProfileMsg(b.error || 'Could not save profile.');
    }
  };

  const handleMarkAllRead = async () => {
    await authFetch('/api/v1/notifications/read-all', { method: 'POST' });
    setUnreadNotifications(0);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleSyncPrices = async () => {
    setSyncMessage(null);
    const res = await authFetch('/api/v1/admin/market-prices/sync', { method: 'POST' });
    const data = await res.json();
    setSyncMessage(data.message || 'Sync complete.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCDFD2] dark:border-[#22342B] pb-6">
        <div>
          <p className="text-xs text-[#5B6E61] dark:text-[#90A498] capitalize">
            {appUser.role} Account · {appUser.isVerified ? t.common.verified : t.common.pendingVerification}
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#123B2A] dark:text-white mt-0.5">
            {isFarmer ? t.dashboard.farmerTitle : isDistributor ? t.dashboard.distributorTitle : t.dashboard.adminTitle}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isFarmer && (
            <button
              type="button"
              onClick={() => setShowNewListing(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0E2F21] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.dashboard.sellCrop}
            </button>
          )}
          {isDistributor && (
            <Link
              to="/marketplace"
              className="inline-flex items-center px-4 py-2.5 rounded-lg bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0E2F21]"
            >
              Browse Crops
            </Link>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.nav.signOut}
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[#ECEEE4] dark:border-[#1E2E26]">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'border-[#123B2A] dark:border-[#65A30D] text-[#123B2A] dark:text-white'
                : 'border-transparent text-[#5B6E61] dark:text-[#90A498] hover:text-[#123B2A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {isFarmer && (
              <>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">{t.dashboard.activeListings}</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold text-[#123B2A] dark:text-white">
                    {farmerDash.data?.stats?.activeListings ?? 0}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">{t.dashboard.pendingOffers}</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold text-[#123B2A] dark:text-[#A3E635]">
                    {farmerDash.data?.stats?.pendingOffers ?? 0}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">{t.dashboard.confirmedOrders}</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold text-[#123B2A] dark:text-white">
                    {farmerDash.data?.stats?.confirmedOrders ?? 0}
                  </div>
                </div>
              </>
            )}

            {isDistributor && (
              <>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">{t.dashboard.availableLots}</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold text-[#123B2A] dark:text-white">
                    {distDash.data?.stats?.availableListings ?? 0}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">{t.dashboard.pendingOffers}</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold text-[#123B2A] dark:text-[#A3E635]">
                    {distDash.data?.stats?.activeOffers ?? 0}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">Confirmed Purchases</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold text-[#123B2A] dark:text-white">
                    {distDash.data?.stats?.confirmedPurchases ?? 0}
                  </div>
                </div>
              </>
            )}

            {isAdmin && (
              <>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">Total Users</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold">
                    {adminDash.data?.stats?.totalUsers ?? 0}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">Total Listings</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold">
                    {adminDash.data?.stats?.totalListings ?? 0}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-5">
                  <div className="text-xs text-[#6B7E71]">Total Orders</div>
                  <div className="mt-1 font-mono tabular-nums text-3xl font-semibold">
                    {adminDash.data?.stats?.totalOrders ?? 0}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-6">
              <h2 className="text-base font-semibold text-[#123B2A] dark:text-white">Quick Actions</h2>
              <div className="mt-4 flex flex-wrap gap-3">
                {isFarmer && (
                  <button
                    type="button"
                    onClick={() => setShowNewListing(true)}
                    className="px-4 py-2 rounded-lg bg-[#65A30D] text-[#0B140F] text-sm font-semibold cursor-pointer"
                  >
                    Upload New Harvest
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('offers')}
                  className="px-4 py-2 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium cursor-pointer"
                >
                  Open Negotiations
                </button>
                <Link
                  to="/market-prices"
                  className="px-4 py-2 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium"
                >
                  Check Mandi Prices
                </Link>
              </div>
            </div>

            <div className="bg-white dark:bg-[#13201A] rounded-xl border border-[#DCDFD2] dark:border-[#22342B] p-6">
              <h2 className="text-base font-semibold text-[#123B2A] dark:text-white">Account Snapshot</h2>
              <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0]">
                Signed in as <strong>{appUser.fullName}</strong> ({appUser.email}).
                {isFarmer && farmerProfile?.district ? ` Operating in ${String(farmerProfile.district)}, Telangana.` : ''}
                {isDistributor && distributorProfile?.businessName
                  ? ` Business: ${String(distributorProfile.businessName)}.`
                  : ''}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* FARMER LISTINGS */}
      {tab === 'listings' && isFarmer && (
        <div className="bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#22342B] text-left text-xs font-medium text-[#5B6E61]">
                  <th className="py-3 px-4">Lot</th>
                  <th className="py-3 px-4">Crop</th>
                  <th className="py-3 px-4">District</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4 text-right">Asking</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {(farmerListings.data?.listings ?? []).map((lot: Record<string, unknown>) => (
                  <tr key={String(lot['id'])} className="border-b last:border-b-0 border-[#F0F2EA] dark:border-[#1D2D25]">
                    <td className="py-3.5 px-4 font-medium">{String(lot['title'])}</td>
                    <td className="py-3.5 px-4">{String(lot['cropName'])}</td>
                    <td className="py-3.5 px-4">{String(lot['district'])}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {Math.round(Number(lot['quantityKgAvailable'])).toLocaleString('en-IN')} kg
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatINR(Number(lot['expectedPricePerKg']), 2)}/kg
                    </td>
                    <td className="py-3.5 px-4 capitalize text-xs">{String(lot['status']).replaceAll('_', ' ')}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/v1/listings/${String(lot['id'])}`, { method: 'DELETE' });
                          await queryClient.invalidateQueries({ queryKey: ['farmer-listings'] });
                        }}
                        className="text-xs text-[#991B1B] dark:text-[#FCA5A5] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(farmerListings.data?.listings ?? []).length === 0 && (
            <div className="p-10 text-center text-sm text-[#5B6E61]">
              You have not listed any crops yet. Click &ldquo;Sell Your Crop&rdquo; to publish a harvest.
            </div>
          )}
        </div>
      )}

      {tab === 'offers' && <NegotiationPanel />}
      {tab === 'orders' && <OrdersPanel />}

      {/* NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t.dashboard.notifications}</h2>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-xs font-medium text-[#123B2A] dark:text-[#84CC16] hover:underline cursor-pointer"
            >
              {t.common.markAllRead}
            </button>
          </div>
          <div className="divide-y divide-[#ECEEE4] dark:divide-[#22342B]">
            {(notificationsQuery.data?.notifications ?? []).map((n: Record<string, unknown>) => (
              <div key={String(n['id'])} className={`py-3 ${n['isRead'] ? 'opacity-65' : ''}`}>
                <div className="text-sm font-semibold">{String(n['title'])}</div>
                <div className="text-xs text-[#4F6255] dark:text-[#98ABA0] mt-0.5">{String(n['body'])}</div>
              </div>
            ))}
            {(notificationsQuery.data?.notifications ?? []).length === 0 && (
              <p className="py-6 text-sm text-[#5B6E61]">No notifications yet.</p>
            )}
          </div>
        </div>
      )}

      {/* PROFILE */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-xl bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-6 space-y-4"
        >
          <h2 className="text-lg font-semibold">Profile Settings</h2>
          {profileMsg && (
            <div className="rounded-lg bg-[#EEF4EB] dark:bg-[#1A2E23] p-3 text-xs text-[#123B2A] dark:text-[#A3E635]">
              {profileMsg}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              defaultValue={appUser.fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone (private, never shown publicly)</label>
            <input
              type="text"
              defaultValue={appUser.phone || ''}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Primary District (Telangana)</label>
            <select
              defaultValue={String(farmerProfile?.district || distributorProfile?.district || 'Rangareddy')}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
            >
              {TELANGANA_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>{d.name}</option>
              ))}
            </select>
          </div>
          {isFarmer && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Mandal</label>
                <input
                  type="text"
                  defaultValue={String(farmerProfile?.mandal || '')}
                  onChange={(e) => setMandal(e.target.value)}
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Village</label>
                <input
                  type="text"
                  defaultValue={String(farmerProfile?.village || '')}
                  onChange={(e) => setVillage(e.target.value)}
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          )}
          {isDistributor && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Business Name</label>
                <input
                  type="text"
                  defaultValue={String(distributorProfile?.businessName || '')}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Business Type</label>
                <select
                  defaultValue={String(distributorProfile?.businessType || 'Wholesaler')}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                >
                  <option value="Wholesaler">Wholesaler</option>
                  <option value="Retailer">Retailer</option>
                  <option value="Processor">Processor</option>
                  <option value="Exporter">Exporter</option>
                  <option value="FPO Buyer">FPO Buyer</option>
                </select>
              </div>
            </div>
          )}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0E2F21] cursor-pointer"
          >
            {t.dashboard.saveChanges}
          </button>
        </form>
      )}

      {/* ADMIN CONSOLE */}
      {tab === 'admin' && isAdmin && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Market Price Sync</h2>
              <p className="text-xs text-[#6B7E71]">
                {syncMessage || 'Pull latest Telangana records from data.gov.in AGMARKNET when API key is set.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSyncPrices}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Mandi Prices
            </button>
          </div>

          <div className="bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] overflow-hidden">
            <div className="p-4 border-b border-[#ECEEE4] dark:border-[#22342B] font-semibold text-sm">
              User Verification & Accounts
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] dark:border-[#22342B] text-left text-[#5B6E61]">
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Verified</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(adminDash.data?.users ?? []).map((u: Record<string, unknown>) => (
                    <tr key={String(u['id'])} className="border-b last:border-b-0 border-[#F0F2EA] dark:border-[#1D2D25]">
                      <td className="py-3 px-4 font-medium">{String(u['fullName'])}</td>
                      <td className="py-3 px-4 capitalize">{String(u['role'])}</td>
                      <td className="py-3 px-4">{u['isVerified'] ? 'Verified' : 'Pending'}</td>
                      <td className="py-3 px-4 text-right space-x-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await authFetch(`/api/v1/admin/users/${String(u['id'])}/verify`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isVerified: !u['isVerified'] }),
                            });
                            await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
                          }}
                          className="text-[#123B2A] dark:text-[#84CC16] font-medium hover:underline cursor-pointer"
                        >
                          {u['isVerified'] ? 'Unverify' : 'Verify'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showNewListing && (
        <NewListingModal
          defaultDistrict={String(farmerProfile?.district || 'Rangareddy')}
          onClose={() => setShowNewListing(false)}
          onCreated={async () => {
            await queryClient.invalidateQueries({ queryKey: ['farmer-listings'] });
            await queryClient.invalidateQueries({ queryKey: ['farmer-dashboard'] });
            await queryClient.invalidateQueries({ queryKey: ['marketplace-listings'] });
          }}
        />
      )}
    </div>
  );
}
