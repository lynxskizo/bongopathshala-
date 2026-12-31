import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  Trash2,
  Vibrate,
  Volume2,
  VolumeX,
  AlarmClock,
} from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { NavSection, NotificationItem } from '../../types';
import {
  AlarmSoundPreset,
  RoutineGuardState,
  showSystemNotification,
} from '../../hooks/useRoutineGuard';
import { isRealtimeAlertsEnabled, setRealtimeAlertsEnabled } from '../../hooks/useRealtimeNotifications';

interface Props {
  guard?: RoutineGuardState;
  onNavigate?: (section: NavSection) => void;
}

const SOUND_PRESETS: Array<{ id: AlarmSoundPreset; bn: string; en: string; descBn: string; descEn: string }> = [
  { id: 'chime', bn: 'সফট চাইম', en: 'Soft Chime', descBn: 'মৃদু ও পরিষ্কার টিউন', descEn: 'Clean gentle chime' },
  { id: 'bell', bn: 'ডেস্ক বেল', en: 'Desk Bell', descBn: 'বাস্তবিক রেজোন্যান্ট ঘন্টা', descEn: 'Resonant brass desk bell' },
  { id: 'school_bell', bn: 'স্কুল বেল', en: 'School Bell', descBn: 'ক্লাসিক পরীক্ষার ঘণ্টা', descEn: 'Classic exam school bell' },
  { id: 'serene', bn: 'পিসফুল টোন', en: 'Serene Wind', descBn: 'শান্ত পেন্টাটোনিক সুর', descEn: 'Calm pentatonic tone' },
  { id: 'pulse', bn: 'ফোকাস পালস', en: 'Focus Pulse', descBn: 'সতর্ক স্টাডি রিমাইন্ডার', descEn: 'Crisp study alert' },
];

