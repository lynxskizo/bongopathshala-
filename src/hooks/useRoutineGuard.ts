import { useCallback, useEffect, useRef, useState } from 'react';
import { NavSection } from '../types';
import {
  computeDurationFromRange,
  computeEndTimeFromStartDuration,
  formatTime12h,
  getDateForWeekdayInCurrentWeek,
  normalizeHHMM,
  parseTimeToMinutes,
} from '../utils/banglaCalendar';

export type AlarmSoundPreset = 'chime' | 'bell' | 'school_bell' | 'serene' | 'pulse';

export const ALL_WEEKDAYS: number[] = [0, 1, 2, 3, 4, 5, 6];

export interface RoutineTask {
  id: string;
  title: string;
  time: string; // Start time HH:MM (24h)
  endTime: string; // End time HH:MM (24h)
  category: 'study' | 'prayer' | 'exercise' | 'break' | 'exam' | 'other';
  repeat: 'weekly';
  /** 0=Sun..6=Sat (always populated, weekday-only routine system) */
  daysOfWeek: number[];
  dateKey: string;
  alarmEnabled: boolean;
  sound: AlarmSoundPreset;
  durationMinutes: number;
  completedDates: string[];
  note?: string;
}

export function doesRoutineMatchDay(
  task: Pick<RoutineTask, 'dateKey'> & { daysOfWeek?: number[]; repeat?: 'daily' | 'weekly' | 'today' },
  date = new Date()
): boolean {
  if (task.repeat === 'today') return task.dateKey === getTodayKey(date);
  const days = task.daysOfWeek || [];
  if (task.repeat === 'daily' && days.length === 0) return true;
  return days.length === 0 || days.includes(date.getDay());
}

