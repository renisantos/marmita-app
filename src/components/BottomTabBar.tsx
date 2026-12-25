import React, { useMemo } from "react";
import { NavLink } from "react-router-dom";
import {
  UtensilsCrossed,
  ShoppingBag,
  ClipboardList, ChefHat, MapPin,
  BarChart3,
  Boxes,
  Users,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useCart } from "../contexts/CartContext";
import { useToast } from "../contexts/ToastContext";

interface TabItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const BottomTabBar: React.FC = () => {
  const { user, isClient, isStaff, isController, isAdmin, isSuperAdmin } = useAuth();
  const { totalItems } = useCart();
  const { triggerHaptic } = useToast();

  const tabs: TabItem[] = useMemo(() => {
    // Para clientes finais (modo loja/consumidor)
    if (isClient || !user) {
      return [
        { to: "/menu", label: "Ementa", icon: UtensilsCrossed },
        { to: "/cart", label: "Carrinho", icon: ShoppingBag, badge: totalItems > 0 ? totalItems : undefined },
        { to: "/orders", label: "Pedidos", icon: ClipboardList, ChefHat, MapPin },
      ];
    }

    // Para pessoal de cozinha/estafeta (modo KDS/estafeta)
    if (user?.role === 'kitchen') {
      return [
        { to: "/kds", label: "KDS", icon: ChefHat },
        { to: "/menu", label: "Ementa", icon: UtensilsCrossed },
      ];
    }
    
    if (user?.role === 'courier') {
      return [
        { to: "/route", label: "Rotas", icon: MapPin },
        { to: "/menu", label: "Ementa", icon: UtensilsCrossed },
      ];
    }

    if (isStaff) {
      return [
        { to: "/orders", label: "Pedidos", icon: ClipboardList, ChefHat, MapPin },
        { to: "/menu", label: "Ementa", icon: UtensilsCrossed },
      ];
    }

    // Para super_admin, admin e controller (gestão operacional e administrativa completa)
    return [
      { to: "/orders", label: "Pedidos", icon: ClipboardList, ChefHat, MapPin },
      { to: "/customers", label: "Clientes", icon: Users },
      { to: "/kds", label: "Cozinha", icon: ChefHat },
      { to: "/stock", label: "Estoque", icon: Boxes },
      { to: "/route", label: "Estafeta", icon: MapPin },
      { to: "/menu", label: "Ementa", icon: UtensilsCrossed },
      { to: "/stats", label: isAdmin || isSuperAdmin ? "Finanças" : "Operação", icon: BarChart3 },
      { to: "/cart", label: "Carrinho", icon: ShoppingBag, badge: totalItems > 0 ? totalItems : undefined },
    ];
  }, [user, isClient, isStaff, isController, isAdmin, isSuperAdmin, totalItems]);

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#020617]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl transition-colors not-italic"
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
                    ? "text-orange-600 dark:text-orange-500 font-bold"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <Icon className="h-5 w-5" />
                    {tab.badge !== undefined && tab.badge > 0 && (
                      <span className="tabular-nums absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-600 px-1 text-[9px] font-extrabold text-white">
                        {tab.badge > 99 ? "99+" : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="truncate leading-none">{tab.label}</span>
                  {isActive && (
                    <span className="absolute bottom-1 h-0.5 w-6 rounded-full bg-orange-600 dark:bg-orange-500" />
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
