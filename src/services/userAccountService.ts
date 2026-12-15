import { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  GlobalPlayerStats,
  SavedBestRecord,
  SessionRecordsMap,
  UserAccountProfile,
} from '../types/game';

export const DEFAULT_GLOBAL_STATS: GlobalPlayerStats = {
  totalScore: 0,
  totalShots: 0,
  totalHits: 0,
  totalSessions: 0,
  totalHeadshots: 0,
  dayStreak: 0,
  lastPlayedDate: null,
  lastSession: null,
};

function sanitizeNickname(raw: string | null | undefined, email: string): string {
  const trimmed = (raw ?? '').trim();
  const base =
    trimmed.length >= 2
      ? trimmed
      : (email.split('@')[0] || 'Jugador').replace(/[^a-zA-Z0-9_.\- ]/g, '');
  const safe = base.length >= 2 ? base : 'Jugador';
  return safe.slice(0, 32);
}

function sanitizeProviders(user: User): string[] {
  const list = user.providerData
    .map((p) => p.providerId)
    .filter((id): id is string => Boolean(id && id.length > 0));
  if (list.length === 0) return ['password'];
  return Array.from(new Set(list)).slice(0, 4);
}

function sanitizeRecordsMap(recordsMap: SessionRecordsMap): SessionRecordsMap {
  const out: SessionRecordsMap = {};
  const entries = Object.entries(recordsMap).slice(0, 40);
  for (const [key, rec] of entries) {
    if (!rec || typeof rec !== 'object') continue;
    const cleaned: SavedBestRecord = {
      bestScore: Math.max(0, Math.round(rec.bestScore ?? 0)),
      bestAccuracy: Math.max(0, Math.min(100, Math.round(rec.bestAccuracy ?? 0))),
      bestHits: Math.max(0, Math.round(rec.bestHits ?? 0)),
      playsCount: Math.max(0, Math.round(rec.playsCount ?? 0)),
    };
    if (typeof rec.lastScore === 'number') {
      cleaned.lastScore = Math.max(0, Math.round(rec.lastScore));
    }
    if (typeof rec.previousScore === 'number') {
      cleaned.previousScore = Math.max(0, Math.round(rec.previousScore));
    }
    if (typeof rec.bestTrackingPercent === 'number') {
      cleaned.bestTrackingPercent = Math.max(
        0,
        Math.min(100, Math.round(rec.bestTrackingPercent)),
      );
    }
    out[key] = cleaned;
  }
  return out;
}

function sanitizeGlobalStats(gs: GlobalPlayerStats): GlobalPlayerStats {
  return {
    totalScore: Math.max(0, Math.round(gs.totalScore ?? 0)),
    totalShots: Math.max(0, Math.round(gs.totalShots ?? 0)),
    totalHits: Math.max(0, Math.round(gs.totalHits ?? 0)),
    totalSessions: Math.max(0, Math.round(gs.totalSessions ?? 0)),
    totalHeadshots: Math.max(0, Math.round(gs.totalHeadshots ?? 0)),
    dayStreak: Math.max(0, Math.round(gs.dayStreak ?? 0)),
    lastPlayedDate: gs.lastPlayedDate
      ? String(gs.lastPlayedDate).slice(0, 20)
      : null,
    lastSession: gs.lastSession
      ? {
          level: Math.min(5, Math.max(1, Math.round(gs.lastSession.level))),
          sessionIndex: Math.min(
            10,
            Math.max(0, Math.round(gs.lastSession.sessionIndex)),
          ),
        }
      : null,
  };
}

export async function loadOrCreateUserProfile(
  user: User,
  preferredNickname?: string,
): Promise<UserAccountProfile> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  const providers = sanitizeProviders(user);
  const email = (user.email ?? 'usuario@apexrange.app').slice(0, 120);
  const googlePhoto = (user.photoURL ?? '').slice(0, 500);

  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    const nickname = sanitizeNickname(
      preferredNickname || user.displayName,
      email,
    );
    const initialProfile: UserAccountProfile = {
      uid: user.uid,
      nickname,
      email,
      photoUrl: googlePhoto,
      providers,
      recordsMap: {},
      globalStats: { ...DEFAULT_GLOBAL_STATS },
    };

    try {
      await setDoc(docRef, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    return initialProfile;
  }

  const data = snap.data() as Partial<UserAccountProfile>;
  const existingProviders = Array.isArray(data.providers) ? data.providers : [];
  const mergedProviders = Array.from(
    new Set([...existingProviders, ...providers]),
  ).slice(0, 4);
  const nextPhoto = data.photoUrl || googlePhoto;
  const nickname = sanitizeNickname(data.nickname || user.displayName, email);

  const profile: UserAccountProfile = {
    uid: user.uid,
    nickname,
    email: data.email || email,
    photoUrl: nextPhoto,
    providers: mergedProviders,
    recordsMap: sanitizeRecordsMap(
      (data.recordsMap as SessionRecordsMap | undefined) ?? {},
    ),
    globalStats: sanitizeGlobalStats(
      (data.globalStats as GlobalPlayerStats | undefined) ??
        DEFAULT_GLOBAL_STATS,
    ),
  };

  // Sync newly linked Google provider or avatar if changed
  const providersChanged =
    mergedProviders.length !== existingProviders.length ||
    mergedProviders.some((p, idx) => p !== existingProviders[idx]);
  const photoChanged = nextPhoto !== (data.photoUrl ?? '');

  if (providersChanged || photoChanged) {
    try {
      await updateDoc(docRef, {
        photoUrl: nextPhoto,
        providers: mergedProviders,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  return profile;
}

export async function saveUserProgress(
  uid: string,
  recordsMap: SessionRecordsMap,
  globalStats: GlobalPlayerStats,
  providers: string[],
): Promise<void> {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  try {
    await updateDoc(docRef, {
      recordsMap: sanitizeRecordsMap(recordsMap),
      globalStats: sanitizeGlobalStats(globalStats),
      providers: providers.slice(0, 4),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserNickname(
  uid: string,
  rawNickname: string,
  photoUrl: string,
  providers: string[],
): Promise<string> {
  const trimmed = rawNickname.trim().slice(0, 32);
  if (trimmed.length < 2) {
    throw new Error('El nickname debe tener al menos 2 caracteres.');
  }
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  try {
    await updateDoc(docRef, {
      nickname: trimmed,
      photoUrl: photoUrl.slice(0, 500),
      providers: providers.slice(0, 4),
      updatedAt: serverTimestamp(),
    });
    return trimmed;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
