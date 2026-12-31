import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { APP_VERSION } from '../../shared/appVersion';
import { ModalPortal } from './ModalPortal';
import { dismissPWAUpdate, usePWAInstall } from '../hooks/usePWAInstall';
import { api } from '../services/api';
import { isNativeAndroidApp } from '../utils/nativeBridge';
import { readUpdateGuardState, shouldShowServerUpdate } from '../utils/pwaUpdateGuard';

interface ServerUpdateInfo {
  version: string;
  releasedAt: string;
  titleBn: string;
  titleEn: string;
  highlightsBn: string[];
  highlightsEn: string[];
}

interface AppUpdatePopupProps {
  lang: 'bn' | 'en';
}

export const AppUpdatePopup: React.FC<AppUpdatePopupProps> = ({ lang }) => {
  const isBn = lang === 'bn';
  const isNative = isNativeAndroidApp();
  const { hasUpdate, applyUpdate } = usePWAInstall();
  const [serverUpdate, setServerUpdate] = useState<ServerUpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (isNative) return;
    let active = true;
    const checkVersion = async () => {
      try {
        const info = await api.getAppVersion();
        if (!active || !info?.version) return;
        const guard = readUpdateGuardState();
        if (shouldShowServerUpdate(guard, info.version, APP_VERSION)) {
          setServerUpdate(info);
          setDismissed(false);
        } else {
          setServerUpdate(null);
        }
      } catch {
        // silent offline failure
      }
    };
    void checkVersion();
    const timer = window.setInterval(checkVersion, 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const showPopup = !isNative && !dismissed && (hasUpdate || Boolean(serverUpdate));
  if (!showPopup) return null;

  const activeVersion = serverUpdate?.version || APP_VERSION;
  const highlights = isBn
    ? serverUpdate?.highlightsBn || [
        'নতুন পারফরম্যান্স উন্নতি ও বাগ ফিক্স',
        'নিরাপত্তা ও গতি বৃদ্ধি',
      ]
    : serverUpdate?.highlightsEn || [
        'Fresh improvements and bug fixes',
        'Faster performance and reliability',
      ];

  const handleDismiss = () => {
    dismissPWAUpdate(serverUpdate?.version ?? null);
    setServerUpdate(null);
    setDismissed(true);
  };

  const handleUpdateNow = async () => {
    if (updating) return;
    setUpdating(true);

    // Fallback UI unlock only if reload is blocked by an unusual sandboxed frame
    const uiFallbackTimer = window.setTimeout(() => {
      setUpdating(false);
      setServerUpdate(null);
      setDismissed(true);
    }, 3000);

    try {
      await applyUpdate(activeVersion);
    } finally {
      window.clearTimeout(uiFallbackTimer);
      setUpdating(false);
      setServerUpdate(null);
      setDismissed(true);
    }
  };

  return (
    <ModalPortal onClose={handleDismiss}>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div
          className="absolute inset-0 bg-black/55 backdrop-blur-sm"
          onClick={handleDismiss}
          aria-hidden="true"
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isBn ? 'নতুন অ্যাপ আপডেট' : 'New App Update'}
          className="relative w-full max-w-md rounded-[2rem] liquid-glass border app-border p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  {isBn ? `নতুন আপডেট v${activeVersion}` : `New Update v${activeVersion}`}
                </p>
                <h2 className="text-base font-extrabold text-primary truncate">
                  {isBn
                    ? serverUpdate?.titleBn || 'নতুন ভার্সন প্রস্তুত!'
                    : serverUpdate?.titleEn || 'A fresh update is ready!'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1.5 rounded-xl text-muted hover:text-primary cursor-pointer"
              aria-label="Close update notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <ul className="space-y-1.5 app-surface-alt rounded-2xl p-3.5 text-xs text-secondary">
            {highlights.slice(0, 5).map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--accent)' }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleDismiss}
              className="btn-secondary px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
            >
              {isBn ? 'পরে করব' : 'Later'}
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleUpdateNow()}
              className="btn-primary px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
              <span>{updating ? (isBn ? 'আপডেট হচ্ছে...' : 'Updating...') : isBn ? 'এখনই আপডেট করুন' : 'Update Now'}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
