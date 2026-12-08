import Papa from 'papaparse';
import { SPECIALTIES } from './auctionRules.js';

export const SAMPLE_CSV_CONTENT = `name,specialty,base_price,photo_url
Player One,Batsman,1000,
Player Two,Bowler,1000,https://example.com/photos/player-two.jpg
Player Three,All-Rounder,1500,
Player Four,Wicketkeeper,1000,
`;

const HEADER_ALIASES = {
  name: ['name', 'player_name', 'player', 'full_name', 'fullname'],
  specialty: ['specialty', 'expertise', 'role', 'category', 'skill', 'type'],
  basePrice: ['base_price', 'baseprice', 'price', 'base'],
  photoUrl: ['photo_url', 'photourl', 'photo', 'image', 'image_url', 'avatar'],
};

function normalizeHeader(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function resolveField(row, aliases) {
  for (const key of Object.keys(row)) {
    if (aliases.includes(normalizeHeader(key))) {
      return row[key];
    }
  }
  return '';
}

function isValidHttpUrl(str) {
  if (!str) return true;
  try {
    const parsed = new URL(str);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Parse and validate a CSV string of players.
 * Returns: { players: Array, errors: Array<{ row: number, message: string, raw: object }>, totalRows: number }
 */
export function parsePlayersCsv(csvText, existingNames = []) {
  const trimmed = String(csvText || '').trim();
  if (!trimmed) {
    return {
      players: [],
      errors: [{ row: 0, message: 'CSV input is empty.', raw: null }],
      totalRows: 0,
    };
  }

  const parsed = Papa.parse(trimmed, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });

  if (parsed.errors?.length && !parsed.data?.length) {
    return {
      players: [],
      errors: parsed.errors.map((err) => ({
        row: (err.row ?? 0) + 1,
        message: err.message || 'Malformed CSV row.',
        raw: null,
      })),
      totalRows: 0,
    };
  }

  const headers = (parsed.meta?.fields || []).map(normalizeHeader);
  const hasNameCol = headers.some((h) => HEADER_ALIASES.name.includes(h));
  const hasSpecialtyCol = headers.some((h) => HEADER_ALIASES.specialty.includes(h));

  if (!hasNameCol || !hasSpecialtyCol) {
    return {
      players: [],
      errors: [
        {
          row: 1,
          message:
            'CSV header must include at least "name" and "specialty" (or "expertise") columns.',
          raw: null,
        },
      ],
      totalRows: parsed.data.length,
    };
  }

  const seenNames = new Set(
    existingNames.map((n) => String(n).trim().toLowerCase()).filter(Boolean)
  );
  const validPlayers = [];
  const errors = [];

  parsed.data.forEach((row, index) => {
    const rowNumber = index + 2; // 1-indexed + header row
    const name = String(resolveField(row, HEADER_ALIASES.name) || '').trim();
    const rawSpecialty = String(resolveField(row, HEADER_ALIASES.specialty) || '').trim();
    const rawBasePrice = String(resolveField(row, HEADER_ALIASES.basePrice) || '').trim();
    const photoUrl = String(resolveField(row, HEADER_ALIASES.photoUrl) || '').trim();

    const rowIssues = [];

    if (!name) {
      rowIssues.push('Missing player name');
    } else if (name.length > 80) {
      rowIssues.push('Player name exceeds 80 characters');
    } else if (seenNames.has(name.toLowerCase())) {
      rowIssues.push(`Duplicate player name "${name}"`);
    }

    if (!rawSpecialty) {
      rowIssues.push('Missing specialty / expertise');
    }

    let basePrice = null;
    if (rawBasePrice !== '') {
      const num = Number(rawBasePrice.replace(/,/g, ''));
      if (!Number.isFinite(num) || num <= 0) {
        rowIssues.push(`Invalid base_price "${rawBasePrice}" (must be a positive number)`);
      } else {
        basePrice = num;
      }
    }

    if (photoUrl && !isValidHttpUrl(photoUrl)) {
      rowIssues.push(`Invalid photo_url "${photoUrl}" (must start with http:// or https://)`);
    }

    if (rowIssues.length > 0) {
      errors.push({
        row: rowNumber,
        message: rowIssues.join('; '),
        raw: row,
      });
      return;
    }

    // Normalize common specialty casing if it matches a standard option
    const matchedSpecialty = SPECIALTIES.find(
      (s) => s.toLowerCase() === rawSpecialty.toLowerCase()
    );

    seenNames.add(name.toLowerCase());
    validPlayers.push({
      name,
      specialty: matchedSpecialty || rawSpecialty,
      basePrice,
      photoUrl,
    });
  });

  return {
    players: validPlayers,
    errors,
    totalRows: parsed.data.length,
  };
}
