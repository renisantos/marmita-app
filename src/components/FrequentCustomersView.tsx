import React, { useState, useEffect, useMemo } from 'react';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../services/firebase';
import {
  buildAggregatedFrequentCustomers,
  buildCustomerDocId,
  subscribeFrequentCustomersDocs,
  readLocalCustomers,
  writeLocalCustomers,
  deleteFrequentCustomer,
  type FrequentCustomer,
  areSameCustomer,
} from '../utils/frequentCustomers';
import { sanitizeFirestoreData } from '../utils/firestoreSanitize';
import { ensureActiveFirestoreSession } from '../services/sessionAuth';
import {
  Search,
  Phone,
  MapPin,
  Edit2,
  KeyRound,
  ShoppingBag,
  X,
  UserPlus,
  HandCoins,
  AlertTriangle,
  History,
  CheckCircle2,
  FileText,
  Check,
  Truck,
  Trash2,
  Loader2,
} from 'lucide-react';
import { formatEur, formatDateTimePt, isOrderSettled, isOrderOpenCredit, isCreditOverdue, ORDER_STATUS_META, generateMarmitaKey, isValidAccessKeyFormat } from '../utils/format';
import { OrderReceiptModal } from './OrderReceiptModal';
import { settleCreditOrder, syncCustomerAccessKey, linkManualOrdersByPhone } from '../services/dataService';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { subscribeOrders } from '../services/dataService';
import type { MarmitaOrder } from '../types';

interface Props {
  orders?: MarmitaOrder[];
  onSelectCustomerForOrder: (c: FrequentCustomer) => void;
}

