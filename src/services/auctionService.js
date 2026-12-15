import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  DEFAULT_SEASON_CONFIG,
  getEffectiveBasePrice,
  getEligiblePlayersForRound,
  pickNextCandidate,
  validateSale,
} from '../lib/auctionRules.js';
import { db, DEFAULT_SEASON_ID, isFirebaseConfigured } from '../lib/firebase.js';

function assertDb() {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
}

function buildActorMeta(actor) {
  return {
    actorUid: actor?.uid || 'unknown',
    actorEmail: actor?.email || '',
    actorName: actor?.displayName || actor?.email || 'Operator',
    actorRole: actor?.role || 'operator',
  };
}

function createHistoryRef(seasonId) {
  return doc(collection(db, 'seasons', seasonId, 'history'));
}

// ---------------------------------------------------------------------------
// Real-time Subscriptions
// ---------------------------------------------------------------------------

export function subscribeToSeason(seasonId = DEFAULT_SEASON_ID, callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback({ id: seasonId, ...DEFAULT_SEASON_CONFIG, _missingConfig: true });
    return () => {};
  }
  return onSnapshot(
    doc(db, 'seasons', seasonId),
    (snap) => {
      if (snap.exists()) {
        callback({ id: snap.id, ...DEFAULT_SEASON_CONFIG, ...snap.data() });
      } else {
        callback({ id: seasonId, ...DEFAULT_SEASON_CONFIG, _notInitialized: true });
      }
    },
    onError
  );
}

export function subscribeToAuctionState(seasonId = DEFAULT_SEASON_ID, callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback({ status: 'idle', roundNumber: 1, roundPool: 'available', currentPlayerId: null });
    return () => {};
  }
  return onSnapshot(
    doc(db, 'seasons', seasonId, 'auction', 'state'),
    (snap) => {
      if (snap.exists()) {
        callback({ id: snap.id, ...snap.data() });
      } else {
        callback({
          status: 'idle',
          roundNumber: 1,
          roundPool: 'available',
          currentPlayerId: null,
        });
      }
    },
    onError
  );
}

export function subscribeToTeams(seasonId = DEFAULT_SEASON_ID, callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'seasons', seasonId, 'teams'), orderBy('name', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );
}

export function subscribeToPlayers(seasonId = DEFAULT_SEASON_ID, callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'seasons', seasonId, 'players'), orderBy('orderIndex', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );
}

export function subscribeToHistory(seasonId = DEFAULT_SEASON_ID, callback, onError, maxItems = 250) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'seasons', seasonId, 'history'),
    orderBy('timestamp', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );
}

// ---------------------------------------------------------------------------
// Atomic Auction Operations (Firestore Transactions)
// ---------------------------------------------------------------------------

/**
 * Start a round from either the 'available' pool (Round 1) or 'unsold' pool (Round 2+).
 */
export async function startAuctionRound({
  seasonId = DEFAULT_SEASON_ID,
  poolType = 'available',
  eligibleCount,
  actor,
}) {
  assertDb();
  if (!eligibleCount || eligibleCount <= 0) {
    throw new Error(
      poolType === 'unsold'
        ? 'There are no unsold players left to auction.'
        : 'There are no available players to start the round. Add or import players first.'
    );
  }

  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const historyRef = createHistoryRef(seasonId);
  const actorMeta = buildActorMeta(actor);

  return runTransaction(db, async (tx) => {
    const stateSnap = await tx.get(stateRef);
    const current = stateSnap.exists()
      ? stateSnap.data()
      : { status: 'idle', roundNumber: 0, roundPool: 'available', currentPlayerId: null };

    if (current.status === 'active') {
      throw new Error('A round is already active. Complete the current round first.');
    }
    if (current.currentPlayerId) {
      throw new Error('A player is currently on the block. Resolve them before starting a new round.');
    }

    const nextRoundNumber =
      poolType === 'available' && Number(current.roundNumber || 0) === 0
        ? 1
        : Number(current.roundNumber || 1) + (current.status === 'round_complete' ? 1 : 0);

    const resolvedRound = Math.max(1, nextRoundNumber);

    tx.set(
      stateRef,
      {
        status: 'active',
        roundNumber: resolvedRound,
        roundPool: poolType,
        currentPlayerId: null,
        roundStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: actorMeta,
      },
      { merge: true }
    );

    tx.set(historyRef, {
      type: 'ROUND_STARTED',
      roundNumber: resolvedRound,
      poolType,
      note:
        poolType === 'unsold'
          ? `Round ${resolvedRound} started from Unsold queue (${eligibleCount} players)`
          : `Round ${resolvedRound} started (${eligibleCount} available players)`,
      timestamp: serverTimestamp(),
      ...actorMeta,
    });

    return { roundNumber: resolvedRound, poolType };
  });
}

