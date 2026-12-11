import React, { useState } from 'react';
import { X } from 'lucide-react';

interface Props {
  onClose: () => void;
  onOrderCreated: (order: any) => void;
}

export const NewManualOrderModal: React.FC<Props> = ({ onClose, onOrderCreated }) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'delivery' | 'takeaway'>('delivery');
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'paid'>('pending');
  const [notes, setNotes] = useState('');
  const [deliveryFee] = useState(2.5);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newOrder = {
      customerName,
      customerPhone,
      address: deliveryMode === 'delivery' ? address : 'Takeaway',
      deliveryMode,
      paymentStatus,
      notes,
      deliveryFee: deliveryMode === 'delivery' ? deliveryFee : 0,
      totalAmount: 15.0 + (deliveryMode === 'delivery' ? deliveryFee : 0),
      items: [{ name: 'Prato do Dia (Manual)', quantity: 1, price: 15.0 }],
      status: 'recebido',
      createdAt: new Date().toISOString(),
      orderOrigin: 'pos_operator'
    };
    onOrderCreated(newOrder);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex justify-between items-center border-b pb-3">
          <h3 className="font-black text-sm uppercase">+ Novo Pedido Manual (KDS)</h3>
          <button onClick={onClose}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">Cliente</label>
            <input 
              type="text" 
              required
              placeholder="Nome Completo" 
              value={customerName} 
              onChange={e => setCustomerName(e.target.value)} 
              className="w-full p-2 border rounded-xl" 
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Telemóvel</label>
            <input 
              type="text" 
              required
              placeholder="912 345 678" 
              value={customerPhone} 
              onChange={e => setCustomerPhone(e.target.value)} 
              className="w-full p-2 border rounded-xl" 
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-bold block mb-1">Modalidade</label>
              <select 
                value={deliveryMode} 
                onChange={e => setDeliveryMode(e.target.value as any)} 
                className="w-full p-2 border rounded-xl"
              >
                <option value="delivery">Entrega</option>
                <option value="takeaway">Takeaway</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Estado do Pagamento</label>
              <select 
                value={paymentStatus} 
                onChange={e => setPaymentStatus(e.target.value as any)} 
                className="w-full p-2 border rounded-xl font-bold"
              >
                <option value="pending">Pendente</option>
                <option value="paid">Pago</option>
              </select>
            </div>
          </div>

          {deliveryMode === 'delivery' && (
            <div>
              <label className="font-bold block mb-1">Morada de Entrega</label>
              <input 
                type="text" 
                required
                placeholder="Rua, Número, Andar" 
                value={address} 
                onChange={e => setAddress(e.target.value)} 
                className="w-full p-2 border rounded-xl" 
              />
            </div>
          )}

          <div>
            <label className="font-bold block mb-1">Notas / Instruções</label>
            <textarea 
              value={notes} 
              onChange={e => setNotes(e.target.value)} 
              placeholder="Sem cebola, troco para 20€..." 
              className="w-full p-2 border rounded-xl" 
              rows={2}
            />
          </div>

          <button 
            type="submit" 
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl mt-2"
          >
            Gravar Pedido no KDS
          </button>
        </form>
      </div>
    </div>
  );
};
