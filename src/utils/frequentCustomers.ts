import { collection, query, where, getDocs, setDoc, doc, Timestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { MarmitaOrder } from '../types';

export interface FrequentCustomer {
  id?: string;
  name: string;
  phone: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: Timestamp | null;
  lastAddress?: string;
  lastPostalCode?: string;
  lastCity?: string;
  notes?: string;
}

export const sanitizeFirestoreData = async (order: Partial<MarmitaOrder>) => {
  if (!order.clientPhone || !order.clientName) return;
  
  try {
    const rawPhone = order.clientPhone.replace(/\D/g, '');
    if (!rawPhone || !db) return;
    const customerRef = doc(db, 'customers', rawPhone);
    const existing = await getDocs(query(collection(db, 'customers'), where('phone', '==', rawPhone)));
    
    let currentCount = 1;
    let currentSpent = order.totalAmount || 0;
    let existingNotes = '';
    
    if (!existing.empty) {
      const data = existing.docs[0].data() as FrequentCustomer;
      currentCount = (data.ordersCount || 0) + 1;
      currentSpent = (data.totalSpent || 0) + (order.totalAmount || 0);
      existingNotes = data.notes || '';
    }
    
    const customerData: FrequentCustomer = {
      name: order.clientName,
      phone: rawPhone,
      ordersCount: currentCount,
      totalSpent: currentSpent,
      lastOrderAt: Timestamp.now(),
      lastAddress: order.address || '',
      lastPostalCode: order.deliveryPostalCode || '',
      lastCity: order.deliveryLocality || '',
      notes: existingNotes,
    };
    
    await setDoc(customerRef, customerData, { merge: true });
  } catch (err) {
    console.error('Error saving frequent customer', err);
  }
};

export const aggregateFrequentCustomers = async (orders: MarmitaOrder[]): Promise<FrequentCustomer[]> => {
  const map = new Map<string, FrequentCustomer>();

  // 1. Fetch existing customers from Firestore
  if (db) {
    try {
      const snap = await getDocs(collection(db, 'customers'));
      snap.forEach((d) => {
        const data = d.data() as FrequentCustomer;
        const phoneKey = (data.phone || '').replace(/\D/g, '') || d.id;
        if (phoneKey) {
          map.set(phoneKey, { id: d.id, ...data });
        }
      });
    } catch {
      // fallback
    }
  }

  // 2. Supplement and aggregate from orders
  orders.forEach((o) => {
    if (!o.clientName) return;
    const rawPhone = (o.clientPhone || '').replace(/\D/g, '') || o.clientName.trim().toLowerCase();
    if (!rawPhone) return;

    const existing = map.get(rawPhone);
    if (existing) {
      // If customer came from customers collection, keep its verified attributes and increment if needed
      if (!existing.lastAddress && o.address) existing.lastAddress = o.address;
      if (!existing.lastPostalCode && o.deliveryPostalCode) existing.lastPostalCode = o.deliveryPostalCode;
      if (!existing.lastCity && o.deliveryLocality) existing.lastCity = o.deliveryLocality;
    } else {
      map.set(rawPhone, {
        id: rawPhone,
        name: o.clientName,
        phone: o.clientPhone || '',
        ordersCount: 1,
        totalSpent: o.totalAmount || 0,
        lastOrderAt: Timestamp.fromDate(new Date(o.createdAt || Date.now())),
        lastAddress: o.address || '',
        lastPostalCode: o.deliveryPostalCode || '',
        lastCity: o.deliveryLocality || '',
        notes: '',
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => b.ordersCount - a.ordersCount);
};
