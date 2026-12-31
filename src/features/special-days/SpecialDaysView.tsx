import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarClock,
  CalendarPlus,
  Check,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { SPECIAL_DAY_PRESETS, SpecialDayPreset } from '../../data/bdCurriculumPresets';
import { formatNum } from '../../localization/translations';
import { buildIcsCalendar, downloadIcsFile } from '../../utils/icsCalendar';

export type SpecialDayCategory = SpecialDayPreset['category'];

export interface SpecialDayItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  category: SpecialDayCategory;
  note?: string;
  alarmEnabled: boolean;
  leadMinutes: number; // e.g. 1440 = 1 day, 10080 = 7 days
}

const STORAGE_KEY = 'bp_special_days_v1';

const CATEGORY_META: Record<SpecialDayCategory, { bn: string; en: string; color: string }> = {
  half_yearly: { bn: 'অর্ধবার্ষিক', en: 'Half-Yearly', color: '#2563eb' },
  annual: { bn: 'বার্ষিক', en: 'Annual', color: '#7c3aed' },
  pre_test: { bn: 'প্রাক-নির্বাচনী', en: 'Pre-Test', color: '#0891b2' },
  test: { bn: 'নির্বাচনী (Test)', en: 'Test Exam', color: '#ea580c' },
  board: { bn: 'বোর্ড পরীক্ষা', en: 'Board Exam', color: '#dc2626' },
  admission: { bn: 'ভর্তি পরীক্ষা', en: 'Admission', color: '#be123c' },
  model: { bn: 'মডেল টেস্ট', en: 'Model Test', color: '#0f766e' },
  deadline: { bn: 'ডেডলাইন', en: 'Deadline', color: '#ca8a04' },
  holiday: { bn: 'ছুটি / বিশেষ দিন', en: 'Holiday', color: '#16a34a' },
};

function loadSpecialDays(): SpecialDayItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSpecialDays(items: SpecialDayItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCountdown(dateStr: string, timeStr?: string): {
  diffMs: number;
  days: number;
  hours: number;
  isPast: boolean;
  isToday: boolean;
} {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '09:00').split(':').map((v) => Number(v) || 0);
  const target = new Date(y || 2026, (m || 1) - 1, d || 1, hh, mm, 0).getTime();
  const now = Date.now();
  const diffMs = target - now;
  const isToday = new Date().toISOString().slice(0, 10) === dateStr;
  if (diffMs <= 0) {
    return { diffMs, days: 0, hours: 0, isPast: !isToday, isToday };
  }
  const totalHours = Math.floor(diffMs / 3_600_000);
  return {
    diffMs,
    days: Math.floor(totalHours / 24),
    hours: totalHours % 24,
    isPast: false,
    isToday,
  };
}

