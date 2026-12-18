import { ArrowLeft, Crown, Download, Users } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import PlayerAvatar from '../components/PlayerAvatar.jsx';
import { DemoBadge } from '../components/StatusBadge.jsx';
import TeamLogo from '../components/TeamLogo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { getEffectiveBasePrice, getTeamAuctionStatus } from '../lib/auctionRules.js';
import { formatCurrency, formatTimestamp } from '../lib/formatters.js';

export default function TeamDetailPage() {
  const { teamId } = useParams();
  const { isAdmin } = useAuth();
  const { teamsById, players, season, loading } = useSeason();
  const team = teamsById[teamId];

  const roster = useMemo(() => {
    return players
      .filter((p) => p.status === 'sold' && p.soldToTeamId === teamId)
      .sort((a, b) => Number(b.soldPrice || 0) - Number(a.soldPrice || 0));
  }, [players, teamId]);

  const combinedSheet = useMemo(() => {
    if (!team) return [];
    const list = [];
    if (team.captainName) {
      list.push({
        id: `captain-${team.id}`,
        isCaptain: true,
        name: team.captainName,
        specialty: team.captainSpecialty || 'Captain',
        photoUrl: team.captainPhotoUrl || '',
      });
    }
    return [...list, ...roster];
  }, [team, roster]);

  const specialtyBreakdown = useMemo(() => {
    const counts = {};
    combinedSheet.forEach((p) => {
      const key = p.specialty || 'Other';
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts);
  }, [combinedSheet]);

  const handleDownloadSheet = () => {
    if (!team) return;
    const header = isAdmin
      ? ['Player Name', 'Role', 'Specialty', 'Base Price', 'Purchase Price', 'Round']
      : ['Player Name', 'Role', 'Specialty'];

    const rows = [
      header,
      ...combinedSheet.map((p) => {
        const baseCols = [
          `"${String(p.name).replace(/"/g, '""')}"`,
          p.isCaptain ? 'Captain' : 'Auction Player',
          `"${String(p.specialty || '').replace(/"/g, '""')}"`,
        ];
        if (!isAdmin) return baseCols;
        return p.isCaptain
          ? [...baseCols, '—', '—', '—']
          : [
              ...baseCols,
              getEffectiveBasePrice(p, season),
              p.soldPrice || 0,
              p.soldInRound || 1,
            ];
      }),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(team.shortName || team.name).toLowerCase().replace(/\s+/g, '-')}-roster.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">Loading team roster...</div>
    );
  }

  if (!team) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4">
        <p className="text-slate-300">Team not found.</p>
        <Link
          to="/teams"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Teams
        </Link>
      </div>
    );
  }

  const status = getTeamAuctionStatus(team, season);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/teams"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          All Teams
        </Link>

        <button
          type="button"
          onClick={handleDownloadSheet}
          disabled={combinedSheet.length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          Export Player Sheet (CSV)
        </button>
      </div>

      {/* Team Hero Card */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 p-6">
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{ backgroundColor: team.color || '#10b981' }}
        />
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <TeamLogo team={team} size="lg" />
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {team.name}
                </h1>
                {team.isDemo && <DemoBadge />}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-400">
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono-num text-xs font-bold text-slate-200">
                  {team.shortName || 'TEAM'}
                </span>
                {team.ownerName && (
                  <span>
                    Owner: <span className="text-slate-200 font-medium">{team.ownerName}</span>
                  </span>
                )}
                {team.captainName && (
                  <span>
                    Captain:{' '}
                    <span className="text-slate-200 font-medium">
                      {team.captainName}
                      {team.captainSpecialty ? ` (${team.captainSpecialty})` : ''}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
              <span className="block text-slate-400">Auction Squad</span>
              <span className="mt-0.5 block font-mono-num text-xl font-bold text-white">
                {status.playerCount}
                {season?.enableSquadLimit ? ` / ${status.maxSquad}` : ''}
              </span>
              <span className="block text-[10px] text-slate-500 mt-0.5">
                + Owner &amp; Captain
              </span>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
              <span className="block text-slate-400">Total Spent</span>
              <span className="mt-0.5 block font-mono-num text-xl font-bold text-amber-300">
                {formatCurrency(status.spent, season)}
              </span>
            </div>
            {season?.enablePurseLimit && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
                <span className="block text-slate-400">Purse Left</span>
                <span className="mt-0.5 block font-mono-num text-xl font-bold text-emerald-300">
                  {formatCurrency(status.remainingPurse, season)}
                </span>
              </div>
            )}
            {status.maxBid !== null && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
                <span className="block text-slate-400">Max Bid Allowed</span>
                <span className="mt-0.5 block font-mono-num text-xl font-bold text-sky-300">
                  {formatCurrency(status.maxBid, season)}
                </span>
                {status.reservedForRemaining > 0 && (
                  <span className="block text-[10px] text-slate-500 mt-0.5">
                    Reserves {formatCurrency(status.reservedForRemaining, season)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {specialtyBreakdown.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
            {specialtyBreakdown.map(([spec, count]) => (
              <span
                key={spec}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-medium text-slate-300"
              >
                {spec}: <strong className="font-mono-num text-white">{count}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Roster / Player Sheet */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Team Player Sheet ({combinedSheet.length})
          </h2>
        </div>

        {combinedSheet.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Users className="mx-auto h-9 w-9 text-slate-600" />
            <p className="text-sm text-slate-400">
              No players on {team.name} yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/80 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">#</th>
                  <th className="px-5 py-3">Player</th>
                  <th className="px-5 py-3">Specialty</th>
                  {isAdmin && (
                    <>
                      <th className="px-5 py-3">Base Price</th>
                      <th className="px-5 py-3">Purchase Price</th>
                      <th className="px-5 py-3">Round</th>
                      <th className="px-5 py-3">Acquired</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {combinedSheet.map((player, idx) => (
                  <tr key={player.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono-num text-xs text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          name={player.name}
                          photoUrl={player.photoUrl}
                          size="sm"
                          accentColor={team.color}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">{player.name}</span>
                          {player.isCaptain && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300 border border-amber-500/30">
                              <Crown className="h-3 w-3" />
                              Captain
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-amber-300/90 font-medium">
                      {player.specialty}
                    </td>
                    {isAdmin && (
                      <>
                        <td className="px-5 py-3.5 font-mono-num text-slate-300">
                          {player.isCaptain
                            ? '—'
                            : formatCurrency(getEffectiveBasePrice(player, season), season)}
                        </td>
                        <td className="px-5 py-3.5 font-mono-num font-bold text-emerald-300">
                          {player.isCaptain
                            ? '—'
                            : formatCurrency(player.soldPrice, season)}
                        </td>
                        <td className="px-5 py-3.5 font-mono-num text-xs text-slate-400">
                          {player.isCaptain ? '—' : `R${player.soldInRound || 1}`}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-400">
                          {player.isCaptain ? 'Direct Squad' : formatTimestamp(player.soldAt)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
