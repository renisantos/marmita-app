import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Save, 
  Plus, 
  Minus, 
  Trash2, 
  RotateCcw, 
  Truck, 
  User, 
  CreditCard, 
  Calendar, 
  Loader2 
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { 
  updateFullOrder, 
  subscribeMenu, 
  getEligibleControllersPool 
} from '../services/dataService';
import { calculateDeliveryFee } from '../utils/deliveryCalculator';
import type { 
  MarmitaOrder, 
  OrderStatus, 
  DeliveryMode, 
  PaymentMethod, 
  OrderItem, 
  MarmitaDish, 
  AppUser, 
  CreditStatus 
} from '../types';
import { formatEur, ORDER_STATUS_META, normalizeDeliveryZone } from '../utils/format';

interface Props {
  order: MarmitaOrder;
  onClose: () => void;
  onSaved?: () => void;
}

export const EditOrderModal: React.FC<Props> = ({ order, onClose, onSaved }) => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [saving, setSaving] = useState(false);
  const [dishes, setDishes] = useState<MarmitaDish[]>([]);
  const [controllersPool, setControllersPool] = useState<AppUser[]>([]);

  // Form States
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [clientName, setClientName] = useState(order.clientName || '');
  const [clientPhone, setClientPhone] = useState(order.clientPhone || '');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(order.deliveryMode);
  const [address, setAddress] = useState(order.address || '');
  const [postalCode, setPostalCode] = useState(order.deliveryPostalCode || '');
  const [locality, setLocality] = useState(order.deliveryLocality || '');
  const [deliveryZone, setDeliveryZone] = useState(order.deliveryZone || '');
  const [deliveryFee, setDeliveryFee] = useState<number>(order.deliveryFee || 0);
  const [discountAmount, setDiscountAmount] = useState<number>(order.discountAmount || 0);
  const [notes, setNotes] = useState(order.notes || '');

  // Items State
  const [items, setItems] = useState<OrderItem[]>(order.items || []);

  // Payment States
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(order.paymentMethod);
  const [paymentConfirmed, setPaymentConfirmed] = useState<boolean>(Boolean(order.paymentConfirmed));
  const [creditDueDate, setCreditDueDate] = useState<string>(order.creditDueDate || '');
  const [creditStatus, setCreditStatus] = useState<CreditStatus>(order.creditStatus || 'none');

  // Controller State
  const [assignedControllerId, setAssignedControllerId] = useState<string>(
    order.assignedControllerId || order.controllerId || ''
  );
  const [commissionRate, setCommissionRate] = useState<number>(
    Number(order.controllerCommissionRate || 0)
  );

  useEffect(() => {
    const unsub = subscribeMenu(setDishes);
    getEligibleControllersPool().then(setControllersPool).catch(() => undefined);
    return () => unsub();
  }, []);

  // Item management
  const handleQuantityChange = (idx: number, delta: number) => {
    setItems((prev) => {
      const updated = [...prev];
      const nextQty = Math.max(1, updated[idx].quantity + delta);
      updated[idx] = {
        ...updated[idx],
        quantity: nextQty,
        subtotal: Number((updated[idx].unitPrice * nextQty).toFixed(2)),
      };
      return updated;
    });
  };

  const handlePriceChange = (idx: number, newPrice: number) => {
    setItems((prev) => {
      const updated = [...prev];
      const validPrice = Math.max(0, newPrice);
      updated[idx] = {
        ...updated[idx],
        unitPrice: validPrice,
        subtotal: Number((validPrice * updated[idx].quantity).toFixed(2)),
      };
      return updated;
    });
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddItem = (dish: MarmitaDish) => {
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.dishId === dish.id);
      if (existingIdx >= 0) {
        const updated = [...prev];
        const nextQty = updated[existingIdx].quantity + 1;
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: nextQty,
          subtotal: Number((updated[existingIdx].unitPrice * nextQty).toFixed(2)),
        };
        return updated;
      }
      return [
        ...prev,
        {
          dishId: dish.id,
          name: dish.name,
          unitPrice: dish.price,
          quantity: 1,
          subtotal: dish.price,
          iconUrl: dish.iconUrl,
        },
      ];
    });
  };

  // Calculations
  const subtotalAmount = useMemo(() => {
    return Number(items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0).toFixed(2));
  }, [items]);

  const totalAmount = useMemo(() => {
    return Number(Math.max(0, subtotalAmount - (discountAmount || 0) + (deliveryFee || 0)).toFixed(2));
  }, [subtotalAmount, discountAmount, deliveryFee]);

  const commissionAmount = useMemo(() => {
    return Number(((subtotalAmount * (commissionRate || 0)) / 100).toFixed(2));
  }, [subtotalAmount, commissionRate]);

  const debtAmount = paymentConfirmed ? 0 : totalAmount;
  const paidAmount = paymentConfirmed ? totalAmount : 0;

  const handleRecalculateDelivery = () => {
    const calc = calculateDeliveryFee({
      address,
      postalCode,
      localityId: locality,
      subtotal: subtotalAmount,
    });
    setDeliveryFee(calc.finalDeliveryFee);
    setDeliveryZone(normalizeDeliveryZone(calc.zoneName));
    showToast(`Taxa recalculada: ${formatEur(calc.finalDeliveryFee)} (${calc.zoneName})`, 'info');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (items.length === 0) {
      showToast('O pedido deve conter pelo menos um prato.', 'error');
      return;
    }
    if (!clientName.trim()) {
      showToast('Nome do cliente é obrigatório.', 'error');
      return;
    }
    if (paymentMethod === 'fiado' && !creditDueDate.trim()) {
      showToast('Data de vencimento é obrigatória para pagamento a crédito ("Fiado").', 'error');
      return;
    }

    setSaving(true);
    try {
      const selectedController = controllersPool.find((c) => c.id === assignedControllerId);
      const controllerName = selectedController ? selectedController.name : (order.controllerName || null);

      const patch: Partial<MarmitaOrder> = {
        status,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        deliveryMode,
        address: address.trim(),
        deliveryPostalCode: postalCode.trim(),
        deliveryLocality: locality.trim(),
        deliveryZone: normalizeDeliveryZone(deliveryZone),
        deliveryFee: Number(deliveryFee) || 0,
        discountAmount: Number(discountAmount) || 0,
        items,
        subtotalAmount,
        totalAmount,
        debtAmount,
        paidAmount,
        notes: notes.trim(),
        paymentMethod,
        paymentConfirmed,
        creditDueDate: paymentMethod === 'fiado' ? creditDueDate.trim() : null,
        creditStatus: paymentMethod === 'fiado' ? creditStatus : 'none',
        paidAt: paymentConfirmed ? (order.paidAt || new Date().toISOString()) : null,
        controllerId: assignedControllerId || null,
        controllerName,
        assignedControllerId: assignedControllerId || null,
        assignedControllerName: controllerName,
        controllerCommissionRate: commissionRate,
        commissionAmount,
        clientId: order.clientId || undefined,
      };

      await updateFullOrder(order.id, patch, user);
      showToast('Pedido atualizado com sucesso!', 'success');
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      console.error('[EditOrderModal] Erro ao gravar edição:', err);
      showToast(err instanceof Error ? err.message : 'Erro ao gravar alterações no pedido.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 overflow-y-auto not-italic tabular-nums">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 my-8 max-h-[92vh] flex flex-col">
        
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-black text-base text-slate-900 dark:text-white uppercase tracking-tight">
                Editar Encomenda
              </h3>
              <span className="font-mono text-xs font-bold text-orange-600 bg-orange-50 dark:bg-orange-950/60 px-2 py-0.5 rounded-md">
                #{order.orderCode}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Edição total de estado, itens, cliente, pagamento e alocação (Admin / Super Admin)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="space-y-4 overflow-y-auto flex-1 pr-1 text-xs">
          
          {/* 1. Estado da Encomenda (Permite Rollback) */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <RotateCcw size={13} className="text-orange-500" />
                <span>Estado da Encomenda (Permite Retroceder)</span>
              </label>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ORDER_STATUS_META[status]?.badgeClass || ''}`}>
                Atual: {ORDER_STATUS_META[status]?.label || status}
              </span>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {(['recebido', 'em_preparacao', 'pronto', 'entregue', 'cancelado'] as OrderStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`py-2 px-1.5 rounded-xl text-center font-bold text-[11px] transition-all cursor-pointer ${
                    status === st
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {ORDER_STATUS_META[st]?.label || st}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Dados do Cliente */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <User size={13} className="text-indigo-500" />
              <span>Cliente e Contacto</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Nome do Cliente *</label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Telemóvel</label>
                <input
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeliveryMode('delivery')}
                className={`py-1.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1 cursor-pointer ${
                  deliveryMode === 'delivery'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Truck size={13} /> Entrega
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('takeaway')}
                className={`py-1.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1 cursor-pointer ${
                  deliveryMode === 'takeaway'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Takeaway
              </button>
            </div>

            {deliveryMode === 'delivery' && (
              <div className="space-y-2 pt-1">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Morada de Entrega</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Código Postal</label>
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Localidade</label>
                    <input
                      type="text"
                      value={locality}
                      onChange={(e) => setLocality(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Itens do Pedido */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex justify-between items-center">
              <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Itens ({items.length})
              </label>
              <span className="font-black text-slate-900 dark:text-white">
                Subtotal: {formatEur(subtotalAmount)}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((it, idx) => (
                <div key={idx} className="pt-2 first:pt-0 flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{it.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] text-slate-400">Preço:</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={it.unitPrice}
                        onChange={(e) => handlePriceChange(idx, Number(e.target.value))}
                        className="w-16 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-bold"
                      />
                      <span className="text-[10px] text-slate-400">€</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(idx, -1)}
                      className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center hover:bg-slate-300"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-5 text-center font-bold tabular-nums">{it.quantity}</span>
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(idx, 1)}
                      className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-500"
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 ml-1"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Adicionar prato da ementa */}
            {dishes.length > 0 && (
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex gap-2 items-center">
                <select
                  id="add-dish-select"
                  className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                  defaultValue=""
                  onChange={(e) => {
                    const dish = dishes.find((d) => d.id === e.target.value);
                    if (dish) {
                      handleAddItem(dish);
                      e.target.value = '';
                    }
                  }}
                >
                  <option value="" disabled>+ Adicionar prato da Ementa...</option>
                  {dishes.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({formatEur(d.price)})</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 4. Logística, Taxa de Entrega & Desconto */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex justify-between items-center">
              <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Logística, Portes & Desconto
              </label>
              <button
                type="button"
                onClick={handleRecalculateDelivery}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Recalcular Taxa 🔄
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Taxa de Entrega (€)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(Math.max(0, Number(e.target.value)))}
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Zona</label>
                <input
                  type="text"
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value)}
                  placeholder="Zona 1, 2, 3..."
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Desconto (€)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* 5. Pagamento e Crédito (Fiado) */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex justify-between items-center">
              <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <CreditCard size={13} className="text-amber-500" />
                <span>Pagamento e Liquidação</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={paymentConfirmed}
                  onChange={(e) => setPaymentConfirmed(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                <span className={`text-xs font-black uppercase ${
                  paymentConfirmed ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                }`}>
                  {paymentConfirmed ? 'Pago / Liquidado' : 'Pendente de Pagamento'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {(['numerario', 'mbway', 'multibanco', 'cartao', 'fiado'] as PaymentMethod[]).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`py-2 px-1 rounded-xl text-center font-bold text-[11px] capitalize cursor-pointer transition-all ${
                    paymentMethod === pm
                      ? pm === 'fiado'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {pm === 'fiado' ? 'Fiado' : pm === 'numerario' ? 'Numerário' : pm === 'mbway' ? 'MB WAY' : pm}
                </button>
              ))}
            </div>

            {paymentMethod === 'fiado' && (
              <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/40 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Calendar size={13} className="text-amber-600" />
                  <span>Data de Vencimento do Crédito *</span>
                </div>
                <input
                  type="date"
                  required
                  value={creditDueDate}
                  onChange={(e) => setCreditDueDate(e.target.value)}
                  className="w-full p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold font-mono"
                />
                <div className="flex items-center gap-3 pt-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Aprovação:
                  </label>
                  <select
                    value={creditStatus}
                    onChange={(e) => setCreditStatus(e.target.value as CreditStatus)}
                    className="p-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold"
                  >
                    <option value="pending_approval">Pendente de Aprovação</option>
                    <option value="approved">Crédito Aprovado</option>
                    <option value="rejected">Rejeitado</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 6. Atribuição de Controller & Comissão */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <label className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
              Controller Responsável & Comissão
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <select
                  value={assignedControllerId}
                  onChange={(e) => {
                    setAssignedControllerId(e.target.value);
                    const selected = controllersPool.find((c) => c.id === e.target.value);
                    if (selected) {
                      setCommissionRate(Number(selected.commissionRate || 0));
                    }
                  }}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  <option value="">Sem Controller Atribuído (Pendente)</option>
                  {controllersPool.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.role === 'controller' ? 'Controller' : c.role === 'admin' ? 'Admin' : 'Super Admin'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">Taxa de Comissão (%)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(Math.max(0, Number(e.target.value)))}
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold"
                  />
                </div>
                <div className="text-right shrink-0 pt-3">
                  <span className="text-[10px] text-slate-400 block">Comissão:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">{formatEur(commissionAmount)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 7. Observações */}
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
              Instruções Gerais / Observações
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {/* Resumo Final de Valores */}
          <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-1.5">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Subtotal:</span>
              <span className="font-mono">{formatEur(subtotalAmount)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Portes / Entrega:</span>
              <span className="font-mono">{formatEur(deliveryFee)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-xs text-emerald-400">
                <span>Desconto:</span>
                <span className="font-mono">-{formatEur(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-black pt-1.5 border-t border-slate-700">
              <span>Total Final:</span>
              <span className="font-mono text-emerald-400 text-base">{formatEur(totalAmount)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-400 pt-0.5">
              <span>Liquidado (Pago): {formatEur(paidAmount)}</span>
              <span>Por Cobrar (Dívida): {formatEur(debtAmount)}</span>
            </div>
          </div>

          {/* Submit Buttons */}
          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-2xl shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>Gravar Alterações</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