export const FrequentCustomersView: React.FC<Props> = ({ orders: ordersProp, onSelectCustomerForOrder }) => {
  const { user, isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const [customerDocs, setCustomerDocs] = useState<FrequentCustomer[]>([]);
  const [selfOrders, setSelfOrders] = useState<MarmitaOrder[]>([]);
  const [search, setSearch] = useState('');
  const [creditFilter, setCreditFilter] = useState<'all' | 'with_credit' | 'missing_key'>('all');
  const [editingCustomer, setEditingCustomer] = useState<FrequentCustomer | null>(null);

  const { user: currentAuthUser } = useAuth();
  const canAssignController = currentAuthUser?.role === 'admin' || currentAuthUser?.role === 'super_admin';
  const [controllersPool, setControllersPool] = useState<Array<{ id: string; name: string; role?: string }>>([]);
  const [editAssignedControllerId, setEditAssignedControllerId] = useState<string>('');

  useEffect(() => {
    if (!editingCustomer) {
      setEditAssignedControllerId('');
      return;
    }
    setEditAssignedControllerId(
      String((editingCustomer as any)?.assignedControllerId ?? (editingCustomer as any)?.controllerId ?? '')
    );
    if (!canAssignController) return;
    import('../services/dataService')
      .then((mod: any) => {
        if (typeof mod.getEligibleControllersPool === 'function') {
          return mod.getEligibleControllersPool();
        }
        return [];
      })
      .then((pool: any) => {
        if (Array.isArray(pool)) setControllersPool(pool);
      })
      .catch(() => {});
  }, [editingCustomer, canAssignController]);  const [customerToDelete, setCustomerToDelete] = useState<FrequentCustomer | null>(null);
  const [isDeletingCustomer, setIsDeletingCustomer] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [selectedHistoryCustomer, setSelectedHistoryCustomer] = useState<FrequentCustomer | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<MarmitaOrder | null>(null);
  const [settlingOrderId, setSettlingOrderId] = useState<string | null>(null);

  // New Customer Form State
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPostalCode, setNewPostalCode] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newAccessKey, setNewAccessKey] = useState('');

  useEffect(() => {
    const unsubCustomers = subscribeFrequentCustomersDocs(setCustomerDocs);
    return () => unsubCustomers();
  }, []);

  useEffect(() => {
    if ((ordersProp && ordersProp.length > 0) || !user) return;
    const unsubOrders = subscribeOrders(user, setSelfOrders);
    return () => unsubOrders();
  }, [ordersProp, user]);

  const effectiveOrders = ordersProp && ordersProp.length > 0 ? ordersProp : selfOrders;

  const customers = useMemo(() => {
    const all = buildAggregatedFrequentCustomers(customerDocs, effectiveOrders);
    if (user?.role === 'controller') {
      return all.filter((c) => {
        const cId = String(c.id || '').trim();
        const cPhone = String(c.phone || '').replace(/\D/g, '');
        const cKey = String(c.accessKey || '').trim().toUpperCase();
        const cName = String(c.name || '').trim().toLowerCase();
        return effectiveOrders.some((o: any) => {
          if (areSameCustomer(c, o)) return true;
          const oId = String(o?.clientId ?? o?.customerId ?? '').trim();
          if (cId && oId && (oId === cId || oId.replace(/^customer_/, '') === cId.replace(/^customer_/, ''))) return true;
          const oPhone = String(o?.customerPhone ?? o?.phone ?? '').replace(/\D/g, '');
          if (cPhone && oPhone && oPhone === cPhone) return true;
          const oKey = String(o?.customerAccessKey ?? o?.accessKey ?? '').trim().toUpperCase();
          if (cKey && oKey && oKey === cKey) return true;
          const oName = String(o?.customerName ?? o?.clientName ?? o?.name ?? '').trim().toLowerCase();
          if (cName && oName && oName === cName) return true;
          return false;
        });
      });
    }
    return all;
  }, [customerDocs, effectiveOrders, user?.role]);

  const customersWithOpenCreditCount = useMemo(() => {
    return customers.filter((c) => (c.openCreditAmount || 0) > 0).length;
  }, [customers]);

  const totalOpenCreditAcrossCustomers = useMemo(() => {
    return customers.reduce((sum, c) => sum + Number(c.openCreditAmount || 0), 0);
  }, [customers]);

  const selectedCustomerOrders = useMemo(() => {
    if (!selectedHistoryCustomer) return [];

    const normDigits = (raw?: unknown) => {
      const digits = String(raw || '').replace(/\D/g, '');
      if (digits.startsWith('00351') && digits.length > 11) return digits.slice(5);
      if (digits.startsWith('351') && digits.length > 9) return digits.slice(3);
      return digits;
    };
    const normText = (raw?: unknown) =>
      String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const targetPhone = normDigits(selectedHistoryCustomer.phone);
    const targetName = normText(selectedHistoryCustomer.name);
    const targetKey = String(selectedHistoryCustomer.accessKey || '').trim().toUpperCase();
    const targetId = String(selectedHistoryCustomer.id || '').trim();

    const matched = effectiveOrders.filter((o: any) => {
      if (areSameCustomer(selectedHistoryCustomer, o)) return true;

      const orderPhone = normDigits(
        o?.customerPhone ?? o?.phone ?? o?.clientPhone ?? o?.customer?.phone
      );
      if (targetPhone && orderPhone && targetPhone === orderPhone) return true;

      const orderKey = String(o?.customerAccessKey ?? o?.accessKey ?? '').trim().toUpperCase();
      if (targetKey && orderKey && targetKey === orderKey) return true;

      const orderClientId = String(o?.clientId ?? o?.customerId ?? o?.customer?.id ?? '').trim();
      const targetDocId = String(selectedHistoryCustomer?.id ?? '').replace(/^customer_/, '').trim();
      const cleanOrderClientId = orderClientId.replace(/^customer_/, '').trim();
      if (targetId && orderClientId && (orderClientId === targetId || cleanOrderClientId === targetId)) return true;
      if (targetDocId && cleanOrderClientId && targetDocId === cleanOrderClientId) return true;

      const orderName = normText(
        o?.customerName ?? o?.clientName ?? o?.name ?? o?.customer?.name
      );
      if (targetName && orderName && targetName === orderName) return true;

      return false;
    });

    if (matched.length === 0 && effectiveOrders.length > 0) {
      console.warn('[HIST_ZERO]', {
        customer: {
          id: selectedHistoryCustomer.id,
          name: selectedHistoryCustomer.name,
          phone: selectedHistoryCustomer.phone,
          accessKey: selectedHistoryCustomer.accessKey,
        },
        ordersCount: effectiveOrders.length,
        sample: effectiveOrders.slice(0, 2).map((o: any) => ({
          id: o.id,
          clientId: o.clientId,
          customerPhone: o.customerPhone,
          phone: o.phone,
          customerName: o.customerName,
          customerAccessKey: o.customerAccessKey,
        })),
      });
    }

    return matched.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [selectedHistoryCustomer, effectiveOrders]);

    const normalizeDigits = (v: unknown) => String(v || '').replace(/\D+/g, '');
  const isOwnHistoryOrder = (order: MarmitaOrder) => {
    const uid = String(user?.id || '').trim();
    const orderUid = String(order.clientId || (order as any).userId || '').trim();
    if (uid && orderUid && uid === orderUid) return true;
    const userPhone = normalizeDigits((user as any)?.phone);
    const orderPhone = normalizeDigits(order.clientPhone || (selectedHistoryCustomer as any)?.phone);
    if (userPhone && orderPhone && userPhone === orderPhone) return true;
    const userName = String(user?.name || '').trim().toLowerCase();
    const orderName = String(order.clientName || (selectedHistoryCustomer as any)?.name || '').trim().toLowerCase();
    return Boolean(userName && orderName && userName === orderName);
  };

  const handleSettleHistoryOrder = async (order: MarmitaOrder) => {
    if (!user) return;
    if (isOwnHistoryOrder(order)) {
        showToast('Não é permitido auto-liquidar os seus próprios pedidos.', 'error');
        return;
      }
      if (!window.confirm(`Confirmar liquidação do pedido #${order.orderCode} (${formatEur(order.totalAmount)})?`)) {
      return;
    }
    setSettlingOrderId(order.id);
    try {
      await settleCreditOrder(order, user);
      showToast(`Pedido #${order.orderCode} liquidado com sucesso!`, 'success');
    } catch (err) {
      console.error('[FrequentCustomersView] Erro ao liquidar pedido do histórico:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao liquidar pagamento.';
      showToast(msg, 'error');
    } finally {
      setSettlingOrderId(null);
    }
  };

  
  const findDuplicateAccessKeyCustomer = (key: string, ignoreId?: string) => {
    const clean = key.trim().toUpperCase();
    if (!clean) return undefined;
    return customerDocs.find(
      (c) => c.id !== ignoreId && (c.accessKey || '').trim().toUpperCase() === clean
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    const cleanKey = (editingCustomer.accessKey || '').trim().toUpperCase();
    if (cleanKey && !isValidAccessKeyFormat(cleanKey)) {
      showToast('Formato de chave de acesso inválido.', 'error');
      return;
    }
    const dup = findDuplicateAccessKeyCustomer(cleanKey, editingCustomer.id);
    if (dup) {
      showToast(`A chave ${cleanKey} já está associada a ${dup.name || 'outro cliente'}.`, 'error');
      return;
    }
    const docId =
      editingCustomer.id ||
      buildCustomerDocId({
        phone: editingCustomer.phone,
        clientId: editingCustomer.clientId,
        name: editingCustomer.name,
      });
    if (!docId) return;

    try {
      await ensureActiveFirestoreSession(user);
      const payload = sanitizeFirestoreData({
        name: editingCustomer.name.trim(),
        phone: editingCustomer.phone || '',
        lastAddress: (editingCustomer.lastAddress || '').trim(),
        lastPostalCode: (editingCustomer.lastPostalCode || '').trim(),
        lastCity: (editingCustomer.lastCity || '').trim(),
        accessKey: (editingCustomer.accessKey || '').trim().toUpperCase(),
        notes: (editingCustomer.notes || '').trim(),
        updatedAt: new Date().toISOString(),
      });

      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'customers', docId), payload, { merge: true });
        if (cleanKey) {
          try {
            await syncCustomerAccessKey({
              accessKey: cleanKey,
              customerId: docId,
              name: editingCustomer.name.trim(),
              phone: (editingCustomer.phone || docId).trim(),
            });
            const targetClientId =
              editingCustomer.clientId && !String(editingCustomer.clientId).startsWith('manual_')
                ? String(editingCustomer.clientId)
                : docId;
            const linkedEdit = await linkManualOrdersByPhone({
              phone: editingCustomer.phone || '',
              targetClientId,
              actorId: user?.id,
            });
            if (linkedEdit.migrated > 0) {
              showToast(
                `Chave guardada e ${linkedEdit.migrated} pedido(s) manual(is) vinculado(s) (${linkedEdit.orderCodes.join(', ')}).`,
                'success'
              );
            }
          } catch (syncErr) {
            const code = (syncErr as { code?: string } | null)?.code;
            if (user?.role === 'controller' && code === 'permission-denied') {
              console.info('[FrequentCustomersView] Sincronização de access_keys ignorada para controller.');
            } else {
              console.error('[FrequentCustomersView] Falha ao sincronizar access_keys (edição):', syncErr);
              showToast('Cliente guardado, mas a chave não sincronizou em access_keys (ver consola).', 'error');
            }
          }
        }
      }

      // Sincronização em modo local
      const current = readLocalCustomers();
      const idx = current.findIndex(
        (c) => (c.id || buildCustomerDocId(c)) === docId || areSameCustomer(c, editingCustomer)
      );
      if (idx >= 0) {
        const next = [...current];
        next[idx] = { ...next[idx], ...payload, id: docId };
        writeLocalCustomers(next);
      } else {
        writeLocalCustomers([{ ...editingCustomer, ...payload, id: docId }, ...current]);
      }

      // Atualiza estado local imediatamente para refletir na lista
      setCustomerDocs((prev) => {
        const existingIdx = prev.findIndex(
          (c) => (c.id || buildCustomerDocId(c)) === docId || areSameCustomer(c, editingCustomer)
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = { ...next[existingIdx], ...payload, id: docId };
          return next;
        }
        return [{ ...editingCustomer, ...payload, id: docId }, ...prev];
      });

      showToast('Ficha de cliente atualizada com sucesso!', 'success');
      setEditingCustomer(null);
    } catch (err) {
      console.error('[FrequentCustomersView] Erro ao editar cliente:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar dados do cliente.';
      showToast(msg, 'error');
    }
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!customerToDelete || !isSuperAdmin) return;
    setIsDeletingCustomer(true);
    const target = customerToDelete;

    try {
      // 1. Atualizar imediatamente o estado local para atualização instantânea dos contadores e saldo
      setCustomerDocs((prev) => prev.filter((d) => !areSameCustomer(d, target) && d.id !== target.id));
      setSelfOrders((prev) => prev.filter((o) => !areSameCustomer(target, o)));

      // 2. Persistir eliminação no Firestore e no armazenamento local
      await deleteFrequentCustomer(target, { deleteAssociatedOrders: true, actor: user });

      showToast(`Cliente "${target.name}" eliminado com sucesso!`, 'info');
      setCustomerToDelete(null);
    } catch (err) {
      console.error('[FrequentCustomersView] Erro ao eliminar cliente:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao eliminar cliente.';
      showToast(msg, 'error');
    } finally {
      setIsDeletingCustomer(false);
    }
  };

  const handleCreateNewCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = newPhone.replace(/\D/g, '');
    if (!cleanPhone || !newName.trim()) return;
    if (!db) return;

    const cleanKey = newAccessKey.trim().toUpperCase();
    if (cleanKey && !isValidAccessKeyFormat(cleanKey)) {
      showToast('Formato de chave de acesso inválido.', 'error');
      return;
    }
    const dup = findDuplicateAccessKeyCustomer(cleanKey);
    if (dup) {
      showToast(`A chave ${cleanKey} já está associada a ${dup.name || 'outro cliente'}.`, 'error');
      return;
    }

    try {
      await ensureActiveFirestoreSession(user);
      const customerDoc = sanitizeFirestoreData({
        name: newName.trim(),
        phone: cleanPhone,
        ordersCount: 0,
        totalSpent: 0,
        lastOrderAt: Timestamp.now(),
        lastAddress: newAddress.trim(),
        lastPostalCode: newPostalCode.trim(),
        lastCity: newCity.trim(),
        notes: newNotes.trim(),
        ...(cleanKey ? { accessKey: cleanKey } : {}),
        updatedAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'customers', cleanPhone), customerDoc, { merge: true });
      if (cleanKey) {
        try {
          await syncCustomerAccessKey({
            accessKey: cleanKey,
            customerId: cleanPhone,
            name: newName.trim(),
            phone: cleanPhone,
          });
          const linkedCreate = await linkManualOrdersByPhone({
            phone: cleanPhone,
            targetClientId: cleanPhone,
            actorId: user?.id,
          });
          if (linkedCreate.migrated > 0) {
            showToast(
              `Cliente criado e ${linkedCreate.migrated} pedido(s) manual(is) vinculado(s) (${linkedCreate.orderCodes.join(', ')}).`,
              'success'
            );
          }
        } catch (syncErr) {
          const code = (syncErr as { code?: string } | null)?.code;
          if (user?.role === 'controller' && code === 'permission-denied') {
            console.info('[FrequentCustomersView] Sincronização de access_keys ignorada para controller.');
          } else {
            console.error('[FrequentCustomersView] Falha ao sincronizar access_keys (criação):', syncErr);
            showToast('Cliente criado, mas a chave não sincronizou em access_keys (ver consola).', 'error');
          }
        }
      }
      showToast('Cliente registado com sucesso!', 'success');
      setIsCreatingNew(false);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
      setNewPostalCode('');
      setNewCity('');
      setNewNotes('');
      setNewAccessKey('');
    } catch (err) {
      console.error('[FrequentCustomersView] Erro ao criar cliente:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao registar cliente.';
      showToast(msg, 'error');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (creditFilter === 'with_credit' && (c.openCreditAmount || 0) <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        (c.lastAddress || '').toLowerCase().includes(q)
      );
    });
  }, [customers, creditFilter, search]);

  return (
    <div className="pt-3 space-y-4 not-italic tabular-nums">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white uppercase tracking-tight">
            Clientes Frequentes ({customers.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Base de dados consolidada com preferências, saldo a crédito ("fiado") e histórico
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

      {/* Resumo & Filtro Rápido de Clientes com Fiado em Aberto */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCreditFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
              creditFilter === 'all'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Todos ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setCreditFilter('with_credit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer tabular-nums ${
              creditFilter === 'with_credit'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
            }`}
          >
            <HandCoins size={13} />
            <span>Com Fiado em Aberto ({customersWithOpenCreditCount})</span>
          </button>
        </div>

        <div className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
          Saldo Total em Aberto ("Fiado"):{' '}
          <strong className={totalOpenCreditAcrossCustomers > 0 ? 'text-amber-600 dark:text-amber-400 font-black' : 'text-emerald-600 dark:text-emerald-400 font-black'}>
            {formatEur(totalOpenCreditAcrossCustomers)}
          </strong>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 p-8 text-center text-xs font-medium text-slate-500">
          Nenhum cliente encontrado para este filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((c) => {
            const openCredit = Number(c.openCreditAmount || 0);
            const openCreditCount = Number(c.openCreditOrdersCount || 0);
            const overdueCredit = Number(c.overdueCreditAmount || 0);

            return (
              <div
                key={c.id || c.phone || c.name}
                className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-2xs flex flex-col justify-between space-y-3 ${
                  overdueCredit > 0
                    ? 'border-rose-300 dark:border-rose-800'
                    : openCredit > 0
                      ? 'border-amber-300 dark:border-amber-800/80'
                      : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span
                      className="font-extrabold text-sm text-slate-900 dark:text-white truncate min-w-0 flex-1"
                      title={c.name}
                    >
                      {c.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryCustomer(c)}
                      className="text-[10px] bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold shrink-0 tabular-nums flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                      title="Ver Histórico de Pedidos"
                    >
                      <History size={11} className="" />
                      <span>{c.ordersCount} {c.ordersCount === 1 ? "pedido" : "pedidos"}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    <Phone size={12} className="text-slate-400" />
                    <span>{c.phone || '—'}</span>
                  </div>
                  {c.lastAddress && (
                    <div className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <MapPin size={12} className="mt-0.5 text-slate-400" />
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

                  {/* Histórico Financeiro: Total Gasto & Saldo em Aberto ("Fiado") */}
                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Total Gasto:</span>
                      <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatEur(c.totalSpent || 0)}
                      </strong>
                    </div>

                    {openCredit > 0 ? (
                      <div
                        className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 border text-[11px] ${
                          overdueCredit > 0
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <span className="font-bold flex items-center gap-1">
                          {overdueCredit > 0 ? <AlertTriangle size={12} /> : <HandCoins size={12} />}
                          <span>
                            Em Aberto ("Fiado")
                            {openCreditCount > 0 ? ` • ${openCreditCount}` : ''}
                          </span>
                        </span>
                        <strong className="font-black tabular-nums">
                          {formatEur(openCredit)}
                        </strong>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
                        <span>Em Aberto ("Fiado"):</span>
                        <strong className="tabular-nums font-bold text-slate-500 dark:text-slate-400">
                          {formatEur(0)}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="space-y-1.5">
  <div className="grid grid-cols-2 gap-1.5">
    <button
                          type="button"
                          onClick={() => setSelectedHistoryCustomer(c)}
                          title="Ver Histórico Completo de Pedidos"
                          className="min-w-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors w-full min-w-0 px-2 py-1.5 text-[11px] font-bold leading-tight whitespace-nowrap overflow-hidden text-ellipsis inline-flex items-center justify-center gap-1 rounded-xl"
                        >
                          <History size={14} className="shrink-0" />
                          <span className="truncate">Histórico</span>
                        </button>
    <button
                          type="button"
                          onClick={() => setEditingCustomer(c)}
                          title="Editar Ficha"
                          className="min-w-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors w-full min-w-0 px-2 py-1.5 text-[11px] font-bold leading-tight whitespace-nowrap overflow-hidden text-ellipsis inline-flex items-center justify-center gap-1 rounded-xl"
                        >
                          <Edit2 size={14} className="shrink-0" />
                          <span className="truncate">Editar</span>
                        </button>
  </div>
  <button
                          type="button"
                          onClick={() => setCustomerToDelete(c)}
                          title="Apagar Cliente"
                          className="min-w-0 inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 font-bold whitespace-nowrap hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition-colors w-full min-w-0 px-2 py-1.5 text-[11px] font-bold leading-tight whitespace-nowrap overflow-hidden text-ellipsis inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-600 dark:text-red-400 hover:bg-red-100"
                        >
                          <Trash2 size={14} className="shrink-0" />
                          <span className="truncate">Apagar</span>
                        </button>
</div>

                  <button
                    type="button"
                    onClick={() => onSelectCustomerForOrder(c)}
                    className="w-full py-2 px-3 text-xs font-black text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                    title="Criar Novo Pedido para este Cliente"
                  >
                    <ShoppingBag size={13} className="shrink-0" />
                    <span>+ Pedido</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Criação de Novo Cliente */}
      {isCreatingNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
              <h3 className="font-extrabold text-sm uppercase">Criar Novo Cliente</h3>
              <button type="button" onClick={() => setIsCreatingNew(false)}><X size={16} /></button>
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
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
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
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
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
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Chave de Acesso (Opcional)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="ex: MRM-8F3K2A"
                    value={newAccessKey}
                    onChange={(e) => setNewAccessKey(e.target.value.toUpperCase())}
                    className="flex-1 p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono uppercase text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setNewAccessKey(generateMarmitaKey())}
                    className="px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Gerar chave
                  </button>
                </div>
                {newAccessKey && !isValidAccessKeyFormat(newAccessKey) && (
                  <p className="text-[11px] text-rose-600 mt-1">Formato de chave inválido.</p>
                )}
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
              <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex-1 min-w-[88px] whitespace-nowrap shrink-0">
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
              <button type="button" onClick={() => setEditingCustomer(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              {canAssignController && (
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                    Controller / Vendedor atribuído
                  </label>
                  <select
                    value={editAssignedControllerId}
                    onChange={(e) => setEditAssignedControllerId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                  >
                    <option value="">Sem controller atribuído</option>
                    {controllersPool.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.role || 'controller'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Chave de Acesso</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <KeyRound size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={editingCustomer.accessKey || ''}
                      onChange={(e) =>
                        setEditingCustomer((prev) =>
                          prev ? { ...prev, accessKey: e.target.value.toUpperCase() } : prev
                        )
                      }
                      placeholder="Ex.: MRM-A1B2C3"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingCustomer((prev) =>
                        prev ? { ...prev, accessKey: generateMarmitaKey() } : prev
                      )
                    }
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shrink-0"
                  >
                    Gerar chave
                  </button>
                </div>
                {editingCustomer.accessKey && !isValidAccessKeyFormat(editingCustomer.accessKey) && (
                  <p className="text-[10px] text-amber-600 mt-1">
                    Formato não padrão — confirma antes de guardar.
                  </p>
                )}
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={editingCustomer.name}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Telemóvel</label>
                <input
                  type="text"
                  value={editingCustomer.phone || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Morada Completa</label>
                <input
                  type="text"
                  placeholder="ex: Rua Principal 5, 2º Dto"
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
                    placeholder="2780-000"
                    value={editingCustomer.lastPostalCode || ''}
                    onChange={(e) => setEditingCustomer({ ...editingCustomer, lastPostalCode: e.target.value })}
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Localidade</label>
                  <input
                    type="text"
                    placeholder="Oeiras"
                    value={editingCustomer.lastCity || ''}
                    onChange={(e) => setEditingCustomer({ ...editingCustomer, lastCity: e.target.value })}
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Notas / Preferências</label>
                <textarea
                  value={editingCustomer.notes || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, notes: e.target.value })}
                  className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800"
                  rows={2}
                  placeholder="ex: Prefere pagar no final do mês, etc."
                />
              </div>
              <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex-1 min-w-[88px] whitespace-nowrap shrink-0">
                Guardar Alterações
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Modal de Histórico de Pedidos do Cliente */}
      {selectedHistoryCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 not-italic">
          <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col not-italic">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2 truncate">
                    <History size={18} className="text-indigo-600 dark:text-indigo-400" />
                    <span>{selectedHistoryCustomer.name}</span>
                  </h3>
                  <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold tabular-nums">
                    {selectedCustomerOrders.length} {selectedCustomerOrders.length === 1 ? 'pedido registado' : 'pedidos registados'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Total Gasto Consolidado: <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">{formatEur(selectedHistoryCustomer.totalSpent || 0)}</strong>
                  {selectedHistoryCustomer.phone ? ` • Tel: ${selectedHistoryCustomer.phone}` : ' • Sem telefone'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedHistoryCustomer(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Alerta de Crédito em Aberto */}
            {Number(selectedHistoryCustomer.openCreditAmount || 0) > 0 && (
              <div className="shrink-0 flex items-center justify-between rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2 font-bold">
                  <HandCoins size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    Saldo a Crédito ("Fiado") em Aberto
                    {selectedHistoryCustomer.openCreditOrdersCount ? ` • ${selectedHistoryCustomer.openCreditOrdersCount} pendentes` : ''}
                  </span>
                </div>
                <strong className="text-sm font-extrabold tabular-nums">
                  {formatEur(selectedHistoryCustomer.openCreditAmount || 0)}
                </strong>
              </div>
            )}

            {/* Lista de Encomendas do Cliente */}
            <div className="overflow-y-auto space-y-2.5 flex-1 pr-1">
              {selectedCustomerOrders.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  Nenhum pedido encontrado no histórico deste cliente.
                </div>
              ) : (
                selectedCustomerOrders.map((ord) => {
                  const rawStatus = String(ord.status || 'recebido').toLowerCase().trim();
                  const meta = ORDER_STATUS_META[rawStatus as keyof typeof ORDER_STATUS_META] ?? ORDER_STATUS_META['recebido'];
                  const settled = isOrderSettled(ord);
                  const isCredit = isOrderOpenCredit(ord);
                  const isOverdue = isCredit && isCreditOverdue(ord.creditDueDate, false);

                  return (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2 transition-all hover:bg-slate-50 dark:hover:bg-slate-800/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono tabular-nums text-xs font-black text-slate-900 dark:text-white">
                              #{ord.orderCode}
                            </span>

                            {/* Estado Operacional */}
                            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.2 text-[10px] font-bold ${meta.badgeClass}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                              {meta.label}
                            </span>

                            {/* Estado de Pagamento */}
                            {settled ? (
                              <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 inline-flex items-center gap-1">
                                <CheckCircle2 size={10} /> Pago
                              </span>
                            ) : isCredit ? (
                              <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                                isOverdue
                                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800'
                                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800'
                              }`}>
                                <HandCoins size={10} /> Crédito ("Fiado"){isOverdue ? ' • Vencido' : ''}
                              </span>
                            ) : (
                              <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-200 border border-orange-200 dark:border-orange-800">
                                Em Aberto
                              </span>
                            )}

                            {/* Modalidade */}
                            <span className="text-[10px] font-medium text-slate-400 inline-flex items-center gap-1">
                              {ord.deliveryMode === 'delivery' ? <Truck size={10} /> : <ShoppingBag size={10} />}
                              {ord.deliveryMode === 'delivery' ? 'Entrega' : 'Takeaway'}
                            </span>
                          </div>

                          <p className="tabular-nums text-[11px] text-slate-400 mt-1">
                            {formatDateTimePt(ord.createdAt)}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-extrabold text-sm tabular-nums text-slate-900 dark:text-white">
                            {formatEur(ord.totalAmount)}
                          </span>
                        </div>
                      </div>

                      {/* Resumo de Itens */}
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate">
                        {ord.items.map((it) => `${it.quantity}x ${it.name}`).join(' • ')}
                      </p>

                      {/* Botões do Pedido */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(ord)}
                          className="py-1 px-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <FileText size={11} />
                          <span>Recibo & Detalhes</span>
                        </button>

                        {!settled && !isOwnHistoryOrder(ord) && (
                          <button
                            type="button"
                            disabled={settlingOrderId === ord.id}
                            onClick={() => handleSettleHistoryOrder(ord)}
                            className="py-1 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                          >
                            <Check size={11} />
                            <span>Liquidar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Recibo Isolado do Histórico */}
      {receiptOrder && (
        <OrderReceiptModal
          order={receiptOrder}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {/* Modal de Confirmação de Eliminação de Cliente (Super Admin) */}
      {customerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 not-italic">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-3 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Eliminar Cliente Frequente
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  Tem a certeza que deseja eliminar a ficha de <strong className="text-slate-900 dark:text-white">{customerToDelete.name}</strong>?
                </p>
              </div>
            </div>

            {/* Caixa de Aviso de Pedidos e Fiado */}
            {((customerToDelete.ordersCount || 0) > 0 || (customerToDelete.openCreditAmount || 0) > 0) && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs space-y-1.5">
                <span className="font-extrabold text-rose-800 dark:text-rose-300 block">
                  Aviso de impacto:
                </span>
                {(customerToDelete.ordersCount || 0) > 0 && (
                  <p className="text-rose-700 dark:text-rose-400 tabular-nums">
                    • Este cliente tem <strong>{customerToDelete.ordersCount}</strong> {customerToDelete.ordersCount === 1 ? 'pedido registado' : 'pedidos registados'}.
                  </p>
                )}
                {(customerToDelete.openCreditAmount || 0) > 0 && (
                  <p className="text-rose-700 dark:text-rose-400 font-bold tabular-nums">
                    • Possui um saldo devedor em "Fiado" de <strong className="underline">{formatEur(customerToDelete.openCreditAmount || 0)}</strong> pendente.
                  </p>
                )}
                <p className="text-[11px] text-rose-600 dark:text-rose-400/90 pt-1">
                  A eliminação removerá o registo e atualizará imediatamente o saldo global de fiado em aberto e contadores.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isDeletingCustomer}
                onClick={() => setCustomerToDelete(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeletingCustomer}
                onClick={handleConfirmDeleteCustomer}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-xs font-bold text-white shadow-md shadow-rose-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {isDeletingCustomer ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>{isDeletingCustomer ? 'A Eliminar...' : 'Sim, Eliminar Cliente'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};