import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../../contexts/AppContext';
import { ModalPortal } from '../../components/ModalPortal';
import {
  AlarmSoundPreset,
  ALL_WEEKDAYS,
  formatDuration,
  getRoutineTaskWindowStatus,
  getTodayKey,
  RoutineGuardState,
  RoutineTask,
} from '../../hooks/useRoutineGuard';
import { formatNum } from '../../localization/translations';
import { api } from '../../services/api';
import { NavSection } from '../../types';
import { buildIcsCalendar, downloadIcsFile } from '../../utils/icsCalendar';
import { buildStudentContext } from '../../utils/studentContext';
import { Time12hPicker } from '../../components/Time12hPicker';
import {
  computeDurationFromRange,
  computeEndTimeFromStartDuration,
  formatClock12hWithSeconds,
  formatCountdownToAlarm,
  formatDurationMinutesHuman,
  formatTime12h,
  formatTimeRange12h,
  getBanglaDate,
  getDateForWeekdayInCurrentWeek,
  PURE_WEEK_DAYS,
  toBnDigits,
} from '../../utils/banglaCalendar';

interface Props {
  guard: RoutineGuardState;
}

type RoutineTab = 'tasks' | 'weekly' | 'screentime' | 'closing';

// Pure 7-day week: Sunday (0) → Saturday (6)
const BD_WEEK_DAYS: { day: number; bn: string; en: string; isWeekend?: boolean }[] = PURE_WEEK_DAYS.map((d) => ({
  day: d.day,
  bn: d.bnShort,
  en: d.enShort,
  isWeekend: d.isWeekend,
}));

const CATEGORY_META: Record<RoutineTask['category'], { bn: string; en: string }> = {
  study: { bn: 'পড়াশোনা', en: 'Study' },
  exam: { bn: 'পরীক্ষা/রিভিশন', en: 'Exam Prep' },
  prayer: { bn: 'নামাজ/প্রার্থনা', en: 'Prayer' },
  exercise: { bn: 'ব্যায়াম', en: 'Exercise' },
  break: { bn: 'বিরতি', en: 'Break' },
  other: { bn: 'অন্যান্য', en: 'Other' },
};

const SOUND_OPTIONS: { id: AlarmSoundPreset; bn: string; en: string }[] = [
  { id: 'chime', bn: 'ক্লিয়ার চাইম', en: 'Crystal Chime' },
  { id: 'bell', bn: 'সকালের ঘণ্টা', en: 'Morning Bell' },
  { id: 'school_bell', bn: 'স্কুল বেল', en: 'School Bell' },
  { id: 'serene', bn: 'পিসফুল টোন', en: 'Serene Wind' },
  { id: 'pulse', bn: 'ফোকাস পালস', en: 'Focus Pulse' },
];

type GeneratedItem = Omit<RoutineTask, 'id' | 'dateKey' | 'completedDates'>;

const AI_QUICK_PROMPTS = [
  {
    bn: 'রবি–বৃহঃ সকাল ৮টা–২টা কলেজ, ৪টা–৫:৩০ কোচিং, রাতে ম্যাথ ও ফিজিক্স',
    en: 'Sun–Thu college 8am–2pm, coaching 4–5:30pm, Math & Physics at night',
  },
  {
    bn: 'শুধু বুধ ও শুক্রবার সকাল ৯টা–৯:৩০ ইংরেজি গ্রামার আর রাতে ২ ঘণ্টা মক টেস্ট',
    en: 'Wed & Fri 9am–9:30am English grammar and 2h mock test at night',
  },
  {
    bn: 'পুরো ৭ দিনের জন্য ভোর ৪টা–২টা ডিপ স্টাডি, নামাজ ও বিশ্রামসহ রুটিন',
    en: 'All 7 days 4am–2pm deep study routine with prayer and breaks',
  },
];

function formatDaysSummary(days: number[], lang: 'bn' | 'en'): string {
  const sorted = Array.from(new Set(days)).sort((a, b) => a - b);
  if (sorted.length >= 7) return lang === 'bn' ? 'প্রতি সপ্তাহ (সব ৭ দিন)' : 'All 7 days';
  if (sorted.length === 5 && sorted.every((d, idx) => d === idx)) {
    return lang === 'bn' ? 'রবি–বৃহঃ' : 'Sun–Thu';
  }
  return sorted
    .map((d) => {
      const meta = PURE_WEEK_DAYS.find((x) => x.day === d);
      return meta ? (lang === 'bn' ? meta.bnShort : meta.enShort) : '';
    })
    .filter(Boolean)
    .join(', ');
}

