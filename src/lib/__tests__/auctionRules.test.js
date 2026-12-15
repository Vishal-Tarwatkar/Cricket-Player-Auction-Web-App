import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_SEASON_CONFIG,
  getEligiblePlayersForRound,
  getTeamAuctionStatus,
  pickNextCandidate,
  validateSale,
} from '../auctionRules.js';

describe('auctionRules', () => {
  const season = {
    ...DEFAULT_SEASON_CONFIG,
    basePrice: 1000,
    enablePurseLimit: true,
    defaultTeamPurse: 10000,
    enableSquadLimit: true,
    maxSquadSize: 3,
  };

  it('prevents selling an already-sold player', () => {
    const res = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'sold' },
      team: { id: 't1', name: 'Team 1', spent: 0, playerCount: 0 },
      finalPrice: 1200,
      season,
    });
    assert.equal(res.valid, false);
    assert.match(res.error, /already marked Sold/i);
  });

  it('rejects sale below effective base price', () => {
    const res = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'available', basePrice: 1500 },
      team: { id: 't1', name: 'Team 1', spent: 0, playerCount: 0 },
      finalPrice: 1200,
      season,
    });
    assert.equal(res.valid, false);
    assert.match(res.error, /below the base price/i);
  });

  it('enforces team purse limit when enabled', () => {
    const res = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'available' },
      team: { id: 't1', name: 'Team 1', spent: 9200, playerCount: 1 },
      finalPrice: 1000,
      season,
    });
    assert.equal(res.valid, false);
    assert.match(res.error, /remaining in purse/i);
  });

  it('enforces team squad limit when enabled', () => {
    const res = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'available' },
      team: { id: 't1', name: 'Team 1', spent: 3000, playerCount: 3 },
      finalPrice: 1000,
      season,
    });
    assert.equal(res.valid, false);
    assert.match(res.error, /squad limit/i);
  });

  it('enforces optimum max bid reserve for remaining 10-player auction slots', () => {
    const fullSeason = {
      ...DEFAULT_SEASON_CONFIG,
      basePrice: 1000,
      enablePurseLimit: true,
      defaultTeamPurse: 25000,
      enableSquadLimit: true,
      maxSquadSize: 10,
    };

    // 0 players bought -> 10 slots left -> must reserve 9 * 1000 = 9000 -> maxBid = 16000
    const startStatus = getTeamAuctionStatus({ spent: 0, playerCount: 0 }, fullSeason);
    assert.equal(startStatus.slotsLeft, 10);
    assert.equal(startStatus.reservedForRemaining, 9000);
    assert.equal(startStatus.maxBid, 16000);

    const tooHigh = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'available' },
      team: { id: 't1', name: 'Team 1', spent: 0, playerCount: 0 },
      finalPrice: 16500,
      season: fullSeason,
    });
    assert.equal(tooHigh.valid, false);
    assert.match(tooHigh.error, /max bid is 16,000/i);

    const exactMax = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'available' },
      team: { id: 't1', name: 'Team 1', spent: 0, playerCount: 0 },
      finalPrice: 16000,
      season: fullSeason,
    });
    assert.equal(exactMax.valid, true);

    // Last slot (9/10 bought) -> 0 slots after this -> maxBid equals entire remaining purse
    const lastSlot = getTeamAuctionStatus({ spent: 21500, playerCount: 9 }, fullSeason);
    assert.equal(lastSlot.slotsLeft, 1);
    assert.equal(lastSlot.reservedForRemaining, 0);
    assert.equal(lastSlot.maxBid, 3500);
  });

  it('allows valid sale within base price, purse, and squad limits', () => {
    const res = validateSale({
      player: { id: 'p1', name: 'Player A', status: 'available' },
      team: { id: 't1', name: 'Team 1', spent: 3000, playerCount: 2 },
      finalPrice: 2000,
      season,
    });
    assert.equal(res.valid, true);
  });

  it('filters eligible players accurately across available and unsold rounds', () => {
    const players = [
      { id: '1', status: 'available', orderIndex: 1 },
      { id: '2', status: 'sold', orderIndex: 2 },
      { id: '3', status: 'unsold', lastUnsoldRound: 1, orderIndex: 3 },
      { id: '4', status: 'unsold', lastUnsoldRound: 2, orderIndex: 4 },
    ];

    assert.deepEqual(
      getEligiblePlayersForRound(players, 'available', 1).map((p) => p.id),
      ['1']
    );
    assert.deepEqual(
      getEligiblePlayersForRound(players, 'unsold', 2).map((p) => p.id),
      ['3']
    );
    assert.deepEqual(
      getEligiblePlayersForRound(players, 'unsold', 3).map((p) => p.id),
      ['3', '4']
    );
  });

  it('picks sequential or random candidate deterministically', () => {
    const candidates = [
      { id: 'b', name: 'Bravo', orderIndex: 2 },
      { id: 'a', name: 'Alpha', orderIndex: 1 },
    ];
    assert.equal(pickNextCandidate(candidates, 'sequential').id, 'a');
    assert.equal(pickNextCandidate(candidates, 'random', () => 0.9).id, 'a');
    assert.equal(pickNextCandidate(candidates, 'random', () => 0.1).id, 'b');
  });

  it('computes team auction status flags', () => {
    const status = getTeamAuctionStatus({ spent: 10000, playerCount: 2 }, season);
    assert.equal(status.purseExhausted, true);
    assert.equal(status.maxBid, 0);
    assert.equal(status.canBid, false);
  });
});
