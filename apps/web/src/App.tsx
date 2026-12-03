import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { RequireStaff } from './auth/RequireStaff';
import { FullScreenMessage } from './components/FullScreenMessage';
import { SiteLayout } from './components/layout/SiteLayout';
import { Spinner } from './components/ui';
import { I18nProvider, useI18n } from './i18n';
import { AdminLayout } from './pages/admin/AdminLayout';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { OrderPage } from './pages/OrderPage';
import { CartProvider } from './store/cart';
import { MenuProvider } from './store/menu';

function Shell() {
  const { status, errorCode, retry, inMiniApp } = useAuth();
  const { t, te } = useI18n();

  // В Mini App без успешного входа заказать нельзя — показываем экран ошибки.
  // В браузере витрина доступна и анонимно.
  if (inMiniApp && status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    );
  }
  if (status === 'error') {
    return (
      <FullScreenMessage
        text={te(errorCode)}
        action={
          <button onClick={retry} className="rounded-2xl bg-primary px-5 py-2.5 font-semibold text-primary-fg">
            {t('common.retry')}
          </button>
        }
      />
    );
  }

  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/menu/:slug" element={<MenuPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order/:publicId" element={<OrderPage />} />
        <Route path="/orders" element={<MyOrdersPage />} />
        <Route path="/login" element={status === 'authenticated' ? <Navigate to="/" replace /> : <LoginPage />} />
      </Route>

      <Route
        path="/kitchen"
        element={
          <RequireStaff roles={['admin', 'operator', 'kitchen', 'courier']}>
            <FullScreenMessage text="KDS — 4-qadam" />
          </RequireStaff>
        }
      />
      <Route
        path="/admin/*"
        element={
          <RequireStaff roles={['admin', 'operator']}>
            <AdminLayout />
          </RequireStaff>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <MenuProvider>
          <CartProvider>
            <BrowserRouter>
              <Shell />
            </BrowserRouter>
          </CartProvider>
        </MenuProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
