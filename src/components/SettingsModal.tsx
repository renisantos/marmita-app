import React, { useState, useEffect } from 'react';
import {
  X,
  Moon,
  Sun,
  Monitor,
  Loader2,
  Save,
  KeyRound,
  Copy,
  Trash2,
  Truck,
  ShieldCheck,
  CheckCircle,
  Pencil,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import {
  getEcommerceSettings,
  saveEcommerceSettings,
  subscribeUsers,
  createAppUser,
  updateAppUser,
  deleteAppUser,
  updateAppUserKey,
  DEFAULT_ECOMMERCE_SETTINGS,
} from '../services/dataService';
import { SUPER_ADMIN_ACCESS_KEY } from '../services/seedData';
import type { EcommerceSettings, AppUser, UserRole } from '../types';
import { generateMarmitaKey, isValidAccessKeyFormat } from '../utils/format';

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const handleSafeClose = () => {
    if (isDirty) {
      if (!window.confirm('Existem alterações não guardadas nas definições. Tem a certeza que deseja fechar sem guardar?')) {
        return;
      }
    }
    onClose();
  };

  const { user, isSuperAdmin, isAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'general' | 'keys'>('general');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [timeWindowsInput, setTimeWindowsInput] = useState('');

  const [settings, setSettings] = useState<EcommerceSettings>(DEFAULT_ECOMMERCE_SETTINGS);

  const canEditSettings = isSuperAdmin || isAdmin;

  // Gestão de Chaves
  const [users, setUsers] = useState<AppUser[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyRole, setNewKeyRole] = useState<UserRole>('user');
  const [newKeyCustom, setNewKeyCustom] = useState('');
  const [submittingKey, setSubmittingKey] = useState(false);

  // Edição de Chaves Existentes (Super Admin)
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [editKey, setEditKey] = useState('');
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [confirmMasterEdit, setConfirmMasterEdit] = useState(false);

  useEffect(() => {
    if (canEditSettings) {
      setLoading(true);
      getEcommerceSettings()
        .then((loaded) => {
          const loadedSettings = {
            ...DEFAULT_ECOMMERCE_SETTINGS,
            ...loaded,
            zone1: { ...DEFAULT_ECOMMERCE_SETTINGS.zone1!, ...(loaded.zone1 || {}) },
            zone2: { ...DEFAULT_ECOMMERCE_SETTINGS.zone2!, ...(loaded.zone2 || {}) },
            zone3: { ...DEFAULT_ECOMMERCE_SETTINGS.zone3!, ...(loaded.zone3 || {}) },
          };
          setSettings(loadedSettings);
          setTimeWindowsInput((loadedSettings.activeTimeWindows || []).join(', '));
          setIsDirty(false);
        })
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
    // 1. Validação de valores não negativos
    if (
      (settings.zone1?.fee ?? 0) < 0 ||
      (settings.zone2?.fee ?? 0) < 0 ||
      (settings.zone3?.fee ?? 0) < 0
    ) {
      showToast('A Taxa Base de entrega não pode ter valores negativos.', 'error');
      return;
    }
    if (
      (settings.zone1?.minOrder ?? 0) < 0 ||
      (settings.zone2?.minOrder ?? 0) < 0 ||
      (settings.zone3?.minOrder ?? 0) < 0
    ) {
      showToast('O Pedido Mínimo não pode ter valores negativos.', 'error');
      return;
    }

    // 2. Coerência entre zonas
    if ((settings.zone2?.minOrder ?? 0) < (settings.zone1?.minOrder ?? 0)) {
      showToast('O Pedido Mínimo da Zona 2 não pode ser inferior ao da Zona 1.', 'error');
      return;
    }
    if ((settings.zone3?.minOrder ?? 0) < (settings.zone2?.minOrder ?? 0)) {
      showToast('O Pedido Mínimo da Zona 3 não pode ser inferior ao da Zona 2.', 'error');
      return;
    }

    // 3. Validação das Janelas Horárias (formato HH:MM - HH:MM)
    const rawWindows = timeWindowsInput.split(',').map((s) => s.trim()).filter(Boolean);
    const windowRegex = /^(?:[A-Za-zÀ-ÿ0-9\s]+\s*\(\s*)?([01]\d|2[0-3]):[0-5]\d\s*-\s*([01]\d|2[0-3]):[0-5]\d(?:\s*\))?$/;
    
    for (const w of rawWindows) {
      if (!windowRegex.test(w)) {
        showToast(`Formato inválido na janela '${w}'. Utilize ex: '12:00 - 15:00' ou 'Almoço (12:00 - 15:00)'.`, 'error');
        return;
      }
    }

    const payloadToSave: EcommerceSettings = {
      ...settings,
      activeTimeWindows: rawWindows,
      freeDeliveryThreshold: Math.max(0, settings.freeDeliveryThreshold ?? 0),
    };

    setSaving(true);
    try {
      await saveEcommerceSettings(payloadToSave);
      setSettings(payloadToSave);
      setIsDirty(false);
      showToast('Definições de Zonas e Logística guardadas com sucesso!', 'success');
      onClose();
    } catch {
      showToast('Erro ao guardar definições.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const generateRandomKey = () => {
    // Gera chave no padrão canónico MarmitaXXXXX ou MRT-XXXX-XXXX garantindo unicidade
    const digits = Math.floor(10000 + Math.random() * 90000);
    const candidate = `Marmita${digits}`;
    if (fullUserList.some((u) => u.accessKey.toLowerCase() === candidate.toLowerCase())) {
      // Fallback para MRT se coincidir
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let r = '';
      for (let i = 0; i < 8; i++) {
        if (i === 4) r += '-';
        r += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      setNewKeyCustom(`MRT-${r}`);
    } else {
      setNewKeyCustom(candidate);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newKeyName.trim();
    const cleanKey = newKeyCustom.trim();

    if (!cleanName) {
      showToast('Por favor insira um Nome / Identificador para a chave.', 'error');
      return;
    }
    if (!cleanKey) {
      showToast('Por favor insira ou gere uma Chave de Acesso.', 'error');
      return;
    }

    // Validação de Chave Duplicada
    const isDuplicate = fullUserList.some(
      (u) => u.accessKey.toLowerCase() === cleanKey.toLowerCase()
    );
    if (isDuplicate) {
      showToast('Esta chave de acesso já existe no sistema. Escolha ou gere outra.', 'error');
      return;
    }

    setSubmittingKey(true);
    try {
      await createAppUser({
        name: cleanName,
        phone: '',
        role: newKeyRole,
        accessKey: cleanKey,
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

  const handleStartEditKey = (u: AppUser) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditKey(u.accessKey);
    setConfirmMasterEdit(false);
  };

  const handleCancelEditKey = () => {
    setEditingUser(null);
    setEditName('');
    setEditKey('');
    setConfirmMasterEdit(false);
  };

  const handleSaveEditKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const cleanName = editName.trim();
    const cleanKey = editKey.trim();

    if (!cleanName) {
      showToast('O nome/identificador do utilizador é obrigatório.', 'error');
      return;
    }

    if (!cleanKey) {
      showToast('A chave de acesso é obrigatória.', 'error');
      return;
    }

    if (!isValidAccessKeyFormat(cleanKey)) {
      showToast('Formato de chave inválido. Mínimo 3 caracteres alfanuméricos sem barras.', 'error');
      return;
    }

    const isMaster =
      editingUser.accessKey === SUPER_ADMIN_ACCESS_KEY ||
      editingUser.id === 'super_admin_root';

    if (isMaster && !confirmMasterEdit) {
      showToast('Deve confirmar que compreende o impacto de alterar a Chave Mestra.', 'error');
      return;
    }

    // Validação de duplicados (exclui o próprio utilizador sendo editado)
    const isDuplicate = fullUserList.some(
      (u) =>
        u.id !== editingUser.id &&
        u.accessKey.toLowerCase() === cleanKey.toLowerCase()
    );
    if (isDuplicate) {
      showToast('Esta chave de acesso já existe no sistema para outro utilizador.', 'error');
      return;
    }

    setIsEditSaving(true);
    try {
      const updated = await updateAppUserKey({
        userId: editingUser.id,
        name: cleanName,
        role: editRole,
        accessKey: cleanKey,
        oldAccessKey: editingUser.accessKey,
        commissionRate: editRole === 'controller' ? 12 : 0,
      });

      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(`Chave de ${cleanName} atualizada com sucesso!`, 'success');
      handleCancelEditKey();
    } catch (err) {
      console.error('[SettingsModal] Erro ao editar chave:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar chave de acesso.';
      showToast(msg, 'error');
    } finally {
      setIsEditSaving(false);
    }
  };

  const handleToggleKey = async (u: AppUser) => {
    try {
      await updateAppUser(u.id, { isActive: !u.isActive });
      showToast(u.isActive ? 'Chave desativada.' : 'Chave ativada!', 'info');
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
      setCopiedKey(key);
      showToast('Chave copiada!', 'success');
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // Garante que o Super Administrador Principal está sempre no topo da lista
  const fullUserList = React.useMemo(() => {
    const hasMaster = users.some(
      (u) => u.id === 'super_admin_root' || u.accessKey === SUPER_ADMIN_ACCESS_KEY
    );

    const baseList: AppUser[] = hasMaster
      ? [...users]
      : [
          {
            id: 'super_admin_root',
            name: 'Super Administrador Principal',
            phone: '+351 910 000 001',
            role: 'super_admin',
            accessKey: SUPER_ADMIN_ACCESS_KEY,
            commissionRate: 0,
            isActive: true,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
          ...users,
        ];

    return baseList.sort((a, b) => {
      const aIsMaster = a.id === 'super_admin_root' || a.accessKey === SUPER_ADMIN_ACCESS_KEY;
      const bIsMaster = b.id === 'super_admin_root' || b.accessKey === SUPER_ADMIN_ACCESS_KEY;
      if (aIsMaster) return -1;
      if (bIsMaster) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [users]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Definições</h2>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300">
              Santo Amaro, Oeiras
            </span>
          </div>
          <button
            onClick={handleSafeClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Selector */}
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

        <div className="overflow-y-auto p-5 space-y-7 flex-1">
          {activeTab === 'general' && (
            <>
              {/* Seção Tema */}
              <section>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                  Aparência Visual
                </h3>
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

              {/* Configurações Admin (Logística de Entregas por Zona) */}
              {canEditSettings && (
                <section className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                      Zonas de Entrega (Partida: Santo Amaro, Oeiras)
                    </h3>
                  </div>

                  {loading ? (
                    <div className="flex justify-center p-4">
                      <Loader2 className="animate-spin text-slate-400 h-6 w-6" />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Zona 1 */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight">
                            Zona 1 (Até 6 km — Local)
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold">
                            Oeiras / Carcavelos
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Santo Amaro, Oeiras, Paço de Arcos, Caxias, Carcavelos, Figueirinha (CP 2780, 2775)
                        </p>
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Taxa Base (€)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={settings.zone1?.fee ?? 5}
                              onChange={(e) => {
                                setSettings({
                                  ...settings,
                                  zone1: {
                                    ...settings.zone1!,
                                    fee: Math.max(0, Number(e.target.value)),
                                  },
                                });
                                setIsDirty(true);
                              }}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Pedido Mínimo (€)
                            </label>
                            <input
                              type="number"
                              step="1"
                              value={settings.zone1?.minOrder ?? 0}
                              onChange={(e) => {
                                setSettings({
                                  ...settings,
                                  zone1: {
                                    ...settings.zone1!,
                                    minOrder: Math.max(0, Number(e.target.value)),
                                  },
                                });
                                setIsDirty(true);
                              }}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Zona 2 */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight">
                            Zona 2 (6 km a 15 km — Alargada)
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-bold">
                            Linha &amp; Arredores
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Parede, S. Domingos de Rana, Estoril, Cascais, Linda-a-Velha, Algés, Carnaxide, Porto Salvo, Cacém (CP 2765, 2750, 2790, 2795, 1495, 2740, 2735)
                        </p>
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Taxa Base (€)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={settings.zone2?.fee ?? 10}
                              onChange={(e) => {
                                setSettings({
                                  ...settings,
                                  zone2: {
                                    ...settings.zone2!,
                                    fee: Math.max(0, Number(e.target.value)),
                                  },
                                });
                                setIsDirty(true);
                              }}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Pedido Mínimo (€)
                            </label>
                            <input
                              type="number"
                              step="1"
                              value={settings.zone2?.minOrder ?? 20}
                              onChange={(e) => {
                                setSettings({
                                  ...settings,
                                  zone2: {
                                    ...settings.zone2!,
                                    minOrder: Math.max(0, Number(e.target.value)),
                                  },
                                });
                                setIsDirty(true);
                              }}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Zona 3 */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight">
                            Zona 3 (15 km a 25 km — Extra)
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 font-bold">
                            Lisboa / Sintra / Amadora
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Lisboa (Belém, Alcântara, Centro), Alcabideche, Sintra Sul, Amadora, Odivelas (CP 1300, 1400, 1200, 1000, 2645, 2725, 2700, 2675)
                        </p>
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Taxa Base (€)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={settings.zone3?.fee ?? 15}
                              onChange={(e) => {
                                setSettings({
                                  ...settings,
                                  zone3: {
                                    ...settings.zone3!,
                                    fee: Math.max(0, Number(e.target.value)),
                                  },
                                });
                                setIsDirty(true);
                              }}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Pedido Mínimo (€)
                            </label>
                            <input
                              type="number"
                              step="1"
                              value={settings.zone3?.minOrder ?? 30}
                              onChange={(e) => {
                                setSettings({
                                  ...settings,
                                  zone3: {
                                    ...settings.zone3!,
                                    minOrder: Math.max(0, Number(e.target.value)),
                                  },
                                });
                                setIsDirty(true);
                              }}
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-orange-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Taxa Noturna */}
                      <div className="rounded-2xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <Moon className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              Acréscimo Noturno (+50% após meia-noite)
                            </span>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settings.nightSurchargeActive ?? true}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  nightSurchargeActive: e.target.checked,
                                })
                              }
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                          </label>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Percentagem (%)
                            </label>
                            <input
                              type="number"
                              value={settings.nightSurchargePercent ?? 50}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  nightSurchargePercent: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-purple-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Início
                            </label>
                            <input
                              type="text"
                              value={settings.nightStart ?? '00:00'}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  nightStart: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-purple-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                              Fim
                            </label>
                            <input
                              type="text"
                              value={settings.nightEnd ?? '06:00'}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  nightEnd: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-purple-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Entrega Grátis & Janelas */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Valor para Entrega Grátis (€)
                          </label>
                          {(settings.freeDeliveryThreshold ?? 0) <= 0 ? (
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded-md">
                              Desativada (sem limiar de oferta)
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                              Ativa a partir de {settings.freeDeliveryThreshold} €
                            </span>
                          )}
                        </div>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={settings.freeDeliveryThreshold}
                          onChange={(e) => {
                            setSettings({
                              ...settings,
                              freeDeliveryThreshold: Math.max(0, Number(e.target.value)),
                            });
                            setIsDirty(true);
                          }}
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
                        />
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          Defina como 0 para desativar a oferta de portes em todas as encomendas.
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Janelas Horárias Ativas (formato 'HH:MM - HH:MM' separadas por vírgula)
                        </label>
                        <input
                          type="text"
                          value={timeWindowsInput}
                          onChange={(e) => {
                            setTimeWindowsInput(e.target.value);
                            setIsDirty(true);
                          }}
                          placeholder="12:00 - 15:00, 19:30 - 22:30, 00:00 - 03:00"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
                        />
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          Validadas rigorosamente no formato 'HH:MM - HH:MM'.
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {activeTab === 'keys' && canEditSettings && (
            <section className="space-y-6">
              {/* Formulário de Criação Rápida */}
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-3">
                  Gerar Nova Chave de Acesso
                </h3>
                <form onSubmit={handleCreateKey} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                        Nome / Identificador
                      </label>
                      <input
                        type="text"
                        required
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                        placeholder="Ex: Cozinha Principal / Estafeta João"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                        Perfil / Papel (Role)
                      </label>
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
                      <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                        Chave Personalizada
                      </label>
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

              {/* Lista de Chaves Ativas (Com Super Admin Mestre Protegido no Topo) */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Chaves Ativas do Sistema ({fullUserList.length})
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Chave Mestra e Sessão Atual protegidas contra desativação
                  </span>
                </div>

                <div className="space-y-2.5">
                  {fullUserList.map((u) => {
                    const isMaster =
                      u.accessKey === SUPER_ADMIN_ACCESS_KEY || u.id === 'super_admin_root';
                    const isCurrent =
                      user?.accessKey === u.accessKey || user?.id === u.id;
                    const isProtected = isMaster || isCurrent;

                    return (
                      <div
                        key={u.id}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all ${
                          isMaster
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/60 shadow-xs'
                            : u.isActive
                            ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 opacity-60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                              {u.name}
                            </span>

                            {/* Badge do Papel */}
                            <span
                              className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md ${
                                u.role === 'super_admin'
                                  ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 font-extrabold'
                                  : u.role === 'admin'
                                  ? 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                                  : u.role === 'controller'
                                  ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {u.role === 'super_admin' ? 'Super Admin' : u.role}
                            </span>

                            {/* Badge de Proteção */}
                            {isMaster && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-amber-500 text-white shadow-2xs">
                                <ShieldCheck className="h-3 w-3" /> CHAVE MESTRA
                              </span>
                            )}
                            {!isMaster && isCurrent && (
                              <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-indigo-500 text-white">
                                SESSÃO ATUAL
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-xs font-mono font-bold tracking-wider text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                              {u.accessKey}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyKey(u.accessKey)}
                              className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 p-1 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                              title="Copiar Chave"
                            >
                              {copiedKey === u.accessKey ? (
                                <CheckCircle size={14} className="text-emerald-500" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Botões de Ação */}
                        <div className="flex items-center gap-2 shrink-0">
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => handleStartEditKey(u)}
                              className="px-2.5 py-1.5 text-xs font-bold uppercase rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 transition-all cursor-pointer border border-indigo-200/60 dark:border-indigo-800/60 shadow-2xs"
                              title="Editar Nome, Papel ou Chave"
                            >
                              <Pencil size={12} strokeWidth={2.2} />
                              <span>Editar</span>
                            </button>
                          )}

                          {isProtected ? (
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-2 py-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                              Protegida
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleKey(u)}
                                className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg cursor-pointer transition-colors ${
                                  u.isActive
                                    ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-200'
                                    : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-200'
                                }`}
                              >
                                {u.isActive ? 'Desativar' : 'Ativar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteKey(u)}
                                className="p-1.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                                title="Eliminar Chave"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Rodapé Guardar (Apenas Aba Geral) */}
        {activeTab === 'general' && canEditSettings && (
          <div className="border-t border-slate-100 dark:border-slate-800 p-4 bg-slate-50 dark:bg-slate-900/50">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
              <span>{saving ? 'A Guardar...' : 'Guardar Definições de Zonas'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Modal de Edição de Chave Existente (Super Admin) */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 not-italic">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Pencil size={18} className="text-indigo-600 dark:text-indigo-400" />
                  <span>Editar Chave de Acesso</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Modificar identificador, perfil de acesso ou código da chave
                </p>
              </div>
              <button
                type="button"
                onClick={handleCancelEditKey}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Alerta explícito quando se edita a Chave Mestra */}
            {(editingUser.accessKey === SUPER_ADMIN_ACCESS_KEY || editingUser.id === "super_admin_root") && (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>Edição da Chave Mestra de Super Administrador</span>
                </div>
                <p className="leading-relaxed">
                  A Chave Mestra é a âncora principal de administração da plataforma. Se alterar o código,
                  a nova chave será imediatamente necessária para futuros inícios de sessão de Super Administrador.
                  Esta chave nunca poderá ser desativada ou eliminada.
                </p>
                <label className="flex items-center gap-2 font-bold cursor-pointer pt-1 text-amber-950 dark:text-amber-100">
                  <input
                    type="checkbox"
                    checked={confirmMasterEdit}
                    onChange={(e) => setConfirmMasterEdit(e.target.checked)}
                    className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 h-4 w-4"
                  />
                  <span>Confirmo e compreendo o impacto de alterar a Chave Mestra.</span>
                </label>
              </div>
            )}

            <form onSubmit={handleSaveEditKey} className="space-y-4">
              {/* Nome */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome / Identificador
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Ex.: Pedro Romão, Balcão 1, Cozinha Central"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Perfil / Papel */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Perfil / Papel de Acesso
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  disabled={editingUser.id === "super_admin_root"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                >
                  <option value="super_admin">Super Admin (Acesso e Configuração Global)</option>
                  <option value="admin">Admin (Gestão de Vendas, Ementa e Encomendas)</option>
                  <option value="controller">Controller (Vendas, Fiado, Pagamentos e Pedidos)</option>
                  <option value="kitchen">Cozinha (KDS de Produção)</option>
                  <option value="courier">Estafeta (Entregas e Estado)</option>
                  <option value="staff">Staff / Apoio</option>
                  <option value="seller">Parceiro / Vendedor</option>
                  <option value="user">Cliente Final</option>
                </select>
                {editingUser.id === "super_admin_root" && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    O utilizador raiz do sistema mantém obrigatoriamente o papel de Super Admin.
                  </p>
                )}
              </div>

              {/* Chave de Acesso */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Chave de Acesso
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditKey(generateMarmitaKey())}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles size={12} />
                    <span>Gerar Nova Chave</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={editKey}
                  onChange={(e) => setEditKey(e.target.value)}
                  placeholder="Ex.: Marmita10203 ou Admin781182"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-mono text-xs font-bold tracking-wider text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  A chave deve conter entre 3 e 64 caracteres alfanuméricos sem barras.
                </p>
              </div>

              {/* Botões do Formulário */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isEditSaving}
                  onClick={handleCancelEditKey}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isEditSaving || ((editingUser.accessKey === SUPER_ADMIN_ACCESS_KEY || editingUser.id === "super_admin_root") && !confirmMasterEdit)}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {isEditSaving && <Loader2 size={13} className="animate-spin" />}
                  <span>Guardar Alterações</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
