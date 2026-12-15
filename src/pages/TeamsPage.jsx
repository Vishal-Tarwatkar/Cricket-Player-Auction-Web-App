import { ArrowRight, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { DemoBadge } from '../components/StatusBadge.jsx';
import TeamLogo from '../components/TeamLogo.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { getTeamAuctionStatus } from '../lib/auctionRules.js';
import { formatCurrency } from '../lib/formatters.js';

export default function TeamsPage() {
  const { teams, season, counts, loading } = useSeason();

  const totalSpentAll = useMemo(
    () => teams.reduce((sum, t) => sum + Number(t.spent || 0), 0),
    [teams]
  );

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">Loading teams...</div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Franchises & Squads
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {teams.length} teams • {counts.sold} players assigned • Total league spend:{' '}
            <span className="font-mono-num font-semibold text-emerald-300">
              {formatCurrency(totalSpentAll, season)}
            </span>
          </p>
        </div>
      </div>

      {teams.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center space-y-3">
          <Trophy className="mx-auto h-10 w-10 text-slate-600" />
          <p className="text-sm text-slate-400">
            No teams configured yet. Head to Admin to create teams or load demo data.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {teams.map((team) => {
            const status = getTeamAuctionStatus(team, season);
            const squadPct =
              season?.enableSquadLimit && status.maxSquad > 0
                ? Math.min(100, Math.round((status.playerCount / status.maxSquad) * 100))
                : 0;
            const pursePct =
              season?.enablePurseLimit && status.purseLimit > 0
                ? Math.min(100, Math.round((status.spent / status.purseLimit) * 100))
                : 0;

            return (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="group relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 p-5 hover:border-slate-600 transition"
              >
                <div
                  className="absolute inset-x-0 top-0 h-1.5"
                  style={{ backgroundColor: team.color || '#10b981' }}
                />

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <TeamLogo team={team} size="md" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-white group-hover:text-emerald-300 transition">
                          {team.name}
                        </h2>
                        {team.isDemo && <DemoBadge />}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-400">
                        <span className="font-mono-num font-semibold text-slate-300">
                          {team.shortName || 'TEAM'}
                        </span>
                        {team.ownerName && (
                          <span>
                            • Owner: <span className="text-slate-200">{team.ownerName}</span>
                          </span>
                        )}
                        {team.captainName && (
                          <span>
                            • Captain: <span className="text-slate-200">{team.captainName}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 group-hover:text-emerald-300">
                    Roster
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-950/80 p-2.5 border border-slate-800/80">
                    <span className="block text-slate-400">Auction Squad</span>
                    <span className="mt-0.5 block font-mono-num text-sm font-bold text-white">
                      {status.playerCount}
                      {season?.enableSquadLimit ? `/${status.maxSquad}` : ''}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 p-2.5 border border-slate-800/80">
                    <span className="block text-slate-400">Spent</span>
                    <span className="mt-0.5 block font-mono-num text-sm font-bold text-amber-300">
                      {formatCurrency(status.spent, season)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 p-2.5 border border-slate-800/80">
                    <span className="block text-slate-400">
                      {season?.enablePurseLimit ? 'Remaining' : 'Avg Price'}
                    </span>
                    <span className="mt-0.5 block font-mono-num text-sm font-bold text-emerald-300">
                      {season?.enablePurseLimit
                        ? formatCurrency(status.remainingPurse, season)
                        : status.playerCount > 0
                          ? formatCurrency(Math.round(status.spent / status.playerCount), season)
                          : '—'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 p-2.5 border border-slate-800/80">
                    <span className="block text-slate-400">Max Bid</span>
                    <span className="mt-0.5 block font-mono-num text-sm font-bold text-sky-300">
                      {status.maxBid !== null
                        ? formatCurrency(status.maxBid, season)
                        : 'No Limit'}
                    </span>
                  </div>
                </div>

                {season?.enablePurseLimit && (
                  <div className="mt-4 space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Purse Used</span>
                      <span className="font-mono-num">{pursePct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pursePct}%`,
                          backgroundColor: team.color || '#10b981',
                        }}
                      />
                    </div>
                  </div>
                )}

                {season?.enableSquadLimit && !season?.enablePurseLimit && (
                  <div className="mt-4 space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Squad Filled</span>
                      <span className="font-mono-num">{squadPct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${squadPct}%`,
                          backgroundColor: team.color || '#10b981',
                        }}
                      />
                    </div>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
