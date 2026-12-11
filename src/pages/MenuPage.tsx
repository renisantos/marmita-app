import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, BookmarkCheck, ShoppingBag, Pencil, PlusCircle, Flame, Heart, Info } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { DishThumbnail } from '../components/DishThumbnail';
import { DishFormModal } from '../components/DishFormModal';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import {
  addDishIcon,
  deleteDish,
  deleteDishIcon,
  loadDraft,
  saveDish,
  saveDraft,
  subscribeDishIcons,
  subscribeMenu,
} from '../services/dataService';
import type { CartItem, DishIconItem, MarmitaDish } from '../types';
import { formatEur } from '../utils/format';

type MenuTab = 'all' | 'saved';

export const MenuPage: React.FC = () => {
  const { user, canManageMenu, isSuperAdmin } = useAuth();
  const { addFromMenu, savedItems, saveForLater, deleteSavedItem } = useCart();
  const { showToast, triggerHaptic } = useToast();

  const [dishes, setDishes] = useState<MarmitaDish[]>([]);
  const [dishIcons, setDishIcons] = useState<DishIconItem[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [savingDraft, setSavingDraft] = useState(false);
  const [editingDish, setEditingDish] = useState<MarmitaDish | null>(null);
  const [isDishModalOpen, setIsDishModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MenuTab>('all');

  useEffect(() => {
    const unsubMenu = subscribeMenu(setDishes);
    const unsubIcons = subscribeDishIcons(setDishIcons);
    return () => {
      unsubMenu();
      unsubIcons();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    loadDraft(user.id)
      .then((draft) => {
        if (!mounted || !draft || !draft.menuItems?.length) return;
        const next: Record<string, number> = {};
        draft.menuItems.forEach((item) => {
          if (item.quantity > 0) next[item.dishId] = item.quantity;
        });
        setQuantities(next);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [user]);

  const savedDishIds = useMemo(() => new Set(savedItems.map(s => s.dishId)), [savedItems]);

  const visibleDishes = useMemo(() => {
    let filtered = canManageMenu ? dishes : dishes.filter((d) => d.available);
    if (activeTab === 'saved') {
      filtered = filtered.filter(d => savedDishIds.has(d.id));
    }
    return filtered;
  }, [dishes, canManageMenu, activeTab, savedDishIds]);

  const selectedCount = useMemo(
    () => Object.values(quantities).reduce((sum, q) => sum + (q || 0), 0),
    [quantities]
  );

  const selectedSubtotal = useMemo(
    () =>
      dishes.reduce((sum, dish) => {
        const qty = quantities[dish.id] || 0;
        return sum + dish.price * qty;
      }, 0),
    [dishes, quantities]
  );

  const stepQty = (dishId: string, delta: number) => {
    triggerHaptic();
    setQuantities((prev) => {
      const nextVal = Math.max(0, (prev[dishId] || 0) + delta);
      return { ...prev, [dishId]: nextVal };
    });
  };

  const handleSaveDraft = async () => {
    if (!user) return;
    setSavingDraft(true);
    try {
      const draftItems: CartItem[] = dishes
        .filter((d) => (quantities[d.id] || 0) > 0)
        .map((d) => ({
          dishId: d.id,
          name: d.name,
          unitPrice: d.price,
          quantity: quantities[d.id],
          iconUrl: d.iconUrl,
        }));
      await saveDraft(user.id, { menuItems: draftItems });
      showToast(
        draftItems.length > 0
          ? 'Rascunho guardado com sucesso!'
          : 'Rascunho limpo com sucesso.',
        'info'
      );
    } catch {
      showToast('Erro ao guardar o rascunho.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleAddToCart = () => {
    if (selectedCount === 0) {
      showToast('Selecione pelo menos 1 marmita antes de pedir.', 'error');
      return;
    }
    const added = addFromMenu(dishes, quantities);
    if (added > 0) {
      setQuantities({});
      showToast(
        `${added} ${added === 1 ? 'marmita adicionada' : 'marmitas adicionadas'} ao carrinho!`,
        'success'
      );
    }
  };

  const toggleSaveForLater = async (dish: MarmitaDish) => {
    if (!user) return;
    triggerHaptic();
    const savedItem = savedItems.find(s => s.dishId === dish.id);
    if (savedItem) {
      await deleteSavedItem(savedItem.id);
      showToast('Removido dos guardados.', 'info');
    } else {
      await saveForLater({
        dishId: dish.id,
        name: dish.name,
        unitPrice: dish.price,
        quantity: 1,
        iconUrl: dish.iconUrl
      });
      showToast('Guardado para mais tarde!', 'success');
    }
  };

  return (
    <div
      className={`min-h-dvh bg-slate-50 dark:bg-[#020617] ${
        selectedCount > 0
          ? "pb-[calc(146px+env(safe-area-inset-bottom,0px))]"
          : "pb-[calc(76px+env(safe-area-inset-bottom,0px))]"
      } transition-colors not-italic`}
    >
      <AppHeader
        title="Ementa"
        subtitle="Marmitas frescas e equilibradas do dia"
        rightSlot={
          canManageMenu ? (
            <button
              type="button"
              onClick={() => {
                setEditingDish(null);
                setIsDishModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-bold text-white dark:text-slate-900 shadow-xs active:scale-[0.97] transition-colors"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Nova</span>
            </button>
          ) : null
        }
      />

      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+56px)] z-20 bg-slate-50/90 dark:bg-[#020617]/90 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 transition-colors">
        <div className="mx-auto max-w-2xl px-4 py-2.5 flex items-center gap-3">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
              activeTab === 'all'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            Toda a Ementa
          </button>
          <button
            onClick={() => setActiveTab('saved')}
            className={`px-4 py-1.5 flex items-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
              activeTab === 'saved'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${activeTab === 'saved' ? 'fill-white' : ''}`} />
            Guardados ({savedItems.length})
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-2xl space-y-3 px-4 pt-4">
        {visibleDishes.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50">
            <ShoppingBag className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-700 mb-4" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Nenhum prato encontrado</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Experimente alterar os filtros ou voltar mais tarde.</p>
          </div>
        ) : (
          visibleDishes.map((dish) => {
            const qty = quantities[dish.id] || 0;
            const isSaved = savedDishIds.has(dish.id);
            return (
              <article
                key={dish.id}
                className={`rounded-3xl border bg-white dark:bg-slate-900 p-3.5 shadow-2xs transition-colors relative overflow-hidden ${
                  qty > 0
                    ? 'border-orange-300 dark:border-orange-700 ring-1 ring-orange-200/70 dark:ring-orange-900/50'
                    : 'border-slate-200/80 dark:border-slate-800'
                } ${!dish.available ? 'opacity-70 grayscale-[0.2]' : ''}`}
              >
                {!dish.available && (
                  <div className="absolute top-4 left-[-30px] -rotate-45 bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest py-1 w-32 text-center shadow-sm z-10">
                    Esgotado
                  </div>
                )}
                <div className="flex items-start gap-3.5 relative z-0">
                  <DishThumbnail src={dish.iconUrl} alt={dish.name} />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">
                            {dish.name}
                          </h2>
                        </div>
                        <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {dish.category && (
                            <span className="rounded-md bg-orange-50 dark:bg-orange-900/30 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:text-orange-400">
                              {dish.category}
                            </span>
                          )}
                          {dish.stockQuantity !== undefined && dish.stockQuantity > 0 && (
                            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              dish.stockQuantity <= 5
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 ring-1 ring-inset ring-rose-500/20'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                            }`}>
                              Stock: {dish.stockQuantity}
                            </span>
                          )}
                          {dish.calories && (
                            <span className="inline-flex items-center gap-0.5">
                              <Flame className="h-3 w-3 text-amber-500" />
                              {dish.calories} kcal
                            </span>
                          )}
                          {dish.proteinGrams && <span>{dish.proteinGrams}g prot</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {user && !canManageMenu && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); toggleSaveForLater(dish); }}
                            className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30 dark:hover:text-rose-400 transition-colors"
                            aria-label="Guardar para mais tarde"
                          >
                            <Heart className={`h-5 w-5 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
                          </button>
                        )}
                        {canManageMenu && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDish(dish);
                              setIsDishModalOpen(true);
                            }}
                            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition-colors"
                            aria-label={`Editar ${dish.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {dish.description}
                    </p>
                    
                    {dish.allergens && (
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-rose-600/80 dark:text-rose-400/80 font-medium">
                        <Info className="h-3 w-3" />
                        Alergénios: {dish.allergens}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="tabular-nums text-base font-extrabold text-slate-900 dark:text-white">
                        {formatEur(dish.price)}
                      </span>

                      <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1">
                        <button
                          type="button"
                          disabled={!dish.available || qty === 0}
                          onClick={() => stepQty(dish.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 shadow-2xs transition active:scale-95 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="tabular-nums min-w-[26px] text-center text-sm font-bold text-slate-900 dark:text-white">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={!dish.available || (dish.stockQuantity !== undefined && qty >= dish.stockQuantity)}
                          onClick={() => stepQty(dish.id, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-600 text-white shadow-2xs transition active:scale-95 disabled:opacity-40 disabled:grayscale"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </main>

      {/* Rodapé dinâmico de encomenda quando há marmitas selecionadas */}
      {selectedCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom,0px))] z-30 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#020617]/95 px-4 py-3 backdrop-blur-xl shadow-lg transition-all not-italic">
          <div className="mx-auto max-w-2xl">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="tabular-nums font-semibold flex items-center gap-1.5">
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-orange-600 text-[10px] font-bold text-white px-1">
                  {selectedCount}
                </span>
                <span>{selectedCount === 1 ? "marmita selecionada" : "marmitas selecionadas"}</span>
              </span>
              <div className="flex items-center gap-2.5">
                <span className="tabular-nums font-extrabold text-sm text-slate-900 dark:text-white">
                  Subtotal: {formatEur(selectedSubtotal)}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantities({})}
                  className="text-[10px] font-bold text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={savingDraft}
                onClick={handleSaveDraft}
                className="flex items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-white transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <BookmarkCheck className="h-4 w-4 text-orange-600 dark:text-orange-500" />
                <span>{savingDraft ? "A guardar..." : "Salvar"}</span>
              </button>

              <button
                type="button"
                onClick={handleAddToCart}
                className="flex items-center justify-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Pedir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <DishFormModal
        isOpen={isDishModalOpen}
        dish={editingDish}
        nextSortOrder={dishes.length + 1}
        icons={dishIcons}
        isSuperAdmin={isSuperAdmin}
        onClose={() => setIsDishModalOpen(false)}
        onSave={async (payload) => {
          await saveDish(payload);
          showToast(payload.id ? 'Marmita atualizada!' : 'Marmita adicionada à ementa!', 'success');
        }}
        onDelete={async (dishId) => {
          await deleteDish(dishId);
          showToast('Marmita apagada da ementa.', 'info');
        }}
        onAddIcon={async (label, url) => {
          const created = await addDishIcon(label, url);
          showToast('Ícone adicionado à galeria!', 'success');
          return created;
        }}
        onDeleteIcon={async (iconId) => {
          await deleteDishIcon(iconId);
          showToast('Ícone removido da galeria.', 'info');
        }}
      />
    </div>
  );
};
