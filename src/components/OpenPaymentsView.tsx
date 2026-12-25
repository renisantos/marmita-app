import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  AlertTriangle, 
  Search, 
  ShieldCheck, 
  FileText, 
  Bell, 
  Calendar,
  Check,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { approveCreditOrder, settleCreditOrder } from '../services/dataService';
import {
  formatDateTimePt,
  formatEur,
  formatPaymentMethodLabel,
  getOrderOpenAmount,
  isCreditOverdue,
  isOrderOpenCredit,
  isOrderSettled,
} from '../utils/format';
import type { MarmitaOrder } from '../types';

interface Props {
  orders: MarmitaOrder[];
  onOpenReceipt: (order: MarmitaOrder) => void;
}

export const OpenPaymentsView: React.FC<Props> = ({ orders, onOpenReceipt }) => {
  const { user, isController, isAdmin, isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'fiado' | 'overdue'>('all');
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Filter orders that are not settled and not cancelled
  const openOrders = useMemo(() => {
    return orders.filter(
      (o) => !isOrderSettled(o) && o.status !== 'cancelado' && getOrderOpenAmount(o) > 0
    );
  }, [orders]);

  // Find overdue orders
  const overdueOrders = useMemo(() => {
    return openOrders.filter((o) => isCreditOverdue(o.creditDueDate, isOrderSettled(o)));
  }, [openOrders]);

  const fiadoOpenOrders = useMemo(() => {
    return openOrders.filter((o) => isOrderOpenCredit(o));
  }, [openOrders]);

  // Push Notifications with Strict Deduplication (sessionStorage)
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Load already notified IDs from sessionStorage
    try {
      const stored = sessionStorage.getItem('marmita_notified_overdue_ids');
      if (stored) {
        JSON.parse(stored).forEach((id: string) => notifiedIdsRef.current.add(id));
      }
    } catch {
      // ignore
    }

    if (overdueOrders.length === 0) return;

    // Check newly discovered overdue orders
    const newlyOverdue = overdueOrders.filter((o) => !notifiedIdsRef.current.has(o.id));

    if (newlyOverdue.length > 0) {
      newlyOverdue.forEach((o) => notifiedIdsRef.current.add(o.id));
      try {
        sessionStorage.setItem(
          'marmita_notified_overdue_ids',
          JSON.stringify(Array.from(notifiedIdsRef.current))
        );
      } catch {
        // ignore
      }

      // Check notification permissions
      if ('Notification' in window && Notification.permission === 'granted') {
        const first = newlyOverdue[0];
        new Notification('Marmita App • Pagamento em Atraso', {
          body: `${first.clientName} tem ${formatEur(first.totalAmount)} vencido desde ${first.creditDueDate || 'data limite'}. (${newlyOverdue.length} em atraso)`,
          icon: '/icon.png',
        });
      } else {
        showToast(
          `Atenção: ${newlyOverdue.length} pagamento(s) a crédito ultrapassaram a data limite!`,
          'info'
        );
      }
    }
  }, [overdueOrders, showToast]);

  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        showToast('Notificações de pagamentos em atraso ativadas!', 'success');
      }
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return openOrders.filter((o) => {
      if (filterType === 'fiado' && !isOrderOpenCredit(o)) return false;
      if (filterType === 'overdue' && !isCreditOverdue(o.creditDueDate, isOrderSettled(o))) return false;
      if (q) {
        const matchName = o.clientName.toLowerCase().includes(q);
        const matchCode = o.orderCode.toLowerCase().includes(q);
        const matchPhone = (o.clientPhone || '').includes(q);
        if (!matchName && !matchCode && !matchPhone) return false;
      }
      return true;
    });
  }, [openOrders, filterType, search]);

  const totalOpenValue = useMemo(() => {
    return openOrders.reduce((sum, o) => sum + getOrderOpenAmount(o), 0);
  }, [openOrders]);

  const totalFiadoValue = useMemo(() => {
    return fiadoOpenOrders.reduce((sum, o) => sum + getOrderOpenAmount(o), 0);
  }, [fiadoOpenOrders]);

  const totalOverdueValue = useMemo(() => {
    return overdueOrders.reduce((sum, o) => sum + getOrderOpenAmount(o), 0);
  }, [overdueOrders]);

  const handleApproveCredit = async (order: MarmitaOrder) => {
    if (!user) return;
    setProcessingId(order.id);
    try {
      await approveCreditOrder(order, user);
      showToast(`Crédito aprovado para ${order.clientName}!`, 'success');
    } catch (err) {
      console.error('[OpenPaymentsView] Erro ao aprovar crédito:', err);
      const msg = err instanceof Error ? err.message : 'Permissão negada ou falha de rede.';
      showToast(`Erro ao aprovar crédito: ${msg}`, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSettlePayment = async (order: MarmitaOrder) => {
    const openAmount = getOrderOpenAmount(order);
    if (!window.confirm(`Confirmar liquidação do pagamento de ${formatEur(openAmount)} de ${order.clientName}?`)) {
      return;
    }
    setProcessingId(order.id);
    try {
      await settleCreditOrder(order, user);
      showToast(`Pagamento de ${order.clientName} liquidado com sucesso!`, 'success');
    } catch (err) {
      console.error('[OpenPaymentsView] Erro ao liquidar pagamento:', err);
      const msg = err instanceof Error ? err.message : 'Permissão negada ou falha de escrita no Firestore.';
      showToast(`Erro ao liquidar pagamento: ${msg}`, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4 not-italic">
      {/* Alerta de Vencidos */}
      {overdueOrders.length > 0 && (
        <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/40 p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500 text-white shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h4 className="font-black text-rose-900 dark:text-rose-200 text-xs sm:text-sm uppercase tracking-tight">
                {overdueOrders.length} {overdueOrders.length === 1 ? 'Pagamento a Crédito em Atraso' : 'Pagamentos a Crédito em Atraso'}!
              </h4>
              <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                Total em atraso: <strong className="tabular-nums font-black">{formatEur(totalOverdueValue)}</strong>
              </p>
            </div>
          </div>

          {'Notification' in window && Notification.permission !== 'granted' && (
            <button
              onClick={requestNotificationPermission}
              className="py-1.5 px-3 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center gap-1.5 shadow-2xs hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <Bell size={13} /> Ativar Notificações Push
            </button>
          )}
        </div>
      )}

      {/* KPI Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Total em Aberto
          </span>
          <p className="text-base sm:text-xl font-black text-slate-900 dark:text-white tabular-nums">
            {formatEur(totalOpenValue)}
          </p>
          <span className="text-[10px] text-slate-500 block">
            {openOrders.length} pedidos pendentes
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-3.5 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
            A Crédito ("Fiado")
          </span>
          <p className="text-base sm:text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {formatEur(totalFiadoValue)}
          </p>
          <span className="text-[10px] text-amber-700 dark:text-amber-400 block tabular-nums">
            {fiadoOpenOrders.length} {fiadoOpenOrders.length === 1 ? 'pedido em aberto' : 'pedidos em aberto'}
          </span>
        </div>

        <div className={`col-span-2 sm:col-span-1 rounded-2xl p-3.5 space-y-1 border ${
          overdueOrders.length > 0 
            ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800' 
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        }`}>
          <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
            Vencidos / Em Atraso
          </span>
          <p className="text-base sm:text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
            {formatEur(totalOverdueValue)}
          </p>
          <span className="text-[10px] text-rose-600 dark:text-rose-400 font-bold block">
            {overdueOrders.length} pagamentos expirados
          </span>
        </div>
      </div>

      {/* Filtros e Busca */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setFilterType('all')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filterType === 'all'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Todos ({openOrders.length})
          </button>
          <button
            onClick={() => setFilterType('fiado')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
              filterType === 'fiado'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Apenas Fiado ({fiadoOpenOrders.length})
          </button>
          <button
            onClick={() => setFilterType('overdue')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filterType === 'overdue'
                ? 'bg-rose-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
            }`}
          >
            Em Atraso ({overdueOrders.length})
          </button>
        </div>

        <div className="relative min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Pesquisar cliente ou pedido..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Lista de Registos */}
      <div className="space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs font-medium text-slate-500">
            Nenhum registo pendente de pagamento encontrado.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isFiado = isOrderOpenCredit(order);
            const isOverdue = isCreditOverdue(order.creditDueDate, isOrderSettled(order));
            const isProcessing = processingId === order.id;
            const openAmount = getOrderOpenAmount(order);

            return (
              <div
                key={order.id}
                className={`rounded-2xl border p-4 transition-all bg-white dark:bg-slate-900 ${
                  isOverdue
                    ? 'border-rose-400 dark:border-rose-800 shadow-xs'
                    : isFiado
                    ? 'border-amber-300 dark:border-amber-800/80'
                    : 'border-slate-200/90 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Informações Principais */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {order.clientName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {order.orderCode}
                      </span>
                      {isFiado ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                          Crédito ("Fiado")
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {formatPaymentMethodLabel(order.paymentMethod)}
                        </span>
                      )}

                      {/* Status de Aprovação do Crédito */}
                      {isFiado && (
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          order.creditStatus === 'approved'
                            ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300'
                            : 'bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300'
                        }`}>
                          {order.creditStatus === 'approved' ? 'Crédito Aprovado' : 'Aguardando Aprovação'}
                        </span>
                      )}

                      {/* Badge de Atraso */}
                      {isOverdue && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-rose-600 text-white animate-bounce">
                          ⚠️ Em Atraso
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                      {order.clientPhone && (
                        <span>Tel: <strong className="font-mono text-slate-700 dark:text-slate-300">{order.clientPhone}</strong></span>
                      )}
                      <span className="flex items-center gap-1">
                        <Calendar size={12} className={isOverdue ? 'text-rose-500' : 'text-slate-400'} />
                        <span>
                          {order.creditDueDate
                            ? `Vencimento: ${order.creditDueDate}`
                            : `Criado em: ${formatDateTimePt(order.createdAt)}`}
                        </span>
                      </span>
                      {order.address && (
                        <span className="truncate max-w-[200px]">Morada: {order.address}</span>
                      )}
                      <span className="text-[10px] text-slate-400">
                        Controller: <strong className="text-slate-700 dark:text-slate-300 font-bold">{order.assignedControllerName || order.controllerName || 'Pendente de Alocação'}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Valor e Ações */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                    <div className="text-left sm:text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Por Cobrar
                      </span>
                      <span className={`text-base font-black tabular-nums ${
                        isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                      }`}>
                        {formatEur(openAmount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        title="Ver Recibo"
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <FileText size={15} />
                      </button>

                      {/* Botão de Aprovação de Crédito */}
                      {isFiado && order.creditStatus !== 'approved' && (isController || isAdmin || isSuperAdmin) && (
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleApproveCredit(order)}
                          className="py-1.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-all disabled:opacity-50"
                        >
                          <ShieldCheck size={13} />
                          <span>Aprovar</span>
                        </button>
                      )}

                      {/* Botão de Liquidação */}
                      {(() => {
                        const userId = String(user?.id || '').trim();
                        const userPhone = String((user as any)?.phone || '').replace(/\D+/g, '');
                        const orderPhone = String((order as any)?.clientPhone || '').replace(/\D+/g, '');
                        const isOwnOrder =
                          Boolean(userId) &&
                          (String(order.clientId || '') === userId ||
                            String((order as any).userId || '') === userId ||
                            (userPhone.length >= 6 && orderPhone === userPhone));
                        const isControllerOwnOrder = user?.role === 'controller' && isOwnOrder;
                        if (isControllerOwnOrder) return null;
                        return (
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => handleSettlePayment(order)}
                            className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-all disabled:opacity-50"
                          >
                            <Check size={13} />
                            <span>Liquidar</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
