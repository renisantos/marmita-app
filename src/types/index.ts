export type UserRole = 'super_admin' | 'admin' | 'controller' | 'staff' | 'kitchen' | 'courier' | 'seller' | 'user';

export type OrderStatus = 'recebido' | 'em_preparacao' | 'pronto' | 'entregue' | 'cancelado';
export type DeliveryMode = 'delivery' | 'takeaway';
export type PaymentMethod = 'mbway' | 'multibanco' | 'cartao' | 'numerario' | 'fiado';

export type CreditStatus = 'none' | 'pending_approval' | 'approved' | 'rejected' | 'settled';
export type PaymentStatus = 'pending' | 'partial' | 'paid';

export interface OrderPaymentEntry {
  id: string;
  method: Exclude<PaymentMethod, 'fiado'>;
  amount: number;
  paidAt: string;
  recordedBy: string;
  reference?: string;
}

export interface AppUser {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  accessKey: string;
  commissionRate: number;
  isActive: boolean;
  authUid?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MarmitaDish {
  id: string;
  name: string;
  description: string;
  price: number;
  calories?: number | null;
  proteinGrams?: number | null;
  allergens?: string;
  iconUrl: string;
  category?: string;
  available: boolean;
  stockQuantity?: number;
  stockTrackingType?: 'prepared' | 'bulk';
  stockUnit?: 'un' | 'kg' | 'ml' | 'g';
  rawMaterialQuantity?: number;
  rawMaterialUnit?: 'kg' | 'ml' | 'g';
  rawMaterialIntegerOnly?: boolean;
  rawPackSize?: number;
  rawPackMode?: 'packs_floor' | 'packs_exact' | 'manual';
  rawRemainderBase?: number;
  minStockQuantity?: number;
  minRawMaterialQuantity?: number;
  sortOrder: number;
}

export interface CartItem {
  dishId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  iconUrl: string;
  observations?: string;
}

export interface DraftState {
  userId: string;
  items: CartItem[];
  menuItems?: CartItem[];
  selectedClientId?: string;
  notes?: string;
  updatedAt: string;
}

export interface OrderItem {
  dishId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  iconUrl?: string;
  observations?: string;
}

export interface MarmitaOrder {
  id: string;
  orderCode: string;
  clientId: string;
  clientName: string;
  clientPhone?: string;
  controllerId: string | null;
  controllerName: string | null;
  assignedControllerId?: string | null;
  assignedControllerName?: string | null;
  assignedAt?: string | null;
  assignedBy?: string | null;
  lastEditedBy?: string | null;
  lastEditedAt?: string | null;
  updatedBy?: string | null;
  controllerCommissionRate: number;
  commissionAmount: number;
  items: OrderItem[];
  subtotalAmount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  debtAmount: number;
  paidAmount: number;
  status: OrderStatus;
  notes?: string;
  
  deliveryMode: DeliveryMode;
  address?: string;
  timeWindow?: string;
  promoCode?: string;
  paymentMethod: PaymentMethod;
  nif?: string;
  paymentConfirmed: boolean;
  paymentStatus?: PaymentStatus;
  isPaid?: boolean;
  settledAt?: string | null;
  settledBy?: string | null;

  // Campos de Entrega Dinâmica por Zona (Partida: Santo Amaro, Oeiras)
  deliveryZone?: string;
  estimatedDistanceKm?: number;
  deliveryPostalCode?: string;
  deliveryLocality?: string;
  isNightRate?: boolean;

  createdById: string;
  createdByRole: UserRole;
  createdAt: string;
  updatedAt: string;
  paidAt?: string | null;
  orderOrigin?: 'app' | 'pos_operator';
  // Campos de Pagamento a Crédito / Fiado
  creditDueDate?: string | null;
  creditStatus?: CreditStatus;
  creditApprovedBy?: string | null;
  creditApprovedAt?: string | null;
  creditSettledAt?: string | null;
  creditSettledBy?: string | null;

  payments?: OrderPaymentEntry[];
}

export interface DishIconItem {
  id: string;
  label: string;
  url: string;
  isDefault?: boolean;
  createdAt?: string;
}

export interface DeliveryZoneConfig {
  maxKm: number;
  fee: number;
  minOrder: number;
  name: string;
}

export interface EcommerceSettings {
  baseOriginLocation?: string;
  deliveryFee: number;
  minOrderValue: number;
  freeDeliveryThreshold: number;
  activeTimeWindows: string[];

  // Zonas de Entrega dinâmicas
  zone1?: DeliveryZoneConfig;
  zone2?: DeliveryZoneConfig;
  zone3?: DeliveryZoneConfig;

  // Taxa noturna (após meia-noite)
  nightSurchargePercent?: number;
  nightStart?: string;
  nightEnd?: string;
  nightSurchargeActive?: boolean;
  tieredCommissions?: { threshold: number; rate: number }[];
}

export type PromoCodeType = 'percentage' | 'fixed' | 'free_delivery';

export interface PromoCode {
  id: string;
  code: string;
  type: PromoCodeType;
  value: number; // e.g. 10 for 10% or 10€
  isActive: boolean;
  validUntil?: string | null;
  createdAt: string;
}

export interface Review {
  id: string;
  orderId: string;
  userId: string;
  userName: string;
  rating: number; // 1-5
  comment: string;
  createdAt: string;
}

export interface SavedForLaterItem {
  id: string;
  userId: string;
  dishId: string;
  name: string;
  price: number;
  iconUrl: string;
  createdAt: string;
}

export interface BackupCustomer {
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
  lastOrderAt?: unknown;
  lastCreditAt?: unknown;
  lastAddress?: string;
  lastPostalCode?: string;
  lastCity?: string;
  lastZone?: string;
  notes?: string;
  updatedAt?: string;
}

export interface MarmitaBackupData {
  version: number;
  exportedAt: string;
  appName: string;
  environment?: 'firestore' | 'local';
  data: {
    menu?: MarmitaDish[];
    orders?: MarmitaOrder[];
    users?: AppUser[];
    customers?: BackupCustomer[];
    ecommerce?: EcommerceSettings;
    dishIcons?: DishIconItem[];
    promoCodes?: PromoCode[];
    reviews?: Review[];
  };
}

export type RestoreMode = 'merge' | 'replace';

export interface RestoreResult {
  restoredCounts: {
    menu: number;
    orders: number;
    users: number;
    customers: number;
    promoCodes: number;
    reviews: number;
    dishIcons: number;
  };
}

