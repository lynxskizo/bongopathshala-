import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  notifyPWAUpdateAvailable,
  registerPWAUpdateHandler,
} from './hooks/usePWAInstall.ts';
import { isNativeAndroidApp } from './utils/nativeBridge.ts';

const isNativeApp = isNativeAndroidApp();

if (typeof window !== 'undefined') {
  try {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.has('_bp_upd')) {
      currentUrl.searchParams.delete('_bp_upd');
      window.history.replaceState({}, '', currentUrl.toString());
    }
  } catch {
    // ignore URL cleanup errors
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !isNativeApp) {
  if (import.meta.env.DEV) {
    // Clean up any leftover dev-sw.js registrations/caches so dev preview never loops update popups
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((reg) => reg.unregister().catch(() => false))))
      .catch(() => {});
    if ('caches' in window) {
      void caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter((name) => name.includes('workbox') || name.includes('dev'))
              .map((name) => caches.delete(name).catch(() => false))
          )
        )
        .catch(() => {});
    }
  } else {
    const updateSW = registerSW({
      onNeedRefresh() {
        void navigator.serviceWorker
          .getRegistration()
          .then((reg) => {
            notifyPWAUpdateAvailable(reg?.waiting?.scriptURL || null);
          })
          .catch(() => {
            notifyPWAUpdateAvailable(null);
          });
      },
      onOfflineReady() {
        // App shell cached and ready for offline use
      },
    });
    registerPWAUpdateHandler(updateSW);
  }
}

if (typeof window !== 'undefined') {
  // Auto-detect low-end devices or saved preference for buttery-smooth rendering
  try {
    const savedPerf = localStorage.getItem('bp_perf_mode');
    const nav = navigator as Navigator & { deviceMemory?: number };
    const isLowEnd =
      (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) ||
      (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4);
    if (savedPerf === 'lite' || (savedPerf !== 'full' && isLowEnd)) {
      document.documentElement.dataset.perf = 'lite';
    } else {
      document.documentElement.dataset.perf = 'full';
    }
  } catch {
    document.documentElement.dataset.perf = 'full';
  }

  if (isNativeApp) {
    document.documentElement.dataset.native = 'android';
    // Auto-compensate if an older APK WebView applies Android OS font/display textZoom (>100%)
    try {
      if (document.body) {
        const probe = document.createElement('span');
        probe.textContent = 'M';
        probe.style.cssText =
          'position:fixed;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;font-size:100px;line-height:1;';
        document.body.appendChild(probe);
        const actualPx = parseFloat(window.getComputedStyle(probe).fontSize) || 100;
        probe.remove();
        const targetRootPx = 15;
        const adjusted = actualPx > 102 ? Math.max(10.5, (targetRootPx * 100) / actualPx) : targetRootPx;
        document.documentElement.style.fontSize = `${adjusted.toFixed(2)}px`;
      }
    } catch {
      document.documentElement.style.fontSize = '15px';
    }
  }

  // Strictly block in-app pinch, wheel, and keyboard zoom
  const blockZoom = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', blockZoom, { passive: false });
  document.addEventListener('gesturechange', blockZoom, { passive: false });
  document.addEventListener('gestureend', blockZoom, { passive: false });
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false }
  );
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    },
    { passive: false }
  );
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')) {
      e.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
