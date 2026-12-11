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
    const phone = order.clientPhone.replace(/\\D/g, '');
    if (!db) return;
    const customerRef = doc(db, 'customers', phone);
    const existing = await getDocs(query(collection(db, 'customers'), where('phone', '==', phone)));
    
    let currentCount = 1;
    let currentSpent = order.totalAmount || 0;
    
    if (!existing.empty) {
      const data = existing.docs[0].data() as FrequentCustomer;
      currentCount = (data.ordersCount || 0) + 1;
      currentSpent = (data.totalSpent || 0) + (order.totalAmount || 0);
    }
    
    const customerData: FrequentCustomer = {
      name: order.clientName,
      phone: phone,
      ordersCount: currentCount,
      totalSpent: currentSpent,
      lastOrderAt: Timestamp.now(),
      lastAddress: order.address || '',
      lastPostalCode: order.deliveryPostalCode || '',
      lastCity: order.deliveryLocality || ''
    };
    
    await setDoc(customerRef, customerData, { merge: true });
  } catch (err) {
    console.error('Error saving frequent customer', err);
  }
};
