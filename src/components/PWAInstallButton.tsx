import React, { useState } from 'react';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { isNativeAndroidApp } from '../utils/nativeBridge';
import { ModalPortal } from './ModalPortal';

export const PWAInstallButton: React.FC<{ compact?: boolean; showUpdate?: boolean }> = ({
  compact = false,
  showUpdate = true,
}) => {
  const { lang, t, showToast } = useApp();
  const {
    isInstallable,
    isInstalled,
    isIOS,
    hasUpdate,
    checkingUpdate,
    install,
    checkForUpdate,
    applyUpdate,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isNativeAndroidApp()) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleUpdateClick = async () => {
    if (hasUpdate) {
      await applyUpdate();
      return;
    }
    const status = await checkForUpdate();
    if (status === 'update_found') {
      showToast(t.updateAvailable, 'success');
    } else {
      showToast(t.upToDate, 'info');
    }
  };

  return (
    <>
      <div className={`flex ${compact ? 'flex-col gap-2 w-full' : 'flex-wrap items-center gap-2.5'}`}>
        {!isInstalled && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className={`btn-primary inline-flex items-center justify-center gap-2 rounded-2xl whitespace-nowrap shrink-0 cursor-pointer ${
              compact ? 'w-full px-3.5 py-2.5 text-xs' : 'px-4 py-2.5 text-sm'
            }`}
          >
            <Download className="w-4 h-4 shrink-0" strokeWidth={2.4} />
            <span>{isInstallable ? t.installReady : t.installApp}</span>
          </button>
        )}

        {showUpdate && (
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void handleUpdateClick()}
            className={`${hasUpdate ? 'btn-accent-danger' : 'btn-secondary'} inline-flex items-center justify-center gap-2 rounded-2xl whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              compact ? 'w-full px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-sm'
            }`}
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`} strokeWidth={2.4} />
            <span>{hasUpdate ? t.reload : t.checkUpdate}</span>
          </button>
        )}
      </div>

      {showGuide && (
        <ModalPortal>
          <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/50 p-4 touch-none">
            <div className="glass-modal rounded-3xl max-w-sm w-full p-6 space-y-4 touch-auto overscroll-contain">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl app-surface-alt flex items-center justify-center">
                    <Smartphone className="w-5 h-5 text-primary" strokeWidth={2.4} />
                  </div>
                  <h3 className="text-base font-bold text-primary">
                    {lang === 'bn' ? 'অ্যাপ হিসেবে ইনস্টল করুন' : 'Install Bongo Pathshala'}
                  </h3>
                </div>
                <button
                  onClick={() => setShowGuide(false)}
                  className="btn-secondary p-2 rounded-xl cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" strokeWidth={2.4} />
                </button>
              </div>

              {isIOS ? (
                <ol className="text-sm text-secondary space-y-2 list-decimal pl-5">
                  <li>
                    {lang === 'bn'
                      ? 'Safari-এর নিচের Share আইকনে ট্যাপ করুন।'
                      : 'Tap the Share button in Safari.'}
                  </li>
                  <li>
                    {lang === 'bn'
                      ? '"Add to Home Screen" বেছে নিয়ে Add চাপুন।'
                      : 'Select "Add to Home Screen" and tap Add.'}
                  </li>
                </ol>
              ) : (
                <ol className="text-sm text-secondary space-y-2 list-decimal pl-5">
                  <li>
                    {lang === 'bn'
                      ? 'ব্রাউজারের মেনু (⋮) অথবা ঠিকানার পাশের Install আইকনে ট্যাপ করুন।'
                      : 'Open your browser menu (⋮) or click the Install icon in the address bar.'}
                  </li>
                  <li>
                    {lang === 'bn'
                      ? '"Install app" বা "Add to Home screen" নির্বাচন করুন।'
                      : 'Choose "Install app" or "Add to Home screen".'}
                  </li>
                </ol>
              )}

              <button
                onClick={() => setShowGuide(false)}
                className="btn-primary w-full py-2.5 rounded-2xl text-sm cursor-pointer"
              >
                {t.close}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const { t } = useApp();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="mx-3 mt-3 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 glass-notification"
      style={{ color: 'var(--status-warn)' }}
    >
      <WifiOff className="w-4 h-4 shrink-0" strokeWidth={2.4} />
      <span>{t.offlineNotice}</span>
    </div>
  );
};
