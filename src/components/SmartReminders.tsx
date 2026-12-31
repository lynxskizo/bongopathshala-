import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  ClipboardList,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatNum } from '../localization/translations';
import { NavSection } from '../types';
import { getCountdown, SpecialDayItem } from '../features/special-days/SpecialDaysView';
import { SyllabusSubject } from '../features/syllabus/SyllabusView';
import { getNowHHMM, getTodayKey, RoutineTask } from '../hooks/useRoutineGuard';

export const REMINDER_WINDOW_MS = 6 * 60 * 60 * 1000; // 6 hours
export const REMINDERS_STORAGE_KEY = 'bp_reminders_state_v1';

export interface ReminderPersistedState {
  windowStartedAt: number;
  dismissedIds: string[];
  hiddenForWindow: boolean;
}

export function loadReminderState(nowMs = Date.now()): ReminderPersistedState {
  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return { windowStartedAt: nowMs, dismissedIds: [], hiddenForWindow: false };
    const parsed = JSON.parse(raw) as Partial<ReminderPersistedState>;
    if (!parsed.windowStartedAt || nowMs - parsed.windowStartedAt >= REMINDER_WINDOW_MS) {
      return { windowStartedAt: nowMs, dismissedIds: [], hiddenForWindow: false };
    }
    return {
      windowStartedAt: parsed.windowStartedAt,
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
      hiddenForWindow: Boolean(parsed.hiddenForWindow),
    };
  } catch {
    return { windowStartedAt: nowMs, dismissedIds: [], hiddenForWindow: false };
  }
}

