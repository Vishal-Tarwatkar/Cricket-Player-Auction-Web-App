import { Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PlayerAvatar from '../components/PlayerAvatar.jsx';
import { DemoBadge, PlayerStatusBadge } from '../components/StatusBadge.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { getEffectiveBasePrice } from '../lib/auctionRules.js';
import { formatCurrency } from '../lib/formatters.js';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'available', label: 'Available' },
  { id: 'sold', label: 'Sold' },
  { id: 'unsold', label: 'Unsold' },
];

export default function PlayersPage() {
  const { players, season, counts, teamsById, loading } = useSeason();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [specialtyFilter, setSpecialtyFilter] = useState('all');
  const [sortBy, setSortBy] = useState('order');

  const specialties = useMemo(() => {
    const set = new Set();
    players.forEach((p) => {
      if (p.specialty) set.add(p.specialty);
    });
    return Array.from(set).sort();
  }, [players]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (specialtyFilter !== 'all' && p.specialty !== specialtyFilter) return false;
      if (q) {
        const matchName = p.name?.toLowerCase().includes(q);
        const matchTeam = p.soldToTeamName?.toLowerCase().includes(q);
        const matchSpec = p.specialty?.toLowerCase().includes(q);
        if (!matchName && !matchTeam && !matchSpec) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return String(a.name).localeCompare(String(b.name));
      if (sortBy === 'price_desc') {
        const pa = a.soldPrice || getEffectiveBasePrice(a, season);
        const pb = b.soldPrice || getEffectiveBasePrice(b, season);
        return pb - pa;
      }
      if (sortBy === 'price_asc') {
        const pa = a.soldPrice || getEffectiveBasePrice(a, season);
        const pb = b.soldPrice || getEffectiveBasePrice(b, season);
        return pa - pb;
      }
      return (a.orderIndex || 0) - (b.orderIndex || 0);
    });
  }, [players, statusFilter, specialtyFilter, search, sortBy, season]);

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
            Search and filter all {counts.total} players across Available, Sold, and Unsold queues.
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const tabCount =
              tab.id === 'all' ? counts.total : counts[tab.id] ?? 0;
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
              placeholder="Search player, specialty, or team..."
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
      {filteredPlayers.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center space-y-3">
          <Users className="mx-auto h-10 w-10 text-slate-600" />
          <p className="text-sm text-slate-400">
            {players.length === 0
              ? 'No players added yet. Use Admin to add or import players.'
              : 'No players match your current filters.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPlayers.map((player) => {
            const team = player.soldToTeamId ? teamsById[player.soldToTeamId] : null;
            const basePrice = getEffectiveBasePrice(player, season);

            return (
              <div
                key={player.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4 hover:border-slate-700 transition"
              >
                <div className="flex items-start gap-3.5">
                  <PlayerAvatar
                    name={player.name}
                    photoUrl={player.photoUrl}
                    size="md"
                    accentColor={team?.color}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] text-slate-500">
                        #{player.orderIndex || '—'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {player.isDemo && <DemoBadge />}
                        <PlayerStatusBadge status={player.status} />
                      </div>
                    </div>
                    <h2 className="mt-1 truncate font-display text-base font-bold text-white">
                      {player.name}
                    </h2>
                    <p className="text-xs font-medium text-amber-300/90">
                      {player.specialty || 'Cricketer'}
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

                  {player.status === 'sold' ? (
                    <div className="text-right">
                      <Link
                        to={`/teams/${player.soldToTeamId}`}
                        className="font-semibold hover:underline"
                        style={{ color: team?.color || '#34d399' }}
                      >
                        {team?.shortName || player.soldToTeamName}
                      </Link>
                      <span className="ml-2 font-mono-num font-bold text-emerald-300">
                        {formatCurrency(player.soldPrice, season)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-500">
                      {player.status === 'unsold'
                        ? `Unsold (R${player.lastUnsoldRound || 1})`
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
