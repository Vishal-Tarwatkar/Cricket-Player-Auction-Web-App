import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Flag,
  Gavel,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  UserX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import PlayerAvatar from '../components/PlayerAvatar.jsx';
import { DemoBadge, PlayerStatusBadge } from '../components/StatusBadge.jsx';
import TeamLogo from '../components/TeamLogo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import {
  getEffectiveBasePrice,
  getEligiblePlayersForRound,
  getTeamAuctionStatus,
  validateSale,
} from '../lib/auctionRules.js';
import { formatCompactCurrency, formatCurrency } from '../lib/formatters.js';
import {
  completeCurrentRound,
  drawNextPlayer,
  markCurrentPlayerUnsold,
  sellCurrentPlayer,
  startAuctionRound,
  updateLiveBid,
} from '../services/auctionService.js';

export default function LiveAuctionPage() {
  const { isAdmin, isOperator, actor } = useAuth();
  const {
    seasonId,
    season,
    auctionState,
    teams,
    teamsById,
    players,
    currentPlayer,
    history,
    counts,
    loading,
    error,
  } = useSeason();

  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'sell' | 'unsold' | 'start_round' | 'complete_round', ... }
  const bidSyncTimerRef = useRef(null);

  const effectiveBasePrice = useMemo(
    () => getEffectiveBasePrice(currentPlayer, season),
    [currentPlayer, season]
  );

  // Sync local operator controls when a new player enters the block
  useEffect(() => {
    if (bidSyncTimerRef.current) clearTimeout(bidSyncTimerRef.current);
    if (currentPlayer) {
      const initial = auctionState?.currentBid || effectiveBasePrice;
      setBidAmount(String(initial));
      setSelectedTeamId(auctionState?.leadingTeamId || '');
    } else {
      setBidAmount('');
      setSelectedTeamId('');
    }
  }, [currentPlayer?.id, effectiveBasePrice]);

  // Keep another operator's live bid updates synced without overwriting our own rapid clicks/typing
  useEffect(() => {
    if (!currentPlayer) return;
    const updatedByOther =
      auctionState?.updatedBy?.actorUid &&
      auctionState.updatedBy.actorUid !== actor?.uid;
    if (!updatedByOther) return;

    if (auctionState?.currentBid && Number(auctionState.currentBid) !== Number(bidAmount)) {
      setBidAmount(String(auctionState.currentBid));
    }
    if ((auctionState?.leadingTeamId || '') !== selectedTeamId) {
      setSelectedTeamId(auctionState?.leadingTeamId || '');
    }
  }, [
    currentPlayer?.id,
    auctionState?.currentBid,
    auctionState?.leadingTeamId,
    auctionState?.updatedBy?.actorUid,
    actor?.uid,
  ]);

  useEffect(() => () => clearTimeout(bidSyncTimerRef.current), []);

  const broadcastLiveBid = (nextPrice, nextTeam) => {
    if (!isOperator || !currentPlayer) return;
    updateLiveBid({
      seasonId,
      playerId: currentPlayer.id,
      currentBid: nextPrice,
      leadingTeam: nextTeam,
      actor,
    }).catch(() => {});
  };

  const eligiblePlayers = useMemo(
    () =>
      getEligiblePlayersForRound(
        players,
        auctionState?.roundPool || 'available',
        auctionState?.roundNumber || 1
      ),
    [players, auctionState?.roundPool, auctionState?.roundNumber]
  );

  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) || null,
    [teams, selectedTeamId]
  );

  const saleValidation = useMemo(() => {
    if (!currentPlayer) return { valid: false, error: '' };
    return validateSale({
      player: currentPlayer,
      team: selectedTeam,
      finalPrice: bidAmount,
      season,
    });
  }, [currentPlayer, selectedTeam, bidAmount, season]);

  const bidStep = Number(season?.bidStep || 200);
  const progressPct = counts.total
    ? Math.round((counts.sold / counts.total) * 100)
    : 0;

  // Live bid & leading team visible to ALL users (Operators + Viewers + Spectators)
  const displayedLiveBid = isOperator
    ? Number(bidAmount) || Number(auctionState?.currentBid || effectiveBasePrice)
    : Number(auctionState?.currentBid || effectiveBasePrice);
  const leadingTeam = selectedTeam || (auctionState?.leadingTeamId ? teamsById[auctionState.leadingTeamId] : null);

  const handleBidInputChange = (rawVal) => {
    setBidAmount(rawVal);
    if (bidSyncTimerRef.current) clearTimeout(bidSyncTimerRef.current);
    const parsed = Number(rawVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      bidSyncTimerRef.current = setTimeout(() => {
        broadcastLiveBid(parsed, selectedTeam);
      }, 250);
    }
  };

  const handleSelectTeam = (team) => {
    setSelectedTeamId(team.id);
    const priceToSend = Number(bidAmount) || effectiveBasePrice;
    broadcastLiveBid(priceToSend, team);
  };

  const handleIncrementBid = (delta) => {
    const currentVal = Number(bidAmount) || effectiveBasePrice;
    const nextVal = Math.max(effectiveBasePrice, currentVal + delta);
    setBidAmount(String(nextVal));
    if (bidSyncTimerRef.current) clearTimeout(bidSyncTimerRef.current);
    broadcastLiveBid(nextVal, selectedTeam);
  };

  const handleResetBidToBase = () => {
    setBidAmount(String(effectiveBasePrice));
    if (bidSyncTimerRef.current) clearTimeout(bidSyncTimerRef.current);
    broadcastLiveBid(effectiveBasePrice, selectedTeam);
  };

  const handleDrawNext = async () => {
    setSubmitting(true);
    try {
      const res = await drawNextPlayer({
        seasonId,
        players,
        orderMode: season?.playerOrder || 'sequential',
        actor,
      });
      if (res.completed) {
        toast.success(`Round ${auctionState.roundNumber} completed!`);
      } else if (res.player) {
        toast.success(`On the block: ${res.player.name}`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to draw next player.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeConfirm = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      if (confirmAction.type === 'sell') {
        const res = await sellCurrentPlayer({
          seasonId,
          playerId: currentPlayer.id,
          teamId: selectedTeam.id,
          finalPrice: Number(bidAmount),
          actor,
        });
        toast.success(
          `SOLD! ${res.playerName} → ${res.teamName} for ${formatCurrency(res.amount, season)}`
        );
      } else if (confirmAction.type === 'unsold') {
        const res = await markCurrentPlayerUnsold({
          seasonId,
          playerId: currentPlayer.id,
          actor,
        });
        toast(`${res.playerName} moved to Unsold queue`, { icon: '📋' });
      } else if (confirmAction.type === 'start_round') {
        const res = await startAuctionRound({
          seasonId,
          poolType: confirmAction.poolType,
          eligibleCount: confirmAction.eligibleCount,
          actor,
        });
        toast.success(`Round ${res.roundNumber} started!`);
      } else if (confirmAction.type === 'complete_round') {
        await completeCurrentRound({ seasonId, players, actor });
        toast.success(`Round ${auctionState.roundNumber} marked complete!`);
      } else if (confirmAction.type === 'complete_and_start_unsold') {
        await completeCurrentRound({ seasonId, players, actor });
        const res = await startAuctionRound({
          seasonId,
          poolType: 'unsold',
          eligibleCount: confirmAction.eligibleCount,
          actor,
        });
        toast.success(
          `Round ${res.roundNumber} started with ${confirmAction.eligibleCount} Unsold players!`
        );
      }
      setConfirmAction(null);
    } catch (err) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center space-y-3">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-emerald-500/30 border-t-emerald-400" />
          <p className="text-sm text-slate-400">Connecting to live auction feed...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-rose-200">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-5 w-5 text-rose-400" />
          Connection Error
        </div>
        <p className="mt-2 text-sm">{error}</p>
      </div>
    );
  }

  const isIdle = !auctionState?.status || auctionState.status === 'idle';
  const isActive = auctionState?.status === 'active';
  const isRoundComplete = auctionState?.status === 'round_complete';

  return (
    <div className="space-y-6">
      {/* Telemetry / Progress Header */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider border ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : isRoundComplete
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {isActive && <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />}
              {isActive
                ? `Live • Round ${auctionState.roundNumber}`
                : isRoundComplete
                  ? `Round ${auctionState.roundNumber} Complete`
                  : 'Auction Idle'}
            </span>

            {isActive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
                {auctionState.roundPool === 'unsold' ? 'Unsold Queue Pool' : 'Main Available Pool'}
                {season?.playerOrder === 'random' && (
                  <Shuffle className="h-3.5 w-3.5 text-amber-400" title="Random draw mode" />
                )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Available:</span>
              <span className="font-mono-num font-bold text-sky-300">{counts.available}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Sold:</span>
              <span className="font-mono-num font-bold text-emerald-300">{counts.sold}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Unsold:</span>
              <span className="font-mono-num font-bold text-rose-300">{counts.unsold}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Teams:</span>
              <span className="font-mono-num font-bold text-white">{teams.length}</span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span>Overall Auction Progress</span>
            <span className="font-mono-num font-semibold text-slate-200">
              {counts.sold} / {counts.total} Sold ({progressPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main Control Room Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Main Auction Stage */}
        <div className="lg:col-span-8 space-y-6">
          {currentPlayer ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-slate-900 to-slate-950 p-5 sm:p-7 shadow-2xl shadow-emerald-950/20">
              {/* Spotlight Player Card */}
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                <PlayerAvatar
                  name={currentPlayer.name}
                  photoUrl={currentPlayer.photoUrl}
                  size="xl"
                  accentColor={leadingTeam?.color || '#10b981'}
                />

                <div className="flex-1 text-center sm:text-left space-y-3">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300 border border-emerald-500/30">
                      On The Block
                    </span>
                    <PlayerStatusBadge status={currentPlayer.status} />
                    {currentPlayer.isDemo && <DemoBadge />}
                    <span className="font-mono-num text-xs text-slate-400">
                      #{currentPlayer.orderIndex || '—'}
                    </span>
                  </div>

                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {currentPlayer.name}
                  </h1>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                    <span className="rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-1.5 text-sm font-semibold text-amber-300">
                      {currentPlayer.specialty || 'Cricketer'}
                    </span>
                    {currentPlayer.lastUnsoldRound > 0 && (
                      <span className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200">
                        Previously Unsold (Round {currentPlayer.lastUnsoldRound})
                      </span>
                    )}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-6">
                    <div>
                      <span className="block text-xs uppercase tracking-wider text-slate-400">
                        Base Price
                      </span>
                      <span className="font-mono-num text-2xl sm:text-3xl font-extrabold text-white">
                        {formatCurrency(effectiveBasePrice, season)}
                      </span>
                    </div>

                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2">
                      <span className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-emerald-300 font-semibold">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                        Live Current Bid
                      </span>
                      <span className="font-mono-num text-2xl sm:text-3xl font-extrabold text-emerald-300">
                        {formatCurrency(displayedLiveBid, season)}
                      </span>
                    </div>

                    {leadingTeam && (
                      <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2">
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          Leading Bid
                        </span>
                        <div className="mt-0.5 flex items-center gap-2">
                          <TeamLogo team={leadingTeam} size="xs" />
                          <span className="text-sm font-bold text-white">
                            {leadingTeam.name}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Operator Controls */}
              {isOperator ? (
                <div className="mt-7 border-t border-slate-800 pt-6 space-y-6">
                  {/* Bid Price Input & Quick Increments */}
                  <div className="space-y-2.5">
                    <label
                      htmlFor="final-price-input"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Final Sale Price ({season?.currencyLabel || 'PTS'})
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        id="final-price-input"
                        type="number"
                        min={effectiveBasePrice}
                        step={50}
                        value={bidAmount}
                        onChange={(e) => handleBidInputChange(e.target.value)}
                        className="w-44 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono-num text-lg font-bold text-white focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleIncrementBid(bidStep)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-3 font-mono-num text-sm font-semibold text-emerald-300 hover:bg-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {bidStep}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIncrementBid(bidStep * 2)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-3 font-mono-num text-sm font-semibold text-emerald-300 hover:bg-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {bidStep * 2}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIncrementBid(bidStep * 5)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-3 font-mono-num text-sm font-semibold text-emerald-300 hover:bg-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {bidStep * 5}
                      </button>
                      <button
                        type="button"
                        onClick={handleResetBidToBase}
                        title="Reset to base price"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-3 text-xs font-medium text-slate-300 hover:bg-slate-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Base
                      </button>
                    </div>
                  </div>

                  {/* Team Selector Grid */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Select Winning Team
                      </span>
                      {selectedTeam && (
                        <span className="text-xs font-semibold text-emerald-300">
                          Selected: {selectedTeam.name}
                        </span>
                      )}
                    </div>

                    {teams.length === 0 ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
                        No teams configured yet.{' '}
                        {isAdmin ? (
                          <>
                            Add teams in{' '}
                            <Link to="/admin" className="underline font-semibold">
                              Admin
                            </Link>
                            .
                          </>
                        ) : (
                          'Ask an Admin to add teams before selling players.'
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {teams.map((team) => {
                          const status = getTeamAuctionStatus(team, season);
                          const enteredPrice = Number(bidAmount) || effectiveBasePrice;
                          const withinPurse =
                            !season?.enablePurseLimit || status.remainingPurse >= enteredPrice;
                          const withinMaxBid =
                            status.maxBid === null || status.maxBid >= enteredPrice;
                          const disabled = status.squadFull || !withinPurse || !withinMaxBid;
                          const isSelected = selectedTeamId === team.id;

                          return (
                            <button
                              key={team.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleSelectTeam(team)}
                              title={
                                status.maxBid !== null
                                  ? `Max allowed bid: ${formatCurrency(status.maxBid, season)}`
                                  : undefined
                              }
                              className={`group relative flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                                isSelected
                                  ? 'border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-400/40'
                                  : disabled
                                    ? 'border-slate-800 bg-slate-950/60 opacity-45 cursor-not-allowed'
                                    : 'border-slate-800 bg-slate-900/90 hover:border-slate-600 hover:bg-slate-800/80'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-1.5">
                                <TeamLogo team={team} size="xs" />
                                <span className="font-display text-xs font-extrabold tracking-wide text-white truncate flex-1">
                                  {team.shortName || team.name}
                                </span>
                                <span className="font-mono-num text-[11px] text-slate-400">
                                  {status.playerCount}
                                  {season?.enableSquadLimit ? `/${status.maxSquad}` : ''}
                                </span>
                              </div>
                              <div className="mt-1 w-full truncate text-[11px] text-slate-400">
                                {team.name}
                              </div>
                              <div className="mt-1 flex w-full items-center justify-between gap-1 font-mono-num text-[10px]">
                                <span className="font-semibold text-emerald-300">
                                  {season?.enablePurseLimit
                                    ? formatCompactCurrency(status.remainingPurse, season)
                                    : formatCompactCurrency(status.spent, season)}
                                </span>
                                {status.maxBid !== null && (
                                  <span className="text-sky-300">
                                    Max {formatCompactCurrency(status.maxBid, season)}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Validation message */}
                  {selectedTeam && !saleValidation.valid && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200">
                      {saleValidation.error}
                    </div>
                  )}

                  {/* Sold / Unsold Action Buttons */}
                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <button
                      type="button"
                      disabled={!saleValidation.valid || submitting}
                      onClick={() =>
                        setConfirmAction({
                          type: 'sell',
                          title: 'Confirm Player Sale',
                          message: `Sell ${currentPlayer.name} to ${selectedTeam?.name} for ${formatCurrency(
                            Number(bidAmount),
                            season
                          )}? Sold players cannot return to any auction queue without an explicit Admin correction.`,
                          variant: 'primary',
                          confirmLabel: 'Confirm SOLD',
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-4 font-display text-base font-extrabold uppercase tracking-wide text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Gavel className="h-5 w-5" />
                      Mark SOLD
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        setConfirmAction({
                          type: 'unsold',
                          title: 'Mark Player Unsold',
                          message: `Mark ${currentPlayer.name} as Unsold? They will move to the Unsold queue and can be auctioned again in the next round.`,
                          variant: 'danger',
                          confirmLabel: 'Mark Unsold',
                        })
                      }
                      className="sm:w-48 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-5 py-4 font-display text-base font-bold uppercase tracking-wide text-rose-200 hover:bg-rose-500/25 transition disabled:opacity-50"
                    >
                      <UserX className="h-5 w-5" />
                      Unsold
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-6 border-t border-slate-800 pt-4 flex items-center justify-between text-xs text-slate-400">
                  <span>Live broadcast view — updates automatically as bids close.</span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Real-time Sync
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Empty / Waiting / Round-Complete State */
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 sm:p-10 text-center space-y-5">
              {isIdle && (
                <>
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                    <Play className="h-8 w-8" />
                  </div>
                  <div className="space-y-2 max-w-md mx-auto">
                    <h2 className="font-display text-2xl font-bold text-white">
                      Ready to Start {season?.name || 'Season 7'}
                    </h2>
                    <p className="text-sm text-slate-400">
                      {counts.available > 0
                        ? `${counts.available} available players and ${teams.length} teams are loaded.`
                        : 'Add teams and import players from the Admin page to begin.'}
                    </p>
                  </div>

                  {isOperator && (
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      {counts.available > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'start_round',
                              poolType: 'available',
                              eligibleCount: counts.available,
                              title: 'Start Round 1',
                              message: `Start Round 1 with ${counts.available} available players?`,
                              variant: 'primary',
                              confirmLabel: 'Start Round 1',
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 font-display text-base font-bold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/25"
                        >
                          <Play className="h-5 w-5" />
                          Start Round 1 ({counts.available} Players)
                        </button>
                      ) : isAdmin ? (
                        <Link
                          to="/admin"
                          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
                        >
                          Go to Admin Setup
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      ) : (
                        <p className="text-xs text-slate-400">
                          Waiting for an Admin to add teams and players.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {isActive && (
                <>
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                    <Sparkles className="h-8 w-8" />
                  </div>
                  <div className="space-y-2 max-w-md mx-auto">
                    <h2 className="font-display text-2xl font-bold text-white">
                      {eligiblePlayers.length > 0
                        ? `Round ${auctionState.roundNumber} — Ready for Next Player`
                        : `Round ${auctionState.roundNumber} Pool Exhausted`}
                    </h2>
                    <p className="text-sm text-slate-400">
                      {eligiblePlayers.length > 0
                        ? `${eligiblePlayers.length} players remaining in the ${
                            auctionState.roundPool === 'unsold' ? 'Unsold queue' : 'Available pool'
                          } (${season?.playerOrder === 'random' ? 'Random draw' : 'Sequential order'}).`
                        : `Every player in Round ${auctionState.roundNumber} has been processed.`}
                    </p>
                  </div>

                  {isOperator && (
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                      {eligiblePlayers.length > 0 ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleDrawNext}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-7 py-4 font-display text-base font-extrabold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/25 disabled:opacity-50"
                        >
                          {season?.playerOrder === 'random' ? (
                            <Shuffle className="h-5 w-5" />
                          ) : (
                            <ArrowRight className="h-5 w-5" />
                          )}
                          {submitting ? 'Drawing...' : 'Draw Next Player'}
                        </button>
                      ) : (
                        <>
                          {counts.unsold > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  type: 'complete_and_start_unsold',
                                  eligibleCount: counts.unsold,
                                  title: `Start Unsold Queue (Round ${(auctionState.roundNumber || 1) + 1})`,
                                  message: `Complete Round ${auctionState.roundNumber} and bring the ${counts.unsold} Unsold players back to auction so teams with remaining purse can bid?`,
                                  variant: 'primary',
                                  confirmLabel: `Start Round ${(auctionState.roundNumber || 1) + 1} (${counts.unsold} Unsold)`,
                                })
                              }
                              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 font-display text-sm sm:text-base font-bold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/25"
                            >
                              <Play className="h-5 w-5" />
                              Auction Unsold Queue ({counts.unsold} Players)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'complete_round',
                                title: `Complete Round ${auctionState.roundNumber}`,
                                message: `All players in Round ${auctionState.roundNumber} are processed. Close this round now?`,
                                variant: 'primary',
                                confirmLabel: 'Complete Round',
                              })
                            }
                            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3.5 font-display text-sm sm:text-base font-bold text-slate-950 hover:bg-amber-400"
                          >
                            <Flag className="h-5 w-5" />
                            Complete Round {auctionState.roundNumber}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {isRoundComplete && (
                <>
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <div className="space-y-2 max-w-lg mx-auto">
                    <h2 className="font-display text-2xl font-bold text-white">
                      Round {auctionState.roundNumber} Complete
                    </h2>
                    <p className="text-sm text-slate-300">
                      <span className="font-semibold text-emerald-300">{counts.sold} Sold</span> •{' '}
                      <span className="font-semibold text-rose-300">
                        {counts.unsold} in Unsold Queue
                      </span>
                      {counts.available > 0 && (
                        <>
                          {' '}
                          •{' '}
                          <span className="font-semibold text-sky-300">
                            {counts.available} Newly Available
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {isOperator && (
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      {counts.unsold > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'start_round',
                              poolType: 'unsold',
                              eligibleCount: counts.unsold,
                              title: `Start Round ${(auctionState.roundNumber || 1) + 1} (Unsold Queue)`,
                              message: `Start Round ${(auctionState.roundNumber || 1) + 1} using the ${counts.unsold} players in the Unsold queue?`,
                              variant: 'primary',
                              confirmLabel: 'Start Unsold Round',
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 font-display text-sm sm:text-base font-bold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/25"
                        >
                          <Play className="h-5 w-5" />
                          Start Round {(auctionState.roundNumber || 1) + 1} from Unsold Queue (
                          {counts.unsold})
                        </button>
                      )}

                      {counts.available > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'start_round',
                              poolType: 'available',
                              eligibleCount: counts.available,
                              title: `Start Round ${(auctionState.roundNumber || 1) + 1} (Available Pool)`,
                              message: `Start a new round for the ${counts.available} available players?`,
                              variant: 'primary',
                              confirmLabel: 'Start Available Round',
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-5 py-3.5 text-sm font-bold text-sky-200 hover:bg-sky-500/25"
                        >
                          Auction Available Pool ({counts.available})
                        </button>
                      )}

                      {counts.unsold === 0 && counts.available === 0 && (
                        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3 text-sm font-semibold text-emerald-300">
                          All players have been sold! Season auction finished.
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar: Live Team Standings & Recent Activity */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-white">Team Standings</h2>
              <Link to="/teams" className="text-xs font-semibold text-emerald-400 hover:underline">
                View All →
              </Link>
            </div>

            {teams.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No teams created yet.</p>
            ) : (
              <div className="space-y-2">
                {teams.map((team) => {
                  const status = getTeamAuctionStatus(team, season);
                  return (
                    <Link
                      key={team.id}
                      to={`/teams/${team.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2.5 hover:border-slate-700 hover:bg-slate-800/60 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamLogo team={team} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">
                            {team.name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-num">
                            {status.playerCount}
                            {season?.enableSquadLimit ? `/${status.maxSquad}` : ''} players
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-xs font-bold text-emerald-300">
                          {season?.enablePurseLimit
                            ? formatCompactCurrency(status.remainingPurse, season)
                            : formatCompactCurrency(status.spent, season)}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-num">
                          {status.maxBid !== null
                            ? `Max ${formatCompactCurrency(status.maxBid, season)}`
                            : season?.enablePurseLimit
                              ? 'left'
                              : 'spent'}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-white">Recent Events</h2>
              <Link
                to="/history"
                className="text-xs font-semibold text-emerald-400 hover:underline"
              >
                Full Log →
              </Link>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No auction events yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {history.slice(0, 6).map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-xl border border-slate-800/70 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="font-medium text-slate-200">{ev.note}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{ev.actorName || 'System'}</span>
                      <span>{ev.type?.replace('_', ' ')}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        variant={confirmAction?.variant}
        confirmLabel={confirmAction?.confirmLabel}
        loading={submitting}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