function saveReminderState(state: ReminderPersistedState): void {
  try {
    localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

interface ReminderCard {
  id: string;
  target: NavSection;
  icon: React.ElementType;
  accent: string;
  title: string;
  body: string;
  cta: string;
}

interface Props {
  dueCardsCount: number;
  onNavigate: (section: NavSection) => void;
}

function readLocalArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const SmartReminders: React.FC<Props> = ({ dueCardsCount, onNavigate }) => {
  const { lang, profile, user } = useApp();
  const [state, setState] = useState<ReminderPersistedState>(() => loadReminderState());
  const [leavingId, setLeavingId] = useState<string | null>(null);

  const firstName = useMemo(() => {
    const raw = (profile?.fullName || user?.displayName || '').trim();
    if (!raw) return lang === 'bn' ? 'বন্ধু' : 'friend';
    return raw.split(/\s+/)[0];
  }, [profile?.fullName, user?.displayName, lang]);

  const cards = useMemo<ReminderCard[]>(() => {
    const out: ReminderCard[] = [];

    // 1. Flashcards check
    if (dueCardsCount > 0) {
      out.push({
        id: 'flashcards-due',
        target: 'flashcards',
        icon: Layers,
        accent: '#7c3aed',
        title:
          lang === 'bn'
            ? `হেই ${firstName}, তুমি কি আজকে ফ্ল্যাশকার্ড প্র্যাকটিস করেছ?`
            : `Hey ${firstName}, have you practiced flashcards today?`,
        body:
          lang === 'bn'
            ? `তোমার ${formatNum(dueCardsCount, lang)}টি কার্ড রিভিশনের জন্য অপেক্ষা করছে। মাত্র ৫ মিনিটেই ঝালিয়ে নাও!`
            : `You have ${dueCardsCount} card${dueCardsCount > 1 ? 's' : ''} due for review. Quick 5-minute sprint?`,
        cta: lang === 'bn' ? 'এখনই প্র্যাকটিস' : 'Practice Now',
      });
    } else {
      out.push({
        id: 'flashcards-gentle',
        target: 'flashcards',
        icon: Layers,
        accent: '#7c3aed',
        title:
          lang === 'bn'
            ? `হেই ${firstName}, আজকে কি নতুন কিছু ফ্ল্যাশকার্ডে সেভ করবে?`
            : `Hey ${firstName}, ready for a quick flashcard warm-up?`,
        body:
          lang === 'bn'
            ? 'কঠিন সূত্র বা সংজ্ঞাগুলো কার্ডে রেখে দিলে পরীক্ষার আগে মনে রাখা সহজ হয়।'
            : 'Keep tricky formulas in flashcards for effortless revision.',
        cta: lang === 'bn' ? 'ফ্ল্যাশকার্ড খুলুন' : 'Open Flashcards',
      });
    }

    // 2. Nearest Special Day countdown
    const specialDays = readLocalArray<SpecialDayItem>('bp_special_days_v1')
      .map((item) => ({ item, cd: getCountdown(item.date, item.time) }))
      .filter((x) => !x.cd.isPast)
      .sort((a, b) => a.cd.diffMs - b.cd.diffMs);

    if (specialDays.length > 0) {
      const next = specialDays[0];
      out.push({
        id: `exam-${next.item.id}`,
        target: 'special-days',
        icon: CalendarClock,
        accent: '#dc2626',
        title:
          lang === 'bn'
            ? `${next.item.title} — আর ${formatNum(next.cd.days, lang)} দিন বাকি!`
            : `${next.item.title} in ${next.cd.days} day${next.cd.days === 1 ? '' : 's'}!`,
        body:
          lang === 'bn'
            ? 'তোমার প্রস্তুতি ও সিলেবাসের অগ্রগতি একবার দেখে নাও।'
            : 'Check your countdown and plan your revision blocks.',
        cta: lang === 'bn' ? 'কাউন্টডাউন দেখো' : 'View Countdown',
      });
    }

    // 3. Next Routine Block today
    const now = new Date();
    const nowHHMM = getNowHHMM(now);
    const todayKey = getTodayKey(now);
    const todayDay = now.getDay();
    const upcomingRoutine = readLocalArray<RoutineTask>('bp_routine_tasks_v1')
      .filter((r) => {
        const days = Array.isArray(r.daysOfWeek) ? r.daysOfWeek : [];
        const matches = days.length === 0 || days.includes(todayDay);
        return matches && !r.completedDates?.includes(todayKey) && r.time >= nowHHMM;
      })
      .sort((a, b) => a.time.localeCompare(b.time))[0];

    if (upcomingRoutine) {
      const timeLabel = upcomingRoutine.endTime ? `${upcomingRoutine.time}–${upcomingRoutine.endTime}` : upcomingRoutine.time;
      out.push({
        id: `routine-${upcomingRoutine.id}`,
        target: 'routine',
        icon: AlarmClock,
        accent: '#0891b2',
        title:
          lang === 'bn'
            ? `পরবর্তী রুটিন: ${upcomingRoutine.title} (${timeLabel})`
            : `Up next: ${upcomingRoutine.title} (${timeLabel})`,
        body:
          lang === 'bn'
            ? `${formatNum(upcomingRoutine.durationMinutes, lang)} মিনিটের সেশন। নির্ধারিত সময়ের মধ্যেই সম্পন্ন চিহ্ন দিন।`
            : `${upcomingRoutine.durationMinutes}-minute block. Complete it during its active window.`,
        cta: lang === 'bn' ? 'রুটিন দেখো' : 'Open Routine',
      });
    }

    // 4. Syllabus Progress nudge
    const syllabus = readLocalArray<SyllabusSubject>('bp_syllabus_v1');
    let totalCh = 0;
    let doneCh = 0;
    for (const s of syllabus) {
      totalCh += s.chapters.length;
      doneCh += s.chapters.filter((c) => c.status === 'completed').length;
    }
    if (totalCh > 0 && doneCh < totalCh) {
      const pct = Math.round((doneCh / totalCh) * 100);
      out.push({
        id: 'syllabus-progress',
        target: 'syllabus',
        icon: BookOpenCheck,
        accent: '#16a34a',
        title:
          lang === 'bn'
            ? `${firstName}, তোমার সিলেবাস ${formatNum(pct, lang)}% সম্পন্ন!`
            : `${firstName}, your syllabus is ${pct}% complete!`,
        body:
          lang === 'bn'
            ? `আজ মাত্র ১টি অধ্যায় শেষ করলে অগ্রগতি আরও এগিয়ে যাবে (${formatNum(doneCh, lang)}/${formatNum(totalCh, lang)})।`
            : `Finish 1 more chapter today to push past ${doneCh}/${totalCh}!`,
        cta: lang === 'bn' ? 'সিলেবাস ট্র্যাক' : 'Track Syllabus',
      });
    }

    // 5. Daily Quiz / AI Tutor check
    out.push({
      id: 'quick-quiz-nudge',
      target: 'exams',
      icon: ClipboardList,
      accent: '#ea580c',
      title:
        lang === 'bn'
          ? `হেই ${firstName}, ৫ মিনিটের একটি স্পিড কুইজ দেবে?`
          : `Hey ${firstName}, up for a 5-minute speed quiz?`,
      body:
        lang === 'bn'
          ? 'তোমার ক্লাস ও বোর্ড অনুযায়ী এআই প্রশ্ন দিয়ে নিজেকে যাচাই করো।'
          : 'Test yourself with class-aware AI or board-style MCQs.',
      cta: lang === 'bn' ? 'কুইজ শুরু' : 'Start Quiz',
    });

    return out.filter((c) => !state.dismissedIds.includes(c.id)).slice(0, 3);
  }, [dueCardsCount, firstName, lang, state.dismissedIds]);

  const dismissOne = (id: string) => {
    setLeavingId(id);
    window.setTimeout(() => {
      setState((prev) => {
        const next: ReminderPersistedState = {
          ...prev,
          dismissedIds: [...prev.dismissedIds, id],
        };
        saveReminderState(next);
        return next;
      });
      setLeavingId(null);
    }, 220);
  };

  const hideAllFor6h = () => {
    const next: ReminderPersistedState = {
      windowStartedAt: Date.now(),
      dismissedIds: state.dismissedIds,
      hiddenForWindow: true,
    };
    saveReminderState(next);
    setState(next);
  };

  if (state.hiddenForWindow || cards.length === 0) return null;

  return (
    <section className="space-y-2.5 w-full min-w-0" aria-label={lang === 'bn' ? 'ঐচ্ছিক রিমাইন্ডার' : 'Optional Reminders'}>
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-secondary">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          <span>{lang === 'bn' ? 'আজকের রিমাইন্ডার (প্রতি ৬ ঘণ্টায় আপডেট)' : 'Optional Reminders (refreshes every 6h)'}</span>
        </div>
        <button
          type="button"
          onClick={hideAllFor6h}
          className="text-[11px] font-medium text-muted hover:text-primary cursor-pointer whitespace-nowrap"
        >
          {lang === 'bn' ? '৬ ঘণ্টার জন্য লুকাও' : 'Hide for 6h'}
        </button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map((card, idx) => {
          const Icon = card.icon;
          const isLeaving = leavingId === card.id;
          return (
            <div
              key={card.id}
              style={{ animationDelay: `${idx * 75}ms` }}
              className={`glass-notification rounded-3xl p-4 flex flex-col justify-between gap-3 relative ${
                isLeaving ? 'reminder-card-out' : 'reminder-card-in'
              }`}
            >
              <button
                type="button"
                onClick={() => dismissOne(card.id)}
                className="absolute top-3 right-3 p-1.5 rounded-xl text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label={lang === 'bn' ? 'রিমাইন্ডার বন্ধ করুন' : 'Dismiss reminder'}
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-start gap-3 pr-6">
                <div
                  className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm"
                  style={{ background: card.accent }}
                >
                  <Icon className="w-4 h-4" strokeWidth={2.2} />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs sm:text-[13px] font-bold text-primary leading-snug">{card.title}</p>
                  <p className="text-[11px] text-secondary leading-relaxed">{card.body}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(card.target)}
                className="self-start inline-flex items-center gap-1.5 text-[11px] font-bold text-primary hover:opacity-80 transition-opacity cursor-pointer"
              >
                <span>{card.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
