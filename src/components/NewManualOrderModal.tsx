import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Minus, Search, User, Truck, Calendar, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { subscribeMenu, createOrder, getEcommerceSettings, DEFAULT_ECOMMERCE_SETTINGS, getEligibleControllersPool, autoAllocateControllerFromPool } from '../services/dataService';
import type { AppUser } from '../types';
import { calculateDeliveryFee } from '../utils/deliveryCalculator';
import { FrequentCustomer, sanitizeFirestoreData } from '../utils/frequentCustomers';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import type { MarmitaDish, CartItem, PaymentMethod, EcommerceSettings } from '../types';
import { formatEur, normalizeDeliveryZone } from '../utils/format';

interface Props {
  onClose: () => void;
  initialCustomer?: FrequentCustomer | null;
  onOrderCreated?: () => void;
}

export const NewManualOrderModal: React.FC<Props> = ({ onClose, initialCustomer, onOrderCreated }) => {
  const { user, isController, isAdmin, isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const [dishes, setDishes] = useState<MarmitaDish[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [settings, setSettings] = useState<EcommerceSettings>(DEFAULT_ECOMMERCE_SETTINGS);
  
  // Frequent customers for autocomplete
  const [frequentCustomers, setFrequentCustomers] = useState<FrequentCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  // Form Fields
  const [clientName, setClientName] = useState(initialCustomer?.name || '');
  const [clientPhone, setClientPhone] = useState(initialCustomer?.phone || '');
  const [address, setAddress] = useState(initialCustomer?.lastAddress || '');
  const [postalCode, setPostalCode] = useState(initialCustomer?.lastPostalCode || '');
  const [locality, setLocality] = useState(initialCustomer?.lastCity || '');
  const [deliveryMode, setDeliveryMode] = useState<'delivery' | 'takeaway'>('delivery');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('numerario');
  const [creditDueDate, setCreditDueDate] = useState('');
  const [autoApproveCredit, setAutoApproveCredit] = useState(true);
  const [controllersPool, setControllersPool] = useState<AppUser[]>([]);
  const [selectedControllerId, setSelectedControllerId] = useState<string>(() => isController ? (user?.id || 'auto') : 'auto');

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsub = subscribeMenu(setDishes);
    getEcommerceSettings().then(setSettings).catch(() => undefined);
    getEligibleControllersPool().then(setControllersPool).catch(() => undefined);
    
    // Load frequent customers
    if (db) {
      getDocs(collection(db, 'customers')).then((snap) => {
        const list: FrequentCustomer[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as FrequentCustomer));
        setFrequentCustomers(list);
      }).catch(() => undefined);
    }
    
    return () => unsub();
  }, []);

  const handleSelectCustomer = (c: FrequentCustomer) => {
    setClientName(c.name);
    setClientPhone(c.phone);
    if (c.lastAddress) setAddress(c.lastAddress);
    if (c.lastPostalCode) setPostalCode(c.lastPostalCode);
    if (c.lastCity) setLocality(c.lastCity);
    setShowCustomerDropdown(false);
    setCustomerSearch('');
  };

  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return [];
    const q = customerSearch.toLowerCase();
    return frequentCustomers.filter((c) =>
      c.name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [customerSearch, frequentCustomers]);

  const handleQuantityChange = (dishId: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, (prev[dishId] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  };

  const orderItems: CartItem[] = useMemo(() => {
    return Object.entries(quantities)
      .map(([id, qty]) => {
        const dish = dishes.find((d) => d.id === id);
        if (!dish || qty <= 0) return null;
        return {
          dishId: dish.id,
          name: dish.name,
          unitPrice: dish.price,
          quantity: qty,
          iconUrl: dish.iconUrl,
        };
      })
      .filter((i): i is CartItem => i !== null);
  }, [quantities, dishes]);

  const subtotal = useMemo(() => {
    return orderItems.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);
  }, [orderItems]);

  const deliveryCalc = useMemo(() => {
    if (deliveryMode !== 'delivery') {
      return { finalDeliveryFee: 0, zoneName: 'Takeaway (Santo Amaro, Oeiras)', isDeliverable: true };
    }
    return calculateDeliveryFee({
      address,
      postalCode,
      localityId: locality,
      subtotal,
      settings,
    });
  }, [deliveryMode, address, postalCode, locality, subtotal, settings]);

  const deliveryFee = deliveryMode === 'delivery' ? deliveryCalc.finalDeliveryFee : 0;
  const totalAmount = subtotal + deliveryFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!clientName.trim()) {
      showToast('Por favor insira o nome do cliente.', 'error');
      return;
    }
    if (orderItems.length === 0) {
      showToast('Selecione pelo menos um prato para o pedido.', 'error');
      return;
    }
    if (deliveryMode === 'delivery' && !address.trim()) {
      showToast('Insira a morada completa de entrega.', 'error');
      return;
    }
    if (paymentMethod === 'fiado') {
      if (!creditDueDate) {
        showToast('Indique a Data de Vencimento obrigatória para o crédito ("Fiado").', 'error');
        return;
      }
      const due = new Date(creditDueDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (Number.isNaN(due.getTime()) || due < today) {
        showToast('A data de vencimento não pode ser anterior a hoje.', 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
    let finalAssignedControllerId: string | null = null;
    let finalAssignedControllerName: string | null = null;

    if (isController && user) {
      finalAssignedControllerId = user.id;
      finalAssignedControllerName = user.name;
    } else if (selectedControllerId !== 'auto') {
      const found = controllersPool.find((c) => c.id === selectedControllerId);
      if (found) {
        finalAssignedControllerId = found.id;
        finalAssignedControllerName = found.name;
      }
    } else {
      const autoAlloc = autoAllocateControllerFromPool(controllersPool);
      if (autoAlloc) {
        finalAssignedControllerId = autoAlloc.id;
        finalAssignedControllerName = autoAlloc.name;
      }
    }

      const created = await createOrder({
        items: orderItems,
        currentUser: user,
        client: {
          id: `manual_${Date.now()}`,
          name: clientName.trim(),
          phone: clientPhone.trim(),
          role: 'user',
          accessKey: '',
          commissionRate: 0,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        deliveryMode,
        address: address.trim(),
        paymentMethod,
        nif: '',
        subtotalAmount: subtotal,
        discountAmount: 0,
        deliveryFee,
        totalAmount,
        deliveryZone: normalizeDeliveryZone(deliveryCalc.zoneName),
        deliveryPostalCode: postalCode.trim(),
        deliveryLocality: locality.trim(),
        notes: notes.trim(),
        clientPhone: clientPhone.trim(),
        assignedControllerId: finalAssignedControllerId,
        assignedControllerName: finalAssignedControllerName,
        orderOrigin: 'pos_operator',
        creditDueDate: paymentMethod === 'fiado' ? creditDueDate : null,
        creditStatus: paymentMethod === 'fiado' ? (autoApproveCredit ? 'approved' : 'pending_approval') : 'none',
      });

      // Update frequent customers collection silently
      void sanitizeFirestoreData({
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        address: address.trim(),
        deliveryPostalCode: postalCode.trim(),
        deliveryLocality: locality.trim(),
        totalAmount,
      });

      showToast(`Pedido ${created.orderCode} criado com sucesso!`, 'success');
      if (onOrderCreated) onOrderCreated();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar pedido.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 my-8 max-h-[90vh] flex flex-col not-italic">
        
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
          <div>
            <h3 className="font-extrabold text-base text-slate-900 dark:text-white uppercase tracking-tight">
              + Novo Pedido Manual (KDS / Balcão)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Criação rápida com autocompletar e cálculo de entrega
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto flex-1 pr-1 text-xs">
          
          {/* Autocomplete de Clientes Frequentes */}
          <div className="relative rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <User size={13} className="text-indigo-600" />
                <span>Dados do Cliente</span>
              </label>
              {frequentCustomers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCustomerDropdown(!showCustomerDropdown)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-500"
                >
                  {showCustomerDropdown ? 'Fechar Busca' : 'Buscar Frequente 🔍'}
                </button>
              )}
            </div>

            {showCustomerDropdown && (
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Pesquisar cliente por nome ou telefone..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
                {filteredCustomers.length > 0 && (
                  <div className="absolute top-full left-0 right-0 z-30 mt-1 max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl divide-y divide-slate-100 dark:divide-slate-700/50">
                    {filteredCustomers.map((c) => (
                      <div
                        key={c.phone}
                        onClick={() => handleSelectCustomer(c)}
                        className="p-2.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer flex justify-between items-center"
                      >
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="text-[10px] text-slate-500">{c.phone} • {c.lastAddress || 'Sem morada'}</p>
                        </div>
                        <span className="text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
                          {c.ordersCount} ped.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="ex: João Silva"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                  Telemóvel
                </label>
                <input
                  type="text"
                  placeholder="ex: 912 345 678"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Alocação de Controller (Admin & Super Admin) */}
          {(isAdmin || isSuperAdmin) && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                Atribuir Controller / Vendedor Responsável
              </label>
              <select
                value={selectedControllerId}
                onChange={(e) => setSelectedControllerId(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
              >
                <option value="auto">⚡ Alocação Automática (Menor Carga / Pool Ativo)</option>
                {controllersPool.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.role === 'controller' ? 'Controller' : c.role === 'admin' ? 'Admin' : 'Super Admin'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Modalidade & Morada */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('delivery')}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  deliveryMode === 'delivery'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Truck size={14} /> Entrega ao Domicílio
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('takeaway')}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  deliveryMode === 'takeaway'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <CheckCircle2 size={14} /> Takeaway (Santo Amaro)
              </button>
            </div>

            {deliveryMode === 'delivery' && (
              <div className="space-y-2 pt-1">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                    Morada Completa (Rua, Nº, Andar) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ex: Rua Ferreira de Castro 12, 3º Dto"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                      Código Postal
                    </label>
                    <input
                      type="text"
                      placeholder="ex: 2780-000"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                      Localidade
                    </label>
                    <input
                      type="text"
                      placeholder="ex: Oeiras"
                      value={locality}
                      onChange={(e) => setLocality(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                {deliveryCalc && (
                  <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 p-2 text-[11px] text-indigo-900 dark:text-indigo-300 font-medium flex justify-between items-center">
                    <span>{normalizeDeliveryZone(deliveryCalc.zoneName)}</span>
                    <span className="font-bold tabular-nums">Taxa: {formatEur(deliveryFee)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Seleção de Pratos */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex justify-between items-center">
              <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Pratos Selecionados ({orderItems.length})
              </label>
              <span className="font-black tabular-nums text-slate-900 dark:text-white text-xs">
                Subtotal: {formatEur(subtotal)}
              </span>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-1.5 divide-y divide-slate-100 dark:divide-slate-800/60">
              {dishes.map((dish) => {
                const qty = quantities[dish.id] || 0;
                return (
                  <div key={dish.id} className="pt-1.5 first:pt-0 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{dish.name}</p>
                      <p className="text-[10px] font-mono text-slate-500">{formatEur(dish.price)} un.</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQuantityChange(dish.id, -1)}
                        className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 flex items-center justify-center text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-5 text-center font-bold tabular-nums text-slate-900 dark:text-white">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQuantityChange(dish.id, 1)}
                        className="w-6 h-6 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Método de Pagamento & Crédito (Fiado) */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
              Método de Pagamento *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(['numerario', 'mbway', 'multibanco', 'cartao', 'fiado'] as PaymentMethod[]).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`p-2 rounded-xl border text-center font-bold text-[11px] transition-all capitalize cursor-pointer ${
                    paymentMethod === pm
                      ? pm === 'fiado'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 shadow-xs'
                        : 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {pm === 'fiado' ? 'Fiado (Crédito)' : pm === 'numerario' ? 'Numerário' : pm === 'mbway' ? 'MB WAY' : pm}
                </button>
              ))}
            </div>

            {/* Campo de Vencimento Obrigatório para Fiado */}
            {paymentMethod === 'fiado' && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Calendar size={13} className="text-amber-600" />
                  <span>Data de Vencimento / Pagamento Previsto *</span>
                </div>
                <input
                  type="date"
                  required
                  min={todayStr}
                  value={creditDueDate}
                  onChange={(e) => setCreditDueDate(e.target.value)}
                  className="w-full p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                />
                {(isController || isAdmin || isSuperAdmin) && (
                  <label className="flex items-center gap-2 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoApproveCredit}
                      onChange={(e) => setAutoApproveCredit(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Aprovar crédito imediatamente na criação
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Notas */}
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
              Observações / Instruções
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ex: Sem salada, troco para 20€..."
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {/* Resumo Final & Submit */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Total a Liquidar</p>
              <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatEur(totalAmount)}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || orderItems.length === 0}
              className="py-3 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold uppercase text-xs tracking-wider transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
              <span>Gravar Pedido no KDS</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
