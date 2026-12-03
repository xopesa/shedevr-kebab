import { Link, NavLink, Navigate, Route, Routes } from 'react-router';
import type { StaffRole } from '@shedevr/shared';
import { useAuth } from '../../auth/AuthProvider';
import { LogoImage } from '../../components/layout/SiteHeader';
import { useI18n, type MessageKey } from '../../i18n';
import { MenuAdminPage } from './MenuAdminPage';
import { OrdersPage } from './OrdersPage';
import { StaffPage } from './StaffPage';

/** Разделы и кто их видит (owner видит всё). Сервер проверяет права отдельно. */
const SECTIONS: { path: string; label: MessageKey; roles: StaffRole[]; element: React.ReactNode }[] = [
  { path: 'orders', label: 'admin.nav.orders', roles: ['admin', 'operator'], element: <OrdersPage /> },
  { path: 'menu', label: 'admin.nav.menu', roles: ['admin'], element: <MenuAdminPage /> },
  { path: 'staff', label: 'admin.nav.staff', roles: ['admin'], element: <StaffPage /> },
];

export function AdminLayout() {
  const { t } = useI18n();
  const { user } = useAuth();
  const role = user?.staff?.role;
  const sections = SECTIONS.filter((s) => role === 'owner' || (role && s.roles.includes(role)));
  const first = sections[0]?.path ?? 'orders';

  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2">
          <Link to="/" aria-label={t('admin.toSite')} className="shrink-0">
            <LogoImage className="h-9" />
          </Link>
          <nav className="no-scrollbar flex flex-1 gap-1 overflow-x-auto">
            {sections.map((s) => (
              <NavLink
                key={s.path}
                to={s.path}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold sm:px-4 ${isActive ? 'bg-primary text-primary-fg' : 'text-hint hover:text-fg'}`
                }
              >
                {t(s.label)}
              </NavLink>
            ))}
          </nav>
          {user?.staff && (
            <div className="hidden text-right text-xs leading-tight sm:block">
              <div className="font-bold">{user.staff.displayName}</div>
              <div className="text-hint">{t(`role.${user.staff.role}`)}</div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 pb-16">
        <Routes>
          <Route index element={<Navigate to={first} replace />} />
          {sections.map((s) => (
            <Route key={s.path} path={s.path} element={s.path === 'staff' ? <div className="mx-auto max-w-3xl">{s.element}</div> : s.element} />
          ))}
          <Route path="*" element={<Navigate to={first} replace />} />
        </Routes>
      </main>
    </div>
  );
}
