import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  ImagePlus,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  api,
  type CqGradeResult,
  type CqPaperData,
  type CqSlideItem,
  type CqSolutionResult,
} from '../services/api';
import { CqDiagramSvg } from './CqDiagramSvg';
import { AVAILABLE_YEARS } from '../data/testPapersCatalog';
import { formatNum } from '../localization/translations';

interface CqPaperImageModalProps {
  open: boolean;
  onClose: () => void;
  defaultExam?: string;
  defaultSubject?: string;
  defaultYear?: number;
}

type ModalStage = 'setup' | 'slides' | 'summary';

type SlideProgress = {
  status: 'pending' | 'graded' | 'revealed';
  awarded: number;
  maxMarks: number;
  photoDataUrl?: string;
  photoMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  studentNote?: string;
  grade?: CqGradeResult;
  solution?: CqSolutionResult;
};

const QUICK_COUNTS = [1, 3, 5, 8, 10, 12, 15];

const EXAM_OPTIONS = [
  'HSC',
  'SSC',
  'Alim',
  'Dakhil',
  'Class 9–10',
  'Class 6–8',
  'BUET Written',
  'DU Written',
  'Medical Prep',
  'BCS Written',
];

const BOARD_OPTIONS = [
  'Dhaka Board',
  'Rajshahi Board',
  'Chattogram Board',
  'Cumilla Board',
  'Jashore Board',
  'Sylhet Board',
  'Dinajpur Board',
  'Barishal Board',
  'Mymensingh Board',
  'Madrasah Board',
  'Technical Board',
  'Notre Dame College',
  'Rajuk Uttara Model College',
  'Viqarunnisa Noon College',
  'Cadet College Test',
  'BUET / DU Model',
];

const SUBJECT_PRESETS: Record<string, string[]> = {
  science: ['Physics', 'Chemistry', 'Higher Math', 'Biology', 'ICT', 'Bangla', 'English'],
  business: ['Accounting', 'Finance & Banking', 'Business Org', 'Economics', 'ICT', 'Bangla', 'English'],
  humanities: ['Economics', 'Civics', 'History', 'Geography', 'Sociology', 'ICT', 'Bangla', 'English'],
  default: ['Physics', 'Mathematics', 'Chemistry', 'Biology', 'ICT', 'Bangla', 'English', 'Accounting', 'Economics'],
};

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

function getBdGrade(pct: number): { grade: string; gpa: string } {
  if (pct >= 80) return { grade: 'A+', gpa: '5.00' };
  if (pct >= 70) return { grade: 'A', gpa: '4.00' };
  if (pct >= 60) return { grade: 'A-', gpa: '3.50' };
  if (pct >= 50) return { grade: 'B', gpa: '3.00' };
  if (pct >= 40) return { grade: 'C', gpa: '2.00' };
  if (pct >= 33) return { grade: 'D', gpa: '1.00' };
  return { grade: 'F', gpa: '0.00' };
}

