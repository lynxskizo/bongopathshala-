import { useEffect, useState } from 'react';
import {
  clearSwSuppression,
  readUpdateGuardState,
  recordUpdateApplied,
  recordUpdateDismissed,
  shouldNotifySwUpdate,
  writeUpdateGuardState,
} from '../utils/pwaUpdateGuard';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Lightweight global store so main.tsx can signal waiting PWA updates to any mounted button
type UpdateListener = () => void;
let swUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swHasUpdate = false;
let swWaitingUrl: string | null = null;
const updateListeners = new Set<UpdateListener>();

export function registerPWAUpdateHandler(updateFn: (reloadPage?: boolean) => Promise<void>) {
  swUpdateFn = updateFn;
}

export function notifyPWAUpdateAvailable(waitingSwUrl?: string | null) {
  const normalizedUrl = waitingSwUrl || null;
  if (!shouldNotifySwUpdate(readUpdateGuardState(), normalizedUrl)) {
    return;
  }
  swWaitingUrl = normalizedUrl;
  swHasUpdate = true;
  updateListeners.forEach((fn) => fn());
}

export function clearPWAUpdateAvailable() {
  swHasUpdate = false;
  swWaitingUrl = null;
  updateListeners.forEach((fn) => fn());
}

export function dismissPWAUpdate(serverVersion?: string | null) {
  const next = recordUpdateDismissed(readUpdateGuardState(), {
    version: serverVersion || null,
    swUrl: swWaitingUrl,
    forSw: swHasUpdate,
  });
  writeUpdateGuardState(next);
  clearPWAUpdateAvailable();
}

let reloadingForUpdate = false;

async function clearCachesSafe(includePrecache: boolean): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const names = await Promise.race([
      caches.keys(),
      new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 900)),
    ]);
    const targets = includePrecache
      ? names
      : names.filter((name) => !name.startsWith('workbox-precache'));
    await Promise.race([
      Promise.all(targets.map((n) => caches.delete(n).catch(() => false))),
      new Promise<void>((resolve) => setTimeout(resolve, 900)),
    ]);
  } catch {
    // ignore cache API errors in private/iframe contexts
  }
}

function triggerHardReload(): void {
  if (reloadingForUpdate) return;
  reloadingForUpdate = true;
  clearPWAUpdateAvailable();
  try {
    window.location.reload();
  } catch {
    const url = new URL(window.location.href);
    url.searchParams.set('_bp_upd', String(Date.now()));
    window.location.replace(url.toString());
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(swHasUpdate);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    const onUpdate = () => setHasUpdate(swHasUpdate);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    updateListeners.add(onUpdate);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      updateListeners.delete(onUpdate);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return 'accepted';
    }
    return 'dismissed';
  };

  const checkForUpdate = async (): Promise<'update_found' | 'up_to_date' | 'unsupported'> => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return 'unsupported';
    }
    setCheckingUpdate(true);
    try {
      // Explicit user tap clears previous SW dismissal/cooldown suppression
      writeUpdateGuardState(clearSwSuppression(readUpdateGuardState()));
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return 'up_to_date';
      await reg.update();
      if (reg.waiting) {
        swWaitingUrl = reg.waiting.scriptURL || null;
        swHasUpdate = true;
        setHasUpdate(true);
        updateListeners.forEach((fn) => fn());
        return 'update_found';
      }
      return swHasUpdate ? 'update_found' : 'up_to_date';
    } catch {
      return 'up_to_date';
    } finally {
      setCheckingUpdate(false);
    }
  };

  const applyUpdate = async (activeVersion?: string | null) => {
    const waitingUrlAtApply = swWaitingUrl;
    writeUpdateGuardState(
      recordUpdateApplied(readUpdateGuardState(), {
        version: activeVersion || null,
        swUrl: waitingUrlAtApply,
      })
    );
    clearPWAUpdateAvailable();

    // Hard safety net: never let the update button spin forever even if SW controllerchange never fires
    const fallbackTimer = window.setTimeout(() => {
      triggerHardReload();
    }, 2400);

    let clearedAllForStuckSw = false;

    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const regs = await Promise.race([
          navigator.serviceWorker.getRegistrations(),
          new Promise<readonly ServiceWorkerRegistration[]>((resolve) =>
            setTimeout(() => resolve([]), 700)
          ),
        ]);

        const waitingRegs = regs.filter((reg) => Boolean(reg.waiting));
        if (waitingRegs.length > 0) {
          const controllerChanged = await new Promise<boolean>((resolve) => {
            let settled = false;
            const finish = (changed: boolean) => {
              if (settled) return;
              settled = true;
              navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
              window.clearTimeout(activateTimer);
              resolve(changed);
            };
            const onControllerChange = () => finish(true);
            const activateTimer = window.setTimeout(() => finish(false), 1400);

            navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, {
              once: true,
            });

            for (const reg of waitingRegs) {
              try {
                reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
              } catch {
                // ignore postMessage errors
              }
            }
            if (swUpdateFn) {
              // Pass false so vite-plugin-pwa doesn't race a second reload before cleanup completes
              void swUpdateFn(false).catch(() => {});
            }
          });

          if (!controllerChanged) {
            // Waiting SW did not activate cleanly — unregister stale registrations so it can never loop on reload
            clearedAllForStuckSw = true;
            await Promise.race([
              Promise.all(regs.map((reg) => reg.unregister().catch(() => false))),
              new Promise<void>((resolve) => setTimeout(resolve, 600)),
            ]);
          }
        } else if (regs.length > 0) {
          await Promise.race([
            Promise.all(regs.map((reg) => reg.update().catch(() => {}))),
            new Promise<void>((resolve) => setTimeout(resolve, 600)),
          ]);
        }
      }

      await clearCachesSafe(clearedAllForStuckSw);
      window.clearTimeout(fallbackTimer);
      triggerHardReload();
    } catch {
      window.clearTimeout(fallbackTimer);
      triggerHardReload();
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    hasUpdate,
    checkingUpdate,
    install,
    checkForUpdate,
    applyUpdate,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
