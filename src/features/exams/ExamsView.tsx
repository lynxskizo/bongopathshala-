import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flag,
  Layers,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { addDoc, collection } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { api, PublicExam } from '../../services/api';
import { db, formatFirebaseError } from '../../services/firebase';
import { ACADEMIC_LEVELS, SUBJECT_CATALOG } from '../../data/curriculumCatalog';
import { formatNum } from '../../localization/translations';
import { MathText } from '../../components/MathText';
import { detectSubjectLocally, isUncategorizedSubject, normalizeSubjectLabel } from '../../data/subjects';
import { BD_BOARDS, BD_UNIVERSITIES, EXAM_YEARS } from '../../data/bdCurriculumPresets';
import { buildStudentContext } from '../../utils/studentContext';

interface UnifiedQuestion {
  id: string;
  prompt: string;
  topic: string;
  examTag?: string;
  year?: number;
  boardOrUniversity?: string;
  paperType?: 'board' | 'admission' | 'model';
  options: { id: string; text: string }[];
  correctOptionId?: string;
  explanation?: string;
}

interface UnifiedResult {
  title: string;
  source: 'custom-ai' | 'custom-bank' | 'preset';
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  positiveMarks: number;
  negativeDeduction: number;
  netMarks: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  gpa: string;
  timeTakenSeconds: number;
  topicAnalysis: { topic: string; total: number; correct: number; accuracy: number }[];
  breakdown: {
    questionId: string;
    prompt: string;
    topic: string;
    selectedText?: string;
    correctText?: string;
    isCorrect: boolean;
    wasSkipped: boolean;
    explanation: string;
  }[];
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function computeBDGrade(pct: number): { grade: string; gpa: string } {
  if (pct >= 80) return { grade: 'A+', gpa: '5.00' };
  if (pct >= 70) return { grade: 'A', gpa: '4.00' };
  if (pct >= 60) return { grade: 'A-', gpa: '3.50' };
  if (pct >= 50) return { grade: 'B', gpa: '3.00' };
  if (pct >= 40) return { grade: 'C', gpa: '2.00' };
  if (pct >= 33) return { grade: 'D', gpa: '1.00' };
  return { grade: 'F', gpa: '0.00' };
}

export const ExamsView: React.FC = () => {
  const { lang, t, user, profile, showToast } = useApp();
  const [tab, setTab] = useState<'custom' | 'presets'>('custom');

  // Preset exams + Board/Admission filters
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [loadingPresets, setLoadingPresets] = useState(true);
  const [filterPaperType, setFilterPaperType] = useState<'all' | 'board' | 'admission'>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterBoard, setFilterBoard] = useState<string>('all');

