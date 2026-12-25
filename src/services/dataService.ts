import { signInAnonymously, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, where, runTransaction, deleteField } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './firebase';
import { sanitizeFirestoreData } from '../utils/firestoreSanitize';
import {
  upsertFrequentCustomerFromOrder,
  readLocalCustomers,
  writeLocalCustomers,
  deleteFrequentCustomer,
  type FrequentCustomer,
} from '../utils/frequentCustomers';

export { deleteFrequentCustomer };
import { DISH_ICON_PRESETS } from '../config/dishAssets';
import { SEED_MENU, SEED_ORDERS, SEED_USERS, SUPER_ADMIN_ACCESS_KEY } from './seedData';
import type {
  AppUser,
  CartItem,
  DishIconItem,
  DraftState,
  MarmitaDish,
  MarmitaOrder,
  OrderStatus,
  UserRole,
  EcommerceSettings,
  PromoCode,
  Review,
  SavedForLaterItem,
  DeliveryMode,
  PaymentMethod,
  MarmitaBackupData,
  RestoreMode,
  RestoreResult,
} from '../types';
import { isValidAccessKeyFormat, generateMarmitaKey } from "../utils/format";

// ---------------------------------------------------------------------------
// Local Demo Store (usado automaticamente quando .env Firebase não está ativo)
// ---------------------------------------------------------------------------
export const LS_KEYS = {
  users: 'marmita_app_users_v1',
  menu: 'marmita_app_menu_v1',
  orders: 'marmita_app_orders_v1',
  drafts: 'marmita_app_drafts_v1',
  dishIcons: 'marmita_app_dish_icons_v1',
  activeUserId: 'marmita_app_active_user_id_v1',
  rememberedKey: 'marmita_app_remembered_key_v1',
  ecommerce: 'marmita_app_ecommerce_v1',
  promoCodes: 'marmita_app_promo_codes_v1',
  reviews: 'marmita_app_reviews_v1',
  savedForLater: 'marmita_app_saved_v1',
  activeSessionUser: 'marmita_app_active_session_user_v1',
} as const;

// ---------------------------------------------------------------------------
// "Lembrar chave": guarda a chave apenas para pré-preencher o login.
// Enquanto estiver ativo, a app NÃO faz login automático.
// ---------------------------------------------------------------------------
export function getRememberedKey(): string | null {
  try {
    return localStorage.getItem(LS_KEYS.rememberedKey);
  } catch {
    return null;
  }
}

export function setRememberedKey(key: string | null): void {
  try {
    if (key) {
      localStorage.setItem(LS_KEYS.rememberedKey, key);
    } else {
      localStorage.removeItem(LS_KEYS.rememberedKey);
    }
  } catch {
    // Armazenamento indisponível (ex.: modo privado) – ignora
  }
}

const LOCAL_EVENT = 'marmita-local-store-updated';

function emitLocalUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_EVENT));
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
  emitLocalUpdate();
}

function ensureLocalSeeded() {
  if (!localStorage.getItem(LS_KEYS.users)) {
    writeJson(LS_KEYS.users, SEED_USERS);
  }
  if (!localStorage.getItem(LS_KEYS.menu)) {
    writeJson(LS_KEYS.menu, SEED_MENU);
  }
  if (!localStorage.getItem(LS_KEYS.orders)) {
    writeJson(LS_KEYS.orders, SEED_ORDERS);
  }
  if (!localStorage.getItem(LS_KEYS.ecommerce)) {
    writeJson<EcommerceSettings>(LS_KEYS.ecommerce, {
      deliveryFee: 2.5,
      minOrderValue: 10,
      freeDeliveryThreshold: 25,
      activeTimeWindows: ['Almoço (12:00 - 13:30)', 'Jantar (19:30 - 21:00)'],
    });
  }
  if (!localStorage.getItem(LS_KEYS.dishIcons)) {
    const initialIcons: DishIconItem[] = DISH_ICON_PRESETS.map((p) => ({
      id: p.id,
      label: p.label,
      url: p.url,
      isDefault: true,
      createdAt: new Date().toISOString(),
    }));
    writeJson(LS_KEYS.dishIcons, initialIcons);
  }
}

// ---------------------------------------------------------------------------
// Bootstrap inicial no Firestore (no primeiro login com Admin781182)
// ---------------------------------------------------------------------------
async function bootstrapFirestoreOnSuperAdmin(uid: string): Promise<AppUser> {
  if (!db) throw new Error('Firestore não inicializado.');

  const now = new Date().toISOString();

  // 1. Cria a sessão ativa imediatamente para o UID autenticado
  await setDoc(doc(db, 'sessions', uid), {
    userId: 'super_admin_root',
    role: 'super_admin',
    accessKey: SUPER_ADMIN_ACCESS_KEY,
    isActive: true,
    updatedAt: now,
  });

  // 2. Garante o registo do utilizador super_admin_root
  const rootRef = doc(db, 'users', 'super_admin_root');
  const rootSnap = await getDoc(rootRef).catch(() => null);

  const superAdminData: AppUser = rootSnap && rootSnap.exists()
    ? ({ id: rootSnap.id, ...(rootSnap.data() as Omit<AppUser, 'id'>) })
    : {
        ...SEED_USERS[0],
        authUid: uid,
        createdAt: now,
        updatedAt: now,
      };

  if (!rootSnap || !rootSnap.exists()) {
    await setDoc(rootRef, {
      ...superAdminData,
      authUid: uid,
      updatedAt: now,
    }).catch(() => undefined);
  } else if (superAdminData.authUid !== uid) {
    await updateDoc(rootRef, { authUid: uid, updatedAt: now }).catch(() => undefined);
  }

  // 3. Garante a chave em access_keys/Admin781182
  await setDoc(
    doc(db, 'access_keys', SUPER_ADMIN_ACCESS_KEY),
    {
      userId: 'super_admin_root',
      role: 'super_admin',
      isActive: true,
      updatedAt: now,
    },
    { merge: true }
  ).catch(() => undefined);

  // 4. Seeds opcionais de demonstração se as coleções estiverem vazias
  try {
    const existingUsersSnap = await getDocs(collection(db, 'users'));
    if (existingUsersSnap.size <= 1) {
      for (const seedUser of SEED_USERS.slice(1)) {
        await setDoc(doc(db, 'users', seedUser.id), seedUser, { merge: true });
        await setDoc(
          doc(db, 'access_keys', seedUser.accessKey),
          {
            userId: seedUser.id,
            role: seedUser.role,
            isActive: seedUser.isActive,
            updatedAt: now,
          },
          { merge: true }
        );
      }
    }
  } catch {
    // ignore
  }

  try {
    const existingMenuSnap = await getDocs(collection(db, 'menu'));
    if (existingMenuSnap.empty) {
      for (const dish of SEED_MENU) {
        await setDoc(doc(db, 'menu', dish.id), dish);
      }
    }
  } catch {
    // ignore
  }

  try {
    const existingOrdersSnap = await getDocs(collection(db, 'orders'));
    if (existingOrdersSnap.empty) {
      for (const order of SEED_ORDERS) {
        await setDoc(doc(db, 'orders', order.id), order);
      }
    }
  } catch {
    // ignore
  }

  try {
    const existingIconsSnap = await getDocs(collection(db, 'dish_icons'));
    if (existingIconsSnap.empty) {
      for (const icon of DISH_ICON_PRESETS) {
        await setDoc(doc(db, 'dish_icons', icon.id), {
          ...icon,
          isDefault: true,
          createdAt: now,
        });
      }
    }
  } catch {
    // ignore
  }

  return { ...superAdminData, authUid: uid };
}

export {
  cacheActiveSessionUser,
  getCachedActiveSessionUser,
  ensureActiveFirestoreSession,
  markSessionVerified,
  resetVerifiedSession,
} from './sessionAuth';
import {
  cacheActiveSessionUser,
  getCachedActiveSessionUser,
  ensureActiveFirestoreSession,
  markSessionVerified,
  resetVerifiedSession,
} from './sessionAuth';

export async function loginWithAccessKey(rawKey: string): Promise<AppUser> {
  const accessKey = rawKey.trim();
  if (!isValidAccessKeyFormat(accessKey)) {
    throw new Error('Chave de acesso inválida.');
  }

  if (isFirebaseConfigured && auth && db) {
    const cred = await signInAnonymously(auth);
    const uid = cred.user.uid;
    const now = new Date().toISOString();

    if (accessKey === SUPER_ADMIN_ACCESS_KEY) {
      const superUser = await bootstrapFirestoreOnSuperAdmin(uid);
      localStorage.setItem(LS_KEYS.activeUserId, superUser.id);
      cacheActiveSessionUser(superUser);
      markSessionVerified(uid, superUser.id);
      return superUser;
    }

    const keySnap = await getDoc(doc(db, 'access_keys', accessKey));
    if (!keySnap.exists()) {
      await signOut(auth);
      throw new Error('Chave de acesso não encontrada.');
    }

    const keyData = keySnap.data() as {
      userId: string;
      role: UserRole;
      isActive: boolean;
    };

    if (!keyData.isActive) {
      await signOut(auth);
      throw new Error('Este acesso encontra-se desativado. Contacte o administrador.');
    }

    await setDoc(
      doc(db, 'sessions', uid),
      sanitizeFirestoreData({
        userId: keyData.userId,
        role: keyData.role,
        accessKey,
        isActive: true,
        updatedAt: now,
      })
    );

    const userRef = doc(db, 'users', keyData.userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await signOut(auth);
      throw new Error('Perfil de utilizador não encontrado.');
    }

    const userObj = { id: userSnap.id, ...(userSnap.data() as Omit<AppUser, 'id'>) };
    if (!userObj.isActive) {
      await signOut(auth);
      throw new Error('Este utilizador está desativado.');
    }

    // Vincula o authUid anónimo ao perfil quando possível
    await updateDoc(userRef, sanitizeFirestoreData({ authUid: uid, updatedAt: now })).catch(() => undefined);

    const resolvedUser: AppUser = { ...userObj, accessKey: userObj.accessKey || accessKey, authUid: uid };
    localStorage.setItem(LS_KEYS.activeUserId, resolvedUser.id);
    cacheActiveSessionUser(resolvedUser);
    markSessionVerified(uid, resolvedUser.id);
    return resolvedUser;
  }

  // Modo Demonstração Local
  ensureLocalSeeded();
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  const found = users.find((u) => u.accessKey === accessKey);
  if (!found) {
    throw new Error('Chave de acesso não encontrada.');
  }
  if (!found.isActive) {
    throw new Error('Este utilizador está desativado.');
  }
  localStorage.setItem(LS_KEYS.activeUserId, found.id);
  cacheActiveSessionUser(found);
  return found;
}

export async function restoreSavedSession(): Promise<AppUser | null> {
  const savedUserId = localStorage.getItem(LS_KEYS.activeUserId);
  if (!savedUserId) return null;

  if (isFirebaseConfigured && auth && db) {
    await auth.authStateReady();
    let firebaseUser = auth.currentUser;
    const cachedUser = getCachedActiveSessionUser();

    if (!firebaseUser && cachedUser?.accessKey) {
      const cred = await signInAnonymously(auth);
      firebaseUser = cred.user;
    }
    if (!firebaseUser) return null;

    let sessionSnap = await getDoc(doc(db, 'sessions', firebaseUser.uid));
    if (!sessionSnap.exists() && cachedUser?.accessKey && cachedUser.id === savedUserId) {
      await setDoc(
        doc(db, 'sessions', firebaseUser.uid),
        sanitizeFirestoreData({
          userId: cachedUser.id,
          role: cachedUser.role,
          accessKey: cachedUser.accessKey.trim(),
          isActive: true,
          updatedAt: new Date().toISOString(),
        })
      ).catch(() => undefined);
      sessionSnap = await getDoc(doc(db, 'sessions', firebaseUser.uid));
    }
    if (!sessionSnap.exists()) return null;

    const sessionData = sessionSnap.data() as { userId: string; accessKey?: string; isActive: boolean };
    if (!sessionData.isActive) return null;

    const userSnap = await getDoc(doc(db, 'users', sessionData.userId));
    if (!userSnap.exists()) return null;

    const userObj = { id: userSnap.id, ...(userSnap.data() as Omit<AppUser, 'id'>) };
    if (!userObj.isActive) return null;

    const hydrated: AppUser = {
      ...userObj,
      accessKey: userObj.accessKey || sessionData.accessKey || cachedUser?.accessKey || '',
      authUid: firebaseUser.uid,
    };
    cacheActiveSessionUser(hydrated);
    markSessionVerified(firebaseUser.uid, hydrated.id);
    return hydrated;
  }

  ensureLocalSeeded();
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  const found = users.find((u) => u.id === savedUserId && u.isActive) || null;
  if (found) cacheActiveSessionUser(found);
  return found;
}

