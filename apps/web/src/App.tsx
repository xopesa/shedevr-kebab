import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { RequireStaff } from './auth/RequireStaff';
import { FullScreenMessage } from './components/FullScreenMessage';
import { I18nProvider, useI18n, type MessageKey } from './i18n';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { AdminLayout } from './pages/admin/AdminLayout';

function Shell() {
  const { status, errorCode, retry } = useAuth();
  const { t } = useI18n();

  if (status === 'loading') return <FullScreenMessage text={t('common.loading')} />;
  if (status === 'error') {
    return (
      <FullScreenMessage
        text={t(`errors.${errorCode ?? 'generic'}` as MessageKey)}
        action={
          <button onClick={retry} className="rounded-xl bg-primary px-4 py-2 text-primary-fg">
            {t('common.retry')}
          </button>
        }
      />
    );
  }

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={status === 'authenticated' ? <Navigate to="/" replace /> : <LoginPage />} />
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
          <RequireStaff roles={['admin']}>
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
        <BrowserRouter>
          <Shell />
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
