import { collection, doc, getDoc, getDocs, onSnapshot, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import type { MarmitaOrder } from '../types';
import { sanitizeFirestoreData as sanitizePayload } from './firestoreSanitize';
import { getOrderOpenAmount, isCreditOverdue, isOrderOpenCredit } from './format';

export interface FrequentCustomer {
  id?: string;
  clientId?: string;
  name: string;
  phone: string;
  ordersCount: number;
  totalSpent: number;
  openCreditAmount?: number;
  openCreditOrdersCount?: number;
  overdueCreditAmount?: number;
  overdueCreditOrdersCount?: number;
  hasOpenCredit?: boolean;
  lastOrderAt: Timestamp | string | null;
  lastCreditAt?: Timestamp | string | null;
  lastAddress?: string;
  lastPostalCode?: string;
  lastCity?: string;
  notes?: string;
  updatedAt?: string;
}

const LOCAL_CUSTOMERS_KEY = 'marmita_app_customers_v1';
const LOCAL_CUSTOMERS_EVENT = 'marmita-customers-updated';

function emitLocalCustomersUpdate(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_CUSTOMERS_EVENT));
  }
}

function readLocalCustomers(): FrequentCustomer[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_CUSTOMERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FrequentCustomer[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCustomers(customers: FrequentCustomer[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_CUSTOMERS_KEY, JSON.stringify(customers));
    emitLocalCustomersUpdate();
  } catch {
    // ignore storage errors
  }
}

export function normalizeCustomerPhone(phone?: string | null): string {
  return String(phone || '').replace(/\D/g, '');
}

export function buildCustomerDocId(input: {
  phone?: string | null;
  clientId?: string | null;
  name?: string | null;
}): string {
  const cleanPhone = normalizeCustomerPhone(input.phone);
  if (cleanPhone) return cleanPhone;

  const cleanClientId = String(input.clientId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  if (cleanClientId && !cleanClientId.startsWith('manual_') && !cleanClientId.startsWith('pos_')) {
    return `client_${cleanClientId}`;
  }

  const slugName = String(input.name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return slugName ? `name_${slugName}` : '';
}

function toTimestampMillis(val?: Timestamp | string | null): number {
  if (!val) return 0;
  if (typeof val === 'string') {
    const ms = new Date(val).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof val === 'object' && typeof val.toMillis === 'function') {
    return val.toMillis();
  }
  return 0;
}

/**
 * Upserts a customer document into `customers` (sanitized with `sanitizeFirestoreData`)
 * whenever an order is created, edited, or placed on credit ("fiado"), even when
 * the order only has clientName / clientId without a phone number.
 */
export async function upsertFrequentCustomerFromOrder(
  order: Partial<MarmitaOrder>,
  options?: { incrementStats?: boolean }
): Promise<void> {
  const cleanName = String(order.clientName || '').trim();
  if (!cleanName) return;

  const docId = buildCustomerDocId({
    phone: order.clientPhone,
    clientId: order.clientId,
    name: cleanName,
  });
  if (!docId) return;

  const cleanPhone = normalizeCustomerPhone(order.clientPhone);
  const incrementStats = options?.incrementStats ?? true;
  const nowIso = new Date().toISOString();
  const isCredit =
    order.paymentMethod === 'fiado' ||
    order.creditStatus === 'approved' ||
    order.creditStatus === 'pending_approval';
  const orderAmount = Number(order.totalAmount || 0);

  if (db) {
    try {
      const customerRef = doc(db, 'customers', docId);
      const existingSnap = await getDoc(customerRef).catch(() => null);
      const existingData = existingSnap && existingSnap.exists()
        ? (existingSnap.data() as FrequentCustomer)
        : null;

      const nextCount = existingData
        ? (existingData.ordersCount || 0) + (incrementStats ? 1 : 0)
        : 1;
      const nextSpent = existingData
        ? Number(((existingData.totalSpent || 0) + (incrementStats ? orderAmount : 0)).toFixed(2))
        : Number(orderAmount.toFixed(2));

      const payload = sanitizePayload({
        name: cleanName,
        phone: cleanPhone || existingData?.phone || '',
        clientId: order.clientId || existingData?.clientId || '',
        ordersCount: Math.max(1, nextCount),
        totalSpent: Math.max(0, nextSpent),
        hasOpenCredit: isCredit && !order.paymentConfirmed ? true : Boolean(existingData?.hasOpenCredit),
        lastOrderAt: Timestamp.now(),
        lastCreditAt: isCredit ? Timestamp.now() : (existingData?.lastCreditAt ?? null),
        lastAddress: (order.address || existingData?.lastAddress || '').trim(),
        lastPostalCode: (order.deliveryPostalCode || existingData?.lastPostalCode || '').trim(),
        lastCity: (order.deliveryLocality || existingData?.lastCity || '').trim(),
        notes: existingData?.notes || '',
        updatedAt: nowIso,
      });

      await setDoc(customerRef, payload, { merge: true });
      return;
    } catch (err) {
      console.warn('[frequentCustomers] Aviso ao sincronizar cliente frequente no Firestore:', err);
    }
  }

  // Fallback local
  const current = readLocalCustomers();
  const idx = current.findIndex((c) => (c.id || buildCustomerDocId(c)) === docId);
  const prev = idx >= 0 ? current[idx] : null;
  const localRecord: FrequentCustomer = sanitizePayload({
    id: docId,
    clientId: order.clientId || prev?.clientId || '',
    name: cleanName,
    phone: cleanPhone || prev?.phone || '',
    ordersCount: prev ? (prev.ordersCount || 0) + (incrementStats ? 1 : 0) : 1,
    totalSpent: prev
      ? Number(((prev.totalSpent || 0) + (incrementStats ? orderAmount : 0)).toFixed(2))
      : Number(orderAmount.toFixed(2)),
    hasOpenCredit: isCredit && !order.paymentConfirmed ? true : Boolean(prev?.hasOpenCredit),
    lastOrderAt: nowIso,
    lastCreditAt: isCredit ? nowIso : (prev?.lastCreditAt ?? null),
    lastAddress: (order.address || prev?.lastAddress || '').trim(),
    lastPostalCode: (order.deliveryPostalCode || prev?.lastPostalCode || '').trim(),
    lastCity: (order.deliveryLocality || prev?.lastCity || '').trim(),
    notes: prev?.notes || '',
    updatedAt: nowIso,
  });

  if (idx >= 0) {
    const next = [...current];
    next[idx] = localRecord;
    writeLocalCustomers(next);
  } else {
    writeLocalCustomers([localRecord, ...current]);
  }
}

// Retrocompatibilidade com chamadas existentes a sanitizeFirestoreData em CartPage / NewManualOrderModal
export const sanitizeFirestoreData = upsertFrequentCustomerFromOrder;

/**
 * Subscribes in real time to `customers` in Firestore (or localStorage fallback).
 */
export function subscribeFrequentCustomersDocs(
  onChange: (customers: FrequentCustomer[]) => void
): () => void {
  if (db) {
    return onSnapshot(
      collection(db, 'customers'),
      (snap) => {
        const list: FrequentCustomer[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<FrequentCustomer, 'id'>) });
        });
        onChange(list);
      },
      () => {
        onChange(readLocalCustomers());
      }
    );
  }

  const emit = () => onChange(readLocalCustomers());
  emit();
  if (typeof window !== 'undefined') {
    window.addEventListener(LOCAL_CUSTOMERS_EVENT, emit);
    return () => window.removeEventListener(LOCAL_CUSTOMERS_EVENT, emit);
  }
  return () => undefined;
}

