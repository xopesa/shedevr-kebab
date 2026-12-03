import { useEffect, useRef } from 'react';
import type { TelegramWidgetData } from '@shedevr/shared';

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramWidgetData) => void;
  }
}

/**
 * Telegram Login Widget. Работает только на домене, привязанном к боту:
 * @BotFather → /setdomain → shedevr-web.pages.dev
 */
export function TelegramLoginButton({
  botUsername,
  onAuth,
}: {
  botUsername: string;
  onAuth: (user: TelegramWidgetData) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onAuthRef = useRef(onAuth);
  onAuthRef.current = onAuth;

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    window.onTelegramAuth = (user) => onAuthRef.current(user);

    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.setAttribute('data-telegram-login', botUsername);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-radius', '12');
    script.setAttribute('data-onauth', 'onTelegramAuth(user)');
    script.setAttribute('data-request-access', 'write'); // бот сможет присылать статусы заказа
    container.appendChild(script);

    return () => {
      container.innerHTML = '';
      delete window.onTelegramAuth;
    };
  }, [botUsername]);

  return <div ref={ref} className="flex justify-center" />;
}
