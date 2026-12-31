import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CalendarClock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  FileCheck2,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { api } from '../../services/api';
import { MathText } from '../../components/MathText';
import { FocusShieldPanel } from '../../components/FocusShieldPanel';
import { formatNum } from '../../localization/translations';

type ToolTab = 'gpa' | 'countdown' | 'pomodoro' | 'shield' | 'cq';

interface SubjectRow {
  id: string;
  name: string;
  marks: number;
  isFourth?: boolean;
}

function marksToGradePoint(marks: number): { grade: string; point: number } {
  const m = Math.max(0, Math.min(100, marks));
  if (m >= 80) return { grade: 'A+', point: 5.0 };
  if (m >= 70) return { grade: 'A', point: 4.0 };
  if (m >= 60) return { grade: 'A-', point: 3.5 };
  if (m >= 50) return { grade: 'B', point: 3.0 };
  if (m >= 40) return { grade: 'C', point: 2.0 };
  if (m >= 33) return { grade: 'D', point: 1.0 };
  return { grade: 'F', point: 0.0 };
}

const DEFAULT_SUBJECTS: SubjectRow[] = [
  { id: '1', name: 'বাংলা / Bangla', marks: 82 },
  { id: '2', name: 'ইংরেজি / English', marks: 78 },
  { id: '3', name: 'গণিত / Mathematics', marks: 86 },
  { id: '4', name: 'আইসিটি / ICT', marks: 88 },
  { id: '5', name: 'পদার্থবিজ্ঞান / Physics', marks: 80 },
  { id: '6', name: 'রসায়ন / Chemistry', marks: 76 },
  { id: '7', name: 'জীববিজ্ঞান / Biology (4th)', marks: 84, isFourth: true },
];