/** Resize & compress handwritten photo client-side so uploads are fast and low-memory. */
async function compressImageFile(
  file: File
): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({ dataUrl, mimeType: 'image/jpeg' });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const CqPaperImageModal: React.FC<CqPaperImageModalProps> = ({
  open,
  onClose,
  defaultExam,
  defaultSubject,
  defaultYear,
}) => {
  const { lang, profile } = useApp();
  const isBn = lang === 'bn';

  const groupKey = useMemo(() => {
    const g = (profile?.groupName || '').toLowerCase();
    if (g.includes('science')) return 'science';
    if (g.includes('business') || g.includes('commerce')) return 'business';
    if (g.includes('human') || g.includes('arts')) return 'humanities';
    return 'default';
  }, [profile?.groupName]);

  const subjectChoices = SUBJECT_PRESETS[groupKey] || SUBJECT_PRESETS.default;

  // Setup state
  const [stage, setStage] = useState<ModalStage>('setup');
  const [examType, setExamType] = useState<string>(defaultExam || 'HSC');
  const [boardOrUni, setBoardOrUni] = useState<string>(
    profile?.educationBoard ? `${profile.educationBoard} Board` : 'Dhaka Board'
  );
  const [year, setYear] = useState<number>(defaultYear || 2025);
  const [subject, setSubject] = useState<string>(defaultSubject || subjectChoices[0] || 'Physics');
  const [count, setCount] = useState<number>(5);
  const [includeDiagrams, setIncludeDiagrams] = useState<boolean>(true);
  const [difficulty, setDifficulty] = useState<
    'board_standard' | 'supplement_hard' | 'pre_test' | 'admission_written'
  >('board_standard');
  const [chapter, setChapter] = useState<string>('');
  const [customWish, setCustomWish] = useState<string>('');

  // Async state
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [paper, setPaper] = useState<CqPaperData | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progressMap, setProgressMap] = useState<Record<number, SlideProgress>>({});

  // Timer state (যত নাম্বারের তত মিনিট: 10 marks = 10 min per CQ)
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [totalTimerSeconds, setTotalTimerSeconds] = useState(0);
  const [timeUp, setTimeUp] = useState(false);

  // Per-slide action states
  const [gradingIndex, setGradingIndex] = useState<number | null>(null);
  const [loadingSolIndex, setLoadingSolIndex] = useState<number | null>(null);
  const [confirmRevealIndex, setConfirmRevealIndex] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Sync defaults when modal opens fresh
  useEffect(() => {
    if (!open) return;
    if (stage === 'setup') {
      if (defaultExam) setExamType(defaultExam);
      if (defaultSubject) setSubject(defaultSubject);
      if (defaultYear) setYear(defaultYear);
    }
  }, [open, defaultExam, defaultSubject, defaultYear, stage]);

  // Countdown timer during active slides
  useEffect(() => {
    if (!open || stage !== 'slides' || remainingSeconds <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setTimeUp(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, stage, remainingSeconds > 0]);

  const currentCq: CqSlideItem | undefined = paper?.cqs[currentIndex];
  const currentProgress: SlideProgress = progressMap[currentIndex] || {
    status: 'pending',
    awarded: 0,
    maxMarks: 10,
  };

  const totals = useMemo(() => {
    const cqs = paper?.cqs || [];
    const maxMarks = cqs.length * 10;
    let obtained = 0;
    let graded = 0;
    let revealed = 0;
    let pending = 0;
    cqs.forEach((_, idx) => {
      const p = progressMap[idx];
      if (!p || p.status === 'pending') pending += 1;
      else if (p.status === 'graded') {
        graded += 1;
        obtained += p.awarded;
      } else if (p.status === 'revealed') {
        revealed += 1;
      }
    });
    const roundedObtained = Math.round(obtained * 2) / 2;
    const pct = maxMarks > 0 ? Math.round((roundedObtained / maxMarks) * 100) : 0;
    return {
      maxMarks,
      obtained: roundedObtained,
      graded,
      revealed,
      pending,
      pct,
      ...getBdGrade(pct),
    };
  }, [paper, progressMap]);

  if (!open) return null;

  const handleGenerate = async () => {
    const safeCount = Math.max(1, Math.min(15, Math.round(count) || 5));
    setGenerating(true);
    setGenError(null);
    setActionError(null);
    try {
      const res = await api.generateCqPaper({
        examType,
        boardOrUni,
        year,
        subject: subject.trim() || 'Physics',
        chapter: chapter.trim() || undefined,
        customWish: customWish.trim() || undefined,
        count: safeCount,
        includeDiagrams,
        difficulty,
        classLevel: profile?.classId || examType,
        group: profile?.groupName || undefined,
        board: profile?.educationBoard || undefined,
        targetExam: profile?.targetExam || undefined,
        language: lang,
      });
      const totalMins = res.paper.totalMinutes || res.paper.cqs.length * 10;
      setPaper(res.paper);
      setProgressMap({});
      setCurrentIndex(0);
      setTotalTimerSeconds(totalMins * 60);
      setRemainingSeconds(totalMins * 60);
      setTimeUp(false);
      setConfirmRevealIndex(null);
      setStage('slides');
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'সৃজনশীল স্লাইড তৈরি করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not generate CQ slides. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setActionError(null);
    try {
      const compressed = await compressImageFile(file);
      setProgressMap((prev) => {
        const existing = prev[currentIndex] || { status: 'pending', awarded: 0, maxMarks: 10 };
        return {
          ...prev,
          [currentIndex]: {
            ...existing,
            photoDataUrl: compressed.dataUrl,
            photoMimeType: compressed.mimeType,
          },
        };
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'ছবিটি প্রসেস করা যায়নি।'
          : 'Could not process the selected image.'
      );
    }
  };

  const removeSelectedPhoto = () => {
    setProgressMap((prev) => {
      const existing = prev[currentIndex];
      if (!existing) return prev;
      return {
        ...prev,
        [currentIndex]: {
          ...existing,
          photoDataUrl: undefined,
          photoMimeType: undefined,
        },
      };
    });
  };

  const handleGradePhoto = async () => {
    if (!paper || !currentCq || !currentProgress.photoDataUrl || !currentProgress.photoMimeType) return;
    if (currentProgress.status === 'revealed') return;
    setGradingIndex(currentIndex);
    setActionError(null);
    try {
      const res = await api.gradeCqImage({
        imageBase64: currentProgress.photoDataUrl,
        mimeType: currentProgress.photoMimeType,
        subject: paper.subjectTitle || subject,
        examType: paper.examType || examType,
        chapter: currentCq.chapter,
        stimulus: currentCq.stimulus,
        questions: currentCq.questions,
        studentNote: currentProgress.studentNote?.trim() || undefined,
        language: lang,
      });
      setProgressMap((prev) => {
        const existing = prev[currentIndex] || { status: 'pending', awarded: 0, maxMarks: 10 };
        return {
          ...prev,
          [currentIndex]: {
            ...existing,
            status: 'graded',
            awarded: res.result.totalMarks,
            maxMarks: res.result.maxMarks || 10,
            grade: res.result,
          },
        };
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'খাতা যাচাই করা যায়নি। পরিষ্কার ছবি দিয়ে আবার চেষ্টা করুন।'
          : 'Could not grade the answer photo. Please try a clearer image.'
      );
    } finally {
      setGradingIndex(null);
    }
  };

  const handleConfirmRevealSolution = async (index: number, keepGradedScore: boolean) => {
    if (!paper) return;
    const cq = paper.cqs[index];
    if (!cq) return;
    setConfirmRevealIndex(null);
    setActionError(null);
    setLoadingSolIndex(index);
    try {
      const sol = await api.getCqSolution({
        subject: paper.subjectTitle || subject,
        examType: paper.examType || examType,
        chapter: cq.chapter,
        stimulus: cq.stimulus,
        questions: cq.questions,
        language: lang,
      });
      setProgressMap((prev) => {
        const existing = prev[index] || { status: 'pending', awarded: 0, maxMarks: 10 };
        return {
          ...prev,
          [index]: {
            ...existing,
            status: keepGradedScore && existing.status === 'graded' ? 'graded' : 'revealed',
            awarded: keepGradedScore && existing.status === 'graded' ? existing.awarded : 0,
            maxMarks: existing.maxMarks || 10,
            solution: { solutions: sol.solutions, keyTakeaway: sol.keyTakeaway },
          },
        };
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'সমাধান আনা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not load model solution. Please try again.'
      );
    } finally {
      setLoadingSolIndex(null);
    }
  };

  const goToSlide = (idx: number) => {
    if (!paper) return;
    const clamped = Math.max(0, Math.min(paper.cqs.length - 1, idx));
    setCurrentIndex(clamped);
    setConfirmRevealIndex(null);
    setActionError(null);
  };

  const startNewSet = () => {
    setStage('setup');
    setPaper(null);
    setProgressMap({});
    setCurrentIndex(0);
    setConfirmRevealIndex(null);
    setActionError(null);
    setGenError(null);
    setTimeUp(false);
  };

  const isLowTime = remainingSeconds > 0 && remainingSeconds <= 120;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'CQ স্লাইড পরীক্ষা ও খাতা যাচাই' : 'CQ Slide Exam & Grading Studio'}
    >
      <div className="app-surface w-full max-w-4xl max-h-[94vh] rounded-3xl flex flex-col overflow-hidden shadow-2xl border app-border">
        {/* Top Modal Header */}
        <header className="px-4 sm:px-6 py-3.5 border-b app-border flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-primary truncate flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>
                {isBn
                  ? 'CQ স্লাইড স্টুডিও (চিত্র সহ + খাতা যাচাই)'
                  : 'CQ Slide Studio (Diagrams + Photo Grading)'}
              </span>
            </h2>
            <p className="text-[11px] text-muted truncate">
              {stage === 'setup'
                ? isBn
                  ? 'হালকা ভেক্টর চিত্র সহ একটি একটি করে স্লাইডে পরীক্ষা দিন — কোনো ভারী ছবি ক্যাশ নেই'
                  : 'Lightweight SVG diagrams in interactive slides — zero heavy image cache'
                : paper
                ? `${paper.subjectTitle} · ${paper.examType} · ${paper.boardOrUni}`
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-secondary p-2 rounded-xl shrink-0 cursor-pointer"
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* STAGE 1: SETUP */}
          {stage === 'setup' && (
            <div className="space-y-4">
              <div className="app-surface-alt rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border app-border">
                <div className="text-xs text-secondary leading-relaxed">
                  {isBn ? (
                    <>
                      প্রতিটি সৃজনশীলের নম্বর <strong className="text-primary">১০</strong> এবং সময়{' '}
                      <strong className="text-primary">১০ মিনিট</strong>। আপনার নির্বাচিত{' '}
                      <strong className="text-primary">{formatNum(count, lang)}টি</strong> প্রশ্নের জন্য মোট{' '}
                      <strong style={{ color: 'var(--accent)' }}>{formatNum(count * 10, lang)} নম্বর</strong> ও{' '}
                      <strong style={{ color: 'var(--accent)' }}>{formatNum(count * 10, lang)} মিনিট</strong> সময় পাবেন।
                    </>
                  ) : (
                    <>
                      Each CQ carries <strong className="text-primary">10 marks</strong> &{' '}
                      <strong className="text-primary">10 minutes</strong>. Selected{' '}
                      <strong className="text-primary">{count} CQs</strong> ={' '}
                      <strong style={{ color: 'var(--accent)' }}>{count * 10} marks</strong> /{' '}
                      <strong style={{ color: 'var(--accent)' }}>{count * 10} min</strong>.
                    </>
                  )}
                </div>
                <div
                  className="px-3 py-1.5 rounded-xl text-xs font-extrabold tabular-nums text-white shrink-0"
                  style={{ background: 'var(--accent)' }}
                >
                  {formatNum(count * 10, lang)} {isBn ? 'নম্বর' : 'marks'} · {formatNum(count * 10, lang)}{' '}
                  {isBn ? 'মিনিট' : 'min'}
                </div>
              </div>

              {/* Exact Count Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-primary">
                    {isBn ? 'কতটি সৃজনশীল প্রশ্ন (CQ) চান? (১–১৫)' : 'How many CQs do you want? (1–15)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCount((c) => Math.max(1, c - 1))}
                      className="btn-secondary w-7 h-7 rounded-lg text-sm font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={count}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) setCount(Math.max(1, Math.min(15, Math.round(val))));
                      }}
                      className="w-12 text-center app-input rounded-lg py-1 text-xs font-extrabold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setCount((c) => Math.min(15, c + 1))}
                      className="btn-secondary w-7 h-7 rounded-lg text-sm font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                        count === n ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {formatNum(n, lang)} {isBn ? 'টি' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-secondary">{isBn ? 'পরীক্ষা / শ্রেণি' : 'Exam / Class'}</span>
                  <select
                    value={examType}
                    onChange={(e) => setExamType(e.target.value)}
                    className="w-full app-input rounded-xl px-3 py-2.5 text-xs font-semibold"
                  >
                    {EXAM_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-secondary">{isBn ? 'বোর্ড / প্রতিষ্ঠান' : 'Board / College'}</span>
                  <select
                    value={boardOrUni}
                    onChange={(e) => setBoardOrUni(e.target.value)}
                    className="w-full app-input rounded-xl px-3 py-2.5 text-xs font-semibold"
                  >
                    {BOARD_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-secondary">{isBn ? 'সাল (প্যাটার্ন)' : 'Year Pattern'}</span>
                  <select
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full app-input rounded-xl px-3 py-2.5 text-xs font-semibold"
                  >
                    {AVAILABLE_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {formatNum(y, lang)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 sm:col-span-2 lg:col-span-1">
                  <span className="text-[11px] font-bold text-secondary">{isBn ? 'বিষয়' : 'Subject'}</span>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={isBn ? 'যেমন: Physics / পদার্থবিজ্ঞান' : 'e.g. Physics'}
                    className="w-full app-input rounded-xl px-3 py-2.5 text-xs font-semibold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-secondary">{isBn ? 'মান / কঠিনতা' : 'Standard / Difficulty'}</span>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                    className="w-full app-input rounded-xl px-3 py-2.5 text-xs font-semibold"
                  >
                    <option value="board_standard">{isBn ? 'বোর্ড স্ট্যান্ডার্ড' : 'Board Standard'}</option>
                    <option value="supplement_hard">{isBn ? 'সাপ্লিমেন্ট / শীর্ষ কলেজ' : 'Supplement / Top College'}</option>
                    <option value="pre_test">{isBn ? 'প্রি-টেস্ট / টেস্ট' : 'Pre-Test / Test'}</option>
                    <option value="admission_written">{isBn ? 'ভর্তি লিখিত মান' : 'Admission Written'}</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-secondary">
                    {isBn ? 'অধ্যায় ফোকাস (ঐচ্ছিক)' : 'Chapter Focus (Optional)'}
                  </span>
                  <input
                    type="text"
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    placeholder={isBn ? 'ফাঁকা রাখলে বিভিন্ন অধ্যায় থেকে' : 'Blank = diverse chapters'}
                    className="w-full app-input rounded-xl px-3 py-2.5 text-xs"
                  />
                </label>
              </div>

              {/* Quick Subject Chips */}
              <div className="flex flex-wrap gap-1.5">
                {subjectChoices.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubject(sub)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      subject.toLowerCase() === sub.toLowerCase() ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-secondary">
                  {isBn ? 'বিশেষ চাহিদা (ঐচ্ছিক)' : 'Custom Instruction (Optional)'}
                </span>
                <input
                  type="text"
                  value={customWish}
                  onChange={(e) => setCustomWish(e.target.value)}
                  placeholder={
                    isBn
                      ? 'যেমন: সার্কিট ও ভেক্টর চিত্রসহ, গাণিতিক সমস্যা বেশি...'
                      : 'e.g. include circuit & vector diagrams, more numerical problems...'
                  }
                  className="w-full app-input rounded-xl px-3 py-2.5 text-xs"
                />
              </label>

              {/* Diagram Toggle */}
              <label className="flex items-center justify-between gap-3 app-surface-alt rounded-2xl px-4 py-3 border app-border cursor-pointer">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-primary">
                    {isBn ? 'চিত্র সহ উদ্দীপক যুক্ত করুন (SVG ভেক্টর)' : 'Include Diagram Stimuli (SVG Vector)'}
                  </div>
                  <div className="text-[11px] text-muted">
                    {isBn
                      ? 'পদার্থ, গণিত, রসায়ন, জীববিজ্ঞান ও অর্থনীতির চিত্র হালকা ভেক্টরে তৈরি হবে — ক্যাশ জমবে না।'
                      : 'Crisp physics, math, chemistry & economics figures in tiny vector code — zero cache bloat.'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={includeDiagrams}
                  onChange={(e) => setIncludeDiagrams(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 shrink-0"
                />
              </label>

              {genError && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{genError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="btn-primary w-full py-3 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {isBn
                        ? `${formatNum(count, lang)}টি সৃজনশীল স্লাইড তৈরি হচ্ছে...`
                        : `Creating ${count} CQ slides...`}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isBn
                        ? `${formatNum(count, lang)}টি CQ স্লাইড পরীক্ষা শুরু করুন`
                        : `Start ${count}-CQ Slide Exam`}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* STAGE 2: SLIDE RUNNER */}
          {stage === 'slides' && paper && currentCq && (
            <div className="space-y-4">
              {/* Live Timer & Score Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 app-surface-alt rounded-2xl p-3 border app-border">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl text-xs font-extrabold btn-primary tabular-nums">
                    {isBn ? 'স্লাইড' : 'Slide'} {formatNum(currentIndex + 1, lang)} /{' '}
                    {formatNum(paper.cqs.length, lang)}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold tabular-nums inline-flex items-center gap-1.5 ${
                      timeUp
                        ? 'bg-rose-600 text-white'
                        : isLowTime
                        ? 'bg-amber-500 text-white animate-pulse'
                        : 'bg-slate-900/5 dark:bg-white/10 text-primary'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{timeUp ? (isBn ? 'সময় শেষ' : 'Time Up') : formatClock(remainingSeconds)}</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-xl text-xs font-bold text-primary bg-emerald-500/15 tabular-nums inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    {formatNum(totals.obtained, lang)} / {formatNum(totals.maxMarks, lang)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStage('summary')}
                    className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                  >
                    {isBn ? 'ফলাফল দেখুন' : 'View Summary'}
                  </button>
                  <button
                    type="button"
                    onClick={startNewSet}
                    className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isBn ? 'নতুন সেট' : 'New Set'}</span>
                  </button>
                </div>
              </div>

              {timeUp && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>
                    {isBn
                      ? 'নির্ধারিত সময় শেষ! আপনার লেখা খাতা যাচাই করে নিন অথবা ফলাফল দেখুন।'
                      : 'Time is up! Grade any remaining written photo or view your summary.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStage('summary')}
                    className="px-3 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    {isBn ? 'ফলাফল' : 'Summary'}
                  </button>
                </div>
              )}

              {/* Question Slide Card */}
              <article
                className="rounded-3xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900/75 p-4 sm:p-6 space-y-4 shadow-sm"
                style={{ fontFamily: "'Noto Sans Bengali', system-ui, sans-serif" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b app-border pb-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className="px-2.5 py-1 rounded-lg text-xs font-extrabold text-white shrink-0"
                      style={{ background: 'var(--accent)' }}
                    >
                      {isBn ? `প্রশ্ন নং ${formatNum(currentCq.number, lang)}` : `CQ #${currentCq.number}`}
                    </span>
                    <span className="text-xs font-bold text-primary truncate">{currentCq.chapter}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-muted px-2 py-0.5 rounded-lg bg-slate-500/10">
                      {isBn ? '১০ নম্বর · ১০ মিনিট' : '10 marks · 10 min'}
                    </span>
                    {currentProgress.status === 'graded' && (
                      <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {formatNum(currentProgress.awarded, lang)}/{formatNum(currentProgress.maxMarks, lang)}
                      </span>
                    )}
                    {currentProgress.status === 'revealed' && (
                      <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        {isBn ? 'সমাধান দেখা হয়েছে · ০ নম্বর' : 'Revealed · 0 marks'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Stimulus + Optional Vector Diagram */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-muted">{currentCq.sourceStyle}</p>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-primary whitespace-pre-line font-medium">
                    {currentCq.stimulus}
                  </p>
                  {currentCq.diagram ? <CqDiagramSvg diagram={currentCq.diagram} /> : null}
                </div>

                {/* Parts ক, খ, গ, ঘ */}
                <div className="space-y-2.5 pt-2 border-t app-border">
                  {currentCq.questions.map((q, qi) => (
                    <div
                      key={qi}
                      className="flex items-start justify-between gap-3 py-1.5 text-sm leading-relaxed text-primary"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-extrabold shrink-0" style={{ color: 'var(--accent)' }}>
                          {q.part})
                        </span>
                        <span className="font-medium whitespace-pre-line">{q.text}</span>
                      </div>
                      <span className="font-extrabold text-xs px-2 py-0.5 rounded-md bg-slate-500/10 text-secondary shrink-0 tabular-nums">
                        {q.marks}
                      </span>
                    </div>
                  ))}
                </div>
              </article>

              {actionError && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Handwritten Answer Upload & Grading Panel */}
              <section className="app-surface-alt rounded-2xl p-4 space-y-3 border app-border">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-primary">
                      {isBn ? 'আপনার লেখা খাতার ছবি আপলোড করে যাচাই করুন' : 'Upload Handwritten Answer Photo for Grading'}
                    </h3>
                    <p className="text-[11px] text-muted">
                      {currentProgress.status === 'revealed'
                        ? isBn
                          ? 'এই প্রশ্নের সমাধান আগে দেখা হয়েছে, তাই এতে আর নম্বর পাওয়া যাবে না (০/১০)।'
                          : 'Solution was revealed, so this question is locked at 0/10 marks.'
                        : isBn
                        ? 'সঠিক নিয়ম, সূত্র, একক ও পরিচ্ছন্নতা যাচাই করে বোর্ড নিয়মে নম্বর দেওয়া হবে।'
                        : 'Graded strictly by Bangladesh Board rubric (steps, formulas, units & neatness).'}
                    </p>
                  </div>

                  {/* Hidden file inputs */}
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={currentProgress.status === 'revealed'}
                      onClick={() => cameraInputRef.current?.click()}
                      className="btn-secondary px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isBn ? 'ছবি তুলুন' : 'Camera'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={currentProgress.status === 'revealed'}
                      onClick={() => galleryInputRef.current?.click()}
                      className="btn-secondary px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{isBn ? 'গ্যালারি' : 'Upload'}</span>
                    </button>
                  </div>
                </div>

                {currentProgress.photoDataUrl && currentProgress.status !== 'revealed' && (
                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <div className="relative w-full sm:w-44 h-36 rounded-xl overflow-hidden border app-border bg-white shrink-0">
                      <img
                        src={currentProgress.photoDataUrl}
                        alt={isBn ? 'আপনার লেখা খাতা' : 'Uploaded handwritten answer'}
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={removeSelectedPhoto}
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-slate-900/75 text-white cursor-pointer"
                        aria-label={isBn ? 'ছবি মুছুন' : 'Remove photo'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex-1 flex flex-col justify-between gap-2.5">
                      <input
                        type="text"
                        value={currentProgress.studentNote || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProgressMap((prev) => ({
                            ...prev,
                            [currentIndex]: {
                              ...(prev[currentIndex] || { status: 'pending', awarded: 0, maxMarks: 10 }),
                              studentNote: val,
                            },
                          }));
                        }}
                        placeholder={
                          isBn
                            ? 'ঐচ্ছিক নোট (যেমন: শুধুমাত্র গ ও ঘ যাচাই করুন)'
                            : 'Optional note (e.g. check parts c & d closely)'
                        }
                        className="w-full app-input rounded-xl px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={gradingIndex === currentIndex}
                        onClick={() => void handleGradePhoto()}
                        className="btn-primary py-2.5 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {gradingIndex === currentIndex ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{isBn ? 'খাতা যাচাই চলছে...' : 'Grading answer...'}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isBn ? 'খাতা যাচাই ও নম্বর দিন' : 'Check & Grade Answer'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Grade Breakdown */}
                {currentProgress.grade && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {isBn ? 'প্রাপ্ত নম্বর:' : 'Score:'}{' '}
                        {formatNum(currentProgress.grade.totalMarks, lang)} /{' '}
                        {formatNum(currentProgress.grade.maxMarks, lang)}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        {(
                          [
                            ['formulaUsed', isBn ? 'সূত্র' : 'Formula'],
                            ['unitsCorrect', isBn ? 'একক' : 'Units'],
                            ['logicalSteps', isBn ? 'ধাপ' : 'Steps'],
                            ['neatness', isBn ? 'পরিচ্ছন্নতা' : 'Neatness'],
                          ] as const
                        ).map(([k, label]) => {
                          const ok = currentProgress.grade!.ruleChecks[k];
                          return (
                            <span
                              key={k}
                              className={`px-2 py-0.5 rounded-lg inline-flex items-center gap-1 ${
                                ok
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {currentProgress.grade.parts.map((pt, idx) => (
                        <div key={idx} className="app-surface rounded-xl p-2.5 border app-border space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                            <span className="text-primary">{pt.part})</span>
                            <span
                              className={`tabular-nums ${
                                pt.status === 'correct'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : pt.status === 'partial'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {formatNum(pt.awarded, lang)} / {formatNum(pt.maxMarks, lang)}
                            </span>
                          </div>
                          <p className="text-[11px] text-secondary leading-relaxed">{pt.feedback}</p>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-primary font-medium leading-relaxed">
                      {currentProgress.grade.overallFeedback}
                    </p>

                    {currentProgress.grade.improvements.length > 0 && (
                      <ul className="list-disc list-inside text-[11px] text-secondary space-y-0.5">
                        {currentProgress.grade.improvements.map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>

              {/* Reveal Answer / Model Solution Panel */}
              <section className="app-surface-alt rounded-2xl p-4 space-y-3 border app-border">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-primary inline-flex items-center gap-1.5">
                    <Eye className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                    <span>{isBn ? 'আদর্শ উত্তর / সমাধান' : 'Model Answer / Solution'}</span>
                  </div>

                  {!currentProgress.solution && confirmRevealIndex !== currentIndex && (
                    <button
                      type="button"
                      disabled={loadingSolIndex === currentIndex}
                      onClick={() => {
                        if (currentProgress.status === 'graded') {
                          void handleConfirmRevealSolution(currentIndex, true);
                        } else {
                          setConfirmRevealIndex(currentIndex);
                        }
                      }}
                      className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {loadingSolIndex === currentIndex ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {currentProgress.status === 'graded'
                          ? isBn
                            ? 'সমাধান মিলিয়ে দেখুন'
                            : 'Compare Solution'
                          : isBn
                          ? 'উত্তর / সমাধান দেখুন (০ নম্বর)'
                          : 'Reveal Answer (0 marks)'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Inline warning confirmation (never window.confirm) */}
                {confirmRevealIndex === currentIndex && !currentProgress.solution && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2.5">
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {isBn
                          ? 'সতর্কতা: সমাধান দেখে নিলে এই প্রশ্নের জন্য আর কোনো নম্বর পাবেন না (স্থায়ীভাবে ০/১০ লক হবে)। নিশ্চিত?'
                          : 'Warning: Revealing the solution permanently locks this question at 0/10 marks. Continue?'}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleConfirmRevealSolution(currentIndex, false)}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {isBn ? 'হ্যাঁ, সমাধান দেখুন (০ নম্বর)' : 'Yes, Reveal (0 marks)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevealIndex(null)}
                        className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        {isBn ? 'বাতিল' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}

                {loadingSolIndex === currentIndex && (
                  <div className="py-3 text-xs font-semibold text-muted inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isBn ? 'ধাপে ধাপে সমাধান তৈরি হচ্ছে...' : 'Loading step-by-step solution...'}</span>
                  </div>
                )}

                {currentProgress.solution && (
                  <div className="space-y-2.5 pt-1" style={{ fontFamily: "'Noto Sans Bengali', system-ui, sans-serif" }}>
                    {currentProgress.solution.solutions.map((sol, idx) => (
                      <div key={idx} className="app-surface rounded-xl p-3 border app-border space-y-1">
                        <div className="text-xs font-extrabold" style={{ color: 'var(--accent)' }}>
                          {sol.part}) ({formatNum(sol.marks, lang)} {isBn ? 'নম্বর' : 'marks'})
                        </div>
                        <p className="text-xs sm:text-[13px] text-primary whitespace-pre-line leading-relaxed">
                          {sol.answer}
                        </p>
                      </div>
                    ))}
                    {currentProgress.solution.keyTakeaway && (
                      <div className="rounded-xl bg-teal-500/10 border border-teal-500/25 px-3 py-2 text-xs font-semibold text-teal-800 dark:text-teal-200">
                        💡 {currentProgress.solution.keyTakeaway}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Slide Navigation & Palette */}
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap justify-center gap-1.5">
                  {paper.cqs.map((_, idx) => {
                    const p = progressMap[idx];
                    const active = idx === currentIndex;
                    const bgClass = active
                      ? 'btn-primary ring-2 ring-teal-500/40'
                      : p?.status === 'graded'
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : p?.status === 'revealed'
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                      : 'btn-secondary';
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => goToSlide(idx)}
                        className={`w-8 h-8 rounded-xl text-xs font-extrabold tabular-nums cursor-pointer transition ${bgClass}`}
                      >
                        {formatNum(idx + 1, lang)}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => goToSlide(currentIndex - 1)}
                    className="btn-secondary px-4 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{isBn ? 'আগের প্রশ্ন' : 'Previous'}</span>
                  </button>

                  {currentIndex < paper.cqs.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => goToSlide(currentIndex + 1)}
                      className="btn-primary px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{isBn ? 'পরবর্তী প্রশ্ন' : 'Next Slide'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStage('summary')}
                      className="btn-primary px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Award className="w-4 h-4" />
                      <span>{isBn ? 'চূড়ান্ত ফলাফল' : 'Finish & Summary'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 3: SUMMARY */}
          {stage === 'summary' && paper && (
            <div className="space-y-4">
              <section className="app-surface-alt rounded-3xl p-5 sm:p-6 border app-border text-center space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                  {isBn ? 'CQ সিরিজ ফলাফল' : 'CQ Series Result'}
                </p>
                <div className="text-3xl sm:text-4xl font-black text-primary tabular-nums">
                  {formatNum(totals.obtained, lang)} / {formatNum(totals.maxMarks, lang)}
                </div>
                <p className="text-sm font-bold text-secondary tabular-nums">
                  {formatNum(totals.pct, lang)}% · {isBn ? 'গ্রেড:' : 'Grade:'}{' '}
                  <span style={{ color: 'var(--accent)' }}>{totals.grade}</span> · GPA {totals.gpa}
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2 text-[11px] font-bold">
                  <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {isBn ? 'যাচাইকৃত:' : 'Graded:'} {formatNum(totals.graded, lang)}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-800 dark:text-amber-300">
                    {isBn ? 'সমাধান দেখা (০):' : 'Revealed (0):'} {formatNum(totals.revealed, lang)}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-slate-500/15 text-secondary">
                    {isBn ? 'বাকি:' : 'Unattempted:'} {formatNum(totals.pending, lang)}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-slate-500/15 text-secondary tabular-nums">
                    {isBn ? 'ব্যয়িত সময়:' : 'Time used:'}{' '}
                    {formatClock(Math.max(0, totalTimerSeconds - remainingSeconds))}
                  </span>
                </div>
              </section>

              <div className="space-y-2">
                {paper.cqs.map((cq, idx) => {
                  const p = progressMap[idx];
                  const statusLabel =
                    p?.status === 'graded'
                      ? `${formatNum(p.awarded, lang)} / 10`
                      : p?.status === 'revealed'
                      ? isBn
                        ? '০ / ১০ (সমাধান দেখা হয়েছে)'
                        : '0 / 10 (Revealed)'
                      : isBn
                      ? 'উত্তর দেওয়া হয়নি'
                      : 'Unattempted';
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setStage('slides');
                      }}
                      className="w-full text-left app-surface rounded-2xl p-3.5 border app-border flex items-center justify-between gap-3 cursor-pointer hover:border-teal-500/40 transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-primary truncate">
                          {isBn ? `প্রশ্ন ${formatNum(idx + 1, lang)}:` : `CQ ${idx + 1}:`} {cq.chapter}
                        </div>
                        <div className="text-[11px] text-muted truncate">{cq.stimulus}</div>
                      </div>
                      <span
                        className={`text-xs font-extrabold shrink-0 tabular-nums px-2.5 py-1 rounded-lg ${
                          p?.status === 'graded'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : p?.status === 'revealed'
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                            : 'bg-slate-500/10 text-muted'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setStage('slides')}
                  className="btn-secondary px-4 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                >
                  {isBn ? 'স্লাইডে ফিরুন' : 'Back to Slides'}
                </button>
                <button
                  type="button"
                  onClick={startNewSet}
                  className="btn-primary px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isBn ? 'নতুন CQ সেট তৈরি করুন' : 'Create New CQ Set'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
