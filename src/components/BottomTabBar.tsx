import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  UtensilsCrossed,
  ShoppingBag,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';

interface TabItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const BottomTabBar: React.FC = () => {
  const { isClient, isStaff } = useAuth();
  const { totalItems } = useCart();
  const { triggerHaptic } = useToast();

  const tabs: TabItem[] = [
    { to: '/menu', label: 'Ementa', icon: UtensilsCrossed },
    { to: '/cart', label: 'Carrinho', icon: ShoppingBag, badge: totalItems },
    { to: '/orders', label: 'Pedidos', icon: ClipboardList },
  ];

  if (!isClient && !isStaff) {
    tabs.push({ to: '/stats', label: 'Operação', icon: BarChart3 });
  }

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#020617]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl transition-colors"
    >
      <div
        className="mx-auto grid max-w-2xl"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              onClick={() => triggerHaptic()}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-orange-600 dark:text-orange-500'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <Icon
                      className={`h-5 w-5 transition-transform ${
                        isActive ? 'scale-105 stroke-[2.2]' : 'stroke-[1.8]'
                      }`}
                    />
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span className="tabular-nums absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-600 dark:bg-orange-500 px-1 text-[10px] font-bold text-white shadow-xs">
                        {tab.badge > 99 ? '99+' : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="truncate">{tab.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