/**
 * Draw the next eligible player onto the live auction block, or complete the round if none remain.
 */
export async function drawNextPlayer({
  seasonId = DEFAULT_SEASON_ID,
  players = [],
  orderMode = 'sequential',
  actor,
}) {
  assertDb();
  const seasonRef = doc(db, 'seasons', seasonId);
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const actorMeta = buildActorMeta(actor);

  // First read current state outside or pick candidate inside?
  // Because Web SDK transactions cannot run queries, we pick the candidate from the live list,
  // then verify every invariant atomically inside runTransaction.
  return runTransaction(db, async (tx) => {
    const [seasonSnap, stateSnap] = await Promise.all([
      tx.get(seasonRef),
      tx.get(stateRef),
    ]);
    const season = seasonSnap.exists()
      ? { ...DEFAULT_SEASON_CONFIG, ...seasonSnap.data() }
      : DEFAULT_SEASON_CONFIG;

    if (!stateSnap.exists()) {
      throw new Error('Auction has not been started yet.');
    }
    const state = stateSnap.data();

    if (state.status !== 'active') {
      throw new Error('Cannot draw a player because no round is currently active.');
    }
    if (state.currentPlayerId) {
      throw new Error('Another operator already brought a player to the block.');
    }

    const eligible = getEligiblePlayersForRound(
      players,
      state.roundPool,
      state.roundNumber
    );

    if (eligible.length === 0) {
      tx.update(stateRef, {
        status: 'round_complete',
        currentPlayerId: null,
        currentBid: null,
        leadingTeamId: null,
        leadingTeamName: null,
        updatedAt: serverTimestamp(),
        updatedBy: actorMeta,
      });

      const historyRef = createHistoryRef(seasonId);
      tx.set(historyRef, {
        type: 'ROUND_COMPLETED',
        roundNumber: state.roundNumber,
        poolType: state.roundPool,
        note: `Round ${state.roundNumber} completed — all players in pool processed`,
        timestamp: serverTimestamp(),
        ...actorMeta,
      });

      return { completed: true, player: null };
    }

    const candidate = pickNextCandidate(eligible, orderMode);
    const playerRef = doc(db, 'seasons', seasonId, 'players', candidate.id);
    const playerSnap = await tx.get(playerRef);

    if (!playerSnap.exists()) {
      throw new Error('Selected player no longer exists. Please try drawing again.');
    }
    const freshPlayer = playerSnap.data();

    if (freshPlayer.status === 'sold') {
      throw new Error(`${freshPlayer.name} is already Sold and cannot re-enter the auction.`);
    }
    if (freshPlayer.status !== state.roundPool) {
      throw new Error(`${freshPlayer.name} is no longer eligible for this round. Please try again.`);
    }
    if (
      state.roundPool === 'unsold' &&
      Number(freshPlayer.lastUnsoldRound || 0) >= Number(state.roundNumber || 1)
    ) {
      throw new Error(`${freshPlayer.name} was already processed in Round ${state.roundNumber}.`);
    }

    const initialBid = getEffectiveBasePrice(freshPlayer, season);

    tx.update(stateRef, {
      currentPlayerId: candidate.id,
      currentBid: initialBid,
      leadingTeamId: null,
      leadingTeamName: null,
      updatedAt: serverTimestamp(),
      updatedBy: actorMeta,
    });

    return { completed: false, player: { id: candidate.id, ...freshPlayer } };
  });
}

/**
 * Broadcast the live bid price and leading team in real time to all connected viewers.
 */
export async function updateLiveBid({
  seasonId = DEFAULT_SEASON_ID,
  playerId,
  currentBid,
  leadingTeam = null,
  actor,
}) {
  assertDb();
  const numericBid = Number(currentBid);
  if (!Number.isFinite(numericBid) || numericBid <= 0) return;

  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const actorMeta = buildActorMeta(actor);

  await runTransaction(db, async (tx) => {
    const stateSnap = await tx.get(stateRef);
    if (!stateSnap.exists()) return;
    const state = stateSnap.data();
    if (state.status !== 'active' || state.currentPlayerId !== playerId) return;

    tx.update(stateRef, {
      currentBid: numericBid,
      leadingTeamId: leadingTeam?.id || null,
      leadingTeamName: leadingTeam?.name || null,
      updatedAt: serverTimestamp(),
      updatedBy: actorMeta,
    });
  });
}

