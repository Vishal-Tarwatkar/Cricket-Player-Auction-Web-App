import {
  CheckCircle2,
  Flag,
  History as HistoryIcon,
  Search,
  Settings,
  ShieldAlert,
  UserX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { RoleBadge } from '../components/StatusBadge.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { formatCurrency, formatTimestamp } from '../lib/formatters.js';

const EVENT_FILTERS = [
  { id: 'all', label: 'All Events' },
  { id: 'PLAYER_SOLD', label: 'Sold' },
  { id: 'PLAYER_UNSOLD', label: 'Unsold' },
  { id: 'ROUND', label: 'Rounds' },
  { id: 'ADMIN_CORRECTION', label: 'Corrections' },
];

function EventIcon({ type }) {
  if (type === 'PLAYER_SOLD') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
        <CheckCircle2 className="h-4 w-4" />
      </div>
    );
  }
  if (type === 'PLAYER_UNSOLD') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
        <UserX className="h-4 w-4" />
      </div>
    );
  }
  if (type === 'ADMIN_CORRECTION') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
        <ShieldAlert className="h-4 w-4" />
      </div>
    );
  }
  if (type === 'CONFIG_UPDATED') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-700/60 text-slate-300">
        <Settings className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
      <Flag className="h-4 w-4" />
    </div>
  );
}

export default function HistoryPage() {
  const { history, season, loading } = useSeason();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((ev) => {
      if (filter === 'ROUND') {
        if (ev.type !== 'ROUND_STARTED' && ev.type !== 'ROUND_COMPLETED') return false;
      } else if (filter !== 'all' && ev.type !== filter) {
        return false;
      }

      if (q) {
        const hay = [ev.note, ev.playerName, ev.teamName, ev.actorName, ev.actorEmail]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, filter, search]);

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">Loading audit history...</div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Auction History & Audit Log
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Chronological record of every sale, unsold result, round transition, and admin
          correction.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {EVENT_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition ${
                filter === f.id
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by player, team, note, or operator..."
            aria-label="Search auction history"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center space-y-3">
          <HistoryIcon className="mx-auto h-10 w-10 text-slate-600" />
          <p className="text-sm text-slate-400">No history events match your filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
            >
              <div className="flex items-start gap-3.5">
                <EventIcon type={ev.type} />
                <div>
                  <div className="text-sm font-semibold text-white">{ev.note}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{formatTimestamp(ev.timestamp)}</span>
                    {ev.roundNumber && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[11px] text-slate-300">
                        Round {ev.roundNumber}
                      </span>
                    )}
                    <span>•</span>
                    <span>By {ev.actorName || ev.actorEmail || 'System'}</span>
                    {ev.actorRole && <RoleBadge role={ev.actorRole} />}
                  </div>
                </div>
              </div>

              {Number(ev.amount) > 0 && (
                <div className="sm:text-right shrink-0 pl-12 sm:pl-0">
                  <span className="font-mono-num text-base font-bold text-emerald-300">
                    {formatCurrency(ev.amount, season)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
