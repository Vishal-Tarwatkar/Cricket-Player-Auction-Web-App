import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEMO_TEAMS, generateDemoPlayers } from '../data/demoData.js';
import { DEFAULT_SEASON_CONFIG } from '../lib/auctionRules.js';
import {
  cloudinaryConfig,
  db,
  DEFAULT_SEASON_ID,
  isCloudinaryConfigured,
  isFirebaseConfigured,
} from '../lib/firebase.js';

function assertDb() {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
}

// ---------------------------------------------------------------------------
// Season Configuration
// ---------------------------------------------------------------------------

export async function saveSeasonConfig(seasonId = DEFAULT_SEASON_ID, config, actor) {
  assertDb();
  const seasonRef = doc(db, 'seasons', seasonId);
  const payload = {
    ...DEFAULT_SEASON_CONFIG,
    name: String(config.name || DEFAULT_SEASON_CONFIG.name).trim(),
    currencyLabel: String(config.currencyLabel ?? DEFAULT_SEASON_CONFIG.currencyLabel).trim(),
    currencyPosition: config.currencyPosition === 'prefix' ? 'prefix' : 'suffix',
    basePrice: Math.max(1, Number(config.basePrice || DEFAULT_SEASON_CONFIG.basePrice)),
    bidStep: Math.max(1, Number(config.bidStep || DEFAULT_SEASON_CONFIG.bidStep)),
    enablePurseLimit: Boolean(config.enablePurseLimit),
    defaultTeamPurse: Math.max(1, Number(config.defaultTeamPurse || DEFAULT_SEASON_CONFIG.defaultTeamPurse)),
    enableSquadLimit: Boolean(config.enableSquadLimit),
    maxSquadSize: Math.max(1, Number(config.maxSquadSize || DEFAULT_SEASON_CONFIG.maxSquadSize)),
    playerOrder: config.playerOrder === 'random' ? 'random' : 'sequential',
    updatedAt: serverTimestamp(),
  };

  await setDoc(seasonRef, payload, { merge: true });

  // Log config change in audit history
  const historyRef = doc(collection(db, 'seasons', seasonId, 'history'));
  await setDoc(historyRef, {
    type: 'CONFIG_UPDATED',
    note: `Season settings updated (${payload.name}, base ${payload.basePrice} ${payload.currencyLabel}, order: ${payload.playerOrder})`,
    timestamp: serverTimestamp(),
    actorUid: actor?.uid || 'unknown',
    actorEmail: actor?.email || '',
    actorName: actor?.displayName || actor?.email || 'Admin',
    actorRole: actor?.role || 'admin',
  });
}

export async function resetAuctionState(seasonId = DEFAULT_SEASON_ID, actor) {
  assertDb();
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  await setDoc(stateRef, {
    status: 'idle',
    roundNumber: 0,
    roundPool: 'available',
    currentPlayerId: null,
    currentBid: null,
    leadingTeamId: null,
    leadingTeamName: null,
    lastSale: null,
    updatedAt: serverTimestamp(),
    updatedBy: {
      actorUid: actor?.uid || 'unknown',
      actorName: actor?.displayName || actor?.email || 'Admin',
    },
  });
}

export async function clearCurrentBlock(seasonId = DEFAULT_SEASON_ID, actor) {
  assertDb();
  const stateRef = doc(db, 'seasons', seasonId, 'auction', 'state');
  await updateDoc(stateRef, {
    currentPlayerId: null,
    currentBid: null,
    leadingTeamId: null,
    leadingTeamName: null,
    lastSale: null,
    updatedAt: serverTimestamp(),
    updatedBy: {
      actorUid: actor?.uid || 'unknown',
      actorName: actor?.displayName || actor?.email || 'Admin',
    },
  });
}

// ---------------------------------------------------------------------------
// Teams CRUD
// ---------------------------------------------------------------------------

export async function upsertTeam(seasonId = DEFAULT_SEASON_ID, teamData, teamId = null) {
  assertDb();
  const refDoc = teamId
    ? doc(db, 'seasons', seasonId, 'teams', teamId)
    : doc(collection(db, 'seasons', seasonId, 'teams'));

  const payload = {
    name: String(teamData.name || '').trim(),
    shortName: String(teamData.shortName || '').trim().toUpperCase().slice(0, 5),
    color: teamData.color || '#10b981',
    logoUrl: String(teamData.logoUrl || '').trim(),
    ownerName: String(teamData.ownerName || '').trim(),
    captainName: String(teamData.captainName || '').trim(),
    captainSpecialty: String(teamData.captainSpecialty || '').trim(),
    captainPhotoUrl: String(teamData.captainPhotoUrl || '').trim(),
    purseLimit: teamData.purseLimit ? Number(teamData.purseLimit) : null,
    updatedAt: serverTimestamp(),
  };

  if (!teamId) {
    payload.spent = 0;
    payload.playerCount = 0;
    payload.isDemo = Boolean(teamData.isDemo);
    payload.createdAt = serverTimestamp();
  }

  await setDoc(refDoc, payload, { merge: true });
  return refDoc.id;
}

