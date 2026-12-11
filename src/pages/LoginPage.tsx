import React, { useState } from 'react';
import { KeyRound, ArrowRight, Shield, Sun, Moon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getRememberedKey, setRememberedKey } from '../services/dataService';
import { useTheme } from '../contexts/ThemeContext';

export const LoginPage: React.FC = () => {
  const { signInWithKey } = useAuth();
  const { showToast } = useToast();
  const { isDark, setTheme } = useTheme();
  
  const [accessKey, setAccessKey] = useState(() => getRememberedKey() || '');
  const [rememberKey, setRememberKey] = useState(() => Boolean(getRememberedKey()));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await signInWithKey(accessKey);
      setRememberedKey(rememberKey ? accessKey.trim() : null);
      showToast(`Bem-vindo, ${user.name}!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível validar a chave.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-slate-50 dark:bg-[#020617] px-5 pt-[calc(env(safe-area-inset-top,0px)+28px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] transition-colors relative">
      
      {/* Theme Toggle in Login */}
      <div className="absolute top-[calc(env(safe-area-inset-top,0px)+16px)] right-5">
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shadow-sm transition-colors"
          aria-label="Alternar tema"
        >
          {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      </div>

      <div className="mx-auto w-full max-w-md space-y-6 mt-8">
        <div className="flex flex-col items-center text-center">
          <div className="h-24 w-24 overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-md">
            <img
              src="/assets/app-icon.jpg"
              alt="Marmita App"
              className="h-full w-full rounded-2xl object-cover"
            />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Marmita App
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gestão inteligente de encomendas, vendas e entregas
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800/80 bg-white dark:bg-slate-900/60 p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-500">
            <KeyRound className="h-4 w-4" />
            <span>Acesso por Chave</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="access-key-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Chave de Acesso
              </label>
              <input
                id="access-key-input"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
                placeholder="Introduza a sua chave de acesso"
                className="tabular-nums w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 px-4 py-3.5 text-base font-semibold text-slate-900 dark:text-white outline-none transition focus:border-orange-500 dark:focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30"
              />
            </div>

            <label
              htmlFor="remember-key-checkbox"
              className="flex cursor-pointer select-none items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              <input
                id="remember-key-checkbox"
                type="checkbox"
                checked={rememberKey}
                onChange={(e) => {
                  setRememberKey(e.target.checked);
                  if (!e.target.checked) setRememberedKey(null);
                }}
                className="h-4.5 w-4.5 accent-orange-600"
              />
              <span>Lembrar a minha chave de acesso neste dispositivo</span>
            </label>

            {error && (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !accessKey.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 dark:hover:bg-orange-500 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
            >
              <span>{submitting ? 'A autenticar...' : 'Entrar na App'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="flex items-center justify-center gap-2 text-center text-[11px] text-slate-500 dark:text-slate-500">
          <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-500" />
          <span>Acesso reservado a utilizadores autorizados</span>
        </div>
      </div>
    </div>
  );
};
