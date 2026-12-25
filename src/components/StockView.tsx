import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { UtensilsCrossed, Search, Infinity as InfinityIcon, Check, Pause, Play } from 'lucide-react';
import { MarmitaDish } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { updateDishStock, updateDishRawStock } from '../services/dataService';
import { formatEur } from '../utils/format';

export type PackMode = 'packs_floor' | 'packs_exact' | 'manual';

export function computeDishPackUnits(params: {
  rawAmount: number;
  unit: 'un' | 'kg' | 'ml' | 'g' | 'l';
  packSize?: number | null;
  mode: PackMode;
  integerOnly?: boolean;
}): { units: number; remainderBase: number } {
  const toBase = (v: number, u: 'un' | 'kg' | 'ml' | 'g' | 'l') =>
    u === 'kg' || u === 'l' ? v * 1000 : v;

  const rawBase = Math.max(0, toBase(params.rawAmount, params.unit));
  const packBase =
    params.packSize && params.packSize > 0
      ? toBase(params.packSize, params.unit)
      : 0;

  if (params.mode === 'manual' || packBase <= 0) {
    const units = params.integerOnly ? Math.trunc(params.rawAmount) : params.rawAmount;
    return { units: Math.max(0, units), remainderBase: 0 };
  }

  if (params.mode === 'packs_exact') {
    return { units: rawBase / packBase, remainderBase: 0 };
  }

  const units = Math.floor(rawBase / packBase);
  return { units, remainderBase: rawBase - units * packBase };
}

interface StockViewProps {
  dishes?: MarmitaDish[];
  onRefresh?: () => void;
}