export const SpecialDaysView: React.FC = () => {
  const { lang, showToast } = useApp();
  const [items, setItems] = useState<SpecialDayItem[]>(() => loadSpecialDays());
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => addDaysIso(30));
  const [time, setTime] = useState('09:00');
  const [category, setCategory] = useState<SpecialDayCategory>('half_yearly');
  const [note, setNote] = useState('');
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [leadMinutes, setLeadMinutes] = useState(1440);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    saveSpecialDays(items);
  }, [items]);

  const sorted = useMemo(() => {
    return [...items].sort((a, b) => a.date.localeCompare(b.date));
  }, [items]);

  const nextUpcoming = useMemo(() => {
    return sorted.find((it) => !getCountdown(it.date, it.time).isPast) || null;
  }, [sorted]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    if (editingId) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === editingId
            ? { ...it, title: title.trim(), date, time, category, note: note.trim() || undefined, alarmEnabled, leadMinutes }
            : it
        )
      );
      setEditingId(null);
      showToast(lang === 'bn' ? 'বিশেষ দিন আপডেট হয়েছে।' : 'Special day updated.', 'success');
    } else {
      setItems((prev) => [
        ...prev,
        {
          id: `sd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          title: title.trim(),
          date,
          time,
          category,
          note: note.trim() || undefined,
          alarmEnabled,
          leadMinutes,
        },
      ]);
      showToast(lang === 'bn' ? 'পরীক্ষার তারিখ ও রিমাইন্ডার যুক্ত হয়েছে!' : 'Exam date & reminder added!', 'success');
    }
    setTitle('');
    setNote('');
  };

  const applyPreset = (preset: SpecialDayPreset) => {
    setTitle(lang === 'bn' ? preset.titleBn : preset.titleEn);
    setDate(addDaysIso(preset.suggestedDaysAhead));
    setCategory(preset.category);
    setNote(lang === 'bn' ? preset.noteBn : preset.noteEn);
    setAlarmEnabled(true);
    setEditingId(null);
    showToast(
      lang === 'bn' ? 'টেমপ্লেট বসেছে — সঠিক তারিখ মিলিয়ে সেভ করুন।' : 'Preset loaded — adjust the exact date and save.',
      'info'
    );
  };

  const exportIcs = (list: SpecialDayItem[], filename: string) => {
    if (!list.length) return;
    const ics = buildIcsCalendar(
      list.map((it) => ({
        uid: it.id,
        title: it.title,
        description: it.note || `Bongo Pathshala — ${CATEGORY_META[it.category][lang]}`,
        date: it.date,
        time: it.time || '09:00',
        durationMinutes: 120,
        alarmMinutesBefore: it.leadMinutes,
        extraAlarmsMinutesBefore: [10080, 1440, 120].filter((m) => m !== it.leadMinutes),
      })),
      'Bongo Pathshala Academic Exams'
    );
    downloadIcsFile(filename, ics);
    showToast(
      lang === 'bn'
        ? 'ক্যালেন্ডার ফাইল (.ics) ডাউনলোড হয়েছে — ফোনে সেভ করলে পরীক্ষার ৭ দিন, ১ দিন ও ২ ঘণ্টা আগে অ্যালার্ম দেবে!'
        : 'Calendar file (.ics) downloaded with 7-day, 1-day & 2-hour native phone alerts!',
      'success'
    );
  };

  return (
    <div className="space-y-5 animate-page-in">
      {/* Header */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary leading-tight">
              {lang === 'bn' ? 'বিশেষ দিন ও একাডেমিক পরীক্ষার ক্যালেন্ডার' : 'Special Days & Exam Countdown'}
            </h1>
            <p className="text-xs text-secondary mt-0.5">
              {lang === 'bn'
                ? 'অর্ধবার্ষিক, বার্ষিক, টেস্ট, বোর্ড ও ভর্তি পরীক্ষার তারিখ ও কাউন্টডাউন রিমাইন্ডার।'
                : 'Track Half-Yearly, Annual, Pre-Test, Board & Admission exam dates with reminders.'}
            </p>
          </div>
        </div>
        {sorted.length > 0 && (
          <button
            type="button"
            onClick={() => exportIcs(sorted, 'bongo-pathshala-exams.ics')}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সব তারিখ ক্যালেন্ডারে (.ics)' : 'Export All (.ics)'}</span>
          </button>
        )}
      </div>

      {/* Hero Countdown Card */}
      {nextUpcoming && (() => {
        const cd = getCountdown(nextUpcoming.date, nextUpcoming.time);
        const meta = CATEGORY_META[nextUpcoming.category];
        return (
          <div className="glass-surface rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 border border-[var(--color-border-soft)]">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: meta.color }}>
                {lang === 'bn' ? 'পরবর্তী গুরুত্বপূর্ণ দিন' : 'Next Upcoming Milestone'} · {lang === 'bn' ? meta.bn : meta.en}
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-primary truncate">{nextUpcoming.title}</h2>
              <p className="text-xs text-secondary font-mono-num">
                {nextUpcoming.date} {nextUpcoming.time ? `· ${nextUpcoming.time}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="app-surface rounded-2xl px-4 py-2.5 text-center min-w-[74px]">
                <p className="text-2xl font-bold font-mono-num text-primary">{formatNum(cd.days, lang)}</p>
                <p className="text-[10px] text-muted">{lang === 'bn' ? 'দিন বাকি' : 'Days'}</p>
              </div>
              <div className="app-surface rounded-2xl px-4 py-2.5 text-center min-w-[74px]">
                <p className="text-2xl font-bold font-mono-num text-primary">{formatNum(cd.hours, lang)}</p>
                <p className="text-[10px] text-muted">{lang === 'bn' ? 'ঘণ্টা' : 'Hours'}</p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Quick Presets */}
      <div className="app-surface rounded-3xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-primary">
          <Sparkles className="w-4 h-4" />
          <span>{lang === 'bn' ? 'একাডেমিক পরীক্ষার দ্রুত টেমপ্লেট' : 'Quick Academic Exam Presets'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SPECIAL_DAY_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className="btn-secondary px-3 py-1.5 rounded-xl text-xs whitespace-nowrap cursor-pointer"
            >
              + {lang === 'bn' ? CATEGORY_META[p.category].bn : CATEGORY_META[p.category].en}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-4">
        {/* Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 app-surface rounded-3xl p-5 space-y-3.5 h-fit">
          <h2 className="text-sm font-bold text-primary">
            {editingId
              ? lang === 'bn' ? 'বিশেষ দিন সম্পাদনা' : 'Edit Special Day'
              : lang === 'bn' ? 'নতুন পরীক্ষা / বিশেষ দিন যোগ' : 'Add Exam / Special Day'}
          </h2>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lang === 'bn' ? 'যেমন: অর্ধবার্ষিক পরীক্ষা শুরু' : 'e.g. Half-Yearly Exam Starts'}
            className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-muted">{lang === 'bn' ? 'তারিখ' : 'Date'}</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="app-input w-full px-3 py-2.5 rounded-xl text-xs font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted">{lang === 'bn' ? 'সময়' : 'Time'}</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="app-input w-full px-3 py-2.5 rounded-xl text-xs font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-muted">{lang === 'bn' ? 'ধরন' : 'Category'}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SpecialDayCategory)}
                className="app-input w-full px-3 py-2.5 rounded-xl text-xs"
              >
                {Object.entries(CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'bn' ? v.bn : v.en}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted">{lang === 'bn' ? 'রিমাইন্ডার আগে' : 'Remind Before'}</label>
              <select
                value={leadMinutes}
                onChange={(e) => setLeadMinutes(Number(e.target.value))}
                className="app-input w-full px-3 py-2.5 rounded-xl text-xs"
              >
                <option value={10080}>{lang === 'bn' ? '৭ দিন আগে' : '7 days before'}</option>
                <option value={1440}>{lang === 'bn' ? '১ দিন আগে' : '1 day before'}</option>
                <option value={120}>{lang === 'bn' ? '২ ঘণ্টা আগে' : '2 hours before'}</option>
                <option value={0}>{lang === 'bn' ? 'ঠিক সময়ে' : 'At event time'}</option>
              </select>
            </div>
          </div>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={lang === 'bn' ? 'প্রস্তুতি নোট বা সিলেবাস রেঞ্জ (ঐচ্ছিক)' : 'Prep note or syllabus scope (optional)'}
            className="app-input w-full px-3.5 py-2 rounded-xl text-xs resize-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAlarmEnabled((v) => !v)}
              className={`px-3.5 py-2.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                alarmEnabled ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {alarmEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{alarmEnabled ? (lang === 'bn' ? 'রিমাইন্ডার চালু' : 'Reminder On') : lang === 'bn' ? 'বন্ধ' : 'Off'}</span>
            </button>
            <button
              type="submit"
              className="btn-primary flex-1 py-2.5 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
              <span>{editingId ? (lang === 'bn' ? 'আপডেট করুন' : 'Update') : lang === 'bn' ? 'তারিখ সংরক্ষণ' : 'Save Date'}</span>
            </button>
          </div>
        </form>

        {/* Timeline List */}
        <div className="lg:col-span-7 app-surface rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-primary">
            {lang === 'bn' ? 'সংরক্ষিত পরীক্ষার তালিকা' : 'Saved Academic Dates'}
          </h2>
          {sorted.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-primary">
                {lang === 'bn' ? 'কোনো বিশেষ দিন এখনো যোগ করা হয়নি।' : 'No exam dates saved yet.'}
              </p>
              <p className="text-xs text-muted">
                {lang === 'bn'
                  ? 'অর্ধবার্ষিক, বার্ষিক বা ভর্তি পরীক্ষার তারিখ যোগ করলে ড্যাশবোর্ডে কাউন্টডাউন দেখাবে।'
                  : 'Add an exam date to see live countdowns and reminders on your dashboard.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sorted.map((item) => {
                const cd = getCountdown(item.date, item.time);
                const meta = CATEGORY_META[item.category];
                return (
                  <div
                    key={item.id}
                    className={`app-surface-alt rounded-2xl p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                      cd.isPast ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-[11px] font-semibold" style={{ color: meta.color }}>
                        {lang === 'bn' ? meta.bn : meta.en} · <span className="font-mono-num">{item.date}</span>
                        {item.time ? ` · ${item.time}` : ''}
                      </p>
                      <h3 className="text-sm font-bold text-primary truncate">{item.title}</h3>
                      {item.note && <p className="text-[11px] text-secondary line-clamp-1">{item.note}</p>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right pr-1">
                        <p className="text-xs font-bold font-mono-num text-primary">
                          {cd.isToday
                            ? lang === 'bn' ? 'আজ!' : 'Today!'
                            : cd.isPast
                            ? lang === 'bn' ? 'শেষ' : 'Passed'
                            : lang === 'bn' ? `${formatNum(cd.days, lang)} দিন` : `${cd.days}d ${cd.hours}h`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setTitle(item.title);
                          setDate(item.date);
                          setTime(item.time || '09:00');
                          setCategory(item.category);
                          setNote(item.note || '');
                          setAlarmEnabled(item.alarmEnabled);
                          setLeadMinutes(item.leadMinutes);
                        }}
                        className="btn-secondary p-2 rounded-xl cursor-pointer"
                        aria-label="Edit date"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => exportIcs([item], `exam-${item.date}.ics`)}
                        className="btn-secondary p-2 rounded-xl cursor-pointer"
                        aria-label="Add to phone calendar"
                        title={lang === 'bn' ? 'ফোন ক্যালেন্ডারে যুক্ত (.ics)' : 'Add to Phone Calendar (.ics)'}
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                        className="btn-secondary p-2 rounded-xl cursor-pointer"
                        aria-label="Delete date"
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
  );
};
