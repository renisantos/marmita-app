import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Search, Truck, RotateCcw, Star, ChefHat, FileText, Trash2, ShieldCheck, Check, Plus, HandCoins, Edit3, Calendar } from 'lucide-react';
import { OpenPaymentsView } from '../components/OpenPaymentsView';
import { OrderReceiptModal } from '../components/OrderReceiptModal';
import { EditOrderModal } from '../components/EditOrderModal';
import { NewManualOrderModal } from '../components/NewManualOrderModal';
import { deleteDoc, doc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { subscribeOrders, updateOrderStatus, addReview, approveCreditOrder, settleCreditOrder, putOrderOnCredit, reassignOrderController, getEligibleControllersPool, revertOrderPayment, updateCreditDueDate } from '../services/dataService';
import type { AppUser } from '../types';
import type { MarmitaOrder, OrderStatus, PaymentMethod } from '../types';
import {
  formatDateTimePt,
  formatEur,
  normalizeDeliveryZone,
  getOrderOpenAmount,
  isCreditOverdue,
  isOrderOpenCredit,
  isOrderSettled,
  ORDER_STATUS_META,
} from '../utils/format';

const STATUS_FILTERS: Array<{ id: 'todos' | OrderStatus; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'recebido', label: 'Recebidos' },
  { id: 'em_preparacao', label: 'Em Preparação' },
  { id: 'pronto', label: 'Pronto / A Caminho' },
  { id: 'entregue', label: 'Concluídos' },
];

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isController, isClient, isStaff, isAdmin, isSuperAdmin } = useAuth();
  const { addFromMenu } = useCart();
  const { showToast, triggerHaptic } = useToast();

  const [orders, setOrders] = useState<MarmitaOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<'todos' | OrderStatus>('todos');
  const [searchText, setSearchText] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [controllersPool, setControllersPool] = useState<AppUser[]>([]);
  const [reassigningOrder, setReassigningOrder] = useState<MarmitaOrder | null>(null);

  useEffect(() => {
    if (isAdmin || isSuperAdmin) {
      getEligibleControllersPool().then(setControllersPool).catch(() => undefined);
    }
  }, [isAdmin, isSuperAdmin]);

  const [activeMainTab, setActiveMainTab] = useState<'orders' | 'open_payments'>('orders');


  // Review state
  const [reviewOrder, setReviewOrder] = useState<MarmitaOrder | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<MarmitaOrder | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  // Estados de Edição Completa e Reversão de Pagamento
  const [editingOrder, setEditingOrder] = useState<MarmitaOrder | null>(null);
  const [revertingOrder, setRevertingOrder] = useState<MarmitaOrder | null>(null);
  const [revertPaymentMethod, setRevertPaymentMethod] = useState<PaymentMethod>('numerario');
  const [revertCreditDate, setRevertCreditDate] = useState<string>('');
  const [adjustingCreditOrder, setAdjustingCreditOrder] = useState<MarmitaOrder | null>(null);
  const [adjustCreditDate, setAdjustCreditDate] = useState<string>('');
  const [creditOrderModal, setCreditOrderModal] = useState<MarmitaOrder | null>(null);
  const [creditModalDate, setCreditModalDate] = useState('');


  useEffect(() => {
    if (!user) return;
    const unsub = subscribeOrders(user, setOrders);
    return () => unsub();
  }, [user]);

  const filteredOrders = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return orders.filter((ord) => {
      if (statusFilter !== 'todos' && ord.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ord.orderCode.toLowerCase().includes(q) ||
        ord.clientName.toLowerCase().includes(q) ||
        (ord.controllerName || '').toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, searchText]);

  // KDS Summary (Cozinha) for Controller / Admin
  const kdsSummary = useMemo(() => {
    if (isClient) return null;
    const activeOrders = orders.filter(o => o.status === 'recebido' || o.status === 'em_preparacao');
    const counts: Record<string, number> = {};
    activeOrders.forEach(o => {
      o.items.forEach(i => {
        counts[i.name] = (counts[i.name] || 0) + i.quantity;
      });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [isClient, orders]);

  const handleChangeStatus = async (order: MarmitaOrder, nextStatus: OrderStatus, paymentConfirmed?: boolean) => {
    setUpdatingId(order.id);
    triggerHaptic();
    try {
      await updateOrderStatus(order, nextStatus, paymentConfirmed, user);
      showToast(
        paymentConfirmed
          ? `Pagamento de ${order.clientName} confirmado e liquidado!`
          : `Estado atualizado para "${ORDER_STATUS_META[nextStatus].label}".`,
        'success'
      );
    } catch (err) {
      console.error('[OrdersPage] Erro ao atualizar estado:', err);
      const msg = err instanceof Error ? err.message : 'Não foi possível atualizar o estado do pedido.';
      showToast(msg, 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRepeatOrder = (order: MarmitaOrder) => {
    triggerHaptic();
    const quantities: Record<string, number> = {};
    const obs: Record<string, string> = {};
    order.items.forEach(i => {
      quantities[i.dishId] = i.quantity;
      if (i.observations) obs[i.dishId] = i.observations;
    });
    
    // Create fake dishes for addFromMenu (it only needs id, name, price, iconUrl)
    const fakeDishes = order.items.map(i => ({
      id: i.dishId,
      name: i.name,
      price: i.unitPrice,
      iconUrl: i.iconUrl || '',
      description: '',
      available: true,
      sortOrder: 0
    }));

    addFromMenu(fakeDishes, quantities, obs);
    showToast('Pratos adicionados ao carrinho!', 'success');
    navigate('/cart');
  };

  const handleSubmitReview = async () => {
    if (!user || !reviewOrder) return;
    setSubmittingReview(true);
    try {
      await addReview({
        orderId: reviewOrder.id,
        userId: user.id,
        userName: user.name,
        rating,
        comment
      });
      showToast('Obrigado pela sua avaliação!', 'success');
      setReviewOrder(null);
      setRating(5);
      setComment('');
    } catch {
      showToast('Erro ao submeter avaliação.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <>
      {receiptOrder && <OrderReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} onEditOrder={(ord) => setEditingOrder(ord)} />}
      {isManualModalOpen && <NewManualOrderModal onClose={() => setIsManualModalOpen(false)} onOrderCreated={() => setIsManualModalOpen(false)} />}
    <div className="min-h-dvh bg-slate-50 dark:bg-[#020617] pb-[calc(92px+env(safe-area-inset-bottom,0px))] transition-colors relative">
      <AppHeader
        title="Pedidos"
        subtitle={
          isController || isAdmin || isSuperAdmin
            ? 'Gestão de encomendas e KDS'
            : 'Histórico das suas encomendas'
        }
      />


      <main className="mx-auto max-w-2xl space-y-3.5 px-4 pt-4">
        {/* Toggle de Abas: Todos os Pedidos vs Pagamentos em Aberto */}
        {(!isClient && !isStaff) && (
          <div className="flex rounded-2xl bg-slate-200/80 dark:bg-slate-800 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveMainTab('orders')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeMainTab === 'orders'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Todos os Pedidos ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveMainTab('open_payments')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeMainTab === 'open_payments'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Pagamentos em Aberto</span>
              {orders.filter((o) => !isOrderSettled(o) && o.status !== 'cancelado' && isCreditOverdue(o.creditDueDate, isOrderSettled(o))).length > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-600 text-white font-black animate-pulse tabular-nums">
                  {orders.filter((o) => !isOrderSettled(o) && o.status !== 'cancelado' && isCreditOverdue(o.creditDueDate, isOrderSettled(o))).length} em atraso
                </span>
              ) : (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold tabular-nums">
                  {orders.filter((o) => !isOrderSettled(o) && o.status !== 'cancelado' && getOrderOpenAmount(o) > 0).length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* View de Pagamentos em Aberto */}
        {(!isClient && !isStaff) && activeMainTab === 'open_payments' ? (
          <OpenPaymentsView
            orders={orders}
            onOpenReceipt={(ord) => setReceiptOrder(ord)}
          />
        ) : (
          <>

        {/* KDS Cozinha (Admin / Controller) */}
        {!isClient && kdsSummary && kdsSummary.length > 0 && (
          <section className="rounded-3xl border border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-900/20 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-orange-800 dark:text-orange-400 mb-3">
              <ChefHat className="h-5 w-5" />
              <h2 className="text-sm font-bold uppercase tracking-wider">KDS - Resumo de Produção</h2>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {kdsSummary.map(([name, qty]) => (
                <div key={name} className="flex items-center justify-between rounded-xl bg-white dark:bg-slate-900 p-2 border border-orange-100 dark:border-orange-800/30">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">{name}</span>
                  <span className="tabular-nums flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-orange-600 dark:bg-orange-500 text-[11px] font-bold text-white px-1">
                    {qty}x
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Pesquisa */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Procurar por código ou cliente..."
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 pl-10 pr-4 text-sm text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
          />
        </div>

        {/* Filtros por Estado */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-2xs'
                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Lista de Pedidos */}
        {filteredOrders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-slate-900/50 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhum pedido encontrado para este filtro.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const rawStatus = String(order.status || 'recebido').toLowerCase().trim() as OrderStatus;
            const meta = ORDER_STATUS_META[rawStatus] ?? ORDER_STATUS_META['recebido'];
            const isUpdating = updatingId === order.id;

            const isDelivery = order.deliveryMode === 'delivery';

            // Progress Bar Logic (Recebido 25% -> Em Preparação 50% -> Pronto/Caminho 75% -> Entregue 100%)
            let progress = 0;
            if (order.status === 'recebido') progress = 25;
            else if (order.status === 'em_preparacao') progress = 50;
            else if (order.status === 'pronto') progress = 75;
            else if (order.status === 'entregue') progress = 100;

            return (
              <article
                key={order.id}
                className={`rounded-3xl border bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors ${order.status === 'cancelado' ? 'border-rose-200 dark:border-rose-900 opacity-70' : 'border-slate-200/80 dark:border-slate-800'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                        {order.orderCode}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Cliente: {order.clientName}
                      {!isClient && order.controllerName && (
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          • Vendedor: {order.controllerName}
                        </span>
                      )}
                    </p>
                    <p className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                      {formatDateTimePt(order.createdAt)}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="tabular-nums text-base font-extrabold text-slate-900 dark:text-white">
                      {formatEur(order.totalAmount)}
                    </div>
                    {isOrderSettled(order) ? (
                      <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-500">Pago</div>
                    ) : (
                      <div className="tabular-nums text-[11px] font-bold text-orange-700 dark:text-orange-500">
                        Pagar: {order.paymentMethod === 'fiado' ? 'Fiado' : order.paymentMethod}
                      </div>
                    )}
                  </div>
                </div>

                {/* Logistics info */}
                <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800 px-2 py-1">
                    {isDelivery ? <Truck className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                    {isDelivery ? 'Entrega' : 'Takeaway'}
                  </span>
                  {order.timeWindow && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800 px-2 py-1">
                      <Clock className="h-3 w-3" />
                      {order.timeWindow}
                    </span>
                  )}
                </div>
                {isDelivery && order.address && (
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    <strong>Morada:</strong> {order.address}
                  </div>
                )}

                {/* Progress Bar */}
                {(order.status as string) !== 'cancelado' && (
                  <div className="mt-3 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-1000 ${progress === 100 ? 'bg-emerald-500' : 'bg-orange-500'}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}

                {/* Itens do pedido */}
                <ul className="mt-3 space-y-1 rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs text-slate-700 dark:text-slate-300">
                  {order.items.map((item, idx) => (
                    <li key={`${order.id}-${idx}`} className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          <strong className="tabular-nums">{item.quantity}x</strong> {item.name}
                        </span>
                        <span className="tabular-nums shrink-0 font-semibold text-slate-900 dark:text-white">
                          {formatEur(item.subtotal)}
                        </span>
                      </div>
                      {item.observations && (
                        <span className="text-[10px] text-orange-600 dark:text-orange-400 not-italic">Notas: {item.observations}</span>
                      )}
                    </li>
                  ))}
                  
                  {isDelivery && order.deliveryFee > 0 && (
                    <li className="flex justify-between items-center text-slate-500 pt-1 border-t border-slate-200">
                      <span className="text-[11px] flex gap-1 items-center">
                        Taxa de Entrega 
                        {order.deliveryZone && <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded text-[10px] font-bold">{normalizeDeliveryZone(order.deliveryZone)}</span>}
                        {order.isNightRate && <span className="bg-orange-100 text-orange-700 px-1 rounded text-[9px] font-bold">Noturno +50%</span>}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] font-bold">{formatEur(order.deliveryFee)}</span>
                    </li>
                  )}
                  {!isDelivery && (
                    <li className="flex justify-between items-center text-slate-500 pt-1 border-t border-slate-200">
                      <span className="text-[11px]">Levantamento (Takeaway)</span>
                      <span className="font-mono tabular-nums text-[11px] font-bold">0,00 €</span>
                    </li>
                  )}

                  {order.notes && (
                    <li className="border-t border-slate-200 dark:border-slate-700 pt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Instruções Gerais: {order.notes}
                    </li>
                  )}
                </ul>

                {/* Controller Atribuído */}
                {!isClient && (
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                    <span className="font-semibold">Controller:</span>
                    <strong className={`px-2 py-0.5 rounded-md text-[10px] uppercase font-bold ${
                      order.assignedControllerName || order.controllerName
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    }`}>
                      {order.assignedControllerName || order.controllerName || 'Pendente de Alocação'}
                    </strong>
                    {(isAdmin || isSuperAdmin) && (
                      <button
                        type="button"
                        onClick={() => setReassigningOrder(order)}
                        className="ml-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        (Alterar)
                      </button>
                    )}
                  </div>
                )}

                {/* Commission */}
                {!isClient && order.commissionAmount > 0 && (
                  <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Comissão ({order.controllerCommissionRate}%)</span>
                    <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-500">
                      {formatEur(order.commissionAmount)}
                    </span>
                  </div>
                )}

                
                {(!isClient && !isStaff) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => setReceiptOrder(order)}
                      className="flex-1 min-w-[140px] py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <FileText size={14} /> Recibo & Detalhes
                    </button>
                    {/* Edição Completa (Admin & Super Admin) */}
                    {(isAdmin || isSuperAdmin) && (
                      <button
                        type="button"
                        onClick={() => setEditingOrder(order)}
                        className="py-1 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                        title="Editar estado, itens, valores e alocação"
                      >
                        <Edit3 size={12} /> Editar Pedido
                      </button>
                    )}

                    {/* Reversão de Pagamento por engano (Controller no seu pedido) */}
                    {isController && (order.assignedControllerId === user?.id || order.controllerId === user?.id) && isOrderSettled(order) && (
                      <button
                        type="button"
                        onClick={() => {
                          setRevertingOrder(order);
                          setRevertPaymentMethod(order.paymentMethod === 'fiado' ? 'fiado' : 'numerario');
                          setRevertCreditDate(order.creditDueDate || '');
                        }}
                        className="py-1 px-2.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                        title="Reverter liquidação feita por engano"
                      >
                        <RotateCcw size={12} /> Reverter Pagamento
                      </button>
                    )}

                    {/* Ajuste de Vencimento de Crédito (Controller no seu pedido) */}
                    {isController && (order.assignedControllerId === user?.id || order.controllerId === user?.id) && isOrderOpenCredit(order) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustingCreditOrder(order);
                          setAdjustCreditDate(order.creditDueDate || '');
                        }}
                        className="py-1 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                        title="Ajustar data limite do crédito"
                      >
                        <Calendar size={12} /> Ajustar Vencimento
                      </button>
                    )}

                    {/* Ações de Crédito e Pagamento */}
                    {(!isClient && !isStaff) && !isOrderSettled(order) && !isOrderOpenCredit(order) && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => setCreditOrderModal(order)}
                        className="py-1 px-2.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <HandCoins size={12} /> Pôr a Crédito
                      </button>
                    )}
                    {(!isClient && !isStaff) && !isOrderSettled(order) && order.paymentMethod === 'fiado' && order.creditStatus === 'pending_approval' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={async () => {
                          if (!user) return;
                          setUpdatingId(order.id);
                          try {
                            await approveCreditOrder(order, user);
                            showToast('Crédito aprovado!', 'success');
                          } catch (err) {
                            console.error('[OrdersPage] Erro ao aprovar crédito:', err);
                            showToast(err instanceof Error ? err.message : 'Erro ao aprovar crédito.', 'error');
                          } finally {
                            setUpdatingId(null);
                          }
                        }}
                        className="py-1 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck size={12} /> Aprovar Crédito
                      </button>
                    )}
                    {(!isClient && !isStaff) && !isOrderSettled(order) && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={async () => {
                          const openVal = getOrderOpenAmount(order);
                          if (!window.confirm(`Liquidar pagamento de ${formatEur(openVal)} de ${order.clientName}?`)) {
                            return;
                          }
                          setUpdatingId(order.id);
                          try {
                            await settleCreditOrder(order, user);
                            showToast(`Pagamento de ${order.clientName} liquidado com sucesso!`, 'success');
                          } catch (err) {
                            console.error('[OrdersPage] Erro ao liquidar pagamento:', err);
                            showToast(err instanceof Error ? err.message : 'Erro ao liquidar pagamento no Firestore.', 'error');
                          } finally {
                            setUpdatingId(null);
                          }
                        }}
                        className="py-1 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <Check size={12} /> Liquidar
                      </button>
                    )}
                    {isSuperAdmin && (
                      <button
                        onClick={async () => {
                           if(window.confirm('Apagar pedido permanentemente?')) {
                              if(db) await deleteDoc(doc(db, 'orders', order.id));
                           }
                        }}
                        className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg flex items-center justify-center transition-colors"
                        title="Apagar permanentemente"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )}

                {/* Post-Sale Actions (Clients) */}
                {isClient && order.status === 'entregue' && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleRepeatOrder(order)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-900/20 px-3 py-2 text-[11px] font-bold text-orange-700 dark:text-orange-400 transition-colors hover:bg-orange-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Repetir Pedido
                    </button>
                    <button
                      onClick={() => setReviewOrder(order)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 px-3 py-2 text-[11px] font-bold text-white dark:text-slate-900 transition-colors"
                    >
                      <Star className="h-3.5 w-3.5" />
                      Avaliar Entrega
                    </button>
                  </div>
                )}

                {/* Ações de Progressão de Estado (Admin / Controller) */}
                {(!isClient && !isStaff) && (order.status as string) !== 'cancelado' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {order.status === 'recebido' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleChangeStatus(order, 'em_preparacao')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-sky-100 dark:bg-sky-900/30 px-3 py-2 text-xs font-bold text-sky-800 dark:text-sky-400 transition-colors"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>Preparar</span>
                      </button>
                    )}

                    {order.status === 'em_preparacao' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleChangeStatus(order, 'pronto')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 px-3 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-400 transition-colors"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        <span>Pronto / A Caminho</span>
                      </button>
                    )}

                    {order.status === 'pronto' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleChangeStatus(order, 'entregue')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-400 transition-colors"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Entregue</span>
                      </button>
                    )}

                    {!isOrderSettled(order) && (order.status as string) !== 'cancelado' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleChangeStatus(order, order.status, true)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-bold text-white dark:text-slate-900 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirmar Pagamento</span>
                      </button>
                    )}
                  </div>
                )}
                {(!isClient && !isStaff) && (order.status as string) !== 'cancelado' && order.status !== 'entregue' && (
                   <div className="mt-2 text-center">
                    <button
                      onClick={() => handleChangeStatus(order, 'cancelado')}
                      className="text-[10px] font-bold uppercase tracking-wider text-rose-500 hover:underline"
                    >
                      Cancelar Pedido
                    </button>
                   </div>
                )}
              </article>
            );
          })
        )}
          </>
        )}
      </main>

      {/* Botão de Ação '+' Flutuante na zona inferior acima da barra de navegação */}
      {(!isClient && !isStaff) && (
        <button
          type="button"
          onClick={() => setIsManualModalOpen(true)}
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] right-4 sm:right-6 z-30 flex items-center justify-center gap-2 py-3 px-4.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white shadow-xl shadow-indigo-600/35 active:scale-95 transition-all cursor-pointer border border-indigo-400/40"
          title="Novo Pedido"
        >
          <Plus size={20} strokeWidth={2.5} />
          <span className="text-xs font-black uppercase tracking-wider">Novo Pedido</span>
        </button>
      )}



      {/* Modal de Edição Completa (Super Admin & Admin) */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          onClose={() => setEditingOrder(null)}
        />
      )}

      {/* Modal de Reversão de Pagamento (Controller) */}
      {revertingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 not-italic">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="font-black text-sm uppercase text-slate-900 dark:text-white">
              Reverter Liquidação de Pagamento
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              O pedido #{revertingOrder.orderCode} ({formatEur(revertingOrder.totalAmount)}) voltará ao estado de não pago.
            </p>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase text-slate-500 block">
                Novo Método / Condição:
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['numerario', 'mbway', 'multibanco', 'cartao', 'fiado'] as PaymentMethod[]).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setRevertPaymentMethod(pm)}
                    className={`p-2 rounded-xl text-center font-bold text-[11px] capitalize cursor-pointer transition-all ${
                      revertPaymentMethod === pm
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {pm === 'fiado' ? 'Fiado (Crédito)' : pm}
                  </button>
                ))}
              </div>
            </div>

            {revertPaymentMethod === 'fiado' && (
              <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/40 space-y-1.5">
                <label className="text-[10px] font-bold text-amber-900 dark:text-amber-200 block uppercase">
                  Data de Vencimento Obrigatória *
                </label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().split('T')[0]}
                  value={revertCreditDate}
                  onChange={(e) => setRevertCreditDate(e.target.value)}
                  className="w-full p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold"
                />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevertingOrder(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!user) return;
                  if (revertPaymentMethod === 'fiado') {
                    if (!revertCreditDate) {
                      showToast('A data de pagamento é obrigatória para fiado.', 'error');
                      return;
                    }
                    const due = new Date(revertCreditDate);
                    const today = new Date();
                    today.setHours(0,0,0,0);
                    if (Number.isNaN(due.getTime()) || due < today) {
                      showToast('A data de vencimento não pode ser anterior a hoje.', 'error');
                      return;
                    }
                  }

                  try {
                    await revertOrderPayment(revertingOrder, revertPaymentMethod, user, revertCreditDate);
                    showToast('Pagamento revertido com sucesso!', 'success');
                    setRevertingOrder(null);
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Erro ao reverter pagamento.', 'error');
                  }
                }}
                className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                Confirmar Reversão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Ajuste de Vencimento de Crédito (Controller) */}
      {adjustingCreditOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 not-italic">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="font-black text-sm uppercase text-slate-900 dark:text-white">
              Ajustar Vencimento do Crédito
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Alterar a data acordada para liquidação do pedido #{adjustingCreditOrder.orderCode}.
            </p>

            <input
              type="date"
              required
              min={new Date().toISOString().split('T')[0]}
              value={adjustCreditDate}
              onChange={(e) => setAdjustCreditDate(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white font-mono"
            />

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustingCreditOrder(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!user) return;
                  if (!adjustCreditDate) {
                    showToast('A data de pagamento é obrigatória.', 'error');
                    return;
                  }
                  const due = new Date(adjustCreditDate);
                  const today = new Date();
                  today.setHours(0,0,0,0);
                  if (Number.isNaN(due.getTime()) || due < today) {
                    showToast('A data não pode ser anterior a hoje.', 'error');
                    return;
                  }

                  try {
                    await updateCreditDueDate(adjustingCreditOrder, adjustCreditDate, user);
                    showToast('Data de vencimento atualizada com sucesso!', 'success');
                    setAdjustingCreditOrder(null);
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Erro ao atualizar data.', 'error');
                  }
                }}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                Guardar Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Reatribuição de Controller (Admin / Super Admin) */}
      {reassigningOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="font-black text-sm uppercase text-slate-900 dark:text-white">
              Atribuir / Reatribuir Controller
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Selecione o Controller responsável pela encomenda #{reassigningOrder.orderCode}.
            </p>

            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {controllersPool.map((c) => {
                const isCurrent = (reassigningOrder.assignedControllerId || reassigningOrder.controllerId) === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={async () => {
                      try {
                        await reassignOrderController(reassigningOrder, c, user);
                        showToast(`Encomenda reatribuída a ${c.name}!`, 'success');
                        setReassigningOrder(null);
                      } catch (err) {
                        console.error('[reassignOrderController] Erro ao reatribuir:', err);
                        showToast(err instanceof Error ? err.message : 'Erro ao reatribuir encomenda.', 'error');
                      }
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left text-xs font-bold transition-all flex justify-between items-center cursor-pointer ${
                      isCurrent
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span>{c.name} ({c.role === 'controller' ? 'Controller' : c.role === 'admin' ? 'Admin' : 'Super Admin'})</span>
                    {isCurrent && <span className="text-[10px] font-black uppercase text-indigo-600">Atual</span>}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setReassigningOrder(null)}
              className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Modal de "Pôr a Crédito" */}
      {creditOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="font-black text-sm uppercase text-slate-900 dark:text-white">Pôr a Crédito ("Fiado")</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Transformar o pedido #{creditOrderModal.orderCode} em crédito pendente. Indique a data de pagamento obrigatória.
            </p>
            <input
              type="date"
              required
              min={new Date().toISOString().split('T')[0]}
              value={creditModalDate}
              onChange={(e) => setCreditModalDate(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white"
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setCreditOrderModal(null); setCreditModalDate(''); }}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!user) return;
                  if (!creditModalDate) {
                    showToast('A data de pagamento é obrigatória.', 'error');
                    return;
                  }
                  const due = new Date(creditModalDate);
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  if (Number.isNaN(due.getTime()) || due < today) {
                    showToast('A data de pagamento não pode ser anterior ao dia de hoje.', 'error');
                    return;
                  }
                  
                  try {
                    await putOrderOnCredit(creditOrderModal, creditModalDate, user);
                    showToast('Pedido colocado a crédito ("fiado") com sucesso!', 'success');
                    setCreditOrderModal(null);
                    setCreditModalDate('');
                  } catch (e) {
                    showToast(e instanceof Error ? e.message : 'Erro ao colocar pedido a crédito.', 'error');
                  }
                }}
                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs shadow-sm transition-colors cursor-pointer"
              >
                Confirmar Crédito
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4 transition-all">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] shadow-2xl transition-colors">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Avaliar Pedido</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">Como correu a sua experiência com o pedido {reviewOrder.orderCode}?</p>
            
            <div className="flex justify-center gap-2 mb-6">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110 active:scale-95"
                >
                  <Star className={`h-8 w-8 ${star <= rating ? 'fill-orange-400 text-orange-400' : 'text-slate-200 dark:text-slate-700'}`} />
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Deixe um comentário opcional sobre a comida e a entrega..."
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-orange-500 mb-4 transition-colors"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setReviewOrder(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-3 text-sm font-bold text-slate-700 dark:text-slate-300 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSubmitReview}
                disabled={submittingReview}
                className="rounded-xl bg-orange-600 hover:bg-orange-500 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition-colors"
              >
                {submittingReview ? 'A enviar...' : 'Enviar Avaliação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};
