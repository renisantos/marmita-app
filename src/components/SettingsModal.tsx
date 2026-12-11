import React, { useState, useEffect } from 'react';
import { X, Moon, Sun, Monitor, Loader2, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { getEcommerceSettings, saveEcommerceSettings } from '../services/dataService';
import type { EcommerceSettings } from '../types';

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { isSuperAdmin, isAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<EcommerceSettings>({
    deliveryFee: 0,
    minOrderValue: 0,
    freeDeliveryThreshold: 0,
    activeTimeWindows: [],
  });

  const canEditSettings = isSuperAdmin || isAdmin;

  useEffect(() => {
    if (canEditSettings) {
      setLoading(true);
      getEcommerceSettings()
        .then(setSettings)
        .catch(() => showToast('Erro ao carregar definições', 'error'))
        .finally(() => setLoading(false));
    }
  }, [canEditSettings, showToast]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveEcommerceSettings(settings);
      showToast('Definições guardadas com sucesso!', 'success');
      onClose();
    } catch (err) {
      showToast('Erro ao guardar definições', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 p-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Definições</h2>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-8 flex-1">
          {/* Seção Tema */}
          <section>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">Aparência Visual</h3>
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition-colors ${
                  theme === 'light'
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sun className="h-6 w-6" />
                <span className="text-[11px] font-bold">Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition-colors ${
                  theme === 'dark'
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Moon className="h-6 w-6" />
                <span className="text-[11px] font-bold">Escuro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('system')}
                className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition-colors ${
                  theme === 'system'
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Monitor className="h-6 w-6" />
                <span className="text-[11px] font-bold">Automático</span>
              </button>
            </div>
          </section>

          {/* Configurações Admin (Logística) */}
          {canEditSettings && (
            <section>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">Logística & Checkout</h3>
              {loading ? (
                <div className="flex justify-center p-4"><Loader2 className="animate-spin text-slate-400 h-6 w-6" /></div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Taxa de Entrega (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={settings.deliveryFee}
                      onChange={(e) => setSettings({ ...settings, deliveryFee: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Valor Mínimo de Encomenda (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={settings.minOrderValue}
                      onChange={(e) => setSettings({ ...settings, minOrderValue: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Valor para Entrega Grátis (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={settings.freeDeliveryThreshold}
                      onChange={(e) => setSettings({ ...settings, freeDeliveryThreshold: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Janelas Horárias Ativas (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={settings.activeTimeWindows.join(', ')}
                      onChange={(e) => setSettings({ ...settings, activeTimeWindows: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                      placeholder="Almoço 12:00-13:30, Jantar 19:30-21:00"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {canEditSettings && (
          <div className="border-t border-slate-100 dark:border-slate-800 p-4 bg-slate-50 dark:bg-slate-900/50">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
              <span>{saving ? 'A Guardar...' : 'Guardar Definições'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
