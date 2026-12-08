import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase.js';

function assertFirebase() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error('Firebase is not configured. Add your keys in .env.local first.');
  }
}

/**
 * Ensure a Firestore user profile exists for the authenticated user.
 * Never elevates role unless config/bootstrap does not exist AND claimAdminIfFirst is true.
 */
export async function ensureUserProfile(user, { displayName, claimAdminIfFirst = false } = {}) {
  assertFirebase();
  const userRef = doc(db, 'users', user.uid);
  const bootstrapRef = doc(db, 'config', 'bootstrap');

  return runTransaction(db, async (tx) => {
    const userSnap = await tx.get(userRef);
    const bootstrapSnap = await tx.get(bootstrapRef);

    if (userSnap.exists()) {
      return userSnap.data();
    }

    const shouldBeFirstAdmin = claimAdminIfFirst && !bootstrapSnap.exists();
    const resolvedName =
      displayName?.trim() ||
      user.displayName ||
      (user.email ? user.email.split('@')[0] : 'User');

    if (shouldBeFirstAdmin) {
      tx.set(bootstrapRef, {
        initialized: true,
        firstAdminUid: user.uid,
        firstAdminEmail: user.email || '',
        createdAt: serverTimestamp(),
      });
    }

    const profile = {
      email: user.email || '',
      displayName: resolvedName,
      role: shouldBeFirstAdmin ? 'admin' : 'viewer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    tx.set(userRef, profile);
    return profile;
  });
}

/**
 * Claim the one-time First Admin role on a brand-new Firebase project.
 * Fails atomically in Firestore Security Rules if an admin already exists.
 */
export async function claimFirstAdmin(user) {
  assertFirebase();
  if (!user) throw new Error('You must be signed in first.');

  const userRef = doc(db, 'users', user.uid);
  const bootstrapRef = doc(db, 'config', 'bootstrap');

  await runTransaction(db, async (tx) => {
    const bootstrapSnap = await tx.get(bootstrapRef);
    if (bootstrapSnap.exists()) {
      throw new Error('An admin has already been initialized for this project.');
    }
    const userSnap = await tx.get(userRef);

    tx.set(bootstrapRef, {
      initialized: true,
      firstAdminUid: user.uid,
      firstAdminEmail: user.email || '',
      createdAt: serverTimestamp(),
    });

    if (userSnap.exists()) {
      tx.update(userRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(userRef, {
        email: user.email || '',
        displayName:
          user.displayName || (user.email ? user.email.split('@')[0] : 'Admin'),
        role: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function signInWithEmail(email, password) {
  assertFirebase();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function signUpWithEmail({ email, password, displayName, claimAdminIfFirst = false }) {
  assertFirebase();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName?.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  await ensureUserProfile(cred.user, { displayName, claimAdminIfFirst });
  return cred.user;
}

export async function signInWithGoogle() {
  assertFirebase();
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function logoutUser() {
  assertFirebase();
  await signOut(auth);
}

export function subscribeToAuth(callback) {
  if (!isFirebaseConfigured || !auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export function subscribeToUserProfile(uid, callback, onError) {
  if (!isFirebaseConfigured || !db || !uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    },
    onError
  );
}

export function subscribeToBootstrapStatus(callback) {
  if (!isFirebaseConfigured || !db) {
    callback({ initialized: false, loading: false });
    return () => {};
  }
  return onSnapshot(
    doc(db, 'config', 'bootstrap'),
    (snap) => {
      callback({
        initialized: snap.exists(),
        data: snap.exists() ? snap.data() : null,
        loading: false,
      });
    },
    () => {
      // Unauthenticated users cannot read config/bootstrap; treat as unknown/false
      callback({ initialized: true, loading: false });
    }
  );
}