export const BDStudentToolsView: React.FC = () => {
  const { lang, profile, showToast } = useApp();
  const [tab, setTab] = useState<ToolTab>('gpa');

  // GPA Calculator state
  const [rows, setRows] = useState<SubjectRow[]>(DEFAULT_SUBJECTS);
  const [newSubjName, setNewSubjName] = useState('');

  // Exam Countdown state
  const [targetName, setTargetName] = useState(
    profile?.targetExam || (lang === 'bn' ? 'SSC / HSC বোর্ড পরীক্ষা' : 'SSC / HSC Board Exam')
  );
  const [targetDate, setTargetDate] = useState(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('bp_exam_date') : null;
    if (saved) return saved;
    const d = new Date();
    d.setDate(d.getDate() + 90);
    return d.toISOString().slice(0, 10);
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Pomodoro Timer state
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [isBreak, setIsBreak] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [completedSessions, setCompletedSessions] = useState(0);

  // CQ (Creative Question) AI Evaluator state
  const [cqSubject, setCqSubject] = useState('Physics');
  const [cqStem, setCqStem] = useState('');
  const [cqAnswer, setCqAnswer] = useState('');
  const [cqBusy, setCqBusy] = useState(false);
  const [cqFeedback, setCqFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'countdown') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [tab]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (!isBreak) {
            setCompletedSessions((s) => s + 1);
            setIsBreak(true);
            showToast(lang === 'bn' ? 'ফোকাস সেশন সম্পন্ন! ছোট বিরতি নিন।' : 'Focus session complete! Take a short break.', 'success');
            return breakMinutes * 60;
          } else {
            setIsBreak(false);
            showToast(lang === 'bn' ? 'বিরতি শেষ — আবার শুরু করুন!' : 'Break over — ready to focus!', 'info');
            return focusMinutes * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, isBreak, breakMinutes, focusMinutes, lang, showToast]);

  // Real NCTB 5.00 GPA calculation with 4th subject optional bonus
  const mainSubjects = rows.filter((r) => !r.isFourth);
  const fourthSubject = rows.find((r) => r.isFourth);
  const hasFail = mainSubjects.some((r) => marksToGradePoint(r.marks).point === 0);
  const baseSum = mainSubjects.reduce((acc, r) => acc + marksToGradePoint(r.marks).point, 0);
  const fourthBonus = fourthSubject ? Math.max(0, marksToGradePoint(fourthSubject.marks).point - 2.0) : 0;
  const gpa =
    mainSubjects.length === 0
      ? 0
      : hasFail
      ? 0
      : Math.min(5.0, (baseSum + fourthBonus) / mainSubjects.length);
  const gpaGrade = hasFail
    ? 'F'
    : gpa >= 5.0
    ? 'A+'
    : gpa >= 4.0
    ? 'A'
    : gpa >= 3.5
    ? 'A-'
    : gpa >= 3.0
    ? 'B'
    : gpa >= 2.0
    ? 'C'
    : gpa >= 1.0
    ? 'D'
    : 'F';

  // Countdown math
  const targetMs = new Date(`${targetDate}T09:00:00`).getTime();
  const diffMs = Math.max(0, targetMs - nowMs);
  const daysLeft = Math.floor(diffMs / 86400000);
  const hoursLeft = Math.floor((diffMs % 86400000) / 3600000);
  const minsLeft = Math.floor((diffMs % 3600000) / 60000);
  const secsLeft = Math.floor((diffMs % 60000) / 1000);

  const totalDur = (isBreak ? breakMinutes : focusMinutes) * 60;
  const ringPct = totalDur > 0 ? ((totalDur - secondsLeft) / totalDur) * 100 : 0;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const tabs: { id: ToolTab; bn: string; en: string; icon: React.ElementType }[] = [
    { id: 'gpa', bn: 'GPA ক্যালকুলেটর', en: 'BD GPA Calc', icon: Calculator },
    { id: 'countdown', bn: 'পরীক্ষা কাউন্টডাউন', en: 'Countdown', icon: CalendarClock },
    { id: 'pomodoro', bn: 'ফোকাস টাইমার', en: 'Focus Timer', icon: Timer },
    { id: 'shield', bn: 'ফোকাস শিল্ড ও স্টাডি মোড', en: 'Focus Shield', icon: Shield },
    { id: 'cq', bn: 'সৃজনশীল (CQ) চেকার', en: 'CQ Evaluator', icon: FileCheck2 },
  ];

  const evaluateCQ = async () => {
    if (!cqStem.trim() || !cqAnswer.trim() || cqBusy) return;
    setCqBusy(true);
    setCqFeedback(null);
    try {
      const res = await api.evaluateWritten({
        question: cqStem.trim(),
        studentAnswer: cqAnswer.trim(),
        subject: cqSubject,
        language: lang,
      });
      setCqFeedback(res.feedback);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Evaluation failed.', 'error');
    } finally {
      setCqBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-page-in">
      <div className="app-surface rounded-3xl p-5 sm:p-6 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl btn-primary flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" strokeWidth={2} />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-primary">
            {lang === 'bn' ? 'বাংলাদেশী শিক্ষার্থী টুলকিট' : 'Bangladesh Student Toolkit'}
          </h1>
          <p className="text-xs text-muted mt-0.5">
            {lang === 'bn'
              ? 'NCTB ৪র্থ বিষয়সহ GPA হিসাব, পরীক্ষার কাউন্টডাউন, পমোডোরো ফোকাস ও AI সৃজনশীল (CQ) মূল্যায়ন।'
              : 'Real NCTB 4th-subject GPA calculator, exam countdown, Pomodoro focus timer, and AI CQ checker.'}
          </p>
        </div>
      </div>

      {/* Liquid Glass Segmented Tab Control */}
      <div className="glass-surface rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                active ? 'btn-primary' : 'text-secondary hover:text-primary font-medium'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={2} />
              <span>{lang === 'bn' ? item.bn : item.en}</span>
            </button>
          );
        })}
      </div>

      {/* BD GPA CALCULATOR */}
      {tab === 'gpa' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 app-surface rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-primary">
                {lang === 'bn' ? 'SSC / HSC / দাখিল / আলিম GPA (৫.০০ স্কেল)' : 'SSC / HSC / Dakhil / Alim GPA (5.00 Scale)'}
              </h2>
              <span className="text-[11px] font-medium text-muted">
                {lang === 'bn' ? '৪র্থ বিষয়ের (পয়েন্ট − ২.০০) নিয়ম যুক্ত' : 'Includes 4th subject bonus (pt − 2.00)'}
              </span>
            </div>

            <div className="space-y-2.5">
              {rows.map((row) => {
                const gp = marksToGradePoint(row.marks);
                return (
                  <div key={row.id} className="app-surface-alt rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) =>
                        setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))
                      }
                      className="app-input flex-1 min-w-[140px] px-3 py-2 rounded-xl text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={row.marks}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, marks: Math.min(100, Math.max(0, Number(e.target.value))) } : r))
                        )
                      }
                      className="app-input w-20 px-3 py-2 rounded-xl text-xs text-center tabular-nums"
                    />
                    <span className="w-16 text-center text-xs font-semibold tabular-nums text-primary">
                      {gp.grade} ({gp.point.toFixed(1)})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRows((prev) => prev.map((r) => ({ ...r, isFourth: r.id === row.id ? !r.isFourth : false })))
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer ${
                        row.isFourth ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {lang === 'bn' ? '৪র্থ' : '4th'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                      className="p-1.5 text-muted hover:text-red-500 cursor-pointer"
                      aria-label="Remove subject"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2 pt-2">
              <input
                type="text"
                value={newSubjName}
                onChange={(e) => setNewSubjName(e.target.value)}
                placeholder={lang === 'bn' ? 'নতুন বিষয় যোগ করুন...' : 'Add another subject...'}
                className="app-input flex-1 px-3.5 py-2.5 rounded-xl text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSubjName.trim()) return;
                  setRows((prev) => [...prev, { id: String(Date.now()), name: newSubjName.trim(), marks: 75 }]);
                  setNewSubjName('');
                }}
                className="btn-secondary px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'যোগ' : 'Add'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 glass-surface rounded-3xl p-6 text-center space-y-4">
            <p className="text-xs font-medium text-muted">{lang === 'bn' ? 'আনুমানিক চূড়ান্ত GPA' : 'Calculated GPA'}</p>
            <div className="text-5xl font-bold text-primary tabular-nums">{gpa.toFixed(2)}</div>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full app-surface-alt text-sm font-semibold text-primary">
              <span>{lang === 'bn' ? 'গ্রেড:' : 'Grade:'} {gpaGrade}</span>
            </div>
            <div className="text-xs text-secondary space-y-1 pt-3 border-t app-border text-left">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'মূল বিষয়' : 'Core subjects'}</span>
                <span className="tabular-nums font-semibold">{formatNum(mainSubjects.length, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>{lang === 'bn' ? '৪র্থ বিষয় বোনাস' : '4th subject bonus'}</span>
                <span className="tabular-nums font-semibold">+{fourthBonus.toFixed(2)}</span>
              </div>
              {hasFail && (
                <p className="text-[11px] font-semibold pt-1" style={{ color: 'var(--status-err)' }}>
                  {lang === 'bn' ? 'এক বা একাধিক মূল বিষয়ে অকৃতকার্য (F)।' : 'One or more core subjects below 33 marks (F).'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EXAM COUNTDOWN */}
      {tab === 'countdown' && (
        <div className="app-surface rounded-3xl p-6 sm:p-8 space-y-6 max-w-3xl">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">{lang === 'bn' ? 'পরীক্ষার নাম' : 'Exam Name'}</label>
              <input
                type="text"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                className="app-input w-full px-4 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">{lang === 'bn' ? 'পরীক্ষার তারিখ' : 'Target Date'}</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => {
                  setTargetDate(e.target.value);
                  window.localStorage.setItem('bp_exam_date', e.target.value);
                }}
                className="app-input w-full px-4 py-2.5 rounded-xl text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="text-center space-y-2 py-2">
            <p className="text-sm font-medium text-secondary">{targetName}</p>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-4 max-w-xl mx-auto">
              {[
                { label: lang === 'bn' ? 'দিন' : 'Days', val: daysLeft },
                { label: lang === 'bn' ? 'ঘণ্টা' : 'Hours', val: hoursLeft },
                { label: lang === 'bn' ? 'মিনিট' : 'Min', val: minsLeft },
                { label: lang === 'bn' ? 'সেকেন্ড' : 'Sec', val: secsLeft },
              ].map((u) => (
                <div key={u.label} className="glass-surface rounded-2xl p-4 sm:p-5">
                  <div className="text-2xl sm:text-4xl font-bold text-primary tabular-nums">{formatNum(u.val, lang)}</div>
                  <div className="text-[11px] font-medium text-muted mt-1">{u.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* POMODORO FOCUS TIMER */}
      {tab === 'pomodoro' && (
        <div className="app-surface rounded-3xl p-6 sm:p-8 max-w-xl text-center space-y-6">
          <div className="flex justify-center gap-2">
            {[
              { f: 25, b: 5, label: '25 / 5' },
              { f: 50, b: 10, label: '50 / 10' },
              { f: 15, b: 3, label: '15 / 3' },
            ].map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  setRunning(false);
                  setIsBreak(false);
                  setFocusMinutes(p.f);
                  setBreakMinutes(p.b);
                  setSecondsLeft(p.f * 60);
                }}
                className={`px-4 py-2 rounded-xl text-xs cursor-pointer ${focusMinutes === p.f ? 'btn-primary' : 'btn-secondary'}`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div
            className="w-52 h-52 mx-auto rounded-full flex items-center justify-center p-2.5"
            style={{
              background: `conic-gradient(var(--accent) ${ringPct}%, var(--border-subtle) ${ringPct}%)`,
            }}
          >
            <div className="w-full h-full rounded-full glass-surface flex flex-col items-center justify-center">
              <span className="text-xs font-medium text-muted">
                {isBreak ? (lang === 'bn' ? 'বিরতি' : 'Break') : (lang === 'bn' ? 'পড়ার সময়' : 'Focus')}
              </span>
              <span className="text-4xl font-bold text-primary font-mono-num mt-1">
                {mm}:{ss}
              </span>
            </div>
          </div>

          <div className="flex justify-center gap-3">
            <button
              onClick={() => setRunning((r) => !r)}
              className="btn-primary px-7 py-2.5 rounded-2xl text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{running ? (lang === 'bn' ? 'বিরতি' : 'Pause') : lang === 'bn' ? 'শুরু' : 'Start'}</span>
            </button>
            <button
              onClick={() => {
                setRunning(false);
                setIsBreak(false);
                setSecondsLeft(focusMinutes * 60);
              }}
              className="btn-secondary p-2.5 rounded-2xl cursor-pointer"
              aria-label="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-muted tabular-nums">
            {lang === 'bn' ? `আজ সম্পন্ন সেশন: ${formatNum(completedSessions, lang)}` : `Completed sessions today: ${completedSessions}`}
          </p>
        </div>
      )}

      {/* FOCUS SHIELD & STUDY MODE */}
      {tab === 'shield' && <FocusShieldPanel />}

      {/* CQ (CREATIVE QUESTION) AI CHECKER */}
      {tab === 'cq' && (
        <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-4 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'সৃজনশীল (CQ) উত্তর মূল্যায়নকারী' : 'Creative Question (CQ) AI Evaluator'}
            </h2>
            <select
              value={cqSubject}
              onChange={(e) => setCqSubject(e.target.value)}
              className="app-input px-3.5 py-2 rounded-xl text-xs"
            >
              {['Physics', 'Chemistry', 'Biology', 'Bangla', 'English', 'ICT', 'Economics', 'Accounting'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={cqStem}
            onChange={(e) => setCqStem(e.target.value)}
            placeholder={lang === 'bn' ? 'উদ্দীপক ও প্রশ্ন (ক/খ/গ/ঘ) এখানে লিখুন...' : 'Paste the CQ stem and question (a/b/c/d)...'}
            className="app-input w-full px-4 py-3 rounded-2xl text-sm"
          />
          <textarea
            rows={5}
            value={cqAnswer}
            onChange={(e) => setCqAnswer(e.target.value)}
            placeholder={lang === 'bn' ? 'আপনার লেখা উত্তর এখানে লিখুন...' : 'Write your answer here for structured AI practice feedback...'}
            className="app-input w-full px-4 py-3 rounded-2xl text-sm"
          />
          <button
            disabled={cqBusy || !cqStem.trim() || !cqAnswer.trim()}
            onClick={() => void evaluateCQ()}
            className="btn-primary px-6 py-2.5 rounded-2xl text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{cqBusy ? (lang === 'bn' ? 'মূল্যায়ন হচ্ছে...' : 'Evaluating...') : lang === 'bn' ? 'নম্বর ও মতামত পান' : 'Evaluate Answer'}</span>
          </button>

          {cqFeedback && (
            <div className="app-surface-alt rounded-2xl p-5 text-sm">
              <MathText text={cqFeedback} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
