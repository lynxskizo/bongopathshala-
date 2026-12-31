import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bookmark, CheckCircle2, Circle, Clock, Sparkles } from 'lucide-react';
import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { api, ContentAnalysisResult } from '../../services/api';
import { ACADEMIC_LEVELS, SAMPLE_LESSONS, SUBJECT_CATALOG } from '../../data/curriculumCatalog';
import { formatNum } from '../../localization/translations';
import { LessonItem } from '../../types';
import { MathFormula, MathText } from '../../components/MathText';

interface Props {
  initialLessonId?: string;
}

export const CoursesView: React.FC<Props> = ({ initialLessonId }) => {
  const { lang, t, user, showToast } = useApp();
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [customLessons, setCustomLessons] = useState<LessonItem[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [analyzingLesson, setAnalyzingLesson] = useState(false);
  const [lessonAnalysis, setLessonAnalysis] = useState<ContentAnalysisResult['analysis'] | null>(null);

  const uid = user?.uid;

  useEffect(() => {
    const load = async () => {
      try {
        const fsSnap = await getDocs(
          query(collection(db, 'lessons'), where('published', '==', true), limit(50))
        );
        const mapped = fsSnap.docs.map((d) => {
          const data = d.data();
          const subj = SUBJECT_CATALOG.find((s) => s.id === data.subjectId);
          return {
            id: d.id,
            educationLevel: String(data.educationLevel || 'secondary'),
            classId: String(data.classId || 'class-9'),
            groupName: String(data.groupName || 'general'),
            subjectId: String(data.subjectId || 'general'),
            subjectLabelBn: subj?.nameBn || String(data.subjectId || 'বিষয়'),
            subjectLabelEn: subj?.nameEn || String(data.subjectId || 'Subject'),
            chapterBn: String(data.chapterId || 'অধ্যায়'),
            chapterEn: String(data.chapterId || 'Chapter'),
            titleBn: String(data.titleBn || ''),
            titleEn: String(data.titleEn || ''),
            contentBn: String(data.contentBn || ''),
            contentEn: String(data.contentEn || ''),
            summaryBn: String(data.summaryBn || ''),
            summaryEn: String(data.summaryEn || ''),
            durationMinutes: Number(data.durationMinutes || 15),
            sourceRef: String(data.sourceRef || 'Teacher / Admin Contributed Lesson'),
            verificationStatus: (data.verificationStatus || 'pending_review') as LessonItem['verificationStatus'],
            published: true,
            authorId: String(data.authorId || ''),
          } satisfies LessonItem;
        });
        setCustomLessons(mapped);
      } catch {
        // Sample catalog remains usable even when no custom Firestore lessons exist yet
      }

      if (uid) {
        try {
          const [progSnap, bmSnap] = await Promise.all([
            getDocs(query(collection(db, 'lesson_progress'), where('ownerId', '==', uid), limit(100))),
            getDocs(query(collection(db, 'bookmarks'), where('ownerId', '==', uid), limit(100))),
          ]);
          setCompletedIds(new Set(progSnap.docs.filter((d) => d.data().completed).map((d) => String(d.data().lessonId))));
          setBookmarkedIds(
            new Set(bmSnap.docs.filter((d) => d.data().itemType === 'lesson').map((d) => String(d.data().itemId)))
          );
        } catch (error) {
          showToast(reportFirestoreError(error, OperationType.LIST, 'lesson_progress', lang), 'error');
        }
      }
    };
    void load();
  }, [uid, lang, showToast]);

  const allLessons = [...customLessons, ...SAMPLE_LESSONS];

  useEffect(() => {
    if (initialLessonId) {
      const found = allLessons.find((l) => l.id === initialLessonId);
      if (found) setActiveLesson(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLessonId]);

  const filtered = allLessons.filter((l) => {
    if (levelFilter !== 'all' && l.educationLevel !== levelFilter) return false;
    if (subjectFilter !== 'all' && l.subjectId !== subjectFilter) return false;
    return true;
  });

  const toggleComplete = async (lesson: LessonItem) => {
    if (!uid) return;
    if (!user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    setSavingId(lesson.id);
    const next = !completedIds.has(lesson.id);
    const docId = `${uid}_${lesson.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      await setDoc(doc(db, 'lesson_progress', docId), {
        ownerId: uid,
        lessonId: lesson.id,
        subjectId: lesson.subjectId,
        completed: next,
        studyMinutes: lesson.durationMinutes,
        updatedAt: new Date().toISOString(),
      });
      setCompletedIds((prev) => {
        const s = new Set(prev);
        if (next) s.add(lesson.id);
        else s.delete(lesson.id);
        return s;
      });
      showToast(
        next
          ? lang === 'bn'
            ? 'পাঠ সম্পন্ন হিসেবে চিহ্নিত হয়েছে।'
            : 'Lesson marked as completed.'
          : lang === 'bn'
          ? 'পাঠের অবস্থা আপডেট হয়েছে।'
          : 'Lesson status updated.',
        'success'
      );
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.WRITE, `lesson_progress/${docId}`, lang), 'error');
    } finally {
      setSavingId(null);
    }
  };

  const toggleBookmark = async (lesson: LessonItem) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    const docId = `${uid}_lesson_${lesson.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const isBm = bookmarkedIds.has(lesson.id);
    try {
      if (!isBm) {
        await setDoc(doc(db, 'bookmarks', docId), {
          ownerId: uid,
          itemType: 'lesson',
          itemId: lesson.id,
          title: (lang === 'bn' ? lesson.titleBn : lesson.titleEn).slice(0, 200) || 'Lesson',
          createdAt: new Date().toISOString(),
        });
        setBookmarkedIds((prev) => new Set(prev).add(lesson.id));
        showToast(lang === 'bn' ? 'বুকমার্ক সংরক্ষিত হয়েছে।' : 'Bookmarked.', 'success');
      }
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.WRITE, `bookmarks/${docId}`, lang), 'error');
    }
  };

  const runLessonAnalysis = async (lesson: LessonItem) => {
    setAnalyzingLesson(true);
    setLessonAnalysis(null);
    try {
      const res = await api.analyzeContent({
        title: lang === 'bn' ? lesson.titleBn : lesson.titleEn,
        content: lang === 'bn' ? lesson.contentBn : lesson.contentEn,
        subject: lang === 'bn' ? lesson.subjectLabelBn : lesson.subjectLabelEn,
        classLevel: lesson.classId,
        language: lang,
      });
      setLessonAnalysis(res.analysis);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Analysis failed.', 'error');
    } finally {
      setAnalyzingLesson(false);
    }
  };

  if (activeLesson) {
    const isDone = completedIds.has(activeLesson.id);
    return (
      <div className="max-w-4xl space-y-6 animate-page-in">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => {
              setActiveLesson(null);
              setLessonAnalysis(null);
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            className="btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'bn' ? 'পাঠ তালিকায় ফিরুন' : 'Back to lessons'}</span>
          </button>
          <button
            type="button"
            disabled={analyzingLesson}
            onClick={() => void runLessonAnalysis(activeLesson)}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{analyzingLesson ? (lang === 'bn' ? 'বিশ্লেষণ হচ্ছে...' : 'Analyzing...') : lang === 'bn' ? 'এআই পাঠ বিশ্লেষণ' : 'AI Lesson Analysis'}</span>
          </button>
        </div>

        {(analyzingLesson || lessonAnalysis) && (
          <div className="app-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-primary inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>{lang === 'bn' ? 'পাঠের গভীর বিশ্লেষণ' : 'AI Content Analysis'}</span>
            </h2>
            {analyzingLesson ? (
              <div className="glass-loader-bar h-1.5 rounded-full w-48" />
            ) : lessonAnalysis ? (
              <div className="space-y-3 text-xs text-secondary">
                <p className="leading-relaxed text-primary">{lessonAnalysis.overview}</p>
                <div className="grid sm:grid-cols-3 gap-2">
                  <div className="app-surface-alt rounded-xl p-2.5 text-center">
                    <div className="font-bold text-primary">{formatNum(lessonAnalysis.difficultyMix.easy, lang)}%</div>
                    <div className="text-[11px] text-muted">{lang === 'bn' ? 'সহজ' : 'Easy'}</div>
                  </div>
                  <div className="app-surface-alt rounded-xl p-2.5 text-center">
                    <div className="font-bold text-primary">{formatNum(lessonAnalysis.difficultyMix.medium, lang)}%</div>
                    <div className="text-[11px] text-muted">{lang === 'bn' ? 'মাঝারি' : 'Medium'}</div>
                  </div>
                  <div className="app-surface-alt rounded-xl p-2.5 text-center">
                    <div className="font-bold text-primary">{formatNum(lessonAnalysis.difficultyMix.hard, lang)}%</div>
                    <div className="text-[11px] text-muted">{lang === 'bn' ? 'কঠিন' : 'Hard'}</div>
                  </div>
                </div>
                {lessonAnalysis.keyConcepts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {lessonAnalysis.keyConcepts.map((c, i) => (
                      <span key={i} className="app-surface-alt px-2.5 py-1 rounded-lg text-[11px] font-medium text-primary">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
                <p><strong>{lang === 'bn' ? 'পরীক্ষার গুরুত্ব:' : 'Exam Weightage:'}</strong> {lessonAnalysis.examWeightage}</p>
              </div>
            ) : null}
          </div>
        )}

        <article className="app-surface rounded-2xl p-6 md:p-10 space-y-6">
          <div className="space-y-2 border-b app-border pb-6">
            <p className="text-xs text-muted">
              {lang === 'bn' ? activeLesson.subjectLabelBn : activeLesson.subjectLabelEn} ·{' '}
              {lang === 'bn' ? activeLesson.chapterBn : activeLesson.chapterEn} ·{' '}
              {formatNum(activeLesson.durationMinutes, lang)} {lang === 'bn' ? 'মিনিট' : 'min'} ·{' '}
              {activeLesson.verificationStatus === 'verified'
                ? lang === 'bn'
                  ? 'যাচাইকৃত'
                  : 'Verified'
                : lang === 'bn'
                ? 'নমুনা পাঠ'
                : 'Sample Lesson'}
            </p>
            <h1 className="text-2xl md:text-3xl font-bold text-primary">
              {lang === 'bn' ? activeLesson.titleBn : activeLesson.titleEn}
            </h1>
            <p className="text-sm text-secondary">
              <MathText text={lang === 'bn' ? activeLesson.summaryBn : activeLesson.summaryEn} inline />
            </p>
          </div>

          <MathText
            text={lang === 'bn' ? activeLesson.contentBn : activeLesson.contentEn}
            className="text-[15px] md:text-base text-primary leading-8"
          />

          {activeLesson.formulas && activeLesson.formulas.length > 0 && (
            <div className="space-y-3 pt-4 border-t app-border">
              <h2 className="text-base font-bold text-primary">
                {lang === 'bn' ? 'গুরুত্বপূর্ণ সূত্রসমূহ' : 'Key Equations'}
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {activeLesson.formulas.map((f, idx) => (
                  <div key={idx} className="app-surface-alt rounded-xl p-4 overflow-x-auto text-center">
                    <MathFormula latex={f} display />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-6 border-t app-border flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-muted">{activeLesson.sourceRef}</p>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => void toggleBookmark(activeLesson)}
                className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
              >
                <Bookmark className="w-4 h-4" />
                <span>{bookmarkedIds.has(activeLesson.id) ? (lang === 'bn' ? 'সংরক্ষিত' : 'Saved') : lang === 'bn' ? 'বুকমার্ক' : 'Bookmark'}</span>
              </button>
              <button
                disabled={savingId === activeLesson.id}
                onClick={() => void toggleComplete(activeLesson)}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                <span>
                  {isDone
                    ? lang === 'bn'
                      ? 'সম্পন্ন হয়েছে'
                      : 'Completed'
                    : lang === 'bn'
                    ? 'সম্পন্ন চিহ্নিত করুন'
                    : 'Mark Complete'}
                </span>
              </button>
            </div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-page-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            {lang === 'bn' ? 'কোর্স ও শিক্ষাক্রম পাঠাগার' : 'Courses & Curriculum Lessons'}
          </h1>
          <p className="text-xs text-muted mt-1">{t.sampleNotice}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="app-input px-3 py-2 rounded-lg text-xs font-medium"
          >
            <option value="all">{lang === 'bn' ? 'সকল শিক্ষাস্তর' : 'All Levels'}</option>
            {ACADEMIC_LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {lang === 'bn' ? l.nameBn : l.nameEn}
              </option>
            ))}
          </select>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="app-input px-3 py-2 rounded-lg text-xs font-medium"
          >
            <option value="all">{lang === 'bn' ? 'সকল বিষয়' : 'All Subjects'}</option>
            {SUBJECT_CATALOG.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'bn' ? s.nameBn : s.nameEn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content Analytics Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="app-surface rounded-2xl p-4 text-center">
          <div className="text-xl font-bold text-primary tabular-nums">{formatNum(filtered.length, lang)}</div>
          <div className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'মোট পাঠ' : 'Lessons'}</div>
        </div>
        <div className="app-surface rounded-2xl p-4 text-center">
          <div className="text-xl font-bold tabular-nums" style={{ color: 'var(--status-ok)' }}>
            {formatNum(filtered.filter((l) => completedIds.has(l.id)).length, lang)}
          </div>
          <div className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'সম্পন্ন' : 'Completed'}</div>
        </div>
        <div className="app-surface rounded-2xl p-4 text-center">
          <div className="text-xl font-bold text-primary tabular-nums">
            {formatNum(filtered.reduce((sum, l) => sum + l.durationMinutes, 0), lang)} {lang === 'bn' ? 'মি.' : 'm'}
          </div>
          <div className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'মোট সময়' : 'Total Time'}</div>
        </div>
      </div>

      {/* Bold Track Selector Cards (No website photos) */}
      <div className="grid md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setSubjectFilter('physics')}
          className="app-card-interactive rounded-3xl p-5 text-left flex items-center gap-4 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}>
            <span className="font-mono-num text-sm font-bold">SCI</span>
          </div>
          <div>
            <p className="text-xs font-bold text-muted">{lang === 'bn' ? 'বিজ্ঞান বিভাগ' : 'Science Track'}</p>
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'পদার্থ, রসায়ন ও জীববিজ্ঞান' : 'Physics, Chemistry & Biology'}
            </h2>
            <p className="text-xs text-secondary">
              {lang === 'bn' ? 'সমীকরণসহ ধাপে ধাপে নমুনা পাঠ।' : 'Structured lessons with rendered mathematical notation.'}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setSubjectFilter('ict')}
          className="app-card-interactive rounded-3xl p-5 text-left flex items-center gap-4 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl app-surface-alt flex items-center justify-center shrink-0">
            <span className="font-mono-num text-sm font-bold text-primary">ICT</span>
          </div>
          <div>
            <p className="text-xs font-bold text-muted">{lang === 'bn' ? 'গণিত ও আইসিটি' : 'Math & ICT Track'}</p>
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'সমীকরণ, সংখ্যা পদ্ধতি ও যুক্তি' : 'Algebra, Number Systems & Logic'}
            </h2>
            <p className="text-xs text-secondary">
              {lang === 'bn' ? 'বোর্ড পরীক্ষার প্রস্তুতি ও মৌলিক বিশ্লেষণ।' : 'Core derivations and clear worked examples.'}
            </p>
          </div>
        </button>
      </div>

      {/* Lessons grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((lesson) => {
          const isDone = completedIds.has(lesson.id);
          return (
            <button
              key={lesson.id}
              onClick={() => {
                setActiveLesson(lesson);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="app-card-interactive rounded-2xl p-5 text-left flex flex-col justify-between gap-4 cursor-pointer content-auto"
            >
              <div className="space-y-2">
                <p className="text-xs text-muted">
                  {lang === 'bn' ? lesson.subjectLabelBn : lesson.subjectLabelEn} ·{' '}
                  {lang === 'bn' ? lesson.chapterBn : lesson.chapterEn}
                </p>
                <h3 className="text-base font-bold text-primary leading-snug">
                  {lang === 'bn' ? lesson.titleBn : lesson.titleEn}
                </h3>
                <p className="text-xs text-secondary line-clamp-2">
                  {lang === 'bn' ? lesson.summaryBn : lesson.summaryEn}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs text-muted pt-3 border-t app-border">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {formatNum(lesson.durationMinutes, lang)} {lang === 'bn' ? 'মি.' : 'min'}
                </span>
                <span className="font-medium" style={isDone ? { color: 'var(--status-ok)' } : undefined}>
                  {isDone
                    ? lang === 'bn'
                      ? 'সম্পন্ন'
                      : 'Completed'
                    : lesson.verificationStatus === 'verified'
                    ? lang === 'bn'
                      ? 'যাচাইকৃত'
                      : 'Verified'
                    : lang === 'bn'
                    ? 'নমুনা'
                    : 'Sample'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="app-surface rounded-2xl p-10 text-center text-sm text-muted">
          {lang === 'bn'
            ? 'নির্বাচিত ফিল্টারে এখনো কোনো পাঠ যুক্ত হয়নি।'
            : 'No lessons match the selected filters yet.'}
        </div>
      )}
    </div>
  );
};