export const StockView: React.FC<StockViewProps> = ({ dishes: dishesProp, onRefresh }) => {
  const [internalDishes, setInternalDishes] = useState<MarmitaDish[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'limited' | 'low' | 'prepared' | 'bulk'>('all');
  const [unitOverrides, setUnitOverrides] = useState<Record<string, 'un' | 'kg' | 'ml' | 'g'>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [rawDrafts, setRawDrafts] = useState<Record<string, string>>({});
  const [rawUnits, setRawUnits] = useState<Record<string, 'kg' | 'ml' | 'g'>>({});
  const [rawIntOnly, setRawIntOnly] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (dishesProp && dishesProp.length > 0) {
      setInternalDishes(dishesProp);
      setLoading(false);
      return;
    }

    if (!isFirebaseConfigured || !db) {
      try {
        const raw = localStorage.getItem('marmita_menu') || localStorage.getItem('menu');
        const parsed = raw ? (JSON.parse(raw) as MarmitaDish[]) : [];
        setInternalDishes(Array.isArray(parsed) ? parsed : []);
      } catch {
        setInternalDishes([]);
      } finally {
        setLoading(false);
      }
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'menu'),
      (snap) => {
        const list: MarmitaDish[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MarmitaDish, 'id'>),
        }));
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setInternalDishes(list);
        setLoading(false);
      },
      (err) => {
        console.error('[StockView] Erro ao carregar ementa:', err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [dishesProp]);

  const dishes = dishesProp && dishesProp.length > 0 ? dishesProp : internalDishes;

  const inferStockUnit = (dish: MarmitaDish): 'un' | 'kg' | 'ml' | 'g' => {
    if (dish.stockUnit === 'un' || dish.stockUnit === 'kg' || dish.stockUnit === 'ml') {
      return dish.stockUnit;
    }
    const override = unitOverrides[dish.id];
    if (override) return override;
    const text = `${dish.name || ''} ${dish.category || ''}`.toLowerCase();
    if (/(sprite|cola|sumo|agua|água|bebida|vinho|cerveja|caldo|molho|oleo|óleo|azeite|leite|ml|litro)/.test(text)) {
      return 'ml';
    }
    if (/(kg|quilo|granel|farinha|arroz|massa|carne|peixe|frango|legume|peso)/.test(text)) {
      return 'kg';
    }
    return 'un';
  };

  const getStockStep = (unit: 'un' | 'kg' | 'ml' | 'g'): number => {
    if (unit === 'kg') return 0.1;
    if (unit === 'ml') return 100;
    return 1;
  };

  const formatStockValue = (qty: number, unit: 'un' | 'kg' | 'ml' | 'g'): string => {
    if (unit === 'kg') return `${Number(qty.toFixed(2))} kg`;
    if (unit === 'ml') return `${Math.round(qty)} ml`;
    return `${Math.round(qty)} un`;
  };



  const getAvailableUnitsDisplay = (dish: MarmitaDish, integerOnly: boolean): number | null => {
    if (integerOnly && typeof dish.rawMaterialQuantity === 'number') {
      return Math.trunc(dish.rawMaterialQuantity);
    }
    return typeof dish.stockQuantity === 'number' ? dish.stockQuantity : null;
  };

  const getRawUnit = (dish: MarmitaDish): 'kg' | 'ml' | 'g' => {
    if (rawUnits[dish.id]) return rawUnits[dish.id];
    if (
      dish.rawMaterialUnit === 'kg' ||
      dish.rawMaterialUnit === 'ml' ||
      dish.rawMaterialUnit === 'g'
    ) {
      return dish.rawMaterialUnit;
    }
    return inferStockUnit(dish) === 'ml' ? 'ml' : 'g';
  };

  const [rawPackDrafts, setRawPackDrafts] = useState<Record<string, string>>({});
  const [rawPackModes, setRawPackModes] = useState<Record<string, PackMode>>({});

  const getDishPackSize = (dish: MarmitaDish): number | null => {
    const draft = rawPackDrafts[dish.id];
    if (draft !== undefined) {
      const parsed = Number(draft.replace(',', '.'));
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
    return typeof dish.rawPackSize === 'number' && dish.rawPackSize > 0 ? dish.rawPackSize : null;
  };

  const getDishPackMode = (dish: MarmitaDish): PackMode => {
    if (rawPackModes[dish.id]) return rawPackModes[dish.id];
    if (dish.rawPackMode === 'packs_floor' || dish.rawPackMode === 'packs_exact' || dish.rawPackMode === 'manual') {
      return dish.rawPackMode;
    }
    return dish.rawMaterialIntegerOnly ? 'packs_floor' : 'manual';
  };

  const applyRawStock = async (
    dish: MarmitaDish,
    nextRaw: number | null,
    integerOnly?: boolean
  ) => {
    const unit = getRawUnit(dish);
    const mode = getDishPackMode(dish);
    const packSize = getDishPackSize(dish);
    const intOnly =
      typeof integerOnly === 'boolean'
        ? integerOnly
        : Boolean(rawIntOnly[dish.id] ?? dish.rawMaterialIntegerOnly);
    const calc =
      typeof nextRaw === 'number'
        ? computeDishPackUnits({
            rawAmount: nextRaw,
            unit,
            packSize,
            mode,
            integerOnly: intOnly,
          })
        : { units: 0, remainderBase: 0 };
    const nextStockQty =
      nextRaw === null
        ? undefined
        : mode === 'manual'
          ? dish.stockQuantity
          : calc.units;
    setSavingId(dish.id);
    try {
      await updateDishRawStock(dish.id, nextRaw, unit, intOnly, {
        packSize,
        packMode: mode,
        remainderBase: calc.remainderBase,
      });
      if (typeof nextStockQty === 'number') {
        await updateDishStock(dish.id, nextStockQty);
      }
      setInternalDishes((prev) =>
        prev.map((item) =>
          item.id === dish.id
            ? {
                ...item,
                rawMaterialQuantity: nextRaw === null ? undefined : nextRaw,
                rawMaterialUnit: unit,
                rawMaterialIntegerOnly: intOnly,
                rawPackSize: packSize ?? undefined,
                rawPackMode: mode,
                rawRemainderBase: calc.remainderBase,
                ...(typeof nextStockQty === 'number' ? { stockQuantity: nextStockQty } : {}),
              }
            : item
        )
      );
      setRawDrafts((prev) => {
        const next = { ...prev };
        delete next[dish.id];
        return next;
      });
      setRawPackDrafts((prev) => {
        const next = { ...prev };
        delete next[dish.id];
        return next;
      });
      await onRefresh?.();
    } catch (err) {
      console.error('Erro ao guardar matéria bruta:', err);
    } finally {
      setSavingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => {
      const matchesQuery = !q || (d.name || '').toLowerCase().includes(q);
      if (!matchesQuery) return false;
      const qty = typeof d.stockQuantity === 'number' ? d.stockQuantity : null;
      const unit = inferStockUnit(d);
      if (filterMode === 'limited') return qty !== null;
      if (filterMode === 'low') return qty !== null && qty <= 5;
      if (filterMode === 'prepared') return unit === 'un';
      if (filterMode === 'bulk') return unit === 'kg' || unit === 'ml';
      return true;
    });
  }, [dishes, search, filterMode, unitOverrides]);

  const applyStock = async (dish: MarmitaDish, nextStock: number | null, available?: boolean) => {
    setSavingId(dish.id);
    try {
      await updateDishStock(dish.id, nextStock, available);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[dish.id];
        return next;
      });
      onRefresh?.();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Cabeçalho alinhado com a Ementa */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Stock
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sincronizado automaticamente com os pratos da Ementa
          </p>
        </div>

        <div className="relative w-full sm:w-56">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar prato..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          />
        </div>
      </div>

      {/* Filtros em pills (mesmo padrão da Ementa) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'all', label: `Todos (${dishes.length})` },
          {
            id: 'limited',
            label: `Com limite (${dishes.filter((d) => typeof d.stockQuantity === 'number').length})`,
          },
          {
            id: 'low',
            label: `Baixo / Esgotado (${dishes.filter((d) => typeof d.stockQuantity === 'number' && d.stockQuantity <= 5).length})`,
          },
          {
            id: 'prepared',
            label: `Preparados un (${dishes.filter((d) => inferStockUnit(d) === 'un').length})`,
          },
          {
            id: 'bulk',
            label: `Quantidade kg/ml (${dishes.filter((d) => inferStockUnit(d) !== 'un').length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterMode(tab.id as 'all' | 'limited' | 'low' | 'prepared' | 'bulk')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
              filterMode === tab.id
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista vertical de cartões */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          A carregar pratos da ementa...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          Nenhum prato encontrado. Cria um prato em <strong>Ementa</strong> e ele aparecerá aqui automaticamente.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((dish) => {
            const current = typeof dish.stockQuantity === 'number' ? dish.stockQuantity : null;
            const currentStr = current === null ? '' : String(current);
            const draft = drafts[dish.id] ?? currentStr;
            const isDirty = draft.trim() !== currentStr;
            const isZero = current === 0;
            const isLow = current !== null && current > 0 && current <= 5;
            const busy = savingId === dish.id;
            const price = typeof dish.price === 'number' ? formatEur(dish.price) : null;

            return (
              <div
                key={dish.id}
                className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-start gap-3.5"
              >
                {/* Miniatura / fallback */}
                <div className="w-16 h-16 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                  {(dish as MarmitaDish & { iconUrl?: string }).iconUrl ? (
                    <img
                      src={(dish as MarmitaDish & { iconUrl?: string }).iconUrl}
                      alt={dish.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                      <UtensilsCrossed size={22} className="text-slate-400" />
                    )}
                  </div>

                {/* Conteúdo */}
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {dish.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {dish.category && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            {dish.category}
                          </span>
                        )}
                        {price && (
                          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                            {price}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isZero
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                              : isLow
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                : current === null
                                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          }`}
                        >
                          {isZero
                            ? `Esgotado (${inferStockUnit(dish)})`
                            : isLow
                              ? `Stock baixo: ${formatStockValue(current, inferStockUnit(dish))}`
                              : (() => {
                                const intOnly = Boolean(rawIntOnly[dish.id] ?? dish.rawMaterialIntegerOnly);
                                const disp = getAvailableUnitsDisplay(dish, intOnly);
                                return disp === null
                                  ? `Ilimitado · ${inferStockUnit(dish)}`
                                  : `Stock: ${disp}`;
                              })()}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => applyStock(dish, current, !dish.available)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 transition-colors ${
                        dish.available
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {dish.available ? <Play size={10} /> : <Pause size={10} />}
                      {dish.available ? 'Ativo' : 'Pausado'}
                    </button>
                  </div>

                  {/* Stepper compacto + Guardar só quando alterado */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={busy || current === null}
                      onClick={() => applyStock(dish, null)}
                      title="Definir como sem limite"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <InfinityIcon size={12} />
                      Ilimitado
                    </button>

                    <div className="flex items-center gap-1.5 ml-auto">
                      <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
                        <button
                          type="button"
                          disabled={busy || current === null || current <= 0}
                          onClick={() => {
                            const unit = inferStockUnit(dish);
                            const step = getStockStep(unit);
                            const next = Math.max(0, Number(((current ?? 0) - step).toFixed(2)));
                            applyStock(dish, next);
                          }}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          type="number"
                    step={getStockStep(inferStockUnit(dish))}
                          min={0}
                          value={draft}
                          placeholder="∞"
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [dish.id]: e.target.value }))
                          }
                          className="w-12 text-center bg-transparent text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            const unit = inferStockUnit(dish);
                            const step = getStockStep(unit);
                            const next = Number(((current ?? 0) + step).toFixed(2));
                            applyStock(dish, next);
                          }}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>

                        {isDirty && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label={`Unidade de ${dish.name}`}
                              value={inferStockUnit(dish)}
                              onChange={(e) => {
                                const nextUnit = e.target.value as 'un' | 'kg' | 'ml' | 'g';
                                setUnitOverrides((prev) => ({ ...prev, [dish.id]: nextUnit }));
                              }}
                              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                            >
                              <option value="un">un</option>
                              <option value="kg">kg</option>
                              <option value="ml">ml</option>
                              <option value="g">g</option>
                            </select>
                            <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                              <span>Embalagem:</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={
                                  rawPackDrafts[dish.id] ??
                                  (typeof dish.rawPackSize === 'number' ? String(dish.rawPackSize) : '')
                                }
                                onChange={(e) =>
                                  setRawPackDrafts((prev) => ({ ...prev, [dish.id]: e.target.value }))
                                }
                                placeholder="ex. 250"
                                className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 font-mono font-bold text-slate-900 dark:text-white"
                              />
                              <span className="font-semibold text-slate-400">{getRawUnit(dish)}</span>
                            </label>
                            <select
                              aria-label={`Modo de cálculo de ${dish.name}`}
                              value={getDishPackMode(dish)}
                              onChange={(e) => {
                                const nextMode = e.target.value as PackMode;
                                setRawPackModes((prev) => ({ ...prev, [dish.id]: nextMode }));
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 font-bold text-slate-700 dark:text-slate-200"
                            >
                              <option value="packs_floor">Embalagens (inteiro + sobra)</option>
                              <option value="packs_exact">Embalagens (exato)</option>
                              <option value="manual">Manual (stepper)</option>
                            </select>
                            {typeof dish.rawRemainderBase === 'number' && dish.rawRemainderBase > 0 && (
                              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                                Sobra: {dish.rawRemainderBase} {getRawUnit(dish) === 'kg' ? 'g' : getRawUnit(dish)}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                const trimmed = draft.trim();
                                const parsed =
                                  trimmed === '' ? null : Math.max(0, Number(trimmed.replace(',', '.')) || 0);
                                void applyStock(dish, parsed);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-orange-600 text-white text-xs font-bold hover:opacity-90 disabled:opacity-40"
                            >
                              <Check size={12} />
                              {busy ? 'A guardar...' : 'Guardar'}
                            </button>
                          </div>
                        )}

                        <div className="w-full mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-500 dark:text-slate-400">
                              Matéria bruta:
                            </span>
                            <input
                              type="number"
                              step={getRawUnit(dish) === 'kg' ? 0.1 : getRawUnit(dish) === 'g' ? 100 : 100}
                              min="0"
                              value={
                                rawDrafts[dish.id] ??
                                (typeof dish.rawMaterialQuantity === 'number'
                                  ? String(dish.rawMaterialQuantity)
                                  : '')
                              }
                              onChange={(e) =>
                                setRawDrafts((prev) => ({ ...prev, [dish.id]: e.target.value }))
                              }
                              placeholder="0"
                              className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 font-mono font-bold text-slate-900 dark:text-white"
                            />
                            <select
                              aria-label={`Unidade matéria bruta de ${dish.name}`}
                              value={getRawUnit(dish)}
                              onChange={(e) => {
                                const nextUnit = e.target.value as 'kg' | 'ml' | 'g';
                                setRawUnits((prev) => ({ ...prev, [dish.id]: nextUnit }));
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 font-bold text-slate-700 dark:text-slate-200"
                            >
                              <option value="kg">kg</option>
                              <option value="ml">ml</option>
                              <option value="g">g</option>
                            </select>
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 select-none mr-1">
                              <input
                                type="checkbox"
                                checked={Boolean(rawIntOnly[dish.id] ?? dish.rawMaterialIntegerOnly)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setRawIntOnly((prev) => ({ ...prev, [dish.id]: checked }));
                                  const currentRaw =
                                    rawDrafts[dish.id] !== undefined
                                      ? Number(String(rawDrafts[dish.id]).replace(',', '.').trim())
                                      : dish.rawMaterialQuantity;
                                  const nextRaw =
                                    typeof currentRaw === 'number' && Number.isFinite(currentRaw)
                                      ? currentRaw
                                      : null;
                                  void applyRawStock(dish, nextRaw, checked);
                                }}
                                className="rounded border-slate-300"
                              />
                              Unidades = int(bruto)
                            </label>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                const rawVal = (
                                  rawDrafts[dish.id] ??
                                  (typeof dish.rawMaterialQuantity === 'number'
                                    ? String(dish.rawMaterialQuantity)
                                    : '')
                                )
                                  .replace(',', '.')
                                  .trim();
                                if (rawVal === '') {
                                  void applyRawStock(dish, null);
                                  return;
                                }
                                const parsedRaw = Number(rawVal);
                                if (!Number.isNaN(parsedRaw) && parsedRaw >= 0) {
                                  void applyRawStock(dish, Number(parsedRaw.toFixed(3)));
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-orange-600 text-white font-bold hover:opacity-90 disabled:opacity-50"
                            >
                              Guardar bruta
                            </button>

                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
  );
};
