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
  maxSquadSize: 12,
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

  if (season?.enableSquadLimit) {
    const maxSquad = Number(season.maxSquadSize || 0);
    const currentCount = Number(team.playerCount || 0);
    if (maxSquad > 0 && currentCount + 1 > maxSquad) {
      return {
        valid: false,
        error: `${team.name} has reached the squad limit (${currentCount}/${maxSquad} players).`,
      };
    }
  }

  if (season?.enablePurseLimit) {
    const purseLimit = getEffectiveTeamPurse(team, season);
    const currentSpent = Number(team.spent || 0);
    const remaining = purseLimit - currentSpent;
    if (currentSpent + price > purseLimit) {
      return {
        valid: false,
        error: `${team.name} only has ${remaining.toLocaleString()} remaining in purse (limit ${purseLimit.toLocaleString()}).`,
      };
    }
  }

  return { valid: true };
}

/**
 * Compute max bid a team can currently place while respecting purse & squad rules.
 */
export function getTeamAuctionStatus(team, season) {
  const purseLimit = getEffectiveTeamPurse(team, season);
  const spent = Number(team?.spent || 0);
  const remainingPurse = Math.max(0, purseLimit - spent);
  const playerCount = Number(team?.playerCount || 0);
  const maxSquad = Number(season?.maxSquadSize || 0);

  const squadFull = Boolean(season?.enableSquadLimit && maxSquad > 0 && playerCount >= maxSquad);
  const purseExhausted = Boolean(season?.enablePurseLimit && remainingPurse <= 0);

  return {
    purseLimit,
    spent,
    remainingPurse,
    playerCount,
    maxSquad,
    squadFull,
    purseExhausted,
    canBid: !squadFull && !purseExhausted,
  };
}