export const NotificationsView: React.FC<Props> = ({ guard, onNavigate }) => {
  const { lang, t, user, showToast } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [permState, setPermState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [liveEduAlerts, setLiveEduAlerts] = useState<boolean>(() => isRealtimeAlertsEnabled());

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'notifications'), where('ownerId', '==', uid), limit(40))
        );
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'notifications', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [uid, lang, showToast]);

  const unreadCount = items.filter((i) => !i.read).length;

  const markRead = async (n: NotificationItem) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'notifications', n.id), { read: true });
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `notifications/${n.id}`, lang), 'error');
    }
  };

  const markAllRead = async () => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    const unread = items.filter((x) => !x.read);
    if (unread.length === 0) return;
    setMarkingAll(true);
    try {
      await Promise.all(unread.map((n) => updateDoc(doc(db, 'notifications', n.id), { read: true })));
      setItems((prev) => prev.map((x) => ({ ...x, read: true })));
      showToast(lang === 'bn' ? 'সব বিজ্ঞপ্তি পঠিত চিহ্নিত হয়েছে।' : 'All notifications marked read.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, 'notifications', lang), 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  const remove = async (id: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'notifications', id));
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `notifications/${id}`, lang), 'error');
    }
  };

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') {
      showToast(lang === 'bn' ? 'এই ব্রাউজারে নোটিফিকেশন সাপোর্ট নেই।' : 'Notifications not supported in this browser.', 'info');
      return;
    }
    const res = await Notification.requestPermission();
    setPermState(res);
    if (res === 'granted') {
      void showSystemNotification(
        lang === 'bn' ? 'বঙ্গ পাঠশালা' : 'Bongo Pathshala',
        lang === 'bn' ? 'অ্যালার্ট ও রিমাইন্ডার সিস্টেম সফলভাবে চালু হয়েছে!' : 'Real-time alerts and reminders are now active!',
        'bp-perm-ok',
        { requireInteraction: false }
      );
    }
    showToast(
      res === 'granted'
        ? lang === 'bn' ? 'ব্রাউজার বিজ্ঞপ্তি চালু হয়েছে।' : 'Browser notifications enabled.'
        : lang === 'bn' ? 'বিজ্ঞপ্তির অনুমতি দেওয়া হয়নি।' : 'Notification permission not granted.',
      res === 'granted' ? 'success' : 'info'
    );
  };

  const handleTestNotification = async () => {
    setSendingTest(true);
    try {
      if (guard) {
        guard.previewSound(guard.limits.defaultSound, guard.limits.alarmVolume);
      }
      if (permState === 'granted') {
        const sent = await showSystemNotification(
          lang === 'bn' ? 'বঙ্গ পাঠশালা — পড়ার সময়!' : 'Bongo Pathshala — Study Reminder',
          lang === 'bn'
            ? 'এটি একটি রিয়েল সিস্টেম নোটিফিকেশন টেস্ট। রুটিন ও পরীক্ষার সময় ঠিক এভাবেই অ্যালার্ট আসবে।'
            : 'This is a realistic system notification preview for your routine and exams.',
          `bp-test-${Date.now()}`,
          { requireInteraction: false, withActions: true }
        );
        showToast(
          sent
            ? lang === 'bn' ? 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে।' : 'Test notification sent.'
            : lang === 'bn' ? 'সাউন্ড চলেছে, কিন্তু সিস্টেম নোটিফিকেশন ব্লকড।' : 'Sound played, but system notification was blocked.',
          sent ? 'success' : 'info'
        );
      } else {
        showToast(
          lang === 'bn' ? 'সাউন্ড টেস্ট হয়েছে। ব্যাকগ্রাউন্ড অ্যালার্টের জন্য অনুমতি চালু করুন।' : 'Sound tested. Enable permission for system banners.',
          'info'
        );
      }
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-5 animate-page-in max-w-3xl">
      <div className="glass-notification rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-primary">
            {lang === 'bn' ? 'বিজ্ঞপ্তি ও অ্যালার্ম কেন্দ্র' : 'Notifications & Alarms'}
          </h1>
          <p className="text-xs text-secondary mt-0.5">
            {lang === 'bn'
              ? 'বাস্তবিক সাউন্ড অ্যালার্ম, ভাইব্রেশন ও ব্রাউজার রিমাইন্ডার নিয়ন্ত্রণ করুন।'
              : 'Manage realistic sound alarms, vibration, and OS reminders.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={() => void markAllRead()}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সব পঠিত' : 'Mark All Read'}</span>
            </button>
          )}
          {permState !== 'granted' && permState !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void requestPushPermission()}
              className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'অ্যালার্ট চালু' : 'Enable Alerts'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-time Background Edu News & Exam Alerts Toggle */}
      <section className="app-surface rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-primary">
            {lang === 'bn' ? 'রিয়েল-টাইম শিক্ষা নিউজ ও পরীক্ষার অ্যালার্ট' : 'Real-Time Edu News & Exam Alerts'}
          </h2>
          <p className="text-[11px] text-secondary mt-0.5 leading-relaxed">
            {lang === 'bn'
              ? 'ব্যাকগ্রাউন্ডে বা অন্য ট্যাবে থাকলেও নতুন SSC/HSC/ভর্তি/BCS আপডেট, স্পেশাল ডে ও পড়ার রিমাইন্ডার নোটিফিকেশন পাবেন।'
              : 'Get live SSC/HSC/Admission/BCS news, exam countdowns, and study nudges even when the tab is in the background.'}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const next = !liveEduAlerts;
            setLiveEduAlerts(next);
            setRealtimeAlertsEnabled(next);
            if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
              const res = await Notification.requestPermission();
              setPermState(res);
            }
            showToast(
              next
                ? lang === 'bn' ? 'রিয়েল-টাইম অ্যালার্ট চালু হয়েছে!' : 'Real-time alerts enabled!'
                : lang === 'bn' ? 'রিয়েল-টাইম অ্যালার্ট বন্ধ করা হয়েছে।' : 'Real-time alerts paused.',
              next ? 'success' : 'info'
            );
          }}
          className={`px-4 py-2 rounded-2xl text-xs font-bold cursor-pointer shrink-0 ${
            liveEduAlerts ? 'btn-primary' : 'btn-secondary'
          }`}
        >
          {liveEduAlerts ? (lang === 'bn' ? 'চালু আছে' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}
        </button>
      </section>

      {/* Realistic Alarm & Notification Studio */}
      {guard && (
        <section className="app-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl app-surface-soft flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-primary">
                  {lang === 'bn' ? 'অ্যালার্ম সাউন্ড ও নোটিফিকেশন স্টুডিও' : 'Alarm Sound & Alert Studio'}
                </h2>
                <p className="text-[11px] text-muted">
                  {permState === 'granted'
                    ? lang === 'bn' ? 'সিস্টেম নোটিফিকেশন চালু আছে' : 'System notifications granted'
                    : permState === 'denied'
                    ? lang === 'bn' ? 'ব্রাউজার সেটিংস থেকে নোটিফিকেশন ব্লক করা আছে' : 'Blocked in browser settings'
                    : lang === 'bn' ? 'নোটিফিকেশন অনুমতি এখনো নেওয়া হয়নি' : 'Permission not requested yet'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sendingTest}
                onClick={() => void handleTestNotification()}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'টেস্ট নোটিফিকেশন' : 'Test Alert'}</span>
              </button>
              <button
                type="button"
                onClick={() => guard.testAlarm(guard.limits.defaultSound, lang === 'bn' ? 'টেস্ট অ্যালার্ম — পড়ার সময়!' : 'Test Alarm — Study Time!')}
                className="btn-primary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer"
              >
                <AlarmClock className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'টেস্ট অ্যালার্ম' : 'Ring Alarm'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {SOUND_PRESETS.map((preset) => {
              const active = guard.limits.defaultSound === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    guard.updateLimits({ defaultSound: preset.id });
                    guard.previewSound(preset.id);
                  }}
                  className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                    active
                      ? 'app-surface-strong border-[var(--color-border-strong)] shadow-sm'
                      : 'app-surface-soft border-transparent hover:border-[var(--color-border-soft)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-primary">
                      {lang === 'bn' ? preset.bn : preset.en}
                    </span>
                    <Volume2 className={`w-3.5 h-3.5 ${active ? 'text-primary' : 'text-muted'}`} />
                  </div>
                  <p className="text-[11px] text-muted mt-0.5">
                    {lang === 'bn' ? preset.descBn : preset.descEn}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label className="app-surface-soft rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-primary">
                {guard.limits.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted" />}
                {lang === 'bn' ? 'অ্যালার্ম সাউন্ড' : 'Alarm Sound'}
              </span>
              <input
                type="checkbox"
                checked={guard.limits.soundEnabled}
                onChange={(e) => guard.updateLimits({ soundEnabled: e.target.checked })}
                className="accent-current w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="app-surface-soft rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-primary">
                <Vibrate className="w-4 h-4" />
                {lang === 'bn' ? 'ভাইব্রেশন' : 'Vibration'}
              </span>
              <input
                type="checkbox"
                checked={guard.limits.vibrationEnabled}
                onChange={(e) => guard.updateLimits({ vibrationEnabled: e.target.checked })}
                className="accent-current w-4 h-4 cursor-pointer"
              />
            </label>
            <div className="app-surface-soft rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
              <span className="text-xs font-medium text-primary whitespace-nowrap">
                {lang === 'bn' ? 'ভলিউম' : 'Volume'}
              </span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={guard.limits.alarmVolume}
                onChange={(e) => guard.updateLimits({ alarmVolume: Number(e.target.value) })}
                className="w-full accent-current cursor-pointer"
              />
              <span className="text-[11px] font-mono text-muted w-8 text-right">
                {Math.round(guard.limits.alarmVolume * 100)}%
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-secondary leading-relaxed">
              {lang === 'bn'
                ? 'অ্যাপ বন্ধ থাকলেও ফোনে নিশ্চিত অ্যালার্ম পেতে রুটিন ও স্পেশাল ডে থেকে "ফোন ক্যালেন্ডারে যুক্ত (.ics)" বাটন ব্যবহার করুন।'
                : 'For guaranteed alarms when the app is completely closed, export your routine or exam dates to your phone calendar (.ics).'}
            </p>
            {onNavigate && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('routine')}
                  className="text-[11px] font-semibold text-primary underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  {lang === 'bn' ? 'রুটিন খুলুন' : 'Open Routine'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('special-days')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  <CalendarClock className="w-3 h-3" />
                  {lang === 'bn' ? 'বিশেষ দিন' : 'Special Days'}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <div className="space-y-2.5">
        {loading ? (
          <div className="app-surface rounded-2xl p-6 space-y-3">
            <div className="h-14 rounded-xl skeleton" />
            <div className="h-14 rounded-xl skeleton" />
          </div>
        ) : items.length === 0 ? (
          <div className="app-surface rounded-3xl p-10 text-center text-sm text-muted">
            {lang === 'bn' ? 'কোনো নতুন বিজ্ঞপ্তি নেই।' : 'No notifications right now.'}
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl p-4 flex items-start justify-between gap-4 content-auto ${
                n.read ? 'app-surface opacity-80' : 'glass-notification'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className={`text-sm ${n.read ? 'text-secondary font-medium' : 'font-bold text-primary'}`}>
                  {lang === 'bn' ? n.titleBn : n.titleEn}
                </p>
                <p className="text-xs text-muted leading-relaxed">
                  {lang === 'bn' ? n.bodyBn : n.bodyEn}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void markRead(n)}
                    className="btn-primary p-2 rounded-xl cursor-pointer"
                    aria-label="Mark read"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void remove(n.id)}
                  className="btn-secondary p-2 rounded-xl cursor-pointer"
                  aria-label="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
