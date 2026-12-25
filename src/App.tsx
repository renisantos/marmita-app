import React, { useState, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { ToastProvider } from './contexts/ToastContext';
import { AppHeader } from './components/AppHeader';
import { BottomTabBar } from './components/BottomTabBar';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { CartPage } from './pages/CartPage';
import { KitchenKdsView } from './components/KitchenKdsView';
import { CourierRouteView } from './components/CourierRouteView';
import { StockView } from './components/StockView';
import { OrdersPage } from './pages/OrdersPage';
import { StatsPage } from './pages/StatsPage';

const AppShell: React.FC = () => {
  const { user, loading, isClient, isStaff, isController, isAdmin, isSuperAdmin } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-[#020617] transition-colors">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-orange-200 dark:border-orange-900/50 border-t-orange-600 dark:border-t-orange-500" />
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">A carregar Marmita App...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const isManagement = isController || isAdmin || isSuperAdmin;
  const [activeOrdersForApp, setActiveOrdersForApp] = useState<any[]>([]);
  useEffect(() => {
    if (!user || user.role === 'user' || user.role === 'seller') return;
    let isActive = true;
    import('./services/dataService').then(({ subscribeOrders }) => {
       subscribeOrders(user, (allOrders: any[]) => {
         if (isActive) setActiveOrdersForApp(allOrders);
       });
    });
    return () => { isActive = false; };
  }, [user]);

  let initialRedirect = isManagement || isStaff ? '/orders' : '/menu';
  if (user.role === 'kitchen') initialRedirect = '/kds';
  if (user.role === 'courier') initialRedirect = '/route';

  return (
    <CartProvider>
      <div className="min-h-dvh bg-slate-50 dark:bg-[#020617] transition-colors">
        <Routes>
          <Route path="/" element={<Navigate to={initialRedirect} replace />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route
            path="/stats"
            element={(!isClient && !isStaff) ? <StatsPage /> : <Navigate to="/menu" replace />}
          />
          <Route
            path="/customers"
            element={(!isClient && !isStaff) ? <StatsPage defaultTab="customers" /> : <Navigate to="/menu" replace />}
          />
          <Route path="/kds" element={
            <div className="min-h-screen flex flex-col">
              <AppHeader title="KDS • Produção" subtitle="Pedidos ativos na cozinha" />
              <div className="pb-[calc(76px+env(safe-area-inset-bottom,0px))] px-4 pt-4">
                <KitchenKdsView orders={activeOrdersForApp} />
              </div>
            </div>
          } />
          <Route path="/route" element={
            <div className="min-h-screen flex flex-col">
              <AppHeader title="Rota do Estafeta" subtitle="Entregas pendentes" />
              <div className="pb-[calc(76px+env(safe-area-inset-bottom,0px))] px-4 pt-4">
                <CourierRouteView orders={activeOrdersForApp} />
              </div>
            </div>
          } />
          <Route path="/stock" element={
            (!isClient && !isStaff) ? (
              <div className="min-h-screen flex flex-col">
                <AppHeader title="Stock" subtitle="Sincronizado com os pratos da Ementa" />
                <div className="pb-[calc(76px+env(safe-area-inset-bottom,0px))] px-4 pt-4">
                  {(isSuperAdmin || isAdmin || isController) ? (
                    <StockView dishes={[]} />
                  ) : (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs font-semibold text-slate-500">
                      Acesso ao Stock reservado a Admin e Super Admin.
                    </div>
                  )}
                </div>
              </div>
            ) : <Navigate to="/menu" replace />
          } />
          <Route path="*" element={<Navigate to={initialRedirect} replace />} />
        </Routes>
        <BottomTabBar />
      </div>
    </CartProvider>
  );
};

export function App() {
  return (
    <BrowserRouter basename={(import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/'}>
      <ToastProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
