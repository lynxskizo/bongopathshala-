import React, { useEffect, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Megaphone,
  NotebookPen,
  PlaySquare,
  Sparkles,
  Target,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { SmartReminders } from '../../components/SmartReminders';
import { api, OfficialNoticeItem } from '../../services/api';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { BD_EDUCATION_BOARDS, ACADEMIC_GROUPS, ACADEMIC_LEVELS, SAMPLE_LESSONS } from '../../data/curriculumCatalog';
import { formatNum } from '../../localization/translations';
import { ExamAttemptItem, NavSection, TaskItem } from '../../types';
import { isDueForReview } from '../../utils/spacedRepetition';

interface Props {
  onNavigate: (section: NavSection, payload?: { lessonId?: string }) => void;
}

export const DashboardView: React.FC<Props> = ({ onNavigate }) => {
  const { lang, t, profile, user } = useApp();
  const [loading, setLoading] = useState(true);
  const [completedLessons, setCompletedLessons] = useState(0);
  const [pendingTasks, setPendingTasks] = useState<TaskItem[]>([]);
  const [dueCardsCount, setDueCardsCount] = useState(0);
  const [notesCount, setNotesCount] = useState(0);
  const [recentExams, setRecentExams] = useState<ExamAttemptItem[]>([]);
  const [topNotices, setTopNotices] = useState<OfficialNoticeItem[]>([]);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      const [progRes, tasksRes, cardsRes, notesRes, examsRes] = await Promise.allSettled([
        getDocs(query(collection(db, 'lesson_progress'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'tasks'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'flashcards'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'notes'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'exam_attempts'), where('ownerId', '==', uid), limit(20))),
      ]);
      if (!active) return;

      const paths = ['lesson_progress', 'tasks', 'flashcards', 'notes', 'exam_attempts'];
      [progRes, tasksRes, cardsRes, notesRes, examsRes].forEach((result, idx) => {
        if (result.status === 'rejected') {
          try {
            handleFirestoreError(result.reason, OperationType.LIST, paths[idx]);
          } catch {
            // Logged with exact authInfo and collection path; keep remaining widgets usable
          }
        }
      });

      if (progRes.status === 'fulfilled') {
        setCompletedLessons(progRes.value.docs.filter((d) => d.data().completed === true).length);
      }

      if (tasksRes.status === 'fulfilled') {
        const taskList = tasksRes.value.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) }))
          .filter((tk) => !tk.completed)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        setPendingTasks(taskList.slice(0, 4));
      }

      if (cardsRes.status === 'fulfilled') {
        const due = cardsRes.value.docs.filter((d) => isDueForReview(String(d.data().nextReviewAt || ''))).length;
        setDueCardsCount(due);
      }

      if (notesRes.status === 'fulfilled') {
        setNotesCount(notesRes.value.size);
      }

      if (examsRes.status === 'fulfilled') {
        const examList = examsRes.value.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamAttemptItem, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setRecentExams(examList.slice(0, 4));
      }

      if (active) setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [uid]);

  useEffect(() => {
    let active = true;
    void api
      .getOfficialNotices('foryou', lang, false, {
        level: profile?.educationLevel,
        classId: profile?.classId,
        board: profile?.educationBoard,
        group: profile?.groupName,
        subjects: profile?.selectedSubjects,
      })
      .then((res) => {
        if (active) setTopNotices((res.notices || []).slice(0, 3));
      })
      .catch(() => {
        // Non-blocking preview strip
      });
    return () => { active = false; };
  }, [lang, profile?.educationLevel, profile?.classId, profile?.educationBoard, profile?.groupName, profile?.selectedSubjects]);

  const levelObj = ACADEMIC_LEVELS.find((l) => l.id === profile?.educationLevel);
  const classObj = levelObj?.classes.find((c) => c.id === profile?.classId);
  const groupObj = ACADEMIC_GROUPS.find((g) => g.id === profile?.groupName);
  const boardObj = BD_EDUCATION_BOARDS.find((b) => b.id === profile?.educationBoard);

  const profileFields = [
    profile?.fullName,
    profile?.institution,
    profile?.educationLevel,
    profile?.educationBoard,
    profile?.targetExam,
    profile?.dailyGoalMinutes,
  ];
  const profilePct = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100);

  const quickApps: { id: NavSection; labelBn: string; labelEn: string; icon: React.ElementType; primary?: boolean }[] = [
    { id: 'ai-tutor', labelBn: 'এআই টিউটর', labelEn: 'AI Tutor', icon: Sparkles, primary: true },
    { id: 'test-papers', labelBn: 'টেস্ট পেপার', labelEn: 'Test Papers', icon: FileSpreadsheet },
    { id: 'routine', labelBn: 'রুটিন ও অ্যালার্ম', labelEn: 'Routine', icon: AlarmClock },
    { id: 'syllabus', labelBn: 'সিলেবাস', labelEn: 'Syllabus', icon: BookOpenCheck },
    { id: 'special-days', labelBn: 'বিশেষ দিন', labelEn: 'Special Days', icon: CalendarClock },
    { id: 'exams', labelBn: 'কাস্টম পরীক্ষা', labelEn: 'Custom Exam', icon: ClipboardList },
    { id: 'videos', labelBn: 'ভিডিও ক্লাস', labelEn: 'Video Class', icon: PlaySquare },
    { id: 'notices', labelBn: 'নোটিশ বোর্ড', labelEn: 'Notices', icon: Megaphone },
  ];

  const recommendedLessons = SAMPLE_LESSONS.slice(0, 3);

  return (
    <div className="space-y-6 animate-page-in w-full max-w-full min-w-0">
      {/* Optional 6-Hour Personalized Reminders */}
      <SmartReminders dueCardsCount={dueCardsCount} onNavigate={onNavigate} />

      {/* Bold App Identity Hero Card (Zero Website Stock Photos) */}
      <section className="app-surface rounded-3xl p-4 sm:p-7 space-y-5 w-full min-w-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
              <span className="app-surface-alt px-3 py-1 rounded-xl text-primary">
                {classObj ? (lang === 'bn' ? classObj.nameBn : classObj.nameEn) : (lang === 'bn' ? 'শিক্ষার্থী' : 'Student')}
              </span>
              {boardObj && (
                <span className="app-surface-alt px-3 py-1 rounded-xl">
                  {lang === 'bn' ? boardObj.nameBn : boardObj.nameEn}
                </span>
              )}
              {groupObj && groupObj.id !== 'general' && (
                <span className="app-surface-alt px-3 py-1 rounded-xl">
                  {lang === 'bn' ? groupObj.nameBn : groupObj.nameEn}
                </span>
              )}
              {profile?.targetYear && (
                <span className="app-surface-alt px-3 py-1 rounded-xl tabular-nums">
                  {profile.targetYear}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-primary">
              {t.dashboard.welcome}, {profile?.fullName || user?.displayName || (lang === 'bn' ? 'শিক্ষার্থী' : 'Learner')}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-secondary">
              {profile?.bio?.trim() || t.tagline}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              onClick={() => onNavigate('ai-tutor')}
              className="btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" strokeWidth={2.5} />
              <span>{t.dashboard.openTutor}</span>
            </button>
            <button
              onClick={() => onNavigate('exams')}
              className="btn-secondary inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm cursor-pointer whitespace-nowrap"
            >
              <ClipboardList className="w-4 h-4" strokeWidth={2.4} />
              <span>{t.dashboard.startExam}</span>
            </button>
          </div>
        </div>

        {/* Daily Goal & Profile Completion Bars */}
        <div className="grid sm:grid-cols-2 gap-3 pt-4 border-t app-border">
          <div className="app-surface-alt rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-primary">
                <Target className="w-4 h-4" strokeWidth={2.4} />
                {t.dashboard.dailyGoal}
              </span>
              <span className="tabular-nums text-muted">
                {formatNum(profile?.dailyGoalMinutes || 60, lang)} {lang === 'bn' ? 'মি./দিন' : 'min/day'}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, pendingTasks.length === 0 && completedLessons > 0 ? 100 : completedLessons * 25 + 20)}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
          </div>

          <button
            onClick={() => onNavigate('profile')}
            className="app-surface-alt rounded-2xl p-3.5 space-y-2 text-left cursor-pointer hover:opacity-90"
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-primary">{t.dashboard.profileCompletion}</span>
              <span className="tabular-nums text-primary">{formatNum(profilePct, lang)}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${profilePct}%`, background: 'var(--accent)' }}
              />
            </div>
          </button>
        </div>
      </section>

      {/* Native-App Quick Launch Icon Grid */}
      <section className="space-y-3 w-full min-w-0">
        <h2 className="text-base font-extrabold text-primary px-1">{t.dashboard.quickLaunch}</h2>
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-3 w-full min-w-0">
          {quickApps.map((app) => {
            const Icon = app.icon;
            return (
              <button
                key={app.id}
                onClick={() => onNavigate(app.id)}
                className="app-card-interactive rounded-2xl p-2.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 sm:gap-2 text-center cursor-pointer min-w-0"
              >
                <div
                  className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    app.primary ? 'btn-primary' : 'app-surface-alt text-primary'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5" strokeWidth={2.3} />
                </div>
                <span className="text-[10.5px] sm:text-[11px] font-bold text-primary leading-snug line-clamp-2 w-full">
                  {lang === 'bn' ? app.labelBn : app.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bold Live KPI Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: t.dashboard.completedLessons, value: completedLessons, target: 'courses' as NavSection, icon: BookOpen },
          { label: t.dashboard.pendingTasks, value: pendingTasks.length, target: 'planner' as NavSection, icon: CheckSquare },
          { label: t.dashboard.dueFlashcards, value: dueCardsCount, target: 'flashcards' as NavSection, icon: Layers },
          { label: t.dashboard.notesSaved, value: notesCount, target: 'notes' as NavSection, icon: NotebookPen },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={() => onNavigate(item.target)}
              className="app-card-interactive rounded-3xl p-5 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-muted mb-3">
                <span className="text-xs font-bold">{item.label}</span>
                <div className="w-8 h-8 rounded-xl app-surface-alt flex items-center justify-center text-primary">
                  <Icon className="w-4 h-4" strokeWidth={2.4} />
                </div>
              </div>
              {loading ? (
                <div className="h-8 w-16 rounded-xl skeleton" />
              ) : (
                <div className="text-3xl font-extrabold text-primary tabular-nums">
                  {formatNum(item.value, lang)}
                </div>
              )}
            </button>
          );
        })}
      </section>

      {/* Official BD Notices Preview Strip */}
      <section className="app-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl btn-primary flex items-center justify-center">
              <Megaphone className="w-4 h-4" strokeWidth={2.4} />
            </div>
            <h2 className="text-base font-extrabold text-primary">{t.dashboard.officialNotices}</h2>
          </div>
          <button
            onClick={() => onNavigate('notices')}
            className="btn-secondary px-3.5 py-2 rounded-2xl text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{lang === 'bn' ? 'সব নোটিশ' : 'All Notices'}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
          </button>
        </div>

        {topNotices.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 app-surface-alt rounded-2xl p-4">
            <p className="text-xs font-medium text-secondary">
              {lang === 'bn'
                ? 'NCTB, DSHE, শিক্ষা বোর্ড ও জাতীয় বিশ্ববিদ্যালয়ের সর্বশেষ বিজ্ঞপ্তি দেখতে নোটিশ বোর্ডে যান।'
                : 'Open the Notice Board to fetch verified updates from NCTB, DSHE, Education Boards, and NU.'}
            </p>
            <button onClick={() => onNavigate('notices')} className="btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer">
              {lang === 'bn' ? 'নোটিশ খুলুন' : 'Open Notice Board'}
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-3">
            {topNotices.map((n, i) => (
              <button
                key={n.id || i}
                onClick={() => onNavigate('notices')}
                className="app-card-interactive rounded-2xl overflow-hidden text-left flex flex-col cursor-pointer"
              >
                {n.imageUrl && (
                  <div className="aspect-[16/9] w-full overflow-hidden bg-black/5 dark:bg-white/5">
                    <img
                      src={n.imageUrl}
                      alt={n.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="p-4 flex flex-col justify-between gap-2 flex-1">
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-muted">
                      {n.isRelevant ? '★ ' : ''}{n.authority}
                    </span>
                    <p className="text-xs font-bold text-primary line-clamp-2 leading-snug">{n.title}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                    <ExternalLink className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'অ্যাপে পড়ুন' : 'Read in app'}</span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Bottom 2-column Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full min-w-0">
        <div className="lg:col-span-7 app-surface rounded-3xl p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-extrabold text-primary truncate">{t.dashboard.continueLearning}</h2>
              <p className="text-xs text-muted mt-0.5 line-clamp-2">{t.sampleNotice}</p>
            </div>
            <button
              onClick={() => onNavigate('courses')}
              className="btn-secondary px-3 py-1.5 rounded-2xl text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{lang === 'bn' ? 'সব' : 'All'}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
            </button>
          </div>
          <div className="space-y-2.5 min-w-0">
            {recommendedLessons.map((lesson) => (
              <button
                key={lesson.id}
                onClick={() => onNavigate('courses', { lessonId: lesson.id })}
                className="w-full min-w-0 app-surface-alt rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:opacity-90 transition-opacity cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-muted truncate">
                    {lang === 'bn' ? lesson.subjectLabelBn : lesson.subjectLabelEn} · {lang === 'bn' ? lesson.chapterBn : lesson.chapterEn}
                  </p>
                  <p className="text-sm font-extrabold text-primary truncate">
                    {lang === 'bn' ? lesson.titleBn : lesson.titleEn}
                  </p>
                </div>
                <span className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] tabular-nums whitespace-nowrap shrink-0">
                  {formatNum(lesson.durationMinutes, lang)} {lang === 'bn' ? 'মি.' : 'min'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5 min-w-0">
          <div className="app-surface rounded-3xl p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h2 className="text-base font-extrabold text-primary truncate">{t.dashboard.todayPlan}</h2>
              <button onClick={() => onNavigate('planner')} className="btn-secondary px-3 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer">
                {lang === 'bn' ? 'খুলুন' : 'Open'}
              </button>
            </div>
            {loading ? (
              <div className="h-12 rounded-2xl skeleton" />
            ) : pendingTasks.length === 0 ? (
              <p className="text-xs font-medium text-muted">{t.dashboard.emptyTasks}</p>
            ) : (
              <div className="space-y-2 min-w-0">
                {pendingTasks.map((task) => (
                  <div key={task.id} className="app-surface-alt rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-primary truncate">{task.title}</p>
                      <p className="text-[11px] text-muted truncate">{task.subject} · {task.dueDate}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="app-surface rounded-3xl p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h2 className="text-base font-extrabold text-primary truncate">{t.dashboard.recentExams}</h2>
              <button onClick={() => onNavigate('analytics')} className="btn-secondary px-3 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer">
                {lang === 'bn' ? 'অগ্রগতি' : 'Stats'}
              </button>
            </div>
            {loading ? (
              <div className="h-12 rounded-2xl skeleton" />
            ) : recentExams.length === 0 ? (
              <p className="text-xs font-medium text-muted">{t.dashboard.emptyExams}</p>
            ) : (
              <div className="space-y-2 min-w-0">
                {recentExams.map((ex) => (
                  <div key={ex.id} className="app-surface-alt rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-primary truncate">{ex.examTitle}</p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {formatNum(ex.correctCount ?? 0, lang)} / {formatNum(ex.totalQuestions, lang)}
                      </p>
                    </div>
                    <span className="btn-primary px-2.5 py-1 rounded-xl text-xs tabular-nums whitespace-nowrap shrink-0">
                      {formatNum(ex.percentage ?? 0, lang)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
