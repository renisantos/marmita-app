import type { OrderStatus, UserRole } from '../types';

export function formatEur(value: number): string {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateTimePt(isoString: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function generateMarmitaKey(): string {
  const digits = Math.floor(10000 + Math.random() * 90000);
  return `Marmita${digits}`;
}

export function isValidAccessKeyFormat(key: string): boolean {
  const clean = key.trim();
  return (
    clean === 'Admin781182' ||
    /^Marmita\d{5}$/i.test(clean) ||
    /^MRT-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(clean)
  );
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  controller: 'Controller',
  staff: 'Staff',
  kitchen: 'Cozinha',
  courier: 'Estafeta',
  seller: 'Vendedor',
  user: 'Cliente',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  super_admin: 'App Dev & Administrador Global',
  admin: 'Gestor Global de Vendas',
  controller: 'Vendedor / Responsável de Carteira',
  staff: 'Staff / Apoio',
  kitchen: 'Equipa de Cozinha',
  courier: 'Estafeta / Entregas',
  seller: 'Parceiro / Vendedor',
  user: 'Cliente Final',
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  recebido: {
    label: 'Recebido',
    badgeClass: 'bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 border-amber-200 dark:border-amber-800',
    dotClass: 'bg-amber-500',
  },
  em_preparacao: {
    label: 'Em Preparação',
    badgeClass: 'bg-sky-50 dark:bg-sky-900/30 text-sky-800 dark:text-sky-400 border-sky-200 dark:border-sky-800',
    dotClass: 'bg-sky-500',
  },
  pronto: {
    label: 'Pronto / A Caminho',
    badgeClass: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
    dotClass: 'bg-indigo-500',
  },
  entregue: {
    label: 'Entregue',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
    dotClass: 'bg-emerald-500',
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass: 'bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-400 border-rose-200 dark:border-rose-800',
    dotClass: 'bg-rose-500',
  },
};


export function normalizeDeliveryZone(zone?: string | null): string {
  if (!zone) return '';
  const trimmed = zone.trim();
  if (/^takeaway/i.test(trimmed)) return trimmed;
  // Limpa prefixos repetidos como ZZona, Zona Zona, Z1, etc.
  const clean = trimmed.replace(/^(?:Z(?:ona)?\s*)+/i, '').trim();
  return clean ? `Zona ${clean}` : trimmed;
}

export function formatPaymentMethodLabel(method: string): string {
  switch (method) {
    case 'fiado':
      return 'Crédito ("Fiado")';
    case 'mbway':
      return 'MB WAY';
    case 'multibanco':
      return 'Multibanco';
    case 'cartao':
      return 'Cartão';
    case 'numerario':
      return 'Numerário';
    default:
      return method;
  }
}

export function isCreditOverdue(dueDate?: string | null, paymentConfirmed?: boolean): boolean {
  if (paymentConfirmed || !dueDate) return false;
  // Considera o final do dia da data de vencimento
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  due.setHours(23, 59, 59, 999);
  return new Date().getTime() > due.getTime();
}
