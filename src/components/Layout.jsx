import {
  Gavel,
  History,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { logoutUser } from '../services/authService.js';
import AuthModal from './AuthModal.jsx';
import SetupBanner from './SetupBanner.jsx';
import SoldCelebrationModal from './SoldCelebrationModal.jsx';
import { RoleBadge } from './StatusBadge.jsx';
import logoLight from '../assets/logo/opt1.png';
import logoDark from '../assets/logo/opt4.png';

const NAV_ITEMS = [
  { to: '/auction', label: 'Live Auction', icon: Gavel },
  { to: '/players', label: 'Players', icon: Users },
  { to: '/teams', label: 'Teams', icon: Trophy },
  { to: '/history', label: 'History', icon: History },
  { to: '/admin', label: 'Admin', icon: Shield },
];

export default function Layout({ children }) {
  const { user, profile, role, isAdmin } = useAuth();
  const {
    season,
    auctionState,
    players,
    teamsById,
    counts,
    loading: seasonLoading,
  } = useSeason();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [soldAnnouncement, setSoldAnnouncement] = useState(null);

  const hasInitializedSaleRef = useRef(false);
  const seenSaleEventIdRef = useRef(null);

  useEffect(() => {
    if (seasonLoading) return;
    const latestSale = auctionState?.lastSale || null;
    const latestEventId = latestSale?.eventId || null;

    if (!hasInitializedSaleRef.current) {
      hasInitializedSaleRef.current = true;
      seenSaleEventIdRef.current = latestEventId;
      return;
    }

    if (latestEventId && latestEventId !== seenSaleEventIdRef.current) {
      seenSaleEventIdRef.current = latestEventId;
      setSoldAnnouncement(latestSale);
    }
  }, [seasonLoading, auctionState?.lastSale?.eventId]);

  const soldPlayer = useMemo(() => {
    if (!soldAnnouncement?.playerId) return null;
    return players.find((p) => p.id === soldAnnouncement.playerId) || null;
  }, [players, soldAnnouncement?.playerId]);

  const soldTeam = useMemo(() => {
    if (!soldAnnouncement?.teamId) return null;
    return teamsById[soldAnnouncement.teamId] || null;
  }, [teamsById, soldAnnouncement?.teamId]);

  const handleLogout = async () => {
    try {
      await logoutUser();
      toast.success('Signed out');
    } catch (err) {
      toast.error(err?.message || 'Sign out failed');
    }
  };

  const isLive = auctionState?.status === 'active';
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.to !== '/admin' || isAdmin
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#050810] stadium-bg text-slate-100">
      <SetupBanner />

      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          {/* Brand + Live Status */}
          <div className="flex items-center gap-3">
            <NavLink to="/auction" className="flex items-center gap-2.5 group">
              <img
                src={isDark ? logoDark : logoLight}
                alt="CPL 2026 Season 7 Logo"
                className="h-11 w-auto object-contain shrink-0 transition-transform group-hover:scale-105"
              />
              <div className="leading-tight">
                <span className="block font-display text-base font-extrabold tracking-tight text-white">
                  {season?.name || 'Season 7'} Auction
                </span>
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  {isLive ? (
                    <>
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-emerald-300">
                        LIVE • R{auctionState.roundNumber || 1}
                      </span>
                    </>
                  ) : (
                    <span>
                      {counts.sold}/{counts.total} Sold
                    </span>
                  )}
                </span>
              </div>
            </NavLink>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {visibleNavItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* User Controls + Theme Toggle + Mobile Toggle */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition"
            >
              {isDark ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span className="hidden lg:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-sky-400" />
                  <span className="hidden lg:inline">Dark</span>
                </>
              )}
            </button>

            {user ? (
              <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
                <div className="text-right leading-tight">
                  <div className="max-w-[140px] truncate text-xs font-semibold text-white">
                    {profile?.displayName || user.displayName || user.email}
                  </div>
                </div>
                <RoleBadge role={role} />
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300 transition"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-slate-950 px-4 py-3 space-y-1.5">
            {visibleNavItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}

            {user && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-200 truncate max-w-[160px]">
                    {profile?.displayName || user.email}
                  </span>
                  <RoleBadge role={role} />
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-xs font-semibold text-rose-400 hover:text-rose-300"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <SoldCelebrationModal
        sale={soldAnnouncement}
        player={soldPlayer}
        team={soldTeam}
        season={season}
        onClose={() => setSoldAnnouncement(null)}
      />
    </div>
  );
}
