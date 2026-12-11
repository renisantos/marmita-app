import React, { useMemo } from 'react';
import { MapPin, Navigation, CheckCircle2, Navigation2 } from 'lucide-react';
import type { MarmitaOrder } from '../types';
import { sortOrdersForDeliveryRoute } from '../utils/deliveryCalculator';
import { updateOrderStatus } from '../services/dataService';
import { useToast } from '../contexts/ToastContext';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

interface CourierRouteViewProps {
  orders: MarmitaOrder[];
}

export const CourierRouteView: React.FC<CourierRouteViewProps> = ({ orders }) => {
  const { showToast } = useToast();

  const activeDeliveries = useMemo(() => {
    const filtered = orders.filter(o => o.deliveryMode === 'delivery' && (o.status === 'pronto' || o.status === 'em_preparacao' || o.status === 'recebido'));
    return sortOrdersForDeliveryRoute(filtered);
  }, [orders]);

  const completeDelivery = async (order: MarmitaOrder) => {
    try {
      if (typeof window !== 'undefined' && (window as any).Capacitor?.isNativePlatform()) {
        await Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
      }
      await updateOrderStatus(order, 'entregue');
      showToast(`Entrega #${order.orderCode} concluída!`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Erro ao finalizar entrega.', 'error');
    }
  };

  const openAppleMaps = (address: string) => {
    window.open(`https://maps.apple.com/?daddr=${encodeURIComponent(address)}`, '_blank');
  };

  const openWaze = (address: string) => {
    window.open(`https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`, '_blank');
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center gap-2 mb-4">
        <MapPin className="text-orange-500" />
        <h1 className="text-xl font-black text-slate-900 dark:text-white">Rota do Estafeta</h1>
      </div>

      <div className="space-y-4">
        {activeDeliveries.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">Nenhuma entrega pendente.</p>
        ) : (
          activeDeliveries.map((order, index) => (
            <div key={order.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 left-0 w-2 h-full bg-orange-500" />
              
              <div className="flex justify-between items-start mb-2 pl-3">
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-lg">Paragem {index + 1}</h3>
                  <p className="text-xs text-slate-500 font-bold tabular-nums">#{order.orderCode} • {order.clientName}</p>
                </div>
                <div className="text-right">
                  <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">{order.deliveryZone}</span>
                  <span className="block text-[10px] text-slate-400 tabular-nums">{order.estimatedDistanceKm?.toFixed(1)} km</span>
                </div>
              </div>

              <div className="pl-3 mb-4">
                <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg font-medium">
                  {order.deliveryLocality || 'Morada não especificada'}
                </p>
                {order.clientPhone && (
                  <p className="text-xs text-slate-500 mt-1 tabular-nums font-mono">📞 {order.clientPhone}</p>
                )}
              </div>

              <div className="pl-3 grid grid-cols-2 gap-2 mb-3">
                <button
                  onClick={() => openAppleMaps(order.deliveryLocality || '')}
                  className="flex items-center justify-center gap-1.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 text-xs font-bold rounded-xl transition-colors"
                >
                  <Navigation size={14} /> Apple Maps
                </button>
                <button
                  onClick={() => openWaze(order.deliveryLocality || '')}
                  className="flex items-center justify-center gap-1.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400 text-xs font-bold rounded-xl transition-colors"
                >
                  <Navigation2 size={14} /> Waze
                </button>
              </div>

              <div className="pl-3 border-t border-slate-100 dark:border-slate-800 pt-3 flex justify-between items-center">
                <span className={`px-2 py-1 rounded text-[10px] font-black uppercase ${
                  order.status === 'pronto' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}>
                  {order.status}
                </span>
                
                <button
                  onClick={() => completeDelivery(order)}
                  disabled={order.status !== 'pronto'}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 text-white font-black text-xs rounded-xl shadow-sm transition-all"
                >
                  <CheckCircle2 size={14} /> Entregue
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
