import { Gavel, Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import { formatCurrency } from '../lib/formatters.js';
import PlayerAvatar from './PlayerAvatar.jsx';
import TeamLogo from './TeamLogo.jsx';

export default function SoldCelebrationModal({ sale, player, team, season, onClose }) {
  useEffect(() => {
    if (!sale) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sale, onClose]);

  if (!sale) return null;

  const teamColor = team?.color || sale.teamColor || '#10b981';
  const resolvedTeam = team || {
    name: sale.teamName,
    shortName: sale.teamShortName || sale.teamName?.slice(0, 4).toUpperCase(),
    color: teamColor,
    logoUrl: '',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sold-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-emerald-500/40 bg-slate-900 p-6 sm:p-7 shadow-2xl"
        style={{ boxShadow: `0 0 50px -12px ${teamColor}66` }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top team color accent stripe */}
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{ backgroundColor: teamColor }}
        />

        {/* Cross close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sold popup"
          className="absolute right-4 top-5 rounded-xl border border-slate-700/80 bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-700 hover:text-white transition"
        >
          <X className="h-5 w-5" />
        </button>

        {/* SOLD Header Badge */}
        <div className="mt-1 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-emerald-300">
            <Gavel className="h-4 w-4" />
            <span>Player Sold</span>
            <Sparkles className="h-3.5 w-3.5" />
          </div>

          <div className="mt-5">
            <PlayerAvatar
              name={sale.playerName}
              photoUrl={player?.photoUrl || ''}
              size="lg"
              accentColor={teamColor}
            />
          </div>

          <h2
            id="sold-modal-title"
            className="mt-4 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
          >
            {sale.playerName}
          </h2>

          {sale.playerSpecialty && (
            <span className="mt-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-semibold text-amber-300">
              {sale.playerSpecialty}
            </span>
          )}

          {/* Sold To Team & Final Price */}
          <div className="mt-6 w-full rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Acquired By
            </div>
            <div className="flex items-center justify-center gap-3">
              <TeamLogo team={resolvedTeam} size="md" />
              <div className="text-left">
                <div className="font-display text-lg font-extrabold text-white">
                  {sale.teamName}
                </div>
                <div className="text-xs text-slate-400 font-mono-num">
                  Round {sale.roundNumber || 1}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800/80 pt-3">
              <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                Final Price
              </span>
              <span className="font-mono-num text-3xl font-extrabold text-emerald-300">
                {formatCurrency(sale.amount, season)}
              </span>
            </div>
          </div>

          <p className="mt-4 text-[11px] text-slate-500">
            Click anywhere outside or press × to dismiss
          </p>
        </div>
      </div>
    </div>
  );
}
