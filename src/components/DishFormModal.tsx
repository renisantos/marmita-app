import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, Upload, X } from 'lucide-react';
import { DISH_ICON_PRESETS, resolveDishAssetUrl } from '../config/dishAssets';
import type { DishIconItem, MarmitaDish } from '../types';

interface DishFormModalProps {
  isOpen: boolean;
  dish?: MarmitaDish | null;
  nextSortOrder: number;
  icons: DishIconItem[];
  isSuperAdmin: boolean;
  onClose: () => void;
  onSave: (payload: Omit<MarmitaDish, 'id'> & { id?: string }) => Promise<void>;
  onDelete?: (dishId: string) => Promise<void>;
  onAddIcon?: (label: string, url: string) => Promise<DishIconItem>;
  onDeleteIcon?: (iconId: string) => Promise<void>;
}

async function resizeImageToDataUrl(file: File, maxSize = 256): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = maxSize;
    canvas.height = maxSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas não suportado neste browser.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, maxSize, maxSize);

    const scale = Math.min((maxSize - 24) / img.width, (maxSize - 24) / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = (maxSize - drawW) / 2;
    const dy = (maxSize - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const DishFormModal: React.FC<DishFormModalProps> = ({
  isOpen,
  dish,
  nextSortOrder,
  icons,
  isSuperAdmin,
  onClose,
  onSave,
  onDelete,
  onAddIcon,
  onDeleteIcon,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('8.50');
  const [category, setCategory] = useState('Proteica');
  const [calories, setCalories] = useState('450');
  const [proteinGrams, setProteinGrams] = useState('35');
  const [allergens, setAllergens] = useState('');
  const [iconUrl, setIconUrl] = useState(DISH_ICON_PRESETS[0].url);
  const [newIconLabel, setNewIconLabel] = useState('');
  const [available, setAvailable] = useState(true);
  const [stockQuantity, setStockQuantity] = useState('');
  const [stockUnit, setStockUnit] = useState<'un' | 'kg' | 'ml' | 'g'>('un');
  const [saving, setSaving] = useState(false);
  const [deletingDish, setDeletingDish] = useState(false);
  const [confirmDeleteDish, setConfirmDeleteDish] = useState(false);
  const [iconBusy, setIconBusy] = useState(false);
  const [iconError, setIconError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteDish(false);
    setIconError('');
    setNewIconLabel('');

    const fallbackIcon = icons[0]?.url || DISH_ICON_PRESETS[0].url;
    if (dish) {
      setName(dish.name);
      setDescription(dish.description);
      setPrice(dish.price.toFixed(2));
      setCategory(dish.category || 'Tradicional');
      setCalories(String(dish.calories ?? ''));
      setProteinGrams(String(dish.proteinGrams ?? ''));
      setAllergens(dish.allergens || '');
      setIconUrl(dish.iconUrl || fallbackIcon);
      setAvailable(dish.available);
    } else {
      setName('');
      setDescription('');
      setPrice('8.50');
      setCategory('Proteica');
      setCalories('450');
      setProteinGrams('35');
      setAllergens('');
      setIconUrl(fallbackIcon);
      setAvailable(true);
      setStockQuantity('');
      setStockUnit('un');
    }
  }, [isOpen, dish, icons]);

  if (!isOpen) return null;

  const handleUploadIcon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onAddIcon) return;

    setIconBusy(true);
    setIconError('');
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      const baseLabel =
        newIconLabel.trim() || file.name.replace(/\.[^/.]+$/, '') || 'Novo ícone';
      const created = await onAddIcon(baseLabel, dataUrl);
      setIconUrl(created.url);
      setNewIconLabel('');
    } catch (err) {
      setIconError(err instanceof Error ? err.message : 'Erro ao carregar ícone.');
    } finally {
      setIconBusy(false);
    }
  };

  const handleSaveUrlToGallery = async () => {
    const clean = iconUrl.trim();
    if (!clean || !onAddIcon) return;
    setIconBusy(true);
    setIconError('');
    try {
      const label = newIconLabel.trim() || name.trim() || 'Ícone personalizado';
      const created = await onAddIcon(label, clean);
      setIconUrl(created.url);
      setNewIconLabel('');
    } catch (err) {
      setIconError(err instanceof Error ? err.message : 'Erro ao adicionar ícone.');
    } finally {
      setIconBusy(false);
    }
  };

  const handleRemoveIcon = async (icon: DishIconItem) => {
    if (!onDeleteIcon) return;
    setIconBusy(true);
    setIconError('');
    try {
      await onDeleteIcon(icon.id);
      if (iconUrl === icon.url) {
        const remaining = icons.find((i) => i.id !== icon.id);
        setIconUrl(remaining?.url || '');
      }
    } catch (err) {
      setIconError(err instanceof Error ? err.message : 'Erro ao apagar ícone.');
    } finally {
      setIconBusy(false);
    }
  };

  const handleDeleteDishConfirm = async () => {
    if (!dish || !onDelete) return;
    setDeletingDish(true);
    try {
      await onDelete(dish.id);
      onClose();
    } finally {
      setDeletingDish(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price.replace(',', '.'));
    if (!name.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) return;

    setSaving(true);
    try {
      const parsedStock = stockQuantity.trim() === ''
        ? undefined
        : Number(stockQuantity.replace(',', '.').trim());
      await onSave({
        id: dish?.id,
        name: name.trim(),
        description: description.trim(),
        price: Number(numericPrice.toFixed(2)),
        category: category.trim() || 'Tradicional',
        calories: calories ? Number(calories) : undefined,
        proteinGrams: proteinGrams ? Number(proteinGrams) : undefined,
        allergens: allergens.trim(),
        iconUrl: iconUrl.trim() || icons[0]?.url || DISH_ICON_PRESETS[0].url,
        available,
        stockQuantity: Number.isFinite(parsedStock) ? parsedStock : undefined,
        stockUnit,
        stockTrackingType: stockUnit === 'un' ? 'prepared' : 'bulk',
        sortOrder: dish?.sortOrder ?? nextSortOrder,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const alreadyInGallery = icons.some((item) => item.url === iconUrl.trim());

  const inputClasses = "w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white transition-colors";
  const labelClasses = "mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] shadow-2xl sm:rounded-3xl transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            {dish ? 'Editar Marmita' : 'Nova Marmita'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className={labelClasses}>
              Nome do Prato
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Frango Grelhado Fit"
              className={inputClasses}
            />
          </div>

          <div>
            <label className={labelClasses}>
              Descrição
            </label>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ingredientes principais e acompanhamentos..."
              className={inputClasses}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className={labelClasses}>
                Preço (€)
              </label>
              <input
                type="number"
                step="0.10"
                min="0.50"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={`tabular-nums font-semibold ${inputClasses}`}
              />
            </div>
            <div>
              <label className={labelClasses}>
                Kcal
              </label>
              <input
                type="number"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className={`tabular-nums ${inputClasses}`}
              />
            </div>
            <div>
              <label className={labelClasses}>
                Prot (g)
              </label>
              <input
                type="number"
                value={proteinGrams}
                onChange={(e) => setProteinGrams(e.target.value)}
                className={`tabular-nums ${inputClasses}`}
              />
            </div>
          </div>
          
          <div>
            <label className={labelClasses}>
              Alergénios
            </label>
            <input
              type="text"
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              placeholder="Ex: Soja, Glúten, Frutos Secos"
              className={inputClasses}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className={labelClasses}>
                Ícone Ilustrado ({icons.length})
              </label>

              {isSuperAdmin && onAddIcon && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadIcon}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={iconBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-white dark:text-slate-900 shadow-2xs transition active:scale-[0.97] disabled:opacity-50"
                  >
                    <Upload className="h-3 w-3" />
                    <span>Adicionar Ícone</span>
                  </button>
                </>
              )}
            </div>

            {icons.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                Sem ícones na galeria. Carregue uma imagem ou adicione um URL abaixo.
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-2">
                {icons.map((preset) => {
                  const selected = iconUrl === preset.url;
                  return (
                    <div key={preset.id} className="relative">
                      <button
                        type="button"
                        onClick={() => setIconUrl(preset.url)}
                        title={preset.label}
                        className={`w-full rounded-2xl border p-1 transition-all ${
                          selected
                            ? 'border-orange-500 ring-2 ring-orange-200 dark:ring-orange-900/50 dark:border-orange-600'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                        }`}
                      >
                        <img
                          src={resolveDishAssetUrl(preset.url)}
                          alt={preset.label}
                          className="h-10 w-full rounded-xl object-contain"
                        />
                      </button>

                      {isSuperAdmin && onDeleteIcon && (
                        <button
                          type="button"
                          disabled={iconBusy}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            void handleRemoveIcon(preset);
                          }}
                          title={`Apagar ícone ${preset.label}`}
                          aria-label={`Apagar ícone ${preset.label}`}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white dark:border-slate-900 bg-rose-600 text-white shadow-xs transition hover:bg-rose-700 active:scale-90 disabled:opacity-50"
                        >
                          <X className="h-3 w-3 stroke-[2.5]" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-2 space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={iconUrl}
                  onChange={(e) => setIconUrl(e.target.value)}
                  placeholder="/assets/dishes/frango-grelhado.jpg ou https://..."
                  className={`min-w-0 flex-1 px-3 py-2 text-xs ${inputClasses}`}
                />
                {isSuperAdmin && onAddIcon && iconUrl.trim() && !alreadyInGallery && (
                  <button
                    type="button"
                    disabled={iconBusy}
                    onClick={handleSaveUrlToGallery}
                    title="Guardar URL na galeria de ícones"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-orange-200 dark:border-orange-900/30 bg-orange-50 dark:bg-orange-900/10 px-2.5 py-2 text-[11px] font-bold text-orange-700 dark:text-orange-400 transition hover:bg-orange-100 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Guardar</span>
                  </button>
                )}
              </div>

              {isSuperAdmin && onAddIcon && (
                <div className="flex items-center gap-1.5">
                  <ImagePlus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={newIconLabel}
                    onChange={(e) => setNewIconLabel(e.target.value)}
                    placeholder="Nome opcional para o novo ícone (ex: Atum Fit)"
                    className={`w-full px-2.5 py-1.5 text-[11px] ${inputClasses}`}
                  />
                </div>
              )}

              {iconError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{iconError}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 transition-colors">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Disponível na Ementa</span>
            <input
              type="checkbox"
              checked={available}
              onChange={(e) => setAvailable(e.target.checked)}
              className="h-5 w-5 accent-orange-600 dark:accent-orange-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving || deletingDish}
            className="w-full rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] hover:bg-orange-500 disabled:opacity-50"
          >
            {saving ? 'A guardar...' : 'Guardar Marmita'}
          </button>

          {isSuperAdmin && dish && onDelete && (
            <div className="pt-1">
              {!confirmDeleteDish ? (
                <button
                  type="button"
                  disabled={saving || deletingDish}
                  onClick={() => setConfirmDeleteDish(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 py-3 text-sm font-bold text-rose-700 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-900/50 active:scale-[0.98] disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Apagar Marmita</span>
                </button>
              ) : (
                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 p-3 transition-colors">
                  <p className="text-center text-xs font-semibold text-rose-800 dark:text-rose-300">
                    Apagar "{dish.name}" permanentemente da ementa?
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={deletingDish}
                      onClick={() => setConfirmDeleteDish(false)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deletingDish}
                      onClick={handleDeleteDishConfirm}
                      className="rounded-xl bg-rose-600 hover:bg-rose-500 py-2 text-xs font-bold text-white shadow-2xs disabled:opacity-50 transition-colors"
                    >
                      {deletingDish ? 'A apagar...' : 'Sim, Apagar'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
