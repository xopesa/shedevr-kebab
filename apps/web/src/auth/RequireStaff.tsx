import type { ReactNode } from 'react';
import type { StaffRole } from '@shedevr/shared';
import { useI18n } from '../i18n';
import { LoginPage } from '../pages/LoginPage';
import { useAuth } from './AuthProvider';
import { FullScreenMessage } from '../components/FullScreenMessage';

/** Гард для /kitchen и /admin. owner проходит всегда. Финальная проверка — на сервере (requireStaff). */
export function RequireStaff({ roles, children }: { roles: StaffRole[]; children: ReactNode }) {
  const { status, user } = useAuth();
  const { t } = useI18n();

  if (status === 'loading') return <FullScreenMessage text={t('common.loading')} />;
  if (status !== 'authenticated' || !user) return <LoginPage />;

  const role = user.staff?.role;
  if (!role || (role !== 'owner' && !roles.includes(role))) {
    return <FullScreenMessage text={t('auth.noAccess')} />;
  }
  return <>{children}</>;
}