export async function deleteTeam(seasonId = DEFAULT_SEASON_ID, team) {
  assertDb();
  if (Number(team?.playerCount || 0) > 0) {
    throw new Error(`Cannot delete ${team.name} while it has ${team.playerCount} sold players.`);
  }
  await deleteDoc(doc(db, 'seasons', seasonId, 'teams', team.id));
}

// ---------------------------------------------------------------------------
// Players CRUD, Storage Upload & CSV Bulk Import
// ---------------------------------------------------------------------------

/**
 * Resize and compress an image file in the browser into a compact JPEG Data URL
 * (~15-35 KB) so player avatars can be stored directly in free Firestore
 * without needing Firebase Storage (Blaze plan) or any paid service.
 */
function compressImageToDataUrl(file, maxSize = 320, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 350_000) {
          reject(new Error('Compressed image is still too large. Please pick a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Free photo upload:
 * 1. If Cloudinary env vars are set, uploads to Cloudinary's free CDN (unsigned preset).
 * 2. Otherwise, compresses to a lightweight avatar Data URL stored directly in Firestore.
 */
export async function uploadImageAsset(file) {
  if (!file) throw new Error('No file selected.');
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }

  if (isCloudinaryConfigured) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', cloudinaryConfig.uploadPreset);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/image/upload`,
      { method: 'POST', body: formData }
    );
    const data = await response.json();
    if (!response.ok || !data.secure_url) {
      throw new Error(data?.error?.message || 'Cloudinary upload failed.');
    }
    return { url: data.secure_url, provider: 'cloudinary' };
  }

  const dataUrl = await compressImageToDataUrl(file);
  return { url: dataUrl, provider: 'inline' };
}

export async function uploadPlayerPhoto(_seasonId = DEFAULT_SEASON_ID, file) {
  return uploadImageAsset(file);
}

export async function upsertPlayer(seasonId = DEFAULT_SEASON_ID, playerData, playerId = null, existingPlayersCount = 0) {
  assertDb();
  const refDoc = playerId
    ? doc(db, 'seasons', seasonId, 'players', playerId)
    : doc(collection(db, 'seasons', seasonId, 'players'));

  const payload = {
    name: String(playerData.name || '').trim(),
    specialty: String(playerData.specialty || '').trim(),
    photoUrl: String(playerData.photoUrl || '').trim(),
    basePrice: playerData.basePrice ? Number(playerData.basePrice) : null,
    updatedAt: serverTimestamp(),
  };

  if (!playerId) {
    payload.status = 'available';
    payload.orderIndex = Number.isFinite(Number(playerData.orderIndex))
      ? Number(playerData.orderIndex)
      : existingPlayersCount + 1;
    payload.soldToTeamId = null;
    payload.soldToTeamName = null;
    payload.soldPrice = null;
    payload.soldInRound = null;
    payload.soldAt = null;
    payload.lastUnsoldRound = 0;
    payload.isDemo = Boolean(playerData.isDemo);
    payload.createdAt = serverTimestamp();
  }

  await setDoc(refDoc, payload, { merge: true });
  return refDoc.id;
}

export async function deletePlayer(seasonId = DEFAULT_SEASON_ID, player, currentPlayerId = null) {
  assertDb();
  if (player.id === currentPlayerId) {
    throw new Error('Cannot delete a player while they are on the live auction block.');
  }
  if (player.status === 'sold') {
    throw new Error('Cannot delete a Sold player directly. Revert their sale in Admin Corrections first.');
  }
  await deleteDoc(doc(db, 'seasons', seasonId, 'players', player.id));
}

