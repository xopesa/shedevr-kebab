import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

/**
 * Одна кодовая база — два сайта:
 *   vite build              → витрина (shedevr-web.pages.dev)
 *   vite build --mode admin → админ-панель (shedevr-admin.pages.dev)
 * VITE_APP_MODE подставляется при сборке, поэтому ненужная половина в бандл не попадает.
 */
const load: Promise<ComponentType> =
  import.meta.env.VITE_APP_MODE === 'admin'
    ? import('./admin/AdminApp').then((m) => m.AdminApp)
    : import('./App').then((m) => m.App);

void load.then((Root) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  ),
);