/**
 * Complete the current round explicitly when no eligible players remain.
 */
export async function completeCurrentRound({
  seasonId = DEFAULT_SEASON_ID,
  players = [],
  actor,
}) {
  assertDb();
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const historyRef = createHistoryRef(seasonId);
  const actorMeta = buildActorMeta(actor);

  return runTransaction(db, async (tx) => {
    const stateSnap = await tx.get(stateRef);
    if (!stateSnap.exists()) {
      throw new Error('Auction state not found.');
    }
    const state = stateSnap.data();
    if (state.status !== 'active') {
      throw new Error('Round is not active.');
    }
    if (state.currentPlayerId) {
      throw new Error('Resolve the current player on the block before closing the round.');
    }

    const remaining = getEligiblePlayersForRound(
      players,
      state.roundPool,
      state.roundNumber
    );
    if (remaining.length > 0) {
      throw new Error(`There are still ${remaining.length} players remaining in this round.`);
    }

    tx.update(stateRef, {
      status: 'round_complete',
      currentPlayerId: null,
      updatedAt: serverTimestamp(),
      updatedBy: actorMeta,
    });

    tx.set(historyRef, {
      type: 'ROUND_COMPLETED',
      roundNumber: state.roundNumber,
      poolType: state.roundPool,
      note: `Round ${state.roundNumber} completed`,
      timestamp: serverTimestamp(),
      ...actorMeta,
    });
  });
}

/**
 * Atomically sell the current player on the block to a team and update counters + audit history.
 */
