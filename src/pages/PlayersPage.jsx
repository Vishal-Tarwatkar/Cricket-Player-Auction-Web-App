import { Crown, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PlayerAvatar from '../components/PlayerAvatar.jsx';
import { DemoBadge, PlayerStatusBadge } from '../components/StatusBadge.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { getEffectiveBasePrice } from '../lib/auctionRules.js';
import { formatCurrency } from '../lib/formatters.js';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'captain', label: 'Captains' },
  { id: 'available', label: 'Available' },
  { id: 'sold', label: 'Sold' },
  { id: 'unsold', label: 'Unsold' },
];

export default function PlayersPage() {
  const { players, teams, season, counts, teamsById, loading } = useSeason();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [specialtyFilter, setSpecialtyFilter] = useState('all');
  const [sortBy, setSortBy] = useState('order');

  const captainEntries = useMemo(() => {
    return teams
      .filter((t) => String(t.captainName || '').trim() !== '')
      .map((t) => ({
        id: `captain-${t.id}`,
        isCaptain: true,
        name: t.captainName,
        specialty: t.captainSpecialty || 'Captain',
        photoUrl: t.captainPhotoUrl || '',
        status: 'captain',
        teamId: t.id,
        teamName: t.name,
        teamShortName: t.shortName,
        teamColor: t.color,
        isDemo: Boolean(t.isDemo),
        orderIndex: 0,
      }));
  }, [teams]);

  const allEntries = useMemo(
    () => [...captainEntries, ...players],
    [captainEntries, players]
  );

  const specialties = useMemo(() => {
    const set = new Set();
    allEntries.forEach((p) => {
      if (p.specialty) set.add(p.specialty);
    });
    return Array.from(set).sort();
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allEntries.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (specialtyFilter !== 'all' && p.specialty !== specialtyFilter) return false;
      if (q) {
        const matchName = p.name?.toLowerCase().includes(q);
        const matchTeam = (p.isCaptain ? p.teamName : p.soldToTeamName)
          ?.toLowerCase()
          .includes(q);
        const matchSpec = p.specialty?.toLowerCase().includes(q);
        if (!matchName && !matchTeam && !matchSpec) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return String(a.name).localeCompare(String(b.name));
      if (sortBy === 'price_desc') {
        const pa = a.isCaptain ? -1 : a.soldPrice || getEffectiveBasePrice(a, season);
        const pb = b.isCaptain ? -1 : b.soldPrice || getEffectiveBasePrice(b, season);
        return pb - pa;
      }
      if (sortBy === 'price_asc') {
        const pa = a.isCaptain ? Number.MAX_SAFE_INTEGER : a.soldPrice || getEffectiveBasePrice(a, season);
        const pb = b.isCaptain ? Number.MAX_SAFE_INTEGER : b.soldPrice || getEffectiveBasePrice(b, season);
        return pa - pb;
      }
      if (a.isCaptain !== b.isCaptain) return a.isCaptain ? -1 : 1;
      return (a.orderIndex || 0) - (b.orderIndex || 0);
    });
  }, [allEntries, statusFilter, specialtyFilter, search, sortBy, season]);

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">Loading players...</div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Players Pool
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {captainEntries.length} team captains and {counts.total} auction players across
            Available, Sold, and Unsold queues.
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const tabCount =
              tab.id === 'all'
                ? allEntries.length
                : tab.id === 'captain'
                  ? captainEntries.length
                  : counts[tab.id] ?? 0;
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono-num rounded-md bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-300">
                  {tabCount}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player, captain, specialty, or team..."
              aria-label="Search players"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={specialtyFilter}
              onChange={(e) => setSpecialtyFilter(e.target.value)}
              aria-label="Filter by specialty"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">All Specialties</option>
              {specialties.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort players"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="order">Sort: Auction Order</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="price_desc">Sort: Price (High–Low)</option>
              <option value="price_asc">Sort: Price (Low–High)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center space-y-3">
          <Users className="mx-auto h-10 w-10 text-slate-600" />
          <p className="text-sm text-slate-400">
            {allEntries.length === 0
              ? 'No players added yet. Use Admin to add or import players.'
              : 'No players match your current filters.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEntries.map((entry) => {
            if (entry.isCaptain) {
              return (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between rounded-2xl border border-amber-500/30 bg-slate-900/80 p-4 hover:border-amber-500/50 transition"
                >
                  <div className="flex items-start gap-3.5">
                    <PlayerAvatar
                      name={entry.name}
                      photoUrl={entry.photoUrl}
                      size="md"
                      accentColor={entry.teamColor}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300 border border-amber-500/30">
                          <Crown className="h-3 w-3" />
                          Captain
                        </span>
                        {entry.isDemo && <DemoBadge />}
                      </div>
                      <h2 className="mt-1 truncate font-display text-base font-bold text-white">
                        {entry.name}
                      </h2>
                      <p className="text-xs font-medium text-amber-300/90">
                        {entry.specialty}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs">
                    <span className="text-slate-400">Playing Captain</span>
                    <Link
                      to={`/teams/${entry.teamId}`}
                      className="font-semibold hover:underline"
                      style={{ color: entry.teamColor || '#34d399' }}
                    >
                      {entry.teamShortName || entry.teamName}
                    </Link>
                  </div>
                </div>
              );
            }

            const team = entry.soldToTeamId ? teamsById[entry.soldToTeamId] : null;
            const basePrice = getEffectiveBasePrice(entry, season);

            return (
              <div
                key={entry.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4 hover:border-slate-700 transition"
              >
                <div className="flex items-start gap-3.5">
                  <PlayerAvatar
                    name={entry.name}
                    photoUrl={entry.photoUrl}
                    size="md"
                    accentColor={team?.color}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] text-slate-500">
                        #{entry.orderIndex || '—'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {entry.isDemo && <DemoBadge />}
                        <PlayerStatusBadge status={entry.status} />
                      </div>
                    </div>
                    <h2 className="mt-1 truncate font-display text-base font-bold text-white">
                      {entry.name}
                    </h2>
                    <p className="text-xs font-medium text-amber-300/90">
                      {entry.specialty || 'Cricketer'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs">
                  <div>
                    <span className="text-slate-400">Base: </span>
                    <span className="font-mono-num font-semibold text-slate-200">
                      {formatCurrency(basePrice, season)}
                    </span>
                  </div>

                  {entry.status === 'sold' ? (
                    <div className="text-right">
                      <Link
                        to={`/teams/${entry.soldToTeamId}`}
                        className="font-semibold hover:underline"
                        style={{ color: team?.color || '#34d399' }}
                      >
                        {team?.shortName || entry.soldToTeamName}
                      </Link>
                      <span className="ml-2 font-mono-num font-bold text-emerald-300">
                        {formatCurrency(entry.soldPrice, season)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-500">
                      {entry.status === 'unsold'
                        ? `Unsold (R${entry.lastUnsoldRound || 1})`
                        : 'Waiting in pool'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
