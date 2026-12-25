import type { UserRole } from '../types';

export type SettingsTab = 'profile' | 'general' | 'keys' | 'backup';

export interface RoleSettingsPolicy {
  defaultTab: SettingsTab;
  tabs: SettingsTab[];
  canEditGlobalSettings: boolean;
  canManageKeys: boolean;
  canExportBackup: boolean;
  canRestoreBackup: boolean;
  canWipeData: boolean;
  showGlobalOriginBadge: boolean;
}

const DEFAULT_POLICY: RoleSettingsPolicy = {
  defaultTab: 'profile',
  tabs: ['profile'],
  canEditGlobalSettings: false,
  canManageKeys: false,
  canExportBackup: false,
  canRestoreBackup: false,
  canWipeData: false,
  showGlobalOriginBadge: false,
};

const ROLE_POLICIES: Record<string, RoleSettingsPolicy> = {
  super_admin: {
    defaultTab: 'general',
    tabs: ['profile', 'general', 'keys', 'backup'],
    canEditGlobalSettings: true,
    canManageKeys: true,
    canExportBackup: true,
    canRestoreBackup: true,
    canWipeData: true,
    showGlobalOriginBadge: true,
  },
  admin: {
    defaultTab: 'general',
    tabs: ['profile', 'general', 'keys', 'backup'],
    canEditGlobalSettings: true,
    canManageKeys: true,
    canExportBackup: true,
    canRestoreBackup: true,
    canWipeData: true,
    showGlobalOriginBadge: true,
  },
  controller: {
    defaultTab: 'profile',
    tabs: ['profile', 'backup'],
    canEditGlobalSettings: false,
    canManageKeys: false,
    canExportBackup: true,
    canRestoreBackup: false,
    canWipeData: false,
    showGlobalOriginBadge: false,
  },
  kitchen: {
    ...DEFAULT_POLICY,
  },
  user: {
    ...DEFAULT_POLICY,
  },
};

export function getRoleSettingsPolicy(
  role?: UserRole | string | null,
  flags?: { isSuperAdmin?: boolean; isAdmin?: boolean }
): RoleSettingsPolicy {
  if (flags?.isSuperAdmin) return ROLE_POLICIES.super_admin;
  if (flags?.isAdmin) return ROLE_POLICIES.admin;
  const key = String(role || '').trim().toLowerCase();
  return ROLE_POLICIES[key] ?? DEFAULT_POLICY;
}
