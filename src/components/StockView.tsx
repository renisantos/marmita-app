import React, { useMemo, useState } from 'react';
import { MarmitaDish } from '../types';
import { updateDishStock } from '../services/dataService';

interface StockViewProps {
  dishes: MarmitaDish[];
  onRefresh?: () => void;
}

export const StockView: React.FC<StockViewProps> = ({ dishes, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => !q || d.name.toLowerCase().includes(q));
  }, [dishes, search]);

  const applyStock = async (dish: MarmitaDish, nextStock: number | null, available?: boolean) => {
    setSavingId(dish.id);
    try {
      await updateDishStock(dish.id, nextStock, available);
      onRefresh?.();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Estoque de Marmitas</h2>
          <p className="text-sm text-gray-500">
            Ajuste rápido de quantidades e disponibilidade no cardápio.
          </p>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar prato..."
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-full sm:w-64"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((dish) => {
          const current = typeof dish.stockQuantity === 'number' ? dish.stockQuantity : null;
          const draft = drafts[dish.id] ?? (current === null ? '' : String(current));
          const isLow = current !== null && current > 0 && current <= 5;
          const isZero = current === 0;
          const busy = savingId === dish.id;

          return (
            <div
              key={dish.id}
              className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-gray-900">{dish.name}</div>
                  <div className="text-xs text-gray-500">
                    {current === null ? 'Sem limite (ilimitado)' : `Stock: ${current}`}
                    {isLow ? ' · Baixo' : ''}
                    {isZero ? ' · Esgotado' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => applyStock(dish, current, !dish.available)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                    dish.available
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {dish.available ? 'Ativo' : 'Pausado'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || current === null || current <= 0}
                  onClick={() => applyStock(dish, Math.max(0, (current ?? 0) - 1))}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium disabled:opacity-40"
                >
                  -1
                </button>
                <input
                  type="number"
                  min={0}
                  value={draft}
                  placeholder="Ilimitado"
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [dish.id]: e.target.value }))}
                  className="w-24 px-2 py-1.5 border border-gray-300 rounded-lg text-sm text-center"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => applyStock(dish, (current ?? 0) + 1)}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium disabled:opacity-40"
                >
                  +1
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const trimmed = draft.trim();
                    const parsed = trimmed === '' ? null : Math.max(0, parseInt(trimmed, 10) || 0);
                    applyStock(dish, parsed);
                  }}
                  className="ml-auto px-3 py-1.5 rounded-lg bg-orange-600 text-white text-sm font-medium disabled:opacity-40"
                >
                  {busy ? 'A guardar...' : 'Guardar'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
