import { useEffect } from 'react';
import { BrowserRouter } from 'react-router';
import { Spinner } from '../components/ui';
import { I18nProvider } from '../i18n';
import { AdminLayout } from '../pages/admin/AdminLayout';
import { AdminAuthProvider, useAdminAuth } from './AdminAuth';
import { AdminLoginPage } from './LoginPage';

/** Админ-панель (shedevr-admin.pages.dev): вход по логину и паролю, без Telegram. */
function Gate() {
  const { status } = useAdminAuth();
  if (status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    );
  }
  return status === 'in' ? <AdminLayout /> : <AdminLoginPage />;
}

export function AdminApp() {
  useEffect(() => {
    document.title = 'Shedevr Kebab — Admin';
  }, []);
  return (
    <I18nProvider>
      <AdminAuthProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </AdminAuthProvider>
    </I18nProvider>
  );
}