/**
 * Combines `customers` documents and real-time `orders` synchronously, computing:
 * - total orders count and total spent across non-cancelled orders
 * - real-time open credit ("fiado") balance and open credit order count
 * - overdue credit amount and count
 * - automatic inclusion of any customer with an order or open credit ("fiado")
 */
export function buildAggregatedFrequentCustomers(
  customerDocs: FrequentCustomer[],
  orders: MarmitaOrder[]
): FrequentCustomer[] {
  interface MutableEntry {
    doc: FrequentCustomer;
    computedOrdersCount: number;
    computedTotalSpent: number;
    openCreditAmount: number;
    openCreditOrdersCount: number;
    overdueCreditAmount: number;
    overdueCreditOrdersCount: number;
    latestOrderMs: number;
  }

  const byKey = new Map<string, MutableEntry>();
  const keyAliases = new Map<string, string>();

  const registerAliases = (canonicalKey: string, phone?: string, clientId?: string, name?: string) => {
    keyAliases.set(canonicalKey, canonicalKey);
    const cleanPhone = normalizeCustomerPhone(phone);
    if (cleanPhone) keyAliases.set(`phone:${cleanPhone}`, canonicalKey);
    const cleanCid = String(clientId || '').trim();
    if (cleanCid && !cleanCid.startsWith('manual_') && !cleanCid.startsWith('pos_')) {
      keyAliases.set(`cid:${cleanCid}`, canonicalKey);
    }
    const cleanName = String(name || '').trim().toLowerCase();
    if (cleanName) {
      keyAliases.set(`name:${cleanName}`, canonicalKey);
    }
  };

  const resolveExistingKey = (phone?: string, clientId?: string, name?: string): string | null => {
    const cleanPhone = normalizeCustomerPhone(phone);
    if (cleanPhone && keyAliases.has(`phone:${cleanPhone}`)) {
      return keyAliases.get(`phone:${cleanPhone}`) || null;
    }
    const cleanCid = String(clientId || '').trim();
    if (cleanCid && keyAliases.has(`cid:${cleanCid}`)) {
      return keyAliases.get(`cid:${cleanCid}`) || null;
    }
    const cleanName = String(name || '').trim().toLowerCase();
    if (!cleanPhone && cleanName && keyAliases.has(`name:${cleanName}`)) {
      return keyAliases.get(`name:${cleanName}`) || null;
    }
    if (cleanPhone && cleanName && keyAliases.has(`name:${cleanName}`)) {
      // Merge unphoned customer entry with phoned order of the exact same name
      const existingByNameKey = keyAliases.get(`name:${cleanName}`)!;
      const existingEntry = byKey.get(existingByNameKey);
      if (existingEntry && !normalizeCustomerPhone(existingEntry.doc.phone)) {
        return existingByNameKey;
      }
    }
    return null;
  };

  for (const raw of customerDocs) {
    const key =
      raw.id ||
      buildCustomerDocId({ phone: raw.phone, clientId: raw.clientId, name: raw.name });
    if (!key || !raw.name) continue;
    byKey.set(key, {
      doc: { ...raw, id: raw.id || key },
      computedOrdersCount: 0,
      computedTotalSpent: 0,
      openCreditAmount: 0,
      openCreditOrdersCount: 0,
      overdueCreditAmount: 0,
      overdueCreditOrdersCount: 0,
      latestOrderMs: toTimestampMillis(raw.lastOrderAt),
    });
    registerAliases(key, raw.phone, raw.clientId, raw.name);
  }

  for (const order of orders) {
    if (!order.clientName || order.status === 'cancelado') continue;

    let targetKey = resolveExistingKey(order.clientPhone, order.clientId, order.clientName);
    if (!targetKey) {
      targetKey = buildCustomerDocId({
        phone: order.clientPhone,
        clientId: order.clientId,
        name: order.clientName,
      });
      if (!targetKey) continue;
      byKey.set(targetKey, {
        doc: {
          id: targetKey,
          clientId: order.clientId,
          name: order.clientName.trim(),
          phone: normalizeCustomerPhone(order.clientPhone) || (order.clientPhone || '').trim(),
          ordersCount: 0,
          totalSpent: 0,
          lastOrderAt: order.createdAt || null,
          lastAddress: order.address || '',
          lastPostalCode: order.deliveryPostalCode || '',
          lastCity: order.deliveryLocality || '',
          notes: '',
        },
        computedOrdersCount: 0,
        computedTotalSpent: 0,
        openCreditAmount: 0,
        openCreditOrdersCount: 0,
        overdueCreditAmount: 0,
        overdueCreditOrdersCount: 0,
        latestOrderMs: 0,
      });
    }

    const entry = byKey.get(targetKey);
    if (!entry) continue;

    registerAliases(targetKey, order.clientPhone || entry.doc.phone, order.clientId || entry.doc.clientId, order.clientName || entry.doc.name);

    entry.computedOrdersCount += 1;
    entry.computedTotalSpent = Number((entry.computedTotalSpent + Number(order.totalAmount || 0)).toFixed(2));

    if (!entry.doc.phone && order.clientPhone) {
      entry.doc.phone = normalizeCustomerPhone(order.clientPhone) || order.clientPhone.trim();
    }
    const orderMs = new Date(order.createdAt || 0).getTime();
    if (!Number.isNaN(orderMs) && orderMs >= entry.latestOrderMs) {
      entry.latestOrderMs = orderMs;
      if (order.address) entry.doc.lastAddress = order.address;
      if (order.deliveryPostalCode) entry.doc.lastPostalCode = order.deliveryPostalCode;
      if (order.deliveryLocality) entry.doc.lastCity = order.deliveryLocality;
      entry.doc.lastOrderAt = order.createdAt;
    } else {
      if (!entry.doc.lastAddress && order.address) entry.doc.lastAddress = order.address;
      if (!entry.doc.lastPostalCode && order.deliveryPostalCode) entry.doc.lastPostalCode = order.deliveryPostalCode;
      if (!entry.doc.lastCity && order.deliveryLocality) entry.doc.lastCity = order.deliveryLocality;
    }

    // Somatório em tempo real do saldo em aberto a crédito ("fiado") ainda não liquidado
    if (isOrderOpenCredit(order)) {
      const openVal = getOrderOpenAmount(order);
      if (openVal > 0) {
        entry.openCreditAmount = Number((entry.openCreditAmount + openVal).toFixed(2));
        entry.openCreditOrdersCount += 1;
        if (isCreditOverdue(order.creditDueDate, false)) {
          entry.overdueCreditAmount = Number((entry.overdueCreditAmount + openVal).toFixed(2));
          entry.overdueCreditOrdersCount += 1;
        }
      }
    }
  }

  return Array.from(byKey.values())
    .map((entry) => {
      const ordersCount =
        entry.computedOrdersCount > 0
          ? entry.computedOrdersCount
          : Number(entry.doc.ordersCount || 0);
      const totalSpent =
        entry.computedOrdersCount > 0
          ? entry.computedTotalSpent
          : Number(entry.doc.totalSpent || 0);

      return {
        ...entry.doc,
        ordersCount,
        totalSpent,
        openCreditAmount: entry.openCreditAmount,
        openCreditOrdersCount: entry.openCreditOrdersCount,
        overdueCreditAmount: entry.overdueCreditAmount,
        overdueCreditOrdersCount: entry.overdueCreditOrdersCount,
        hasOpenCredit: entry.openCreditAmount > 0,
      };
    })
    .sort((a, b) => {
      // Clientes com saldo fiado em aberto primeiro para visibilidade operacional imediata, depois por nº de pedidos
      const aOpen = a.openCreditAmount || 0;
      const bOpen = b.openCreditAmount || 0;
      if (bOpen !== aOpen) return bOpen - aOpen;
      return (b.ordersCount || 0) - (a.ordersCount || 0);
    });
}

export const aggregateFrequentCustomers = async (orders: MarmitaOrder[]): Promise<FrequentCustomer[]> => {
  const customerDocs: FrequentCustomer[] = [];
  if (db) {
    try {
      const snap = await getDocs(collection(db, 'customers'));
      snap.forEach((d) => {
        customerDocs.push({ id: d.id, ...(d.data() as Omit<FrequentCustomer, 'id'>) });
      });
    } catch {
      customerDocs.push(...readLocalCustomers());
    }
  } else {
    customerDocs.push(...readLocalCustomers());
  }

  return buildAggregatedFrequentCustomers(customerDocs, orders);
};
