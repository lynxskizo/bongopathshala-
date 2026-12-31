import React, { useEffect, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Lock,
  Maximize2,
  Minimize2,
  PhoneOff,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatNum } from '../localization/translations';
import { isNativeAndroidApp, nativeFocusShield, type InstalledAppInfo } from '../utils/nativeBridge';

const SHIELD_STORAGE_KEY = 'bp_focus_shield_v1';
const STUDY_MODE_STORAGE_KEY = 'bp_study_mode_v1';

interface FocusShieldState {
  blockedApps: string[];
  blockedPackages: string[];
  callBlockingEnabled: boolean;
  lockEndAt: number; // epoch ms; 0 means unlocked
  lockLabel: string;
}

const DEFAULT_APPS = ['Facebook', 'YouTube', 'Instagram', 'TikTok', 'Messenger', 'Free Fire'];

function loadShieldState(): FocusShieldState {
  try {
    const raw = localStorage.getItem(SHIELD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FocusShieldState>;
      return {
        blockedApps: Array.isArray(parsed.blockedApps) ? parsed.blockedApps.filter((x) => typeof x === 'string') : DEFAULT_APPS,
        blockedPackages: Array.isArray(parsed.blockedPackages)
          ? parsed.blockedPackages.filter((x) => typeof x === 'string')
          : [],
        callBlockingEnabled: Boolean(parsed.callBlockingEnabled),
        lockEndAt: typeof parsed.lockEndAt === 'number' ? parsed.lockEndAt : 0,
        lockLabel: typeof parsed.lockLabel === 'string' ? parsed.lockLabel : '',
      };
    }
  } catch {
    // ignore
  }
  return { blockedApps: DEFAULT_APPS, blockedPackages: [], callBlockingEnabled: false, lockEndAt: 0, lockLabel: '' };
}

export function computeShieldRemainingMs(lockEndAt: number, nowMs: number): number {
  if (!Number.isFinite(lockEndAt) || lockEndAt <= 0) return 0;
  return Math.max(0, lockEndAt - nowMs);
}