export async function logoutSession(): Promise<void> {
  localStorage.removeItem(LS_KEYS.activeUserId);
  cacheActiveSessionUser(null);
  resetVerifiedSession();
  if (isFirebaseConfigured && auth) {
    const uid = auth.currentUser?.uid;
    if (db && uid) {
      await deleteDoc(doc(db, 'sessions', uid)).catch(() => undefined);
    }
    await signOut(auth).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Configurações de Logística (Ecommerce Settings - Zonas Santo Amaro, Oeiras)
// ---------------------------------------------------------------------------
export const DEFAULT_ECOMMERCE_SETTINGS: EcommerceSettings = {
  baseOriginLocation: 'Santo Amaro, Oeiras',
  deliveryFee: 5,
  minOrderValue: 0,
  freeDeliveryThreshold: 40,
  activeTimeWindows: [
    'Almoço (12:00 - 14:30)',
    'Jantar (19:30 - 22:30)',
    'Ceia / Madrugada (00:00 - 03:00)',
  ],
  zone1: {
    maxKm: 6,
    fee: 5,
    minOrder: 0,
    name: 'Zona 1 (Até 6 km — Local)',
  },
  zone2: {
    maxKm: 15,
    fee: 10,
    minOrder: 20,
    name: 'Zona 2 (6 km a 15 km — Alargada)',
  },
  zone3: {
    maxKm: 25,
    fee: 15,
    minOrder: 30,
    name: 'Zona 3 (15 km a 25 km — Extra)',
  },
  nightSurchargePercent: 50,
  nightStart: '00:00',
  nightEnd: '06:00',
  nightSurchargeActive: true,
};

export async function getEcommerceSettings(): Promise<EcommerceSettings> {
  if (isFirebaseConfigured && db) {
    const snap = await getDoc(doc(db, 'settings', 'ecommerce'));
    if (snap.exists()) {
      const data = snap.data() as Partial<EcommerceSettings>;
      return {
        ...DEFAULT_ECOMMERCE_SETTINGS,
        ...data,
        baseOriginLocation: data.baseOriginLocation || DEFAULT_ECOMMERCE_SETTINGS.baseOriginLocation,
        zone1: { ...DEFAULT_ECOMMERCE_SETTINGS.zone1!, ...(data.zone1 || {}) },
        zone2: { ...DEFAULT_ECOMMERCE_SETTINGS.zone2!, ...(data.zone2 || {}) },
        zone3: { ...DEFAULT_ECOMMERCE_SETTINGS.zone3!, ...(data.zone3 || {}) },
      };
    }
    return DEFAULT_ECOMMERCE_SETTINGS;
  }

  ensureLocalSeeded();
  const stored = readJson<Partial<EcommerceSettings>>(LS_KEYS.ecommerce, DEFAULT_ECOMMERCE_SETTINGS);
  return {
    ...DEFAULT_ECOMMERCE_SETTINGS,
    ...stored,
    baseOriginLocation: stored.baseOriginLocation || DEFAULT_ECOMMERCE_SETTINGS.baseOriginLocation,
    zone1: { ...DEFAULT_ECOMMERCE_SETTINGS.zone1!, ...(stored.zone1 || {}) },
    zone2: { ...DEFAULT_ECOMMERCE_SETTINGS.zone2!, ...(stored.zone2 || {}) },
    zone3: { ...DEFAULT_ECOMMERCE_SETTINGS.zone3!, ...(stored.zone3 || {}) },
  };
}

export async function saveEcommerceSettings(settings: EcommerceSettings): Promise<void> {
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'settings', 'ecommerce'), sanitizeFirestoreData(settings), { merge: true });
    return;
  }

  writeJson(LS_KEYS.ecommerce, settings);
}

// ---------------------------------------------------------------------------
// Ementa (Menu)
// ---------------------------------------------------------------------------
export function subscribeMenu(onChange: (dishes: MarmitaDish[]) => void): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'menu'), orderBy('sortOrder', 'asc'));
    return onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MarmitaDish, 'id'>),
      }));
      onChange(items);
    });
  }

  ensureLocalSeeded();
  const emit = () => {
    const items = readJson<MarmitaDish[]>(LS_KEYS.menu, SEED_MENU).sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    onChange(items);
  };
  emit();
  window.addEventListener(LOCAL_EVENT, emit);
  return () => window.removeEventListener(LOCAL_EVENT, emit);
}

export async function saveDish(dish: Omit<MarmitaDish, 'id'> & { id?: string }): Promise<void> {
  const dishId = dish.id || `dish-${Date.now()}`;
  const payload: MarmitaDish = {
    id: dishId,
    name: dish.name.trim(),
    description: dish.description.trim(),
    price: Number(dish.price),
    calories: dish.calories ?? null,
    proteinGrams: dish.proteinGrams ?? null,
    iconUrl: dish.iconUrl,
    category: dish.category || 'Tradicional',
    available: dish.available,
    sortOrder: dish.sortOrder,
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'menu', dishId), payload, { merge: true });
    return;
  }

  ensureLocalSeeded();
  const current = readJson<MarmitaDish[]>(LS_KEYS.menu, SEED_MENU);
  const exists = current.some((d) => d.id === dishId);
  const next = exists
    ? current.map((d) => (d.id === dishId ? payload : d))
    : [...current, payload];
  writeJson(LS_KEYS.menu, next);
}

export async function deleteDish(dishId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'menu', dishId));
    return;
  }
  ensureLocalSeeded();
  const current = readJson<MarmitaDish[]>(LS_KEYS.menu, SEED_MENU);
  const next = current.filter((d) => d.id !== dishId);
  writeJson(LS_KEYS.menu, next);
}

// ---------------------------------------------------------------------------
// Biblioteca de Ícones de Marmitas (Super Admin)
// ---------------------------------------------------------------------------
export function subscribeDishIcons(
  onChange: (icons: DishIconItem[]) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'dish_icons'), orderBy('createdAt', 'asc'));
    return onSnapshot(
      q,
      (snap) => {
        const items: DishIconItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DishIconItem, 'id'>),
        }));
        onChange(items);
      },
      () => {
        // Fallback em caso de leitura inicial antes do bootstrap
        onChange(
          DISH_ICON_PRESETS.map((p) => ({
            id: p.id,
            label: p.label,
            url: p.url,
            isDefault: true,
          }))
        );
      }
    );
  }

  ensureLocalSeeded();
  const emit = () => {
    const icons = readJson<DishIconItem[]>(LS_KEYS.dishIcons, []);
    onChange(icons);
  };
  emit();
  window.addEventListener(LOCAL_EVENT, emit);
  return () => window.removeEventListener(LOCAL_EVENT, emit);
}

export async function addDishIcon(label: string, url: string): Promise<DishIconItem> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    throw new Error('Forneça uma imagem ou URL válido para o ícone.');
  }
  const cleanLabel = label.trim() || 'Ícone personalizado';
  const iconId = `icon-${Date.now()}`;
  const payload: DishIconItem = {
    id: iconId,
    label: cleanLabel,
    url: cleanUrl,
    isDefault: false,
    createdAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'dish_icons', iconId), {
      label: payload.label,
      url: payload.url,
      isDefault: false,
      createdAt: payload.createdAt,
    });
    return payload;
  }

  ensureLocalSeeded();
  const current = readJson<DishIconItem[]>(LS_KEYS.dishIcons, []);
  writeJson(LS_KEYS.dishIcons, [...current, payload]);
  return payload;
}

export async function deleteDishIcon(iconId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'dish_icons', iconId));
    return;
  }

  ensureLocalSeeded();
  const current = readJson<DishIconItem[]>(LS_KEYS.dishIcons, []);
  writeJson(
    LS_KEYS.dishIcons,
    current.filter((item) => item.id !== iconId)
  );
}

// ---------------------------------------------------------------------------
// Guardar para Mais Tarde (Saved for Later)
// ---------------------------------------------------------------------------
export function subscribeSavedForLater(
  userId: string,
  onChange: (items: SavedForLaterItem[]) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, 'saved_for_later'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SavedForLaterItem, 'id'>),
      }));
      onChange(items);
    });
  }

  ensureLocalSeeded();
  const emit = () => {
    const all = readJson<SavedForLaterItem[]>(LS_KEYS.savedForLater, []);
    onChange(all.filter((i) => i.userId === userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  };
  emit();
  window.addEventListener(LOCAL_EVENT, emit);
  return () => window.removeEventListener(LOCAL_EVENT, emit);
}

export async function addSavedForLater(item: Omit<SavedForLaterItem, 'id' | 'createdAt'>): Promise<void> {
  const payload: Omit<SavedForLaterItem, 'id'> = {
    ...item,
    createdAt: new Date().toISOString(),
  };

  const id = `saved_${item.userId}_${item.dishId}`; // deterministic id
  
  ensureLocalSeeded();
  const current = readJson<SavedForLaterItem[]>(LS_KEYS.savedForLater, []);
  if (!current.some((i) => i.dishId === item.dishId && i.userId === item.userId)) {
    writeJson(LS_KEYS.savedForLater, [{ id, ...payload }, ...current]);
  }

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'saved_for_later', id), sanitizeFirestoreData(payload), { merge: true });
  }
}

export async function removeSavedForLater(id: string): Promise<void> {
  ensureLocalSeeded();
  const current = readJson<SavedForLaterItem[]>(LS_KEYS.savedForLater, []);
  writeJson(LS_KEYS.savedForLater, current.filter((i) => i.id !== id));
  
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'saved_for_later', id));
  }
}

// ---------------------------------------------------------------------------
// Rascunhos (Drafts)
// ---------------------------------------------------------------------------
export async function loadDraft(userId: string): Promise<DraftState | null> {
  if (isFirebaseConfigured && db) {
    const snap = await getDoc(doc(db, 'drafts', userId));
    if (snap.exists()) {
      return snap.data() as DraftState;
    }
  }
  const drafts = readJson<Record<string, DraftState>>(LS_KEYS.drafts, {});
  return drafts[userId] || null;
}

export interface SaveDraftPatch {
  items?: CartItem[];
  menuItems?: CartItem[];
  selectedClientId?: string;
  notes?: string;
}

export async function saveDraft(
  userId: string,
  patch: SaveDraftPatch
): Promise<DraftState> {
  const existing = await loadDraft(userId).catch(() => null);
  const draft: DraftState = {
    userId,
    items: patch.items !== undefined ? patch.items : existing?.items || [],
    menuItems: patch.menuItems !== undefined ? patch.menuItems : existing?.menuItems || [],
    selectedClientId:
      patch.selectedClientId !== undefined
        ? patch.selectedClientId
        : existing?.selectedClientId || '',
    notes: patch.notes !== undefined ? patch.notes : existing?.notes || '',
    updatedAt: new Date().toISOString(),
  };

  const drafts = readJson<Record<string, DraftState>>(LS_KEYS.drafts, {});
  drafts[userId] = draft;
  writeJson(LS_KEYS.drafts, drafts);

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'drafts', userId), sanitizeFirestoreData(draft), { merge: true });
  }
  return draft;
}

