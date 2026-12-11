import React, { useState, useEffect } from 'react';
import { X, Moon, Sun, Monitor, Loader2, Save, KeyRound, Copy, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { getEcommerceSettings, saveEcommerceSettings, subscribeUsers, createAppUser, updateAppUser, deleteAppUser } from '../services/dataService';
import type { EcommerceSettings, AppUser, UserRole } from '../types';

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user, isSuperAdmin, isAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  
  const [activeTab, setActiveTab] = useState<'general' | 'keys'>('general');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<EcommerceSettings>({
    deliveryFee: 0,
    minOrderValue: 0,
    freeDeliveryThreshold: 0,
    activeTimeWindows: [],
  });

  const canEditSettings = isSuperAdmin || isAdmin;

  // Gestão de Chaves
  const [users, setUsers] = useState<AppUser[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyRole, setNewKeyRole] = useState<UserRole>('user');
  const [newKeyCustom, setNewKeyCustom] = useState('');
  const [submittingKey, setSubmittingKey] = useState(false);

  useEffect(() => {
    if (canEditSettings) {
      setLoading(true);
      getEcommerceSettings()
        .then(setSettings)
        .catch(() => showToast('Erro ao carregar definições', 'error'))
        .finally(() => setLoading(false));
    }
  }, [canEditSettings, showToast]);

  useEffect(() => {
    if (canEditSettings && user) {
      const unsub = subscribeUsers(user, setUsers);
      return () => unsub();
    }
  }, [canEditSettings, user]);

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

  const generateRandomKey = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
      if (i === 4) result += '-';
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewKeyCustom(`MRT-${result}`);
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim() || !newKeyCustom.trim()) return;
    setSubmittingKey(true);
    try {
      await createAppUser({
        name: newKeyName.trim(),
        phone: '',
        role: newKeyRole,
        accessKey: newKeyCustom.trim(),
        commissionRate: newKeyRole === 'controller' ? 12 : 0,
      });
      setNewKeyName('');
      setNewKeyCustom('');
      showToast('Chave criada com sucesso!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar chave.', 'error');
    } finally {
      setSubmittingKey(false);
    }
  };

  const handleToggleKey = async (u: AppUser) => {
    try {
      await updateAppUser(u.id, { isActive: !u.isActive });
    } catch {
      showToast('Erro ao atualizar estado.', 'error');
    }
  };

  const handleDeleteKey = async (u: AppUser) => {
    if (!window.confirm(`Eliminar chave de ${u.name}?`)) return;
    try {
      await deleteAppUser(u.id, u.accessKey);
      showToast('Chave eliminada.', 'info');
    } catch {
      showToast('Erro ao eliminar chave.', 'error');
    }
  };

  const copyKey = (key: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(key);
      showToast('Chave copiada!', 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 p-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Definições</h2>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {canEditSettings && (
          <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 px-4 pt-2 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`py-2 px-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'general'
                  ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              Geral & Logística
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('keys')}
              className={`py-2 px-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'keys'
                  ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              Chaves de Acesso
            </button>
          </div>
        )}

        <div className="overflow-y-auto p-5 space-y-8 flex-1">
          
          {activeTab === 'general' && (
            <>
              {/* Seção Tema */}
              <section>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">Aparência Visual</h3>
                <div className="grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition-colors cursor-pointer ${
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
                    className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition-colors cursor-pointer ${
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
                    className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition-colors cursor-pointer ${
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
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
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
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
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
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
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
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                        />
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {activeTab === 'keys' && canEditSettings && (
            <section className="space-y-6">
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-3">Gerar Nova Chave</h3>
                <form onSubmit={handleCreateKey} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Nome / Identificador</label>
                      <input
                        type="text"
                        required
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                        placeholder="Ex: Cozinha Principal"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Perfil (Role)</label>
                      <select
                        value={newKeyRole}
                        onChange={(e) => setNewKeyRole(e.target.value as UserRole)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                      >
                        <option value="user">Cliente</option>
                        <option value="controller">Cozinha / Estafeta / Vendedor</option>
                        <option value="admin">Gestor (Admin)</option>
                        {isSuperAdmin && <option value="super_admin">Super Administrador</option>}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Chave Personalizada</label>
                      <input
                        type="text"
                        required
                        value={newKeyCustom}
                        onChange={(e) => setNewKeyCustom(e.target.value.toUpperCase())}
                        placeholder="Ex: MRT-1234-ABCD"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono font-bold uppercase text-slate-900 dark:text-white outline-none focus:border-orange-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={generateRandomKey}
                      className="px-3 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 text-[10px] font-bold uppercase rounded-xl transition-colors shrink-0 cursor-pointer"
                    >
                      Gerar Aleatória
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={submittingKey}
                    className="w-full mt-2 bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs py-2.5 rounded-xl transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <KeyRound size={14} />
                    <span>Criar Chave</span>
                  </button>
                </form>
              </div>

              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Chaves Ativas</h3>
                <div className="space-y-2">
                  {users.filter(u => u.id !== 'super_admin_root').map(u => (
                    <div key={u.id} className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border transition-colors ${u.isActive ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800' : 'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 opacity-60'}`}>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{u.name}</span>
                          <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[9px] font-black uppercase rounded-md">
                            {u.role}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">{u.accessKey}</span>
                          <button onClick={() => copyKey(u.accessKey)} className="text-indigo-500 hover:text-indigo-600 cursor-pointer p-0.5 rounded">
                            <Copy size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleKey(u)}
                          className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg cursor-pointer transition-colors ${u.isActive ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'}`}
                        >
                          {u.isActive ? 'Desativar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteKey(u)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        {activeTab === 'general' && canEditSettings && (
          <div className="border-t border-slate-100 dark:border-slate-800 p-4 bg-slate-50 dark:bg-slate-900/50">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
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