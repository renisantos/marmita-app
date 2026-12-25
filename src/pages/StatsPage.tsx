import React, { useEffect, useMemo, useState } from 'react';
import { 
  Wallet, 
  TrendingUp, 
  Truck, 
  Download, 
  Tag, 
  PlusCircle, 
  Trash2, 
  AlertTriangle,
  Users,
  UtensilsCrossed,
  ArrowUpRight,
  Clock,
  BadgeEuro
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { SettingsModal } from '../components/SettingsModal';
import { FrequentCustomersView } from '../components/FrequentCustomersView';
import { NewManualOrderModal } from '../components/NewManualOrderModal';
import type { FrequentCustomer } from '../utils/frequentCustomers';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { 
  subscribeOrders, 
  subscribeReviews, 
  subscribePromoCodes, 
  addPromoCode, 
  deletePromoCode,
  getEcommerceSettings,
  DEFAULT_ECOMMERCE_SETTINGS
} from '../services/dataService';
import type { MarmitaOrder, Review, PromoCode, PromoCodeType, EcommerceSettings } from '../types';
import {
  formatDateTimePt,
  formatEur,
  formatPaymentMethodLabel,
  getOrderOpenAmount,
  isCreditOverdue,
  isOrderOpenCredit,
  isOrderSettled,
} from '../utils/format';

type PeriodFilter = 'today' | '7days' | 'month' | 'all';

function detectOrderDeliveryZone(deliveryZone?: string | null): 'zone1' | 'zone2' | 'zone3' | null {
  if (!deliveryZone) return null;
  const lower = deliveryZone.toLowerCase().trim();
  if (lower.startsWith('zona 1') || lower.includes('zona 1') || lower === 'zone1' || lower === 'z1') {
    return 'zone1';
  }
  if (lower.startsWith('zona 2') || lower.includes('zona 2') || lower === 'zone2' || lower === 'z2') {
    return 'zone2';
  }
  if (lower.startsWith('zona 3') || lower.includes('zona 3') || lower === 'zone3' || lower === 'z3') {
    return 'zone3';
  }
  return null;
}

export const StatsPage: React.FC<{ defaultTab?: 'metrics' | 'customers' }> = ({ defaultTab = 'metrics' }) => {
  const [activeOperationalTab, setActiveOperationalTab] = useState<'metrics' | 'customers'>(defaultTab);

  useEffect(() => {
    setActiveOperationalTab(defaultTab);
  }, [defaultTab]);
  const [selectedCustomer, setSelectedCustomer] = useState<FrequentCustomer | null>(null);
  const [isManualOrderOpen, setIsManualOrderOpen] = useState(false);
  const navigate = useNavigate();
  const { user, isController, isAdmin, isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  
  const [orders, setOrders] = useState<MarmitaOrder[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [settings, setSettings] = useState<EcommerceSettings>(DEFAULT_ECOMMERCE_SETTINGS);

  useEffect(() => {
    getEcommerceSettings().then(setSettings).catch(() => undefined);
  }, []);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Promo Form
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percentage' | 'fixed' | 'free_delivery'>('percentage');
  const [promoValue, setPromoValue] = useState('');
  const [submittingPromo, setSubmittingPromo] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsubOrd = subscribeOrders(user, setOrders);
    
    let unsubRev = () => {};
    let unsubPromo = () => {};
    if (isAdmin || isSuperAdmin) {
      unsubRev = subscribeReviews(setReviews);
      unsubPromo = subscribePromoCodes(setPromoCodes);
    }
    
    return () => {
      unsubOrd();
      unsubRev();
      unsubPromo();
    };
  }, [user, isAdmin, isSuperAdmin]);

  // Filtragem de Pedidos por Período
  const periodOrders = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return orders.filter((o) => {
      if (o.status === 'cancelado') return false;
      const orderTime = new Date(o.createdAt).getTime();
      if (period === 'today') return orderTime >= todayStart;
      if (period === '7days') return orderTime >= sevenDaysAgo;
      if (period === 'month') return orderTime >= monthStart;
      return true; // 'all'
    });
  }, [orders, period]);

  // Métricas Específicas do Controller (Para Visão Operacional)
  const controllerMetrics = useMemo(() => {
    if (!user || !isController) return null;
    const selfDeliveries = periodOrders.filter(
      (o) => (o.assignedControllerId === user.id || o.controllerId === user.id) && o.deliveryMode === 'delivery'
    );

    const receivedDeliveryFees = selfDeliveries.filter(o => isOrderSettled(o)).reduce((sum, o) => sum + (o.deliveryFee || 0), 0);
    const pendingDeliveryFees = selfDeliveries.filter(o => !isOrderSettled(o)).reduce((sum, o) => sum + (o.deliveryFee || 0), 0);
    const totalDeliveryFees = receivedDeliveryFees + pendingDeliveryFees;
    
    const selfOrders = periodOrders.filter(o => (o.assignedControllerId === user.id || o.controllerId === user.id) && o.status !== 'cancelado');
    const eligibleSalesTotal = selfOrders.reduce((sum, o) => sum + o.subtotalAmount, 0);
    
    let commissionTotal = 0;
    let currentTier = { threshold: 0, rate: user.commissionRate || 0 };
    let nextTier = null;
    let commissionProgress = 100;
    
    if (settings.tieredCommissions && settings.tieredCommissions.length > 0) {
      const tiers = [...settings.tieredCommissions].sort((a, b) => a.threshold - b.threshold);
      

      
      for (let i = 0; i < tiers.length; i++) {
        const tier = tiers[i];
        const nextThreshold = tiers[i+1]?.threshold || Infinity;
        const bucketSize = nextThreshold - tier.threshold;
        
        const salesInBucket = Math.min(Math.max(0, eligibleSalesTotal - tier.threshold), bucketSize);
        commissionTotal += salesInBucket * tier.rate;
        
        if (eligibleSalesTotal >= tier.threshold) {
          currentTier = tier;
          nextTier = tiers[i+1] || null;
        }
      }
      
      if (nextTier) {
        commissionProgress = Math.min(100, Math.max(0, (eligibleSalesTotal / nextTier.threshold) * 100));
      }
    } else {
      commissionTotal = eligibleSalesTotal * (user.commissionRate / 100);
    }

    return {
      deliveriesCount: selfDeliveries.length,
      receivedDeliveryFees,
      pendingDeliveryFees,
      totalDeliveryFees,
      commissionTotal,
      selfDeliveries,
      eligibleSalesTotal,
      currentTier,
      nextTier,
      commissionProgress
    };
  }, [periodOrders, user, isController, settings]);

  // Métricas Consolidadas
  const metrics = useMemo(() => {
    const uid = String(user?.id || '').trim();
    const isOwnOrder = (o: any) =>
      Boolean(uid) && (String(o.clientId || '') === uid || String(o.userId || '') === uid);
    const baseOrders =
      isController && uid
        ? periodOrders.filter((o) => !isOwnOrder(o))
        : periodOrders;
    const totalSales = baseOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalPaid = baseOrders.reduce(
      (sum, o) => sum + (isOrderSettled(o) ? o.totalAmount : (o.paidAmount || 0)), 
      0
    );
    const totalPending = baseOrders.reduce(
      (sum, o) => sum + getOrderOpenAmount(o), 
      0
    );
    const totalCreditFiado = periodOrders
      .filter((o) => isOrderOpenCredit(o))
      .reduce((sum, o) => sum + getOrderOpenAmount(o), 0);

    const overdueOrders = baseOrders.filter(
      (o) => !isOrderSettled(o) && isCreditOverdue(o.creditDueDate, isOrderSettled(o))
    );
    const totalOverdue = overdueOrders.reduce(
      (sum, o) => sum + getOrderOpenAmount(o), 
      0
    );

    const ticketMedio = baseOrders.length > 0 ? totalSales / baseOrders.length : 0;
    const totalCommission = baseOrders.reduce((sum, o) => sum + o.commissionAmount, 0);
    // Modalidades e Discriminativo Real de Entregas por Zona
    const deliveryOrders = baseOrders.filter((o) => o.deliveryMode === 'delivery');
    const takeawayOrders = baseOrders.filter((o) => o.deliveryMode === 'takeaway');

    const totalDeliveryFees = deliveryOrders.reduce((sum, o) => sum + Number(o.deliveryFee || 0), 0);

    // Entregas noturnas: roteamento exclusivo para o balde Noturno (+50%)
    const nightOrders = deliveryOrders.filter((o) => Boolean(o.isNightRate));
    const nightSurchargeFees = nightOrders.reduce(
      (sum, o) => sum + Number(o.deliveryFee || 0),
      0
    );

    // Entregas diurnas: apenas pedidos não-noturnos por zona, sem qualquer dupla contagem
    const daytimeDeliveryOrders = deliveryOrders.filter((o) => !o.isNightRate);

    const zone1Orders = daytimeDeliveryOrders.filter((o) => detectOrderDeliveryZone(o.deliveryZone) === 'zone1');
    const zone2Orders = daytimeDeliveryOrders.filter((o) => detectOrderDeliveryZone(o.deliveryZone) === 'zone2');
    const zone3Orders = daytimeDeliveryOrders.filter((o) => detectOrderDeliveryZone(o.deliveryZone) === 'zone3');

    const zone1Fees = zone1Orders.reduce((sum, o) => sum + Number(o.deliveryFee || 0), 0);
    const zone2Fees = zone2Orders.reduce((sum, o) => sum + Number(o.deliveryFee || 0), 0);
    const zone3Fees = zone3Orders.reduce((sum, o) => sum + Number(o.deliveryFee || 0), 0);

    // Métodos de Pagamento
    const paymentMethodsSummary: Record<string, { count: number; total: number }> = {};
    baseOrders.forEach((o) => {
      const pm = o.paymentMethod || 'numerario';
      if (!paymentMethodsSummary[pm]) {
        paymentMethodsSummary[pm] = { count: 0, total: 0 };
      }
      paymentMethodsSummary[pm].count += 1;
      paymentMethodsSummary[pm].total += o.totalAmount;
    });

    // Top Pratos
    const dishCounts: Record<string, { name: string; quantity: number; revenue: number }> = {};
    periodOrders.forEach((o) => {
      o.items.forEach((it) => {
        if (!dishCounts[it.name]) {
          dishCounts[it.name] = { name: it.name, quantity: 0, revenue: 0 };
        }
        dishCounts[it.name].quantity += it.quantity;
        dishCounts[it.name].revenue += it.subtotal;
      });
    });
    const topDishes = Object.values(dishCounts).sort((a, b) => b.quantity - a.quantity).slice(0, 5);

    // Desempenho por Vendedor (Controller)
    const sellerSummary: Record<string, { name: string; ordersCount: number; sales: number; commission: number }> = {};
    periodOrders.forEach((o) => {
      const seller = o.controllerName || 'Venda Direta / Balcão';
      if (!sellerSummary[seller]) {
        sellerSummary[seller] = { name: seller, ordersCount: 0, sales: 0, commission: 0 };
      }
      sellerSummary[seller].ordersCount += 1;
      sellerSummary[seller].sales += o.totalAmount;
      sellerSummary[seller].commission += o.commissionAmount;
    });
    const sellers = Object.values(sellerSummary).sort((a, b) => b.sales - a.sales);

    const avgRating = reviews.length > 0 
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '0.0';

      const personalUid = String(user?.id || '').trim();
      const personalOrders = personalUid
        ? periodOrders.filter((o: any) => String(o.clientId || '') === personalUid || String(o.userId || '') === personalUid)
        : [];
      const personalOrdersCount = personalOrders.length;
      const personalTotal = personalOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
      const personalPaid = personalOrders.reduce(
        (sum, o) => sum + (isOrderSettled(o) ? Number(o.totalAmount || 0) : Number(o.paidAmount || 0)),
        0
      );
      const personalPending = personalOrders.reduce((sum, o) => sum + getOrderOpenAmount(o), 0);

    return {
        personalOrdersCount,
        personalTotal,
        personalPaid,
        personalPending,
      totalSales,
      totalPaid,
      totalPending,
      totalCreditFiado,
      totalOverdue,
      overdueCount: overdueOrders.length,
      ticketMedio,
      totalCommission,
      totalDeliveryFees,
      zone1Fees,
      zone1Count: zone1Orders.length,
      zone2Fees,
      zone2Count: zone2Orders.length,
      zone3Fees,
      zone3Count: zone3Orders.length,
      nightSurchargeFees,
      nightCount: nightOrders.length,
      deliveryOrdersCount: deliveryOrders.length,
      deliveryOrdersRevenue: deliveryOrders.reduce((s, o) => s + o.totalAmount, 0),
      takeawayOrdersCount: takeawayOrders.length,
      takeawayOrdersRevenue: takeawayOrders.reduce((s, o) => s + o.totalAmount, 0),
      paymentMethodsSummary,
      topDishes,
      sellers,
      avgRating,
      reviewsCount: reviews.length,
      ordersCount: baseOrders.length
    };
  }, [periodOrders, reviews, user, isController]);

  const exportCSV = () => {
    const headers = ['Data', 'Código', 'Cliente', 'Estado', 'Modalidade', 'Pagamento', 'Vencimento', 'NIF', 'Total (€)', 'Itens'];
    const rows = (isController && user?.id ? periodOrders.filter((o: any) => String(o.clientId || '') !== String(user.id) && String(o.userId || '') !== String(user.id)) : periodOrders).map((o) => {
      const date = formatDateTimePt(o.createdAt).replace(',', '');
      const itemsStr = o.items.map((i) => `${i.quantity}x ${i.name}`).join('; ');
      return [
        date, o.orderCode, o.clientName, o.status, o.deliveryMode, o.paymentMethod, o.creditDueDate || '', o.nif || '', 
        o.totalAmount.toFixed(2), itemsStr
      ].map((v) => `"${v}"`).join(',');
    });
    
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_financeiro_${period}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setSubmittingPromo(true);
    try {
      await addPromoCode({
        code: promoCode,
        type: promoType,
        value: Number(promoValue) || 0,
        isActive: true
      });
      setPromoCode('');
      setPromoValue('');
      showToast('Código adicionado com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao adicionar código.', 'error');
    } finally {
      setSubmittingPromo(false);
    }
  };

  const handleDeletePromo = async (id: string) => {
    try {
      await deletePromoCode(id);
      showToast('Código removido.', 'info');
    } catch {
      showToast('Erro ao remover código.', 'error');
    }
  };

  return (
    <>
      {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}
      {isManualOrderOpen && <NewManualOrderModal initialCustomer={selectedCustomer} onClose={() => { setIsManualOrderOpen(false); setSelectedCustomer(null); }} />}
      
      <div className="min-h-dvh bg-slate-50 dark:bg-[#020617] pb-[calc(92px+env(safe-area-inset-bottom,0px))] transition-colors not-italic tabular-nums">
        <AppHeader
          title={isController ? "A Minha Operação" : "Visão Financeira & Operacional"}
          subtitle="Métricas e inteligência em tempo real"
          
        />

        <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
          
          {/* Sub-separação Operacional: Métricas vs Clientes Frequentes */}
          <div className="flex rounded-2xl bg-slate-200/80 dark:bg-slate-800 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveOperationalTab('metrics')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeOperationalTab === 'metrics'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              📊 Visão Financeira & Operação
            </button>
            <button
              type="button"
              onClick={() => setActiveOperationalTab('customers')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeOperationalTab === 'customers'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users size={14} />
              <span>Clientes Frequentes</span>
            </button>
          </div>

          {activeOperationalTab === 'customers' ? (
            <FrequentCustomersView
              orders={orders}
              onSelectCustomerForOrder={(c) => {
                setSelectedCustomer(c);
                setIsManualOrderOpen(true);
              }}
            />
          ) : (
            <>
        {isController && controllerMetrics && (
          <section className="mb-4 space-y-4 not-italic">
            <h2 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
              Os Meus Valores a Receber
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-3xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/20 p-4 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                    <span>Taxas de Entrega</span>
                    <Truck className="h-4 w-4" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-indigo-700 dark:text-indigo-400 tabular-nums">
                    {formatEur(controllerMetrics.totalDeliveryFees)}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs border-t border-indigo-200 dark:border-indigo-800/60 pt-2">
                  <div>
                    <span className="block text-[10px] text-indigo-500 font-bold uppercase">Liquidado</span>
                    <span className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{formatEur(controllerMetrics.receivedDeliveryFees)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-indigo-500 font-bold uppercase">Pendente</span>
                    <span className="font-extrabold tabular-nums text-rose-600 dark:text-rose-400">{formatEur(controllerMetrics.pendingDeliveryFees)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/20 p-4 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    <span>Comissão de Vendas</span>
                    <BadgeEuro className="h-4 w-4" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                    {formatEur(controllerMetrics.commissionTotal)}
                  </div>
                </div>
                <div className="mt-3 text-xs border-t border-amber-200 dark:border-amber-800/60 pt-2 text-amber-600 dark:text-amber-400/80">
                  Ganhos sobre vendas efetivadas.
                </div>
              </div>
            </div>
          </section>
        )}

          {/* Seletor de Período */}
          <div className="flex rounded-2xl bg-slate-200/80 dark:bg-slate-800 p-1 gap-1">
            {(['today', '7days', 'month', 'all'] as PeriodFilter[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  period === p
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p === 'today' ? 'Hoje' : p === '7days' ? '7 Dias' : p === 'month' ? 'Este Mês' : 'Todo o Histórico'}
              </button>
            ))}
          </div>

          {/* Alerta de Fiado / Pagamentos em Atraso */}
          {metrics.overdueCount > 0 && (
            <div 
              onClick={() => navigate('/orders')}
              className="rounded-2xl border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/40 p-3.5 shadow-sm flex items-center justify-between cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
                <div>
                  <h4 className="font-black text-rose-900 dark:text-rose-200 text-xs uppercase">
                    {metrics.overdueCount} {metrics.overdueCount === 1 ? 'Pagamento a Crédito Vencido' : 'Pagamentos a Crédito Vencidos'}
                  </h4>
                  <p className="text-[11px] text-rose-700 dark:text-rose-300">
                    Total em atraso: <strong>{formatEur(metrics.totalOverdue)}</strong> • Clique para rever
                  </p>
                </div>
              </div>
              <ArrowUpRight size={16} className="text-rose-600" />
            </div>
          )}

          {/* 1. KPIs Primários (4 Blocos) */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Faturação Bruta</span>
                <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-500" />
              </div>
              <div className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
                {formatEur(metrics.totalSales)}
              </div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{metrics.ordersCount} encomendas</span>
            </div>

            <div className="rounded-3xl border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-900 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <span>Total Recebido</span>
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="mt-2 text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatEur(metrics.totalPaid)}
              </div>
              <span className="text-[10px] text-emerald-600/80 mt-0.5 block">
                {metrics.totalSales > 0 ? Math.round((metrics.totalPaid / metrics.totalSales) * 100) : 0}% liquidado
              </span>
            </div>

            <div className="rounded-3xl border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-rose-600 dark:text-rose-400">
                <span>Por Cobrar</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="mt-2 text-xl font-extrabold text-rose-600 dark:text-rose-400">
                {formatEur(metrics.totalPending)}
              </div>
              <span className="text-[10px] text-rose-500 mt-0.5 block">
                Fiado: {formatEur(metrics.totalCreditFiado)}
              </span>
            </div>

            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Ticket Médio</span>
                <Tag className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="mt-2 text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                {formatEur(metrics.ticketMedio)}
              </div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Por encomenda</span>
            </div>
          </section>

          {/* 2. Taxas de Entrega & Comissões (Separadas logicamente e visualmente) */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Truck size={14} className="text-indigo-500 shrink-0" />
                    <span>Logística (Taxas de Entrega p/ Controller)</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-medium">
                    100% das taxas revertem integralmente para o estafeta/controller
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums block">
                    {formatEur(metrics.totalDeliveryFees)}
                  </span>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tabular-nums">
                    {metrics.deliveryOrdersCount} {metrics.deliveryOrdersCount === 1 ? 'entrega' : 'entregas'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase">
                    <span>Zona 1 (Local)</span>
                    <span className="tabular-nums font-semibold">({metrics.zone1Count})</span>
                  </div>
                  <span className="font-extrabold tabular-nums text-slate-900 dark:text-white text-sm">
                    {formatEur(metrics.zone1Fees)}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase">
                    <span>Zona 2 (Alargada)</span>
                    <span className="tabular-nums font-semibold">({metrics.zone2Count})</span>
                  </div>
                  <span className="font-extrabold tabular-nums text-slate-900 dark:text-white text-sm">
                    {formatEur(metrics.zone2Fees)}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase">
                    <span>Zona 3 (Extra)</span>
                    <span className="tabular-nums font-semibold">({metrics.zone3Count})</span>
                  </div>
                  <span className="font-extrabold tabular-nums text-slate-900 dark:text-white text-sm">
                    {formatEur(metrics.zone3Fees)}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <div className="flex items-center justify-between text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase">
                    <span>Noturno (+50%)</span>
                    <span className="tabular-nums font-semibold">({metrics.nightCount})</span>
                  </div>
                  <span className="font-extrabold tabular-nums text-amber-800 dark:text-amber-300 text-sm">
                    {formatEur(metrics.nightSurchargeFees)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <BadgeEuro size={14} className="text-amber-500 shrink-0" />
                  <span>Comissão de Venda (Percentual)</span>
                </h3>
                <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {formatEur(metrics.totalCommission)}
                </span>
              </div>
              <div className="pt-2">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  A comissão de venda é calculada com base no subtotal da encomenda (excluindo taxas de entrega) e é independente da rubrica logística.
                </p>
              </div>
            </div>
          </section>

          {/* 3. Modalidade & Métodos de Pagamento */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Modalidades */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Modalidade de Entrega
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">Entrega ao Domicílio</span>
                    <span className="text-[10px] text-slate-400">{metrics.deliveryOrdersCount} pedidos</span>
                  </div>
                  <span className="font-extrabold text-slate-900 dark:text-white">{formatEur(metrics.deliveryOrdersRevenue)}</span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">Takeaway (Santo Amaro)</span>
                    <span className="text-[10px] text-slate-400">{metrics.takeawayOrdersCount} pedidos</span>
                  </div>
                  <span className="font-extrabold text-slate-900 dark:text-white">{formatEur(metrics.takeawayOrdersRevenue)}</span>
                </div>
              </div>
            </div>

            {/* Métodos de Pagamento */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Métodos de Pagamento
              </h3>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {Object.entries(metrics.paymentMethodsSummary).map(([pm, data]) => (
                  <div key={pm} className="flex justify-between items-center text-xs p-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <span className="text-slate-700 dark:text-slate-300 font-medium capitalize">
                      {formatPaymentMethodLabel(pm)} ({data.count})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">{formatEur(data.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 4. Top Pratos Mais Vendidos */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <UtensilsCrossed size={14} className="text-orange-500" />
              <span>Top Pratos Mais Vendidos</span>
            </h3>
            {metrics.topDishes.length === 0 ? (
              <p className="text-xs text-slate-400">Sem vendas registadas no período selecionado.</p>
            ) : (
              <div className="space-y-2">
                {metrics.topDishes.map((dish, idx) => (
                  <div key={dish.name} className="flex items-center justify-between text-xs p-2 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 font-black text-[10px] flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{dish.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-extrabold text-slate-900 dark:text-white block">{dish.quantity} un.</span>
                      <span className="text-[10px] font-mono text-slate-400">{formatEur(dish.revenue)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Desempenho por Vendedor */}
          {!isController && (
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Users size={14} className="text-blue-500" />
                <span>Desempenho por Vendedor / Origem</span>
              </h3>
              <div className="space-y-2">
                {metrics.sellers.map((s) => (
                  <div key={s.name} className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block">{s.name}</span>
                      <span className="text-[10px] text-slate-400">{s.ordersCount} encomendas realizadas</span>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-slate-900 dark:text-white block">{formatEur(s.sales)}</span>
                      {s.commission > 0 && (
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                          Comissão: {formatEur(s.commission)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 6. Exportar Dados CSV */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Relatório Financeiro</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Exportar tabela com detalhes fiscais e métodos.</p>
            </div>
            <button
              onClick={exportCSV}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3.5 py-2 text-xs font-bold transition hover:bg-slate-800 dark:hover:bg-white cursor-pointer"
            >
              <Download size={14} />           {/* As Minhas Compras (Pessoais) */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  As Minhas Compras
                </h3>
                <p className="text-[11px] text-slate-400">
                  Separadas da faturação operacional e das comissões de controller.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {metrics.personalOrdersCount ?? 0} {(metrics.personalOrdersCount ?? 0) === 1 ? 'pedido' : 'pedidos'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <span className="text-[10px] uppercase text-slate-400 block">Total</span>
                <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatEur(metrics.personalTotal ?? 0)}
                </strong>
              </div>
              <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
                <span className="text-[10px] uppercase text-emerald-600 block">Liquidado</span>
                <strong className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                  {formatEur(metrics.personalPaid ?? 0)}
                </strong>
              </div>
              <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 p-3">
                <span className="text-[10px] uppercase text-amber-600 block">Em Aberto</span>
                <strong className="text-sm font-extrabold text-amber-700 dark:text-amber-400">
                  {formatEur(metrics.personalPending ?? 0)}
                </strong>
              </div>
            </div>
          </section>

Exportar CSV
            </button>
          </section>

          {/* 7. Gestão de Promoções (Admin Only) */}
          {(isAdmin || isSuperAdmin) && (
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Gestão de Códigos Promocionais
              </h3>
              
              <form onSubmit={handleAddPromo} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="CÓDIGO (ex: PROMO10)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs uppercase text-slate-900 dark:text-white outline-none focus:border-orange-500 sm:col-span-2 font-mono font-bold"
                />
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as PromoCodeType)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-orange-500 font-medium"
                >
                  <option value="percentage">% Desconto</option>
                  <option value="fixed">€ Fixo</option>
                  <option value="free_delivery">Entrega Grátis</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    step={promoType === 'fixed' ? '0.1' : '1'}
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder={promoType === 'free_delivery' ? '-' : 'Valor'}
                    disabled={promoType === 'free_delivery'}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-orange-500 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={submittingPromo}
                    className="shrink-0 flex items-center justify-center w-9 h-9 rounded-xl bg-orange-600 text-white disabled:opacity-50 cursor-pointer"
                  >
                    <PlusCircle size={16} />
                  </button>
                </div>
              </form>

              {promoCodes.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {promoCodes.map((p) => (
                    <div key={p.id} className="flex justify-between items-center text-xs p-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{p.code}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 text-[11px]">
                          {p.type === 'percentage' ? `${p.value}%` : p.type === 'fixed' ? `${p.value} €` : 'Grátis'}
                        </span>
                        <button
                          onClick={() => handleDeletePromo(p.id)}
                          className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
            </>
          )}
        </main>
      </div>
    </>
  );
};