export async function bulkImportPlayers(seasonId = DEFAULT_SEASON_ID, playersToImport, startingOrderIndex = 1) {
  assertDb();
  if (!playersToImport.length) return 0;

  // Firestore batches support up to 500 writes per batch
  const CHUNK_SIZE = 400;
  let imported = 0;

  for (let i = 0; i < playersToImport.length; i += CHUNK_SIZE) {
    const chunk = playersToImport.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    chunk.forEach((p, idx) => {
      const playerRef = doc(collection(db, 'seasons', seasonId, 'players'));
      batch.set(playerRef, {
        name: p.name,
        specialty: p.specialty,
        photoUrl: p.photoUrl || '',
        basePrice: p.basePrice || null,
        status: 'available',
        orderIndex: startingOrderIndex + i + idx,
        soldToTeamId: null,
        soldToTeamName: null,
        soldPrice: null,
        soldInRound: null,
        soldAt: null,
        lastUnsoldRound: 0,
        isDemo: Boolean(p.isDemo),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      imported += 1;
    });

    await batch.commit();
  }

  return imported;
}

// ---------------------------------------------------------------------------
// Demo Data Seeding & Cleanup
// ---------------------------------------------------------------------------

export async function seedDemoSeasonData(
  seasonId = DEFAULT_SEASON_ID,
  basePrice = 1000,
  {
    teamCount = 10,
    playerCount = 100,
    existingTeamsCount = 0,
    existingPlayersCount = 0,
  } = {}
) {
  assertDb();
  const batch = writeBatch(db);

  // Ensure season document exists without overwriting already-customized settings
  const seasonRef = doc(db, 'seasons', seasonId);
  const seasonSnap = await getDoc(seasonRef);
  if (!seasonSnap.exists()) {
    batch.set(seasonRef, {
      ...DEFAULT_SEASON_CONFIG,
      basePrice,
      demoDataSeeded: true,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(
      seasonRef,
      { demoDataSeeded: true, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  // Create requested number of demo teams
  for (let i = 0; i < teamCount; i += 1) {
    const idx = existingTeamsCount + i;
    const template = DEMO_TEAMS[idx % DEMO_TEAMS.length];
    const cycle = Math.floor(idx / DEMO_TEAMS.length);
    const team =
      cycle > 0
        ? {
            ...template,
            name: `${template.name} ${cycle + 1}`,
            shortName: `${template.shortName.slice(0, 3)}${cycle + 1}`,
          }
        : template;

    const teamRef = doc(collection(db, 'seasons', seasonId, 'teams'));
    batch.set(teamRef, {
      ...team,
      logoUrl: '',
      purseLimit: null,
      spent: 0,
      playerCount: 0,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Create requested number of demo players
  const startNumber = existingPlayersCount + 1;
  const demoPlayers = generateDemoPlayers(playerCount, basePrice, startNumber);
  demoPlayers.forEach((player, index) => {
    const playerRef = doc(collection(db, 'seasons', seasonId, 'players'));
    batch.set(playerRef, {
      ...player,
      status: 'available',
      orderIndex: startNumber + index,
      soldToTeamId: null,
      soldToTeamName: null,
      soldPrice: null,
      soldInRound: null,
      soldAt: null,
      lastUnsoldRound: 0,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await batch.commit();
}

export async function removeAllDemoData(seasonId = DEFAULT_SEASON_ID) {
  assertDb();
  const collectionsToClean = ['players', 'teams', 'history'];
  let deletedCount = 0;

  for (const colName of collectionsToClean) {
    const q = query(
      collection(db, 'seasons', seasonId, colName),
      where('isDemo', '==', true)
    );
    const snap = await getDocs(q);
    for (let i = 0; i < snap.docs.length; i += 400) {
      const chunk = snap.docs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((d) => {
        batch.delete(d.ref);
        deletedCount += 1;
      });
      await batch.commit();
    }
  }

  await setDoc(
    doc(db, 'seasons', seasonId),
    { demoDataSeeded: false, updatedAt: serverTimestamp() },
    { merge: true }
  );

  await setDoc(
    doc(db, 'seasons', seasonId, 'auction', 'state'),
    {
      status: 'idle',
      roundNumber: 0,
      roundPool: 'available',
      currentPlayerId: null,
      currentBid: null,
      leadingTeamId: null,
      leadingTeamName: null,
      lastSale: null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return deletedCount;
}

// ---------------------------------------------------------------------------
// User Role Management (Admin Only)
// ---------------------------------------------------------------------------

export function subscribeToAllUsers(callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );
}

export async function updateUserRole(targetUid, newRole) {
  assertDb();
  if (!['admin', 'operator', 'viewer'].includes(newRole)) {
    throw new Error('Invalid role.');
  }
  await updateDoc(doc(db, 'users', targetUid), {
    role: newRole,
    updatedAt: serverTimestamp(),
  });
}
