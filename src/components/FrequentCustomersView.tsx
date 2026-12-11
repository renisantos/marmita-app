import React, { useState, useEffect } from 'react';
import { collection, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { FrequentCustomer } from '../utils/frequentCustomers';
import { Search, Phone, MapPin, Edit2, ShoppingBag, X } from 'lucide-react';

interface Props {
  onSelectCustomerForOrder: (c: FrequentCustomer) => void;
}

export const FrequentCustomersView: React.FC<Props> = ({ onSelectCustomerForOrder }) => {
  const [customers, setCustomers] = useState<FrequentCustomer[]>([]);
  const [search, setSearch] = useState('');
  const [editingCustomer, setEditingCustomer] = useState<FrequentCustomer | null>(null);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    if (!db) return;
    const snap = await getDocs(collection(db, 'customers'));
    const list: FrequentCustomer[] = [];
    snap.forEach((d) => list.push({ id: d.id, ...d.data() } as FrequentCustomer));
    setCustomers(list);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || !editingCustomer.id) return;
    if (!db) return;
    await updateDoc(doc(db, 'customers', editingCustomer.id), {
      lastAddress: editingCustomer.lastAddress,
      lastPostalCode: editingCustomer.lastPostalCode,
      lastCity: editingCustomer.lastCity,
      notes: editingCustomer.notes || '',
    });
    setEditingCustomer(null);
    loadCustomers();
  };

  const filtered = customers.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) || 
    c.phone.includes(search)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-800">Clientes Frequentes</h2>
          <p className="text-xs text-slate-500 font-medium">Histórico, preferências e moradas dos clientes</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nome ou telemóvel..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(c => (
          <div key={c.phone} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex justify-between items-start">
                <span className="font-bold text-sm text-slate-800">{c.name}</span>
                <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold">
                  {c.ordersCount} pedidos
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Phone size={12} /> {c.phone}
              </div>
              {c.lastAddress && (
                <div className="flex items-start gap-1.5 text-xs text-slate-500">
                  <MapPin size={12} className="shrink-0 mt-0.5" />
                  <span>{c.lastAddress}, {c.lastPostalCode} {c.lastCity}</span>
                </div>
              )}
              {c.notes && (
                <div className="text-[11px] bg-amber-50 text-amber-700 p-2 rounded-lg">
                  {c.notes}
                </div>
              )}
            </div>

            <div className="flex gap-2 mt-4 pt-3 border-t border-slate-50">
              <button
                onClick={() => setEditingCustomer(c)}
                className="flex-1 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1"
              >
                <Edit2 size={12} /> Editar
              </button>
              <button
                onClick={() => onSelectCustomerForOrder(c)}
                className="flex-1 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg flex items-center justify-center gap-1"
              >
                <ShoppingBag size={12} /> + Novo Pedido
              </button>
            </div>
          </div>
        ))}
      </div>

      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Editar {editingCustomer.name}</h3>
              <button onClick={() => setEditingCustomer(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Morada</label>
                <input
                  type="text"
                  value={editingCustomer.lastAddress || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, lastAddress: e.target.value })}
                  className="w-full text-xs p-2 border rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Código Postal</label>
                  <input
                    type="text"
                    value={editingCustomer.lastPostalCode || ''}
                    onChange={(e) => setEditingCustomer({ ...editingCustomer, lastPostalCode: e.target.value })}
                    className="w-full text-xs p-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Localidade</label>
                  <input
                    type="text"
                    value={editingCustomer.lastCity || ''}
                    onChange={(e) => setEditingCustomer({ ...editingCustomer, lastCity: e.target.value })}
                    className="w-full text-xs p-2 border rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Notas Fixas</label>
                <textarea
                  value={editingCustomer.notes || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, notes: e.target.value })}
                  className="w-full text-xs p-2 border rounded-lg"
                  rows={2}
                />
              </div>
              <button type="submit" className="w-full py-2 bg-indigo-600 text-white font-bold text-xs rounded-lg">
                Salvar Alterações
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
