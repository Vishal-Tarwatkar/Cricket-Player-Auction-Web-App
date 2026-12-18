/**
 * Clearly labeled synthetic demo data for testing the 10-team, 100-player Season 7 auction.
 * Never presented as real player records — every record is tagged `isDemo: true`.
 */

import { SPECIALTIES } from '../lib/auctionRules.js';

export const DEMO_TEAMS = [
  { name: 'Demo Strikers', shortName: 'STR', color: '#10b981', ownerName: 'Demo Owner 1', captainName: 'Demo Captain 1', captainSpecialty: 'All-Rounder', captainPhotoUrl: '' },
  { name: 'Demo Royals', shortName: 'ROY', color: '#f59e0b', ownerName: 'Demo Owner 2', captainName: 'Demo Captain 2', captainSpecialty: 'Batsman', captainPhotoUrl: '' },
  { name: 'Demo Titans', shortName: 'TIT', color: '#3b82f6', ownerName: 'Demo Owner 3', captainName: 'Demo Captain 3', captainSpecialty: 'Bowler', captainPhotoUrl: '' },
  { name: 'Demo Challengers', shortName: 'CHL', color: '#ef4444', ownerName: 'Demo Owner 4', captainName: 'Demo Captain 4', captainSpecialty: 'Wicketkeeper', captainPhotoUrl: '' },
  { name: 'Demo Mavericks', shortName: 'MAV', color: '#8b5cf6', ownerName: 'Demo Owner 5', captainName: 'Demo Captain 5', captainSpecialty: 'All-Rounder', captainPhotoUrl: '' },
  { name: 'Demo Falcons', shortName: 'FAL', color: '#06b6d4', ownerName: 'Demo Owner 6', captainName: 'Demo Captain 6', captainSpecialty: 'Batsman', captainPhotoUrl: '' },
  { name: 'Demo Hurricanes', shortName: 'HUR', color: '#ec4899', ownerName: 'Demo Owner 7', captainName: 'Demo Captain 7', captainSpecialty: 'Bowler', captainPhotoUrl: '' },
  { name: 'Demo Phoenix', shortName: 'PHX', color: '#f97316', ownerName: 'Demo Owner 8', captainName: 'Demo Captain 8', captainSpecialty: 'All-Rounder', captainPhotoUrl: '' },
  { name: 'Demo Spartans', shortName: 'SPA', color: '#84cc16', ownerName: 'Demo Owner 9', captainName: 'Demo Captain 9', captainSpecialty: 'Batsman', captainPhotoUrl: '' },
  { name: 'Demo Guardians', shortName: 'GRD', color: '#14b8a6', ownerName: 'Demo Owner 10', captainName: 'Demo Captain 10', captainSpecialty: 'Wicketkeeper', captainPhotoUrl: '' },
];

export function generateDemoPlayers(count = 100, defaultBasePrice = 1000, startNumber = 1) {
  const players = [];
  for (let offset = 0; offset < count; offset += 1) {
    const i = startNumber + offset;
    const padded = String(i).padStart(3, '0');
    const specialty = SPECIALTIES[(i - 1) % SPECIALTIES.length];
    players.push({
      name: `Demo Player ${padded}`,
      specialty,
      basePrice: i % 10 === 0 ? defaultBasePrice * 2 : defaultBasePrice,
      photoUrl: '',
      isDemo: true,
    });
  }
  return players;
}
