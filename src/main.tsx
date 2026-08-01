import { registerSW } from 'virtual:pwa-register';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import App from './App.tsx';
import './index.css';

export const swRegistration: Promise<ServiceWorkerRegistration | null> =
  new Promise((resolve) => {
    if (!('serviceWorker' in navigator)) {
      resolve(null);
      return;
    }

    window.addEventListener('load', () => {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          toast.info('A new version is available.', {
            action: {
              label: 'Refresh',
              onClick: () => updateSW(true),
            },
          });
        },
        onOfflineReady() {
          toast.success('App is ready to work offline.');
        },
        onRegistered(reg) {
          resolve(reg);
        },
        onRegisterError(err) {
          console.error('Service worker registration failed', err);
          resolve(null);
        },
      });
    });
  });

// Attach JWT token to qualifying fetch requests if available
const originalFetch = window.fetch;

const apiBaseConfig = (() => {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (!apiUrl) {
    if (import.meta.env.PROD) {
      console.error(
        'VITE_API_URL is not set in production. API calls will fall back to relative /api URLs.',
      );
    }
    return null;
  }

  try {
    const parsed = new URL(apiUrl);
    // Keep the configured API path (usually /api) so matching stays API-scoped.
    const normalizedPath =
      parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/u, '');

    return {
      origin: parsed.origin,
      path: normalizedPath,
    };
  } catch {
    console.error('VITE_API_URL is invalid. Expected a full URL, e.g. https://api.example.com/api');
    return null;
  }
})();

const isRelativeUrl = (url: string) => !/^[a-zA-Z][a-zA-Z\d+\-.]*:/u.test(url);
const isApiPath = (pathname: string) =>
  pathname === '/api' || pathname.startsWith('/api/');
const isNgrokHost = (hostname: string) =>
  hostname.endsWith('.ngrok-free.app') ||
  hostname.endsWith('.ngrok-free.dev') ||
  hostname.endsWith('.ngrok.app') ||
  hostname.endsWith('.ngrok.dev') ||
  hostname.endsWith('.ngrok.io');

const matchesApiBase = (target: URL) => {
  if (!apiBaseConfig) {
    return false;
  }

  if (target.origin !== apiBaseConfig.origin) {
    return false;
  }

  if (!apiBaseConfig.path) {
    return true;
  }

  const targetPath = target.pathname.replace(/\/+$/u, '');
  const basePathWithSlash = apiBaseConfig.path.endsWith('/')
    ? apiBaseConfig.path
    : `${apiBaseConfig.path}/`;

  return (
    targetPath === apiBaseConfig.path ||
    targetPath.startsWith(basePathWithSlash)
  );
};

const resolveRelativeApiUrl = (urlString: string): string | null => {
  if (!apiBaseConfig || !isRelativeUrl(urlString)) {
    return null;
  }

  try {
    const target = new URL(urlString, window.location.origin);
    if (!isApiPath(target.pathname)) {
      return null;
    }

    const suffix = target.pathname.slice('/api'.length);
    const configuredApiPath = apiBaseConfig.path || '/api';
    const resolvedPath = `${configuredApiPath}${suffix}`;

    return `${apiBaseConfig.origin}${resolvedPath}${target.search}${target.hash}`;
  } catch {
    return null;
  }
};

window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const token = localStorage.getItem('token');
  const headers = new Headers(
    init.headers ?? (input instanceof Request ? input.headers : undefined),
  );

  const urlString =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  const rewrittenUrl = resolveRelativeApiUrl(urlString);
  const effectiveUrlString = rewrittenUrl ?? urlString;

  const getEffectiveTargetUrl = (): URL | null => {
    try {
      return new URL(effectiveUrlString, window.location.origin);
    } catch {
      return null;
    }
  };

  const targetUrl = getEffectiveTargetUrl();

  const isApiTarget = (() => {
    if (!targetUrl) {
      return false;
    }

    if (rewrittenUrl) {
      return true;
    }

    if (isRelativeUrl(urlString)) {
      return isApiPath(targetUrl.pathname);
    }

    return matchesApiBase(targetUrl);
  })();

  const shouldAttachToken = (() => {
    if (!token || headers.has('Authorization') || !isApiTarget) {
      return false;
    }
    return true;
  })();

  if (shouldAttachToken) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // ngrok free tunnels can return an HTML warning page for browser traffic.
  // This request header bypasses that warning for API calls.
  if (!headers.has('ngrok-skip-browser-warning')) {
    if (isApiTarget && targetUrl && isNgrokHost(targetUrl.hostname)) {
      headers.set('ngrok-skip-browser-warning', 'true');
    }
  }

  const nextInput =
    rewrittenUrl == null
      ? input
      : input instanceof Request
        ? new Request(rewrittenUrl, input)
        : rewrittenUrl;

  const credentials: RequestCredentials | undefined =
    init.credentials ?? (isApiTarget ? 'include' : undefined);

  return originalFetch(nextInput, {
    ...init,
    headers,
    ...(credentials ? { credentials } : {}),
  });
};

createRoot(document.getElementById('root')!).render(<App />);
