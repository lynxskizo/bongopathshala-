import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, ShieldAlert, Sparkles, X } from 'lucide-react';
import { APP_VERSION } from '../../shared/appVersion';
import { ModalPortal } from './ModalPortal';
import { dismissPWAUpdate, usePWAInstall } from '../hooks/usePWAInstall';
import { api } from '../services/api';
import {
  isNativeAndroidApp,
  nativeAppUpdater,
  setNativeApiBaseUrl,
  type NativeUpdateCheckResult,
  type NativeUpdateProgressEvent,
} from '../utils/nativeBridge';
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

  // Web PWA update state
  const [serverUpdate, setServerUpdate] = useState<ServerUpdateInfo | null>(null);
  // Native Android direct update state (OTA zip or in-place APK)
  const [nativeUpdate, setNativeUpdate] = useState<NativeUpdateCheckResult | null>(null);
  const [progress, setProgress] = useState<NativeUpdateProgressEvent | null>(null);
  const [pendingPermission, setPendingPermission] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let active = true;
    let removeProgressListener: (() => void) | null = null;

    if (isNative) {
      if (!nativeAppUpdater.isAvailable()) {
        return;
      }

      void nativeAppUpdater.onProgress((evt) => {
        if (!active) return;
        setProgress(evt);
      }).then((cleanup) => {
        if (cleanup) {
          removeProgressListener = cleanup;
        }
      });

      let lastCheckAt = 0;
      const checkNative = async (force = false) => {
        const now = Date.now();
        if (!force && now - lastCheckAt < 20_000) return;
        lastCheckAt = now;
        try {
          const result = await nativeAppUpdater.checkForUpdate();
          if (!active || !result) return;
          if (result.apiBaseUrl) {
            setNativeApiBaseUrl(result.apiBaseUrl);
          }
          if (result.available && result.updateType && result.updateType !== 'none') {
            setNativeUpdate(result);
            setDismissed(false);
          } else {
            setNativeUpdate(null);
          }
        } catch {
          // Silent offline failure
        }
      };

      const onResume = () => {
        if (document.visibilityState === 'visible') {
          void checkNative(false);
        }
      };
      const onFocus = () => void checkNative(false);

      void checkNative(true);
      const timer = window.setInterval(() => void checkNative(true), 5 * 60_000);
      document.addEventListener('visibilitychange', onResume);
      window.addEventListener('focus', onFocus);
      return () => {
        active = false;
        window.clearInterval(timer);
        document.removeEventListener('visibilitychange', onResume);
        window.removeEventListener('focus', onFocus);
        if (removeProgressListener) removeProgressListener();
      };
    }

    const checkWebVersion = async () => {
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
    void checkWebVersion();
    const timer = window.setInterval(checkWebVersion, 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isNative]);

  const showNative = isNative && !dismissed && Boolean(nativeUpdate?.available);
  const showWeb = !isNative && !dismissed && (hasUpdate || Boolean(serverUpdate));
  if (!showNative && !showWeb) return null;

  const isOta = showNative && nativeUpdate?.updateType === 'ota';
  const activeVersion = showNative
    ? nativeUpdate?.version || APP_VERSION
    : serverUpdate?.version || APP_VERSION;

  const highlights = showNative
    ? (isBn ? nativeUpdate?.highlightsBn : nativeUpdate?.highlightsEn) || (
        isOta
          ? isBn
            ? [
                'APK ডাউনলোড বা আনইনস্টল ছাড়াই সরাসরি ভেতরে আপডেট হবে',
                'আপনার লগইন ও সব ডেটা সম্পূর্ণ নিরাপদ থাকবে',
              ]
            : [
                'Applies directly inside the app — no APK download or uninstall needed',
                'Your login and study data stay completely intact',
              ]
          : isBn
            ? [
                'আগের অ্যাপ ডিলিট না করেই সরাসরি উপরে আপডেট হবে',
                'আপনার লগইন ও সব ডেটা সম্পূর্ণ নিরাপদ থাকবে',
              ]
            : [
                'Installs directly over the existing app with no uninstall needed',
                'Your login and study data stay completely intact',
              ]
      )
    : isBn
      ? serverUpdate?.highlightsBn || [
          'নতুন পারফরম্যান্স উন্নতি ও বাগ ফিক্স',
          'নিরাপত্তা ও গতি বৃদ্ধি',
        ]
      : serverUpdate?.highlightsEn || [
          'Fresh improvements and bug fixes',
          'Faster performance and reliability',
        ];

  const handleDismiss = () => {
    if (updating) return;
    if (showWeb) {
      dismissPWAUpdate(serverUpdate?.version ?? null);
      setServerUpdate(null);
    }
    setErrorMsg(null);
    setDismissed(true);
  };

  const handleUpdateNow = async () => {
    if (updating) return;
    setErrorMsg(null);
    setUpdating(true);

    if (showNative && nativeUpdate) {
      try {
        if (pendingPermission) {
          const retry = await nativeAppUpdater.installPendingApk();
          if (retry.status === 'installer_launched') {
            setPendingPermission(false);
            setDismissed(true);
          } else if (retry.status === 'permission_required') {
            setErrorMsg(
              isBn
                ? 'অনুগ্রহ করে সেটিংস থেকে "Install unknown apps" চালু করে ফিরে আসুন।'
                : 'Please enable "Install unknown apps" in Settings and return.'
            );
          } else {
            setPendingPermission(false);
            setErrorMsg(
              isBn
                ? 'ডাউনলোড করা ফাইল পাওয়া যায়নি। আবার চেষ্টা করুন।'
                : 'Downloaded file not found. Please try again.'
            );
          }
          return;
        }

        if (nativeUpdate.updateType === 'ota' && nativeUpdate.otaUrl) {
          await nativeAppUpdater.downloadAndApplyOta({
            otaUrl: nativeUpdate.otaUrl,
            version: activeVersion,
            sha256: nativeUpdate.otaSha256,
          });
          // Native plugin swaps bridge serverBasePath and reloads automatically.
          return;
        }

        if (nativeUpdate.apkUrl) {
          const result = await nativeAppUpdater.downloadAndInstallApk({
            apkUrl: nativeUpdate.apkUrl,
            version: activeVersion,
            sha256: nativeUpdate.apkSha256,
          });
          if (result.status === 'permission_required') {
            setPendingPermission(true);
          } else {
            setDismissed(true);
          }
          return;
        }

        setErrorMsg(
          isBn
            ? 'আপডেট ফাইল এখনো প্রস্তুত হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।'
            : 'Update package is not available yet. Please try again shortly.'
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        setErrorMsg(
          message ||
            (isBn
              ? 'আপডেট ডাউনলোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
              : 'Could not download update. Please check your connection.')
        );
      } finally {
        setUpdating(false);
      }
      return;
    }

    // Web PWA update path (unchanged)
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

  const progressStageLabel = progress
    ? isBn
      ? progress.stage === 'verifying'
        ? 'নিরাপত্তা যাচাই হচ্ছে...'
        : progress.stage === 'extracting'
          ? 'ফাইল প্রস্তুত হচ্ছে...'
          : progress.stage === 'applying'
            ? 'আপডেট চালু হচ্ছে...'
            : progress.stage === 'ready'
              ? 'ইনস্টলের জন্য প্রস্তুত!'
              : progress.percent >= 0
                ? `ডাউনলোড হচ্ছে... ${progress.percent}%`
                : 'ডাউনলোড হচ্ছে...'
      : progress.stage === 'verifying'
        ? 'Verifying checksum...'
        : progress.stage === 'extracting'
          ? 'Preparing bundle...'
          : progress.stage === 'applying'
            ? 'Applying update...'
            : progress.stage === 'ready'
              ? 'Ready to install!'
              : progress.percent >= 0
                ? `Downloading... ${progress.percent}%`
                : 'Downloading...'
    : null;

  const buttonLabel = pendingPermission
    ? isBn
      ? 'ইনস্টল শুরু করুন'
      : 'Install Now'
    : updating
      ? progress?.stage === 'applying'
        ? isBn
          ? 'রিস্টার্ট হচ্ছে...'
          : 'Restarting...'
        : isBn
          ? 'আপডেট হচ্ছে...'
          : 'Updating...'
      : isBn
        ? isOta
          ? 'সরাসরি আপডেট করুন'
          : 'ডাইরেক্ট আপডেট'
        : isOta
          ? 'Update Instantly'
          : 'Direct Update';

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
                {showNative && !isOta ? <Download className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  {showNative
                    ? isOta
                      ? isBn
                        ? `ইনস্ট্যান্ট আপডেট v${activeVersion}`
                        : `Instant Update v${activeVersion}`
                      : isBn
                        ? `ডাইরেক্ট আপডেট v${activeVersion}`
                        : `Direct Update v${activeVersion}`
                    : isBn
                      ? `নতুন আপডেট v${activeVersion}`
                      : `New Update v${activeVersion}`}
                </p>
                <h2 className="text-base font-extrabold text-primary truncate">
                  {showNative
                    ? isBn
                      ? nativeUpdate?.titleBn || 'নতুন ভার্সন প্রস্তুত!'
                      : nativeUpdate?.titleEn || 'A fresh update is ready!'
                    : isBn
                      ? serverUpdate?.titleBn || 'নতুন ভার্সন প্রস্তুত!'
                      : serverUpdate?.titleEn || 'A fresh update is ready!'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              disabled={updating}
              className="p-1.5 rounded-xl text-muted hover:text-primary cursor-pointer disabled:opacity-40"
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

          {updating && progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-secondary">
                <span>{progressStageLabel}</span>
                {progress.percent >= 0 && <span>{progress.percent}%</span>}
              </div>
              <div className="w-full h-2 rounded-full app-surface-alt overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${progress.percent >= 0 ? Math.max(4, Math.min(100, progress.percent)) : 45}%`,
                    background: 'var(--accent)',
                  }}
                />
              </div>
            </div>
          )}

          {pendingPermission && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {isBn
                  ? 'ফাইল ডাউনলোড হয়ে গেছে! প্রথমবার শুধু সেটিংসে "Install unknown apps" চালু করে ফিরে এসে নিচের "ইনস্টল শুরু করুন" বাটনে চাপ দিন।'
                  : 'Update downloaded! For this first update, allow "Install unknown apps" in Settings, then return and tap "Install Now".'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleDismiss}
              disabled={updating}
              className="btn-secondary px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer disabled:opacity-40"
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
              <span>{buttonLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