export async function sellCurrentPlayer({
  seasonId = DEFAULT_SEASON_ID,
  playerId,
  teamId,
  finalPrice,
  actor,
}) {
  assertDb();
  const numericPrice = Number(finalPrice);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    throw new Error('Enter a valid final price.');
  }

  const seasonRef = doc(db, 'seasons', seasonId);
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const playerRef = doc(db, 'seasons', seasonId, 'players', playerId);
  const teamRef = doc(db, 'seasons', seasonId, 'teams', teamId);
  const historyRef = createHistoryRef(seasonId);
  const actorMeta = buildActorMeta(actor);

  return runTransaction(db, async (tx) => {
    const [seasonSnap, stateSnap, playerSnap, teamSnap] = await Promise.all([
      tx.get(seasonRef),
      tx.get(stateRef),
      tx.get(playerRef),
      tx.get(teamRef),
    ]);

    const season = seasonSnap.exists()
      ? { ...DEFAULT_SEASON_CONFIG, ...seasonSnap.data() }
      : DEFAULT_SEASON_CONFIG;

    if (!stateSnap.exists() || stateSnap.data().status !== 'active') {
      throw new Error('No active auction round.');
    }
    const state = stateSnap.data();
    if (state.currentPlayerId !== playerId) {
      throw new Error('This player is no longer on the live block (another operator may have processed them).');
    }
    if (!playerSnap.exists()) {
      throw new Error('Player record not found.');
    }
    if (!teamSnap.exists()) {
      throw new Error('Selected team record not found.');
    }

    const player = { id: playerSnap.id, ...playerSnap.data() };
    const team = { id: teamSnap.id, ...teamSnap.data() };

    const check = validateSale({
      player,
      team,
      finalPrice: numericPrice,
      season,
    });
    if (!check.valid) {
      throw new Error(check.error);
    }

    tx.update(playerRef, {
      status: 'sold',
      soldToTeamId: team.id,
      soldToTeamName: team.name,
      soldPrice: numericPrice,
      soldInRound: state.roundNumber || 1,
      soldAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.update(teamRef, {
      spent: Number(team.spent || 0) + numericPrice,
      playerCount: Number(team.playerCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });

    tx.update(stateRef, {
      currentPlayerId: null,
      currentBid: null,
      leadingTeamId: null,
      leadingTeamName: null,
      lastSale: {
        eventId: historyRef.id,
        playerId: player.id,
        playerName: player.name,
        playerSpecialty: player.specialty || '',
        teamId: team.id,
        teamName: team.name,
        teamShortName: team.shortName || '',
        teamColor: team.color || '#10b981',
        amount: numericPrice,
        roundNumber: state.roundNumber || 1,
      },
      updatedAt: serverTimestamp(),
      updatedBy: actorMeta,
    });

    tx.set(historyRef, {
      type: 'PLAYER_SOLD',
      playerId: player.id,
      playerName: player.name,
      playerSpecialty: player.specialty || '',
      teamId: team.id,
      teamName: team.name,
      amount: numericPrice,
      roundNumber: state.roundNumber || 1,
      note: `${player.name} sold to ${team.name} for ${numericPrice}`,
      isDemo: Boolean(player.isDemo || team.isDemo),
      timestamp: serverTimestamp(),
      ...actorMeta,
    });

    return { playerName: player.name, teamName: team.name, amount: numericPrice };
  });
}

/**
 * Atomically mark the current player on the block as Unsold and move them to the Unsold queue.
 */
export async function markCurrentPlayerUnsold({
  seasonId = DEFAULT_SEASON_ID,
  playerId,
  actor,
}) {
  assertDb();
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const playerRef = doc(db, 'seasons', seasonId, 'players', playerId);
  const historyRef = createHistoryRef(seasonId);
  const actorMeta = buildActorMeta(actor);

  return runTransaction(db, async (tx) => {
    const [stateSnap, playerSnap] = await Promise.all([
      tx.get(stateRef),
      tx.get(playerRef),
    ]);

    if (!stateSnap.exists() || stateSnap.data().status !== 'active') {
      throw new Error('No active auction round.');
    }
    const state = stateSnap.data();
    if (state.currentPlayerId !== playerId) {
      throw new Error('This player is no longer on the live block.');
    }
    if (!playerSnap.exists()) {
      throw new Error('Player record not found.');
    }

    const player = playerSnap.data();
    if (player.status === 'sold') {
      throw new Error(`${player.name} is already marked Sold and cannot be marked Unsold.`);
    }

    tx.update(playerRef, {
      status: 'unsold',
      lastUnsoldRound: state.roundNumber || 1,
      updatedAt: serverTimestamp(),
    });

    tx.update(stateRef, {
      currentPlayerId: null,
      currentBid: null,
      leadingTeamId: null,
      leadingTeamName: null,
      lastSale: {
        eventId: historyRef.id,
        playerId: player.id,
        playerName: player.name,
        playerSpecialty: player.specialty || '',
        teamId: team.id,
        teamName: team.name,
        teamShortName: team.shortName || '',
        teamColor: team.color || '#10b981',
        amount: numericPrice,
        roundNumber: state.roundNumber || 1,
      },
      updatedAt: serverTimestamp(),
      updatedBy: actorMeta,
    });

    tx.set(historyRef, {
      type: 'PLAYER_UNSOLD',
      playerId,
      playerName: player.name,
      playerSpecialty: player.specialty || '',
      roundNumber: state.roundNumber || 1,
      note: `${player.name} marked Unsold in Round ${state.roundNumber || 1}`,
      isDemo: Boolean(player.isDemo),
      timestamp: serverTimestamp(),
      ...actorMeta,
    });

    return { playerName: player.name };
  });
}

/**
 * Explicit Admin Correction: reassign a sold player, adjust their price, or revert them to a queue.
 * All team spend and squad counts are updated atomically and logged in immutable history.
 */
export async function adminCorrectSoldPlayer({
  seasonId = DEFAULT_SEASON_ID,
  playerId,
  correctionType, // 'reassign' | 'revert_available' | 'revert_unsold'
  newTeamId,
  newPrice,
  reason,
  actor,
}) {
  assertDb();
  if (!reason || !reason.trim()) {
    throw new Error('Please enter a reason for this administrative correction.');
  }

  const seasonRef = doc(db, 'seasons', seasonId);
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  const playerRef = doc(db, 'seasons', seasonId, 'players', playerId);
  const historyRef = createHistoryRef(seasonId);
  const actorMeta = buildActorMeta(actor);

  return runTransaction(db, async (tx) => {
    const [seasonSnap, stateSnap, playerSnap] = await Promise.all([
      tx.get(seasonRef),
      tx.get(stateRef),
      tx.get(playerRef),
    ]);

    const season = seasonSnap.exists()
      ? { ...DEFAULT_SEASON_CONFIG, ...seasonSnap.data() }
      : DEFAULT_SEASON_CONFIG;

    if (stateSnap.exists() && stateSnap.data().currentPlayerId === playerId) {
      throw new Error('Cannot correct a player while they are on the live auction block.');
    }
    if (!playerSnap.exists()) {
      throw new Error('Player not found.');
    }

    const player = { id: playerSnap.id, ...playerSnap.data() };
    const previousState = {
      status: player.status,
      soldToTeamId: player.soldToTeamId || null,
      soldToTeamName: player.soldToTeamName || null,
      soldPrice: player.soldPrice || null,
    };

    const oldTeamId = player.soldToTeamId || null;
    const oldPrice = Number(player.soldPrice || 0);

    let oldTeamSnap = null;
    let newTeamSnap = null;

    if (oldTeamId) {
      oldTeamSnap = await tx.get(doc(db, 'seasons', seasonId, 'teams', oldTeamId));
    }
    if (correctionType === 'reassign') {
      if (!newTeamId) throw new Error('Select a target team.');
      if (newTeamId === oldTeamId) {
        newTeamSnap = oldTeamSnap;
      } else {
        newTeamSnap = await tx.get(doc(db, 'seasons', seasonId, 'teams', newTeamId));
      }
      if (!newTeamSnap || !newTeamSnap.exists()) {
        throw new Error('Target team not found.');
      }
    }

    // Reverse old team spend & playerCount if player was sold
    if (player.status === 'sold' && oldTeamSnap?.exists()) {
      const oldTeam = oldTeamSnap.data();
      tx.update(oldTeamSnap.ref, {
        spent: Math.max(0, Number(oldTeam.spent || 0) - oldPrice),
        playerCount: Math.max(0, Number(oldTeam.playerCount || 0) - 1),
        updatedAt: serverTimestamp(),
      });
    }

    if (correctionType === 'revert_available' || correctionType === 'revert_unsold') {
      const nextStatus = correctionType === 'revert_available' ? 'available' : 'unsold';
      tx.update(playerRef, {
        status: nextStatus,
        soldToTeamId: null,
        soldToTeamName: null,
        soldPrice: null,
        soldInRound: null,
        soldAt: null,
        lastUnsoldRound: nextStatus === 'unsold' ? 0 : null,
        updatedAt: serverTimestamp(),
      });

      tx.set(historyRef, {
        type: 'ADMIN_CORRECTION',
        playerId: player.id,
        playerName: player.name,
        teamId: oldTeamId,
        teamName: player.soldToTeamName || null,
        amount: oldPrice,
        previousState,
        note: `Admin reverted ${player.name} to ${nextStatus.toUpperCase()} queue. Reason: ${reason.trim()}`,
        isDemo: Boolean(player.isDemo),
        timestamp: serverTimestamp(),
        ...actorMeta,
      });
      return;
    }

    if (correctionType === 'reassign') {
      const parsedPrice = Number(newPrice);
      const targetTeamRaw = newTeamSnap.data();
      // Adjust simulated target team state if reassigning within the same team
      const effectiveTargetTeam =
        newTeamId === oldTeamId && player.status === 'sold'
          ? {
              id: newTeamSnap.id,
              ...targetTeamRaw,
              spent: Math.max(0, Number(targetTeamRaw.spent || 0) - oldPrice),
              playerCount: Math.max(0, Number(targetTeamRaw.playerCount || 0) - 1),
            }
          : { id: newTeamSnap.id, ...targetTeamRaw };

      const validation = validateSale({
        player: { ...player, status: 'available' },
        team: effectiveTargetTeam,
        finalPrice: parsedPrice,
        season,
      });
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      tx.update(newTeamSnap.ref, {
        spent: Number(effectiveTargetTeam.spent || 0) + parsedPrice,
        playerCount: Number(effectiveTargetTeam.playerCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      tx.update(playerRef, {
        status: 'sold',
        soldToTeamId: newTeamSnap.id,
        soldToTeamName: targetTeamRaw.name,
        soldPrice: parsedPrice,
        soldInRound: player.soldInRound || (stateSnap.exists() ? stateSnap.data().roundNumber : 1),
        soldAt: player.soldAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(historyRef, {
        type: 'ADMIN_CORRECTION',
        playerId: player.id,
        playerName: player.name,
        teamId: newTeamSnap.id,
        teamName: targetTeamRaw.name,
        amount: parsedPrice,
        previousState,
        note: `Admin reassigned ${player.name} to ${targetTeamRaw.name} (${parsedPrice}). Reason: ${reason.trim()}`,
        isDemo: Boolean(player.isDemo),
        timestamp: serverTimestamp(),
        ...actorMeta,
      });
    }
  });
}
