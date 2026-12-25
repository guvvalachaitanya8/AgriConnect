import { Menu, Moon, Sun, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { authFetch } from '../lib/firebase.ts';

export function Layout({ children }: { children: ReactNode }) {
  const { appUser, loading, signIn, unreadNotifications, toasts, dismissToast, needsOnboarding, refreshProfile, clearNeedsOnboarding } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Onboarding modal state for brand-new accounts
  const [onboardRole, setOnboardRole] = useState<'farmer' | 'distributor'>('farmer');
  const [onboardDistrict, setOnboardDistrict] = useState('Rangareddy');
  const [onboardBusiness, setOnboardBusiness] = useState('');
  const [onboardBusy, setOnboardBusy] = useState(false);

  const handleLanguageChange = async (lang: 'en' | 'te') => {
    setLanguage(lang);
    if (appUser) {
      await authFetch('/api/v1/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ language: lang }),
      }).catch(() => undefined);
    }
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardBusy(true);
    try {
      const res = await authFetch('/api/v1/auth/onboard', {
        method: 'POST',
        body: JSON.stringify({
          role: onboardRole,
          district: onboardDistrict,
          businessName: onboardRole === 'distributor' ? onboardBusiness : undefined,
          language,
        }),
      });
      if (res.ok) {
        await refreshProfile();
        clearNeedsOnboarding();
        navigate('/dashboard');
      }
    } finally {
      setOnboardBusy(false);
    }
  };

  const navLinks = [
    { to: '/marketplace', label: t.nav.marketplace },
    { to: '/market-prices', label: t.nav.marketPrices },
    { to: '/how-it-works', label: t.nav.howItWorks },
    { to: '/about', label: t.nav.about },
  ];

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5E9] dark:bg-[#0D1612] text-[#26352B] dark:text-[#EBF1EC] transition-colors">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-[#F5F5E9]/95 dark:bg-[#0D1612]/95 backdrop-blur border-b border-[#DCDFD2] dark:border-[#1E2E26]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-2xl font-semibold tracking-tight text-[#123B2A] dark:text-[#E8F3EC] whitespace-nowrap shrink-0"
          >
            {t.brand}
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3C4F42] dark:text-[#B5C6BC]">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  isActive(link.to)
                    ? 'border-[#123B2A] dark:border-[#65A30D] text-[#123B2A] dark:text-white'
                    : 'border-transparent hover:text-[#123B2A] dark:hover:text-white'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            {loading ? (
              <span className="text-xs text-[#5B6E61] dark:text-[#8DA195] whitespace-nowrap shrink-0">
                {t.common.loading}
              </span>
            ) : appUser ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#123B2A] text-white hover:bg-[#0E2F21] dark:bg-[#65A30D] dark:text-[#0B140F] dark:hover:bg-[#77BD13] transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.dashboard}
                {unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
              </Link>
            ) : (
              <button
                type="button"
                onClick={signIn}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#123B2A] text-white hover:bg-[#0E2F21] dark:bg-[#65A30D] dark:text-[#0B140F] dark:hover:bg-[#77BD13] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.signIn}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 -mr-2 text-[#123B2A] dark:text-[#E8F3EC] cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#FFFFFF] dark:bg-[#13201A] border-b border-[#DCDFD2] dark:border-[#1E2E26] px-4 py-4 space-y-3">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-base font-medium text-[#26352B] dark:text-[#EBF1EC]"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#24372D] flex items-center justify-between gap-3">
              {appUser ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center py-2.5 px-4 rounded-lg bg-[#123B2A] text-white text-sm font-medium"
                >
                  {t.nav.dashboard}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signIn();
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#123B2A] text-white text-sm font-medium"
                >
                  {t.nav.signIn}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleLanguageChange(language === 'en' ? 'te' : 'en')}
                className="py-2.5 px-3 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium"
              >
                {language === 'en' ? 'తెలుగు' : 'EN'}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Clean Footer with Language & Theme Controls */}
      <footer className="border-t border-[#DCDFD2] dark:border-[#1E2E26] bg-[#FFFFFF] dark:bg-[#0B120F] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2">
              <div className="font-display text-2xl font-semibold text-[#123B2A] dark:text-[#E8F3EC]">
                {t.brand}
              </div>
              <p className="mt-2 text-sm text-[#4F6255] dark:text-[#98ABA0] max-w-md">
                {t.tagline} Built for Telangana farmers, wholesalers, rice mills, and agricultural distributors.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-lg border border-[#DCDFD2] dark:border-[#24372D] p-0.5 bg-[#F5F5E9] dark:bg-[#13201A]">
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('en')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      language === 'en'
                        ? 'bg-[#FFFFFF] dark:bg-[#23372C] text-[#123B2A] dark:text-white'
                        : 'text-[#5B6E61] dark:text-[#8DA195]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('te')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      language === 'te'
                        ? 'bg-[#FFFFFF] dark:bg-[#23372C] text-[#123B2A] dark:text-white'
                        : 'text-[#5B6E61] dark:text-[#8DA195]'
                    }`}
                  >
                    తెలుగు
                  </button>
                </div>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDFD2] dark:border-[#24372D] text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] hover:bg-[#F5F5E9] dark:hover:bg-[#17261E] transition-colors cursor-pointer"
                >
                  {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                  {theme === 'light' ? t.common.dark : t.common.light}
                </button>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#123B2A] dark:text-[#E8F3EC] mb-3">Platform</h4>
              <ul className="space-y-2 text-sm text-[#4F6255] dark:text-[#98ABA0]">
                <li><Link to="/marketplace" className="hover:text-[#123B2A] dark:hover:text-white">{t.nav.marketplace}</Link></li>
                <li><Link to="/market-prices" className="hover:text-[#123B2A] dark:hover:text-white">{t.nav.marketPrices}</Link></li>
                <li><Link to="/how-it-works" className="hover:text-[#123B2A] dark:hover:text-white">{t.nav.howItWorks}</Link></li>
                <li><Link to="/about" className="hover:text-[#123B2A] dark:hover:text-white">{t.nav.about}</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#123B2A] dark:text-[#E8F3EC] mb-3">Information</h4>
              <ul className="space-y-2 text-sm text-[#4F6255] dark:text-[#98ABA0]">
                <li><Link to="/contact" className="hover:text-[#123B2A] dark:hover:text-white">Contact</Link></li>
                <li><Link to="/terms" className="hover:text-[#123B2A] dark:hover:text-white">Terms of Trade</Link></li>
                <li><Link to="/privacy" className="hover:text-[#123B2A] dark:hover:text-white">Privacy Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#E5E7EB] dark:border-[#1E2E26] flex flex-col sm:flex-row justify-between gap-2 text-xs text-[#64776A] dark:text-[#82978B]">
            <span>© {new Date().getFullYear()} AgriConnect Telangana. All rights reserved.</span>
            <span>Reference mandi figures are benchmark estimates unless live feed is enabled.</span>
          </div>
        </div>
      </footer>

      {/* Live Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full px-4 sm:px-0">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="bg-[#123B2A] text-white rounded-xl p-4 shadow-lg border border-[#245942] flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold">{toast.title}</p>
                <p className="text-xs text-[#CFE3D6] mt-0.5">{toast.body}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-[#CFE3D6] hover:text-white cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* First-Time Role Onboarding Modal */}
      {needsOnboarding && appUser && appUser.role !== 'admin' && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#24372D] p-6 shadow-xl">
            <h2 className="font-display text-2xl font-semibold text-[#123B2A] dark:text-[#EBF1EC]">
              Complete your AgriConnect profile
            </h2>
            <p className="text-sm text-[#4F6255] dark:text-[#98ABA0] mt-1">
              Choose how you plan to use the Telangana marketplace.
            </p>
            <form onSubmit={handleOnboardSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOnboardRole('farmer')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    onboardRole === 'farmer'
                      ? 'border-[#123B2A] bg-[#EEF4EB] dark:border-[#65A30D] dark:bg-[#1A2E23]'
                      : 'border-[#E5E7EB] dark:border-[#24372D]'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#123B2A] dark:text-white">Farmer</div>
                  <div className="text-xs text-[#5B6E61] dark:text-[#98ABA0] mt-0.5">
                    Sell harvested crops
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setOnboardRole('distributor')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    onboardRole === 'distributor'
                      ? 'border-[#123B2A] bg-[#EEF4EB] dark:border-[#65A30D] dark:bg-[#1A2E23]'
                      : 'border-[#E5E7EB] dark:border-[#24372D]'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#123B2A] dark:text-white">Distributor</div>
                  <div className="text-xs text-[#5B6E61] dark:text-[#98ABA0] mt-0.5">
                    Buy produce in bulk
                  </div>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] mb-1">
                  Primary District (Telangana)
                </label>
                <select
                  value={onboardDistrict}
                  onChange={(e) => setOnboardDistrict(e.target.value)}
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FFFFFF] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                >
                  {[
                    'Hyderabad', 'Rangareddy', 'Warangal', 'Khammam', 'Nizamabad',
                    'Karimnagar', 'Nalgonda', 'Medak', 'Siddipet', 'Adilabad',
                    'Mahabubnagar', 'Sangareddy', 'Suryapet', 'Jagtial',
                  ].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              {onboardRole === 'distributor' && (
                <div>
                  <label className="block text-xs font-medium text-[#3C4F42] dark:text-[#B5C6BC] mb-1">
                    Business Name
                  </label>
                  <input
                    type="text"
                    required
                    value={onboardBusiness}
                    onChange={(e) => setOnboardBusiness(e.target.value)}
                    placeholder="e.g. Deccan Fresh Traders"
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FFFFFF] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={onboardBusy}
                className="w-full py-2.5 rounded-lg bg-[#123B2A] text-white text-sm font-medium hover:bg-[#0E2F21] disabled:opacity-60 cursor-pointer"
              >
                {onboardBusy ? 'Saving...' : 'Continue to Dashboard'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