export const RoutineTrackerView: React.FC<Props> = ({ guard }) => {
  const { lang, t, profile, showToast } = useApp();
  const [tab, setTab] = useState<RoutineTab>('tasks');

  // Selected weekday tab (pure 0..6 Sun..Sat, no Daily/Everyday)
  const [viewDay, setViewDay] = useState<number>(() => new Date().getDay());

  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [endTime, setEndTime] = useState('09:30');
  const [category, setCategory] = useState<RoutineTask['category']>('study');
  const [selectedDays, setSelectedDays] = useState<number[]>(() => [new Date().getDay()]);
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [sound, setSound] = useState<AlarmSoundPreset>(guard.limits.defaultSound);
  const [showAlarmGate, setShowAlarmGate] = useState(false);

  // AI Routine Generator state
  const [aiDesc, setAiDesc] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiDraft, setAiDraft] = useState<GeneratedItem[] | null>(null);
  const [aiTip, setAiTip] = useState('');

  // Inline Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    time: string;
    endTime: string;
    category: RoutineTask['category'];
    daysOfWeek: number[];
    alarmEnabled: boolean;
    sound: AlarmSoundPreset;
    note: string;
  } | null>(null);

  const [permState, setPermState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const nowRef = guard.nowClock || new Date();

  const liveClockParts = useMemo(
    () => formatClock12hWithSeconds(nowRef, lang),
    [nowRef, lang]
  );

  const banglaDate = useMemo(
    () => getBanglaDate(nowRef),
    [guard.todayKey]
  );

  const selectedDayDate = useMemo(
    () => getDateForWeekdayInCurrentWeek(viewDay, nowRef),
    [viewDay, guard.todayKey]
  );
  const selectedBanglaDate = useMemo(() => getBanglaDate(selectedDayDate), [selectedDayDate]);

  const nextAlarmInfo = useMemo(
    () => formatCountdownToAlarm(guard.routines, nowRef),
    [guard.routines, guard.nowHHMM]
  );

  const todayDayNum = nowRef.getDay();

  const todayTasks = useMemo(() => {
    return guard.routines
      .filter((r) => r.daysOfWeek.includes(todayDayNum))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [guard.routines, todayDayNum]);

  const filteredTasks = useMemo(() => {
    return guard.routines
      .filter((r) => r.daysOfWeek.includes(viewDay))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [guard.routines, viewDay]);

  const dayStats = useMemo(() => {
    let completed = 0;
    let live = 0;
    let missed = 0;
    let upcoming = 0;
    for (const task of filteredTasks) {
      const info = getRoutineTaskWindowStatus(task, viewDay, nowRef);
      if (info.status === 'completed') completed += 1;
      else if (info.status === 'live') live += 1;
      else if (info.status === 'missed') missed += 1;
      else if (info.status === 'upcoming') upcoming += 1;
    }
    const pct = filteredTasks.length > 0 ? Math.round((completed / filteredTasks.length) * 100) : 0;
    return { completed, live, missed, upcoming, pct };
  }, [filteredTasks, viewDay, nowRef]);

  const toggleDayIn = (arr: number[], day: number): number[] => {
    const exists = arr.includes(day);
    if (exists && arr.length <= 1) return arr; // Always keep at least 1 weekday selected
    return exists ? arr.filter((d) => d !== day) : [...arr, day].sort((a, b) => a - b);
  };

  const todayCompletedCount = todayTasks.filter((r) => r.completedDates.includes(guard.todayKey)).length;
  const activeAlarmsCount = todayTasks.filter((r) => r.alarmEnabled && !r.completedDates.includes(guard.todayKey)).length;
  const draftDurationMinutes = computeDurationFromRange(time, endTime);

  const weeklyChartData = useMemo(() => {
    const out: { day: string; minutes: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = getTodayKey(d);
      const sec = guard.usageByDay[key]?.totalSeconds || 0;
      const label = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'short' });
      out.push({ day: label, minutes: Math.round(sec / 60) });
    }
    return out;
  }, [guard.usageByDay, lang]);

  const sectionBreakdown = useMemo(() => {
    const entries = Object.entries(guard.todayUsage.sections || {})
      .map(([sec, seconds]) => ({
        section: sec as NavSection,
        label: t.nav[sec as NavSection] || sec,
        seconds,
      }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 8);
    const maxSec = entries[0]?.seconds || 1;
    return { entries, maxSec };
  }, [guard.todayUsage.sections, t.nav]);

  const handleRequestNotification = async () => {
    guard.ensureAudioContext();
    if (typeof Notification === 'undefined') {
      showToast(lang === 'bn' ? 'এই ব্রাউজারে সিস্টেম নোটিফিকেশন সমর্থিত নয়।' : 'Notifications are not supported here.', 'info');
      return;
    }
    const res = await Notification.requestPermission();
    setPermState(res);
    showToast(
      res === 'granted'
        ? lang === 'bn'
          ? 'অ্যালার্ম নোটিফিকেশন চালু হয়েছে!'
          : 'Alarm notifications enabled!'
        : lang === 'bn'
        ? 'অনুমতি দেওয়া হয়নি — অ্যাপের ভেতরের অ্যালার্ম কাজ করবে।'
        : 'Permission not granted — in-app sound alarm still works.',
      res === 'granted' ? 'success' : 'info'
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (alarmEnabled && permState === 'default') {
      setShowAlarmGate(true);
    }
    guard.ensureAudioContext();
    const targetDays = selectedDays.length > 0 ? selectedDays : [viewDay];
    guard.addRoutine({
      title: title.trim(),
      time,
      endTime,
      category,
      daysOfWeek: targetDays,
      durationMinutes: computeDurationFromRange(time, endTime),
      alarmEnabled,
      sound,
    });
    setTitle('');
    if (!targetDays.includes(viewDay)) {
      setViewDay(targetDays[0]);
    }
    showToast(lang === 'bn' ? 'রুটিন ও সময়সীমা যুক্ত হয়েছে।' : 'Weekday routine added.', 'success');
  };

  const handleTaskToggle = (task: RoutineTask) => {
    const info = getRoutineTaskWindowStatus(task, viewDay, nowRef);
    const dayMeta = PURE_WEEK_DAYS.find((d) => d.day === viewDay);
    const dayLabel = lang === 'bn' ? dayMeta?.bn || '' : dayMeta?.en || '';

    if (!info.canToggle) {
      if (info.status === 'upcoming') {
        showToast(
          lang === 'bn'
            ? `এখনো সময় হয়নি! "${task.title}" শুধুমাত্র ${dayLabel} ${formatTimeRange12h(task.time, task.endTime, 'bn')} এর মধ্যে টিক দেওয়া যাবে।`
            : `Locked before start time! Check "${task.title}" during ${dayLabel} ${formatTimeRange12h(task.time, task.endTime, 'en')}.`,
          'info'
        );
      } else if (info.status === 'missed') {
        showToast(
          lang === 'bn'
            ? `সময় পেরিয়ে গেছে — এই সপ্তাহের ${dayLabel} আর টিক দেওয়া যাবে না। আগামী সপ্তাহের ${dayLabel} আবার চালু হবে।`
            : `Window expired — missed for this ${dayLabel}. It unlocks next week on ${dayLabel}.`,
          'error'
        );
      } else if (info.status === 'completed') {
        showToast(
          lang === 'bn'
            ? 'সময়সীমা শেষ হওয়ায় সম্পন্ন চিহ্ন লক করা হয়েছে।'
            : 'Completed status is locked because the time window has ended.',
          'info'
        );
      }
      return;
    }

    const res = guard.toggleRoutineDone(task.id, viewDay, nowRef);
    if (res.ok && res.status === 'completed') {
      showToast(lang === 'bn' ? `"${task.title}" সম্পন্ন চিহ্নিত হয়েছে ✓` : `Completed "${task.title}" ✓`, 'success');
    }
  };

  const handleGenerateAIRoutine = async () => {
    const text = aiDesc.trim();
    if (text.length < 4) {
      showToast(lang === 'bn' ? 'সংক্ষেপে আপনার রুটিনের বিবরণ লিখুন।' : 'Write a brief description of your routine.', 'info');
      return;
    }
    setAiBusy(true);
    setAiDraft(null);
    setAiTip('');
    try {
      const ctx = buildStudentContext(profile);
      const res = await api.generateRoutine({
        description: text,
        language: lang,
        classLevel: ctx.classLevel,
        group: ctx.group,
        board: ctx.board,
        targetExam: ctx.targetExam,
        existingRoutines: guard.routines.slice(0, 20).map((r) => ({
          title: r.title,
          time: r.time,
          endTime: r.endTime,
          daysOfWeek: r.daysOfWeek,
        })),
      });
      if (!res.items.length) {
        showToast(lang === 'bn' ? 'রুটিন তৈরি করা যায়নি, একটু বিস্তারিত লিখে চেষ্টা করুন।' : 'Could not build routine; add a bit more detail.', 'info');
        return;
      }
      setAiDraft(
        res.items.map((it) => {
          const validEnd = it.endTime && /^\d{1,2}:\d{2}$/.test(it.endTime) ? it.endTime : '';
          const endT = validEnd || computeEndTimeFromStartDuration(it.time, it.durationMinutes || 45);
          const dur = computeDurationFromRange(it.time, endT);
          const days =
            Array.isArray(it.daysOfWeek) && it.daysOfWeek.length > 0
              ? it.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
              : [...ALL_WEEKDAYS];
          return {
            title: it.title,
            time: it.time,
            endTime: endT,
            durationMinutes: dur,
            category: it.category,
            repeat: 'weekly' as const,
            daysOfWeek: days.length > 0 ? days : [...ALL_WEEKDAYS],
            alarmEnabled: it.alarmEnabled,
            sound: it.sound,
            note: it.note,
          };
        })
      );
      setAiTip(res.tip || '');
      showToast(lang === 'bn' ? 'এআই রুটিন প্রস্তুত! দেখে নিয়ে যুক্ত করুন।' : 'AI routine ready! Review and apply.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : lang === 'bn' ? 'এআই রুটিন তৈরিতে সমস্যা হয়েছে।' : 'AI routine generation failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const startEdit = (task: RoutineTask) => {
    setEditingId(task.id);
    setEditDraft({
      title: task.title,
      time: task.time,
      endTime: task.endTime,
      category: task.category,
      daysOfWeek: task.daysOfWeek?.length ? task.daysOfWeek : [...ALL_WEEKDAYS],
      alarmEnabled: task.alarmEnabled,
      sound: task.sound,
      note: task.note || '',
    });
  };

  const saveEdit = () => {
    if (!editingId || !editDraft || !editDraft.title.trim()) return;
    const days = editDraft.daysOfWeek.length > 0 ? editDraft.daysOfWeek : [viewDay];
    guard.updateRoutine(editingId, {
      title: editDraft.title.trim(),
      time: editDraft.time,
      endTime: editDraft.endTime,
      durationMinutes: computeDurationFromRange(editDraft.time, editDraft.endTime),
      category: editDraft.category,
      repeat: 'weekly',
      daysOfWeek: days,
      alarmEnabled: editDraft.alarmEnabled,
      sound: editDraft.sound,
      note: editDraft.note.trim() || undefined,
    });
    setEditingId(null);
    setEditDraft(null);
    showToast(lang === 'bn' ? 'রুটিন আপডেট হয়েছে।' : 'Routine updated.', 'success');
  };

  const exportSingleIcs = (task: RoutineTask) => {
    const ics = buildIcsCalendar(
      [
        {
          uid: task.id,
          title: task.title,
          description: task.note || `Bongo Pathshala — ${CATEGORY_META[task.category][lang]}`,
          date: guard.todayKey,
          time: task.time,
          durationMinutes: task.durationMinutes,
          weeklyDays: task.daysOfWeek,
          alarmMinutesBefore: 0,
        },
      ],
      'Bongo Pathshala Routine'
    );
    downloadIcsFile(`routine-${task.time.replace(':', '')}.ics`, ics);
    showToast(
      lang === 'bn'
        ? 'ক্যালেন্ডার ফাইল (.ics) ডাউনলোড হয়েছে — ওপেন করে ফোনে সেভ করলে অ্যাপ বন্ধ থাকলেও অ্যালার্ম বাজবে!'
        : 'Calendar file (.ics) downloaded — open it to add a native phone alarm that rings even when the app is closed!',
      'success'
    );
  };

  const exportAllIcs = () => {
    const targets = guard.routines.filter((r) => r.alarmEnabled);
    if (!targets.length) {
      showToast(lang === 'bn' ? 'অ্যালার্ম চালু থাকা কোনো রুটিন নেই।' : 'No tasks with alarms enabled.', 'info');
      return;
    }
    const ics = buildIcsCalendar(
      targets.map((task) => ({
        uid: task.id,
        title: task.title,
        description: task.note || `Bongo Pathshala — ${CATEGORY_META[task.category][lang]}`,
        date: guard.todayKey,
        time: task.time,
        durationMinutes: task.durationMinutes,
        weeklyDays: task.daysOfWeek,
        alarmMinutesBefore: 0,
      })),
      'Bongo Pathshala Routine'
    );
    downloadIcsFile(`bongo-pathshala-routine-${guard.todayKey}.ics`, ics);
    showToast(
      lang === 'bn'
        ? `${formatNum(targets.length, lang)}টি অ্যালার্ম .ics ফাইলে ডাউনলোড হয়েছে। ফোন ক্যালেন্ডারে ইমপোর্ট করুন।`
        : `${targets.length} alarms exported to .ics for native phone Calendar.`,
      'success'
    );
  };

  const todayMinutes = Math.floor(guard.todayUsage.totalSeconds / 60);
  const dailyLimitPct =
    guard.limits.dailyLimitMinutes > 0
      ? Math.min(100, Math.round((guard.todayUsage.totalSeconds / (guard.limits.dailyLimitMinutes * 60)) * 100))
      : 0;

  return (
    <div className="space-y-5 animate-page-in">
      {/* Header */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
            <AlarmClock className="w-5 h-5" strokeWidth={2.3} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary leading-tight">
              {lang === 'bn' ? 'সাপ্তাহিক রুটিন, অ্যালার্ম ও রিয়েলটাইম ট্র্যাকার' : 'Weekly Routine, Alarms & Real-Time Tracker'}
            </h1>
            <p className="text-xs text-secondary mt-0.5">
              {lang === 'bn'
                ? 'রবি থেকে শনি — প্রতিটি কাজের শুরু ও শেষের সময় অনুযায়ী রিয়েলটাইম চেক-ইন, অ্যালার্ম ও স্ক্রিন টাইম।'
                : 'Sunday to Saturday weekday schedule with strict real-time start–end check-ins, alarms & screen time.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => guard.testAlarm(guard.limits.defaultSound, lang === 'bn' ? 'টেস্ট অ্যালার্ম — পড়ার সময়!' : 'Test Alarm — Time to Study!')}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'অ্যালার্ম টেস্ট' : 'Test Alarm'}</span>
          </button>
          {permState === 'default' && (
            <button
              type="button"
              onClick={() => void handleRequestNotification()}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'অ্যালার্ট অনুমতি' : 'Enable Alerts'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Bangladeshi Calendar + Live 12h Clock KPI strip */}
      <div className="app-surface rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--color-border-soft)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-extrabold text-primary">{banglaDate.fullBn}</span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg app-surface-alt text-secondary">
            {banglaDate.season}কাল
          </span>
          <span className="text-xs text-muted">
            {nowRef.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </span>
        </div>
        {nextAlarmInfo && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary">
            <AlarmClock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>
              {(() => {
                const h = Math.floor(nextAlarmInfo.diffMinutes / 60);
                const m = nextAlarmInfo.diffMinutes % 60;
                const timeStr = formatTime12h(nextAlarmInfo.time, lang);
                if (lang === 'bn') {
                  const cd = h > 0 ? `${toBnDigits(h)} ঘ. ${toBnDigits(m)} মি.` : `${toBnDigits(m)} মি.`;
                  return `পরবর্তী অ্যালার্ম ${timeStr} (${cd} পর)`;
                }
                const cd = h > 0 ? `${h}h ${m}m` : `${m}m`;
                return `Next alarm ${timeStr} (in ${cd})`;
              })()}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'বর্তমান সময় (১২ ঘ.)' : 'Current Time (12h)'}</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-primary flex items-baseline gap-1">
            <span>{liveClockParts.time}</span>
            <span className="text-xs font-semibold text-muted">:{liveClockParts.seconds}</span>
            <span className="text-xs font-extrabold" style={{ color: 'var(--accent)' }}>{liveClockParts.period}</span>
          </p>
        </div>
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'আজকের কাজ সম্পন্ন' : 'Today Completed'}</p>
          <p className="text-2xl font-bold tabular-nums text-primary">
            {formatNum(todayCompletedCount, lang)}/{formatNum(todayTasks.length, lang)}
          </p>
        </div>
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'আজকের স্ক্রিন টাইম' : 'Today Screen Time'}</p>
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-primary">
            {formatDuration(guard.todayUsage.totalSeconds, lang)}
          </p>
        </div>
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'সক্রিয় অ্যালার্ম' : 'Active Alarms'}</p>
          <p className="text-2xl font-bold tabular-nums text-primary">{formatNum(activeAlarmsCount, lang)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="glass-surface rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {[
          { id: 'tasks' as RoutineTab, icon: AlarmClock, bn: 'বার-ভিত্তিক রুটিন', en: 'Weekday Routine' },
          { id: 'weekly' as RoutineTab, icon: CalendarPlus, bn: '৭ দিনের বোর্ড', en: '7-Day Board' },
          { id: 'screentime' as RoutineTab, icon: Timer, bn: 'স্ক্রিন ও অ্যাপ টাইম', en: 'Screen & App Time' },
          { id: 'closing' as RoutineTab, icon: Lock, bn: 'অ্যাপ বন্ধের সময়', en: 'Closing Time Lock' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                tab === item.id ? 'btn-primary' : 'text-secondary hover:text-primary font-medium'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? item.bn : item.en}</span>
            </button>
          );
        })}
      </div>

      {/* Alarm Permission Gate Modal */}
      {showAlarmGate && (
        <ModalPortal onClose={() => setShowAlarmGate(false)}>
          <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setShowAlarmGate(false)} />
            <div className="relative w-full max-w-md rounded-3xl liquid-glass border app-border p-6 space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-primary">
                    {lang === 'bn' ? 'রিয়েল অ্যালার্ম অনুমতি প্রয়োজন' : 'Alarm Permission Required'}
                  </h3>
                  <p className="text-[11px] text-muted">
                    {lang === 'bn' ? 'সঠিক সময়ে সাউন্ড, ভাইব্রেশন ও নোটিফিকেশন চালু করুন' : 'Enable sound, vibration & notifications on time'}
                  </p>
                </div>
              </div>
              <p className="text-xs text-secondary leading-relaxed">
                {lang === 'bn'
                  ? 'অ্যালার্ম সিস্টেম সক্রিয় করতে ব্রাউজার নোটিফিকেশন অনুমতি দিন। অ্যাপ পুরোপুরি বন্ধ থাকলেও অ্যালার্ম পেতে "সব অ্যালার্ম .ics" ডাউনলোড করে ফোনের ক্যালেন্ডারে যুক্ত করুন।'
                  : 'Grant notification permission to arm real-time browser alarms. For guaranteed alarms even when the app is fully closed, also export .ics to your phone Calendar.'}
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAlarmGate(false)}
                  className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  {lang === 'bn' ? 'পরে' : 'Later'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await handleRequestNotification();
                    setShowAlarmGate(false);
                  }}
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {lang === 'bn' ? 'অনুমতি দিন ও চালু করুন' : 'Allow & Arm Alarm'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* TAB: WEEKLY PLANNER (Sun -> Sat) */}
      {tab === 'weekly' && (
        <div className="space-y-4">
          <div className="app-surface rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-primary">
                {lang === 'bn' ? 'সাপ্তাহিক স্টাডি প্ল্যানার (রবি – শনি)' : 'Weekly Study Planner (Sun – Sat)'}
              </h2>
              <p className="text-[11px] text-secondary mt-0.5">
                {lang === 'bn'
                  ? `বাংলা ক্যালেন্ডার: ${banglaDate.formattedBn} · প্রতিটি টাস্কের শুরু–শেষ ও চলতি সপ্তাহের স্ট্যাটাস।`
                  : 'All 7 weekdays with start–end times and real-time weekly completion status.'}
              </p>
            </div>
            <button
              type="button"
              onClick={exportAllIcs}
              className="btn-primary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সাপ্তাহিক .ics ডাউনলোড' : 'Export Weekly .ics'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {BD_WEEK_DAYS.map((wd) => {
              const isToday = todayDayNum === wd.day;
              const colDate = getDateForWeekdayInCurrentWeek(wd.day, nowRef);
              const dayTasks = guard.routines
                .filter((r) => r.daysOfWeek.includes(wd.day))
                .sort((a, b) => a.time.localeCompare(b.time));
              return (
                <div
                  key={wd.day}
                  onClick={() => {
                    setViewDay(wd.day);
                    setTab('tasks');
                  }}
                  className={`app-surface rounded-2xl p-3 space-y-2.5 cursor-pointer transition-all hover:ring-1 hover:ring-[var(--accent)] ${
                    isToday ? 'ring-2 ring-[var(--accent)]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between border-b app-border pb-1.5">
                    <div>
                      <span className="text-xs font-bold text-primary block">{lang === 'bn' ? wd.bn : wd.en}</span>
                      <span className="text-[10px] text-muted">
                        {colDate.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono-num text-muted">{formatNum(dayTasks.length, lang)}</span>
                  </div>
                  {dayTasks.length === 0 ? (
                    <p className="text-[10px] text-muted py-2 text-center">—</p>
                  ) : (
                    <div className="space-y-1.5">
                      {dayTasks.map((dt) => {
                        const win = getRoutineTaskWindowStatus(dt, wd.day, nowRef);
                        const dotColor =
                          win.status === 'completed'
                            ? 'bg-emerald-500'
                            : win.status === 'live'
                            ? 'bg-sky-400 animate-pulse'
                            : win.status === 'missed'
                            ? 'bg-rose-500'
                            : 'bg-zinc-400/70';
                        return (
                          <div key={`${wd.day}-${dt.id}`} className="app-surface-alt rounded-xl px-2 py-1.5 space-y-0.5">
                            <div className="flex items-center justify-between gap-1 text-[10px] font-mono-num text-muted">
                              <span className="truncate">{formatTimeRange12h(dt.time, dt.endTime, lang)}</span>
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                            </div>
                            <p className={`text-[11px] font-semibold text-primary line-clamp-2 leading-tight ${win.status === 'completed' ? 'line-through opacity-75' : ''}`}>
                              {dt.title}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 1: TASKS & ALARMS */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          {/* AI Routine Generator Card */}
          <div className="glass-surface rounded-3xl p-5 space-y-3.5 border border-[var(--color-border-soft)]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl btn-primary flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-primary">
                    {lang === 'bn' ? 'এআই সাপ্তাহিক রুটিন সহকারী' : 'AI Weekday Routine Assistant'}
                  </h2>
                  <p className="text-[11px] text-secondary">
                    {lang === 'bn'
                      ? 'এলোমেলো বাংলা বা ইংরেজিতে লিখুন — এআই বার ও শুরু–শেষের সময় বুঝে পুরো সাপ্তাহিক রুটিন সাজিয়ে দেবে।'
                      : 'Write casually in Bengali or English — AI analyzes your week & builds start–end blocks with alarms.'}
                  </p>
                </div>
              </div>
              {todayTasks.some((t) => t.alarmEnabled) && (
                <button
                  type="button"
                  onClick={exportAllIcs}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'সব অ্যালার্ম ফোন ক্যালেন্ডারে (.ics)' : 'Export All Alarms (.ics)'}</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                rows={2}
                value={aiDesc}
                onChange={(e) => setAiDesc(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: বুধবার সকাল ৯টা-৯:৩০ ইংরেজি গ্রামার, রবি-বৃহঃ ভোর ৪টা-২টা ডিপ স্টাডি...'
                    : 'e.g. Wed 9am-9:30am English grammar, Sun-Thu 4am-2pm deep study...'
                }
                className="app-input flex-1 px-3.5 py-2.5 rounded-2xl text-xs resize-none"
              />
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void handleGenerateAIRoutine()}
                className="btn-primary px-5 py-2.5 rounded-2xl text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiBusy ? (lang === 'bn' ? 'বিশ্লেষণ হচ্ছে...' : 'Analyzing...') : lang === 'bn' ? 'রুটিন তৈরি করুন' : 'Generate Routine'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AI_QUICK_PROMPTS.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setAiDesc(lang === 'bn' ? qp.bn : qp.en)}
                  className="app-surface-soft hover:app-surface-strong text-[11px] text-secondary hover:text-primary px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? qp.bn : qp.en}
                </button>
              ))}
            </div>

            {aiDraft && aiDraft.length > 0 && (
              <div className="app-surface rounded-2xl p-4 space-y-3 mt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-primary">
                      {lang === 'bn'
                        ? `প্রস্তাবিত সাপ্তাহিক রুটিন (${formatNum(aiDraft.length, lang)}টি ধাপ)`
                        : `Suggested Weekday Routine (${aiDraft.length} blocks)`}
                    </p>
                    {aiTip && <p className="text-[11px] text-muted mt-0.5">{aiTip}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        guard.addRoutinesBatch(aiDraft);
                        setAiDraft(null);
                        setAiDesc('');
                        showToast(lang === 'bn' ? 'রুটিনের সাথে নতুন ধাপগুলো যুক্ত হয়েছে।' : 'Merged into your weekly routine.', 'success');
                      }}
                      className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
                    >
                      {lang === 'bn' ? 'আগের সাথে যুক্ত করুন' : 'Merge'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        guard.replaceWeeklyRoutines(aiDraft);
                        setAiDraft(null);
                        setAiDesc('');
                        showToast(lang === 'bn' ? 'নতুন সাপ্তাহিক রুটিন চালু হয়েছে!' : 'Weekly routine applied!', 'success');
                      }}
                      className="btn-primary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
                    >
                      {lang === 'bn' ? 'সাপ্তাহিক রুটিন হিসেবে সেভ' : 'Apply Weekly Plan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiDraft(null)}
                      className="p-1.5 rounded-xl btn-secondary cursor-pointer"
                      aria-label="Discard draft"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {aiDraft.map((item, idx) => (
                    <div key={idx} className="app-surface-alt rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-primary truncate">{item.title}</p>
                        <p className="text-[10px] text-muted font-mono-num">
                          {formatTimeRange12h(item.time, item.endTime, lang, true)} · {formatDurationMinutesHuman(item.durationMinutes, lang)} ·{' '}
                          {formatDaysSummary(item.daysOfWeek, lang)}
                        </p>
                      </div>
                      {item.alarmEnabled && <Bell className="w-3 h-3 text-primary shrink-0" />}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid lg:grid-cols-12 gap-4">
            <form onSubmit={handleAdd} className="lg:col-span-5 app-surface rounded-3xl p-5 space-y-3.5 h-fit">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-primary">
                  {lang === 'bn' ? 'নতুন সাপ্তাহিক টাস্ক যোগ করুন' : 'Add Weekday Task'}
                </h2>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg app-surface-alt text-secondary">
                  {formatDurationMinutesHuman(draftDurationMinutes, lang)}
                </span>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'কাজের নাম' : 'Task title'}</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: পদার্থবিজ্ঞান অধ্যায় ৩ রিভিশন' : 'e.g. Physics Ch. 3 Revision'}
                  className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted">
                    {lang === 'bn' ? 'শুরু হবে (১২ ঘ.)' : 'Start Time (12h)'}
                  </label>
                  <Time12hPicker value={time} onChange={setTime} lang={lang} />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted">
                    {lang === 'bn' ? 'শেষ হবে (১২ ঘ.)' : 'End Time (12h)'}
                  </label>
                  <Time12hPicker value={endTime} onChange={setEndTime} lang={lang} />
                </div>
              </div>

              <div className="text-[11px] text-secondary app-surface-alt rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                <span>{formatTimeRange12h(time, endTime, lang, true)}</span>
                <span className="font-bold text-primary">{formatDurationMinutesHuman(draftDurationMinutes, lang)}</span>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'বার নির্বাচন করুন' : 'Select Weekdays'}</label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedDays([...ALL_WEEKDAYS])}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold btn-secondary cursor-pointer"
                    >
                      {lang === 'bn' ? 'সব ৭ দিন' : 'All 7d'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDays([0, 1, 2, 3, 4])}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold btn-secondary cursor-pointer"
                    >
                      {lang === 'bn' ? 'রবি–বৃহঃ' : 'Sun–Thu'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDays([viewDay])}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold btn-secondary cursor-pointer"
                    >
                      {lang === 'bn' ? 'শুধু এই বার' : 'Current Day'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BD_WEEK_DAYS.map((wd) => {
                    const active = selectedDays.includes(wd.day);
                    return (
                      <button
                        key={wd.day}
                        type="button"
                        onClick={() => setSelectedDays((prev) => toggleDayIn(prev, wd.day))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          active ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {lang === 'bn' ? wd.bn : wd.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'বিভাগ' : 'Category'}</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as RoutineTask['category'])}
                  className="app-input w-full px-3 py-2.5 rounded-xl text-xs"
                >
                  {Object.entries(CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {lang === 'bn' ? v.bn : v.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'অ্যালার্ম সাউন্ড' : 'Alarm Sound'}</label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={sound}
                      onChange={(e) => setSound(e.target.value as AlarmSoundPreset)}
                      className="app-input w-full px-2.5 py-2.5 rounded-xl text-xs"
                    >
                      {SOUND_OPTIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'bn' ? s.bn : s.en}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => guard.previewSound(sound)}
                      className="btn-secondary p-2.5 rounded-xl cursor-pointer shrink-0"
                      aria-label="Preview sound"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAlarmEnabled((v) => !v)}
                  className={`px-3 py-2.5 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    alarmEnabled ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  {alarmEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  <span>{alarmEnabled ? (lang === 'bn' ? 'অ্যালার্ম চালু' : 'Alarm On') : lang === 'bn' ? 'অ্যালার্ম বন্ধ' : 'Alarm Off'}</span>
                </button>
              </div>

              <button
                type="submit"
                className="btn-primary w-full py-2.5 rounded-2xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'রুটিনে যুক্ত করুন' : 'Add to Routine'}</span>
              </button>

              <p className="text-[11px] text-muted leading-relaxed">
                {lang === 'bn'
                  ? 'নিয়ম: প্রতিটি কাজের নির্দিষ্ট শুরুর সময় থেকে শেষের সময়ের মধ্যেই সম্পন্ন ✓ চিহ্ন দেওয়া যাবে। সময় মিস করলে এই সপ্তাহের জন্য লক হয়ে যাবে এবং পরের সপ্তাহের ওই বারে আবার খুলবে।'
                  : 'Rule: Tasks can only be checked off live during their exact Start–End window. Missed tasks stay locked for this week until next week.'}
              </p>
            </form>

            <div className="lg:col-span-7 app-surface rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-primary flex items-center gap-2">
                    <span>
                      {lang === 'bn'
                        ? `${PURE_WEEK_DAYS.find((d) => d.day === viewDay)?.bn || ''} রুটিন`
                        : `${PURE_WEEK_DAYS.find((d) => d.day === viewDay)?.en || ''} Schedule`}
                    </span>
                    {viewDay === todayDayNum && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg btn-primary">
                        {lang === 'bn' ? 'আজ' : 'Today'}
                      </span>
                    )}
                  </h2>
                  <p className="text-[11px] text-muted mt-0.5">
                    {selectedDayDate.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}{' '}
                    · {selectedBanglaDate.formattedBn}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono-num">
                  {dayStats.live > 0 && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold">
                      ● {formatNum(dayStats.live, lang)} {lang === 'bn' ? 'চলমান' : 'Live'}
                    </span>
                  )}
                  {dayStats.missed > 0 && (
                    <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-400 font-bold">
                      {formatNum(dayStats.missed, lang)} {lang === 'bn' ? 'মিস' : 'Missed'}
                    </span>
                  )}
                  <span className="text-xs text-muted">{formatNum(dayStats.pct, lang)}%</span>
                </div>
              </div>

              {/* Pure 7 Days (Sun–Sat only, no Everyday) */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {BD_WEEK_DAYS.map((wd) => {
                  const isToday = todayDayNum === wd.day;
                  const active = viewDay === wd.day;
                  return (
                    <button
                      key={wd.day}
                      type="button"
                      onClick={() => setViewDay(wd.day)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                        active ? 'btn-primary' : 'app-surface-alt border app-border text-secondary hover:text-primary'
                      } ${isToday && !active ? 'ring-1 ring-[var(--accent)]' : ''}`}
                    >
                      {lang === 'bn' ? wd.bn : wd.en}
                    </button>
                  );
                })}
              </div>

              <div className="h-2 rounded-full overflow-hidden app-surface-alt">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${dayStats.pct}%`, background: 'var(--accent)' }}
                />
              </div>

              {filteredTasks.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-primary">
                    {lang === 'bn' ? 'এই বারের কোনো রুটিন এখনো যোগ করা হয়নি।' : 'No routine tasks scheduled for this weekday yet.'}
                  </p>
                  <p className="text-xs text-muted">
                    {lang === 'bn'
                      ? 'উপরের এআই সহকারী দিয়ে বা পাশের ফর্ম থেকে শুরু ও শেষের সময়সহ যোগ করুন।'
                      : 'Use the AI assistant above or add a task with start and end times.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTasks.map((task) => {
                    const win = getRoutineTaskWindowStatus(task, viewDay, nowRef);
                    const done = win.status === 'completed';
                    const isLive = win.status === 'live';
                    const isMissed = win.status === 'missed';
                    const isUpcoming = win.status === 'upcoming';
                    const isEditing = editingId === task.id && editDraft;

                    if (isEditing && editDraft) {
                      const editDur = computeDurationFromRange(editDraft.time, editDraft.endTime);
                      return (
                        <div key={task.id} className="app-surface-strong rounded-2xl p-4 space-y-3 border border-[var(--color-border-strong)]">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={editDraft.title}
                              onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                              className="app-input flex-1 px-3 py-2 rounded-xl text-sm"
                            />
                            <span className="text-[11px] font-bold text-muted shrink-0">
                              {formatDurationMinutesHuman(editDur, lang)}
                            </span>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <span className="text-[10px] text-muted">{lang === 'bn' ? 'শুরু' : 'Start'}</span>
                              <Time12hPicker
                                compact
                                value={editDraft.time}
                                onChange={(val) => setEditDraft({ ...editDraft, time: val })}
                                lang={lang}
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] text-muted">{lang === 'bn' ? 'শেষ' : 'End'}</span>
                              <Time12hPicker
                                compact
                                value={editDraft.endTime}
                                onChange={(val) => setEditDraft({ ...editDraft, endTime: val })}
                                lang={lang}
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={editDraft.category}
                              onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value as RoutineTask['category'] })}
                              className="app-input px-2 py-2 rounded-xl text-xs"
                            >
                              {Object.entries(CATEGORY_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {lang === 'bn' ? v.bn : v.en}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editDraft.sound}
                              onChange={(e) => setEditDraft({ ...editDraft, sound: e.target.value as AlarmSoundPreset })}
                              className="app-input px-2 py-2 rounded-xl text-xs"
                            >
                              {SOUND_OPTIONS.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {lang === 'bn' ? s.bn : s.en}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            value={editDraft.note}
                            onChange={(e) => setEditDraft({ ...editDraft, note: e.target.value })}
                            placeholder={lang === 'bn' ? 'সংক্ষিপ্ত নোট (ঐচ্ছিক)' : 'Short note (optional)'}
                            className="app-input w-full px-3 py-2 rounded-xl text-xs"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {BD_WEEK_DAYS.map((wd) => (
                                <button
                                  key={wd.day}
                                  type="button"
                                  onClick={() =>
                                    setEditDraft({ ...editDraft, daysOfWeek: toggleDayIn(editDraft.daysOfWeek, wd.day) })
                                  }
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                    editDraft.daysOfWeek.includes(wd.day) ? 'btn-primary' : 'btn-secondary'
                                  }`}
                                >
                                  {lang === 'bn' ? wd.bn : wd.en}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setEditDraft({ ...editDraft, alarmEnabled: !editDraft.alarmEnabled })}
                                className={`px-2.5 py-1 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer ${
                                  editDraft.alarmEnabled ? 'btn-primary' : 'btn-secondary'
                                }`}
                              >
                                {editDraft.alarmEnabled ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
                                <span>{editDraft.alarmEnabled ? (lang === 'bn' ? 'চালু' : 'On') : lang === 'bn' ? 'বন্ধ' : 'Off'}</span>
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="btn-secondary px-3 py-1.5 rounded-xl text-xs cursor-pointer"
                              >
                                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={saveEdit}
                                className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{lang === 'bn' ? 'সংরক্ষণ' : 'Save'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const statusBadge = done ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'সম্পন্ন' : 'Completed'}</span>
                      </span>
                    ) : isLive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-sky-500/20 text-sky-400 animate-pulse">
                        <Clock className="w-3 h-3" />
                        <span>
                          {lang === 'bn'
                            ? `এখন চলমান · ${formatDurationMinutesHuman(win.remainingMinutes, 'bn')} বাকি`
                            : `LIVE NOW · ${formatDurationMinutesHuman(win.remainingMinutes, 'en')} left`}
                        </span>
                      </span>
                    ) : isMissed ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-500/15 text-rose-400">
                        <Lock className="w-3 h-3" />
                        <span>
                          {lang === 'bn' ? 'সময় মিস · এই সপ্তাহে লক' : 'Missed · Locked this week'}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold app-surface text-muted">
                        <Lock className="w-3 h-3" />
                        <span>
                          {isUpcoming
                            ? lang === 'bn'
                              ? `লকড · ${formatTime12h(task.time, 'bn')} এ খুলবে`
                              : `Locked · Opens ${formatTime12h(task.time, 'en')}`
                            : ''}
                        </span>
                      </span>
                    );

                    return (
                      <div
                        key={task.id}
                        className={`app-surface-alt rounded-2xl p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 overflow-hidden transition-all ${
                          isLive
                            ? 'ring-2 ring-sky-500/50'
                            : done
                            ? 'opacity-80'
                            : isMissed
                            ? 'opacity-65 border border-rose-500/25'
                            : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleTaskToggle(task)}
                          className={`flex items-start gap-3 text-left min-w-0 flex-1 ${
                            win.canToggle ? 'cursor-pointer' : 'cursor-not-allowed'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--status-ok)' }} />
                          ) : win.canToggle ? (
                            <Circle className="w-5 h-5 shrink-0 mt-0.5 text-sky-400" />
                          ) : (
                            <Lock className={`w-4 h-4 shrink-0 mt-1 ${isMissed ? 'text-rose-400' : 'text-muted'}`} />
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className={`text-sm font-semibold text-primary truncate ${done ? 'line-through' : ''}`}>
                                {task.title}
                              </p>
                              {statusBadge}
                            </div>
                            <p className="text-[11px] text-muted font-mono-num">
                              {formatTimeRange12h(task.time, task.endTime, lang, true)} ·{' '}
                              {formatDurationMinutesHuman(task.durationMinutes, lang)} ·{' '}
                              {lang === 'bn' ? CATEGORY_META[task.category].bn : CATEGORY_META[task.category].en} ·{' '}
                              {formatDaysSummary(task.daysOfWeek, lang)}
                            </p>
                            {task.note && <p className="text-[11px] text-secondary truncate">{task.note}</p>}
                          </div>
                        </button>
                        <div className="flex flex-wrap items-center justify-end gap-1 w-full sm:w-auto min-w-0 max-w-full">
                          <button
                            type="button"
                            onClick={() => startEdit(task)}
                            className="btn-secondary p-2 rounded-xl cursor-pointer"
                            aria-label="Edit task"
                            title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportSingleIcs(task)}
                            className="btn-secondary p-2 rounded-xl cursor-pointer"
                            aria-label="Add to phone calendar"
                            title={lang === 'bn' ? 'ফোন ক্যালেন্ডারে যুক্ত (.ics)' : 'Add to Phone Calendar (.ics)'}
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => guard.updateRoutine(task.id, { alarmEnabled: !task.alarmEnabled })}
                            className={`p-2 rounded-xl cursor-pointer ${task.alarmEnabled ? 'btn-primary' : 'btn-secondary'}`}
                            aria-label="Toggle alarm"
                          >
                            {task.alarmEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => guard.deleteRoutine(task.id)}
                            className="btn-secondary p-2 rounded-xl cursor-pointer"
                            aria-label="Delete task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SCREEN TIME */}
      {tab === 'screentime' && (
        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 app-surface rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-primary">
                  {lang === 'bn' ? 'গত ৭ দিনের স্ক্রিন টাইম (মিনিট)' : 'Last 7 Days Screen Time (min)'}
                </h2>
                <p className="text-[11px] text-muted">
                  {lang === 'bn'
                    ? 'চলমান সেশন: ' + formatDuration(guard.sessionSeconds, lang)
                    : 'Active session: ' + formatDuration(guard.sessionSeconds, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={guard.clearTodayScreenTime}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'আজকের রিসেট' : 'Reset Today'}</span>
              </button>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-glass-strong)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 14,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="minutes" fill="var(--accent)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 app-surface rounded-3xl p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-primary">
                {lang === 'bn' ? 'বিভাগভিত্তিক অ্যাপ ব্যবহার' : 'Usage by App Section'}
              </h2>
              <p className="text-[11px] text-muted">
                {guard.limits.dailyLimitEnabled
                  ? lang === 'bn'
                    ? `দৈনিক সীমা: ${formatNum(todayMinutes, lang)} / ${formatNum(guard.limits.dailyLimitMinutes, lang)} মি.`
                    : `Daily limit: ${todayMinutes} / ${guard.limits.dailyLimitMinutes} min`
                  : lang === 'bn'
                  ? 'আজকে কোন সেকশনে কত সময় ব্যয় করেছেন।'
                  : 'Time spent in each section today (foreground only).'}
              </p>
            </div>

            {guard.limits.dailyLimitEnabled && (
              <div className="h-2 rounded-full overflow-hidden app-surface-alt">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${dailyLimitPct}%`,
                    background: dailyLimitPct >= 90 ? 'var(--status-err)' : 'var(--accent)',
                  }}
                />
              </div>
            )}

            {sectionBreakdown.entries.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">
                {lang === 'bn' ? 'ব্যবহারের তথ্য সংগ্রহ হচ্ছে...' : 'Recording foreground usage...'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {sectionBreakdown.entries.map((item) => (
                  <div key={item.section} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-primary truncate">{item.label}</span>
                      <span className="font-mono-num text-muted shrink-0 ml-2">
                        {formatDuration(item.seconds, lang)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden app-surface-alt">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, Math.round((item.seconds / sectionBreakdown.maxSec) * 100))}%`,
                          background: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CLOSING TIME & LOCK */}
      {tab === 'closing' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-primary">
                  {lang === 'bn' ? 'অ্যাপ বন্ধের সময়সূচি (বেডটাইম লক)' : 'Scheduled App Closing Time'}
                </h2>
                <p className="text-xs text-secondary mt-0.5">
                  {lang === 'bn'
                    ? 'নির্ধারিত সময়ে পুরো অ্যাপ স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।'
                    : 'Automatically locks the entire app between closing and reopen hours.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => guard.updateLimits({ closingTimeEnabled: !guard.limits.closingTimeEnabled })}
                className={`px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  guard.limits.closingTimeEnabled ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {guard.limits.closingTimeEnabled ? (lang === 'bn' ? 'চালু' : 'Enabled') : lang === 'bn' ? 'বন্ধ' : 'Off'}
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'বন্ধ হবে (১২-ঘণ্টা)' : 'Close At (12h)'}</span>
                </label>
                <Time12hPicker
                  value={guard.limits.closingTime}
                  onChange={(val) => guard.updateLimits({ closingTime: val })}
                  lang={lang}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'খুলবে (১২-ঘণ্টা)' : 'Reopen At (12h)'}</span>
                </label>
                <Time12hPicker
                  value={guard.limits.reopenTime}
                  onChange={(val) => guard.updateLimits({ reopenTime: val })}
                  lang={lang}
                />
              </div>
            </div>

            <div className="pt-3 border-t app-border space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-primary">
                    {lang === 'bn' ? 'দৈনিক সর্বোচ্চ ব্যবহারের সীমা' : 'Daily Screen-Time Limit'}
                  </h3>
                  <p className="text-xs text-muted">
                    {lang === 'bn'
                      ? 'সীমা শেষ হলে সাথে সাথে বিরতির লক স্ক্রিন আসবে।'
                      : 'Triggers a full break lock overlay once reached.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => guard.updateLimits({ dailyLimitEnabled: !guard.limits.dailyLimitEnabled })}
                  className={`px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                    guard.limits.dailyLimitEnabled ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  {guard.limits.dailyLimitEnabled ? (lang === 'bn' ? 'চালু' : 'Enabled') : lang === 'bn' ? 'বন্ধ' : 'Off'}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={15}
                  max={480}
                  step={15}
                  value={guard.limits.dailyLimitMinutes}
                  onChange={(e) => guard.updateLimits({ dailyLimitMinutes: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="font-mono-num text-xs font-bold text-primary w-20 text-right">
                  {formatNum(guard.limits.dailyLimitMinutes, lang)} {lang === 'bn' ? 'মি.' : 'min'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => guard.setManualLockPreview(true)}
              className="btn-secondary w-full py-2.5 rounded-2xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{lang === 'bn' ? 'লক স্ক্রিন পরীক্ষা করুন' : 'Preview Lock Screen'}</span>
            </button>
          </div>

          <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'অ্যালার্ম ও ফোন ভাইব্রেশন সেটিংস' : 'Alarm Sound & Vibration'}
            </h2>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-secondary">{lang === 'bn' ? 'সাউন্ড অ্যালার্ম' : 'Sound Alarm'}</span>
              <button
                type="button"
                onClick={() => guard.updateLimits({ soundEnabled: !guard.limits.soundEnabled })}
                className={`px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                  guard.limits.soundEnabled ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {guard.limits.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{guard.limits.soundEnabled ? (lang === 'bn' ? 'চালু' : 'On') : lang === 'bn' ? 'বন্ধ' : 'Off'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-secondary">{lang === 'bn' ? 'ফোন ভাইব্রেশন' : 'Vibration'}</span>
              <button
                type="button"
                onClick={() => guard.updateLimits({ vibrationEnabled: !guard.limits.vibrationEnabled })}
                className={`px-3.5 py-2 rounded-xl text-xs cursor-pointer ${
                  guard.limits.vibrationEnabled ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {guard.limits.vibrationEnabled ? (lang === 'bn' ? 'চালু' : 'On') : lang === 'bn' ? 'বন্ধ' : 'Off'}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-secondary">{lang === 'bn' ? 'ভলিউম' : 'Alarm Volume'}</span>
                <span className="font-mono-num text-primary">{formatNum(Math.round(guard.limits.alarmVolume * 100), lang)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={guard.limits.alarmVolume}
                onChange={(e) => guard.updateLimits({ alarmVolume: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-secondary">{lang === 'bn' ? 'ডিফল্ট টোন' : 'Default Tone'}</label>
              <div className="grid grid-cols-3 gap-2">
                {SOUND_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      guard.updateLimits({ defaultSound: opt.id });
                      guard.testAlarm(opt.id, lang === 'bn' ? opt.bn : opt.en);
                    }}
                    className={`px-2 py-2.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
                      guard.limits.defaultSound === opt.id ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {lang === 'bn' ? opt.bn : opt.en}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
