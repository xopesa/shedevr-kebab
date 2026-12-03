import { Link, NavLink, Navigate, Route, Routes } from 'react-router';
import type { StaffRole } from '@shedevr/shared';
import { AccountPage } from '../../admin/AccountPage';
import { useAdminAuth } from '../../admin/AdminAuth';
import { LogoImage } from '../../components/layout/SiteHeader';
import { useI18n, type MessageKey } from '../../i18n';
import { MenuAdminPage } from './MenuAdminPage';
import { OrdersPage } from './OrdersPage';
import { StaffPage } from './StaffPage';

/** Разделы и кто их видит (owner видит всё; пустой список — все сотрудники). Сервер проверяет права отдельно. */
const SECTIONS: { path: string; label: MessageKey; roles: StaffRole[]; element: React.ReactNode; narrow?: boolean }[] = [
  { path: 'orders', label: 'admin.nav.orders', roles: ['admin', 'operator'], element: <OrdersPage /> },
  { path: 'menu', label: 'admin.nav.menu', roles: ['admin'], element: <MenuAdminPage /> },
  { path: 'staff', label: 'admin.nav.staff', roles: ['admin'], element: <StaffPage />, narrow: true },
  { path: 'account', label: 'admin.nav.account', roles: [], element: <AccountPage /> },
];

export function AdminLayout() {
  const { t } = useI18n();
  const { me, logout } = useAdminAuth();
  const role = me?.role;
  const sections = SECTIONS.filter((s) => role === 'owner' || s.roles.length === 0 || (role && s.roles.includes(role)));
  const first = sections[0]?.path ?? 'account';

  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <Link to="/" className="shrink-0">
            <LogoImage className="h-9" />
          </Link>
          <nav className="no-scrollbar order-last -mx-4 flex basis-full gap-1 overflow-x-auto px-4 sm:order-none sm:mx-0 sm:flex-1 sm:basis-auto sm:px-0">
            {sections.map((s) => (
              <NavLink
                key={s.path}
                to={`/${s.path}`}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold sm:px-4 ${isActive ? 'bg-primary text-primary-fg' : 'text-hint hover:text-fg'}`
                }
              >
                {t(s.label)}
              </NavLink>
            ))}
          </nav>
          {me && (
            <div className="ml-auto text-right text-xs leading-tight sm:ml-0">
              <div className="font-bold">{me.displayName}</div>
              <div className="text-hint">{t(`role.${me.role}`)}</div>
            </div>
          )}
          <button onClick={logout} className="shrink-0 rounded-xl px-3 py-2 text-sm font-bold text-hint ring-1 ring-line hover:text-danger">
            {t('adminAuth.logout')}
          </button>
        </div>
      </header>

      {me?.mustChangePassword && (
        <div className="bg-amber-400 text-amber-950">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm font-semibold">
            <span>⚠️ {t('adminAuth.defaultPassword')}</span>
            <Link to="/account" className="rounded-lg bg-amber-950 px-3 py-1 font-bold text-amber-50">
              {t('adminAuth.changeNow')}
            </Link>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-5 pb-16">
        <Routes>
          <Route index element={<Navigate to={`/${first}`} replace />} />
          {sections.map((s) => (
            <Route key={s.path} path={s.path} element={s.narrow ? <div className="mx-auto max-w-3xl">{s.element}</div> : s.element} />
          ))}
          <Route path="*" element={<Navigate to={`/${first}`} replace />} />
        </Routes>
      </main>
    </div>
  );
}
