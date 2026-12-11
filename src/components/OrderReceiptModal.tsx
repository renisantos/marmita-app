import React from 'react';
import { MarmitaOrder } from '../types';
import { X, Printer, Share2 } from 'lucide-react';

interface Props {
  order: MarmitaOrder;
  onClose: () => void;
}

export const OrderReceiptModal: React.FC<Props> = ({ order, onClose }) => {
  const handlePrint = () => {
    window.print();
  };

  const handleShareWhatsApp = () => {
    const text = `*RECIBO MARMITA REAL*
Pedido: #${order.orderCode || order.id.slice(0, 6)}
Cliente: ${order.clientName}
Telemóvel: ${order.clientPhone}
Morada: ${order.address}, ${order.deliveryPostalCode || ''} ${order.deliveryLocality || ''}
Total: ${order.totalAmount?.toFixed(2)}€
Estado: ${order.paymentConfirmed ? 'PAGO' : 'PENDENTE'}
Obrigado pela preferência!`;

    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
        <div className="flex justify-between items-center border-b pb-3">
          <div>
            <h3 className="font-black text-sm uppercase">Recibo & Detalhes</h3>
            <span className="text-xs text-slate-400 font-mono">#${order.orderCode || order.id.slice(0, 6)}</span>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded-lg">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Cliente:</span>
            <span className="font-bold">{order.clientName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Telemóvel:</span>
            <span className="font-mono">{order.clientPhone}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Morada:</span>
            <span className="text-right max-w-[200px] truncate">{order.address}</span>
          </div>
          {order.deliveryZone && (
            <div className="flex justify-between">
              <span className="text-slate-500">Zona de Entrega:</span>
              <span className="font-bold">Zona {order.deliveryZone}</span>
            </div>
          )}
        </div>

        <div className="border-t border-b py-3 space-y-1.5 text-xs">
          {order.items?.map((it: any, idx: number) => (
            <div key={idx} className="flex justify-between">
              <span>{it.quantity}x {it.name}</span>
              <span className="font-mono">{(it.unitPrice * it.quantity).toFixed(2)}€</span>
            </div>
          ))}
          <div className="flex justify-between text-slate-500 pt-2 border-t">
            <span>Taxa de Entrega:</span>
            <span className="font-mono">{(order.deliveryFee || 0).toFixed(2)}€</span>
          </div>
          <div className="flex justify-between font-black text-sm pt-1">
            <span>Total:</span>
            <span className="font-mono text-emerald-600">{(order.totalAmount || 0).toFixed(2)}€</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handlePrint}
            className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
          >
            <Printer size={14} /> Imprimir Talão
          </button>
          <button
            onClick={handleShareWhatsApp}
            className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
          >
            <Share2 size={14} /> WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
};
