import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileImage,
  FileSpreadsheet,
  Filter,
  Globe,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../contexts/AppContext';
import { MathText } from '../../components/MathText';
import { CqPaperImageModal } from '../../components/CqPaperImageModal';
import { PdfBookReaderModal } from '../../components/PdfBookReaderModal';
import {
  AVAILABLE_YEARS,
  BANGLADESH_BOARDS,
  BD_QUESTION_BANK_PUBLISHERS,
  CENTRAL_ARCHIVE_LINKS,
  TEST_PAPERS_CATALOG,
  type BoardExamType,
  type BoardGroupType,
  type QuestionBankPublisher,
  type TestPaperItem,
} from '../../data/testPapersCatalog';
import { api } from '../../services/api';
import { formatNum } from '../../localization/translations';

const BOOKMARKS_KEY = 'bp_test_paper_bookmarks_v1';

interface TestPapersViewProps {
  refreshNonce?: number;
}

export const TestPapersView: React.FC<TestPapersViewProps> = ({ refreshNonce = 0 }) => {
  const { lang, profile } = useApp();
  const isBn = lang === 'bn';

  const [selectedBoard, setSelectedBoard] = useState<string>(profile?.educationBoard || 'all');
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [selectedExam, setSelectedExam] = useState<BoardExamType | 'all'>('all');
  const [selectedGroup, setSelectedGroup] = useState<BoardGroupType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [matchProfile, setMatchProfile] = useState(false);
  const [publisherCategory, setPublisherCategory] = useState<'all' | QuestionBankPublisher['category']>('all');
  const [showCqModal, setShowCqModal] = useState(false);
  const [showPdfReader, setShowPdfReader] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // AI Model Practice Modal State
  const [activePaper, setActivePaper] = useState<TestPaperItem | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [practiceQuiz, setPracticeQuiz] = useState<
    Array<{
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }>
  >([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submittedQuiz, setSubmittedQuiz] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore storage quota errors
    }
  }, [bookmarks]);

  useEffect(() => {
    if (refreshNonce > 0) setVisibleCount(24);
  }, [refreshNonce]);

  const boardMap = useMemo(() => {
    const map: Record<string, (typeof BANGLADESH_BOARDS)[number]> = {};
    BANGLADESH_BOARDS.forEach((b) => {
      map[b.id] = b;
    });
    return map;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEST_PAPERS_CATALOG.filter((item) => {
      if (selectedBoard !== 'all' && item.boardId !== selectedBoard) return false;
      if (selectedYear !== 'all' && item.year !== selectedYear) return false;
      if (selectedExam !== 'all' && item.exam !== selectedExam) return false;
      if (selectedGroup !== 'all' && item.group !== selectedGroup) return false;
      if (onlyBookmarked && !bookmarks.includes(item.id)) return false;
      if (q) {
        const b = boardMap[item.boardId];
        const hay = `${item.subjectBn} ${item.subjectEn} ${item.subjectCode} ${item.exam} ${item.year} ${b?.nameBn ?? ''} ${b?.nameEn ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedBoard, selectedYear, selectedExam, selectedGroup, onlyBookmarked, bookmarks, search, boardMap]);

  const visibleItems = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const yearChartData = useMemo(() => {
    const counts: Record<number, number> = {};
    AVAILABLE_YEARS.forEach((y) => {
      counts[y] = 0;
    });
    filtered.forEach((item) => {
      counts[item.year] = (counts[item.year] || 0) + 1;
    });
    return [...AVAILABLE_YEARS].reverse().map((y) => ({
      year: String(y),
      count: counts[y] || 0,
    }));
  }, [filtered]);

  const blueprintCount = useMemo(
    () => filtered.filter((i) => i.status === 'upcoming-blueprint').length,
    [filtered]
  );

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const applyProfileFilter = () => {
    const next = !matchProfile;
    setMatchProfile(next);
    if (next && profile) {
      if (profile.educationBoard) setSelectedBoard(profile.educationBoard);
      const lvl = (profile.educationLevel || '').toLowerCase();
      const cls = (profile.classId || '').toLowerCase();
      if (lvl === 'madrasah') {
        setSelectedExam(cls.includes('alim') ? 'Alim' : 'Dakhil');
      } else if (lvl === 'technical') {
        setSelectedExam(cls.includes('hsc') ? 'HSC BM' : 'SSC Vocational');
      } else if (lvl === 'higher_secondary' || cls.includes('11') || cls.includes('12')) {
        setSelectedExam('HSC');
      } else if (lvl === 'secondary' || cls.includes('9') || cls.includes('10')) {
        setSelectedExam('SSC');
      }
      const grp = (profile.groupName || '').toLowerCase();
      if (grp.includes('science')) setSelectedGroup('Science');
      else if (grp.includes('business')) setSelectedGroup('Business Studies');
      else if (grp.includes('human')) setSelectedGroup('Humanities');
    } else if (!next) {
      setSelectedBoard('all');
      setSelectedExam('all');
      setSelectedGroup('all');
    }
    setVisibleCount(24);
  };

  const filteredPublishers = useMemo(() => {
    return BD_QUESTION_BANK_PUBLISHERS.filter((pub) => {
      if (publisherCategory !== 'all' && pub.category !== publisherCategory) return false;
      if (matchProfile && profile?.educationLevel) {
        return pub.levels.includes(profile.educationLevel) || pub.category === 'nctb';
      }
      return true;
    });
  }, [publisherCategory, matchProfile, profile?.educationLevel]);

  const resetFilters = () => {
    setSelectedBoard('all');
    setSelectedYear('all');
    setSelectedExam('all');
    setSelectedGroup('all');
    setSearch('');
    setOnlyBookmarked(false);
    setMatchProfile(false);
    setPublisherCategory('all');
    setVisibleCount(24);
  };

  const startPracticeModal = async (paper: TestPaperItem) => {
    setActivePaper(paper);
    setPracticeQuiz([]);
    setSelectedAnswers({});
    setSubmittedQuiz(false);
    setGenError(null);
    setGenerating(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
    try {
      const boardName = isBn ? boardMap[paper.boardId]?.nameBn : boardMap[paper.boardId]?.nameEn;
      const res = await api.generateQuiz({
        subject: `${paper.subjectEn} (${paper.exam})`,
        chapter: `${boardName} ${paper.year} ${paper.status === 'upcoming-blueprint' ? 'Syllabus Model Test Blueprint' : 'Board Standard Practice'} — Code ${paper.subjectCode}`,
        classLevel: paper.exam,
        count: 5,
        difficulty: 'medium',
        language: lang,
      });
      setPracticeQuiz(res.questions || []);
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'মডেল প্রশ্ন তৈরি করা যায়নি।'
          : 'Could not generate model practice.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const quizScore = useMemo(() => {
    return practiceQuiz.reduce(
      (acc, q, idx) => acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0),
      0
    );
  }, [practiceQuiz, selectedAnswers]);

  const openWebSearch = (query: string) => {
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const closePracticePage = () => {
    setActivePaper(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (activePaper) {
    const activeBoard = boardMap[activePaper.boardId];
    return (
      <div className="space-y-5 animate-page-in max-w-3xl mx-auto w-full min-w-0 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={closePracticePage}
            className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'টেস্ট পেপার তালিকায় ফিরুন' : 'Back to Test Papers'}</span>
          </button>

          {!generating && (
            <div className="flex items-center gap-2">
              {practiceQuiz.length > 0 && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer print-hide"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>{isBn ? 'প্রিন্ট / PDF সেভ' : 'Print / Save PDF'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void startPracticeModal(activePaper)}
                className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer print-hide"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{isBn ? 'নতুন সেট' : 'New Set'}</span>
              </button>
            </div>
          )}
        </div>

        <section className="app-surface rounded-3xl p-5 sm:p-6 space-y-2">
          <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            {activePaper.year} · {activePaper.exam} ·{' '}
            {isBn ? activeBoard?.nameBn : activeBoard?.nameEn} · {isBn ? 'কোড' : 'Code'} {activePaper.subjectCode}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-primary leading-snug">
            {isBn ? activePaper.subjectBn : activePaper.subjectEn} —{' '}
            {isBn ? 'এআই মডেল প্র্যাকটিস' : 'AI Model Practice'}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-muted pt-1">
            <span className="inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {formatNum(activePaper.marks, lang)} {isBn ? 'নম্বর' : 'marks'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatNum(activePaper.durationMinutes, lang)} {isBn ? 'মিনিট' : 'min'}
            </span>
            <a
              href={activePaper.officialPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-primary transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isBn ? 'অফিসিয়াল পোর্টাল' : 'Official Portal'}</span>
            </a>
          </div>
        </section>

        {generating && (
          <div className="app-surface rounded-3xl p-10 text-center space-y-3">
            <div className="glass-loader-bar h-1.5 rounded-full w-56 mx-auto" />
            <p className="text-xs sm:text-sm font-medium text-secondary">
              {isBn
                ? 'সিলেবাস অনুযায়ী মডেল প্রশ্ন তৈরি হচ্ছে...'
                : 'Generating syllabus-aligned model questions...'}
            </p>
          </div>
        )}

        {genError && !generating && (
          <div className="app-surface rounded-3xl p-6 text-xs sm:text-sm space-y-3" style={{ color: 'var(--status-err)' }}>
            <p>{genError}</p>
            <button
              type="button"
              onClick={() => void startPracticeModal(activePaper)}
              className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
            >
              {isBn ? 'আবার চেষ্টা করুন' : 'Try Again'}
            </button>
          </div>
        )}

        {!generating && !genError && practiceQuiz.length > 0 && (
          <div className="space-y-4">
            {submittedQuiz && (
              <div className="app-surface rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-base font-bold text-primary">
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--status-ok)' }} />
                  <span>
                    {isBn
                      ? `স্কোর: ${formatNum(quizScore, lang)} / ${formatNum(practiceQuiz.length, lang)}`
                      : `Score: ${quizScore} / ${practiceQuiz.length}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void startPracticeModal(activePaper)}
                  className="btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  {isBn ? 'নতুন সেট অনুশীলন' : 'Practice New Set'}
                </button>
              </div>
            )}

            {practiceQuiz.map((q, qIdx) => (
              <div key={qIdx} className="app-surface rounded-3xl p-5 space-y-3">
                <p className="text-sm sm:text-[15px] font-semibold text-primary leading-relaxed">
                  {formatNum(qIdx + 1, lang)}. <MathText text={q.question} inline />
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const picked = selectedAnswers[qIdx] === optIdx;
                    const isCorrect = q.correctIndex === optIdx;
                    let style: React.CSSProperties | undefined;
                    if (submittedQuiz) {
                      if (isCorrect) style = { borderColor: 'var(--status-ok)', color: 'var(--status-ok)' };
                      else if (picked) style = { borderColor: 'var(--status-err)', color: 'var(--status-err)' };
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={submittedQuiz}
                        onClick={() =>
                          setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                        }
                        style={style}
                        className={`text-left text-xs sm:text-sm px-4 py-3 rounded-2xl cursor-pointer transition-all ${
                          !submittedQuiz && picked ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        <MathText text={opt} inline />
                      </button>
                    );
                  })}
                </div>
                {submittedQuiz && q.explanation && (
                  <div className="text-xs sm:text-sm text-secondary pt-3 border-t app-border leading-relaxed">
                    <MathText text={q.explanation} compact />
                  </div>
                )}
              </div>
            ))}

            {!submittedQuiz && (
              <div className="app-surface rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted tabular-nums">
                  {formatNum(Object.keys(selectedAnswers).length, lang)} / {formatNum(practiceQuiz.length, lang)}{' '}
                  {isBn ? 'উত্তর দেওয়া হয়েছে' : 'answered'}
                </span>
                <button
                  type="button"
                  onClick={() => setSubmittedQuiz(true)}
                  className="btn-primary px-6 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
                >
                  {isBn ? 'উত্তর যাচাই করুন' : 'Submit Answers'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-page-in pb-6">
      {/* Header Banner */}
      <section className="app-surface rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" strokeWidth={2.3} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-muted">
                {isBn
                  ? 'সকল ১১টি শিক্ষা বোর্ড, NCTB, বিশ্ববিদ্যালয় ও জব ব্যাংক · ২০১১–২০২৭'
                  : 'All 11 Boards, NCTB, Universities & Job Banks · 2011–2027'}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-primary leading-tight">
                {isBn
                  ? 'টেস্ট পেপার, PDF রিডার ও CQ স্লাইড স্টুডিও'
                  : 'Test Papers, PDF Reader & CQ Slide Studio'}
              </h1>
              <p className="text-xs text-secondary mt-1 max-w-2xl">
                {isBn
                  ? 'NCTB বই, জয়কলি, পাঞ্জেরী, উদ্ভাস, ACS, BCS প্রশ্ন ব্যাংক সরাসরি PDF-এ পড়ুন এবং চিত্র সহ CQ স্লাইড পরীক্ষা দিয়ে খাতার ছবি যাচাই করুন।'
                  : 'Read NCTB, Joykoly, Panjeree, Udvash, ACS & BCS PDFs directly in-app, and practice diagram-enabled CQ slides with handwritten photo grading.'}
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setShowCqModal(true)}
                  className="btn-primary px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileImage className="w-4 h-4" />
                  <span>{isBn ? 'CQ স্লাইড পরীক্ষা ও খাতা যাচাই (চিত্র সহ)' : 'CQ Slide Exam & Grading'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfReader(true)}
                  className="btn-secondary px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{isBn ? 'PDF বই সরাসরি পড়ুন' : 'Read PDF Book'}</span>
                </button>
                <button
                  type="button"
                  onClick={applyProfileFilter}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    matchProfile ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{isBn ? 'আমার প্রোফাইল অনুযায়ী' : 'Match My Profile'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 w-full lg:w-auto min-w-0">
            <div className="app-surface-alt rounded-2xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold text-primary tabular-nums">{formatNum(BD_QUESTION_BANK_PUBLISHERS.length, lang)}</div>
              <div className="text-[11px] font-medium text-muted whitespace-nowrap">
                {isBn ? 'প্রশ্ন ব্যাংক' : 'Banks'}
              </div>
            </div>
            <div className="app-surface-alt rounded-2xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold text-primary tabular-nums">{formatNum(filtered.length, lang)}</div>
              <div className="text-[11px] font-medium text-muted whitespace-nowrap">
                {isBn ? 'রেফারেন্স' : 'Papers'}
              </div>
            </div>
            <div className="app-surface-alt rounded-2xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                {formatNum(blueprintCount, lang)}
              </div>
              <div className="text-[11px] font-medium text-muted whitespace-nowrap">
                {isBn ? '২০২৬–২৭' : '2026–27'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Major BD Question Bank Publishers (NCTB, Joykoly, Panjeree, Udvash, ACS, BCS, Varsity, School/College) */}
      <section className="app-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-primary">
              {isBn
                ? 'বাংলাদেশি NCTB বই ও প্রশ্ন ব্যাংক হাব (২০১১–চলমান)'
                : 'NCTB Textbooks & BD Question Banks (2011–Ongoing)'}
            </h2>
            <p className="text-[11px] text-muted">
              {isBn
                ? 'জয়কলি, পাঞ্জেরী, উদ্ভাস, ACS, রয়েল, লেকচার, বিশ্ববিদ্যালয়, মেডিকেল, BCS ও স্কুল-কলেজ আর্কাইভ'
                : 'Joykoly, Panjeree, Udvash, ACS, Royal, Lecture, University, Medical, BCS & School/College archives'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', isBn ? 'সব' : 'All'],
                ['nctb', 'NCTB'],
                ['admission', isBn ? 'ভর্তি' : 'Admission'],
                ['guide', isBn ? 'গাইড/টেস্ট' : 'Guides'],
                ['job', isBn ? 'BCS/জব' : 'Job/BCS'],
                ['board', isBn ? 'NU/স্কুল' : 'Board/NU'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPublisherCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  publisherCategory === cat ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPublishers.map((pub) => (
            <div
              key={pub.id}
              className="app-surface-alt rounded-2xl p-4 flex flex-col justify-between gap-3 border app-border"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-lg text-white"
                    style={{ background: pub.accent }}
                  >
                    {pub.yearRange}
                  </span>
                  <span className="text-[10px] font-bold text-muted uppercase">{pub.category}</span>
                </div>
                <h3 className="text-sm font-extrabold text-primary leading-snug">
                  {isBn ? pub.nameBn : pub.nameEn}
                </h3>
                <p className="text-[11px] text-secondary leading-relaxed">
                  {isBn ? pub.descriptionBn : pub.descriptionEn}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openWebSearch(pub.pdfSearchQuery)}
                  className="btn-primary flex-1 py-2 px-3 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{isBn ? 'PDF খুঁজুন' : 'Find PDFs'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfReader(true)}
                  className="btn-secondary py-2 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  title={isBn ? 'অ্যাপের ভেতরে PDF পড়ুন' : 'Read PDF in app'}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{isBn ? 'পড়ুন' : 'Read'}</span>
                </button>
                <a
                  href={pub.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary p-2 rounded-xl shrink-0"
                  title={isBn ? 'অফিসিয়াল পোর্টাল' : 'Official Portal'}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Official Central Archives */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {CENTRAL_ARCHIVE_LINKS.map((link) => (
          <a
            key={link.id}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="app-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-2 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                <Globe className="w-3.5 h-3.5 shrink-0" />
                {link.tag}
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-muted shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-primary truncate">
                {isBn ? link.titleBn : link.titleEn}
              </div>
              <p className="text-[11px] text-secondary mt-0.5 line-clamp-2">
                {isBn ? link.descriptionBn : link.descriptionEn}
              </p>
            </div>
          </a>
        ))}
      </section>

      {/* Filters + Year Analytics Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="app-surface rounded-3xl p-4 sm:p-5 lg:col-span-2 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-primary inline-flex items-center gap-2">
              <Filter className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              {isBn ? 'ফিল্টার ও সার্চ' : 'Filters & Search'}
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isBn ? 'রিসেট' : 'Reset'}</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(24);
              }}
              placeholder={
                isBn
                  ? 'বিষয়, কোড, বোর্ড বা সাল লিখুন...'
                  : 'Search subject, code, board, or year...'
              }
              className="app-input w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <select
              value={selectedBoard}
              onChange={(e) => {
                setSelectedBoard(e.target.value);
                setVisibleCount(24);
              }}
              aria-label="Board filter"
              className="app-input px-3 py-2 rounded-xl text-xs font-medium"
            >
              <option value="all">{isBn ? 'সকল বোর্ড (১১)' : 'All Boards (11)'}</option>
              {BANGLADESH_BOARDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {isBn ? b.nameBn : b.shortName}
                </option>
              ))}
            </select>

            <select
              value={String(selectedYear)}
              onChange={(e) => {
                setSelectedYear(e.target.value === 'all' ? 'all' : Number(e.target.value));
                setVisibleCount(24);
              }}
              aria-label="Year filter"
              className="app-input px-3 py-2 rounded-xl text-xs font-medium"
            >
              <option value="all">{isBn ? '২০১১–২০২৭' : '2011–2027'}</option>
              {AVAILABLE_YEARS.map((y) => (
                <option key={y} value={String(y)}>
                  {y} {y >= 2026 ? (isBn ? '(ব্লুপ্রিন্ট)' : '(Blueprint)') : ''}
                </option>
              ))}
            </select>

            <select
              value={selectedExam}
              onChange={(e) => {
                setSelectedExam(e.target.value as BoardExamType | 'all');
                setVisibleCount(24);
              }}
              aria-label="Exam filter"
              className="app-input px-3 py-2 rounded-xl text-xs font-medium"
            >
              <option value="all">{isBn ? 'সকল পরীক্ষা' : 'All Exams'}</option>
              <option value="SSC">SSC</option>
              <option value="HSC">HSC</option>
              <option value="Dakhil">Dakhil</option>
              <option value="Alim">Alim</option>
              <option value="SSC Vocational">SSC Vocational</option>
              <option value="HSC BM">HSC BM</option>
            </select>

            <select
              value={selectedGroup}
              onChange={(e) => {
                setSelectedGroup(e.target.value as BoardGroupType | 'all');
                setVisibleCount(24);
              }}
              aria-label="Group filter"
              className="app-input px-3 py-2 rounded-xl text-xs font-medium"
            >
              <option value="all">{isBn ? 'সকল বিভাগ' : 'All Groups'}</option>
              <option value="General">{isBn ? 'সাধারণ' : 'General'}</option>
              <option value="Science">{isBn ? 'বিজ্ঞান' : 'Science'}</option>
              <option value="Business Studies">{isBn ? 'ব্যবসায় শিক্ষা' : 'Business Studies'}</option>
              <option value="Humanities">{isBn ? 'মানবিক' : 'Humanities'}</option>
              <option value="Technical">{isBn ? 'কারিগরি' : 'Technical'}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setOnlyBookmarked((v) => !v)}
              className={`${onlyBookmarked ? 'btn-primary' : 'btn-secondary'} px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>
                {isBn
                  ? `বুকমার্ক (${formatNum(bookmarks.length, lang)})`
                  : `Saved (${bookmarks.length})`}
              </span>
            </button>
            <span className="text-xs text-muted tabular-nums">
              {isBn
                ? `দেখানো হচ্ছে ${formatNum(visibleItems.length, lang)} / ${formatNum(filtered.length, lang)}`
                : `Showing ${visibleItems.length} of ${filtered.length} references`}
            </span>
          </div>
        </div>

        <div className="app-surface rounded-3xl p-4 sm:p-5 flex flex-col">
          <h2 className="text-sm font-bold text-primary mb-2">
            {isBn ? 'সালভিত্তিক কাভারেজ (২০২০–২০২৭)' : 'Coverage by Year (2020–2027)'}
          </h2>
          <div className="h-[160px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearChartData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-glass-strong)',
                    fontSize: 12,
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar dataKey="count" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      {visibleItems.length === 0 ? (
        <div className="app-surface rounded-3xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-secondary">
            {isBn ? 'এই ফিল্টারে কোনো টেস্ট পেপার পাওয়া যায়নি।' : 'No test papers match your current filters.'}
          </p>
          <button type="button" onClick={resetFilters} className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer">
            {isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {visibleItems.map((paper) => {
            const board = boardMap[paper.boardId];
            const saved = bookmarks.includes(paper.id);
            const isBlueprint = paper.status === 'upcoming-blueprint';
            return (
              <article
                key={paper.id}
                className="app-surface rounded-2xl p-4 flex flex-col gap-3 min-w-0 content-auto"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap ${
                          isBlueprint ? 'btn-primary' : 'app-surface-alt text-primary'
                        }`}
                      >
                        {paper.year} · {paper.exam}
                      </span>
                      <span className="text-[10px] font-semibold text-muted whitespace-nowrap">
                        {isBlueprint
                          ? isBn
                            ? 'মডেল ব্লুপ্রিন্ট'
                            : 'Model Blueprint'
                          : paper.paperType}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-primary mt-1.5 truncate">
                      {isBn ? paper.subjectBn : paper.subjectEn}
                    </h3>
                    <p className="text-xs text-muted truncate">
                      {isBn ? board?.nameBn : board?.nameEn} · {isBn ? 'কোড' : 'Code'} {paper.subjectCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(paper.id)}
                    aria-label={saved ? 'Remove bookmark' : 'Save bookmark'}
                    className={`p-2 rounded-xl transition shrink-0 cursor-pointer ${
                      saved ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={saved ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <p className="text-xs text-secondary line-clamp-2">
                  {isBn ? paper.syllabusNoteBn : paper.syllabusNoteEn}
                </p>

                <div className="flex items-center gap-3 text-[11px] font-medium text-muted">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Award className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    {formatNum(paper.marks, lang)} {isBn ? 'নম্বর' : 'marks'}
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Clock className="w-3.5 h-3.5" />
                    {formatNum(paper.durationMinutes, lang)} {isBn ? 'মিনিট' : 'min'}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1 mt-auto">
                  <button
                    type="button"
                    onClick={() => void startPracticeModal(paper)}
                    className="btn-primary flex-1 py-2 px-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{isBn ? 'এআই মডেল টেস্ট' : 'AI Practice'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openWebSearch(`${paper.searchQuery} filetype:pdf`)}
                    className="btn-secondary p-2 rounded-xl shrink-0 cursor-pointer"
                    title={isBn ? 'সরাসরি PDF খুঁজুন' : 'Find PDF files'}
                    aria-label="Find PDF files"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openWebSearch(paper.searchQuery)}
                    className="btn-secondary p-2 rounded-xl shrink-0 cursor-pointer"
                    title={isBn ? 'ওপেন সোর্স ওয়েবে খুঁজুন' : 'Search open web'}
                    aria-label="Search open web"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={paper.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary p-2 rounded-xl shrink-0"
                    title={isBn ? 'অফিসিয়াল বোর্ড পোর্টাল' : 'Official board portal'}
                    aria-label="Official board portal"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {visibleItems.length < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + 24)}
            className="btn-secondary px-5 py-2.5 rounded-2xl text-xs cursor-pointer"
          >
            {isBn
              ? `আরও দেখুন (${formatNum(filtered.length - visibleItems.length, lang)}টি বাকি)`
              : `Load More (${filtered.length - visibleItems.length} remaining)`}
          </button>
        </div>
      )}

      <CqPaperImageModal
        open={showCqModal}
        onClose={() => setShowCqModal(false)}
        defaultExam={selectedExam !== 'all' ? selectedExam : undefined}
        defaultYear={selectedYear !== 'all' ? selectedYear : 2025}
      />

      <PdfBookReaderModal
        open={showPdfReader}
        onClose={() => setShowPdfReader(false)}
      />
    </div>
  );
};
