import { MarmitaOrder } from '../types';
import { isOrderOpenCredit } from './format';

export interface OrderDateGroup {
  dateKey: string;
  label: string;
  orders: MarmitaOrder[];
  totalAmount: number;
  openCreditAmount: number;
  pendingCount: number;
}

function toLocalDateKey(isoOrDate?: string): string {
  if (!isoOrDate) return 'sem-data';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return 'sem-data';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateLabel(dateKey: string): string {
  if (dateKey === 'sem-data') return 'Sem data';
  const now = new Date();
  const todayKey = toLocalDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday.toISOString());

  if (dateKey === todayKey) return 'Hoje';
  if (dateKey === yesterdayKey) return 'Ontem';

  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function groupOrdersByDate(
  orders: MarmitaOrder[],
  dateField: 'createdAt' | 'deliveryDate' = 'createdAt'
): OrderDateGroup[] {
  const map = new Map<string, MarmitaOrder[]>();

  for (const order of orders) {
    const raw =
      dateField === 'deliveryDate'
        ? (order as MarmitaOrder & { deliveryDate?: string }).deliveryDate || order.createdAt
        : order.createdAt;
    const key = toLocalDateKey(raw);
    const list = map.get(key) || [];
    list.push(order);
    map.set(key, list);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dateKey, groupOrders]) => {
      const sorted = [...groupOrders].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      const totalAmount = sorted.reduce((acc, o) => acc + Number(o.totalAmount || 0), 0);
      const openCreditAmount = sorted
        .filter((o) => isOrderOpenCredit(o))
        .reduce((acc, o) => acc + Number(o.debtAmount ?? o.totalAmount ?? 0), 0);
      const pendingCount = sorted.filter(
        (o) => o.status !== 'entregue' && o.status !== 'cancelado'
      ).length;

      return {
        dateKey,
        label: formatDateLabel(dateKey),
        orders: sorted,
        totalAmount,
        openCreditAmount,
        pendingCount,
      };
    });
}
