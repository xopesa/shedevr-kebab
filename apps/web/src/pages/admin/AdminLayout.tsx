import { Link, NavLink, Navigate, Route, Routes } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n, type MessageKey } from '../../i18n';
import { StaffPage } from './StaffPage';

const SECTIONS: { path: string; label: MessageKey }[] = [
  { path: 'staff', label: 'admin.nav.staff' },
  // меню, стоп-лист, статистика — шаг 5
];

export function AdminLayout() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-10">
      <header className="flex items-center justify-between gap-3 py-4">
        <div>
          <h1 className="text-xl font-bold">{t('admin.title')}</h1>
          {user?.staff && (
            <div className="text-sm text-hint">
              {user.staff.displayName} · {t(`role.${user.staff.role}`)}
            </div>
          )}
        </div>
        <Link to="/" className="text-sm text-link">
          ← {t('admin.toSite')}
        </Link>
      </header>

      <nav className="mb-6 flex gap-2 overflow-x-auto">
        {SECTIONS.map((s) => (
          <NavLink
            key={s.path}
            to={s.path}
            className={({ isActive }) =>
              `whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium ${
                isActive ? 'bg-primary text-primary-fg' : 'bg-surface'
              }`
            }
          >
            {t(s.label)}
          </NavLink>
        ))}
      </nav>

      <Routes>
        <Route index element={<Navigate to="staff" replace />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="*" element={<Navigate to="staff" replace />} />
      </Routes>
    </div>
  );
}
