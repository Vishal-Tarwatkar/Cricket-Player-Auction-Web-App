import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SEASON_CONFIG } from '../lib/auctionRules.js';
import { DEFAULT_SEASON_ID } from '../lib/firebase.js';
import {
  subscribeToAuctionState,
  subscribeToHistory,
  subscribeToPlayers,
  subscribeToSeason,
  subscribeToTeams,
} from '../services/auctionService.js';

const SeasonContext = createContext(null);

export function SeasonProvider({ children }) {
  const seasonId = DEFAULT_SEASON_ID;
  const [season, setSeason] = useState({ id: seasonId, ...DEFAULT_SEASON_CONFIG });
  const [auctionState, setAuctionState] = useState({
    status: 'idle',
    roundNumber: 0,
    roundPool: 'available',
    currentPlayerId: null,
  });
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    let loadedFlags = { season: false, state: false, teams: false, players: false };
    const markLoaded = (key) => {
      loadedFlags[key] = true;
      if (Object.values(loadedFlags).every(Boolean)) {
        setLoading(false);
      }
    };

    const handleErr = (err) => {
      setError(err?.message || 'Failed to sync with Firestore.');
      setLoading(false);
    };

    const unsubSeason = subscribeToSeason(
      seasonId,
      (data) => {
        setSeason(data);
        markLoaded('season');
      },
      handleErr
    );

    const unsubState = subscribeToAuctionState(
      seasonId,
      (data) => {
        setAuctionState(data);
        markLoaded('state');
      },
      handleErr
    );

    const unsubTeams = subscribeToTeams(
      seasonId,
      (data) => {
        setTeams(data);
        markLoaded('teams');
      },
      handleErr
    );

    const unsubPlayers = subscribeToPlayers(
      seasonId,
      (data) => {
        setPlayers(data);
        markLoaded('players');
      },
      handleErr
    );

    const unsubHistory = subscribeToHistory(
      seasonId,
      (data) => setHistory(data),
      handleErr
    );

    return () => {
      unsubSeason();
      unsubState();
      unsubTeams();
      unsubPlayers();
      unsubHistory();
    };
  }, [seasonId]);

  const currentPlayer = useMemo(
    () => players.find((p) => p.id === auctionState?.currentPlayerId) || null,
    [players, auctionState?.currentPlayerId]
  );

  const teamsById = useMemo(() => {
    const map = {};
    teams.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teams]);

  const counts = useMemo(() => {
    let available = 0;
    let sold = 0;
    let unsold = 0;
    let demoCount = 0;
    players.forEach((p) => {
      if (p.status === 'sold') sold += 1;
      else if (p.status === 'unsold') unsold += 1;
      else available += 1;
      if (p.isDemo) demoCount += 1;
    });
    return {
      total: players.length,
      available,
      sold,
      unsold,
      demoCount,
    };
  }, [players]);

  return (
    <SeasonContext.Provider
      value={{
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
      }}
    >
      {children}
    </SeasonContext.Provider>
  );
}

export function useSeason() {
  const ctx = useContext(SeasonContext);
  if (!ctx) throw new Error('useSeason must be used inside SeasonProvider');
  return ctx;
}
