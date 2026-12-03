import { LoginBox } from '../auth/LoginBox';
import { Logo } from '../components/layout/SiteHeader';
import { Card } from '../components/ui';
import { useI18n } from '../i18n';

export function LoginPage() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-sm flex-col items-center justify-center gap-6 px-4 py-10">
      <Logo />
      <Card className="w-full space-y-2 py-8">
        <h1 className="text-center text-2xl font-extrabold">{t('auth.loginTitle')}</h1>
        <LoginBox />
      </Card>
    </div>
  );
}
