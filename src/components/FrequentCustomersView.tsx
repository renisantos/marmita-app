import React, { useState, useEffect } from 'react';
import { collection, getDocs, updateDoc, doc, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { FrequentCustomer } from '../utils/frequentCustomers';
import { Search, Phone, MapPin, Edit2, ShoppingBag, X, UserPlus } from 'lucide-react';
import { formatEur } from '../utils/format';

interface Props {
  onSelectCustomerForOrder: (c: FrequentCustomer) => void;
}

export const FrequentCustomersView: React.FC<Props> = ({ onSelectCustomerForOrder }) => {
  const [customers, setCustomers] = useState<FrequentCustomer[]>([]);
  const [search, setSearch] = useState('');
  const [editingCustomer, setEditingCustomer] = useState<FrequentCustomer | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // New Customer Form State
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPostalCode, setNewPostalCode] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    if (!db) return;
    try {
      const snap = await getDocs(collection(db, 'customers'));
      const list: FrequentCustomer[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as FrequentCustomer));
      list.sort((a, b) => (b.ordersCount || 0) - (a.ordersCount || 0));
      setCustomers(list);
    } catch {
      // fallback
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || !editingCustomer.id) return;
    if (!db) return;
    try {
      await updateDoc(doc(db, 'customers', editingCustomer.id), {
        name: editingCustomer.name,
        lastAddress: editingCustomer.lastAddress || '',
        lastPostalCode: editingCustomer.lastPostalCode || '',
        lastCity: editingCustomer.lastCity || '',
        notes: editingCustomer.notes || '',
      });
      setEditingCustomer(null);
      void loadCustomers();
    } catch {
      // error handling
    }
  };

  const handleCreateNewCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = newPhone.replace(/\D/g, '');
    if (!cleanPhone || !newName.trim()) return;
    if (!db) return;

    try {
      const customerDoc: FrequentCustomer = {
        name: newName.trim(),
        phone: cleanPhone,
        ordersCount: 0,
        totalSpent: 0,
        lastOrderAt: Timestamp.now(),
        lastAddress: newAddress.trim(),
        lastPostalCode: newPostalCode.trim(),
        lastCity: newCity.trim(),
        notes: newNotes.trim(),
      };
      await setDoc(doc(db, 'customers', cleanPhone), customerDoc, { merge: true });
      setIsCreatingNew(false);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
      setNewPostalCode('');
      setNewCity('');
      setNewNotes('');
      void loadCustomers();
    } catch {
      // error handling
    }
  };

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      (c.lastAddress || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4 not-italic">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white uppercase tracking-tight">
            Clientes Frequentes ({customers.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Base de dados consolidada com preferências, moradas e histórico
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar por nome ou tel..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsCreatingNew(true)}
            className="py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1 shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            <UserPlus size={13} />
            <span>+ Novo</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((c) => (
          <div
            key={c.phone || c.id}
            className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-3"
          >
            <div className="space-y-2">
              <div className="flex justify-between items-start gap-2">
                <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                  {c.name}
                </span>
                <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold shrink-0">
                  {c.ordersCount} pedidos
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-mono">
                <Phone size={12} className="text-slate-400" />
                <span>{c.phone || '—'}</span>
              </div>
              {c.lastAddress && (
                <div className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <MapPin size={12} className="shrink-0 mt-0.5 text-slate-400" />
                  <span className="line-clamp-2">
                    {c.lastAddress}
                    {c.lastPostalCode ? `, ${c.lastPostalCode}` : ''}
                    {c.lastCity ? ` ${c.lastCity}` : ''}
                  </span>
                </div>
              )}
              {c.notes && (
                <div className="text-[11px] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 p-2 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
                  {c.notes}
                </div>
              )}
              {c.totalSpent > 0 && (
                <div className="text-[11px] text-slate-500">
                  Total Gasto: <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">{formatEur(c.totalSpent)}</strong>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingCustomer(c)}
                className="flex-1 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Edit2 size={12} /> Editar
              </button>
              <button
                type="button"
                onClick={() => onSelectCustomerForOrder(c)}
                className="flex-1 py-1.5 text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
              >
                <ShoppingBag size={12} /> + Pedido
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal de Criação de Novo Cliente */}
      {isCreatingNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
              <h3 className="font-extrabold text-sm uppercase">Criar Novo Cliente</h3>
              <button onClick={() => setIsCreatingNew(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateNewCustomer} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="ex: Maria Santos"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Telemóvel *</label>
                <input
                  type="text"
                  required
                  placeholder="ex: 912345678"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Morada Habitual</label>
                <input
                  type="text"
                  placeholder="ex: Rua Principal 5"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Código Postal</label>
                  <input
                    type="text"
                    placeholder="2780-000"
                    value={newPostalCode}
                    onChange={(e) => setNewPostalCode(e.target.value)}
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Localidade</label>
                  <input
                    type="text"
                    placeholder="Oeiras"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Notas / Preferências</label>
                <textarea
                  placeholder="ex: Prefere pagar no final do mês, não gosta de cebola..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  rows={2}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors">
                Registar Cliente
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Edição */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
              <h3 className="font-extrabold text-sm uppercase">Editar Cliente</h3>
              <button onClick={() => setEditingCustomer(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Nome</label>
                <input
                  type="text"
                  value={editingCustomer.name}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Morada</label>
                <input
                  type="text"
                  value={editingCustomer.lastAddress || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, lastAddress: e.target.value })}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Código Postal</label>
                  <input
                    type="text"
                    value={editingCustomer.lastPostalCode || ''}
                    onChange={(e) => setEditingCustomer({ ...editingCustomer, lastPostalCode: e.target.value })}
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Localidade</label>
                  <input
                    type="text"
                    value={editingCustomer.lastCity || ''}
                    onChange={(e) => setEditingCustomer({ ...editingCustomer, lastCity: e.target.value })}
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Notas Fixas</label>
                <textarea
                  value={editingCustomer.notes || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, notes: e.target.value })}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                  rows={2}
                />
              </div>
              <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors">
                Salvar Alterações
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
