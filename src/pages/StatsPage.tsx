import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, TrendingUp, Truck, Download, Star, Tag, PlusCircle, Trash2, } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { subscribeOrders, subscribeReviews, subscribePromoCodes, addPromoCode, deletePromoCode } from '../services/dataService';
import type { MarmitaOrder, Review, PromoCode } from '../types';
import { formatDateTimePt, formatEur } from '../utils/format';

export const StatsPage: React.FC = () => {
  const { user, isController, isAdmin, isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  
  const [orders, setOrders] = useState<MarmitaOrder[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);

  // Promo Form
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percentage' | 'fixed' | 'free_delivery'>('percentage');
  const [promoValue, setPromoValue] = useState('');
  const [submittingPromo, setSubmittingPromo] = useState(false);

  // Time filter for controller
  const [timeFilter, setTimeFilter] = useState<'hoje' | 'semana' | 'mes'>('mes');

  useEffect(() => {
    if (!user) return;
    const unsubOrd = subscribeOrders(user, setOrders);
    
    let unsubRev = () => {};
    let unsubPromo = () => {};
    if (isAdmin || isSuperAdmin) {
      unsubRev = subscribeReviews(setReviews);
      unsubPromo = subscribePromoCodes(setPromoCodes);
    }
    
    return () => {
      unsubOrd();
      unsubRev();
      unsubPromo();
    };
  }, [user, isAdmin, isSuperAdmin]);

  const metrics = useMemo(() => {
    const totalSales = orders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalCommission = orders.reduce((sum, o) => sum + o.commissionAmount, 0);
    const totalDebt = orders.reduce((sum, o) => sum + o.debtAmount, 0);
    const totalPaid = orders.reduce((sum, o) => sum + o.paidAmount, 0);
    const totalDiscounts = orders.reduce((sum, o) => sum + o.discountAmount, 0);
    const totalDeliveryFees = orders.reduce((sum, o) => sum + o.deliveryFee, 0);
    const paidPct = totalSales > 0 ? Math.round((totalPaid / totalSales) * 100) : 0;

    const avgRating = reviews.length > 0 
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '0.0';

    return {
      totalSales,
      totalCommission,
      totalDebt,
      totalPaid,
      totalDiscounts,
      totalDeliveryFees,
      paidPct,
      avgRating,
      reviewsCount: reviews.length
    };
  }, [orders, reviews]);

  const controllerMetrics = useMemo(() => {
    if (!isController) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    
    const dayOfW = now.getDay() || 7;
    const week = today - (dayOfW - 1) * 86400000;
    const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let filtered = orders;
    if (timeFilter === 'hoje') {
      filtered = orders.filter(o => new Date(o.createdAt).getTime() >= today);
    } else if (timeFilter === 'semana') {
      filtered = orders.filter(o => new Date(o.createdAt).getTime() >= week);
    } else if (timeFilter === 'mes') {
      filtered = orders.filter(o => new Date(o.createdAt).getTime() >= month);
    }

    const sales = filtered.reduce((sum, o) => sum + o.totalAmount, 0);
    const com = filtered.reduce((sum, o) => sum + o.commissionAmount, 0);

    return { sales, com, count: filtered.length };
  }, [orders, isController, timeFilter]);

  const exportCSV = () => {
    const headers = ['Data', 'Código', 'Cliente', 'Estado', 'Modalidade', 'Pagamento', 'NIF', 'Total (€)', 'Itens'];
    const rows = orders.filter(o => o.status === 'entregue').map(o => {
      const date = formatDateTimePt(o.createdAt).replace(',', '');
      const itemsStr = o.items.map(i => `${i.quantity}x ${i.name}`).join('; ');
      return [
        date, o.orderCode, o.clientName, o.status, o.deliveryMode, o.paymentMethod, o.nif || '', 
        o.totalAmount.toFixed(2), itemsStr
      ].map(v => `"${v}"`).join(',');
    });
    
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_encomendas_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setSubmittingPromo(true);
    try {
      await addPromoCode({
        code: promoCode,
        type: promoType,
        value: Number(promoValue) || 0,
        isActive: true
      });
      setPromoCode('');
      setPromoValue('');
      showToast('Código adicionado com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao adicionar código.', 'error');
    } finally {
      setSubmittingPromo(false);
    }
  };

  const handleDeletePromo = async (id: string) => {
    try {
      await deletePromoCode(id);
      showToast('Código removido.', 'info');
    } catch {
      showToast('Erro ao remover código.', 'error');
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-[#020617] pb-[calc(92px+env(safe-area-inset-bottom,0px))] transition-colors">
      <AppHeader
        title={isController ? "A Minha Operação" : "Visão Financeira & Operacional"}
        subtitle="Métricas em tempo real"
      />

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        
        {/* Admin / Super Admin View */}
        {(isAdmin || isSuperAdmin) && (
          <>
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Faturação Bruta</span>
                  <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-500" />
                </div>
                <div className="tabular-nums mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
                  {formatEur(metrics.totalSales)}
                </div>
              </div>
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Avaliações</span>
                  <Star className="h-4 w-4 text-orange-500" />
                </div>
                <div className="tabular-nums mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
                  {metrics.avgRating} <span className="text-[10px] text-slate-400">({metrics.reviewsCount})</span>
                </div>
              </div>
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Taxas Entrega</span>
                  <Truck className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="tabular-nums mt-2 text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  {formatEur(metrics.totalDeliveryFees)}
                </div>
              </div>
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Descontos</span>
                  <Tag className="h-4 w-4 text-rose-500" />
                </div>
                <div className="tabular-nums mt-2 text-xl font-extrabold text-rose-600 dark:text-rose-400">
                  {formatEur(metrics.totalDiscounts)}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Exportar Dados</h3>
                <button
                  onClick={exportCSV}
                  className="flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2 text-xs font-bold transition hover:bg-slate-800 dark:hover:bg-white"
                >
                  <Download className="h-3.5 w-3.5" /> Exportar CSV
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Exporta os pedidos com estado "Entregue" num formato compatível com Excel e Google Sheets, incluindo informação de NIF para faturação.</p>
            </section>

            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">Gestão de Códigos Promocionais</h3>
              
              <form onSubmit={handleAddPromo} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4">
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="CÓDIGO (ex: MARMITA10)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs uppercase text-slate-900 dark:text-white outline-none focus:border-orange-500 sm:col-span-2"
                />
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as any)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-orange-500"
                >
                  <option value="percentage">% Desconto</option>
                  <option value="fixed">€ Fixo</option>
                  <option value="free_delivery">Entrega Grátis</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    step={promoType === 'fixed' ? '0.1' : '1'}
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder={promoType === 'free_delivery' ? '-' : 'Valor'}
                    disabled={promoType === 'free_delivery'}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-orange-500 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={submittingPromo}
                    className="shrink-0 flex items-center justify-center w-9 h-9 rounded-xl bg-orange-600 text-white disabled:opacity-50"
                  >
                    <PlusCircle className="h-4 w-4" />
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {promoCodes.length === 0 ? (
                  <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-4">Nenhum código ativo.</div>
                ) : (
                  promoCodes.map((promo) => (
                    <div key={promo.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-2.5">
                      <div className="flex items-center gap-2">
                        <Tag className="h-4 w-4 text-emerald-500" />
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{promo.code}</span>
                        <span className="text-[10px] font-semibold rounded-md bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-400 px-1.5 py-0.5">
                          {promo.type === 'percentage' ? `${promo.value}%` : promo.type === 'fixed' ? `${promo.value}€` : 'Entrega Grátis'}
                        </span>
                      </div>
                      <button
                        onClick={() => handleDeletePromo(promo.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        )}

        {/* Controller View */}
        {isController && controllerMetrics && (
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-orange-600" />
              As Minhas Comissões ({user?.commissionRate}%)
            </h3>

            <div className="flex gap-2 mb-6 bg-slate-50 dark:bg-slate-800 p-1 rounded-xl">
              <button
                onClick={() => setTimeFilter('hoje')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${timeFilter === 'hoje' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
              >
                Hoje
              </button>
              <button
                onClick={() => setTimeFilter('semana')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${timeFilter === 'semana' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
              >
                Esta Semana
              </button>
              <button
                onClick={() => setTimeFilter('mes')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${timeFilter === 'mes' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
              >
                Este Mês
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-100 dark:border-slate-800/50 bg-slate-50 dark:bg-slate-800/20 p-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">Total Faturado</p>
                <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white tabular-nums">{formatEur(controllerMetrics.sales)}</p>
                <p className="mt-1 text-[10px] font-medium text-slate-400">{controllerMetrics.count} pedidos validados</p>
              </div>
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-900/20 p-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-800 dark:text-emerald-400">Comissão Ganha</p>
                <p className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-500 tabular-nums">{formatEur(controllerMetrics.com)}</p>
                <p className="mt-1 text-[10px] font-medium text-emerald-600/70 dark:text-emerald-400/70">A liquidar no fecho</p>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
