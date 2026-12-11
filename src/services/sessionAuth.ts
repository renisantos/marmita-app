import { signInAnonymously } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './firebase';
import { sanitizeFirestoreData } from '../utils/firestoreSanitize';
import type { AppUser } from '../types';

const LS_ACTIVE_SESSION_KEY = 'marmita_active_session_user';

let lastVerifiedSessionUid: string | null = null;
let lastVerifiedSessionUserId: string | null = null;

export function cacheActiveSessionUser(user: AppUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!user) {
      localStorage.removeItem(LS_ACTIVE_SESSION_KEY);
      lastVerifiedSessionUid = null;
      lastVerifiedSessionUserId = null;
    } else {
      localStorage.setItem(LS_ACTIVE_SESSION_KEY, JSON.stringify(user));
    }
  } catch {
    // ignore
  }
}

export function getCachedActiveSessionUser(): AppUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LS_ACTIVE_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppUser;
  } catch {
    return null;
  }
}

/**
 * Garante que o Firebase Auth está autenticado anonimamente e que existe um
 * documento ativo em `sessions/{authUid}` com role e accessKey válidos,
 * permitindo que as regras do Firestore aprovem escritas em orders, customers, etc.
 */
export async function ensureActiveFirestoreSession(actor?: AppUser | null): Promise<void> {
  if (!isFirebaseConfigured || !auth || !db) return;

  await auth.authStateReady();
  let fbUser = auth.currentUser;
  if (!fbUser) {
    const cred = await signInAnonymously(auth);
    fbUser = cred.user;
    lastVerifiedSessionUid = null;
  }

  const cached = getCachedActiveSessionUser();
  let candidate: AppUser | null = actor?.id
    ? ({ ...(cached || {}), ...(actor || {}) } as AppUser)
    : cached;

  if (!candidate || !candidate.id) return;

  // Se a accessKey não estiver no objeto candidato, recupera do perfil em users/{id}
  if (!candidate.accessKey) {
    try {
      const uSnap = await getDoc(doc(db, 'users', candidate.id));
      if (uSnap.exists()) {
        const uData = uSnap.data() as { accessKey?: string };
        if (uData?.accessKey) {
          candidate = { ...candidate, accessKey: uData.accessKey };
          cacheActiveSessionUser(candidate);
        }
      }
    } catch {
      // ignore
    }
  }

  if (!candidate.accessKey) return;

  if (
    lastVerifiedSessionUid === fbUser.uid &&
    lastVerifiedSessionUserId === candidate.id
  ) {
    return;
  }

  const sessionRef = doc(db, 'sessions', fbUser.uid);
  const snap = await getDoc(sessionRef).catch(() => null);
  const existing = snap && snap.exists()
    ? (snap.data() as { userId?: string; role?: string; isActive?: boolean })
    : null;

  if (
    !existing ||
    !existing.isActive ||
    existing.userId !== candidate.id ||
    existing.role !== candidate.role
  ) {
    await setDoc(
      sessionRef,
      sanitizeFirestoreData({
        userId: candidate.id,
        role: candidate.role,
        accessKey: candidate.accessKey.trim(),
        isActive: true,
        updatedAt: new Date().toISOString(),
      })
    );
  }

  lastVerifiedSessionUid = fbUser.uid;
  lastVerifiedSessionUserId = candidate.id;
}

export function markSessionVerified(uid: string | null, userId: string | null): void {
  lastVerifiedSessionUid = uid;
  lastVerifiedSessionUserId = userId;
}

export function resetVerifiedSession(): void {
  lastVerifiedSessionUid = null;
  lastVerifiedSessionUserId = null;
}