export function buildIcsFocusEvent(title: string, durationMinutes: number): string {
  const start = new Date();
  const end = new Date(start.getTime() + Math.max(5, durationMinutes) * 60_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bongo Pathshala//Focus Shield//EN',
    'BEGIN:VEVENT',
    `UID:bp-focus-${Date.now()}@bongopathshala`,
    `DTSTAMP:${fmt(start)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title.replace(/\r?\n/g, ' ')}`,
    'DESCRIPTION:Strict Focus Shield Study Session — keep distracting apps closed.',
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title.replace(/\r?\n/g, ' ')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export const FocusShieldPanel: React.FC = () => {
  const { lang, showToast } = useApp();
  const isNative = isNativeAndroidApp();
  const nativeAvailable = nativeFocusShield.isAvailable();
  const [shield, setShield] = useState<FocusShieldState>(loadShieldState);
  const [newAppName, setNewAppName] = useState('');
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [appQuery, setAppQuery] = useState('');
  const [callRoleHeld, setCallRoleHeld] = useState(false);
  const [nativeVpnActive, setNativeVpnActive] = useState(false);
  const [durationMins, setDurationMins] = useState(45);
  const [customHours, setCustomHours] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [studyMode, setStudyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STUDY_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  const remainingMs = computeShieldRemainingMs(shield.lockEndAt, nowMs);
  const isLocked = remainingMs > 0;

  useEffect(() => {
    if (!nativeAvailable) return;
    let active = true;
    void (async () => {
      const [apps, status] = await Promise.all([
        nativeFocusShield.getInstalledApps(),
        nativeFocusShield.getStatus(),
      ]);
      if (!active) return;
      setInstalledApps(apps);
      setCallRoleHeld(status.callRoleHeld);
      setNativeVpnActive(status.vpnActive);
      if (status.endsAtMs > Date.now()) {
        setShield((prev) => ({
          ...prev,
          lockEndAt: Math.max(prev.lockEndAt, status.endsAtMs),
          callBlockingEnabled: status.callBlocking || prev.callBlockingEnabled,
          blockedPackages:
            status.blockedPackages && status.blockedPackages.length > 0
              ? status.blockedPackages
              : prev.blockedPackages,
        }));
      }
    })();
    return () => {
      active = false;
    };
  }, [nativeAvailable]);

  useEffect(() => {
    try {
      localStorage.setItem(SHIELD_STORAGE_KEY, JSON.stringify(shield));
    } catch {
      // ignore
    }
  }, [shield]);

  useEffect(() => {
    try {
      localStorage.setItem(STUDY_MODE_STORAGE_KEY, studyMode ? '1' : '0');
      document.documentElement.dataset.studyMode = studyMode ? 'on' : 'off';
    } catch {
      // ignore
    }
  }, [studyMode]);

  // Real-time countdown tick
  useEffect(() => {
    if (!isLocked) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isLocked]);

  // Clear expired lock smoothly and release native services
  useEffect(() => {
    if (shield.lockEndAt > 0 && remainingMs === 0) {
      setShield((prev) => ({ ...prev, lockEndAt: 0, lockLabel: '' }));
      if (nativeAvailable) {
        void nativeFocusShield.stopVpn();
        void nativeFocusShield.setCallBlocking(false, 0);
        setNativeVpnActive(false);
      }
      showToast(
        lang === 'bn' ? 'ফোকাস শিল্ডের সময় সম্পন্ন হয়েছে! দারুণ অধ্যবসায়!' : 'Focus Shield timer complete! Great discipline!',
        'success'
      );
    }
  }, [remainingMs, shield.lockEndAt, lang, showToast, nativeAvailable]);

  // Keep screen awake during active Focus Shield / Study Mode (Wake Lock API)
  useEffect(() => {
    if ((!isLocked && !studyMode) || typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } };
    let lockHandle: { release: () => Promise<void> } | null = null;
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          lockHandle = sentinel;
        })
        .catch(() => {
          // unsupported or battery saver
        });
    }
    return () => {
      if (lockHandle) void lockHandle.release().catch(() => {});
    };
  }, [isLocked, studyMode]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const requestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast(lang === 'bn' ? 'এই ব্রাউজারে নোটিফিকেশন সাপোর্ট নেই।' : 'Notifications not supported in this browser.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      showToast(lang === 'bn' ? 'নোটিফিকেশন ও অ্যালার্ম অনুমতি চালু হয়েছে!' : 'Notifications & alarm permission enabled!', 'success');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast(lang === 'bn' ? 'ফুলস্ক্রিন এই ডিভাইসে সীমিত।' : 'Fullscreen not permitted here.', 'info');
    }
  };

  const handleToggleCallBlocking = async () => {
    if (!nativeAvailable) return;
    const nextEnabled = !shield.callBlockingEnabled;
    if (nextEnabled && !callRoleHeld) {
      const role = await nativeFocusShield.requestCallRole();
      setCallRoleHeld(role.granted);
      if (!role.granted) {
        showToast(
          lang === 'bn'
            ? 'কল ব্লক চালু করতে Android-এ Call Screening অনুমতি দিন।'
            : 'Please grant Call Screening permission in Android to block calls.',
          'error'
        );
        return;
      }
    }
    setShield((prev) => ({ ...prev, callBlockingEnabled: nextEnabled }));
    if (isLocked) {
      await nativeFocusShield.setCallBlocking(nextEnabled, shield.lockEndAt);
    }
  };

  const toggleNativePackage = (pkg: string) => {
    setShield((prev) => {
      const exists = prev.blockedPackages.includes(pkg);
      return {
        ...prev,
        blockedPackages: exists
          ? prev.blockedPackages.filter((p) => p !== pkg)
          : [...prev.blockedPackages, pkg],
      };
    });
  };

  const startStrictLock = async () => {
    const totalMins = Math.max(1, customHours * 60 + durationMins);
    const endAt = Date.now() + totalMins * 60_000;
    setNowMs(Date.now());

    if (nativeAvailable) {
      let vpnStarted = false;
      if (shield.blockedPackages.length > 0) {
        const res = await nativeFocusShield.startVpn(shield.blockedPackages, endAt);
        vpnStarted = res.active;
        setNativeVpnActive(res.active);
        if (!res.active && res.status === 'permission_denied') {
          showToast(
            lang === 'bn'
              ? 'VPN অনুমতি না দেওয়ায় অ্যাপ ব্লক চালু হয়নি।'
              : 'VPN permission denied; app blocking was not activated.',
            'error'
          );
        }
      }
      if (shield.callBlockingEnabled) {
        await nativeFocusShield.setCallBlocking(true, endAt);
      }
      await nativeFocusShield.scheduleExactAlarm(
        9101,
        lang === 'bn' ? 'ফোকাস শিল্ড সেশন শেষ হয়েছে!' : 'Focus Shield session completed!',
        endAt
      );
      setShield((prev) => ({
        ...prev,
        lockEndAt: endAt,
        lockLabel: `${totalMins} ${lang === 'bn' ? 'মিনিট' : 'min'}`,
      }));
      showToast(
        lang === 'bn'
          ? `ফোকাস শিল্ড ${totalMins} মিনিটের জন্য চালু হয়েছে${vpnStarted ? ' (নেটিভ VPN সক্রিয়)' : ''}।`
          : `Focus Shield active for ${totalMins} min${vpnStarted ? ' (Native VPN active)' : ''}.`,
        'success'
      );
      return;
    }

    setShield((prev) => ({
      ...prev,
      lockEndAt: endAt,
      lockLabel: `${totalMins} ${lang === 'bn' ? 'মিনিট' : 'min'}`,
    }));
    showToast(
      lang === 'bn'
        ? `ফোকাস শিল্ড ${totalMins} মিনিটের জন্য কঠোরভাবে লক হয়েছে!`
        : `Focus Shield strictly locked for ${totalMins} minutes!`,
      'success'
    );
  };

  const exportFocusCalendar = () => {
    const totalMins = Math.max(5, customHours * 60 + durationMins);
    const ics = buildIcsFocusEvent(
      lang === 'bn' ? 'বঙ্গ পাঠশালা ফোকাস ও স্টাডি সেশন' : 'Bongo Pathshala Focus & Study Session',
      totalMins
    );
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bongo-focus-${Date.now()}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'bn' ? 'ক্যালেন্ডার অ্যালার্ম ফাইল (.ics) ডাউনলোড হয়েছে।' : 'Calendar alarm (.ics) downloaded.', 'success');
  };

  const filteredInstalledApps = installedApps.filter((a) => {
    const q = appQuery.trim().toLowerCase();
    if (!q) return true;
    return a.label.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
  });

  const hrs = Math.floor(remainingMs / 3_600_000);
  const mins = Math.floor((remainingMs % 3_600_000) / 60_000);
  const secs = Math.floor((remainingMs % 60_000) / 1000);

  return (
    <div className="space-y-5">
      {/* Study Mode Card */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
              <VolumeX className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-primary">
                {lang === 'bn' ? 'স্টাডি মোড (ডিস্ট্র্যাকশন মুক্ত পড়া)' : 'Study Mode (Distraction-Free)'}
              </h2>
              <p className="text-xs text-muted">
                {lang === 'bn'
                  ? 'স্ক্রিন জাগিয়ে রাখে, ফুলস্ক্রিন ফোকাস দেয় এবং ইন-অ্যাপ বিভ্রান্তি কমায়।'
                  : 'Keeps screen awake, dims app distractions, and enables fullscreen focus.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStudyMode((v) => !v)}
            className={`px-5 py-2.5 rounded-2xl text-xs font-bold cursor-pointer transition-all ${
              studyMode ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            {studyMode ? (lang === 'bn' ? 'স্টাডি মোড চালু' : 'Study Mode ON') : lang === 'bn' ? 'চালু করুন' : 'Enable'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void requestNotifications()}
            className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {notifPermission === 'granted'
                ? lang === 'bn'
                  ? 'নোটিফিকেশন অনুমোদিত'
                  : 'Notifications Enabled'
                : lang === 'bn'
                ? 'নোটিফিকেশন/অ্যালার্ম অনুমতি দিন'
                : 'Enable Notifications / Alarms'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? (lang === 'bn' ? 'ফুলস্ক্রিন বন্ধ' : 'Exit Fullscreen') : lang === 'bn' ? 'ফুলস্ক্রিন' : 'Fullscreen'}</span>
          </button>
          <button
            type="button"
            onClick={exportFocusCalendar}
            className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ফোন ক্যালেন্ডার অ্যালার্ম (.ics)' : 'Phone Calendar Alarm (.ics)'}</span>
          </button>
        </div>

        {isNative ? (
          <div className="flex flex-wrap items-center gap-2 text-[11px] app-surface-alt rounded-2xl p-3">
            <Smartphone className="w-4 h-4 shrink-0 text-primary" />
            <span className="font-semibold text-primary">
              {nativeAvailable
                ? lang === 'bn'
                  ? 'Android নেটিভ Focus Shield ব্রিজ সক্রিয় (VPN অ্যাপ ব্লক + কল স্ক্রিনিং + Exact Alarm)'
                  : 'Android Native Focus Shield Bridge Active (VPN blocker + Call Screening + Exact Alarm)'
                : lang === 'bn'
                ? 'অ্যান্ড্রয়েড অ্যাপে চালু আছে।'
                : 'Running inside native Android app.'}
            </span>
          </div>
        ) : (
          <p className="text-[11px] text-muted app-surface-alt rounded-2xl p-3 leading-relaxed">
            {lang === 'bn'
              ? 'নিরাপত্তা ও ব্রাউজার সীমাবদ্ধতা: ওয়েব/PWA অ্যাপ সরাসরি ফোনের কল (যেমন ২ বার রিপিটেড কল) ব্লক বা Facebook/YouTube-এর মতো অন্য অ্যাপে OS-লেভেল VPN ব্লক লাগাতে পারে না। ফোনের Settings → Do Not Disturb (Allow repeat callers চালু) ব্যবহার করুন।'
              : 'Honest browser limit: Web/PWA apps cannot install an OS-level VPN, lock external native apps, or intercept incoming calls (e.g., 2× repeat callers). Pair this with your phone’s Do Not Disturb → Allow Repeat Callers for full call filtering.'}
          </p>
        )}
      </div>

      {/* Focus Shield (Strict Lock Timer & Distracting App Watchlist) */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
            {isLocked ? <ShieldCheck className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'ফোকাস শিল্ড ও কঠোর লক টাইমার' : 'Focus Shield & Strict Lock Timer'}
            </h2>
            <p className="text-xs text-muted">
              {lang === 'bn'
                ? 'সময় নির্ধারণ করে লক করলে সময় শেষ না হওয়া পর্যন্ত আনলক করা যাবে না।'
                : 'Once started, the strict countdown cannot be cancelled until time expires.'}
            </p>
          </div>
        </div>

        {isLocked ? (
          <div className="glass-surface rounded-3xl p-6 text-center space-y-4 border app-border">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              <Lock className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? nativeVpnActive
                    ? 'নেটিভ VPN সহ কঠোরভাবে সক্রিয়'
                    : 'ফোকাস শিল্ড কঠোরভাবে সক্রিয়'
                  : nativeVpnActive
                  ? 'STRICTLY LOCKED · VPN ACTIVE'
                  : 'STRICTLY LOCKED'}
              </span>
            </div>
            <div className="text-4xl sm:text-5xl font-bold text-primary font-mono-num tabular-nums">
              {String(hrs).padStart(2, '0')}:{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
            <p className="text-xs text-secondary max-w-md mx-auto">
              {nativeAvailable
                ? lang === 'bn'
                  ? `ব্লক করা প্যাকেজ: ${shield.blockedPackages.length}টি${shield.callBlockingEnabled ? ' · কল ব্লকিং চালু (৩ মিনিটে ২ বার কল অনুমোদিত)' : ''}। সময় শেষ হলে স্বয়ংক্রিয়ভাবে আনলক হবে।`
                  : `Blocked apps: ${shield.blockedPackages.length}${shield.callBlockingEnabled ? ' · Call screening ON (2× repeat bypass)' : ''}. Automatically unlocks at 00:00:00.`
                : lang === 'bn'
                ? `নিম্নলিখিত বিভ্রান্তিকর অ্যাপগুলো এখন বন্ধ রাখার প্রতিজ্ঞা সক্রিয় (${shield.blockedApps.join(', ')})। সময় শেষ না হওয়া পর্যন্ত এই লক খোলা যাবে না।`
                : `Stay away from: ${shield.blockedApps.join(', ')}. This shield cannot be unlocked until the countdown hits 00:00:00.`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Native Android real app blocker & Call Screening toggle */}
            {nativeAvailable ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 app-surface-alt rounded-2xl p-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PhoneOff className="w-4 h-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-primary">
                        {lang === 'bn' ? 'স্টাডি কল ব্লক (জরুরি ২× বাইপাস)' : 'Study Call Blocker (2× Emergency Bypass)'}
                      </p>
                      <p className="text-[11px] text-muted">
                        {lang === 'bn'
                          ? 'একই নম্বর থেকে ৩ মিনিটে ২ বার কল করলে স্বয়ংক্রিয়ভাবে রিং হবে।'
                          : 'Blocks calls unless same caller rings 2× within 3 minutes.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleCallBlocking()}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                      shield.callBlockingEnabled ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {shield.callBlockingEnabled ? (lang === 'bn' ? 'চালু' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-primary">
                      {lang === 'bn'
                        ? `ফোনের আসল অ্যাপ বেছে নিন (${shield.blockedPackages.length}টি নির্বাচিত)`
                        : `Select Installed Apps to Block (${shield.blockedPackages.length} selected)`}
                    </label>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={appQuery}
                      onChange={(e) => setAppQuery(e.target.value)}
                      placeholder={lang === 'bn' ? 'অ্যাপ খুঁজুন (Facebook, YouTube, Game)...' : 'Search installed apps...'}
                      className="app-input w-full pl-9 pr-3.5 py-2 rounded-xl text-xs"
                    />
                  </div>
                  {installedApps.length === 0 ? (
                    <p className="text-[11px] text-muted p-2">
                      {lang === 'bn' ? 'ইনস্টল করা অ্যাপ তালিকা লোড হচ্ছে...' : 'Loading installed apps...'}
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto overscroll-contain grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                      {filteredInstalledApps.slice(0, 80).map((app) => {
                        const selected = shield.blockedPackages.includes(app.packageName);
                        return (
                          <button
                            key={app.packageName}
                            type="button"
                            onClick={() => toggleNativePackage(app.packageName)}
                            className={`text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer transition-all ${
                              selected ? 'btn-primary' : 'app-surface-alt text-primary'
                            }`}
                          >
                            <span className="truncate font-semibold">{app.label}</span>
                            <span className="text-[10px] opacity-75 shrink-0">{selected ? 'BLOCK' : '+'}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Web Watchlist */
              <div className="space-y-2">
                <label className="block text-xs font-bold text-primary">
                  {lang === 'bn' ? 'ব্লক করার অ্যাপ তালিকা' : 'Blocked Distraction List'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {shield.blockedApps.map((app) => (
                    <span
                      key={app}
                      className="app-surface-alt px-3 py-1.5 rounded-xl text-xs font-semibold text-primary inline-flex items-center gap-1.5"
                    >
                      <span>{app}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setShield((prev) => ({
                            ...prev,
                            blockedApps: prev.blockedApps.filter((a) => a !== app),
                          }))
                        }
                        className="text-muted hover:text-red-500 cursor-pointer"
                        aria-label={`Remove ${app}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newAppName.trim()) {
                        setShield((prev) => ({
                          ...prev,
                          blockedApps: Array.from(new Set([...prev.blockedApps, newAppName.trim()])),
                        }));
                        setNewAppName('');
                      }
                    }}
                    placeholder={lang === 'bn' ? 'অন্য অ্যাপের নাম লিখুন (যেমন: PUBG)...' : 'Add app name (e.g. Reddit, PUBG)...'}
                    className="app-input flex-1 px-3.5 py-2 rounded-xl text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAppName.trim()) return;
                      setShield((prev) => ({
                        ...prev,
                        blockedApps: Array.from(new Set([...prev.blockedApps, newAppName.trim()])),
                      }));
                      setNewAppName('');
                    }}
                    className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'যোগ' : 'Add'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Duration Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { h: 0, m: 25, label: lang === 'bn' ? '২৫ মি.' : '25 min' },
                { h: 0, m: 45, label: lang === 'bn' ? '৪৫ মি.' : '45 min' },
                { h: 1, m: 0, label: lang === 'bn' ? '১ ঘণ্টা' : '1 hour' },
                { h: 2, m: 0, label: lang === 'bn' ? '২ ঘণ্টা' : '2 hours' },
              ].map((preset) => {
                const active = customHours === preset.h && durationMins === preset.m;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setCustomHours(preset.h);
                      setDurationMins(preset.m);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${active ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-muted mb-1">{lang === 'bn' ? 'ঘণ্টা' : 'Hours'}</label>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={customHours}
                  onChange={(e) => setCustomHours(Math.max(0, Math.min(12, Number(e.target.value) || 0)))}
                  className="app-input w-full px-3 py-2 rounded-xl text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">{lang === 'bn' ? 'মিনিট' : 'Minutes'}</label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={durationMins}
                  onChange={(e) => setDurationMins(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                  className="app-input w-full px-3 py-2 rounded-xl text-sm tabular-nums"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void startStrictLock()}
              className="btn-primary w-full py-3 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? `কঠোর লক শুরু করুন (${formatNum(Math.max(1, customHours * 60 + durationMins), lang)} মিনিট)`
                  : `Start Strict Lock (${Math.max(1, customHours * 60 + durationMins)} min)`}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Real Android App (Sideloadable APK Builder — only shown on web browser) */}
      {!isNative && (
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-primary">
                {lang === 'bn'
                  ? 'রিয়েল অ্যান্ড্রয়েড অ্যাপ (APK বিল্ডার — প্লে-স্টোর ছাড়াই)'
                  : 'Real Android App (Sideloadable APK — No Play Store Needed)'}
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                {lang === 'bn'
                  ? 'ব্রাউজার/PWA থেকে সিস্টেম-লেভেল VPN অ্যাপ-ব্লকিং, কল ব্লকিং (৩ মিনিটে ২ বার কল করলে জরুরি অনুমতি) ও বন্ধ অ্যাপে অ্যালার্ম চালু করা যায় না। তাই প্রজেক্টে সম্পূর্ণ নেটিভ Android + Java সোর্স (/android-app/) এবং GitHub Actions অটো-APK বিল্ডার যুক্ত করা হয়েছে।'
                  : 'Web/PWA cannot run OS-level VPN app blockers, call screening (2x repeated caller emergency bypass), or closed-app exact alarms. This project includes a complete Capacitor + Java Android native bridge (/android-app/) and a GitHub Actions cloud APK workflow.'}
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="app-surface-alt rounded-2xl p-3 space-y-0.5">
              <p className="font-bold text-primary">FocusVpnService.java</p>
              <p className="text-muted">
                {lang === 'bn' ? 'নির্বাচিত অ্যাপগুলোতে আসল লোকাল VPN ব্লক' : 'Real OS-level local VPN sinkhole per package'}
              </p>
            </div>
            <div className="app-surface-alt rounded-2xl p-3 space-y-0.5">
              <p className="font-bold text-primary">StudyCallScreeningService.java</p>
              <p className="text-muted">
                {lang === 'bn' ? 'কল ব্লক + ৩ মিনিটে ২ বার কল করলে জরুরি রিং' : 'Blocks calls; allows 2x repeat within 3 min'}
              </p>
            </div>
            <div className="app-surface-alt rounded-2xl p-3 space-y-0.5">
              <p className="font-bold text-primary">AlarmReceiver.java</p>
              <p className="text-muted">
                {lang === 'bn' ? 'অ্যাপ বন্ধ থাকলেও ঠিক সময়ে অ্যালার্ম' : 'Exact closed-app AlarmManager wakeup'}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-secondary">
            {lang === 'bn'
              ? 'APK তৈরি করতে রিপোজিটরিটি GitHub-এ পুশ করে Actions → "Build Bongo Pathshala Android APK" রান করুন অথবা Android Studio-তে /android-app/BUILD_ANDROID_APK.md অনুসরণ করুন।'
              : 'To compile BongoPathshala-v1.0-debug.apk, push this repo to GitHub and run Actions → "Build Bongo Pathshala Android APK", or follow /android-app/BUILD_ANDROID_APK.md in Android Studio.'}
          </p>
        </div>
      )}
    </div>
  );
};