// ---------------------------------------------------------------------------
// Utilizadores & RBAC
// ---------------------------------------------------------------------------
export function subscribeUsers(
  currentUser: AppUser,
  onChange: (users: AppUser[]) => void
): () => void {
  const isManager = currentUser.role === 'super_admin' || currentUser.role === 'admin';

  if (isFirebaseConfigured && db) {
    const usersCol = collection(db, 'users');
    const q = isManager
      ? query(usersCol, orderBy('createdAt', 'asc'))
      : currentUser.role === 'controller'
        ? query(usersCol, where('role', '==', 'user'), where('isActive', '==', true))
        : null;

    if (!q) {
      onChange([currentUser]);
      return () => undefined;
    }

    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AppUser, 'id'>),
      }));
      onChange(list);
    });
  }

  ensureLocalSeeded();
  const emit = () => {
    const list = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
    if (isManager) {
      onChange(list);
    } else if (currentUser.role === 'controller') {
      onChange(list.filter((u) => u.role === 'user' && u.isActive));
    } else {
      onChange(list.filter((u) => u.id === currentUser.id));
    }
  };
  emit();
  window.addEventListener(LOCAL_EVENT, emit);
  return () => window.removeEventListener(LOCAL_EVENT, emit);
}

export async function createAppUser(input: {
  name: string;
  phone: string;
  role: UserRole;
  accessKey: string;
  commissionRate: number;
}): Promise<AppUser> {
  const cleanKey = input.accessKey.trim();
  if (!isValidAccessKeyFormat(cleanKey) || cleanKey === SUPER_ADMIN_ACCESS_KEY) {
    throw new Error('A chave deve seguir o formato MarmitaXXXXX ou MRT-XXXX-XXXX.');
  }

  const now = new Date().toISOString();
  const userId = `usr_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const newUser: AppUser = {
    id: userId,
    name: input.name.trim(),
    phone: input.phone.trim(),
    role: input.role,
    accessKey: cleanKey,
    commissionRate: Number(input.commissionRate) || 0,
    isActive: true,
    authUid: null,
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    const existingKey = await getDoc(doc(db, 'access_keys', cleanKey));
    if (existingKey.exists()) {
      throw new Error('Esta chave de acesso já existe. Gere uma nova.');
    }

    await setDoc(doc(db, 'users', userId), newUser);
    await setDoc(doc(db, 'access_keys', cleanKey), {
      userId,
      role: newUser.role,
      isActive: true,
      updatedAt: now,
    });
    return newUser;
  }

  ensureLocalSeeded();
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  if (users.some((u) => u.accessKey === cleanKey)) {
    throw new Error('Esta chave de acesso já existe. Gere uma nova.');
  }
  writeJson(LS_KEYS.users, [...users, newUser]);
  return newUser;
}

export async function updateAppUser(
  userId: string,
  patch: Partial<Pick<AppUser, 'name' | 'phone' | 'role' | 'commissionRate' | 'isActive'>>
): Promise<AppUser> {
  const now = new Date().toISOString();

  if (isFirebaseConfigured && db) {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('Utilizador não encontrado.');
    const prev = { id: snap.id, ...(snap.data() as Omit<AppUser, 'id'>) };
    const updated: AppUser = { ...prev, ...patch, updatedAt: now };

    await updateDoc(userRef, { ...patch, updatedAt: now });

    // Atualiza também o índice access_keys se role ou isActive mudaram
    if (patch.role !== undefined || patch.isActive !== undefined) {
      try {
        await setDoc(
        doc(db, 'access_keys', prev.accessKey),
        {
          userId: prev.id,
          role: updated.role,
          isActive: updated.isActive,
          updatedAt: now,
        },
        { merge: true }
      );
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        if (code !== 'permission-denied') throw err;
      }
    }

    return updated;
  }

  ensureLocalSeeded();
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  let updatedUser: AppUser | null = null;
  const next = users.map((u) => {
    if (u.id !== userId) return u;
    updatedUser = { ...u, ...patch, updatedAt: now };
    return updatedUser;
  });
  if (!updatedUser) throw new Error('Utilizador não encontrado.');
  writeJson(LS_KEYS.users, next);
  return updatedUser;
}

export async function updateAppUserKey(params: {
  userId: string;
  name: string;
  role: UserRole;
  accessKey: string;
  oldAccessKey: string;
  commissionRate?: number;
}): Promise<AppUser> {
  const now = new Date().toISOString();
  const cleanKey = params.accessKey.trim();
  const cleanOldKey = params.oldAccessKey.trim();
  const cleanName = params.name.trim();

  if (!isValidAccessKeyFormat(cleanKey)) {
    throw new Error('Formato de chave de acesso inválido. Deve ter entre 3 e 64 caracteres sem barras.');
  }

  const rate =
    params.commissionRate !== undefined
      ? params.commissionRate
      : params.role === 'controller'
        ? 12
        : 0;

  if (isFirebaseConfigured && db) {
    await ensureActiveFirestoreSession();
    const userRef = doc(db, 'users', params.userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('Utilizador não encontrado no sistema.');

    const prev = { id: snap.id, ...(snap.data() as Omit<AppUser, 'id'>) };

    // Se o código da chave mudou, verifica se a nova chave já existe
    if (cleanKey !== cleanOldKey) {
      const existingKeySnap = await getDoc(doc(db, 'access_keys', cleanKey));
      if (existingKeySnap.exists()) {
        throw new Error('Esta chave de acesso já se encontra registada para outro utilizador.');
      }

      // Cria o novo documento em access_keys
      await setDoc(
        doc(db, 'access_keys', cleanKey),
        sanitizeFirestoreData({
          userId: params.userId,
          role: params.role,
          isActive: prev.isActive,
          updatedAt: now,
        })
      );

      // Elimina a chave antiga para evitar chaves órfãs
      if (cleanOldKey) {
        await deleteDoc(doc(db, 'access_keys', cleanOldKey)).catch((err) => {
          console.warn('[updateAppUserKey] Falha ao eliminar chave anterior:', err);
        });
      }
    } else {
      // Mesma chave: atualiza os metadados (papel e data) em access_keys
      await setDoc(
        doc(db, 'access_keys', cleanKey),
        sanitizeFirestoreData({
          userId: params.userId,
          role: params.role,
          isActive: prev.isActive,
          updatedAt: now,
        }),
        { merge: true }
      );
    }

    const patch: Partial<AppUser> = {
      name: cleanName,
      role: params.role,
      accessKey: cleanKey,
      commissionRate: rate,
      updatedAt: now,
    };

    await updateDoc(userRef, sanitizeFirestoreData(patch));

    const updatedUser: AppUser = {
      ...prev,
      ...patch,
    };

    // Se o utilizador editado corresponder à sessão ativa atual, sincroniza a cache e o documento de sessão
    const cached = getCachedActiveSessionUser();
    if (cached && (cached.id === params.userId || cached.accessKey === cleanOldKey)) {
      cacheActiveSessionUser(updatedUser);
      if (auth?.currentUser) {
        await setDoc(
          doc(db, 'sessions', auth.currentUser.uid),
          sanitizeFirestoreData({
            userId: updatedUser.id,
            role: updatedUser.role,
            accessKey: cleanKey,
            isActive: updatedUser.isActive,
            updatedAt: now,
          }),
          { merge: true }
        ).catch(() => undefined);
      }
    }

    return updatedUser;
  }

  // Fallback para modo local (sem Firebase ativo)
  ensureLocalSeeded();
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);

  if (
    cleanKey !== cleanOldKey &&
    users.some((u) => u.id !== params.userId && u.accessKey.toLowerCase() === cleanKey.toLowerCase())
  ) {
    throw new Error('Esta chave de acesso já existe no sistema.');
  }

  let updatedUser: AppUser | null = null;
  const next = users.map((u) => {
    if (u.id !== params.userId) return u;
    updatedUser = {
      ...u,
      name: cleanName,
      role: params.role,
      accessKey: cleanKey,
      commissionRate: rate,
      updatedAt: now,
    };
    return updatedUser;
  });

  if (!updatedUser) throw new Error('Utilizador não encontrado.');
  writeJson(LS_KEYS.users, next);

  const cached = getCachedActiveSessionUser();
  if (cached && (cached.id === params.userId || cached.accessKey === cleanOldKey)) {
    cacheActiveSessionUser(updatedUser);
  }

  return updatedUser;
}

// ---------------------------------------------------------------------------
// Códigos Promocionais (Promo Codes)
// ---------------------------------------------------------------------------
export function subscribePromoCodes(
  onChange: (codes: PromoCode[]) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'promo_codes'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PromoCode, 'id'>),
      }));
      onChange(items);
    });
  }

  ensureLocalSeeded();
  const emit = () => {
    const all = readJson<PromoCode[]>(LS_KEYS.promoCodes, []);
    onChange(all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  };
  emit();
  window.addEventListener(LOCAL_EVENT, emit);
  return () => window.removeEventListener(LOCAL_EVENT, emit);
}

export async function addPromoCode(code: Omit<PromoCode, 'id' | 'createdAt'>): Promise<PromoCode> {
  const payload: Omit<PromoCode, 'id'> = {
    ...code,
    code: code.code.trim().toUpperCase(),
    createdAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured && db) {
    const existing = await getDocs(query(collection(db, 'promo_codes'), where('code', '==', payload.code)));
    if (!existing.empty) throw new Error('Código já existe.');
    
    const docRef = await addDoc(collection(db, 'promo_codes'), sanitizeFirestoreData(payload));
    return { id: docRef.id, ...payload };
  }

  ensureLocalSeeded();
  const current = readJson<PromoCode[]>(LS_KEYS.promoCodes, []);
  if (current.some((c) => c.code === payload.code)) throw new Error('Código já existe.');
  const id = `promo_${Date.now()}`;
  const created = { id, ...payload };
  writeJson(LS_KEYS.promoCodes, [created, ...current]);
  return created;
}

export async function updatePromoCode(id: string, patch: Partial<PromoCode>): Promise<void> {
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'promo_codes', id), patch);
    return;
  }
  ensureLocalSeeded();
  const current = readJson<PromoCode[]>(LS_KEYS.promoCodes, []);
  writeJson(LS_KEYS.promoCodes, current.map((c) => c.id === id ? { ...c, ...patch } : c));
}

export async function deletePromoCode(id: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'promo_codes', id));
    return;
  }
  ensureLocalSeeded();
  const current = readJson<PromoCode[]>(LS_KEYS.promoCodes, []);
  writeJson(LS_KEYS.promoCodes, current.filter((c) => c.id !== id));
}

// ---------------------------------------------------------------------------
// Avaliações (Reviews)
// ---------------------------------------------------------------------------
export function subscribeReviews(
  onChange: (reviews: Review[]) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Review, 'id'>),
      }));
      onChange(items);
    });
  }

  ensureLocalSeeded();
  const emit = () => {
    const all = readJson<Review[]>(LS_KEYS.reviews, []);
    onChange(all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  };
  emit();
  window.addEventListener(LOCAL_EVENT, emit);
  return () => window.removeEventListener(LOCAL_EVENT, emit);
}

export async function addReview(review: Omit<Review, 'id' | 'createdAt'>): Promise<void> {
  const payload: Omit<Review, 'id'> = {
    ...review,
    createdAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured && db) {
    await addDoc(collection(db, 'reviews'), sanitizeFirestoreData(payload));
    return;
  }

  ensureLocalSeeded();
  const current = readJson<Review[]>(LS_KEYS.reviews, []);
  const id = `rev_${Date.now()}`;
  writeJson(LS_KEYS.reviews, [{ id, ...payload }, ...current]);
}

export async function deleteAppUser(userId: string, accessKey: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'users', userId));
    await deleteDoc(doc(db, 'access_keys', accessKey));
    return;
  }

  ensureLocalSeeded();
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  writeJson(LS_KEYS.users, users.filter(u => u.id !== userId));
}

// ---------------------------------------------------------------------------
// Encomendas (Orders)
// ---------------------------------------------------------------------------
export function subscribeOrders(
  currentUser: AppUser,
  onChange: (orders: MarmitaOrder[]) => void
): () => void {
  const isGlobalManager = currentUser.role === 'super_admin' || currentUser.role === 'admin';
  const isStaffRole = ['staff', 'kitchen', 'courier', 'seller'].includes(currentUser.role);

  if (isFirebaseConfigured && db) {
    const ordersCol = collection(db, 'orders');

    if (currentUser.role === 'controller') {
      const qByController = query(ordersCol, where('controllerId', '==', currentUser.id));
      const qByAssigned = query(ordersCol, where('assignedControllerId', '==', currentUser.id));
      const qByClient = query(ordersCol, where('clientId', '==', currentUser.id));
      const qByUser = query(ordersCol, where('userId', '==', currentUser.id));

      let byControllerDocs: MarmitaOrder[] = [];
      let byAssignedDocs: MarmitaOrder[] = [];
      let byClientDocs: MarmitaOrder[] = [];
      let byUserDocs: MarmitaOrder[] = [];

      const emitMerged = () => {
        const mergedMap = new Map<string, MarmitaOrder>();
        [...byControllerDocs, ...byAssignedDocs, ...byClientDocs, ...byUserDocs].forEach((ord) => {
          mergedMap.set(ord.id, ord);
        });
        const sorted = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        onChange(sorted);
      };

      const unsub1 = onSnapshot(
        qByController,
        (snap) => {
          byControllerDocs = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarmitaOrder, 'id'>),
          }));
          emitMerged();
        },
        (err) => console.warn('[subscribeOrders] qByController erro:', err)
      );

      const unsub2 = onSnapshot(
        qByAssigned,
        (snap) => {
          byAssignedDocs = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarmitaOrder, 'id'>),
          }));
          emitMerged();
        },
        (err) => console.warn('[subscribeOrders] qByAssigned erro:', err)
      );

      const unsub3 = onSnapshot(
        qByClient,
        (snap) => {
          byClientDocs = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarmitaOrder, 'id'>),
          }));
          emitMerged();
        },
        (err) => console.warn('[subscribeOrders] qByClient erro:', err)
      );

      const unsub4 = onSnapshot(
        qByUser,
        (snap) => {
          byUserDocs = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarmitaOrder, 'id'>),
          }));
          emitMerged();
        },
        (err) => console.warn('[subscribeOrders] qByUser erro:', err)
      );

      return () => {
        unsub1();
        unsub3();
        unsub4();
        unsub2();
      };
    }

    if (isGlobalManager || isStaffRole) {
      const q = query(ordersCol, orderBy('createdAt', 'desc'));
      return onSnapshot(
        q,
        (snap) => {
          const list = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<MarmitaOrder, 'id'>),
            }))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          onChange(list);
        },
        (err) => console.warn('[subscribeOrders] staff/admin q erro:', err)
      );
    }

    let byClient: MarmitaOrder[] = [];
    let byUser: MarmitaOrder[] = [];

    const emitUserMerged = () => {
      const map = new Map<string, MarmitaOrder>();
      for (const item of [...byClient, ...byUser]) {
        map.set(item.id, item);
      }
      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onChange(merged);
    };

    const unsubClient = onSnapshot(
      query(ordersCol, where('clientId', '==', currentUser.id)),
      (snap) => {
        byClient = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MarmitaOrder, 'id'>),
        }));
        emitUserMerged();
      },
      (err) => console.warn('[subscribeOrders] user clientId erro:', err)
    );

    const unsubUser = onSnapshot(
      query(ordersCol, where('userId', '==', currentUser.id)),
      (snap) => {
        byUser = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MarmitaOrder, 'id'>),
        }));
        emitUserMerged();
      },
      (err) => console.warn('[subscribeOrders] user userId erro:', err)
    );

    return () => {
      unsubClient();
      unsubUser();
    };
  }

  return () => undefined;
}

export async function createOrder(input: {
  items: CartItem[];
  currentUser: AppUser;
  client?: AppUser | null;
  notes?: string;
  deliveryMode: DeliveryMode;
  address?: string;
  timeWindow?: string;
  promoCode?: string;
  paymentMethod: PaymentMethod;
  nif?: string;
  subtotalAmount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  // Campos dinâmicos de entrega por zona
  deliveryZone?: string;
  estimatedDistanceKm?: number;
  deliveryPostalCode?: string;
  deliveryLocality?: string;
  isNightRate?: boolean;
  controllerName?: string;
  assignedControllerId?: string | null;
  assignedControllerName?: string | null;
  creditDueDate?: string | null;
  creditStatus?: 'none' | 'pending_approval' | 'approved' | 'rejected';
  paymentConfirmed?: boolean;
  orderOrigin?: 'app' | 'pos_operator';
  clientPhone?: string;
}): Promise<MarmitaOrder> {
  const now = new Date().toISOString();
  const orderItems = input.items
    .filter((i) => i.quantity > 0)
    .map((i) => ({
      dishId: i.dishId,
      name: i.name,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      subtotal: Number((i.unitPrice * i.quantity).toFixed(2)),
      iconUrl: i.iconUrl,
      observations: i.observations,
    }));

  const isController = input.currentUser.role === 'controller';
  let finalControllerId: string | null = null;
  let finalControllerName: string | null = null;
  
  if (input.assignedControllerId) {
    finalControllerId = input.assignedControllerId;
    finalControllerName = input.assignedControllerName || input.controllerName || null;
  } else if (isController) {
    finalControllerId = input.currentUser.id;
    finalControllerName = input.currentUser.name;
  }

  const controllerCommissionRate = isController
    ? Number(input.currentUser.commissionRate || 0)
    : 0;
  const commissionAmount = isController
    ? Number(((input.subtotalAmount * controllerCommissionRate) / 100).toFixed(2))
    : 0;

  const targetClient = input.client || input.currentUser;
  const orderCode = `MRM-${Math.floor(1000 + Math.random() * 9000)}`;

  const isPaid = Boolean(input.paymentConfirmed);
  const isCreditApproved = input.creditStatus === 'approved';
  const targetPhone = (input.clientPhone || targetClient.phone || '').trim();

  const payload: Omit<MarmitaOrder, 'id'> = {
    orderCode,
    clientId: targetClient.id,
    clientName: targetClient.name,
    clientPhone: targetPhone,
    controllerId: finalControllerId,
    controllerName: finalControllerName,
    assignedControllerId: finalControllerId,
    assignedControllerName: finalControllerName,
    controllerCommissionRate,
    commissionAmount,
    items: orderItems,
    subtotalAmount: input.subtotalAmount,
    discountAmount: input.discountAmount,
    deliveryFee: input.deliveryFee,
    totalAmount: input.totalAmount,
    debtAmount: isPaid ? 0 : input.totalAmount,
    paidAmount: isPaid ? input.totalAmount : 0,
    status: 'recebido',
    notes: input.notes?.trim() || '',
    deliveryMode: input.deliveryMode,
    address: input.address?.trim() || '',
    timeWindow: input.timeWindow?.trim() || '',
    promoCode: input.promoCode?.trim() || '',
    paymentMethod: input.paymentMethod,
    nif: input.nif?.trim() || '',
    paymentConfirmed: isPaid,
    paymentStatus: isPaid ? 'paid' : 'pending',
    isPaid,
    settledAt: isPaid ? now : null,
    settledBy: isPaid ? (input.currentUser.name || input.currentUser.accessKey || 'Sistema') : null,
    deliveryZone: input.deliveryZone || '',
    estimatedDistanceKm: input.estimatedDistanceKm || 0,
    deliveryPostalCode: input.deliveryPostalCode || '',
    deliveryLocality: input.deliveryLocality || '',
    isNightRate: Boolean(input.isNightRate),
    orderOrigin: input.orderOrigin || (isController || input.currentUser.role === 'admin' || input.currentUser.role === 'super_admin' ? 'pos_operator' : 'app'),
    creditDueDate: input.creditDueDate || null,
    creditStatus: input.creditStatus || (input.paymentMethod === 'fiado' ? 'pending_approval' : 'none'),
    creditApprovedBy: isCreditApproved ? input.currentUser.name : null,
    creditApprovedAt: isCreditApproved ? now : null,
    creditSettledAt: isPaid && input.paymentMethod === 'fiado' ? now : null,
    creditSettledBy: isPaid && input.paymentMethod === 'fiado' ? (input.currentUser.name || input.currentUser.accessKey || 'Sistema') : null,
    createdById: input.currentUser.id,
    createdByRole: input.currentUser.role,
    createdAt: now,
    updatedAt: now,
    paidAt: isPaid ? now : null,
  };

  if (isFirebaseConfigured && db) {
    await ensureActiveFirestoreSession(input.currentUser);
    
    const createdOrder = await runTransaction(db, async (transaction) => {
      // 1. Read all dish stocks
      const dishRefs = orderItems.map(item => doc(db as any, 'menu', item.dishId));
      const dishDocs = await Promise.all(dishRefs.map(ref => transaction.get(ref)));
      
      const updates: { ref: any; data: any }[] = [];
      
      // 2. Validate and prepare stock decrements
      for (let i = 0; i < orderItems.length; i++) {
        const item = orderItems[i];
        const dishDoc = dishDocs[i];
        
        if (dishDoc.exists()) {
          const dishData = dishDoc.data() as MarmitaDish;
          if (!dishData.available) {
            throw new Error(`O prato "${item.name}" já não se encontra disponível.`);
          }
          const isBulkDish =
            dishData.stockTrackingType === 'bulk' ||
            dishData.stockUnit === 'kg' ||
            dishData.stockUnit === 'ml' || dishData.stockUnit === 'g';
          if (!isBulkDish && typeof dishData.stockQuantity === 'number') {
            if (dishData.stockQuantity < item.quantity) {
              throw new Error(`Stock insuficiente para "${item.name}". Disponíveis: ${dishData.stockQuantity}`);
            }
            const newStock = dishData.stockQuantity - item.quantity;
            updates.push({
              ref: dishRefs[i],
              data: {
                stockQuantity: newStock,
                available: newStock > 0
              }
            });
          }
        }
      }
      
      // 3. Apply updates
      for (const update of updates) {
        transaction.update(update.ref, sanitizeFirestoreData(update.data));
      }
      
      // 4. Create Order
      const newOrderRef = doc(collection(db as any, 'orders'));
      transaction.set(newOrderRef, sanitizeFirestoreData(payload));
      
      return { id: newOrderRef.id, ...payload } as MarmitaOrder;
    });

    // Sincronizar cliente em Clientes Frequentes automaticamente (especialmente em crédito / fiado ou pedidos POS)
    if (payload.paymentMethod === 'fiado' || payload.orderOrigin === 'pos_operator' || payload.clientPhone) {
      await upsertFrequentCustomerFromOrder(createdOrder, { incrementStats: true }).catch(() => undefined);
    }
    return createdOrder;
  }

  ensureLocalSeeded();
  const id = `ord_${Date.now()}`;
  const created: MarmitaOrder = { id, ...payload };
  const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
  writeJson(LS_KEYS.orders, [created, ...current]);
  if (payload.paymentMethod === 'fiado' || payload.orderOrigin === 'pos_operator' || payload.clientPhone) {
    await upsertFrequentCustomerFromOrder(created, { incrementStats: true }).catch(() => undefined);
  }
  return created;
}

export async function updateOrderStatus(
  order: MarmitaOrder,
  nextStatus: OrderStatus,
  paymentConfirmed?: boolean,
  settledByUser?: AppUser | null
): Promise<void> {
  const now = new Date().toISOString();
  const isPaid = paymentConfirmed ?? Boolean(order.paymentConfirmed || order.isPaid || order.paymentStatus === 'paid');
  const actorName = (settledByUser?.name || settledByUser?.accessKey || order.assignedControllerName || order.controllerName || 'Operador').trim();
  const wasFiado =
    order.paymentMethod === 'fiado' ||
    order.creditStatus === 'approved' ||
    order.creditStatus === 'pending_approval';

  const patch: Partial<MarmitaOrder> = {
    status: nextStatus,
    updatedAt: now,
  };

  // Só adiciona os campos de pagamento se houver alteração real do estado de pagamento
  // Isto evita disparar regras restritas do Firestore para papéis como kitchen e courier
  const paymentStateChanged = paymentConfirmed !== undefined && isPaid !== Boolean(order.isPaid);
  if (paymentStateChanged) {
    patch.paymentConfirmed = isPaid;
    patch.paymentStatus = isPaid ? 'paid' : 'pending';
    patch.isPaid = isPaid;
    patch.paidAmount = isPaid ? order.totalAmount : 0;
    patch.debtAmount = isPaid ? 0 : order.totalAmount;
    patch.paidAt = isPaid ? (order.paidAt || now) : null;
    patch.settledAt = isPaid ? (order.settledAt || now) : null;
    patch.settledBy = isPaid ? (order.settledBy || actorName) : null;
    
    if (isPaid && wasFiado) {
      patch.creditStatus = 'settled';
      patch.creditSettledAt = order.creditSettledAt || now;
      patch.creditSettledBy = order.creditSettledBy || actorName;
    }
  }

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(settledByUser);
    
    if (nextStatus === 'cancelado' && order.status !== 'cancelado') {
      await runTransaction(db, async (transaction) => {
        const dishRefs = order.items.map(item => doc(db as any, 'menu', item.dishId));
        const dishDocs = await Promise.all(dishRefs.map(ref => transaction.get(ref)));
        
        const updates: { ref: any; data: any }[] = [];
        for (let i = 0; i < order.items.length; i++) {
          const item = order.items[i];
          const dishDoc = dishDocs[i];
          if (dishDoc.exists()) {
            const dishData = dishDoc.data() as MarmitaDish;
            if (dishData.stockQuantity !== undefined) {
              updates.push({
                ref: dishRefs[i],
                data: {
                  stockQuantity: dishData.stockQuantity + item.quantity,
                  available: true // always make available when stock is restored
                }
              });
            }
          }
        }
        
        for (const update of updates) {
          transaction.update(update.ref, sanitizeFirestoreData(update.data));
        }
        transaction.update(doc(db as any, 'orders', order.id), sanitizeFirestoreData(patch));
      });
    } else {
      await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
    }
    
    if (isPaid) {
      await upsertFrequentCustomerFromOrder({ ...order, ...patch }, { incrementStats: false }).catch(() => undefined);
    }
    return;
  }

  ensureLocalSeeded();
  const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
  const next = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
  writeJson(LS_KEYS.orders, next);
}


export async function approveCreditOrder(order: MarmitaOrder, approver: AppUser): Promise<void> {
  const now = new Date().toISOString();
  const approverName = approver.name?.trim() || approver.accessKey || 'Controller';

  const assignedId = order.assignedControllerId || order.controllerId || (approver.role === 'controller' ? approver.id : null);
  const assignedName = order.assignedControllerName || order.controllerName || (approver.role === 'controller' ? approver.name : null);

  const patch: Partial<MarmitaOrder> = {
    paymentConfirmed: false,
    paymentStatus: 'pending',
    isPaid: false,
    creditStatus: 'approved',
    creditApprovedBy: approverName,
    creditApprovedAt: now,
    controllerId: assignedId,
    controllerName: assignedName,
    assignedControllerId: assignedId,
    assignedControllerName: assignedName,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(approver);
    await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
  } else {
    ensureLocalSeeded();
    const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
    const updated = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
    writeJson(LS_KEYS.orders, updated);
  }

  await upsertFrequentCustomerFromOrder({ ...order, ...patch }, { incrementStats: false }).catch(() => undefined);
}

export async function putOrderOnCredit(
  order: MarmitaOrder,
  creditDueDate: string,
  user: AppUser
): Promise<void> {
  const now = new Date().toISOString();
  const approverName = user.name?.trim() || user.accessKey || 'Controller';

  const assignedId = order.assignedControllerId || order.controllerId || (user.role === 'controller' ? user.id : null);
  const assignedName = order.assignedControllerName || order.controllerName || (user.role === 'controller' ? user.name : null);

  const patch: Partial<MarmitaOrder> = {
    paymentMethod: 'fiado',
    paymentConfirmed: false,
    paymentStatus: 'pending',
    isPaid: false,
    paidAmount: 0,
    debtAmount: order.totalAmount,
    paidAt: null,
    settledAt: null,
    settledBy: null,
    creditStatus: 'approved',
    creditApprovedBy: approverName,
    creditApprovedAt: now,
    creditSettledAt: null,
    creditSettledBy: null,
    creditDueDate: creditDueDate.trim(),
    controllerId: assignedId,
    controllerName: assignedName,
    assignedControllerId: assignedId,
    assignedControllerName: assignedName,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(user);
    await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
  } else {
    ensureLocalSeeded();
    const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
    const updated = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
    writeJson(LS_KEYS.orders, updated);
  }

  await upsertFrequentCustomerFromOrder({ ...order, ...patch }, { incrementStats: false }).catch(() => undefined);
}

export async function settleCreditOrder(order: MarmitaOrder, settler?: AppUser | null): Promise<void> {
  const now = new Date().toISOString();
  const settlerName = (settler?.name || settler?.accessKey || order.assignedControllerName || order.controllerName || 'Controller').trim();
  const totalVal = Math.max(0, Number(order.totalAmount || 0));

  const patch: Partial<MarmitaOrder> = {
    paymentConfirmed: true,
    paymentStatus: 'paid',
    isPaid: true,
    paidAmount: totalVal,
    debtAmount: 0,
    paidAt: now,
    settledAt: now,
    settledBy: settlerName,
    creditStatus: 'settled',
    creditSettledAt: now,
    creditSettledBy: settlerName,
    updatedBy: settlerName,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(settler);
    await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
  } else {
    ensureLocalSeeded();
    const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
    const updated = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
    writeJson(LS_KEYS.orders, updated);
  }

  // Mantém o perfil do cliente atualizado em Clientes Frequentes após liquidação
  await upsertFrequentCustomerFromOrder(
    { ...order, ...patch },
    { incrementStats: false, actor: settler }
  ).catch(() => undefined);
}


export async function getEligibleControllersPool(): Promise<AppUser[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(query(collection(db, 'users'), where('isActive', '==', true)));
      const users = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppUser));
      return users.filter((u) => u.role === 'controller' || u.role === 'admin' || u.role === 'super_admin');
    } catch {
      // fallback
    }
  }
  const local = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  return local.filter((u) => u.isActive && (u.role === 'controller' || u.role === 'admin' || u.role === 'super_admin'));
}

export function autoAllocateControllerFromPool(pool: AppUser[], existingOrders: MarmitaOrder[] = []): AppUser | null {
  const activeControllers = pool.filter((u) => u.role === 'controller' && u.isActive);
  const eligible = activeControllers.length > 0 ? activeControllers : pool.filter((u) => (u.role === 'admin' || u.role === 'super_admin') && u.isActive);

  if (eligible.length === 0) return null;
  if (eligible.length === 1) return eligible[0];

  // Distribuir pelo controller com menor carga ativa (pedidos em aberto / não entregues)
  const openLoads = new Map<string, number>();
  eligible.forEach((u) => openLoads.set(u.id, 0));

  existingOrders.forEach((o) => {
    if (o.status !== 'entregue' && o.status !== 'cancelado') {
      const cid = o.assignedControllerId || o.controllerId;
      if (cid && openLoads.has(cid)) {
        openLoads.set(cid, (openLoads.get(cid) || 0) + 1);
      }
    }
  });

  let selected = eligible[0];
  let minLoad = openLoads.get(selected.id) || 0;

  for (const u of eligible) {
    const load = openLoads.get(u.id) || 0;
    if (load < minLoad) {
      minLoad = load;
      selected = u;
    }
  }

  return selected;
}

export async function reassignOrderController(
  order: MarmitaOrder,
  newController: AppUser,
  assignedByUser?: AppUser | null
): Promise<void> {
  const now = new Date().toISOString();
  const rate = Number(newController.commissionRate || 0);
  const subtotal = Number(order.subtotalAmount || (order.totalAmount - (order.deliveryFee || 0)) || 0);
  const commAmount = Number(((subtotal * rate) / 100).toFixed(2));
  const assignerName = (assignedByUser?.name || assignedByUser?.accessKey || 'Admin').trim();

  const patch: Partial<MarmitaOrder> = {
    controllerId: newController.id,
    controllerName: newController.name,
    assignedControllerId: newController.id,
    assignedControllerName: newController.name,
    assignedAt: now,
    assignedBy: assignerName,
    controllerCommissionRate: rate,
    commissionAmount: commAmount,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(assignedByUser);
    await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
    return;
  }

  ensureLocalSeeded();
  const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
  const updated = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
  writeJson(LS_KEYS.orders, updated);
}

export async function updateFullOrder(
  orderId: string,
  patch: Partial<MarmitaOrder>,
  editor: AppUser
): Promise<void> {
  const now = new Date().toISOString();
  const editorName = editor.name?.trim() || editor.accessKey || 'Admin';
  const isPaid = Boolean(patch.paymentConfirmed);
  const isFiado = patch.paymentMethod === 'fiado';

  const fullPatch: Partial<MarmitaOrder> = {
    ...patch,
    paymentStatus: isPaid ? 'paid' : 'pending',
    isPaid,
    settledAt: isPaid ? (patch.paidAt || now) : null,
    settledBy: isPaid ? editorName : null,
    creditStatus: isFiado
      ? isPaid
        ? 'settled'
        : patch.creditStatus === 'settled' || patch.creditStatus === 'none' || !patch.creditStatus
          ? 'approved'
          : patch.creditStatus
      : 'none',
    creditSettledAt: isFiado && isPaid ? now : null,
    creditSettledBy: isFiado && isPaid ? editorName : null,
    lastEditedBy: editorName,
    lastEditedAt: now,
    updatedAt: now,
  };

  let mergedOrderForCustomer: Partial<MarmitaOrder> = { ...fullPatch, id: orderId };

  if (isFirebaseConfigured && db) {
    if (!orderId) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(editor);
    const orderRef = doc(db, 'orders', orderId);
    const existingSnap = await getDoc(orderRef).catch(() => null);
    if (existingSnap && existingSnap.exists()) {
      mergedOrderForCustomer = {
        ...(existingSnap.data() as MarmitaOrder),
        ...fullPatch,
        id: orderId,
      };
    }
    await updateDoc(orderRef, sanitizeFirestoreData(fullPatch));
  } else {
    ensureLocalSeeded();
    const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
    const existing = current.find((o) => o.id === orderId);
    if (existing) {
      mergedOrderForCustomer = { ...existing, ...fullPatch, id: orderId };
    }
    const updated = current.map((o) => (o.id === orderId ? { ...o, ...fullPatch } : o));
    writeJson(LS_KEYS.orders, updated);
  }

  if (isFiado || mergedOrderForCustomer.clientPhone || mergedOrderForCustomer.clientName) {
    await upsertFrequentCustomerFromOrder(mergedOrderForCustomer, {
      incrementStats: false,
      actor: editor,
    }).catch(() => undefined);
  }
}

export async function revertOrderPayment(
  order: MarmitaOrder,
  newPaymentMethod: PaymentMethod,
  user: AppUser,
  creditDueDate?: string | null
): Promise<void> {
  const now = new Date().toISOString();
  const userName = user.name?.trim() || user.accessKey || 'Controller';

  const isFiado = newPaymentMethod === 'fiado';
  const totalVal = Math.max(0, Number(order.totalAmount || 0));
  const patch: Partial<MarmitaOrder> = {
    paymentConfirmed: false,
    paymentStatus: 'pending',
    isPaid: false,
    paidAmount: 0,
    debtAmount: totalVal,
    paidAt: null,
    settledAt: null,
    settledBy: null,
    creditSettledAt: null,
    creditSettledBy: null,
    paymentMethod: newPaymentMethod,
    creditStatus: isFiado ? 'approved' : 'none',
    creditDueDate: isFiado ? (creditDueDate || null) : null,
    updatedBy: userName,
    updatedAt: now,
  };

  const mergedOrder: MarmitaOrder = {
    ...order,
    ...patch,
  };

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(user);
    await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
  } else {
    ensureLocalSeeded();
    const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
    const updated = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
    writeJson(LS_KEYS.orders, updated);
  }

  await upsertFrequentCustomerFromOrder(mergedOrder, {
    incrementStats: false,
    actor: user,
  }).catch(() => undefined);
}

export async function updateCreditDueDate(
  order: MarmitaOrder,
  creditDueDate: string,
  user: AppUser
): Promise<void> {
  const now = new Date().toISOString();
  const userName = user.name?.trim() || user.accessKey || 'Controller';

  const patch: Partial<MarmitaOrder> = {
    creditDueDate: creditDueDate.trim(),
    updatedBy: userName,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    if (!order.id) throw new Error('Identificador da encomenda não encontrado.');
    await ensureActiveFirestoreSession(user);
    await updateDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(patch));
    return;
  }

  ensureLocalSeeded();
  const current = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
  const updated = current.map((o) => (o.id === order.id ? { ...o, ...patch } : o));
  writeJson(LS_KEYS.orders, updated);
}

// ---------------------------------------------------------------------------
// Cópia de Segurança (Backup), Restauro & Limpeza de Dados
// ---------------------------------------------------------------------------

export function triggerJsonDownload(data: unknown, filename: string): void {
  if (typeof window === 'undefined') return;
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportMarmitaBackup(actor?: AppUser | null): Promise<MarmitaBackupData> {
  if (isFirebaseConfigured && db) {
    await ensureActiveFirestoreSession(actor);

    const [
      menuSnap,
      ordersSnap,
      usersSnap,
      customersSnap,
      ecommerceSnap,
      iconsSnap,
      promoSnap,
      reviewsSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'menu')).catch(() => ({ docs: [] })),
      getDocs(collection(db, 'orders')).catch(() => ({ docs: [] })),
      getDocs(collection(db, 'users')).catch(() => ({ docs: [] })),
      getDocs(collection(db, 'customers')).catch(() => ({ docs: [] })),
      getDoc(doc(db, 'settings', 'ecommerce')).catch(() => null),
      getDocs(collection(db, 'dish_icons')).catch(() => ({ docs: [] })),
      getDocs(collection(db, 'promo_codes')).catch(() => ({ docs: [] })),
      getDocs(collection(db, 'reviews')).catch(() => ({ docs: [] })),
    ]);

    const menu = menuSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarmitaDish, 'id'>) }));
    const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarmitaOrder, 'id'>) }));
    const users = usersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppUser, 'id'>) }));
    const customers = customersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FrequentCustomer, 'id'>) }));
    const ecommerce = ecommerceSnap && ecommerceSnap.exists()
      ? ({ ...DEFAULT_ECOMMERCE_SETTINGS, ...(ecommerceSnap.data() as Partial<EcommerceSettings>) })
      : DEFAULT_ECOMMERCE_SETTINGS;
    const dishIcons = iconsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DishIconItem, 'id'>) }));
    const promoCodes = promoSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromoCode, 'id'>) }));
    const reviews = reviewsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }));

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      appName: 'Marmita App',
      environment: 'firestore',
      data: {
        menu,
        orders,
        users,
        customers,
        ecommerce,
        dishIcons,
        promoCodes,
        reviews,
      },
    };
  }

  // Fallback Local
  ensureLocalSeeded();
  const menu = readJson<MarmitaDish[]>(LS_KEYS.menu, SEED_MENU);
  const orders = readJson<MarmitaOrder[]>(LS_KEYS.orders, SEED_ORDERS);
  const users = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  const customers = readLocalCustomers();
  const ecommerce = readJson<EcommerceSettings>(LS_KEYS.ecommerce, DEFAULT_ECOMMERCE_SETTINGS);
  const dishIcons = readJson<DishIconItem[]>(LS_KEYS.dishIcons, []);
  const promoCodes = readJson<PromoCode[]>(LS_KEYS.promoCodes, []);
  const reviews = readJson<Review[]>(LS_KEYS.reviews, []);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    appName: 'Marmita App',
    environment: 'local',
    data: {
      menu,
      orders,
      users,
      customers,
      ecommerce,
      dishIcons,
      promoCodes,
      reviews,
    },
  };
}

export async function wipeMarmitaData(actor?: AppUser | null): Promise<void> {
  if (isFirebaseConfigured && db) {
    await ensureActiveFirestoreSession(actor);

    // 1. Elimina Encomendas
    try {
      const ordersSnap = await getDocs(collection(db, 'orders'));
      for (const d of ordersSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
    } catch (err) {
      console.warn('[wipeMarmitaData] Erro ao limpar orders:', err);
    }

    // 2. Elimina Ementa
    try {
      const menuSnap = await getDocs(collection(db, 'menu'));
      for (const d of menuSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
    } catch (err) {
      console.warn('[wipeMarmitaData] Erro ao limpar menu:', err);
    }

    // 3. Elimina Clientes Frequentes
    try {
      const custSnap = await getDocs(collection(db, 'customers'));
      for (const d of custSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
    } catch (err) {
      console.warn('[wipeMarmitaData] Erro ao limpar customers:', err);
    }

    // 4. Elimina Promoções e Avaliações
    try {
      const promoSnap = await getDocs(collection(db, 'promo_codes'));
      for (const d of promoSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
      const reviewsSnap = await getDocs(collection(db, 'reviews'));
      for (const d of reviewsSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
    } catch (err) {
      console.warn('[wipeMarmitaData] Erro ao limpar promo/reviews:', err);
    }

    // 5. Elimina Utilizadores (NUNCA remover super_admin ou chave mestra)
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      for (const d of usersSnap.docs) {
        const u = d.data() as AppUser;
        const isMaster =
          u.role === 'super_admin' ||
          u.accessKey === SUPER_ADMIN_ACCESS_KEY ||
          u.id === 'super_admin_root';
        if (!isMaster) {
          await deleteDoc(d.ref).catch(() => undefined);
          if (u.accessKey) {
            await deleteDoc(doc(db, 'access_keys', u.accessKey)).catch(() => undefined);
          }
        }
      }
    } catch (err) {
      console.warn('[wipeMarmitaData] Erro ao limpar utilizadores:', err);
    }

    // 6. Elimina Rascunhos e Guardados
    try {
      const draftsSnap = await getDocs(collection(db, 'drafts'));
      for (const d of draftsSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
      const savedSnap = await getDocs(collection(db, 'saved_for_later'));
      for (const d of savedSnap.docs) {
        await deleteDoc(d.ref).catch(() => undefined);
      }
    } catch (err) {
      console.warn('[wipeMarmitaData] Erro ao limpar drafts/saved:', err);
    }
  }

  // Sempre sincroniza o armazenamento local escrevendo [] para evitar re-semeadura no ensureLocalSeeded
  writeJson(LS_KEYS.menu, []);
  writeJson(LS_KEYS.orders, []);
  writeJson(LS_KEYS.promoCodes, []);
  writeJson(LS_KEYS.reviews, []);
  writeJson(LS_KEYS.savedForLater, []);
  writeJson(LS_KEYS.drafts, {});
  writeLocalCustomers([]);

  // Preserva estritamente contas de super_admin / chaves mestras no modo local
  const currentUsers = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
  const preservedUsers = currentUsers.filter(
    (u) =>
      u.role === 'super_admin' ||
      u.accessKey === SUPER_ADMIN_ACCESS_KEY ||
      u.id === 'super_admin_root'
  );
  const safeUsers = preservedUsers.length > 0 ? preservedUsers : [SEED_USERS[0]];
  writeJson(LS_KEYS.users, safeUsers);
}

export async function restoreMarmitaBackup(
  backup: MarmitaBackupData,
  mode: RestoreMode,
  actor?: AppUser | null
): Promise<RestoreResult> {
  if (!backup || typeof backup !== 'object' || !backup.data) {
    throw new Error('Ficheiro de backup inválido. A estrutura não contém dados reconhecíveis.');
  }

  const dishes = backup.data.menu || [];
  const orders = backup.data.orders || [];
  const users = backup.data.users || [];
  const customers = backup.data.customers || [];
  const promoCodes = backup.data.promoCodes || [];
  const reviews = backup.data.reviews || [];
  const dishIcons = backup.data.dishIcons || [];
  const ecommerce = backup.data.ecommerce;

  if (isFirebaseConfigured && db) {
    await ensureActiveFirestoreSession(actor);

    if (mode === 'replace') {
      await wipeMarmitaData(actor);
    }

    // 1. Ementa (Menu)
    for (const dish of dishes) {
      if (!dish.id) continue;
      await setDoc(doc(db, 'menu', dish.id), sanitizeFirestoreData(dish), { merge: mode === 'merge' });
    }

    // 2. Encomendas (Orders)
    for (const order of orders) {
      if (!order.id) continue;
      await setDoc(doc(db, 'orders', order.id), sanitizeFirestoreData(order), { merge: mode === 'merge' });
    }

    // 3. Clientes Frequentes
    for (const customer of customers) {
      const cId = customer.id || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await setDoc(doc(db, 'customers', cId), sanitizeFirestoreData({ ...customer, id: cId }), {
        merge: mode === 'merge',
      });
    }

    // 4. Utilizadores e Chaves de Acesso
    for (const u of users) {
      if (!u.id || !u.accessKey) continue;
      const isSuper =
        u.role === 'super_admin' ||
        u.accessKey === SUPER_ADMIN_ACCESS_KEY ||
        u.id === 'super_admin_root';

      if (isSuper) {
        // Preserva authUid e role do super admin raiz existente
        await setDoc(
          doc(db, 'users', u.id),
          sanitizeFirestoreData({ ...u, role: 'super_admin' }),
          { merge: true }
        );
        await setDoc(
          doc(db, 'access_keys', u.accessKey),
          sanitizeFirestoreData({
            userId: u.id,
            role: 'super_admin',
            isActive: true,
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
      } else {
        await setDoc(doc(db, 'users', u.id), sanitizeFirestoreData(u), { merge: mode === 'merge' });
        await setDoc(
          doc(db, 'access_keys', u.accessKey),
          sanitizeFirestoreData({
            userId: u.id,
            role: u.role,
            isActive: u.isActive,
            updatedAt: u.updatedAt || new Date().toISOString(),
          }),
          { merge: mode === 'merge' }
        );
      }
    }

    // 5. Configurações de Logística
    if (ecommerce) {
      await setDoc(doc(db, 'settings', 'ecommerce'), sanitizeFirestoreData(ecommerce), { merge: true });
    }

    // 6. Ícones de Marmitas
    for (const icon of dishIcons) {
      if (!icon.id) continue;
      await setDoc(doc(db, 'dish_icons', icon.id), sanitizeFirestoreData(icon), { merge: true });
    }

    // 7. Códigos Promocionais
    for (const promo of promoCodes) {
      if (!promo.id) continue;
      await setDoc(doc(db, 'promo_codes', promo.id), sanitizeFirestoreData(promo), { merge: mode === 'merge' });
    }

    // 8. Avaliações
    for (const rev of reviews) {
      if (!rev.id) continue;
      await setDoc(doc(db, 'reviews', rev.id), sanitizeFirestoreData(rev), { merge: mode === 'merge' });
    }
  }

  // Atualização no Armazenamento Local (tanto em modo local quanto como cache em modo Firestore)
  if (mode === 'replace') {
    writeJson(LS_KEYS.menu, dishes);
    writeJson(LS_KEYS.orders, orders);
    writeLocalCustomers(customers as FrequentCustomer[]);
    if (ecommerce) writeJson(LS_KEYS.ecommerce, ecommerce);
    if (dishIcons.length > 0) writeJson(LS_KEYS.dishIcons, dishIcons);
    writeJson(LS_KEYS.promoCodes, promoCodes);
    writeJson(LS_KEYS.reviews, reviews);

    // Mesclar utilizadores preservando super_admin existente
    const currentUsers = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
    const existingSuper = currentUsers.filter(
      (u) =>
        u.role === 'super_admin' ||
        u.accessKey === SUPER_ADMIN_ACCESS_KEY ||
        u.id === 'super_admin_root'
    );
    const safeSuper = existingSuper.length > 0 ? existingSuper : [SEED_USERS[0]];
    const importedNonSuper = users.filter(
      (u) =>
        u.role !== 'super_admin' &&
        u.accessKey !== SUPER_ADMIN_ACCESS_KEY &&
        u.id !== 'super_admin_root'
    );
    writeJson(LS_KEYS.users, [...safeSuper, ...importedNonSuper]);
  } else {
    // Mode === 'merge'
    const curMenu = readJson<MarmitaDish[]>(LS_KEYS.menu, []);
    const menuMap = new Map(curMenu.map((d) => [d.id, d]));
    dishes.forEach((d) => menuMap.set(d.id, { ...(menuMap.get(d.id) || {}), ...d }));
    writeJson(LS_KEYS.menu, Array.from(menuMap.values()));

    const curOrders = readJson<MarmitaOrder[]>(LS_KEYS.orders, []);
    const orderMap = new Map(curOrders.map((o) => [o.id, o]));
    orders.forEach((o) => orderMap.set(o.id, { ...(orderMap.get(o.id) || {}), ...o }));
    writeJson(LS_KEYS.orders, Array.from(orderMap.values()));

    const curCust = readLocalCustomers();
    const custMap = new Map(curCust.map((c) => [c.id || c.phone || c.name, c]));
    (customers as FrequentCustomer[]).forEach((c) => {
      const key = c.id || c.phone || c.name;
      custMap.set(key, { ...(custMap.get(key) || {}), ...c });
    });
    writeLocalCustomers(Array.from(custMap.values()));

    const curUsers = readJson<AppUser[]>(LS_KEYS.users, SEED_USERS);
    const userMap = new Map(curUsers.map((u) => [u.id, u]));
    users.forEach((u) => {
      if (u.accessKey === SUPER_ADMIN_ACCESS_KEY || u.id === 'super_admin_root') return;
      userMap.set(u.id, { ...(userMap.get(u.id) || {}), ...u });
    });
    writeJson(LS_KEYS.users, Array.from(userMap.values()));

    if (ecommerce) {
      const curEco = readJson<EcommerceSettings>(LS_KEYS.ecommerce, DEFAULT_ECOMMERCE_SETTINGS);
      writeJson(LS_KEYS.ecommerce, { ...curEco, ...ecommerce });
    }

    if (dishIcons.length > 0) {
      const curIcons = readJson<DishIconItem[]>(LS_KEYS.dishIcons, []);
      const iconMap = new Map(curIcons.map((i) => [i.id, i]));
      dishIcons.forEach((i) => iconMap.set(i.id, { ...(iconMap.get(i.id) || {}), ...i }));
      writeJson(LS_KEYS.dishIcons, Array.from(iconMap.values()));
    }

    const curPromo = readJson<PromoCode[]>(LS_KEYS.promoCodes, []);
    const promoMap = new Map(curPromo.map((p) => [p.id, p]));
    promoCodes.forEach((p) => promoMap.set(p.id, { ...(promoMap.get(p.id) || {}), ...p }));
    writeJson(LS_KEYS.promoCodes, Array.from(promoMap.values()));

    const curRev = readJson<Review[]>(LS_KEYS.reviews, []);
    const revMap = new Map(curRev.map((r) => [r.id, r]));
    reviews.forEach((r) => revMap.set(r.id, { ...(revMap.get(r.id) || {}), ...r }));
    writeJson(LS_KEYS.reviews, Array.from(revMap.values()));
  }

  return {
    restoredCounts: {
      menu: dishes.length,
      orders: orders.length,
      users: users.length,
      customers: customers.length,
      promoCodes: promoCodes.length,
      reviews: reviews.length,
      dishIcons: dishIcons.length,
    },
  };
}

export async function downloadMarmitaBackup(
  backupOrActor?: MarmitaBackupData | AppUser | null,
  actorFallback?: AppUser | null
): Promise<MarmitaBackupData> {
  let backupData: MarmitaBackupData;
  if (backupOrActor && 'version' in backupOrActor && 'data' in backupOrActor) {
    backupData = backupOrActor;
  } else {
    const actor = (backupOrActor && 'id' in backupOrActor ? backupOrActor : actorFallback) as AppUser | null;
    backupData = await exportMarmitaBackup(actor);
  }

  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hours = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  const filename = `marmita-backup-${dateStr}-${hours}${mins}.json`;
  triggerJsonDownload(backupData, filename);
  return backupData;
}



export async function createOrderWithStockCheck(
  orderData: Omit<MarmitaOrder, 'id'>
): Promise<string> {
  if (!isFirebaseConfigured || !db) {
    const menu = readJson<MarmitaDish[]>(LS_KEYS.menu, []);
    for (const item of orderData.items) {
      const idx = menu.findIndex((d) => d.id === item.dishId);
      if (idx === -1) continue;
      const dish = menu[idx];
      const isBulkLocal =
        dish.stockTrackingType === 'bulk' ||
        dish.stockUnit === 'kg' ||
        dish.stockUnit === 'ml' || dish.stockUnit === 'g';
      if (!isBulkLocal && typeof dish.stockQuantity === 'number') {
        if (dish.stockQuantity < item.quantity) {
          throw new Error(`Stock insuficiente para "${dish.name}". Disponível: ${dish.stockQuantity}.`);
        }
        const nextStock = dish.stockQuantity - item.quantity;
        menu[idx] = { ...dish, stockQuantity: nextStock, available: nextStock > 0 };
      }
    }
    writeJson(LS_KEYS.menu, menu);
    const orders = readJson<MarmitaOrder[]>(LS_KEYS.orders, []);
    const id = `order_${Date.now()}`;
    writeJson(LS_KEYS.orders, [{ id, ...orderData }, ...orders]);
    return id;
  }

  const firestore = db;
  const orderRef = doc(collection(firestore, 'orders'));
  await runTransaction(firestore, async (tx) => {
    const dishUpdates: Array<{ ref: ReturnType<typeof doc>; nextStock: number }> = [];
    for (const item of orderData.items) {
      const dishRef = doc(firestore, 'menu', item.dishId);
      const dishSnap = await tx.get(dishRef);
      if (!dishSnap.exists()) continue;
      const dish = dishSnap.data() as MarmitaDish;
      if (typeof dish.stockQuantity === 'number') {
        if (dish.stockQuantity < item.quantity) {
          throw new Error(`Stock insuficiente para "${dish.name}". Disponível: ${dish.stockQuantity}.`);
        }
        dishUpdates.push({ ref: dishRef, nextStock: dish.stockQuantity - item.quantity });
      }
    }
    for (const upd of dishUpdates) {
      tx.update(upd.ref, { stockQuantity: upd.nextStock, available: upd.nextStock > 0 });
    }
    tx.set(orderRef, sanitizeFirestoreData(orderData));
  });
  return orderRef.id;
}

export async function cancelOrderAndRestoreStock(
  orderId: string,
  actorName: string
): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    const orders = readJson<MarmitaOrder[]>(LS_KEYS.orders, []);
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status === 'cancelado' || order.status === 'entregue') return;
    const menu = readJson<MarmitaDish[]>(LS_KEYS.menu, []);
    for (const item of order.items) {
      const idx = menu.findIndex((d) => d.id === item.dishId);
      if (idx !== -1 && typeof menu[idx].stockQuantity === 'number') {
        const nextStock = (menu[idx].stockQuantity || 0) + item.quantity;
        menu[idx] = { ...menu[idx], stockQuantity: nextStock, available: true };
      }
    }
    writeJson(LS_KEYS.menu, menu);
    writeJson(
      LS_KEYS.orders,
      orders.map((o) =>
        o.id === orderId ? { ...o, status: 'cancelado', debtAmount: 0, updatedAt: now, updatedBy: actorName } : o
      )
    );
    return;
  }

  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const orderRef = doc(firestore, 'orders', orderId);
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists()) throw new Error('Pedido não encontrado.');
    const order = orderSnap.data() as MarmitaOrder;
    if (order.status === 'cancelado') return;
    if (order.status === 'entregue') throw new Error('Não é possível cancelar um pedido já entregue.');

    for (const item of order.items) {
      const dishRef = doc(firestore, 'menu', item.dishId);
      const dishSnap = await tx.get(dishRef);
      if (!dishSnap.exists()) continue;
      const dish = dishSnap.data() as MarmitaDish;
      if (typeof dish.stockQuantity === 'number') {
        tx.update(dishRef, { stockQuantity: dish.stockQuantity + item.quantity, available: true });
      }
    }
    tx.update(orderRef, { status: 'cancelado', debtAmount: 0, updatedAt: now, updatedBy: actorName });
  });
}

export async function addOrderPayment(
  orderId: string,
  payment: { method: Exclude<PaymentMethod, 'fiado'>; amount: number; recordedBy?: string; reference?: string },
  actorName: string
): Promise<void> {
  const now = new Date().toISOString();
  const amount = Number(Number(payment.amount).toFixed(2));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('O valor do pagamento deve ser superior a 0 €.');
  }
  const entry = {
    id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    method: payment.method,
    amount,
    paidAt: now,
    recordedBy: payment.recordedBy || actorName,
    reference: payment.reference?.trim() || undefined,
  };

  if (!isFirebaseConfigured || !db) {
    const orders = readJson<MarmitaOrder[]>(LS_KEYS.orders, []);
    writeJson(
      LS_KEYS.orders,
      orders.map((o) => {
        if (o.id !== orderId) return o;
        const payments = [...(Array.isArray(o.payments) ? o.payments : []), entry];
        const paidAmount = Number(payments.reduce((acc, p) => acc + Number(p.amount || 0), 0).toFixed(2));
        const debtAmount = Number(Math.max(0, Number(o.totalAmount || 0) - paidAmount).toFixed(2));
        const isFullyPaid = debtAmount <= 0;
        return {
          ...o,
          payments,
          paidAmount,
          debtAmount,
          paymentConfirmed: isFullyPaid,
          paymentStatus: isFullyPaid ? 'paid' : 'partial',
          creditStatus: isFullyPaid && o.creditStatus && o.creditStatus !== 'none' ? 'settled' : o.creditStatus,
          paidAt: isFullyPaid ? o.paidAt || now : o.paidAt || null,
          settledAt: isFullyPaid ? now : o.settledAt || null,
          settledBy: isFullyPaid ? actorName : o.settledBy || null,
          updatedAt: now,
          updatedBy: actorName,
        };
      })
    );
    return;
  }

  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const orderRef = doc(firestore, 'orders', orderId);
    const snap = await tx.get(orderRef);
    if (!snap.exists()) throw new Error('Pedido não encontrado.');
    const order = snap.data() as MarmitaOrder;
    const payments = [...(Array.isArray(order.payments) ? order.payments : []), entry];
    const paidAmount = Number(payments.reduce((acc, p) => acc + Number(p.amount || 0), 0).toFixed(2));
    const debtAmount = Number(Math.max(0, Number(order.totalAmount || 0) - paidAmount).toFixed(2));
    const isFullyPaid = debtAmount <= 0;

    tx.update(
      orderRef,
      sanitizeFirestoreData({
        payments,
        paidAmount,
        debtAmount,
        paymentConfirmed: isFullyPaid,
        paymentStatus: isFullyPaid ? 'paid' : 'partial',
        creditStatus: isFullyPaid && order.creditStatus && order.creditStatus !== 'none' ? 'settled' : order.creditStatus,
        paidAt: isFullyPaid ? order.paidAt || now : order.paidAt || null,
        settledAt: isFullyPaid ? now : order.settledAt || null,
        settledBy: isFullyPaid ? actorName : order.settledBy || null,
        updatedAt: now,
        updatedBy: actorName,
      })
    );
  });
}

export async function assignOrUpdateCustomerAccessKey(input: {
  customerDocId: string;
  existingClientId?: string;
  name: string;
  phone: string;
  accessKey?: string;
}): Promise<{ userId: string; accessKey: string }> {
  const now = new Date().toISOString();
  const finalKey = (input.accessKey?.trim() || generateMarmitaKey()).trim();
  const hasRealClientId =
    Boolean(input.existingClientId) &&
    !input.existingClientId!.startsWith('manual_') &&
    !input.existingClientId!.startsWith('pos_');

  if (!isFirebaseConfigured || !db) {
    const users = readJson<AppUser[]>(LS_KEYS.users, []);
    const duplicate = users.find(
      (u) => u.accessKey.toLowerCase() === finalKey.toLowerCase() && u.id !== input.existingClientId
    );
    if (duplicate) throw new Error('Esta chave de acesso já está atribuída a outro utilizador.');
    const userId = hasRealClientId ? input.existingClientId! : `user_${Date.now()}`;
    const idx = users.findIndex((u) => u.id === userId);
    const payload: AppUser = {
      id: userId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      role: 'user',
      accessKey: finalKey,
      commissionRate: 0,
      isActive: true,
      createdAt: idx >= 0 ? users[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) users[idx] = payload;
    else users.push(payload);
    writeJson(LS_KEYS.users, users);
    return { userId, accessKey: finalKey };
  }

  const keySnap = await getDocs(query(collection(db, 'users'), where('accessKey', '==', finalKey)));
  const conflict = keySnap.docs.find((d) => d.id !== input.existingClientId);
  if (conflict) throw new Error('Esta chave de acesso já está atribuída a outro utilizador.');

  const userId = hasRealClientId ? input.existingClientId! : `user_${Date.now()}`;
  const userRef = doc(db, 'users', userId);
  const userSnap = await getDoc(userRef);
  const userData: Partial<AppUser> = {
    name: input.name.trim(),
    phone: input.phone.trim(),
    role: 'user',
    accessKey: finalKey,
    commissionRate: 0,
    isActive: true,
    updatedAt: now,
  };
  if (!userSnap.exists()) {
    userData.createdAt = now;
    await setDoc(userRef, sanitizeFirestoreData(userData));
  } else {
    await updateDoc(userRef, sanitizeFirestoreData(userData));
  }
  await setDoc(
    doc(db, 'customers', input.customerDocId),
    sanitizeFirestoreData({ clientId: userId, updatedAt: now }),
    { merge: true }
  );
  return { userId, accessKey: finalKey };
}

export async function updateDishStock(
  dishId: string,
  nextStock: number | null,
  available?: boolean
): Promise<void> {
  const sanitized =
    nextStock === null ? undefined : Math.max(0, Math.floor(Number(nextStock) || 0));

  if (!isFirebaseConfigured || !db) {
    const dishes = readJson<MarmitaDish[]>(LS_KEYS.menu, []);
    const updated = dishes.map((d) =>
      d.id === dishId
        ? {
            ...d,
            stockQuantity: sanitized,
            available:
              typeof available === 'boolean'
                ? available
                : sanitized === undefined
                  ? d.available
                  : sanitized > 0,
          }
        : d
    );
    writeJson(LS_KEYS.menu, updated);
    return;
  }

  const payload: { stockQuantity: number | null; available: boolean } = {
    stockQuantity: sanitized === undefined ? null : sanitized,
    available:
      typeof available === 'boolean'
        ? available
        : sanitized === undefined
          ? true
          : sanitized > 0,
  };

  await updateDoc(doc(db, 'menu', dishId), payload);
}

export async function updateDishRawStock(
  dishId: string,
  nextRawStock: number | null,
  rawUnit: 'un' | 'kg' | 'ml' | 'g',
  integerOnly?: boolean,
  packOptions?: { packSize?: number | null; packMode?: 'packs_floor' | 'packs_exact' | 'manual'; remainderBase?: number }
): Promise<void> {
  const sanitized =
    nextRawStock === null ? undefined : Math.max(0, Number(nextRawStock) || 0);

  if (!isFirebaseConfigured || !db) {
    const dishes = readJson<MarmitaDish[]>(LS_KEYS.menu, []);
    const updated = dishes.map((d) =>
      d.id === dishId
        ? {
            ...d,
            rawMaterialQuantity: sanitized,
            rawMaterialUnit: rawUnit,
            ...(typeof integerOnly === 'boolean' ? { rawMaterialIntegerOnly: integerOnly } : {}),
            ...(packOptions?.packSize !== undefined ? { rawPackSize: packOptions.packSize ?? undefined } : {}),
            ...(packOptions?.packMode ? { rawPackMode: packOptions.packMode } : {}),
            ...(packOptions?.remainderBase !== undefined ? { rawRemainderBase: packOptions.remainderBase } : {}),
          }
        : d
    );
    writeJson(LS_KEYS.menu, updated);
    return;
  }

  const ref = doc(db, 'menu', dishId);
  await updateDoc(ref, {
    rawMaterialQuantity: sanitized === undefined ? deleteField() : sanitized,
    rawMaterialUnit: rawUnit,
    ...(typeof integerOnly === 'boolean' ? { rawMaterialIntegerOnly: integerOnly } : {}),
    ...(packOptions?.packSize !== undefined
      ? { rawPackSize: packOptions.packSize === null ? deleteField() : packOptions.packSize }
      : {}),
    ...(packOptions?.packMode ? { rawPackMode: packOptions.packMode } : {}),
    ...(packOptions?.remainderBase !== undefined ? { rawRemainderBase: packOptions.remainderBase } : {}),
  });
}


export async function syncCustomerAccessKey(params: {
  accessKey: string;
  customerId: string;
  name: string;
  phone?: string;
}): Promise<void> {
  const cleanKey = params.accessKey.trim().toUpperCase();
  if (!cleanKey || !isFirebaseConfigured || !db) return;

  const customerUserId = `customer_${params.customerId.trim()}`;

  // Mantém access_keys estritamente alinhado com isValidAccessKeyDoc(data)
  await setDoc(
    doc(db, 'access_keys', cleanKey),
    {
      userId: customerUserId,
      role: 'user',
      isActive: true,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}


export interface CustomerDeliverySummary {
  address?: string;
  postalCode?: string;
  city?: string;
}

export async function getOwnCustomerDeliveryInfo(
  user: Pick<AppUser, 'accessKey' | 'phone'> & { id?: string; name?: string }
): Promise<CustomerDeliverySummary | null> {
  const normPhone = (v?: string) => String(v || '').replace(/\D+/g, '');
  const normText = (v?: string) =>
    String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  const userKey = String(user.accessKey || '').trim().toUpperCase();
  const userPhoneNorm = normPhone(user.phone);
  const userPhoneTail = userPhoneNorm.slice(-9);
  const userNameNorm = normText(user.name);
  const userIdNorm = String(user.id || '').trim();

  const pickStr = (obj: Record<string, unknown>, keys: string[]) => {
    for (const k of keys) {
      const val = obj[k];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
    return undefined;
  };

  const extractDelivery = (raw: Record<string, unknown>): CustomerDeliverySummary => {
    const nested = (
      typeof raw.delivery === 'object' && raw.delivery !== null
        ? raw.delivery
        : typeof raw.addressInfo === 'object' && raw.addressInfo !== null
          ? raw.addressInfo
          : {}
    ) as Record<string, unknown>;
    return {
      address:
        pickStr(raw, ['address', 'lastAddress', 'morada', 'deliveryAddress', 'street', 'streetAddress']) ??
        pickStr(nested, ['address', 'morada', 'street', 'line1']),
      postalCode:
        pickStr(raw, ['postalCode', 'lastPostalCode', 'postal_code', 'codigoPostal', 'zipCode', 'zip']) ??
        pickStr(nested, ['postalCode', 'postal_code', 'codigoPostal', 'zipCode', 'zip']),
      city:
        pickStr(raw, ['city', 'lastCity', 'localidade', 'deliveryCity', 'locality', 'town']) ??
        pickStr(nested, ['city', 'localidade', 'locality', 'town']),
    };
  };

  const matchRecord = (docId: string, data: Record<string, unknown>) => {
    const rawKey = data.accessKey ?? data.customerAccessKey ?? data.key ?? '';
    const docKey = String(rawKey).trim().toUpperCase();
    if (userKey && docKey && docKey === userKey) return true;

    const docIdClean = String(docId || '').trim();
    const docUserId = String(data.userId ?? data.clientId ?? data.customerId ?? '').trim();
    if (userIdNorm && ((docIdClean && docIdClean === userIdNorm) || (docUserId && docUserId === userIdNorm))) {
      return true;
    }

    const rawPhone = data.phone ?? data.customerPhone ?? data.mobile ?? '';
    const docPhone = normPhone(String(rawPhone));
    if (
      userPhoneNorm &&
      docPhone &&
      (docPhone === userPhoneNorm ||
        (userPhoneTail.length >= 9 && docPhone.endsWith(userPhoneTail)))
    ) {
      return true;
    }

    const docName = normText(String(data.name ?? data.fullName ?? ''));
    if (userNameNorm && docName && docName === userNameNorm && !docKey && !docPhone) {
      return true;
    }

    return false;
  };

  if (isFirebaseConfigured && db) {
    try {
      const custSnap = await getDocs(collection(db, 'customers'));
      for (const d of custSnap.docs) {
        if (matchRecord(d.id, d.data() as Record<string, unknown>)) {
          const summary = extractDelivery(d.data() as Record<string, unknown>);
          if (summary.address || summary.postalCode || summary.city) return summary;
        }
      }

      try {
        const ordersSnap = await getDocs(collection(db, 'orders'));
        for (const d of ordersSnap.docs) {
          const o = d.data() as Record<string, unknown>;
          const oUserId = String(o.userId ?? o.clientId ?? o.customerId ?? '').trim();
          const oKey = String(o.customerAccessKey ?? o.accessKey ?? '').trim().toUpperCase();
          const oPhone = normPhone(String(o.customerPhone ?? o.phone ?? ''));
          const oName = normText(String(o.customerName ?? o.clientName ?? o.name ?? ''));
          const matches =
            (userIdNorm && oUserId && oUserId === userIdNorm) ||
            (userKey && oKey && oKey === userKey) ||
            (userPhoneTail.length >= 9 && oPhone.endsWith(userPhoneTail)) ||
            Boolean(userNameNorm && oName && oName === userNameNorm);
          if (matches) {
            const summary = extractDelivery(o);
            if (summary.address || summary.postalCode || summary.city) return summary;
          }
        }
      } catch (orderErr) {
        console.warn('[getOwnCustomerDeliveryInfo] Fallback em orders falhou:', orderErr);
      }

      return null;
    } catch (err) {
      console.warn('[getOwnCustomerDeliveryInfo] Falha ao ler customers:', err);
      return null;
    }
  }

  return null;
}

export async function linkManualOrdersByPhone(_params: {
  phone: string;
  userId?: string;
  targetClientId?: string;
  accessKey?: string;
  actorId?: string;
}): Promise<{ matched: number; migrated: number; orderCodes: string[] }> {
  return { matched: 0, migrated: 0, orderCodes: [] };
}