export function normalizeRoutineTask(
  raw: Partial<Omit<RoutineTask, 'repeat'>> & { repeat?: 'daily' | 'weekly' | 'today' },
  fallbackNow: Date = new Date()
): RoutineTask {
  const startTime = normalizeHHMM(raw.time || '07:00', '07:00');
  const validDays = Array.isArray(raw.daysOfWeek)
    ? Array.from(new Set(raw.daysOfWeek.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort(
        (a, b) => a - b
      )
    : [];

  let resolvedDays = validDays;
  if (resolvedDays.length === 0) {
    if (raw.repeat === 'today' && raw.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(raw.dateKey)) {
      const [y, m, d] = raw.dateKey.split('-').map(Number);
      resolvedDays = [new Date(y, (m || 1) - 1, d || 1).getDay()];
    } else {
      resolvedDays = [...ALL_WEEKDAYS];
    }
  }

  const hasValidEnd = typeof raw.endTime === 'string' && /^\d{1,2}:\d{2}$/.test(raw.endTime.trim());
  const rawDur = Math.max(5, Math.min(1439, Math.round(Number(raw.durationMinutes) || 45)));
  const endTime = hasValidEnd
    ? normalizeHHMM(raw.endTime!, computeEndTimeFromStartDuration(startTime, rawDur))
    : computeEndTimeFromStartDuration(startTime, rawDur);
  const durationMinutes = computeDurationFromRange(startTime, endTime);

  return {
    id: raw.id || `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: String(raw.title || 'Study Block').trim() || 'Study Block',
    time: startTime,
    endTime,
    category: raw.category || 'study',
    repeat: 'weekly',
    daysOfWeek: resolvedDays,
    dateKey: raw.dateKey || getTodayKey(fallbackNow),
    alarmEnabled: typeof raw.alarmEnabled === 'boolean' ? raw.alarmEnabled : true,
    sound: raw.sound || 'chime',
    durationMinutes,
    completedDates: Array.isArray(raw.completedDates) ? Array.from(new Set(raw.completedDates)) : [],
    note: raw.note,
  };
}

export type RoutineWindowStatus = 'completed' | 'live' | 'upcoming' | 'missed' | 'unscheduled';

export interface RoutineWindowInfo {
  status: RoutineWindowStatus;
  targetDateKey: string;
  nextWeekDateKey: string;
  isScheduledOnDay: boolean;
  canToggle: boolean;
  startsInMinutes: number;
  remainingMinutes: number;
  isOvernight: boolean;
}

export interface RoutineToggleResult {
  ok: boolean;
  status: RoutineWindowStatus;
  targetDateKey: string;
  task?: RoutineTask;
}

export function getRoutineTaskWindowStatus(
  task: Pick<RoutineTask, 'time' | 'endTime' | 'durationMinutes' | 'dateKey' | 'completedDates'> & {
    daysOfWeek?: number[];
    repeat?: 'daily' | 'weekly' | 'today';
  },
  viewDay: number,
  now: Date = new Date()
): RoutineWindowInfo {
  const clampedDay = Math.max(0, Math.min(6, Math.floor(viewDay)));
  const targetDate = getDateForWeekdayInCurrentWeek(clampedDay, now);
  const targetDateKey = getTodayKey(targetDate);
  const nextWeekDate = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate() + 7);
  const nextWeekDateKey = getTodayKey(nextWeekDate);

  const isScheduledOnDay = doesRoutineMatchDay(task, targetDate);
  const startHHMM = normalizeHHMM(task.time || '07:00', '07:00');
  const endHHMM =
    task.endTime && /^\d{1,2}:\d{2}$/.test(task.endTime.trim())
      ? normalizeHHMM(task.endTime, '08:00')
      : computeEndTimeFromStartDuration(startHHMM, task.durationMinutes || 45);
  const startMin = parseTimeToMinutes(startHHMM);
  const endMin = parseTimeToMinutes(endHHMM);
  const isOvernight = endMin <= startMin;
  const effectiveDuration = computeDurationFromRange(startHHMM, endHHMM);

  if (!isScheduledOnDay) {
    return {
      status: 'unscheduled',
      targetDateKey,
      nextWeekDateKey,
      isScheduledOnDay: false,
      canToggle: false,
      startsInMinutes: 0,
      remainingMinutes: 0,
      isOvernight,
    };
  }

  const completed = Array.isArray(task.completedDates) && task.completedDates.includes(targetDateKey);
  const todayDay = now.getDay();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (clampedDay < todayDay) {
    // Handle overnight task that started yesterday (viewDay) and is still live past midnight today
    if (isOvernight && clampedDay === todayDay - 1 && nowMin < endMin) {
      return {
        status: completed ? 'completed' : 'live',
        targetDateKey,
        nextWeekDateKey,
        isScheduledOnDay: true,
        canToggle: true,
        startsInMinutes: 0,
        remainingMinutes: Math.max(1, endMin - nowMin),
        isOvernight: true,
      };
    }
    return {
      status: completed ? 'completed' : 'missed',
      targetDateKey,
      nextWeekDateKey,
      isScheduledOnDay: true,
      canToggle: false,
      startsInMinutes: 0,
      remainingMinutes: 0,
      isOvernight,
    };
  }

  if (clampedDay > todayDay) {
    const startsInMinutes = Math.max(1, (clampedDay - todayDay) * 1440 + (startMin - nowMin));
    return {
      status: 'upcoming',
      targetDateKey,
      nextWeekDateKey,
      isScheduledOnDay: true,
      canToggle: false,
      startsInMinutes,
      remainingMinutes: 0,
      isOvernight,
    };
  }

  // clampedDay === todayDay: enforce exact start..end timeline!
  const effectiveEndMin = isOvernight ? startMin + effectiveDuration : endMin;

  if (nowMin < startMin) {
    return {
      status: completed ? 'completed' : 'upcoming',
      targetDateKey,
      nextWeekDateKey,
      isScheduledOnDay: true,
      canToggle: false,
      startsInMinutes: startMin - nowMin,
      remainingMinutes: 0,
      isOvernight,
    };
  }

  if (nowMin >= startMin && nowMin < effectiveEndMin) {
    return {
      status: completed ? 'completed' : 'live',
      targetDateKey,
      nextWeekDateKey,
      isScheduledOnDay: true,
      canToggle: true,
      startsInMinutes: 0,
      remainingMinutes: Math.max(1, effectiveEndMin - nowMin),
      isOvernight,
    };
  }

  // After end time: strictly locked for the rest of this week!
  return {
    status: completed ? 'completed' : 'missed',
    targetDateKey,
    nextWeekDateKey,
    isScheduledOnDay: true,
    canToggle: false,
    startsInMinutes: 0,
    remainingMinutes: 0,
    isOvernight,
  };
}

export interface DayUsageRecord {
  totalSeconds: number;
  sections: Record<string, number>;
}

export interface AppLimitConfig {
  closingTimeEnabled: boolean;
  closingTime: string;
  reopenTime: string;
  dailyLimitEnabled: boolean;
  dailyLimitMinutes: number;
  vibrationEnabled: boolean;
  soundEnabled: boolean;
  alarmVolume: number;
  defaultSound: AlarmSoundPreset;
}

export interface ActiveAlarm {
  taskId: string;
  title: string;
  time: string;
  endTime?: string;
  sound: AlarmSoundPreset;
  triggeredAt: number;
  isTest?: boolean;
}

const STORAGE_ROUTINES = 'bp_routine_tasks_v1';
const STORAGE_USAGE = 'bp_screen_time_v1';
const STORAGE_LIMITS = 'bp_app_limits_v1';
const STORAGE_OVERRIDE = 'bp_lock_override_until_v1';
const STORAGE_FIRED = 'bp_alarm_fired_keys_v1';

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowHHMM(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v) || 0);
  return h * 60 + m;
}

export function isWithinClosingWindow(nowHHMM: string, closingTime: string, reopenTime: string): boolean {
  const now = hhmmToMinutes(nowHHMM);
  const start = hhmmToMinutes(closingTime);
  const end = hhmmToMinutes(reopenTime);
  if (start === end) return false;
  if (start < end) return now >= start && now < end;
  return now >= start || now < end; // Overnight e.g. 22:30 -> 05:30
}

export function formatDuration(seconds: number, lang: 'bn' | 'en' = 'bn'): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const toBn = (n: number) =>
    lang === 'bn' ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(n);
  if (h > 0) return lang === 'bn' ? `${toBn(h)} ঘ ${toBn(m)} মি` : `${h}h ${m}m`;
  if (m > 0) return lang === 'bn' ? `${toBn(m)} মি ${toBn(s)} সে` : `${m}m ${s}s`;
  return lang === 'bn' ? `${toBn(s)} সে` : `${s}s`;
}

const DEFAULT_LIMITS: AppLimitConfig = {
  closingTimeEnabled: false,
  closingTime: '22:30',
  reopenTime: '05:30',
  dailyLimitEnabled: false,
  dailyLimitMinutes: 150,
  vibrationEnabled: true,
  soundEnabled: true,
  alarmVolume: 0.75,
  defaultSound: 'chime',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function scheduleHarmonicTone(
  ctx: AudioContext,
  freq: number,
  start: number,
  dur: number,
  peak: number,
  type: OscillatorType = 'sine',
  overtoneRatio = 2.0,
  overtoneGain = 0.25
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.005, peak), start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);

  if (overtoneGain > 0) {
    const ov = ctx.createOscillator();
    const og = ctx.createGain();
    ov.type = 'sine';
    ov.frequency.setValueAtTime(freq * overtoneRatio, start);
    og.gain.setValueAtTime(0.0001, start);
    og.gain.exponentialRampToValueAtTime(Math.max(0.003, peak * overtoneGain), start + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.65);
    ov.connect(og);
    og.connect(ctx.destination);
    ov.start(start);
    ov.stop(start + dur * 0.7);
  }
}

export function playToneBurst(ctx: AudioContext, preset: AlarmSoundPreset, volume: number): void {
  const now = ctx.currentTime;
  const peak = Math.max(0.08, Math.min(0.68, volume * 0.56));

  if (preset === 'school_bell') {
    // Classic loud double-strike brass school bell
    for (let i = 0; i < 8; i++) {
      const t = now + i * 0.11;
      scheduleHarmonicTone(ctx, 1046.5, t, 0.24, peak * 0.92, 'triangle', 2.756, 0.48);
      scheduleHarmonicTone(ctx, 1567.98, t, 0.16, peak * 0.4, 'sine', 3.01, 0.24);
    }
    return;
  }

  if (preset === 'bell') {
    // Authentic phone twin-bell alarm ringing burst
    for (let g = 0; g < 2; g++) {
      const base = now + g * 0.72;
      for (let i = 0; i < 4; i++) {
        scheduleHarmonicTone(ctx, i % 2 === 0 ? 1174.66 : 1567.98, base + i * 0.12, 0.22, peak * 0.9, 'triangle', 2.4, 0.35);
      }
    }
    return;
  }

  if (preset === 'serene') {
    // Warm rising wake-up piano/kalimba melody (iPhone-style soft morning alarm)
    [523.25, 659.25, 783.99, 987.77, 1046.5, 783.99].forEach((f, idx) => {
      scheduleHarmonicTone(ctx, f, now + idx * 0.2, 0.85, peak * 0.78, 'sine', 2.0, 0.2);
    });
    return;
  }

  if (preset === 'pulse') {
    // Standard Android digital clock beep-beep-beep-beep pattern
    [0, 0.16, 0.32, 0.86, 1.02, 1.18].forEach((offset) => {
      scheduleHarmonicTone(ctx, 880, now + offset, 0.11, peak * 0.95, 'square', 2.0, 0.1);
    });
    return;
  }

  // Default Morning Alarm Chime (bright rising marimba-style phone wake-up ring)
  [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, idx) => {
    scheduleHarmonicTone(ctx, f, now + idx * 0.18, 0.44, peak * 0.92, 'sine', 2.0, 0.28);
  });
}

export async function showSystemNotification(
  title: string,
  body: string,
  tag: string,
  options?: { requireInteraction?: boolean; withActions?: boolean }
): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const payload: NotificationOptions & { vibrate?: number[]; actions?: Array<{ action: string; title: string }> } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    requireInteraction: options?.requireInteraction ?? true,
    vibrate: [240, 120, 240, 120, 360],
  };
  if (options?.withActions) {
    payload.actions = [
      { action: 'open', title: 'খুলুন' },
      { action: 'dismiss', title: 'বন্ধ' },
    ];
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, payload);
        return true;
      }
    }
  } catch {
    // Fallback to window Notification below
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
      requireInteraction: options?.requireInteraction ?? true,
    });
    return true;
  } catch {
    return false;
  }
}

export function useRoutineGuard(activeSection: NavSection) {
  const [routines, setRoutines] = useState<RoutineTask[]>(() => {
    const raw = readJson<Array<Partial<RoutineTask> & { repeat?: 'daily' | 'weekly' | 'today' }>>(STORAGE_ROUTINES, []);
    return Array.isArray(raw) ? raw.map((item) => normalizeRoutineTask(item)).sort((a, b) => a.time.localeCompare(b.time)) : [];
  });
  const [usageByDay, setUsageByDay] = useState<Record<string, DayUsageRecord>>(() =>
    readJson<Record<string, DayUsageRecord>>(STORAGE_USAGE, {})
  );
  const [limits, setLimits] = useState<AppLimitConfig>(() => ({
    ...DEFAULT_LIMITS,
    ...readJson<Partial<AppLimitConfig>>(STORAGE_LIMITS, {}),
  }));
  const [overrideUntil, setOverrideUntil] = useState<number>(() => readJson<number>(STORAGE_OVERRIDE, 0));
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarm | null>(null);
  const [manualLockPreview, setManualLockPreview] = useState(false);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // Refs avoid unnecessary root re-renders every second (crucial for smooth 60fps on low-end devices)
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;

  const usageRef = useRef<Record<string, DayUsageRecord>>(usageByDay);
  const sessionSecRef = useRef(0);
  const routinesRef = useRef(routines);
  routinesRef.current = routines;
  const limitsRef = useRef(limits);
  limitsRef.current = limits;
  const overrideRef = useRef(overrideUntil);
  overrideRef.current = overrideUntil;

  const firedKeysRef = useRef<Set<string>>(new Set(readJson<string[]>(STORAGE_FIRED, [])));
  const snoozeMapRef = useRef<Map<string, number>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alarmLoopRef = useRef<number | null>(null);

  useEffect(() => {
    writeJson(STORAGE_ROUTINES, routines);
  }, [routines]);

  useEffect(() => {
    writeJson(STORAGE_LIMITS, limits);
  }, [limits]);

  useEffect(() => {
    writeJson(STORAGE_OVERRIDE, overrideUntil);
  }, [overrideUntil]);

  const ensureAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const stopAlarmSound = useCallback(() => {
    if (alarmLoopRef.current !== null) {
      window.clearInterval(alarmLoopRef.current);
      alarmLoopRef.current = null;
    }
    try {
      navigator.vibrate?.(0);
    } catch {
      // ignore
    }
  }, []);

  const triggerAlarm = useCallback(
    (alarm: ActiveAlarm) => {
      setActiveAlarm(alarm);
      const cfg = limitsRef.current;
      if (cfg.vibrationEnabled) {
        try {
          navigator.vibrate?.([300, 140, 300, 140, 500]);
        } catch {
          // ignore
        }
      }
      if (cfg.soundEnabled) {
        const ctx = ensureAudioContext();
        if (ctx) playToneBurst(ctx, alarm.sound, cfg.alarmVolume);
        if (alarmLoopRef.current !== null) window.clearInterval(alarmLoopRef.current);
        alarmLoopRef.current = window.setInterval(() => {
          const c = ensureAudioContext();
          if (c) playToneBurst(c, alarm.sound, limitsRef.current.alarmVolume);
          if (limitsRef.current.vibrationEnabled) {
            try {
              navigator.vibrate?.([400, 160, 400, 160, 500]);
            } catch {
              // ignore
            }
          }
        }, 2100);
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && !alarm.isTest) {
        void showSystemNotification(
          alarm.title,
          `⏰ ${formatTime12h(alarm.time, 'bn', true)} — বঙ্গ পাঠশালা`,
          alarm.taskId,
          { requireInteraction: true, withActions: true }
        );
      }
    },
    [ensureAudioContext]
  );

  useEffect(() => {
    return () => {
      stopAlarmSound();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopAlarmSound]);

  // Lightweight 1-second ref tick; syncs React UI only every 5s (or 1s on routine page) to eliminate lag!
  useEffect(() => {
    let flushCounter = 0;

    const persistUsage = () => {
      const all = usageRef.current;
      const keys = Object.keys(all).sort().slice(-14);
      const trimmed: Record<string, DayUsageRecord> = {};
      for (const k of keys) trimmed[k] = all[k];
      writeJson(STORAGE_USAGE, trimmed);
    };

    const tick = () => {
      const now = new Date();
      const todayKey = getTodayKey(now);
      const hhmm = getNowHHMM(now);
      const nowMs = now.getTime();

      if (!document.hidden) {
        sessionSecRef.current += 1;
        const cur = usageRef.current[todayKey] || { totalSeconds: 0, sections: {} };
        const secKey = activeSectionRef.current;
        usageRef.current = {
          ...usageRef.current,
          [todayKey]: {
            totalSeconds: cur.totalSeconds + 1,
            sections: {
              ...cur.sections,
              [secKey]: (cur.sections[secKey] || 0) + 1,
            },
          },
        };
      }

      flushCounter += 1;
      const shouldFlushUI = flushCounter >= 5 || activeSectionRef.current === 'routine';
      if (shouldFlushUI) {
        setNowClock(now);
        setSessionSeconds(sessionSecRef.current);
        setUsageByDay({ ...usageRef.current });
      }
      if (flushCounter >= 5) {
        flushCounter = 0;
        persistUsage();
      }

      // Check limit boundary immediately (even between UI flushes)
      const cfg = limitsRef.current;
      const todaySec = usageRef.current[todayKey]?.totalSeconds || 0;
      const hitDaily = cfg.dailyLimitEnabled && todaySec >= cfg.dailyLimitMinutes * 60;
      const hitClose = cfg.closingTimeEnabled && isWithinClosingWindow(hhmm, cfg.closingTime, cfg.reopenTime);
      if ((hitDaily || hitClose) && nowMs >= overrideRef.current && !shouldFlushUI) {
        setNowClock(now);
        setUsageByDay({ ...usageRef.current });
      }

      // Check snoozed alarms
      for (const [taskId, targetMs] of snoozeMapRef.current.entries()) {
        if (nowMs >= targetMs) {
          snoozeMapRef.current.delete(taskId);
          const task = routinesRef.current.find((r) => r.id === taskId);
          if (task) {
            triggerAlarm({
              taskId: task.id,
              title: task.title,
              time: hhmm,
              endTime: task.endTime,
              sound: task.sound,
              triggeredAt: nowMs,
            });
            return;
          }
        }
      }

      // Check exact HH:MM scheduled alarms
      for (const task of routinesRef.current) {
        if (!task.alarmEnabled) continue;
        if (task.completedDates.includes(todayKey)) continue;
        if (!doesRoutineMatchDay(task, now)) continue;
        if (task.time !== hhmm) continue;

        const firedKey = `${task.id}@${todayKey}@${hhmm}`;
        if (firedKeysRef.current.has(firedKey)) continue;
        firedKeysRef.current.add(firedKey);
        writeJson(STORAGE_FIRED, Array.from(firedKeysRef.current).slice(-60));

        triggerAlarm({
          taskId: task.id,
          title: task.title,
          time: task.time,
          endTime: task.endTime,
          sound: task.sound,
          triggeredAt: nowMs,
        });
        break;
      }
    };

    const id = window.setInterval(tick, 1000);
    const onUnload = () => persistUsage();
    const onVis = () => {
      if (document.hidden) persistUsage();
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('visibilitychange', onVis);
      persistUsage();
    };
  }, [triggerAlarm]);

  const dismissAlarm = useCallback(() => {
    stopAlarmSound();
    setActiveAlarm(null);
  }, [stopAlarmSound]);

  const snoozeAlarm = useCallback(
    (minutes = 5) => {
      if (activeAlarm && !activeAlarm.isTest) {
        snoozeMapRef.current.set(activeAlarm.taskId, Date.now() + minutes * 60_000);
      }
      stopAlarmSound();
      setActiveAlarm(null);
    },
    [activeAlarm, stopAlarmSound]
  );

  const testAlarm = useCallback(
    (sound?: AlarmSoundPreset, title?: string) => {
      ensureAudioContext();
      triggerAlarm({
        taskId: 'test-alarm',
        title: title || 'Test Alarm — বঙ্গ পাঠশালা',
        time: getNowHHMM(),
        sound: sound || limitsRef.current.defaultSound,
        triggeredAt: Date.now(),
        isTest: true,
      });
    },
    [ensureAudioContext, triggerAlarm]
  );

  const previewSound = useCallback(
    (sound: AlarmSoundPreset, volume?: number) => {
      const ctx = ensureAudioContext();
      if (ctx) {
        playToneBurst(ctx, sound, volume ?? limitsRef.current.alarmVolume);
      }
      if (limitsRef.current.vibrationEnabled) {
        try {
          navigator.vibrate?.([120, 60, 120]);
        } catch {
          // ignore
        }
      }
    },
    [ensureAudioContext]
  );

  const addRoutine = useCallback(
    (
      task: Omit<RoutineTask, 'id' | 'dateKey' | 'completedDates' | 'endTime' | 'repeat' | 'daysOfWeek' | 'durationMinutes'> & {
        endTime?: string;
        durationMinutes?: number;
        repeat?: 'daily' | 'weekly' | 'today';
        daysOfWeek?: number[];
      }
    ) => {
      const entry = normalizeRoutineTask({
        ...task,
        id: `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dateKey: getTodayKey(),
        completedDates: [],
      });
      setRoutines((prev) => [...prev, entry].sort((a, b) => a.time.localeCompare(b.time)));
      return entry;
    },
    []
  );

  const addRoutinesBatch = useCallback(
    (
      tasks: Array<
        Omit<RoutineTask, 'id' | 'dateKey' | 'completedDates' | 'endTime' | 'repeat' | 'daysOfWeek' | 'durationMinutes'> & {
          endTime?: string;
          durationMinutes?: number;
          repeat?: 'daily' | 'weekly' | 'today';
          daysOfWeek?: number[];
        }
      >
    ) => {
      const nowKey = getTodayKey();
      const stamp = Date.now();
      const entries: RoutineTask[] = tasks.map((t, idx) =>
        normalizeRoutineTask({
          ...t,
          id: `rt_${stamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          dateKey: nowKey,
          completedDates: [],
        })
      );
      setRoutines((prev) => [...prev, ...entries].sort((a, b) => a.time.localeCompare(b.time)));
      return entries;
    },
    []
  );

  const replaceWeeklyRoutines = useCallback(
    (
      tasks: Array<
        Omit<RoutineTask, 'id' | 'dateKey' | 'completedDates' | 'endTime' | 'repeat' | 'daysOfWeek' | 'durationMinutes'> & {
          endTime?: string;
          durationMinutes?: number;
          repeat?: 'daily' | 'weekly' | 'today';
          daysOfWeek?: number[];
        }
      >
    ) => {
      const nowKey = getTodayKey();
      const stamp = Date.now();
      const entries: RoutineTask[] = tasks.map((t, idx) =>
        normalizeRoutineTask({
          ...t,
          id: `rt_${stamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          dateKey: nowKey,
          completedDates: [],
        })
      );
      setRoutines(entries.sort((a, b) => a.time.localeCompare(b.time)));
      snoozeMapRef.current.clear();
      setActiveAlarm(null);
      return entries;
    },
    []
  );

  const updateRoutine = useCallback((id: string, patch: Partial<Omit<RoutineTask, 'id'>>) => {
    setRoutines((prev) =>
      prev
        .map((r) => {
          if (r.id !== id) return r;
          const merged = { ...r, ...patch };
          // Keep durationMinutes synced when start/end time changes, or recompute endTime if only duration changed
          if ((patch.time || patch.endTime) && patch.durationMinutes === undefined) {
            merged.durationMinutes = computeDurationFromRange(merged.time, merged.endTime);
          } else if (patch.durationMinutes !== undefined && patch.endTime === undefined) {
            merged.endTime = computeEndTimeFromStartDuration(merged.time, patch.durationMinutes);
          }
          return normalizeRoutineTask(merged);
        })
        .sort((a, b) => a.time.localeCompare(b.time))
    );
  }, []);

  const deleteRoutine = useCallback((id: string) => {
    setRoutines((prev) => prev.filter((r) => r.id !== id));
    snoozeMapRef.current.delete(id);
  }, []);

  const clearRoutines = useCallback(
    (scope: 'all' | 'daily' | 'weekly' | 'today' | number = 'all'): number => {
      const currentList = routinesRef.current;
      if (scope === 'all' || scope === 'weekly' || scope === 'daily') {
        const removed = currentList.length;
        snoozeMapRef.current.clear();
        setActiveAlarm(null);
        setRoutines([]);
        return removed;
      }
      if (typeof scope === 'number' && scope >= 0 && scope <= 6) {
        let removed = 0;
        const nextList: RoutineTask[] = [];
        for (const r of currentList) {
          if (!r.daysOfWeek.includes(scope)) {
            nextList.push(r);
            continue;
          }
          const remainingDays = r.daysOfWeek.filter((d) => d !== scope);
          removed += 1;
          if (remainingDays.length > 0) {
            nextList.push({ ...r, daysOfWeek: remainingDays });
          } else {
            snoozeMapRef.current.delete(r.id);
          }
        }
        setRoutines(nextList);
        if (removed > 0) setActiveAlarm(null);
        return removed;
      }
      return 0;
    },
    []
  );

  const toggleRoutineDone = useCallback(
    (id: string, targetDay?: number, nowDate: Date = new Date()): RoutineToggleResult => {
      const checkDay = typeof targetDay === 'number' && targetDay >= 0 && targetDay <= 6 ? targetDay : nowDate.getDay();
      const targetTask = routinesRef.current.find((r) => r.id === id);
      if (!targetTask) {
        return {
          ok: false,
          status: 'unscheduled',
          targetDateKey: getTodayKey(getDateForWeekdayInCurrentWeek(checkDay, nowDate)),
        };
      }
      const win = getRoutineTaskWindowStatus(targetTask, checkDay, nowDate);
      if (!win.canToggle) {
        return {
          ok: false,
          status: win.status,
          targetDateKey: win.targetDateKey,
          task: targetTask,
        };
      }

      const wasDone = targetTask.completedDates.includes(win.targetDateKey);
      const nextStatus: RoutineWindowStatus = wasDone ? 'live' : 'completed';
      let updatedTask: RoutineTask | undefined;

      setRoutines((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          const nextCompleted = wasDone
            ? r.completedDates.filter((d) => d !== win.targetDateKey)
            : [...r.completedDates, win.targetDateKey];
          updatedTask = { ...r, completedDates: nextCompleted };
          return updatedTask;
        })
      );

      return {
        ok: true,
        status: nextStatus,
        targetDateKey: win.targetDateKey,
        task: updatedTask || targetTask,
      };
    },
    []
  );

  const updateLimits = useCallback((patch: Partial<AppLimitConfig>) => {
    setLimits((prev) => ({ ...prev, ...patch }));
  }, []);

  const grantTemporaryUnlock = useCallback((minutes = 10) => {
    setManualLockPreview(false);
    setOverrideUntil(Date.now() + minutes * 60_000);
  }, []);

  const clearTodayScreenTime = useCallback(() => {
    const todayKey = getTodayKey();
    const next = { ...usageRef.current, [todayKey]: { totalSeconds: 0, sections: {} } };
    usageRef.current = next;
    sessionSecRef.current = 0;
    writeJson(STORAGE_USAGE, next);
    setUsageByDay(next);
    setSessionSeconds(0);
  }, []);

  const todayKey = getTodayKey(nowClock);
  const nowHHMM = getNowHHMM(nowClock);
  const todayUsage = usageByDay[todayKey] || { totalSeconds: 0, sections: {} };

  const inClosingWindow =
    limits.closingTimeEnabled && isWithinClosingWindow(nowHHMM, limits.closingTime, limits.reopenTime);
  const reachedDailyLimit =
    limits.dailyLimitEnabled && todayUsage.totalSeconds >= limits.dailyLimitMinutes * 60;
  const isOverrideActive = Date.now() < overrideUntil;

  const lockReason: 'closing' | 'daily_limit' | 'preview' | null = manualLockPreview
    ? 'preview'
    : !isOverrideActive && inClosingWindow
    ? 'closing'
    : !isOverrideActive && reachedDailyLimit
    ? 'daily_limit'
    : null;

  return {
    routines,
    nowClock,
    todayKey,
    nowHHMM,
    todayUsage,
    usageByDay,
    sessionSeconds,
    limits,
    activeAlarm,
    lockReason,
    overrideUntil,
    addRoutine,
    addRoutinesBatch,
    replaceWeeklyRoutines,
    replaceDailyRoutines: replaceWeeklyRoutines,
    updateRoutine,
    deleteRoutine,
    clearRoutines,
    toggleRoutineDone,
    updateLimits,
    dismissAlarm,
    snoozeAlarm,
    testAlarm,
    previewSound,
    grantTemporaryUnlock,
    setManualLockPreview,
    clearTodayScreenTime,
    ensureAudioContext,
  };
}

export type RoutineGuardState = ReturnType<typeof useRoutineGuard>;
