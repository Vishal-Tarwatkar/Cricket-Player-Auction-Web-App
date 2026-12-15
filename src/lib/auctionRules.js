/**
 * Pure business logic and validation helpers for the Cricket Auction.
 * Keeping these rules pure makes them easy to test and reuse across UI and services.
 */

export const DEFAULT_SEASON_CONFIG = {
  name: 'Season 7',
  currencyLabel: 'PTS',
  currencyPosition: 'suffix', // 'prefix' | 'suffix'
  basePrice: 1000,
  bidStep: 200,
  enablePurseLimit: true,
  defaultTeamPurse: 25000,
  enableSquadLimit: true,
  maxSquadSize: 10, // 10 auction players per team (+ 1 Owner and 1 Captain added at team creation)
  playerOrder: 'sequential', // 'sequential' | 'random'
};

export const SPECIALTIES = [
  'Batsman',
  'Bowler',
  'All-Rounder',
  'Wicketkeeper',
];

/**
 * Resolve effective base price for a player, falling back to season basePrice.
 */
export function getEffectiveBasePrice(player, season) {
  const playerBase = Number(player?.basePrice);
  if (Number.isFinite(playerBase) && playerBase > 0) {
    return playerBase;
  }
  const seasonBase = Number(season?.basePrice);
  return Number.isFinite(seasonBase) && seasonBase > 0 ? seasonBase : 1000;
}

/**
 * Resolve effective purse limit for a team, falling back to season defaultTeamPurse.
 */
export function getEffectiveTeamPurse(team, season) {
  const teamPurse = Number(team?.purseLimit);
  if (Number.isFinite(teamPurse) && teamPurse > 0) {
    return teamPurse;
  }
  const seasonPurse = Number(season?.defaultTeamPurse);
  return Number.isFinite(seasonPurse) && seasonPurse > 0 ? seasonPurse : 25000;
}

/**
 * Returns players eligible for the given round pool & round number.
 * - For 'available' pool (Round 1): status === 'available'
 * - For 'unsold' pool (Round 2+): status === 'unsold' AND (lastUnsoldRound ?? 0) < roundNumber
 */
export function getEligiblePlayersForRound(players = [], roundPool = 'available', roundNumber = 1) {
  return players.filter((player) => {
    if (player.status === 'sold') return false;
    if (roundPool === 'available') {
      return player.status === 'available';
    }
    if (roundPool === 'unsold') {
      return (
        player.status === 'unsold' &&
        Number(player.lastUnsoldRound || 0) < Number(roundNumber || 1)
      );
    }
    return false;
  });
}

/**
 * Pick the next player from eligible candidates in sequential or random mode.
 */
export function pickNextCandidate(eligiblePlayers = [], orderMode = 'sequential', randomFn = Math.random) {
  if (!eligiblePlayers.length) return null;

  if (orderMode === 'random') {
    const idx = Math.floor(randomFn() * eligiblePlayers.length);
    return eligiblePlayers[Math.min(idx, eligiblePlayers.length - 1)];
  }

  const sorted = [...eligiblePlayers].sort((a, b) => {
    const idxA = Number.isFinite(Number(a.orderIndex)) ? Number(a.orderIndex) : Number.MAX_SAFE_INTEGER;
    const idxB = Number.isFinite(Number(b.orderIndex)) ? Number(b.orderIndex) : Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  return sorted[0];
}

/**
 * Compute max bid, remaining purse, slots left, and reserve for a team.
 *
 * Optimum Max-Bid Formula (ensures a team can always fill its remaining auction slots
 * at least at the season's minimum basePrice):
 *   slotsLeft = max(0, maxSquadSize - playerCount)
 *   reservedForRemaining = max(0, slotsLeft - 1) * seasonBasePrice
 *   maxBid = max(0, remainingPurse - reservedForRemaining)
 */
export function getTeamAuctionStatus(team, season) {
  const purseLimit = getEffectiveTeamPurse(team, season);
  const spent = Number(team?.spent || 0);
  const remainingPurse = Math.max(0, purseLimit - spent);
  const playerCount = Number(team?.playerCount || 0);
  const maxSquad = Number(season?.maxSquadSize || 0);
  const minBaseReserve = Math.max(1, Number(season?.basePrice || 1000));

  const squadLimitEnabled = Boolean(season?.enableSquadLimit && maxSquad > 0);
  const purseLimitEnabled = Boolean(season?.enablePurseLimit);

  const slotsLeft = squadLimitEnabled ? Math.max(0, maxSquad - playerCount) : null;
  const squadFull = Boolean(squadLimitEnabled && slotsLeft <= 0);
  const purseExhausted = Boolean(purseLimitEnabled && remainingPurse <= 0);

  let reservedForRemaining = 0;
  let maxBid = null;

  if (purseLimitEnabled) {
    if (squadLimitEnabled) {
      if (slotsLeft <= 0) {
        maxBid = 0;
      } else {
        reservedForRemaining = Math.max(0, slotsLeft - 1) * minBaseReserve;
        maxBid = Math.max(0, remainingPurse - reservedForRemaining);
      }
    } else {
      maxBid = remainingPurse;
    }
  }

  const canBid = !squadFull && !purseExhausted && (maxBid === null || maxBid > 0);

  return {
    purseLimit,
    spent,
    remainingPurse,
    playerCount,
    maxSquad,
    slotsLeft,
    reservedForRemaining,
    maxBid,
    squadFull,
    purseExhausted,
    canBid,
  };
}

/**
 * Validate whether a team can purchase a player at finalPrice.
 * Returns { valid: boolean, error?: string }
 */
export function validateSale({ player, team, finalPrice, season }) {
  if (!player) {
    return { valid: false, error: 'No player is currently selected.' };
  }
  if (player.status === 'sold') {
    return { valid: false, error: `${player.name} is already marked Sold.` };
  }
  if (!team) {
    return { valid: false, error: 'Please select a buying team.' };
  }

  const price = Number(finalPrice);
  if (!Number.isFinite(price) || price <= 0) {
    return { valid: false, error: 'Final price must be a positive number.' };
  }

  const basePrice = getEffectiveBasePrice(player, season);
  if (price < basePrice) {
    return {
      valid: false,
      error: `Final price (${price}) cannot be below the base price (${basePrice}).`,
    };
  }

  const status = getTeamAuctionStatus(team, season);

  if (season?.enableSquadLimit) {
    const maxSquad = Number(season.maxSquadSize || 0);
    if (maxSquad > 0 && status.playerCount + 1 > maxSquad) {
      return {
        valid: false,
        error: `${team.name} has reached the squad limit (${status.playerCount}/${maxSquad} players).`,
      };
    }
  }

  if (season?.enablePurseLimit) {
    if (status.spent + price > status.purseLimit) {
      return {
        valid: false,
        error: `${team.name} only has ${status.remainingPurse.toLocaleString()} remaining in purse (limit ${status.purseLimit.toLocaleString()}).`,
      };
    }

    if (season?.enableSquadLimit && status.maxBid !== null && price > status.maxBid) {
      const remainingSlotsAfterThis = Math.max(0, (status.slotsLeft || 1) - 1);
      return {
        valid: false,
        error: `${team.name}'s max bid is ${status.maxBid.toLocaleString()} (must reserve ${status.reservedForRemaining.toLocaleString()} for ${remainingSlotsAfterThis} remaining slot${remainingSlotsAfterThis === 1 ? '' : 's'}).`,
      };
    }
  }

  return { valid: true };
}
