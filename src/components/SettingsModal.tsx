import { AppManualsModal, ManualRole } from './AppManualsModal';
import { getRoleSettingsPolicy, type SettingsTab } from '../config/roleSettings';
import React, { useState, useEffect, useRef } from 'react';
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
  Sparkles,
  Download,
  Upload,
  HardDrive,
  FileJson,
  CheckCircle2,
  RefreshCw,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import {
  getEcommerceSettings,
  saveEcommerceSettings,
  getOwnCustomerDeliveryInfo,
  subscribeUsers,
  createAppUser,
  updateAppUser,
  deleteAppUser,
  updateAppUserKey,
  downloadMarmitaBackup,
  restoreMarmitaBackup,
  wipeMarmitaData,
  DEFAULT_ECOMMERCE_SETTINGS,
} from '../services/dataService';
import { SUPER_ADMIN_ACCESS_KEY } from '../services/seedData';
import type { EcommerceSettings, AppUser, UserRole, MarmitaBackupData, RestoreMode } from '../types';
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

  const { user, isSuperAdmin, isAdmin, updateOwnProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileName, setProfileName] = useState(() => String(user?.name || ''));
  const [profilePhone, setProfilePhone] = useState(() => String((user as any)?.phone || ''));
  const [savingProfile, setSavingProfile] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState<{ address?: string; postalCode?: string; city?: string } | null>(null);
  const [loadingDelivery, setLoadingDelivery] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [showBaseOrigin, setShowBaseOrigin] = useState(false);
  const [showManuals, setShowManuals] = useState(false);
  const [timeWindowsInput, setTimeWindowsInput] = useState('');

  const [settings, setSettings] = useState<EcommerceSettings>(DEFAULT_ECOMMERCE_SETTINGS);

  const policy = React.useMemo(
    () => getRoleSettingsPolicy(user?.role, { isSuperAdmin, isAdmin }),
    [user?.role, isSuperAdmin, isAdmin]
  );
  const canEditSettings = policy.canEditGlobalSettings;
  const canExportBackup = policy.canExportBackup;

  const [activeTab, setActiveTab] = useState<SettingsTab>(policy.defaultTab);

  React.useEffect(() => {
    if (!policy.tabs.includes(activeTab)) {
      setActiveTab(policy.defaultTab);
    }
  }, [policy, activeTab]);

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

  // Dados & Backup
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [selectedBackupFile, setSelectedBackupFile] = useState<File | null>(null);
  const [parsedBackup, setParsedBackup] = useState<MarmitaBackupData | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [backupBeforeWipe, setBackupBeforeWipe] = useState(true);
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [showWipeConfirmModal, setShowWipeConfirmModal] = useState(false);
  const [showRestoreConfirmModal, setShowRestoreConfirmModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      await downloadMarmitaBackup(user);
      showToast('Cópia de segurança descarregada com sucesso!', 'success');
    } catch (err) {
      console.error('[SettingsModal] Erro ao exportar backup:', err);
      showToast('Erro ao exportar cópia de segurança.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as MarmitaBackupData;
      if (!parsed || typeof parsed !== 'object' || !parsed.data) {
        showToast('O ficheiro selecionado não tem a estrutura de backup do Marmita App.', 'error');
        return;
      }
      setSelectedBackupFile(file);
      setParsedBackup(parsed);
      showToast('Ficheiro de backup carregado e validado.', 'info');
    } catch {
      showToast('Ficheiro JSON inválido ou corrompido.', 'error');
    }
  };

  const handleClearSelectedFile = () => {
    setSelectedBackupFile(null);
    setParsedBackup(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleExecuteRestore = async () => {
    if (!parsedBackup) return;
    setIsRestoring(true);
    try {
      const result = await restoreMarmitaBackup(parsedBackup, restoreMode, user);
      showToast(
        `Restauro concluído! (${result.restoredCounts.orders} encomendas, ${result.restoredCounts.menu} pratos, ${result.restoredCounts.customers} clientes).`,
        'success'
      );
      handleClearSelectedFile();
      setShowRestoreConfirmModal(false);
    } catch (err) {
      console.error('[SettingsModal] Erro ao restaurar backup:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao restaurar backup.';
      showToast(msg, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleExecuteWipe = async () => {
    setIsWiping(true);
    try {
      if (backupBeforeWipe) {
        showToast('A transferir cópia de segurança prévia...', 'info');
        await downloadMarmitaBackup(user);
      }
      await wipeMarmitaData(user);
      showToast('Dados do sistema eliminados. Contas de administrador preservadas.', 'success');
      setShowWipeConfirmModal(false);
      setWipeConfirmText('');
    } catch (err) {
      console.error('[SettingsModal] Erro ao apagar dados:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao apagar dados.';
      showToast(msg, 'error');
    } finally {
      setIsWiping(false);
    }
  };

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

  React.useEffect(() => {
    let active = true;
    if (!user) {
      setDeliveryInfo(null);
      setLoadingDelivery(false);
      return;
    }
    setLoadingDelivery(true);
    getOwnCustomerDeliveryInfo({
      id: user.id,
      name: user.name,
      accessKey: user.accessKey,
      phone: user.phone,
    })
      .then((info) => {
        if (active) setDeliveryInfo(info);
      })
      .catch((err) => {
        console.warn('[SettingsModal] Falha ao carregar morada do perfil:', err);
        if (active) setDeliveryInfo(null);
      })
      .finally(() => {
        if (active) setLoadingDelivery(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.accessKey, user?.phone, user?.name]);

  React.useEffect(() => {
    setProfileName(String(user?.name || ''));
    setProfilePhone(String((user as any)?.phone || ''));
  }, [user]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    try {
      await updateOwnProfile({
        name: profileName.trim() || user.name,
        phone: profilePhone.trim(),
      });
      showToast('Perfil guardado com sucesso.', 'success');
    } catch (err) {
      console.error('[SettingsModal] Erro ao guardar perfil:', err);
      showToast('Não foi possível guardar o perfil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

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
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Definições</h2>
            {policy.showGlobalOriginBadge && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 flex items-center gap-1">
                <MapPin size={10} className="text-orange-500" />
                <span>{settings.baseOriginLocation || 'Santo Amaro, Oeiras'}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowManuals(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-500/25 transition-colors cursor-pointer"
            >
              Manuais
            </button>
          <button
            onClick={handleSafeClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          </div>
        </div>

        {/* Tab Selector */}
        {policy.tabs.length > 1 && (
          <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 px-4 pt-2 gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {policy.tabs.includes('profile') && (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`py-2 px-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'profile'
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                O Meu Perfil
              </button>
            )}
            {policy.tabs.includes('general') && (
              <button
                type="button"
                onClick={() => setActiveTab('general')}
                className={`py-2 px-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'general'
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Geral &amp; Logística
              </button>
            )}
            {policy.tabs.includes('keys') && (
              <button
                type="button"
                onClick={() => setActiveTab('keys')}
                className={`py-2 px-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'keys'
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Chaves de Acesso
              </button>
            )}
            {policy.tabs.includes('backup') && (
              <button
                type="button"
                onClick={() => setActiveTab('backup')}
                className={`py-2 px-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'backup'
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Dados &amp; Backup
              </button>
            )}
          </div>
        )}

        <div className="overflow-y-auto p-5 space-y-7 flex-1 min-h-0">
          {activeTab === 'profile' && user && (
            <section className="space-y-4 not-italic">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    O Meu Perfil
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Perfil ativo: <span className="font-semibold">{String(user.role || 'user')}</span>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 space-y-1">
                    <span>Nome</span>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 space-y-1">
                    <span>Telefone</span>
                    <input
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </label>
                </div>


                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <MapPin size={13} className="text-orange-500" />
                    <span>Morada registada para entregas</span>
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200">
                    {loadingDelivery
                      ? 'A carregar morada registada...'
                      : deliveryInfo && (deliveryInfo.address || deliveryInfo.postalCode || deliveryInfo.city)
                        ? [deliveryInfo.address, [deliveryInfo.postalCode, deliveryInfo.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
                        : 'Sem morada associada ao perfil (ou indisponível para leitura).'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Para alterar a morada ou localidade, contacte a administração.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    {savingProfile ? 'A guardar...' : 'Guardar Perfil'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowManuals(true)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Abrir Manual
                  </button>
                </div>
              </div>
            </section>
          )}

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
                      Zonas de Entrega (Partida: {settings.baseOriginLocation || 'Santo Amaro, Oeiras'})
                    </h3>
                  </div>

                  {/* Edição do Ponto de Partida Base / Localização Takeaway (compacto) */}
                  <div className="rounded-xl border border-orange-200/80 dark:border-orange-900/60 bg-orange-50/50 dark:bg-orange-950/20 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MapPin size={13} className="text-orange-600 dark:text-orange-400 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          Partida: {settings.baseOriginLocation || 'Santo Amaro, Oeiras'}
                        </span>
                        {isSuperAdmin && (
                          <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-orange-200 dark:bg-orange-900/60 text-orange-900 dark:text-orange-200 shrink-0">
                            Super Admin
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBaseOrigin((v) => !v)}
                        className="text-[11px] font-bold text-orange-700 dark:text-orange-300 hover:underline shrink-0 cursor-pointer"
                      >
                        {showBaseOrigin ? 'Fechar' : 'Editar'}
                      </button>
                    </div>
                    {showBaseOrigin && (
                      <div className="mt-2 space-y-1.5">
                        <input
                          type="text"
                          value={settings.baseOriginLocation || ''}
                          onChange={(e) => {
                            setSettings({
                              ...settings,
                              baseOriginLocation: e.target.value,
                            });
                            setIsDirty(true);
                          }}
                          placeholder="Ex.: Santo Amaro, Oeiras"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-orange-500 transition-colors"
                        />
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Atualiza o ponto de partida para cálculo de zonas e a morada de recolha apresentada nas opções Takeaway.
                        </p>
                      </div>
                    )}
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
                      <div className="rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 p-3 space-y-2.5">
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
                                                  {(settings.nightSurchargeActive ?? true) && (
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
                          )}
                      </div>

                      {/* Entrega Grátis & Janelas */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          0 = sem oferta de portes.
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                          Janelas Horárias (HH:MM - HH:MM)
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
                          Formato: HH:MM - HH:MM.
                        </p>
                      </div>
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

          {/* Aba Dados & Backup */}
          {activeTab === 'backup' && canExportBackup && (
            <section className="space-y-6 not-italic">
              {/* Card 1: Exportar Cópia de Segurança */}
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5">
                    <Download className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Exportar Cópia de Segurança (Backup)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Transfira um ficheiro JSON estruturado contendo encomendas, ementa, clientes frequentes, utilizadores, códigos de desconto e configurações de logística.
                    </p>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    disabled={isExporting}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    {isExporting ? <Loader2 size={14} className="animate-spin" /> : <HardDrive size={14} />}
                    <span>{isExporting ? 'A Gerar Cópia...' : 'Descarregar Backup (.json)'}</span>
                  </button>
                </div>
              </div>

              {/* Card 2: Restaurar Dados (Importar JSON) */}
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Restaurar Cópia de Segurança
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Carregue um ficheiro JSON exportado anteriormente para restabelecer os dados na plataforma com opção de mesclar ou substituir.
                    </p>
                  </div>
                </div>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json,application/json"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {!parsedBackup ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-400 rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer bg-white dark:bg-slate-800/50"
                  >
                    <FileJson className="h-7 w-7 text-emerald-500" />
                    <span className="text-xs font-bold">Clique para carregar ficheiro JSON</span>
                    <span className="text-[10px] text-slate-400">Suporta backups estruturados do Marmita App</span>
                  </button>
                ) : (
                  <div className="space-y-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {selectedBackupFile?.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleClearSelectedFile}
                        className="text-[11px] font-bold text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                      >
                        Trocar Ficheiro
                      </button>
                    </div>

                    <div className="text-[10px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Exportado: {new Date(parsedBackup.exportedAt).toLocaleString('pt-PT')}</span>
                      <span>Origem: {parsedBackup.environment || 'Sistema'}</span>
                    </div>

                    {/* Resumo dos Dados no Backup */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                        <span className="block text-xs font-black text-slate-800 dark:text-white">
                          {parsedBackup.data?.orders?.length || 0}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-slate-400">Encomendas</span>
                      </div>
                      <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                        <span className="block text-xs font-black text-slate-800 dark:text-white">
                          {parsedBackup.data?.menu?.length || 0}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-slate-400">Pratos</span>
                      </div>
                      <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                        <span className="block text-xs font-black text-slate-800 dark:text-white">
                          {parsedBackup.data?.customers?.length || 0}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-slate-400">Clientes</span>
                      </div>
                      <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                        <span className="block text-xs font-black text-slate-800 dark:text-white">
                          {parsedBackup.data?.users?.length || 0}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-slate-400">Utilizadores</span>
                      </div>
                    </div>

                    {/* Seleção do Modo de Restauro */}
                    <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-900/40 space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block">
                        Modo de Importação:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label
                          className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                            restoreMode === 'merge'
                              ? 'border-emerald-500 bg-white dark:bg-slate-800 font-bold text-slate-900 dark:text-white shadow-2xs'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-white/60 dark:hover:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <input
                            type="radio"
                            name="restoreMode"
                            checked={restoreMode === 'merge'}
                            onChange={() => setRestoreMode('merge')}
                            className="mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-slate-800 dark:text-white">Mesclar (Merge)</span>
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                              Adiciona novos e atualiza existentes sem apagar o que já existe.
                            </span>
                          </div>
                        </label>

                        <label
                          className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                            restoreMode === 'replace'
                              ? 'border-amber-500 bg-white dark:bg-slate-800 font-bold text-slate-900 dark:text-white shadow-2xs'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-white/60 dark:hover:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <input
                            type="radio"
                            name="restoreMode"
                            checked={restoreMode === 'replace'}
                            onChange={() => setRestoreMode('replace')}
                            className="mt-0.5 text-amber-600 focus:ring-amber-500 cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-amber-700 dark:text-amber-400">Substituir (Replace)</span>
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                              Substitui dados atuais pelos do ficheiro (preservando Super Admin).
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={restoreMode === 'replace' ? () => setShowRestoreConfirmModal(true) : handleExecuteRestore}
                        disabled={isRestoring}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                      >
                        {isRestoring ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                        <span>{isRestoring ? 'A Restaurar Dados...' : `Executar Restauro (${restoreMode === 'merge' ? 'Mesclar' : 'Substituir'})`}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Card 3: Zona de Perigo / Apagar Dados */}
              <div className="bg-rose-50/60 dark:bg-rose-950/20 p-4 rounded-2xl border-2 border-rose-200 dark:border-rose-900/60 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5">
                    <Trash2 className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-rose-950 dark:text-rose-200">
                      Zona de Perigo: Apagar Dados do Sistema
                    </h3>
                    <p className="text-xs text-rose-800/80 dark:text-rose-300/80 mt-1 leading-relaxed">
                      Elimina todas as encomendas, histórico de vendas, pratos da ementa e clientes frequentes. A conta e chave Mestra de Super Administrador são estritamente preservadas para garantir o seu acesso seguro e contínuo.
                    </p>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setWipeConfirmText('');
                      setShowWipeConfirmModal(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Apagar Dados da Aplicação...</span>
                  </button>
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

      {/* Modal de Confirmação para Restauro em Modo Substituir */}
      {showRestoreConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 not-italic">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-3 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Confirmar Substituição de Dados
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  O modo <strong className="text-amber-600 dark:text-amber-400">Substituir</strong> apagará os dados atuais (encomendas, ementa e clientes) antes de carregar o backup.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                  A conta e chave Mestra de Super Administrador não serão afetadas. Deseja prosseguir com a substituição?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setShowRestoreConfirmModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={handleExecuteRestore}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-xs font-bold text-white shadow-md shadow-amber-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {isRestoring && <Loader2 size={13} className="animate-spin" />}
                <span>{isRestoring ? 'A Substituir...' : 'Confirmar e Substituir'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação para Apagar Dados */}
      {showWipeConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 not-italic">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-3 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-rose-950 dark:text-rose-200">
                  Apagar Todos os Dados
                </h3>
                <p className="text-xs text-rose-800/80 dark:text-rose-300/80 mt-1 leading-relaxed">
                  Tem a certeza que deseja eliminar todas as encomendas, histórico de vendas, ementa e clientes da aplicação?
                </p>
              </div>
            </div>

            {/* Opção de descarregar backup prévio */}
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={backupBeforeWipe}
                onChange={(e) => setBackupBeforeWipe(e.target.checked)}
                className="mt-0.5 rounded text-orange-600 focus:ring-orange-500 cursor-pointer"
              />
              <div className="text-xs">
                <span className="font-bold text-slate-800 dark:text-white block">
                  Descarregar cópia de segurança antes de apagar
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                  Recomendado. Garante que mantém um arquivo JSON de segurança transferido para o seu dispositivo.
                </span>
              </div>
            </label>

            {/* Confirmação por escrita */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Para confirmar, escreva <span className="text-rose-600 font-mono">APAGAR</span> abaixo:
              </label>
              <input
                type="text"
                value={wipeConfirmText}
                onChange={(e) => setWipeConfirmText(e.target.value.toUpperCase())}
                placeholder="Escreva APAGAR"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/30 font-mono text-xs font-bold text-slate-900 dark:text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-rose-500 uppercase"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isWiping}
                onClick={() => {
                  setShowWipeConfirmModal(false);
                  setWipeConfirmText('');
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isWiping || wipeConfirmText !== 'APAGAR'}
                onClick={handleExecuteWipe}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-xs font-bold text-white shadow-md shadow-rose-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {isWiping && <Loader2 size={13} className="animate-spin" />}
                <span>{isWiping ? 'A Apagar Dados...' : 'Sim, Eliminar Tudo Definitivamente'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    
      <AppManualsModal
        open={showManuals}
        onClose={() => setShowManuals(false)}
        defaultRole={((user?.role === 'super_admin' || user?.role === 'admin') ? 'admin' : (user?.role === 'kitchen' || user?.role === 'courier' || user?.role === 'controller') ? user.role : 'client') as ManualRole}
      />
    </>
  );
};