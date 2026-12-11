import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookmarkCheck,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  UserCheck,
  CheckCircle,
  Heart,
  Truck,
  Store,
  Tag,
  CreditCard,
  Banknote,
  Smartphone,
  Info,
  Clock,
  MapPin,
  FileText,
  AlertTriangle,
  Moon,
  Calendar,
  HandCoins
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { ConfirmModal } from '../components/ConfirmModal';
import { DishThumbnail } from '../components/DishThumbnail';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { subscribeUsers, getEligibleControllersPool, autoAllocateControllerFromPool } from '../services/dataService';
import { KNOWN_LOCALITIES } from '../utils/deliveryCalculator';
import type { AppUser } from '../types';
import { formatEur } from '../utils/format';
import { db } from '../services/firebase';
import { sanitizeFirestoreData, type FrequentCustomer } from '../utils/frequentCustomers';

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isController, canAccessOrders, isClient, isStaff } = useAuth();
  const {
    items,
    savedItems,
    totalItems,
    subtotalAmount,
    discountAmount,
    deliveryFee,
    totalAmount,
    selectedClientId,
    notes,
    deliveryMode,
    setDeliveryMode,
    address,
    setAddress,
    postalCode,
    setPostalCode,
    localityId,
    setLocalityId,
    deliveryCalc,
    timeWindow,
    setTimeWindow,
    promoCodeInput,
    setPromoCodeInput,
    appliedPromo,
    applyPromoCode,
    removePromoCode,
    paymentMethod,
    setPaymentMethod,
    creditDueDate,
    setCreditDueDate,
    nif,
    setNif,
    settings,
    setSelectedClientId,
    setNotes,
    updateItemQuantity,
    updateItemObservation,
    removeItem,
    clearCart,
    saveCartAsDraft,
    saveForLater,
    moveToCart,
    deleteSavedItem,
    submitOrder,
  } = useCart();
  const { showToast, triggerHaptic } = useToast();

  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  // Estados do Modo Balcão / Operador POS
  const [posClientName, setPosClientName] = useState('');
  const [posClientPhone, setPosClientPhone] = useState('');
  const [controllersPool, setControllersPool] = useState<AppUser[]>([]);
  const [selectedControllerId, setSelectedControllerId] = useState<string>('auto');

  const [frequentCustomers, setFrequentCustomers] = useState<FrequentCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  useEffect(() => {
    getEligibleControllersPool().then(setControllersPool).catch(() => undefined);
    if ((!isClient && !isStaff) && db) {
      import('firebase/firestore').then(({ collection, getDocs }) => {
        getDocs(collection(db!, 'customers')).then((snap) => {
          const list: FrequentCustomer[] = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() } as FrequentCustomer));
          setFrequentCustomers(list);
        }).catch(() => undefined);
      });
    }
  }, [isClient]);

  const handleSelectFrequentCustomer = (c: FrequentCustomer) => {
    setPosClientName(c.name);
    setPosClientPhone(c.phone);
    if (c.lastAddress) setAddress(c.lastAddress);
    if (c.lastPostalCode) setPostalCode(c.lastPostalCode);
    if (c.lastCity) setLocalityId(c.lastCity);
    setShowCustomerDropdown(false);
    setCustomerSearch('');
  };

  const filteredFrequent = useMemo(() => {
    if (!customerSearch.trim()) return [];
    const q = customerSearch.toLowerCase();
    return frequentCustomers.filter((c) =>
      c.name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [customerSearch, frequentCustomers]);

  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedSectionOpen, setSavedSectionOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeUsers(user, setUsersList);
    return () => unsub();
  }, [user]);

  const selectableClients = useMemo(
    () => usersList.filter((u) => u.role === 'user' && u.isActive),
    [usersList]
  );

  const estimatedCommission = useMemo(() => {
    if (!isController || !user) return 0;
    return Number(((subtotalAmount * (user.commissionRate || 0)) / 100).toFixed(2));
  }, [isController, user, subtotalAmount]);

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      await saveCartAsDraft();
      showToast('Rascunho do carrinho guardado.', 'info');
    } catch {
      showToast('Erro ao guardar rascunho.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleConfirmClear = async () => {
    setConfirmClearOpen(false);
    await clearCart();
    showToast('Carrinho esvaziado.', 'info');
  };

  const handleSubmitOrder = async () => {
    setSubmitting(true);
    try {
      let finalAssignedId: string | undefined = undefined;
      let finalAssignedName: string | undefined = undefined;

      if (!isClient && !isStaff) {
        if (isController && user) {
          finalAssignedId = user.id;
          finalAssignedName = user.name;
        } else if (selectedControllerId !== 'auto') {
          const found = controllersPool.find((c) => c.id === selectedControllerId);
          if (found) {
            finalAssignedId = found.id;
            finalAssignedName = found.name;
          }
        } else {
          const autoAlloc = autoAllocateControllerFromPool(controllersPool);
          if (autoAlloc) {
            finalAssignedId = autoAlloc.id;
            finalAssignedName = autoAlloc.name;
          }
        }
      }

      const posData = (!isClient && !isStaff) && posClientName.trim() ? {
        clientName: posClientName.trim(),
        clientPhone: posClientPhone.trim(),
        sellerId: finalAssignedId,
        sellerName: finalAssignedName,
      } : undefined;


      const order = await submitOrder(selectableClients, posData);

      // Atualiza clientes frequentes se for operador
      if (posData?.clientName) {
        void sanitizeFirestoreData({
          clientName: posData.clientName,
          clientPhone: posData.clientPhone,
          address,
          deliveryPostalCode: postalCode,
          deliveryLocality: localityId,
          totalAmount: order.totalAmount,
        });
      }

      showToast(`Encomenda ${order.orderCode} registada com sucesso!`, 'success');
      navigate('/orders');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao finalizar encomenda.';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyPromo = () => {
    if (!promoCodeInput.trim()) return;
    triggerHaptic();
    const success = applyPromoCode(promoCodeInput);
    if (success) {
      showToast('Código promocional aplicado!', 'success');
    } else {
      showToast('Código inválido ou expirado.', 'error');
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-[#020617] pb-[calc(92px+env(safe-area-inset-bottom,0px))] transition-colors">
      <AppHeader
        title="Carrinho"
        subtitle={
          items.length > 0
            ? `${totalItems} ${totalItems === 1 ? 'produto selecionado' : 'produtos selecionados'}`
            : 'Revise os seus itens antes de pedir'
        }
      />

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        {items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 p-8 text-center shadow-xs transition-colors">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-500">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
              O seu carrinho está vazio
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Escolha as marmitas na Ementa e toque em Pedir para adicioná-las aqui.
            </p>
            <button
              type="button"
              onClick={() => navigate('/menu')}
              className="mt-5 rounded-2xl bg-orange-600 px-5 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98] transition hover:bg-orange-500"
            >
              Explorar Ementa
            </button>
          </div>
        ) : (
          <>
            {/* Painel Modo Balcão / Operador POS */}
            {!isClient && (
              <section className="rounded-3xl border-2 border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/20 p-4 space-y-3 shadow-sm not-italic">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                      Modo Balcão / Telefone (POS)
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                    Operador Ativo
                  </span>
                </div>

                {/* Autocompletar Cliente */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Atribuição de Cliente
                    </span>
                    {frequentCustomers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowCustomerDropdown(!showCustomerDropdown)}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {showCustomerDropdown ? 'Fechar Busca' : 'Buscar Cliente Frequente 🔍'}
                      </button>
                    )}
                  </div>

                  {showCustomerDropdown && (
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Escreva o nome ou telemóvel do cliente..."
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        className="w-full p-2 pl-3 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      />
                      {filteredFrequent.length > 0 && (
                        <div className="absolute top-full left-0 right-0 z-30 mt-1 max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl divide-y divide-slate-100 dark:divide-slate-700">
                          {filteredFrequent.map((c) => (
                            <div
                              key={c.phone}
                              onClick={() => handleSelectFrequentCustomer(c)}
                              className="p-2 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer flex justify-between items-center text-xs"
                            >
                              <div>
                                <p className="font-bold text-slate-900 dark:text-white">{c.name}</p>
                                <p className="text-[10px] text-slate-500">{c.phone} • {c.lastAddress || 'Sem morada'}</p>
                              </div>
                              <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                                {c.ordersCount} ped.
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nome do Cliente (ex: Ana Maria)"
                      value={posClientName}
                      onChange={(e) => setPosClientName(e.target.value)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Telemóvel (ex: 912345678)"
                      value={posClientPhone}
                      onChange={(e) => setPosClientPhone(e.target.value)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Vendedor Responsável */}
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                      Atribuir Controller / Vendedor Responsável
                    </label>
                    <select
                      value={selectedControllerId}
                      onChange={(e) => setSelectedControllerId(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                      disabled={isController}
                    >
                      {isController ? (
                        <option value="auto">{user?.name} (Você)</option>
                      ) : (
                        <>
                          <option value="auto">⚡ Automático (Distribuir por carga / Pool Ativo)</option>
                          {controllersPool.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.role === 'controller' ? 'Controller' : c.role === 'admin' ? 'Admin' : 'Super Admin'})
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </div>
                </div>
              </section>
            )}

            {/* Lista de itens no Carrinho */}
            <section className="space-y-2.5">
              {items.map((item) => {
                const subtotal = item.unitPrice * item.quantity;
                return (
                  <div
                    key={item.dishId}
                    className="flex flex-col gap-3 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-2xs transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <DishThumbnail src={item.iconUrl} alt={item.name} sizeClass="h-16 w-16" />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {item.name}
                          </h3>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic();
                                saveForLater(item);
                                showToast('Guardado para mais tarde.', 'info');
                              }}
                              className="rounded-xl p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 hover:text-rose-500 transition-colors"
                              aria-label="Guardar para mais tarde"
                            >
                              <Heart className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic();
                                removeItem(item.dishId);
                              }}
                              className="rounded-xl p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 hover:text-rose-500 transition-colors"
                              aria-label={`Remover ${item.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                          {formatEur(item.unitPrice)} / unidade
                        </div>

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1 transition-colors">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic();
                                updateItemQuantity(item.dishId, item.quantity - 1);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 shadow-2xs transition-colors"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="tabular-nums min-w-[22px] text-center text-xs font-bold text-slate-900 dark:text-white">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic();
                                updateItemQuantity(item.dishId, item.quantity + 1);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-xl bg-orange-600 dark:bg-orange-500 text-white shadow-2xs transition-colors"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <span className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                            {formatEur(subtotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                    {/* Input de Observações por Prato */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <Info className="h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={item.observations || ''}
                          onChange={(e) => updateItemObservation(item.dishId, e.target.value)}
                          placeholder="Notas (ex: sem cebola, extra picante)..."
                          className="w-full bg-transparent text-xs text-slate-700 dark:text-slate-300 outline-none placeholder:text-slate-400"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Guardados para Mais Tarde */}
            {savedItems.length > 0 && (
              <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors">
                <button
                  type="button"
                  onClick={() => setSavedSectionOpen(!savedSectionOpen)}
                  className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  <div className="flex items-center gap-1.5">
                    <Heart className="h-4 w-4 text-rose-500" />
                    <span>Guardados para mais tarde ({savedItems.length})</span>
                  </div>
                  <span className="text-orange-600 dark:text-orange-400">{savedSectionOpen ? 'Ocultar' : 'Ver'}</span>
                </button>
                {savedSectionOpen && (
                  <div className="mt-3 space-y-2">
                    {savedItems.map(saved => (
                      <div key={saved.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/50 p-2 bg-slate-50 dark:bg-slate-800/20">
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={saved.iconUrl} alt={saved.name} className="h-8 w-8 rounded-lg object-cover" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{saved.name}</p>
                            <p className="tabular-nums text-[10px] text-slate-500 dark:text-slate-400">{formatEur(saved.price)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic();
                              moveToCart(saved);
                              showToast('Adicionado ao carrinho!', 'success');
                            }}
                            className="rounded-xl px-2 py-1.5 text-[10px] font-bold bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400"
                          >
                            Mover para o Carrinho
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic();
                              deleteSavedItem(saved.id);
                            }}
                            className="rounded-xl p-1.5 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Modalidade de Entrega */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors space-y-4">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('delivery')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold rounded-xl transition-colors ${
                    deliveryMode === 'delivery' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Truck className="h-4 w-4" /> Entrega
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode('takeaway')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold rounded-xl transition-colors ${
                    deliveryMode === 'takeaway' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Store className="h-4 w-4" /> Takeaway
                </button>
              </div>

              {deliveryMode === 'delivery' && (
                <div className="space-y-3.5">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <MapPin className="h-3.5 w-3.5 text-orange-600 dark:text-orange-500" />
                      <span>Morada Completa (Rua, Nº, Andar) *</span>
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ex: Rua de Santo Amaro, nº 14, 2º Dto"
                      className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Código Postal *
                      </label>
                      <input
                        type="text"
                        value={postalCode}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          setPostalCode(val);
                        }}
                        placeholder="Ex: 2780-123"
                        maxLength={8}
                        className="tabular-nums w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Localidade / Freguesia
                      </label>
                      <select
                        value={localityId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLocalityId(val);
                          const matched = KNOWN_LOCALITIES.find(l => l.id === val);
                          if (matched && !postalCode) {
                            setPostalCode(`${matched.postalCodePrefix}-000`);
                          }
                        }}
                        className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
                      >
                        <option value="">Selecione a sua localidade...</option>
                        <optgroup label="Oeiras (Zona 1 / 2)">
                          {KNOWN_LOCALITIES.filter(l => l.concelho === 'Oeiras').map(l => (
                            <option key={l.id} value={l.id}>{l.name} ({l.postalCodePrefix})</option>
                          ))}
                        </optgroup>
                        <optgroup label="Cascais (Zona 1 / 2 / 3)">
                          {KNOWN_LOCALITIES.filter(l => l.concelho === 'Cascais').map(l => (
                            <option key={l.id} value={l.id}>{l.name} ({l.postalCodePrefix})</option>
                          ))}
                        </optgroup>
                        <optgroup label="Lisboa (Zona 3)">
                          {KNOWN_LOCALITIES.filter(l => l.concelho === 'Lisboa').map(l => (
                            <option key={l.id} value={l.id}>{l.name} ({l.postalCodePrefix})</option>
                          ))}
                        </optgroup>
                        <optgroup label="Sintra, Amadora & Odivelas (Zona 2 / 3)">
                          {KNOWN_LOCALITIES.filter(l => ['Sintra', 'Amadora', 'Odivelas'].includes(l.concelho)).map(l => (
                            <option key={l.id} value={l.id}>{l.name} ({l.postalCodePrefix})</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                  </div>

                  {/* Cartão de Zona e Estimativa de Entrega */}
                  {!deliveryCalc.isDeliverable ? (
                    <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>Fora de Raio de Entrega (&gt; 25 km)</span>
                      </div>
                      <p className="text-[11px] text-rose-700 dark:text-rose-400">
                        {deliveryCalc.errorMessage || 'Sugerimos levantamento gratuito em regime Takeaway em Santo Amaro de Oeiras.'}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                          <Truck className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                          <span>Partida: Santo Amaro, Oeiras</span>
                        </div>
                        <span className="tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300">
                          ~{deliveryCalc.estimatedDistanceKm} km • {deliveryCalc.zoneName.split('(')[0].trim()}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-indigo-100 dark:border-indigo-900/30">
                        <span>Taxa de Entrega</span>
                        <div className="flex items-center gap-2">
                          {deliveryCalc.isNightRate && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                              <Moon className="h-3 w-3" /> +50% Noturno
                            </span>
                          )}
                          <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                            {deliveryFee === 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">GRÁTIS</span>
                            ) : (
                              formatEur(deliveryFee)
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Aviso de Encomenda Mínima na Zona */}
                      {!deliveryCalc.minOrderReached && (
                        <div className="mt-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-2 text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            Pedido mínimo nesta zona é de {formatEur(deliveryCalc.minOrderRequired)}. Adicione mais {formatEur(deliveryCalc.minOrderDifference)} em produtos ou escolha Takeaway.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {settings.freeDeliveryThreshold > 0 && deliveryFee > 0 && deliveryCalc.isDeliverable && (
                    <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 p-3 border border-indigo-100 dark:border-indigo-800/50">
                      <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 text-center">
                        Faltam {formatEur(Math.max(0, settings.freeDeliveryThreshold - subtotalAmount))} para entrega grátis!
                      </p>
                      <div className="mt-2 h-1.5 w-full bg-indigo-200 dark:bg-indigo-900/50 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, (subtotalAmount / settings.freeDeliveryThreshold) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-orange-600 dark:text-orange-500" />
                  <span>Janela Horária (Opcional)</span>
                </label>
                <select
                  value={timeWindow}
                  onChange={(e) => setTimeWindow(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500"
                >
                  <option value="">O mais rápido possível (ASAP)</option>
                  {settings.activeTimeWindows.map(tw => (
                    <option key={tw} value={tw}>{tw}</option>
                  ))}
                </select>
              </div>
            </section>

            {/* Pagamento e NIF */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors space-y-4">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <CreditCard className="h-3.5 w-3.5 text-orange-600 dark:text-orange-500" />
                  <span>Método de Pagamento *</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mbway')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-colors ${paymentMethod === 'mbway' ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    <Smartphone className="h-4 w-4" /> MB WAY
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('numerario')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-colors ${paymentMethod === 'numerario' ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    <Banknote className="h-4 w-4" /> Numerário
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('multibanco')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-colors ${paymentMethod === 'multibanco' ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    Ref. MB
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cartao')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-colors ${paymentMethod === 'cartao' ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    <CreditCard className="h-4 w-4" /> Cartão
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('fiado')}
                    className={`col-span-2 sm:col-span-1 flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-colors ${paymentMethod === 'fiado' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    <HandCoins className="h-4 w-4 text-amber-600" /> "Fiado" (Crédito)
                  </button>
                </div>

                {paymentMethod === 'fiado' && (
                  <div className="mt-3 rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                      <Calendar className="h-4 w-4 text-amber-600" />
                      <span>Data de Vencimento / Pagamento Previsto *</span>
                    </div>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                      O pedido a crédito requer validação por um responsável e a indicação da data limite acordada para liquidação.
                    </p>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().split('T')[0]}
                      value={creditDueDate}
                      onChange={(e) => setCreditDueDate(e.target.value)}
                      className="w-full rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                    />
                  </div>
                )}
              </div>
              
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <FileText className="h-3.5 w-3.5 text-orange-600 dark:text-orange-500" />
                  <span>NIF na Fatura (Opcional)</span>
                </label>
                <input
                  type="text"
                  maxLength={9}
                  value={nif}
                  onChange={(e) => setNif(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ex: 234567890"
                  className="tabular-nums w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500"
                />
              </div>
            </section>

            {/* Código Promocional */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors">
              <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <Tag className="h-4 w-4 text-orange-600 dark:text-orange-500" />
                <span>Código Promocional</span>
              </label>
              {!appliedPromo ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    placeholder="Introduza o código"
                    className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white uppercase outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={!promoCodeInput.trim()}
                    className="shrink-0 rounded-2xl bg-slate-900 dark:bg-slate-100 px-4 py-2.5 text-sm font-bold text-white dark:text-slate-900 disabled:opacity-50"
                  >
                    Aplicar
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 p-3 border border-emerald-200 dark:border-emerald-800/50">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-500" />
                    <span className="text-sm font-bold text-emerald-800 dark:text-emerald-400">{appliedPromo.code}</span>
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-500">
                      ({appliedPromo.type === 'percentage' ? `-${appliedPromo.value}%` : appliedPromo.type === 'fixed' ? `-${formatEur(appliedPromo.value)}` : 'Entrega Grátis'})
                    </span>
                  </div>
                  <button onClick={removePromoCode} className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                    Remover
                  </button>
                </div>
              )}
            </section>

            {/* Associação de Cliente (Obrigatório para Controller, opcional para Admin) */}
            {(isController || canAccessOrders) && (
              <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors">
                <label
                  htmlFor="client-select"
                  className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  <UserCheck className="h-4 w-4 text-orange-600 dark:text-orange-500" />
                  <span>
                    {isController ? 'Cliente da Encomenda (Obrigatório)' : 'Associar a Cliente (Opcional)'}
                  </span>
                </label>
                <select
                  id="client-select"
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-3 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500"
                >
                  <option value="">
                    {isController ? 'Selecione um cliente...' : 'Pedido em nome próprio'}
                  </option>
                  {selectableClients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name} ({client.accessKey})
                    </option>
                  ))}
                </select>
              </section>
            )}

            {/* Observações Gerais */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors">
              <label
                htmlFor="order-notes"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Observações Adicionais
              </label>
              <textarea
                id="order-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Tocar à campainha e deixar à porta..."
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-orange-500"
              />
            </section>

            {/* Resumo Total + Ações */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs transition-colors">
              <div className="space-y-2 mb-4 text-sm font-medium text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-slate-900 dark:text-white">{formatEur(subtotalAmount)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                    <span>Desconto</span>
                    <span className="tabular-nums">-{formatEur(discountAmount)}</span>
                  </div>
                )}
                {deliveryMode === 'delivery' && (
                  <div className="flex justify-between">
                    <span>Taxa de Entrega</span>
                    <span className="tabular-nums text-slate-900 dark:text-white">{deliveryFee === 0 ? 'Grátis' : formatEur(deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>IVA Incluído à taxa legal em vigor</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-sm font-bold text-slate-900 dark:text-white">Preço Total</span>
                <span className="tabular-nums text-2xl font-extrabold text-slate-900 dark:text-white">
                  {formatEur(totalAmount)}
                </span>
              </div>

              {isController && user && (
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                  <span>Sua comissão ({user.commissionRate}%)</span>
                  <span className="tabular-nums">{formatEur(estimatedCommission)}</span>
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={savingDraft}
                  onClick={handleSaveDraft}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm font-bold text-slate-800 dark:text-white active:scale-[0.98] transition-colors"
                >
                  <BookmarkCheck className="h-4 w-4 text-orange-600 dark:text-orange-500" />
                  <span>{savingDraft ? 'A guardar...' : 'Salvar'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm font-bold text-rose-700 dark:text-rose-400 active:scale-[0.98] transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Apagar Pedido</span>
                </button>
              </div>

              <button
                type="button"
                disabled={submitting || (deliveryMode === 'delivery' && (!deliveryCalc.isDeliverable || !deliveryCalc.minOrderReached))}
                onClick={handleSubmitOrder}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-3.5 text-base font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle className="h-5 w-5" />
                <span>
                  {submitting
                    ? 'A registar encomenda...'
                    : deliveryMode === 'delivery' && !deliveryCalc.isDeliverable
                    ? 'Fora de Raio de Entrega'
                    : deliveryMode === 'delivery' && !deliveryCalc.minOrderReached
                    ? `Faltam ${formatEur(deliveryCalc.minOrderDifference)} para o Mínimo`
                    : 'Pedir Agora'}
                </span>
              </button>
            </section>
          </>
        )}
      </main>

      <ConfirmModal
        isOpen={confirmClearOpen}
        title="Apagar Pedido"
        message="Tem a certeza que pretende limpar todos os itens do carrinho?"
        confirmLabel="Apagar Tudo"
        cancelLabel="Voltar"
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
