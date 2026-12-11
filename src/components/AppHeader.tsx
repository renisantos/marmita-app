import React, { useState } from 'react';
import { ShieldCheck, Sun, Moon, LogOut, Settings } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isFirebaseConfigured } from '../services/firebase';
import { ROLE_LABELS } from '../utils/format';
import { useTheme } from '../contexts/ThemeContext';
import { SettingsModal } from './SettingsModal';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export const AppHeader: React.FC<AppHeaderProps> = ({ title, subtitle, rightSlot }) => {
  const { user, signOut, isSuperAdmin, isAdmin } = useAuth();
  const { isDark, setTheme } = useTheme();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const toggleTheme = () => setTheme(isDark ? 'light' : 'dark');

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-[#020617]/90 pt-safe backdrop-blur-xl transition-colors">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h1>
              {!isFirebaseConfigured && (
                <span className="hidden rounded-full border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-400 sm:inline-flex shrink-0">
                  Demo
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {rightSlot}
            
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block"></div>

            {user && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors"
                  aria-label="Alternar Tema"
                >
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>

                <div className="flex flex-col items-end mr-1">
                  <span className="text-[11px] sm:text-[13px] font-bold text-slate-900 dark:text-white leading-none truncate max-w-[100px] sm:max-w-none">
                    {user.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[8px] sm:text-[9px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-500">
                    <ShieldCheck className="h-2.5 w-2.5" />
                    {ROLE_LABELS[user.role]}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={signOut}
                  className="p-2 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/30 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  aria-label="Sair"
                >
                  <LogOut className="h-4 w-4" />
                </button>

                {(isSuperAdmin || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label="Definições e Gestão"
                    title="Definições e Gestão"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}
    </>
  );
};

