import React, { useMemo } from 'react';
import { ChefHat, CheckCircle2, PlayCircle } from 'lucide-react';
import type { MarmitaOrder, OrderStatus } from '../types';
import { updateOrderStatus } from '../services/dataService';
import { useToast } from '../contexts/ToastContext';

interface KitchenKdsViewProps {
  orders: MarmitaOrder[];
}

export const KitchenKdsView: React.FC<KitchenKdsViewProps> = ({ orders }) => {
  const { showToast } = useToast();

  const activeOrders = useMemo(() => {
    return orders.filter(
      (o) => o.status === 'recebido' || o.status === 'em_preparacao' || o.status === 'pronto'
    );
  }, [orders]);

  const productionAggregates = useMemo(() => {
    const map = new Map<string, {
      dishId: string;
      name: string;
      totalQuantity: number;
      pending: number;
      preparing: number;
      ready: number;
      observations: string[];
    }>();

    activeOrders.forEach(o => {
      o.items.forEach(item => {
        if (!map.has(item.dishId)) {
          map.set(item.dishId, {
            dishId: item.dishId,
            name: item.name,
            totalQuantity: 0,
            pending: 0,
            preparing: 0,
            ready: 0,
            observations: []
          });
        }
        const prod = map.get(item.dishId)!;
        prod.totalQuantity += item.quantity;
        
        if (o.status === 'recebido') prod.pending += item.quantity;
        if (o.status === 'em_preparacao') prod.preparing += item.quantity;
        if (o.status === 'pronto') prod.ready += item.quantity;

        if (item.observations) {
          prod.observations.push(`Pedido #${o.orderCode}: ${item.observations}`);
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
  }, [activeOrders]);

  const advanceStatus = async (order: MarmitaOrder, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatus(order, nextStatus);
      showToast(`Pedido atualizado para ${nextStatus}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Erro ao atualizar pedido.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center gap-2 mb-4">
        <ChefHat className="text-orange-500" />
        <h1 className="text-xl font-black text-slate-900 dark:text-white">KDS • Produção</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {productionAggregates.map(prod => (
          <div key={prod.dishId} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="flex justify-between items-start gap-2 mb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{prod.name}</h2>
              <span className="text-2xl font-black text-orange-600 tabular-nums bg-orange-50 dark:bg-orange-900/30 px-3 py-1 rounded-xl">
                {prod.totalQuantity}
              </span>
            </div>
            
            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
              <span className="text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg">P: {prod.pending}</span>
              <span className="text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded-lg">E: {prod.preparing}</span>
              <span className="text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-1 rounded-lg">R: {prod.ready}</span>
            </div>

            {prod.observations.length > 0 && (
              <div className="mt-3 p-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <p className="text-[10px] font-bold text-amber-800 dark:text-amber-400 mb-1 uppercase tracking-wider">Notas Especiais:</p>
                <ul className="text-xs text-amber-900 dark:text-amber-200 space-y-1 list-disc pl-4">
                  {prod.observations.map((obs, i) => <li key={i}>{obs}</li>)}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>

      <h2 className="text-lg font-black text-slate-900 dark:text-white mt-8 mb-4">Pedidos Ativos</h2>
      <div className="space-y-3">
        {activeOrders.map(order => (
          <div key={order.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center">
            <div>
              <p className="font-bold text-slate-900 dark:text-white text-sm">
                #{order.orderCode} • {order.clientName}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
              </p>
            </div>
            <div className="flex gap-2">
              {order.status === 'recebido' && (
                <button onClick={() => advanceStatus(order, 'em_preparacao')} className="px-3 py-1.5 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 font-bold text-xs rounded-lg flex items-center gap-1">
                  <PlayCircle size={14} /> Iniciar
                </button>
              )}
              {order.status === 'em_preparacao' && (
                <button onClick={() => advanceStatus(order, 'pronto')} className="px-3 py-1.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-bold text-xs rounded-lg flex items-center gap-1">
                  <CheckCircle2 size={14} /> Pronto
                </button>
              )}
              <span className={`px-2 py-1 rounded text-[10px] font-black uppercase ${
                order.status === 'recebido' ? 'bg-slate-100 text-slate-700' :
                order.status === 'em_preparacao' ? 'bg-blue-100 text-blue-700' :
                'bg-emerald-100 text-emerald-700'
              }`}>
                {order.status.replace('_', ' ')}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