  // Custom Exam Builder config
  const [levelId, setLevelId] = useState(profile?.educationLevel || 'secondary');
  const [classId, setClassId] = useState(profile?.classId || 'class-10');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['physics']);
  const [topic, setTopic] = useState('');
  const [questionSource, setQuestionSource] = useState<'ai' | 'bank'>('ai');
  const [questionCount, setQuestionCount] = useState(30);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed');
  const [timed, setTimed] = useState(true);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [negativePenalty, setNegativePenalty] = useState<number>(0);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [instantFeedback, setInstantFeedback] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Active Exam Runner
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionSource, setSessionSource] = useState<'custom-ai' | 'custom-bank' | 'preset'>('custom-ai');
  const [sessionPresetId, setSessionPresetId] = useState<string | null>(null);
  const [sessionTimed, setSessionTimed] = useState(true);
  const [sessionNeg, setSessionNeg] = useState(0);
  const [sessionInstant, setSessionInstant] = useState(false);
  const [questions, setQuestions] = useState<UnifiedQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<UnifiedResult | null>(null);

  const selectedLevel = ACADEMIC_LEVELS.find((l) => l.id === levelId) || ACADEMIC_LEVELS[1];

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getExams();
        setExams(res.exams);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load exams.', 'error');
      } finally {
        setLoadingPresets(false);
      }
    };
    void load();
  }, [showToast]);

  const toggleSubject = (id: string) => {
    setSelectedSubjects((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((s) => s !== id) : prev;
      }
      return [...prev, id].slice(0, 4);
    });
  };

  const resetRunner = () => {
    setQuestions([]);
    setResult(null);
    setAnswers({});
    setMarked(new Set());
    setCurrentIdx(0);
    setElapsed(0);
    setSessionPresetId(null);
  };

  const submitExam = useCallback(async () => {
    if (questions.length === 0 || submitting || result) return;
    setSubmitting(true);
    try {
      let computed: UnifiedResult;

      if (sessionSource === 'preset' && sessionPresetId) {
        const ev = await api.submitExam(sessionPresetId, answers, elapsed);
        const rawPct = ev.percentage;
        const { grade, gpa } = computeBDGrade(rawPct);
        computed = {
          title: lang === 'bn' ? ev.examTitleBn : ev.examTitleEn,
          source: 'preset',
          totalQuestions: ev.totalQuestions,
          attemptedCount: ev.attemptedCount,
          correctCount: ev.correctCount,
          incorrectCount: ev.incorrectCount,
          unansweredCount: ev.unansweredCount,
          positiveMarks: ev.correctCount,
          negativeDeduction: 0,
          netMarks: ev.obtainedMarks,
          totalMarks: ev.totalMarks,
          percentage: rawPct,
          grade,
          gpa,
          timeTakenSeconds: ev.timeTakenSeconds,
          topicAnalysis: ev.topicAnalysis,
          breakdown: ev.breakdown.map((b) => ({
            questionId: b.questionId,
            prompt: lang === 'bn' ? b.promptBn : b.promptEn,
            topic: b.topicTag,
            selectedText: b.selectedOptionId?.toUpperCase(),
            correctText: b.correctOptionId?.toUpperCase(),
            isCorrect: b.isCorrect,
            wasSkipped: !b.selectedOptionId,
            explanation: lang === 'bn' ? b.explanationBn : b.explanationEn,
          })),
        };
      } else {
        // Custom AI or Bank exam grading
        const topicStats = new Map<string, { total: number; correct: number }>();
        let correctCount = 0;
        let incorrectCount = 0;
        let unansweredCount = 0;

        const breakdown = questions.map((q) => {
          const sel = answers[q.id];
          const wasSkipped = !sel;
          const isCorrect = !wasSkipped && sel === q.correctOptionId;
          if (wasSkipped) unansweredCount++;
          else if (isCorrect) correctCount++;
          else incorrectCount++;

          const tp = q.topic || 'General';
          const prev = topicStats.get(tp) || { total: 0, correct: 0 };
          topicStats.set(tp, { total: prev.total + 1, correct: prev.correct + (isCorrect ? 1 : 0) });

          return {
            questionId: q.id,
            prompt: q.prompt,
            topic: tp,
            selectedText: q.options.find((o) => o.id === sel)?.text,
            correctText: q.options.find((o) => o.id === q.correctOptionId)?.text,
            isCorrect,
            wasSkipped,
            explanation: q.explanation || '',
          };
        });

        const positiveMarks = correctCount;
        const negativeDeduction = Number((incorrectCount * sessionNeg).toFixed(2));
        const netMarks = Number(Math.max(0, positiveMarks - negativeDeduction).toFixed(2));
        const totalMarks = questions.length;
        const percentage = totalMarks > 0 ? Math.round((netMarks / totalMarks) * 100) : 0;
        const { grade, gpa } = computeBDGrade(percentage);

        computed = {
          title: sessionTitle,
          source: sessionSource,
          totalQuestions: totalMarks,
          attemptedCount: correctCount + incorrectCount,
          correctCount,
          incorrectCount,
          unansweredCount,
          positiveMarks,
          negativeDeduction,
          netMarks,
          totalMarks,
          percentage,
          grade,
          gpa,
          timeTakenSeconds: elapsed,
          topicAnalysis: Array.from(topicStats.entries()).map(([tp, st]) => ({
            topic: tp,
            total: st.total,
            correct: st.correct,
            accuracy: Math.round((st.correct / st.total) * 100),
          })),
          breakdown,
        };
      }

      setResult(computed);

      if (user?.uid && user.emailVerified) {
        const now = new Date().toISOString();
        await addDoc(collection(db, 'exam_attempts'), {
          ownerId: user.uid,
          examId: (sessionPresetId || `custom-${Date.now()}`).slice(0, 128),
          examTitle: computed.title.trim().slice(0, 120) || 'Exam',
          subject: selectedSubjects.join(', ').slice(0, 100) || 'General',
          totalQuestions: Math.max(1, Math.min(200, computed.totalQuestions)),
          attemptedCount: Math.max(0, Math.min(200, computed.attemptedCount)),
          correctCount: Math.max(0, Math.min(200, computed.correctCount)),
          percentage: Math.max(0, Math.min(100, Math.round(computed.percentage))),
          timeTakenSeconds: Math.max(0, Math.min(18000, Math.round(computed.timeTakenSeconds))),
          status: 'submitted',
          createdAt: now,
          updatedAt: now,
        });
      }
      showToast(lang === 'bn' ? 'পরীক্ষা জমা হয়েছে ও ফলাফল তৈরি হয়েছে।' : 'Exam submitted and evaluated.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    } finally {
      setSubmitting(false);
    }
  }, [questions, submitting, result, sessionSource, sessionPresetId, answers, elapsed, lang, sessionNeg, sessionTitle, user, selectedSubjects, showToast]);

  // Live timer with auto-submit when timed reaches 0
  useEffect(() => {
    if (questions.length === 0 || result) return;
    const id = window.setInterval(() => {
      setElapsed((e) => e + 1);
      if (sessionTimed) {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            window.clearInterval(id);
            void submitExam();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [questions.length, result, sessionTimed, submitExam]);

  const startCustomExam = async () => {
    setGenerating(true);
    resetRunner();
    try {
      const subjectNames = selectedSubjects.map(
        (id) => SUBJECT_CATALOG.find((s) => s.id === id)?.nameEn || id
      );
      const clsObj = selectedLevel.classes.find((c) => c.id === classId);
      const classLabel = clsObj ? clsObj.nameEn : selectedLevel.nameEn;

      let loadedQuestions: UnifiedQuestion[] = [];

      if (questionSource === 'ai') {
        const sCtx = buildStudentContext(profile);
        const aiCount = 30;
        const res = await api.generateQuiz({
          subject: subjectNames.join(', '),
          chapter: topic.trim() || `${classLabel} ${subjectNames.join(' & ')} mixed chapters`,
          classLevel: sCtx.classLevel || classLabel,
          group: sCtx.group,
          board: sCtx.board,
          targetExam: sCtx.targetExam,
          difficulty,
          count: aiCount,
          language: lang,
        });
        loadedQuestions = res.questions.map((q, idx) => {
          const baseOpts = q.options.map((text, oi) => ({ id: String(oi), text }));
          const opts = shuffleOptions ? shuffleArray(baseOpts) : baseOpts;
          return {
            id: `ai-${idx}-${Date.now()}`,
            prompt: q.question,
            topic: q.topic || subjectNames[0] || 'General',
            examTag: sCtx.displayLabel,
            options: opts,
            correctOptionId: String(q.correctIndex),
            explanation: q.explanation,
          };
        });
        setSessionSource('custom-ai');
      } else {
        const res = await api.getQuestions({
          difficulty: difficulty === 'mixed' ? undefined : difficulty,
          questionType: 'mcq',
          year: filterYear !== 'all' ? filterYear : undefined,
          board: filterBoard !== 'all' ? filterBoard : undefined,
          paperType: filterPaperType !== 'all' ? filterPaperType : undefined,
        });
        const filtered = res.questions.filter(
          (q) =>
            q.questionType === 'mcq' &&
            (subjectNames.some((sn) => q.subject.toLowerCase().includes(sn.toLowerCase())) ||
              selectedSubjects.includes('general'))
        );
        const pool = filtered.length > 0 ? filtered : res.questions.filter((q) => q.questionType === 'mcq');
        const chosen = (shuffleQuestions ? shuffleArray(pool) : pool).slice(0, questionCount);

        // Fetch keys securely for grading custom bank exam
        loadedQuestions = await Promise.all(
          chosen.map(async (q) => {
            let correctOptionId: string | undefined;
            let explanation = '';
            try {
              const chk = await api.checkQuestionAnswer(q.id);
              correctOptionId = chk.correctOptionId;
              explanation = lang === 'bn' ? chk.explanationBn : chk.explanationEn;
            } catch {
              // ignore individual check failure
            }
            const baseOpts = (q.options || []).map((o) => ({
              id: o.id,
              text: lang === 'bn' ? o.textBn : o.textEn,
            }));
            return {
              id: q.id,
              prompt: lang === 'bn' ? q.promptBn : q.promptEn,
              topic: q.chapter || q.subject,
              examTag: q.examTag,
              year: q.year,
              boardOrUniversity: q.boardOrUniversity,
              paperType: q.paperType,
              options: shuffleOptions ? shuffleArray(baseOpts) : baseOpts,
              correctOptionId,
              explanation,
            };
          })
        );
        setSessionSource('custom-bank');
      }

      if (loadedQuestions.length === 0) {
        showToast(lang === 'bn' ? 'কোনো প্রশ্ন পাওয়া যায়নি।' : 'No matching questions found.', 'error');
        return;
      }

      setQuestions(shuffleQuestions ? shuffleArray(loadedQuestions) : loadedQuestions);
      setSessionTitle(
        topic.trim()
          ? `${topic.trim()} (${subjectNames.join(', ')})`
          : `${lang === 'bn' ? 'কাস্টম পরীক্ষা' : 'Custom Exam'} · ${subjectNames.join(', ')}`
      );
      const effectiveTimed = questionSource === 'ai' ? true : timed;
      setSessionTimed(effectiveTimed);
      setSessionNeg(negativePenalty);
      setSessionInstant(instantFeedback);
      setSecondsLeft(durationMinutes * 60);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to build custom exam.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const startPresetExam = async (examId: string) => {
    resetRunner();
    try {
      const payload = await api.getExam(examId);
      setSessionPresetId(examId);
      setSessionSource('preset');
      setSessionTitle(lang === 'bn' ? payload.exam.titleBn : payload.exam.titleEn);
      setSessionTimed(true);
      setSessionNeg(0);
      setSessionInstant(false);
      setQuestions(
        payload.questions.map((q) => ({
          id: q.id,
          prompt: lang === 'bn' ? q.promptBn : q.promptEn,
          topic: q.chapter || q.subject,
          examTag: q.examTag,
          year: q.year,
          boardOrUniversity: q.boardOrUniversity,
          paperType: q.paperType,
          options: (q.options || []).map((o) => ({
            id: o.id,
            text: lang === 'bn' ? o.textBn : o.textEn,
          })),
        }))
      );
      setSecondsLeft(payload.exam.durationMinutes * 60);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start exam.', 'error');
    }
  };

  const saveMistakesToFlashcards = async () => {
    if (!result || !user?.uid || !user.emailVerified) {
      showToast(lang === 'bn' ? 'সংরক্ষণ করতে ইমেইল যাচাই করুন।' : 'Verify your email to save flashcards.', 'error');
      return;
    }
    const wrong = result.breakdown.filter((b) => !b.isCorrect);
    if (wrong.length === 0) {
      showToast(lang === 'bn' ? 'কোনো ভুল প্রশ্ন নেই!' : 'No mistakes to save!', 'info');
      return;
    }
    try {
      const now = new Date().toISOString();
      await Promise.all(
        wrong.slice(0, 15).map((b) => {
          const normalized = normalizeSubjectLabel(b.topic);
          const resolvedSubject = !isUncategorizedSubject(normalized)
            ? normalized
            : detectSubjectLocally(`${b.topic} ${b.prompt} ${b.explanation}`);
          return addDoc(collection(db, 'flashcards'), {
            ownerId: user.uid,
            subject: resolvedSubject.slice(0, 60) || 'General',
            front: b.prompt.trim().slice(0, 1000) || 'Exam question',
            back: `${b.correctText || ''} — ${b.explanation}`.trim().slice(0, 3000) || 'See explanation',
            easeFactor: 2.5,
            intervalDays: 0,
            repetitions: 0,
            nextReviewAt: now,
            createdAt: now,
            updatedAt: now,
          });
        })
      );
      showToast(
        lang === 'bn' ? `${formatNum(Math.min(15, wrong.length), lang)}টি ভুল প্রশ্ন ফ্ল্যাশকার্ডে সেভ হয়েছে!` : `Saved ${Math.min(15, wrong.length)} mistakes to Flashcards!`,
        'success'
      );
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // RESULT VIEW
  if (result) {
    return (
      <div className="max-w-4xl space-y-5 animate-page-in">
        <div className="app-surface rounded-3xl p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b app-border pb-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-muted">
                <Trophy className="w-4 h-4" strokeWidth={2.4} />
                <span>{lang === 'bn' ? 'পরীক্ষার মূল্যায়ন' : 'Exam Result'}</span>
              </div>
              <h1 className="text-2xl font-extrabold text-primary">{result.title}</h1>
            </div>
            <div className="text-right">
              <div className="text-4xl font-extrabold text-primary tabular-nums">{formatNum(result.percentage, lang)}%</div>
              <p className="text-xs font-bold text-muted tabular-nums mt-1">
                {lang === 'bn' ? 'গ্রেড:' : 'Est. Grade:'} {result.grade} (GPA {result.gpa})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: lang === 'bn' ? 'মোট নম্বর (নেট)' : 'Net Marks', val: `${result.netMarks} / ${result.totalMarks}` },
              { label: lang === 'bn' ? 'সঠিক' : 'Correct', val: formatNum(result.correctCount, lang) },
              { label: lang === 'bn' ? 'ভুল (নেগেটিভ)' : 'Wrong (Penalty)', val: `${formatNum(result.incorrectCount, lang)} (-${result.negativeDeduction})` },
              { label: lang === 'bn' ? 'সময় লেগেছে' : 'Time Taken', val: formatTimer(result.timeTakenSeconds) },
            ].map((s) => (
              <div key={s.label} className="app-surface-alt rounded-2xl p-4">
                <p className="text-[11px] font-bold text-muted">{s.label}</p>
                <p className="text-lg font-extrabold text-primary tabular-nums mt-1">{s.val}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h2 className="text-base font-extrabold text-primary">
              {lang === 'bn' ? 'টপিকভিত্তিক দক্ষতা' : 'Topic Breakdown'}
            </h2>
            {result.topicAnalysis.map((tp) => (
              <div key={tp.topic} className="flex items-center gap-3 text-xs font-bold">
                <span className="w-36 sm:w-44 text-secondary truncate">{tp.topic}</span>
                <div className="flex-1 h-3 rounded-full app-surface-alt overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{ width: `${tp.accuracy}%`, background: 'var(--accent)' }} />
                </div>
                <span className="w-12 text-right tabular-nums text-primary">{formatNum(tp.accuracy, lang)}%</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => void saveMistakesToFlashcards()} className="btn-secondary px-5 py-2.5 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer">
              <Layers className="w-4 h-4" strokeWidth={2.3} />
              <span>{lang === 'bn' ? 'ভুল প্রশ্ন ফ্ল্যাশকার্ডে সেভ' : 'Save Mistakes to Flashcards'}</span>
            </button>
            <button
              onClick={() => {
                setResult(null);
                setAnswers({});
                setCurrentIdx(0);
                setElapsed(0);
                setSecondsLeft(durationMinutes * 60);
              }}
              className="btn-secondary px-5 py-2.5 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2.3} />
              <span>{lang === 'bn' ? 'পুনরায় পরীক্ষা দিন' : 'Retake'}</span>
            </button>
            <button onClick={resetRunner} className="btn-primary px-6 py-2.5 rounded-2xl text-xs cursor-pointer">
              {lang === 'bn' ? 'নতুন পরীক্ষা তৈরি করুন' : 'New Custom Exam'}
            </button>
          </div>

          <div className="space-y-3 pt-4 border-t app-border">
            <h2 className="text-base font-extrabold text-primary">
              {lang === 'bn' ? 'বিস্তারিত সমাধান' : 'Answer Review'}
            </h2>
            {result.breakdown.map((b, i) => (
              <div key={b.questionId} className="app-surface-alt rounded-2xl p-4 space-y-1.5 text-sm">
                <div className="flex items-start gap-2">
                  {b.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--status-ok)' }} />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--status-err)' }} />
                  )}
                  <p className="font-bold text-primary">
                    {formatNum(i + 1, lang)}. <MathText text={b.prompt} inline />
                  </p>
                </div>
                <p className="text-xs font-bold pl-6" style={{ color: b.isCorrect ? 'var(--status-ok)' : 'var(--status-err)' }}>
                  {b.isCorrect
                    ? (lang === 'bn' ? 'সঠিক উত্তর!' : 'Correct!')
                    : b.wasSkipped
                    ? `${lang === 'bn' ? 'বাদ দেওয়া হয়েছে · সঠিক:' : 'Skipped · Correct:'} ${b.correctText || '-'}`
                    : `${lang === 'bn' ? 'আপনার উত্তর:' : 'You picked:'} ${b.selectedText || '-'} · ${lang === 'bn' ? 'সঠিক:' : 'Correct:'} ${b.correctText || '-'}`}
                </p>
                {b.explanation && (
                  <div className="text-xs text-secondary pl-6">
                    <MathText text={b.explanation} compact />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE EXAM RUNNER
  if (questions.length > 0 && questions[currentIdx]) {
    const q = questions[currentIdx];
    const isMarked = marked.has(q.id);
    const chosenId = answers[q.id];
    const showInstant = sessionInstant && Boolean(chosenId) && Boolean(q.correctOptionId);

    return (
      <div className="grid lg:grid-cols-12 gap-5 animate-page-in">
        <div className="lg:col-span-8 app-surface rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b app-border pb-4">
            <div className="min-w-0">
              <p className="text-xs font-bold text-muted truncate">{sessionTitle}</p>
              <p className="text-sm font-extrabold text-primary tabular-nums">
                {lang === 'bn' ? 'প্রশ্ন' : 'Question'} {formatNum(currentIdx + 1, lang)} / {formatNum(questions.length, lang)}
              </p>
            </div>
            <div className="app-surface-alt px-3.5 py-2 rounded-2xl inline-flex items-center gap-1.5 text-sm font-extrabold font-mono-num text-primary shrink-0">
              <Clock className="w-4 h-4" strokeWidth={2.4} />
              <span>{sessionTimed ? formatTimer(secondsLeft) : formatTimer(elapsed)}</span>
            </div>
          </div>

          {(q.examTag || q.boardOrUniversity || q.year) && (
            <p className="text-[11px] font-semibold text-secondary">
              {q.paperType === 'admission'
                ? lang === 'bn' ? 'ভর্তি পরীক্ষা' : 'Admission'
                : q.paperType === 'board'
                ? lang === 'bn' ? 'বোর্ড পরীক্ষা' : 'Board'
                : lang === 'bn' ? 'মডেল' : 'Practice'}
              {q.boardOrUniversity ? ` · ${q.boardOrUniversity}` : ''}
              {q.year ? ` · ${formatNum(q.year, lang)}` : ''}
              {q.examTag && !q.boardOrUniversity ? ` · ${q.examTag}` : ''}
            </p>
          )}
          <h2 className="text-base sm:text-lg font-bold text-primary leading-snug">
            <MathText text={q.prompt} inline />
          </h2>

          <div className="space-y-2.5">
            {q.options.map((opt, oi) => {
              const selected = chosenId === opt.id;
              const isCorrectOpt = opt.id === q.correctOptionId;
              return (
                <button
                  key={opt.id}
                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                  className={`w-full p-4 rounded-2xl text-left text-sm cursor-pointer ${
                    selected ? 'btn-primary' : 'btn-secondary'
                  }`}
                  style={
                    showInstant && isCorrectOpt
                      ? { borderColor: 'var(--status-ok)', borderWidth: '2px' }
                      : showInstant && selected && !isCorrectOpt
                      ? { borderColor: 'var(--status-err)', borderWidth: '2px' }
                      : undefined
                  }
                >
                  <span className="font-mono-num font-extrabold uppercase mr-2.5">
                    {String.fromCharCode(65 + oi)}.
                  </span>
                  <MathText text={opt.text} inline />
                </button>
              );
            })}
          </div>

          {showInstant && q.explanation && (
            <div className="app-surface-alt rounded-2xl p-4 text-xs font-medium text-secondary">
              <span className="font-extrabold text-primary mr-1">
                {chosenId === q.correctOptionId ? (lang === 'bn' ? 'সঠিক!' : 'Correct!') : (lang === 'bn' ? 'ব্যাখ্যা:' : 'Explanation:')}
              </span>
              <MathText text={q.explanation} inline />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t app-border">
            <button
              onClick={() =>
                setMarked((prev) => {
                  const s = new Set(prev);
                  if (s.has(q.id)) s.delete(q.id);
                  else s.add(q.id);
                  return s;
                })
              }
              className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" strokeWidth={2.4} />
              <span>{isMarked ? (lang === 'bn' ? 'চিহ্ন মুছুন' : 'Unmark') : lang === 'bn' ? 'রিভিউতে রাখুন' : 'Review Later'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="btn-secondary p-2.5 rounded-2xl disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
              </button>
              {currentIdx < questions.length - 1 ? (
                <button
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'পরবর্তী' : 'Next'}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                </button>
              ) : (
                <button
                  disabled={submitting}
                  onClick={() => void submitExam()}
                  className="btn-primary inline-flex items-center gap-1.5 px-6 py-2.5 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" strokeWidth={2.5} />
                  <span>{submitting ? '...' : lang === 'bn' ? 'জমা দিন' : 'Submit'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 app-surface rounded-3xl p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-primary">{lang === 'bn' ? 'প্রশ্ন প্যালেট' : 'Palette'}</h3>
            <span className="text-xs font-bold text-muted tabular-nums">
              {formatNum(Object.keys(answers).length, lang)} / {formatNum(questions.length, lang)}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((qq, idx) => {
              const isAns = Boolean(answers[qq.id]);
              const isRev = marked.has(qq.id);
              return (
                <button
                  key={qq.id}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-10 rounded-2xl text-xs font-extrabold tabular-nums cursor-pointer ${
                    idx === currentIdx ? 'btn-primary' : isAns ? 'app-surface-alt text-primary border-2 border-current/30' : 'btn-secondary'
                  }`}
                  style={isRev && idx !== currentIdx ? { borderColor: 'var(--status-warn)', borderWidth: '2px' } : undefined}
                >
                  {formatNum(idx + 1, lang)}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <button onClick={resetRunner} className="btn-secondary px-4 py-3 rounded-2xl text-xs cursor-pointer">
              {lang === 'bn' ? 'বাতিল' : 'Exit'}
            </button>
            <button
              disabled={submitting}
              onClick={() => void submitExam()}
              className="btn-primary flex-1 py-3 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
            >
              {submitting ? '...' : lang === 'bn' ? 'পরীক্ষা জমা দিন' : 'Submit Exam'}
            </button>
          </div>
        </aside>
      </div>
    );
  }

  // EXAM HUB & CUSTOM BUILDER
  return (
    <div className="space-y-5 animate-page-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" strokeWidth={2.4} />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-primary">
              {lang === 'bn' ? 'কাস্টম পরীক্ষা সিস্টেম' : 'Custom Examination Studio'}
            </h1>
            <p className="text-xs font-medium text-muted">
              {lang === 'bn'
                ? 'নিজের পছন্দমতো শ্রেণি, বিষয়, সময়, নেগেটিভ মার্কিং ও প্রশ্ন সংখ্যা সেট করুন।'
                : 'Customize level, subjects, timer, negative marking, and question source.'}
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="app-surface rounded-3xl p-2 inline-flex gap-2">
        <button
          onClick={() => setTab('custom')}
          className={`px-5 py-2.5 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer ${
            tab === 'custom' ? 'btn-primary' : 'text-secondary font-bold hover:text-primary'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" strokeWidth={2.4} />
          <span>{lang === 'bn' ? 'নিজের মতো তৈরি' : 'Custom Exam Builder'}</span>
        </button>
        <button
          onClick={() => setTab('presets')}
          className={`px-5 py-2.5 rounded-2xl text-xs inline-flex items-center gap-2 cursor-pointer ${
            tab === 'presets' ? 'btn-primary' : 'text-secondary font-bold hover:text-primary'
          }`}
        >
          <ClipboardList className="w-4 h-4" strokeWidth={2.4} />
          <span>{lang === 'bn' ? 'বোর্ড ও ভর্তি টেস্ট' : 'Board & Admission'}</span>
        </button>
      </div>

      {tab === 'custom' && (
        <div className="app-surface rounded-3xl p-5 sm:p-7 space-y-6">
          {/* Quick Quiz Modes */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-muted mr-1">
              {lang === 'bn' ? 'দ্রুত মোড:' : 'Quick Modes:'}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuestionSource('ai');
                setQuestionCount(30);
                setTimed(true);
                setDurationMinutes(30);
                setNegativePenalty(0);
                setInstantFeedback(false);
                setDifficulty('mixed');
              }}
              className="btn-primary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
            >
              {lang === 'bn' ? 'AI ৩০ MCQ · ৩০ মি. (বোর্ড মান)' : 'AI 30 MCQ · 30m (Standard)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setQuestionSource('ai');
                setQuestionCount(30);
                setTimed(true);
                setDurationMinutes(25);
                setNegativePenalty(0.25);
                setInstantFeedback(false);
                setDifficulty('hard');
              }}
              className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
            >
              {lang === 'bn' ? 'AI ভর্তি ৩০ MCQ · ২৫ মি. (-0.25)' : 'AI Admission 30 MCQ · 25m (-0.25)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setQuestionSource('bank');
                setQuestionCount(15);
                setTimed(true);
                setDurationMinutes(15);
                setNegativePenalty(0);
                setInstantFeedback(true);
                setDifficulty('mixed');
              }}
              className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
            >
              {lang === 'bn' ? 'ব্যাংক প্র্যাকটিস (১৫ প্রশ্ন)' : 'Bank Drill (15Q)'}
            </button>
          </div>
          {/* Level & Class */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-extrabold text-primary mb-2">
                {lang === 'bn' ? 'শিক্ষাস্তর' : 'Education Level'}
              </label>
              <select
                value={levelId}
                onChange={(e) => {
                  setLevelId(e.target.value);
                  const lvl = ACADEMIC_LEVELS.find((l) => l.id === e.target.value);
                  if (lvl) setClassId(lvl.classes[0].id);
                }}
                className="app-input w-full px-4 py-3 rounded-2xl text-sm"
              >
                {ACADEMIC_LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>{lang === 'bn' ? l.nameBn : l.nameEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-primary mb-2">
                {lang === 'bn' ? 'শ্রেণি / টার্গেট' : 'Class / Track'}
              </label>
              <select value={classId} onChange={(e) => setClassId(e.target.value)} className="app-input w-full px-4 py-3 rounded-2xl text-sm">
                {selectedLevel.classes.map((c) => (
                  <option key={c.id} value={c.id}>{lang === 'bn' ? c.nameBn : c.nameEn}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Multi-subject chips */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-primary">
              {lang === 'bn' ? 'বিষয় নির্বাচন করুন (সর্বোচ্চ ৪টি)' : 'Select Subjects (up to 4)'}
            </label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_CATALOG.map((s) => {
                const picked = selectedSubjects.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSubject(s.id)}
                    className={`px-3.5 py-2 rounded-2xl text-xs cursor-pointer ${picked ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {lang === 'bn' ? s.nameBn : s.nameEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional topic */}
          <div>
            <label className="block text-xs font-extrabold text-primary mb-2">
              {lang === 'bn' ? 'অধ্যায় / টপিক (ঐচ্ছিক)' : 'Chapter or Topic Focus (optional)'}
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: গতি, ভেক্টর, জৈব রসায়ন, সংখ্যা পদ্ধতি...' : 'e.g. Kinematics, Vectors, Number Systems, Bangla Grammar...'}
              className="app-input w-full px-4 py-3 rounded-2xl text-sm"
            />
          </div>

          {/* Source & Difficulty & Counts */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-primary">{lang === 'bn' ? 'প্রশ্নের উৎস' : 'Question Source'}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuestionSource('ai');
                    setQuestionCount(30);
                    setTimed(true);
                    if (durationMinutes < 15) setDurationMinutes(30);
                  }}
                  className={`py-2.5 px-2 rounded-2xl text-xs inline-flex items-center justify-center gap-1 cursor-pointer ${questionSource === 'ai' ? 'btn-primary' : 'btn-secondary'}`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI (30)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionSource('bank')}
                  className={`py-2.5 px-2 rounded-2xl text-xs cursor-pointer ${questionSource === 'bank' ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {lang === 'bn' ? 'ব্যাংক' : 'Bank'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-primary">{lang === 'bn' ? 'কঠিনতার মাত্রা' : 'Difficulty'}</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                className="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
              >
                <option value="mixed">{lang === 'bn' ? 'মিশ্র' : 'Mixed'}</option>
                <option value="easy">{lang === 'bn' ? 'সহজ' : 'Easy'}</option>
                <option value="medium">{lang === 'bn' ? 'মাঝারি' : 'Medium'}</option>
                <option value="hard">{lang === 'bn' ? 'কঠিন' : 'Hard'}</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-primary">
                {questionSource === 'ai'
                  ? (lang === 'bn' ? 'প্রশ্ন সংখ্যা: ৩০ MCQ (নির্ধারিত)' : 'Questions: 30 MCQ (Fixed)')
                  : (lang === 'bn' ? `প্রশ্ন সংখ্যা: ${formatNum(questionCount, lang)}` : `Questions: ${questionCount}`)}
              </label>
              {questionSource === 'ai' ? (
                <div className="app-surface-alt rounded-2xl px-3.5 py-2.5 text-[11px] font-bold text-primary flex items-center justify-between gap-2">
                  <span>{lang === 'bn' ? '৩০টি টাইমড MCQ' : '30 Timed MCQs'}</span>
                  <span className="font-mono-num text-secondary">{formatNum(durationMinutes, lang)}m</span>
                </div>
              ) : (
                <input
                  type="range"
                  min={5}
                  max={30}
                  step={5}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full accent-current mt-2 cursor-pointer"
                />
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-primary">{lang === 'bn' ? 'নেগেটিভ মার্কিং' : 'Negative Marking'}</label>
              <select
                value={String(negativePenalty)}
                onChange={(e) => setNegativePenalty(Number(e.target.value))}
                className="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
              >
                <option value="0">{lang === 'bn' ? 'নেই (0.00)' : 'None (0.00)'}</option>
                <option value="0.25">{lang === 'bn' ? 'ভর্তি মান (-0.25)' : 'BD Admission (-0.25)'}</option>
                <option value="0.5">{lang === 'bn' ? 'কঠিন (-0.50)' : 'Strict (-0.50)'}</option>
              </select>
            </div>
          </div>

          {/* Timer & Modes */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t app-border">
            <button
              type="button"
              onClick={() => {
                if (questionSource === 'ai') {
                  showToast(
                    lang === 'bn'
                      ? 'AI টেস্টে সবসময় টাইমার চালু থাকে (সময় পরিবর্তন করতে নিচের মিনিট সিলেক্ট করুন)।'
                      : 'AI Tests always include a timer. Pick your duration from the minutes below.',
                    'info'
                  );
                  return;
                }
                setTimed((v) => !v);
              }}
              className={`px-4 py-2 rounded-2xl text-xs inline-flex items-center gap-1.5 cursor-pointer ${timed || questionSource === 'ai' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Clock className="w-3.5 h-3.5" strokeWidth={2.4} />
              <span>
                {timed || questionSource === 'ai'
                  ? `${formatNum(durationMinutes, lang)} ${lang === 'bn' ? 'মি. টাইমার' : 'min Timer'}`
                  : lang === 'bn'
                  ? 'টাইমার ছাড়া'
                  : 'Untimed'}
              </span>
            </button>

            {(timed || questionSource === 'ai') && (
              <div className="flex items-center gap-1.5">
                {[15, 20, 25, 30, 40, 45].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMinutes(m)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs tabular-nums cursor-pointer ${durationMinutes === m ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {formatNum(m, lang)}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShuffleQuestions((v) => !v)}
              className={`px-4 py-2 rounded-2xl text-xs inline-flex items-center gap-1.5 cursor-pointer ${shuffleQuestions ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Shuffle className="w-3.5 h-3.5" strokeWidth={2.4} />
              <span>{lang === 'bn' ? 'শাফেল প্রশ্ন' : 'Shuffle Qs'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShuffleOptions((v) => !v)}
              className={`px-4 py-2 rounded-2xl text-xs cursor-pointer ${shuffleOptions ? 'btn-primary' : 'btn-secondary'}`}
            >
              {lang === 'bn' ? 'শাফেল অপশন' : 'Shuffle Options'}
            </button>

            <button
              type="button"
              onClick={() => setInstantFeedback((v) => !v)}
              className={`px-4 py-2 rounded-2xl text-xs cursor-pointer ${instantFeedback ? 'btn-primary' : 'btn-secondary'}`}
            >
              {instantFeedback ? (lang === 'bn' ? 'তাৎক্ষণিক উত্তর: চালু' : 'Instant Practice: ON') : lang === 'bn' ? 'এক্সাম মোড' : 'Exam Mode'}
            </button>
          </div>

          <button
            disabled={generating}
            onClick={() => void startCustomExam()}
            className="btn-primary w-full sm:w-auto px-8 py-3.5 rounded-2xl text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" strokeWidth={2.5} />
            <span>
              {generating
                ? (lang === 'bn' ? 'প্রশ্নপত্র তৈরি হচ্ছে...' : 'Generating Custom Exam...')
                : (lang === 'bn' ? 'কাস্টম পরীক্ষা শুরু করুন' : 'Start Custom Exam')}
            </span>
          </button>
        </div>
      )}

      {tab === 'presets' && (
        <div className="space-y-4">
          <div className="app-surface rounded-3xl p-4 flex flex-wrap items-center gap-2.5">
            <select
              value={filterPaperType}
              onChange={(e) => setFilterPaperType(e.target.value as 'all' | 'board' | 'admission')}
              className="app-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="all">{lang === 'bn' ? 'সব ধরন (বোর্ড + ভর্তি)' : 'All Papers (Board + Admission)'}</option>
              <option value="board">{lang === 'bn' ? 'শিক্ষা বোর্ড প্রশ্ন' : 'Board Exams'}</option>
              <option value="admission">{lang === 'bn' ? 'বিশ্ববিদ্যালয় / মেডিকেল ভর্তি' : 'Admission Tests'}</option>
            </select>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="app-input px-3 py-2 rounded-xl text-xs font-mono-num"
            >
              <option value="all">{lang === 'bn' ? 'সকল সাল' : 'All Years'}</option>
              {EXAM_YEARS.map((y) => (
                <option key={y} value={String(y)}>
                  {formatNum(y, lang)}
                </option>
              ))}
            </select>
            <select
              value={filterBoard}
              onChange={(e) => setFilterBoard(e.target.value)}
              className="app-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="all">{lang === 'bn' ? 'সকল বোর্ড / বিশ্ববিদ্যালয়' : 'All Boards & Universities'}</option>
              <optgroup label={lang === 'bn' ? 'শিক্ষা বোর্ডসমূহ' : 'Education Boards'}>
                {BD_BOARDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'bn' ? b.bn : b.en}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'bn' ? 'ভর্তি বিশ্ববিদ্যালয়' : 'Universities'}>
                {BD_UNIVERSITIES.map((u) => (
                  <option key={u.id} value={u.id}>
                    {lang === 'bn' ? u.bn : u.en}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <p className="text-xs font-medium text-muted">{t.sampleNotice}</p>
          {loadingPresets ? (
            <div className="grid md:grid-cols-3 gap-4">
              <div className="h-44 rounded-3xl skeleton" />
              <div className="h-44 rounded-3xl skeleton" />
              <div className="h-44 rounded-3xl skeleton" />
            </div>
          ) : (
            (() => {
              const filteredExams = exams.filter((ex) => {
                if (filterPaperType !== 'all' && ex.paperType !== filterPaperType) return false;
                if (filterYear !== 'all' && String(ex.year || '') !== filterYear) return false;
                if (filterBoard !== 'all') {
                  const hay = `${ex.boardOrUniversity || ''} ${ex.examTag || ''} ${ex.titleEn}`.toLowerCase();
                  if (!hay.includes(filterBoard.toLowerCase())) return false;
                }
                return true;
              });
              if (filteredExams.length === 0) {
                return (
                  <div className="app-surface rounded-3xl p-8 text-center text-sm text-muted">
                    {lang === 'bn'
                      ? 'এই ফিল্টারে কোনো টেস্ট সেট পাওয়া যায়নি। ফিল্টার পরিবর্তন করুন।'
                      : 'No model tests match this filter. Try broadening your selection.'}
                  </div>
                );
              }
              return (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredExams.map((ex) => (
                    <div key={ex.id} className="app-card-interactive rounded-3xl p-6 flex flex-col justify-between gap-5">
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold text-muted">
                          {ex.paperType === 'admission'
                            ? lang === 'bn' ? 'ভর্তি পরীক্ষা' : 'Admission'
                            : lang === 'bn' ? 'বোর্ড পরীক্ষা' : 'Board'}
                          {ex.boardOrUniversity ? ` · ${ex.boardOrUniversity}` : ''}
                          {ex.year ? ` · ${formatNum(ex.year, lang)}` : ''}
                        </p>
                        <h2 className="text-lg font-extrabold text-primary leading-snug">
                          {lang === 'bn' ? ex.titleBn : ex.titleEn}
                        </h2>
                        <p className="text-xs text-muted">{ex.classLabel} · {ex.subject}</p>
                        <p className="text-xs font-semibold text-secondary tabular-nums">
                          {formatNum(ex.questionIds.length, lang)} {lang === 'bn' ? 'টি প্রশ্ন' : 'questions'} ·{' '}
                          {formatNum(ex.durationMinutes, lang)} {lang === 'bn' ? 'মিনিট' : 'minutes'}
                        </p>
                      </div>
                      <button
                        onClick={() => void startPresetExam(ex.id)}
                        className="btn-primary w-full py-3 rounded-2xl text-sm cursor-pointer"
                      >
                        {lang === 'bn' ? 'মডেল টেস্ট শুরু' : 'Start Model Test'}
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      )}
    </div>
  );
};
