import { useEffect, useRef } from 'react';
import { api } from '../services/api';
import { showSystemNotification } from './useRoutineGuard';
import { UserProfile } from '../types';

const REALTIME_ALERTS_KEY = 'bp_realtime_alerts_v1';
const SEEN_NEWS_KEY = 'bp_last_notified_news_v1';
const SEEN_SPECIAL_KEY = 'bp_last_notified_special_v1';
const LAST_ACTIVE_KEY = 'bp_last_active_ts_v1';

export function isRealtimeAlertsEnabled(): boolean {
  try {
    const raw = localStorage.getItem(REALTIME_ALERTS_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setRealtimeAlertsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(REALTIME_ALERTS_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

function readJsonSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeJsonSet(key: string, set: Set<string>, cap = 60): void {
  try {
    const arr = Array.from(set).slice(-cap);
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Monitors live BD education news, upcoming exam/special days, and long inactivity nudges
 * using native browser/PWA Service Worker notifications so students stay updated even when
 * the tab is in the background.
 */
export function useRealtimeNotifications(
  lang: 'bn' | 'en',
  profile: UserProfile | null | undefined,
  enabled = true
) {
  const runningRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const checkSpecialDays = async () => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      if (!isRealtimeAlertsEnabled()) return;
      try {
        const raw = localStorage.getItem('bp_special_days_v1');
        if (!raw) return;
        const list = JSON.parse(raw) as Array<{ id?: string; title?: string; date?: string }>;
        if (!Array.isArray(list)) return;
        const seen = readJsonSet(SEEN_SPECIAL_KEY);
        const now = new Date();
        now.setHours(0, 0, 0, 0);

        for (const item of list) {
          if (!item?.id || !item?.title || !item?.date) continue;
          const target = new Date(`${item.date}T00:00:00`);
          if (Number.isNaN(target.getTime())) continue;
          const diffDays = Math.round((target.getTime() - now.getTime()) / 86_400_000);
          if (diffDays === 7 || diffDays === 1 || diffDays === 0) {
            const key = `${item.id}:${diffDays}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const body =
              diffDays === 0
                ? lang === 'bn'
                  ? `আজ "${item.title}"! আত্মবিশ্বাস নিয়ে প্রস্তুতি নাও।`
                  : `Today is "${item.title}"! Best of luck!`
                : diffDays === 1
                ? lang === 'bn'
                  ? `আগামীকাল "${item.title}"! দ্রুত রিভিশন সেরে নাও।`
                  : `"${item.title}" is tomorrow! Do a quick final revision.`
                : lang === 'bn'
                ? `আর ৭ দিন বাকি: "${item.title}"। রুটিন সাজিয়ে নাও।`
                : `7 days left until "${item.title}". Plan your revision now.`;

            await showSystemNotification(
              lang === 'bn' ? 'বঙ্গ পাঠশালা — পরীক্ষার কাউন্টডাউন' : 'Bongo Pathshala — Exam Countdown',
              body,
              `bp-special-${key}`,
              { requireInteraction: false }
            );
          }
        }
        writeJsonSet(SEEN_SPECIAL_KEY, seen, 80);
      } catch {
        // ignore invalid storage payload
      }
    };

    const checkLiveEduNews = async () => {
      if (runningRef.current) return;
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      if (!isRealtimeAlertsEnabled()) return;
      runningRef.current = true;
      try {
        const res = await api.getOfficialNotices('foryou', lang, false, {
          level: profile?.educationLevel,
          classId: profile?.classId,
          board: profile?.educationBoard,
          group: profile?.groupName,
          subjects: profile?.selectedSubjects,
        });
        const notices = res.notices || [];
        if (notices.length === 0) return;

        const seen = readJsonSet(SEEN_NEWS_KEY);
        const isFirstRun = seen.size === 0;
        if (isFirstRun) {
          // Seed existing items on first run so we don't spam the student with old headlines
          notices.slice(0, 25).forEach((n) => seen.add(n.id));
          writeJsonSet(SEEN_NEWS_KEY, seen, 80);
          return;
        }

        const fresh = notices.find((n) => !seen.has(n.id) && (n.isRelevant || n.isOfficialDomain));
        if (fresh) {
          seen.add(fresh.id);
          writeJsonSet(SEEN_NEWS_KEY, seen, 80);
          await showSystemNotification(
            lang === 'bn'
              ? `নতুন শিক্ষা আপডেট • ${fresh.authority}`
              : `New Edu Alert • ${fresh.authority}`,
            fresh.title,
            `bp-news-${fresh.id}`,
            { requireInteraction: false }
          );
        }
      } catch {
        // quiet background check failure
      } finally {
        runningRef.current = false;
      }
    };

    const checkComebackNudge = async () => {
      try {
        const prev = Number(localStorage.getItem(LAST_ACTIVE_KEY) || '0');
        const now = Date.now();
        localStorage.setItem(LAST_ACTIVE_KEY, String(now));
        if (
          prev > 0 &&
          now - prev > 6 * 60 * 60 * 1000 &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          isRealtimeAlertsEnabled()
        ) {
          await showSystemNotification(
            lang === 'bn' ? 'বঙ্গ পাঠশালা — পড়ার সময় হয়েছে!' : 'Bongo Pathshala — Study Time!',
            lang === 'bn'
              ? 'আজকের ফ্ল্যাশকার্ড রিভিশন ও ৩০ MCQ AI টেস্ট দিয়ে প্রস্তুতি ঝালাই করে নাও।'
              : 'Keep your streak alive with a quick flashcard review and 30 MCQ AI test.',
            `bp-nudge-${new Date().toDateString()}`,
            { requireInteraction: false }
          );
        }
      } catch {
        // ignore
      }
    };

    void checkComebackNudge();
    void checkSpecialDays();
    const initialTimer = window.setTimeout(() => void checkLiveEduNews(), 12_000);
    const intervalId = window.setInterval(() => {
      void checkLiveEduNews();
      void checkSpecialDays();
    }, 20 * 60 * 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkLiveEduNews();
      } else {
        try {
          localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, lang, profile?.educationLevel, profile?.classId, profile?.educationBoard, profile?.groupName, profile?.selectedSubjects]);
}
