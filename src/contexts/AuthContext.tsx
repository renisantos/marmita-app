import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../services/firebase';
import {
  getRememberedKey,
  loginWithAccessKey,
  logoutSession,
  restoreSavedSession,
  updateAppUser,
} from '../services/dataService';
import type { AppUser } from '../types';

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isController: boolean;
  isClient: boolean;
  isStaff: boolean;
  canAccessOrders: boolean;
  canManageUsers: boolean;
  canManageMenu: boolean;
  signInWithKey: (accessKey: string) => Promise<AppUser>;
  signOut: () => Promise<void>;
  updateOwnProfile: (patch: { name: string; phone: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  // Garante que a verificação de "Lembrar chave" só acontece no arranque da app
  const initialCheckDone = useRef(false);

  useEffect(() => {
    let active = true;

    // Com "Lembrar chave" ativo, nunca entra automaticamente:
    // termina a sessão anterior e mostra o login com a chave pré-preenchida.
    const skipAutoLogin = Boolean(getRememberedKey());

    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        if (!initialCheckDone.current) {
          initialCheckDone.current = true;
          if (skipAutoLogin) {
            if (fbUser) await logoutSession().catch(() => undefined);
            if (active) {
              setUser(null);
              setLoading(false);
            }
            return;
          }
        }
        if (!fbUser) {
          setUser(null);
          setLoading(false);
          return;
        }
        try {
          const restored = await restoreSavedSession();
          if (active) setUser(restored);
        } catch {
          if (active) setUser(null);
        } finally {
          if (active) setLoading(false);
        }
      });
      return () => {
        active = false;
        unsubscribe();
      };
    }

    if (skipAutoLogin) {
      logoutSession().finally(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    restoreSavedSession()
      .then((restored) => {
        if (active) setUser(restored);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signInWithKey = useCallback(async (accessKey: string) => {
    const logged = await loginWithAccessKey(accessKey);
    setUser(logged);
    return logged;
  }, []);

  const signOut = useCallback(async () => {
    await logoutSession();
    setUser(null);
  }, []);

  const updateOwnProfile = useCallback(
    async (patch: { name: string; phone: string }) => {
      if (!user) return;
      const updated = await updateAppUser(user.id, {
        name: patch.name.trim(),
        phone: patch.phone.trim(),
      });
      setUser(updated);
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(() => {
    const role = user?.role;
    const isSuperAdmin = role === 'super_admin';
    const isAdmin = role === 'admin';
    const isController = role === 'controller';
    const isClient = role === 'user';
    const isStaff = ['staff', 'kitchen', 'courier', 'seller'].includes(role || '');

    return {
      user,
      loading,
      isSuperAdmin,
      isAdmin,
      isController,
      isClient,
      isStaff,
      canAccessOrders: isSuperAdmin || isAdmin || isController,
      canManageUsers: isSuperAdmin || isAdmin,
      canManageMenu: isSuperAdmin || isAdmin,
      signInWithKey,
      signOut,
      updateOwnProfile,
    };
  }, [user, loading, signInWithKey, signOut, updateOwnProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
