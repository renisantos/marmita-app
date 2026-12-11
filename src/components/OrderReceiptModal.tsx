import React from 'react';
import { MarmitaOrder, OrderItem } from '../types';
import { X, Printer, Share2, Calendar, Edit3 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatEur, formatPaymentMethodLabel, isOrderSettled, normalizeDeliveryZone } from '../utils/format';

interface Props {
  order: MarmitaOrder;
  onClose: () => void;
  onEditOrder?: (order: MarmitaOrder) => void;
}

export const OrderReceiptModal: React.FC<Props> = ({ order, onClose, onEditOrder }) => {
  const { isAdmin, isSuperAdmin } = useAuth();
  const handlePrint = () => {
    window.print();
  };

  const isFiado = order.paymentMethod === 'fiado';
  const settled = isOrderSettled(order);

  const handleShareWhatsApp = () => {
    const text = `*RECIBO MARMITA REAL*
Pedido: #${order.orderCode || order.id.slice(0, 6)}
Cliente: ${order.clientName}
Telemóvel: ${order.clientPhone || '—'}
Morada: ${order.address || 'Takeaway (Santo Amaro, Oeiras)'}
Total: ${formatEur(order.totalAmount)}
Método: ${formatPaymentMethodLabel(order.paymentMethod)}${isFiado && order.creditDueDate ? ` (Vencimento: ${order.creditDueDate})` : ''}
Estado: ${settled ? 'PAGO / LIQUIDADO' : 'PENDENTE DE PAGAMENTO'}
Obrigado pela preferência!`;

    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:bg-transparent print:p-0 print:inset-auto">
      <div 
        id="marmita-receipt-print-area"
        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 not-italic tabular-nums print:shadow-none print:border-none print:max-w-none print:w-full print:p-0 print:m-0 print:bg-white print:text-black"
      >
        {/* Header do Recibo */}
        <div className="flex justify-between items-start border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <span className="text-[10px] font-black tracking-wider uppercase text-orange-600 dark:text-orange-500 block">
              Marmita Real • Santo Amaro, Oeiras
            </span>
            <h3 className="font-black text-base uppercase tracking-tight text-slate-900 dark:text-white print:text-black">
              Talão de Venda / Recibo
            </h3>
            <span className="text-xs text-slate-400 font-mono font-bold">
              #{order.orderCode || order.id.slice(0, 6)}
            </span>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors print:hidden cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Dados do Cliente e Entrega */}
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-slate-500 dark:text-slate-400">Cliente:</span>
            <span className="font-bold text-slate-900 dark:text-white print:text-black">{order.clientName}</span>
          </div>
          {order.clientPhone && (
            <div className="flex justify-between items-center">
              <span className="text-slate-500 dark:text-slate-400">Telemóvel:</span>
              <span className="font-mono font-medium">{order.clientPhone}</span>
            </div>
          )}
          <div className="flex justify-between items-start gap-2">
            <span className="text-slate-500 dark:text-slate-400 shrink-0">Morada:</span>
            <span className="text-right font-medium max-w-[220px] truncate">
              {order.address ? `${order.address}, ${order.deliveryPostalCode || ''} ${order.deliveryLocality || ''}` : 'Takeaway (Oeiras)'}
            </span>
          </div>
          {order.deliveryZone && (
            <div className="flex justify-between items-center">
              <span className="text-slate-500 dark:text-slate-400">Zona de Entrega:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 print:text-black">
                {normalizeDeliveryZone(order.deliveryZone)}
              </span>
            </div>
          )}
          {(order.assignedControllerName || order.controllerName) && (
            <div className="flex justify-between items-center">
              <span className="text-slate-500 dark:text-slate-400">Controller Atribuído:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 print:text-black">
                {order.assignedControllerName || order.controllerName}
              </span>
            </div>
          )}
          <div className="flex justify-between items-center">
            <span className="text-slate-500 dark:text-slate-400">Método de Pagamento:</span>
            <span className="font-bold text-slate-900 dark:text-white print:text-black">
              {formatPaymentMethodLabel(order.paymentMethod)}
            </span>
          </div>
          {isFiado && order.creditDueDate && (
            <div className="flex justify-between items-center rounded-lg bg-amber-50 dark:bg-amber-950/40 p-1.5 text-amber-800 dark:text-amber-300 print:bg-slate-100 print:text-black">
              <span className="font-semibold flex items-center gap-1">
                <Calendar size={11} /> Vencimento Crédito:
              </span>
              <span className="font-bold font-mono">{order.creditDueDate}</span>
            </div>
          )}
          <div className="flex justify-between items-center">
            <span className="text-slate-500 dark:text-slate-400">Estado de Pagamento:</span>
            <span className={`font-black uppercase text-[11px] ${
              settled ? 'text-emerald-600 dark:text-emerald-400' : 'text-orange-600 dark:text-orange-400'
            }`}>
              {settled ? 'PAGO / LIQUIDADO' : 'PENDENTE DE PAGAMENTO'}
            </span>
          </div>
        </div>

        {/* Itens do Pedido */}
        <div className="border-t border-b border-slate-100 dark:border-slate-800 py-3 space-y-2 text-xs">
          <div className="space-y-1.5">
            {order.items?.map((it: OrderItem, idx: number) => (
              <div key={idx} className="flex justify-between items-center">
                <span className="font-medium">
                  <strong>{it.quantity}x</strong> {it.name}
                </span>
                <span className="font-mono font-bold">
                  {formatEur((it.unitPrice || 0) * (it.quantity || 1))}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 text-slate-600 dark:text-slate-400">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span className="font-mono">{formatEur(order.subtotalAmount || (order.totalAmount - (order.deliveryFee || 0)))}</span>
            </div>
            <div className="flex justify-between">
              <span>Taxa de Entrega:</span>
              <span className="font-mono">{formatEur(order.deliveryFee || 0)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                <span>Desconto Promo:</span>
                <span className="font-mono">-{formatEur(order.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-black text-sm text-slate-900 dark:text-white pt-1.5 border-t border-slate-200 dark:border-slate-700 print:text-black">
              <span>Total a Liquidar:</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 print:text-black">
                {formatEur(order.totalAmount || 0)}
              </span>
            </div>
          </div>
        </div>

        {/* Rodapé do Recibo */}
        <div className="text-[10px] text-slate-400 dark:text-slate-500 text-center leading-relaxed">
          Obrigado pela preferência! Confeção caseira diária com ingredientes frescos.
        </div>

        {/* Ações / Botões (Ocultados na Impressão) */}
        <div className="space-y-2 pt-2 print:hidden">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer size={14} /> Imprimir Talão
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Share2 size={14} /> WhatsApp
            </button>
          </div>

          {(isAdmin || isSuperAdmin) && onEditOrder && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditOrder(order);
              }}
              className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-indigo-200/80 dark:border-indigo-800/80"
            >
              <Edit3 size={13} /> Editar Encomenda (Admin)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
