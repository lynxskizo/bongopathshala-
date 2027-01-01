import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Calculator,
  Calendar,
  CalendarClock,
  ClipboardList,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  Library,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  NotebookPen,
  PlaySquare,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGateView } from './components/AuthGateView';
import { MobileAuthBridgeView } from './components/MobileAuthBridgeView';
import { OnboardingModal } from './components/OnboardingModal';
import { SetPasswordPromptModal } from './components/SetPasswordPromptModal';
import { BrandWordmark } from './components/BrandWordmark';
import { ModalPortal } from './components/ModalPortal';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { DashboardView } from './features/dashboard/DashboardView';
import { NoticeBoardView } from './features/notices/NoticeBoardView';
import { VideoHubView } from './features/videos/VideoHubView';
import { BDStudentToolsView } from './features/tools/BDStudentToolsView';
import { CoursesView } from './features/academic/CoursesView';
import { AITutorView } from './features/ai-tutor/AITutorView';
import { QuestionBankView } from './features/question-bank/QuestionBankView';
import { ExamsView } from './features/exams/ExamsView';
import { PlannerView } from './features/planner/PlannerView';
import { NotesView } from './features/notes/NotesView';
import { FlashcardsView } from './features/flashcards/FlashcardsView';
import { LibraryView } from './features/library/LibraryView';
import { AnalyticsView } from './features/analytics/AnalyticsView';
import { CommunityView } from './features/community/CommunityView';
import { TeacherPortalView } from './features/teachers/TeacherPortalView';
import { AdminPanelView } from './features/admin/AdminPanelView';
import { NotificationsView } from './features/notifications/NotificationsView';
import { ProfileSettingsView } from './features/profile/ProfileSettingsView';
import { RoutineTrackerView } from './features/routine/RoutineTrackerView';
import { SyllabusView } from './features/syllabus/SyllabusView';
import { SpecialDaysView } from './features/special-days/SpecialDaysView';
import { TestPapersView } from './features/test-papers/TestPapersView';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { LynxVoiceAssistant, type LynxActionPayload } from './components/LynxVoiceAssistant';
import { AppUpdatePopup } from './components/AppUpdatePopup';
import { OFFICIAL_LIBRARY_RESOURCES, SAMPLE_LESSONS } from './data/curriculumCatalog';
import { normalizeSubjectLabel } from './data/subjects';
import { ALL_WEEKDAYS, getRoutineTaskWindowStatus, useRoutineGuard, formatDuration } from './hooks/useRoutineGuard';
import {
  computeDurationFromRange,
  computeEndTimeFromStartDuration,
  formatTime12h,
  formatTimeRange12h,
  getDateForWeekdayInCurrentWeek,
  normalizeHHMM,
  PURE_WEEK_DAYS,
} from './utils/banglaCalendar';
import { useRealtimeNotifications } from './hooks/useRealtimeNotifications';
import { api } from './services/api';
import { db, OperationType, reportFirestoreError } from './services/firebase';
import { buildStudentContext } from './utils/studentContext';
import { formatNum } from './localization/translations';
import { NavSection, StudioToolId, ThemeId } from './types';

const NAV_ITEMS: { id: NavSection; icon: React.ElementType; group: 'main' | 'tools' | 'community' | 'account' }[] = [
  { id: 'home', icon: Home, group: 'main' },
  { id: 'notices', icon: Megaphone, group: 'main' },
  { id: 'ai-tutor', icon: Sparkles, group: 'main' },
  { id: 'test-papers', icon: FileSpreadsheet, group: 'main' },
  { id: 'routine', icon: AlarmClock, group: 'main' },
  { id: 'syllabus', icon: BookOpenCheck, group: 'main' },
  { id: 'special-days', icon: CalendarClock, group: 'main' },
  { id: 'videos', icon: PlaySquare, group: 'main' },
  { id: 'tools', icon: Calculator, group: 'main' },
  { id: 'courses', icon: BookOpen, group: 'main' },
  { id: 'question-bank', icon: HelpCircle, group: 'main' },
  { id: 'planner', icon: Calendar, group: 'tools' },
  { id: 'notes', icon: NotebookPen, group: 'tools' },
  { id: 'flashcards', icon: Layers, group: 'tools' },
  { id: 'library', icon: Library, group: 'tools' },
  { id: 'analytics', icon: BarChart3, group: 'tools' },
  { id: 'community', icon: Users, group: 'community' },
  { id: 'teacher', icon: GraduationCap, group: 'community' },
  { id: 'notifications', icon: Bell, group: 'account' },
  { id: 'profile', icon: UserIcon, group: 'account' },
  { id: 'settings', icon: Settings, group: 'account' },
];

const AppShell: React.FC = () => {
  const {
    lang,
    setLang,
    colorMode,
    setThemeId,
    toggleColorMode,
    t,
    user,
    profile,
    authReady,
    isAdmin,
    needsPasswordSetup,
    linkedProviders,
    resendVerification,
    logout,
    toast,
    showToast,
  } = useApp();

  const [active, setActive] = useState<NavSection>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') return 'admin';
    return 'home';
  });
  const [selectedLessonId, setSelectedLessonId] = useState<string | undefined>(undefined);
  const [videoSearchSeed, setVideoSearchSeed] = useState<string | null>(null);
  const [seededTutorPrompt, setSeededTutorPrompt] = useState<{
    prompt: string;
    subject?: string;
    webSearch?: boolean;
    nonce: number;
  } | null>(null);
  const [seededQuiz, setSeededQuiz] = useState<{
    topic: string;
    subject?: string;
    count?: number;
    nonce: number;
  } | null>(null);
  const [seededStudioTool, setSeededStudioTool] = useState<{
    tool: StudioToolId;
    topic?: string;
    subject?: string;
    nonce: number;
  } | null>(null);
  const [seededFlashcards, setSeededFlashcards] = useState<{
    topic: string;
    subject?: string;
    count?: number;
    nonce: number;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [refreshSpin, setRefreshSpin] = useState(false);

  // Lock screen unlock challenge state
  const [showUnlockChallenge, setShowUnlockChallenge] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [challengePair, setChallengePair] = useState<[number, number]>(() => [7, 8]);

  const routineGuard = useRoutineGuard(active);
  useRealtimeNotifications(lang, profile, Boolean(user));

  const navigate = (section: NavSection, payload?: { lessonId?: string }) => {
    setActive(section);
    setSelectedLessonId(payload?.lessonId);
    setDrawerOpen(false);
    setSearchFocused(false);
    setGlobalQuery('');
    if (typeof window !== 'undefined') {
      const targetPath = section === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGlobalRefresh = () => {
    if (refreshSpin) return;
    setRefreshSpin(true);
    setRefreshNonce((n) => n + 1);
    showToast(lang === 'bn' ? 'পৃষ্ঠা হালনাগাদ করা হয়েছে।' : 'View refreshed.', 'info');
    window.setTimeout(() => setRefreshSpin(false), 650);
  };

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const lessonMatches = SAMPLE_LESSONS.filter(
      (l) =>
        l.titleBn.toLowerCase().includes(q) ||
        l.titleEn.toLowerCase().includes(q) ||
        l.subjectLabelBn.toLowerCase().includes(q) ||
        l.subjectLabelEn.toLowerCase().includes(q)
    ).map((l) => ({
      type: lang === 'bn' ? 'পাঠ' : 'Lesson',
      title: lang === 'bn' ? l.titleBn : l.titleEn,
      action: () => navigate('courses', { lessonId: l.id }),
    }));
    const resourceMatches = OFFICIAL_LIBRARY_RESOURCES.filter(
      (r) => r.titleBn.toLowerCase().includes(q) || r.titleEn.toLowerCase().includes(q)
    ).map((r) => ({
      type: lang === 'bn' ? 'লাইব্রেরি' : 'Library',
      title: lang === 'bn' ? r.titleBn : r.titleEn,
      action: () => navigate('library'),
    }));
    return [...lessonMatches, ...resourceMatches].slice(0, 6);
  }, [globalQuery, lang]);

  const studentContext = useMemo(() => buildStudentContext(profile), [profile]);

  const lynxAppSnapshot = useMemo(() => {
    const now = routineGuard.nowClock || new Date();
    const todayDow = now.getDay();
    const todayMeta = PURE_WEEK_DAYS[todayDow];
    const nowClockStr = formatTime12h(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, 'en');
    const routineLines = routineGuard.routines.slice(0, 18).map((r) => {
      const targetDay = r.daysOfWeek.includes(todayDow) ? todayDow : (r.daysOfWeek[0] ?? todayDow);
      const win = getRoutineTaskWindowStatus(r, targetDay, now);
      const dayLabels = (r.daysOfWeek?.length === 7 ? ['All Week'] : r.daysOfWeek.map((d) => PURE_WEEK_DAYS[d]?.enShort || String(d))).join('/');
      const range = `${formatTime12h(r.time, 'en')}–${formatTime12h(r.endTime, 'en')}`;
      return `${range} ${r.title} [${dayLabels}] (${win.status})`;
    });
    let syllabusSummary = '';
    try {
      const raw = localStorage.getItem('bp_syllabus_v1');
      if (raw) {
        const list = JSON.parse(raw) as Array<{
          name: string;
          chapters: Array<{ title: string; status: string }>;
        }>;
        if (Array.isArray(list) && list.length > 0) {
          syllabusSummary = list
            .slice(0, 6)
            .map((s) => {
              const total = s.chapters?.length || 0;
              const done = (s.chapters || []).filter((c) => c.status === 'completed').length;
              return `${s.name}: ${done}/${total}`;
            })
            .join(', ');
        }
      }
    } catch {
      // ignore
    }
    let specialSummary = '';
    try {
      const raw = localStorage.getItem('bp_special_days_v1');
      if (raw) {
        const list = JSON.parse(raw) as Array<{ title: string; date: string }>;
        if (Array.isArray(list) && list.length > 0) {
          specialSummary = list
            .slice(0, 5)
            .map((d) => `${d.title} (${d.date})`)
            .join(', ');
        }
      }
    } catch {
      // ignore
    }
    let connectedSkillsSummary = '';
    try {
      const rawSkills = localStorage.getItem('bp_connected_skills_v1');
      if (rawSkills) {
        const parsed = JSON.parse(rawSkills);
        if (Array.isArray(parsed) && parsed.length > 0) {
          connectedSkillsSummary = parsed.join(', ');
        }
      }
    } catch {
      // ignore
    }
    return [
      `Current Date & Clock: ${todayMeta?.en || ''} (${routineGuard.todayKey}), ${nowClockStr}`,
      `Weekly Routines (${routineGuard.routines.length} total): ${routineLines.length > 0 ? routineLines.join('; ') : 'none'}`,
      `Syllabus: ${syllabusSummary || 'none'}`,
      `Upcoming Special Days: ${specialSummary || 'none'}`,
      connectedSkillsSummary ? `Connected Tutor Apps: ${connectedSkillsSummary}` : '',
      profile?.dailyGoalMinutes ? `Daily Goal: ${profile.dailyGoalMinutes} min` : '',
      `Theme mode: ${colorMode}, Language: ${lang}`,
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1800);
  }, [routineGuard.routines, routineGuard.todayKey, routineGuard.nowClock, profile?.dailyGoalMinutes, colorMode, lang]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--bg-canvas)' }}>
        <div className="glass-modal rounded-3xl px-8 py-7 text-center space-y-4 w-full max-w-xs">
          <div className="flex justify-center">
            <BrandWordmark />
          </div>
          <div className="glass-loader-bar h-1.5 rounded-full w-full" />
          <p className="text-xs font-semibold text-muted">{t.loading}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGateView />;
  }

  const isDedicatedTutor = active === 'ai-tutor' || active === 'exams';

  const renderContent = () => {
    switch (active) {
      case 'home':
      case 'learning':
        return <DashboardView key={`home-${refreshNonce}`} onNavigate={navigate} />;
      case 'notices':
        return <NoticeBoardView key={`notices-${refreshNonce}`} />;
      case 'test-papers':
        return <TestPapersView refreshNonce={refreshNonce} />;
      case 'routine':
        return <RoutineTrackerView guard={routineGuard} />;
      case 'syllabus':
        return <SyllabusView key={`syllabus-${refreshNonce}`} onNavigate={navigate} />;
      case 'special-days':
        return <SpecialDaysView key={`sdays-${refreshNonce}`} />;
      case 'videos':
        return <VideoHubView key={`videos-${refreshNonce}`} onNavigate={navigate} initialQuery={videoSearchSeed} />;
      case 'tools':
        return <BDStudentToolsView />;
      case 'courses':
        return <CoursesView key={`courses-${refreshNonce}`} initialLessonId={selectedLessonId} />;
      case 'ai-tutor':
        return (
          <AITutorView
            onBack={() => navigate('home')}
            seededPrompt={seededTutorPrompt}
            onConsumeSeededPrompt={() => setSeededTutorPrompt(null)}
            seededQuiz={seededQuiz}
            onConsumeSeededQuiz={() => setSeededQuiz(null)}
            seededStudioTool={seededStudioTool}
            onConsumeSeededStudioTool={() => setSeededStudioTool(null)}
            onOpenFlashcardsSection={(topic, subj) => {
              setSeededFlashcards({ topic, subject: subj, nonce: Date.now() });
              navigate('flashcards');
            }}
            onExecuteAppAction={(action) => handleLynxAction(action as LynxActionPayload, { suppressNavigate: true })}
            onOpenRoutine={() => navigate('routine')}
          />
        );
      case 'question-bank':
        return <QuestionBankView key={`qbank-${refreshNonce}`} />;
      case 'exams':
        return (
          <AITutorView
            onBack={() => navigate('home')}
            seededPrompt={seededTutorPrompt}
            onConsumeSeededPrompt={() => setSeededTutorPrompt(null)}
            seededQuiz={
              seededQuiz || {
                topic: lang === 'bn' ? 'অধ্যায়ভিত্তিক অনুশীলন কুইজ' : 'Practice Quiz',
                nonce: refreshNonce || 1,
              }
            }
            onConsumeSeededQuiz={() => setSeededQuiz(null)}
            seededStudioTool={seededStudioTool}
            onConsumeSeededStudioTool={() => setSeededStudioTool(null)}
            onOpenFlashcardsSection={(topic, subj) => {
              setSeededFlashcards({ topic, subject: subj, nonce: Date.now() });
              navigate('flashcards');
            }}
            onExecuteAppAction={(action) => handleLynxAction(action as LynxActionPayload, { suppressNavigate: true })}
            onOpenRoutine={() => navigate('routine')}
          />
        );
      case 'planner':
        return <PlannerView key={`planner-${refreshNonce}`} />;
      case 'notes':
        return <NotesView key={`notes-${refreshNonce}`} />;
      case 'flashcards':
        return (
          <FlashcardsView
            key={`cards-${refreshNonce}`}
            initialSeed={seededFlashcards}
            onConsumeSeed={() => setSeededFlashcards(null)}
          />
        );
      case 'library':
        return <LibraryView key={`lib-${refreshNonce}`} />;
      case 'analytics':
        return <AnalyticsView key={`analytics-${refreshNonce}`} />;
      case 'achievements':
        return <AnalyticsView showAchievementsOnly />;
      case 'community':
        return <CommunityView key={`comm-${refreshNonce}`} />;
      case 'teacher':
        return <TeacherPortalView key={`teacher-${refreshNonce}`} />;
      case 'admin':
        return <AdminPanelView key={`admin-${refreshNonce}`} />;
      case 'notifications':
        return <NotificationsView key={`notif-${refreshNonce}`} guard={routineGuard} onNavigate={navigate} />;
      case 'profile':
        return <ProfileSettingsView section="profile" />;
      case 'settings':
        return <ProfileSettingsView section="settings" />;
      default:
        return <DashboardView onNavigate={navigate} />;
    }
  };

  const sidebarItems = isAdmin
    ? [...NAV_ITEMS, { id: 'admin' as NavSection, icon: Shield, group: 'account' as const }]
    : NAV_ITEMS;

  const mobileTabs: { id: NavSection; icon: React.ElementType }[] = [
    { id: 'home', icon: Home },
    { id: 'notices', icon: Megaphone },
    { id: 'ai-tutor', icon: Sparkles },
    { id: 'test-papers', icon: FileSpreadsheet },
    { id: 'routine', icon: AlarmClock },
  ];

  const handleOpenUnlockChallenge = () => {
    const a = 6 + Math.floor(Math.random() * 6);
    const b = 4 + Math.floor(Math.random() * 6);
    setChallengePair([a, b]);
    setUnlockInput('');
    setShowUnlockChallenge(true);
  };

  const handleVerifyUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = challengePair[0] + challengePair[1];
    if (Number(unlockInput.trim()) === expected) {
      routineGuard.grantTemporaryUnlock(10);
      setShowUnlockChallenge(false);
      showToast(
        lang === 'bn' ? '১০ মিনিটের জন্য সাময়িকভাবে আনলক হয়েছে।' : 'Temporarily unlocked for 10 minutes.',
        'info'
      );
    } else {
      showToast(lang === 'bn' ? 'সঠিক উত্তর দিন।' : 'Incorrect answer, try again.', 'error');
    }
  };

  const handleLynxAction = async (
    action: LynxActionPayload,
    options?: { suppressNavigate?: boolean }
  ): Promise<string | void> => {
    const validSections = new Set<string>([
      ...NAV_ITEMS.map((item) => item.id),
      'learning',
      'achievements',
      ...(isAdmin ? ['admin'] : []),
    ]);
    const aliasMap: Record<string, NavSection> = {
      dashboard: 'home',
      quiz: 'ai-tutor',
      studio: 'ai-tutor',
      leaderboard: 'analytics',
    };
    const maybeNavigate = (section: NavSection) => {
      if (!options?.suppressNavigate) {
        navigate(section);
      }
    };
    const cleanDaysOfWeek = (rawDays?: number[]): number[] => {
      if (!Array.isArray(rawDays)) return [...ALL_WEEKDAYS];
      const cleaned = Array.from(
        new Set(rawDays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
      ).sort((a, b) => a - b);
      return cleaned.length > 0 ? cleaned : [...ALL_WEEKDAYS];
    };
    const formatDaysBrief = (days: number[]) => {
      if (days.length === 7) return lang === 'bn' ? 'সপ্তাহের প্রতিদিন' : 'All 7 days';
      return days.map((d) => (lang === 'bn' ? PURE_WEEK_DAYS[d]?.bnShort : PURE_WEEK_DAYS[d]?.enShort) || '').join(', ');
    };

    switch (action.type) {
      case 'navigate': {
        const raw = (action.section || '').toLowerCase().trim();
        const mapped = (aliasMap[raw] || raw) as NavSection;
        if (validSections.has(mapped)) {
          navigate(mapped);
          return lang === 'bn' ? `${t.nav[mapped] || mapped} খোলা হয়েছে` : `Opened ${t.nav[mapped] || mapped}`;
        }
        return;
      }
      case 'generate_flashcards': {
        const topic = (action.topic || '').trim();
        if (!topic) return;
        const count = Math.max(1, Math.min(50, Math.round(Number(action.count) || 15)));
        const subject = normalizeSubjectLabel(action.subject || topic);
        const res = await api.generateFlashcards({ topic, subject, count, language: lang });
        const cards = (res.cards || []).slice(0, count);
        if (!cards.length) return;
        if (user && user.emailVerified) {
          const now = new Date().toISOString();
          try {
            for (let i = 0; i < cards.length; i += 5) {
              const chunk = cards.slice(i, i + 5);
              await Promise.all(
                chunk.map((c) =>
                  addDoc(collection(db, 'flashcards'), {
                    ownerId: user.uid,
                    subject: (normalizeSubjectLabel(c.subject || subject).trim() || 'General').slice(0, 100),
                    front: (String(c.front || '').trim() || topic).slice(0, 1000),
                    back: (String(c.back || '').trim() || '—').slice(0, 3000),
                    easeFactor: 2.5,
                    intervalDays: 0,
                    repetitions: 0,
                    nextReviewAt: now,
                    createdAt: now,
                    updatedAt: now,
                  })
                )
              );
            }
            setRefreshNonce((n) => n + 1);
            maybeNavigate('flashcards');
            const msg =
              lang === 'bn'
                ? `${formatNum(cards.length, 'bn')}টি ফ্ল্যাশকার্ড তৈরি ও সেভ হয়েছে!`
                : `Created & saved ${cards.length} flashcards!`;
            showToast(msg, 'success');
            return msg;
          } catch (error) {
            showToast(reportFirestoreError(error, OperationType.CREATE, 'flashcards', lang), 'error');
            return;
          }
        }
        maybeNavigate('flashcards');
        showToast(
          lang === 'bn'
            ? 'ফ্ল্যাশকার্ড সেভ করতে ইমেইল যাচাই করুন।'
            : 'Please verify your email to save flashcards.',
          'info'
        );
        return;
      }
      case 'create_routine': {
        const desc = (action.description || action.topic || '').trim();
        if (!desc) return;
        const now = routineGuard.nowClock || new Date();
        const existingRoutines = routineGuard.routines.slice(0, 40).map((r) => {
          const d = r.daysOfWeek.includes(now.getDay()) ? now.getDay() : (r.daysOfWeek[0] ?? now.getDay());
          const win = getRoutineTaskWindowStatus(r, d, now);
          return {
            title: r.title,
            time: r.time,
            endTime: r.endTime,
            daysOfWeek: r.daysOfWeek,
            status: win.status,
          };
        });
        const res = await api.generateRoutine({
          description: desc,
          language: lang,
          classLevel: studentContext.classLevel,
          group: studentContext.group,
          board: studentContext.board,
          targetExam: studentContext.targetExam,
          existingRoutines,
        });
        const items = res.items || [];
        if (!items.length) return;
        const mappedItems = items.map((item) => {
          const startTime = normalizeHHMM(item.time || '07:00', '07:00');
          const endTime =
            item.endTime && /^\d{1,2}:\d{2}$/.test(item.endTime.trim())
              ? normalizeHHMM(item.endTime, computeEndTimeFromStartDuration(startTime, item.durationMinutes || 45))
              : computeEndTimeFromStartDuration(startTime, item.durationMinutes || 45);
          const durationMinutes = computeDurationFromRange(startTime, endTime);
          const daysOfWeek = cleanDaysOfWeek(
            Array.isArray(item.daysOfWeek) && item.daysOfWeek.length > 0 ? item.daysOfWeek : action.daysOfWeek
          );
          return {
            title: item.title,
            time: startTime,
            endTime,
            durationMinutes,
            category: item.category || 'study',
            alarmEnabled: item.alarmEnabled !== false,
            sound: item.sound || 'chime',
            note: item.note || '',
            repeat: 'weekly' as const,
            daysOfWeek,
          };
        });
        if (action.replace) {
          routineGuard.replaceWeeklyRoutines(mappedItems);
        } else {
          routineGuard.addRoutinesBatch(mappedItems);
        }
        maybeNavigate('routine');
        const msg =
          lang === 'bn'
            ? `${formatNum(items.length, 'bn')}টি রুটিন টাস্ক ${action.replace ? 'প্রতিস্থাপিত' : 'যুক্ত'} হয়েছে!`
            : `${action.replace ? 'Replaced with' : 'Added'} ${items.length} weekday routine tasks!`;
        showToast(msg, 'success');
        return msg;
      }
      case 'clear_routine': {
        let scope: 'all' | 'weekly' | number = 'all';
        if (Array.isArray(action.daysOfWeek) && action.daysOfWeek.length === 1) {
          scope = action.daysOfWeek[0];
        } else if (action.scope === 'weekly') {
          scope = 'weekly';
        }
        let removed = 0;
        if (Array.isArray(action.daysOfWeek) && action.daysOfWeek.length > 1 && action.daysOfWeek.length < 7) {
          for (const d of action.daysOfWeek) {
            removed += routineGuard.clearRoutines(d);
          }
        } else {
          removed = routineGuard.clearRoutines(scope);
        }
        maybeNavigate('routine');
        const msg =
          removed > 0
            ? lang === 'bn'
              ? `${formatNum(removed, 'bn')}টি রুটিন টাস্ক মুছে ফেলা হয়েছে।`
              : `Cleared ${removed} routine tasks.`
            : lang === 'bn'
            ? 'মুছে ফেলার মতো কোনো রুটিন টাস্ক ছিল না।'
            : 'No matching routine tasks to clear.';
        showToast(msg, 'info');
        return msg;
      }
      case 'add_routine_task': {
        const title = (action.title || action.topic || '').trim();
        if (!title) return;
        const time = normalizeHHMM(action.time || '07:00', '07:00');
        const rawDur = Math.max(5, Math.min(1439, Math.round(Number(action.durationMinutes) || 45)));
        const endTime =
          action.endTime && /^\d{1,2}:\d{2}$/.test(action.endTime.trim())
            ? normalizeHHMM(action.endTime, computeEndTimeFromStartDuration(time, rawDur))
            : computeEndTimeFromStartDuration(time, rawDur);
        const durationMinutes = computeDurationFromRange(time, endTime);
        const daysOfWeek = cleanDaysOfWeek(action.daysOfWeek);
        const allowedCats = new Set(['study', 'prayer', 'exercise', 'break', 'exam', 'other']);
        const category = (action.category && allowedCats.has(action.category) ? action.category : 'study') as
          | 'study'
          | 'prayer'
          | 'exercise'
          | 'break'
          | 'exam'
          | 'other';
        routineGuard.addRoutine({
          title,
          time,
          endTime,
          durationMinutes,
          category,
          alarmEnabled: action.alarmEnabled !== false,
          sound: 'chime',
          repeat: 'weekly',
          daysOfWeek,
        });
        maybeNavigate('routine');
        const rangeStr = formatTimeRange12h(time, endTime, lang);
        const daysBrief = formatDaysBrief(daysOfWeek);
        const msg =
          lang === 'bn'
            ? `${daysBrief} (${rangeStr}): "${title}" যুক্ত হয়েছে`
            : `Added "${title}" (${rangeStr} · ${daysBrief})`;
        showToast(msg, 'success');
        return msg;
      }
      case 'update_routine_task': {
        const needle = (action.match || action.title || action.time || '').trim().toLowerCase();
        if (!needle) return;
        const target = routineGuard.routines.find(
          (r) => r.title.toLowerCase().includes(needle) || r.time.includes(needle)
        );
        if (!target) {
          const miss =
            lang === 'bn' ? `"${needle}" নামে কোনো টাস্ক পাওয়া যায়নি` : `No routine task matched "${needle}"`;
          showToast(miss, 'error');
          return miss;
        }
        const patch: Record<string, unknown> = {};
        if (action.title?.trim() && action.title.trim().toLowerCase() !== needle) {
          patch.title = action.title.trim();
        }
        const nextStart = action.time ? normalizeHHMM(action.time, target.time) : target.time;
        if (action.time) {
          patch.time = nextStart;
        }
        if (action.endTime && /^\d{1,2}:\d{2}$/.test(action.endTime.trim())) {
          const nextEnd = normalizeHHMM(action.endTime, target.endTime);
          patch.endTime = nextEnd;
          patch.durationMinutes = computeDurationFromRange(nextStart, nextEnd);
        } else if (typeof action.durationMinutes === 'number' && Number.isFinite(action.durationMinutes)) {
          const dur = Math.max(5, Math.min(1439, Math.round(action.durationMinutes)));
          patch.durationMinutes = dur;
          patch.endTime = computeEndTimeFromStartDuration(nextStart, dur);
        } else if (action.time) {
          patch.endTime = computeEndTimeFromStartDuration(nextStart, target.durationMinutes);
        }
        if (typeof action.alarmEnabled === 'boolean') {
          patch.alarmEnabled = action.alarmEnabled;
        }
        if (Array.isArray(action.daysOfWeek) && action.daysOfWeek.length > 0) {
          patch.daysOfWeek = cleanDaysOfWeek(action.daysOfWeek);
        }
        const allowedCats = new Set(['study', 'prayer', 'exercise', 'break', 'exam', 'other']);
        if (action.category && allowedCats.has(action.category)) {
          patch.category = action.category;
        }
        routineGuard.updateRoutine(target.id, patch);
        maybeNavigate('routine');
        const msg =
          lang === 'bn'
            ? `"${(patch.title as string) || target.title}" আপডেট হয়েছে`
            : `Updated "${(patch.title as string) || target.title}"`;
        showToast(msg, 'success');
        return msg;
      }
      case 'delete_routine_task': {
        const needle = (action.match || action.title || action.time || '').trim().toLowerCase();
        if (!needle) return;
        const filterDays =
          Array.isArray(action.daysOfWeek) && action.daysOfWeek.length > 0 && action.daysOfWeek.length < 7
            ? cleanDaysOfWeek(action.daysOfWeek)
            : null;
        const matched = routineGuard.routines.filter((r) => {
          const nameOrTimeMatch = r.title.toLowerCase().includes(needle) || r.time.includes(needle);
          if (!nameOrTimeMatch) return false;
          if (!filterDays) return true;
          return r.daysOfWeek.some((d) => filterDays.includes(d));
        });
        for (const r of matched) {
          if (filterDays) {
            const remaining = r.daysOfWeek.filter((d) => !filterDays.includes(d));
            if (remaining.length > 0) {
              routineGuard.updateRoutine(r.id, { daysOfWeek: remaining });
              continue;
            }
          }
          routineGuard.deleteRoutine(r.id);
        }
        maybeNavigate('routine');
        const msg =
          matched.length > 0
            ? lang === 'bn'
              ? `${formatNum(matched.length, 'bn')}টি টাস্ক মুছে ফেলা হয়েছে`
              : `Deleted ${matched.length} routine task(s)`
            : lang === 'bn'
            ? `"${needle}" নামে কোনো টাস্ক পাওয়া যায়নি`
            : `No task matched "${needle}"`;
        showToast(msg, matched.length > 0 ? 'info' : 'error');
        return msg;
      }
      case 'toggle_routine_done': {
        const needle = (action.match || action.title || '').trim().toLowerCase();
        if (!needle) return;
        const now = routineGuard.nowClock || new Date();
        const targetDay =
          Array.isArray(action.daysOfWeek) && action.daysOfWeek.length === 1
            ? Math.max(0, Math.min(6, action.daysOfWeek[0]))
            : now.getDay();
        const target = routineGuard.routines.find(
          (r) => r.title.toLowerCase().includes(needle) || r.time.includes(needle)
        );
        if (!target) {
          return lang === 'bn' ? `"${needle}" টাস্কটি পাওয়া যায়নি` : `Task "${needle}" not found`;
        }
        const targetDateKey = `${getDateForWeekdayInCurrentWeek(targetDay, now).getFullYear()}-${String(getDateForWeekdayInCurrentWeek(targetDay, now).getMonth() + 1).padStart(2, '0')}-${String(getDateForWeekdayInCurrentWeek(targetDay, now).getDate()).padStart(2, '0')}`;
        const currentlyDone = target.completedDates.includes(targetDateKey);
        const wantDone = typeof action.done === 'boolean' ? action.done : !currentlyDone;
        if (currentlyDone !== wantDone) {
          const res = routineGuard.toggleRoutineDone(target.id, targetDay, now);
          if (!res.ok) {
            const lockMsg =
              res.status === 'missed'
                ? lang === 'bn'
                  ? `"${target.title}"-এর সময় শেষ — এই সপ্তাহের জন্য লকড (পরের সপ্তাহে আনলক হবে)।`
                  : `"${target.title}" time window ended — locked for this week (unlocks next week).`
                : res.status === 'upcoming'
                ? lang === 'bn'
                  ? `"${target.title}" এখনো শুরু হয়নি (${formatTime12h(target.time, 'bn')}) — নির্ধারিত সময়েই সম্পন্ন করা যাবে।`
                  : `"${target.title}" hasn't started yet (${formatTime12h(target.time, 'en')}) — locked until its time window.`
                : lang === 'bn'
                ? `"${target.title}" আজকের রুটিনে নেই।`
                : `"${target.title}" is not scheduled on this weekday.`;
            showToast(lockMsg, 'error');
            return lockMsg;
          }
        }
        const msg = wantDone
          ? lang === 'bn'
            ? `"${target.title}" সম্পন্ন চিহ্নিত হয়েছে`
            : `Marked "${target.title}" done`
          : lang === 'bn'
          ? `"${target.title}" বাকি তালিকায় ফিরিয়ে আনা হয়েছে`
          : `Unchecked "${target.title}"`;
        showToast(msg, 'success');
        return msg;
      }
      case 'add_syllabus_chapter': {
        const subjectName = (action.subject || 'General').trim();
        const chapterTitle = (action.chapter || action.title || action.topic || '').trim();
        if (!chapterTitle) return;
        const priority =
          action.priority === 'high' || action.priority === 'low' ? action.priority : 'medium';
        try {
          const raw = localStorage.getItem('bp_syllabus_v1');
          const list: Array<{ id: string; name: string; chapters: Array<Record<string, unknown>> }> = raw
            ? JSON.parse(raw)
            : [];
          const existing = list.find((s) => s.name.toLowerCase() === subjectName.toLowerCase());
          const newChapter = {
            id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            title: chapterTitle,
            status: 'not_started',
            confidence: 2,
            priority,
          };
          if (existing) {
            existing.chapters = [...existing.chapters, newChapter];
          } else {
            list.push({
              id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              name: subjectName,
              chapters: [newChapter],
            });
          }
          localStorage.setItem('bp_syllabus_v1', JSON.stringify(list));
        } catch {
          // ignore storage errors
        }
        setRefreshNonce((n) => n + 1);
        navigate('syllabus');
        const msg = lang === 'bn' ? `সিলেবাসে "${chapterTitle}" যুক্ত হয়েছে` : `Added "${chapterTitle}" to syllabus`;
        showToast(msg, 'success');
        return msg;
      }
      case 'mark_chapter_done': {
        const needle = (action.match || action.chapter || action.title || '').trim().toLowerCase();
        if (!needle) return;
        const nextStatus = action.status || 'completed';
        let updatedTitle = '';
        try {
          const raw = localStorage.getItem('bp_syllabus_v1');
          const list: Array<{ id: string; name: string; chapters: Array<{ title: string; status: string }> }> = raw
            ? JSON.parse(raw)
            : [];
          for (const sub of list) {
            for (const ch of sub.chapters || []) {
              if (ch.title.toLowerCase().includes(needle)) {
                ch.status = nextStatus;
                updatedTitle = ch.title;
                break;
              }
            }
            if (updatedTitle) break;
          }
          if (updatedTitle) {
            localStorage.setItem('bp_syllabus_v1', JSON.stringify(list));
          }
        } catch {
          // ignore
        }
        if (!updatedTitle) {
          return lang === 'bn' ? `"${needle}" অধ্যায় পাওয়া যায়নি` : `Chapter "${needle}" not found`;
        }
        setRefreshNonce((n) => n + 1);
        navigate('syllabus');
        const msg =
          lang === 'bn'
            ? `"${updatedTitle}" আপডেট করা হয়েছে`
            : `Updated "${updatedTitle}" status`;
        showToast(msg, 'success');
        return msg;
      }
      case 'delete_syllabus_chapter': {
        const needle = (action.match || action.chapter || action.title || '').trim().toLowerCase();
        if (!needle) return;
        let removed = 0;
        try {
          const raw = localStorage.getItem('bp_syllabus_v1');
          const list: Array<{ id: string; name: string; chapters: Array<{ title: string }> }> = raw
            ? JSON.parse(raw)
            : [];
          for (const sub of list) {
            const before = (sub.chapters || []).length;
            sub.chapters = (sub.chapters || []).filter((c) => !c.title.toLowerCase().includes(needle));
            removed += before - sub.chapters.length;
          }
          localStorage.setItem('bp_syllabus_v1', JSON.stringify(list));
        } catch {
          // ignore
        }
        setRefreshNonce((n) => n + 1);
        navigate('syllabus');
        const msg =
          removed > 0
            ? lang === 'bn'
              ? `${formatNum(removed, 'bn')}টি অধ্যায় মুছে ফেলা হয়েছে`
              : `Deleted ${removed} chapter(s)`
            : lang === 'bn'
            ? `"${needle}" অধ্যায় পাওয়া যায়নি`
            : `No chapter matched "${needle}"`;
        showToast(msg, removed > 0 ? 'info' : 'error');
        return msg;
      }
      case 'clear_syllabus': {
        const subjectNeedle = (action.subject || action.match || '').trim().toLowerCase();
        let removedSubjects = 0;
        try {
          if (subjectNeedle) {
            const raw = localStorage.getItem('bp_syllabus_v1');
            const list: Array<{ id: string; name: string; chapters: Array<Record<string, unknown>> }> = raw
              ? JSON.parse(raw)
              : [];
            const kept = list.filter((s) => !s.name.toLowerCase().includes(subjectNeedle));
            removedSubjects = list.length - kept.length;
            localStorage.setItem('bp_syllabus_v1', JSON.stringify(kept));
          } else {
            const raw = localStorage.getItem('bp_syllabus_v1');
            const list: unknown[] = raw ? JSON.parse(raw) : [];
            removedSubjects = list.length;
            localStorage.setItem('bp_syllabus_v1', JSON.stringify([]));
          }
        } catch {
          // ignore
        }
        setRefreshNonce((n) => n + 1);
        navigate('syllabus');
        const msg =
          removedSubjects > 0
            ? lang === 'bn'
              ? subjectNeedle
                ? `"${action.subject || action.match}" সিলেবাস থেকে মুছে ফেলা হয়েছে`
                : 'পুরো সিলেবাস মুছে ফেলা হয়েছে'
              : subjectNeedle
              ? `Removed "${action.subject || action.match}" from syllabus`
              : 'Cleared entire syllabus'
            : lang === 'bn'
            ? 'মুছে ফেলার মতো কোনো সিলেবাস আইটেম ছিল না'
            : 'No syllabus items to clear';
        showToast(msg, removedSubjects > 0 ? 'info' : 'error');
        return msg;
      }
      case 'add_special_day': {
        const title = (action.title || action.topic || '').trim();
        const date = (action.date || '').trim() || new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
        if (!title) return;
        const allowedCats = new Set([
          'half_yearly',
          'annual',
          'pre_test',
          'test',
          'board',
          'admission',
          'model',
          'deadline',
          'holiday',
        ]);
        const category = action.category && allowedCats.has(action.category) ? action.category : 'model';
        try {
          const raw = localStorage.getItem('bp_special_days_v1');
          const list: Array<Record<string, unknown>> = raw ? JSON.parse(raw) : [];
          list.push({
            id: `sd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            title,
            date,
            category,
            alarmEnabled: true,
            leadMinutes: 1440,
          });
          localStorage.setItem('bp_special_days_v1', JSON.stringify(list));
        } catch {
          // ignore storage errors
        }
        setRefreshNonce((n) => n + 1);
        navigate('special-days');
        const msg = lang === 'bn' ? `"${title}" বিশেষ দিনে যুক্ত হয়েছে` : `Added "${title}" to Special Days`;
        showToast(msg, 'success');
        return msg;
      }
      case 'delete_special_day': {
        const needle = (action.match || action.title || '').trim().toLowerCase();
        if (!needle) return;
        let removed = 0;
        try {
          const raw = localStorage.getItem('bp_special_days_v1');
          const list: Array<{ title: string }> = raw ? JSON.parse(raw) : [];
          const kept = list.filter((d) => !String(d.title || '').toLowerCase().includes(needle));
          removed = list.length - kept.length;
          localStorage.setItem('bp_special_days_v1', JSON.stringify(kept));
        } catch {
          // ignore
        }
        setRefreshNonce((n) => n + 1);
        navigate('special-days');
        const msg =
          removed > 0
            ? lang === 'bn'
              ? `${formatNum(removed, 'bn')}টি বিশেষ দিন মুছে ফেলা হয়েছে`
              : `Deleted ${removed} special day(s)`
            : lang === 'bn'
            ? `"${needle}" পাওয়া যায়নি`
            : `No special day matched "${needle}"`;
        showToast(msg, removed > 0 ? 'info' : 'error');
        return msg;
      }
      case 'update_special_day': {
        const needle = (action.match || action.title || '').trim().toLowerCase();
        if (!needle) return;
        let updatedTitle = '';
        try {
          const raw = localStorage.getItem('bp_special_days_v1');
          const list: Array<Record<string, unknown>> = raw ? JSON.parse(raw) : [];
          const allowedCats = new Set([
            'half_yearly',
            'annual',
            'pre_test',
            'test',
            'board',
            'admission',
            'model',
            'deadline',
            'holiday',
          ]);
          const target = list.find((d) => String(d.title || '').toLowerCase().includes(needle));
          if (target) {
            if (action.title?.trim() && action.title.trim().toLowerCase() !== needle) {
              target.title = action.title.trim();
            }
            if (action.date?.trim()) {
              target.date = action.date.trim();
            }
            if (action.category && allowedCats.has(action.category)) {
              target.category = action.category;
            }
            if (typeof action.alarmEnabled === 'boolean') {
              target.alarmEnabled = action.alarmEnabled;
            }
            updatedTitle = String(target.title || needle);
            localStorage.setItem('bp_special_days_v1', JSON.stringify(list));
          }
        } catch {
          // ignore
        }
        if (!updatedTitle) {
          const miss = lang === 'bn' ? `"${needle}" বিশেষ দিন পাওয়া যায়নি` : `Special day "${needle}" not found`;
          showToast(miss, 'error');
          return miss;
        }
        setRefreshNonce((n) => n + 1);
        navigate('special-days');
        const msg = lang === 'bn' ? `"${updatedTitle}" আপডেট হয়েছে` : `Updated "${updatedTitle}"`;
        showToast(msg, 'success');
        return msg;
      }
      case 'set_daily_limit': {
        const rawMins = Number(action.minutes ?? action.durationMinutes ?? 0);
        if (!Number.isFinite(rawMins) || rawMins <= 0) return;
        const mins = Math.max(15, Math.min(720, Math.round(rawMins)));
        routineGuard.updateLimits({ dailyLimitEnabled: true, dailyLimitMinutes: mins });
        navigate('routine');
        const msg =
          lang === 'bn'
            ? `দৈনিক লিমিট ${formatNum(mins, 'bn')} মিনিটে সেট হয়েছে`
            : `Daily limit set to ${mins} minutes`;
        showToast(msg, 'success');
        return msg;
      }
      case 'set_voice_persona': {
        const detail: { voiceId?: string; emotion?: string; rate?: number } = {};
        if (action.voiceId) detail.voiceId = action.voiceId;
        if (action.emotion) detail.emotion = action.emotion;
        if (typeof action.speed === 'number' && Number.isFinite(action.speed)) {
          detail.rate = Math.max(0.75, Math.min(1.35, Number(action.speed)));
        }
        window.dispatchEvent(new CustomEvent('bp-lynx-voice-prefs', { detail }));
        const msg =
          lang === 'bn'
            ? 'LynX-এর কণ্ঠ ও টোন আপডেট হয়েছে'
            : 'LynX voice & tone updated';
        showToast(msg, 'success');
        return msg;
      }
      case 'set_voice_speed': {
        const rawSpeed = Number(action.speed);
        if (!Number.isFinite(rawSpeed)) return;
        const rate = Math.max(0.75, Math.min(1.35, Math.round(rawSpeed * 20) / 20));
        window.dispatchEvent(new CustomEvent('bp-lynx-voice-prefs', { detail: { rate } }));
        const msg =
          lang === 'bn'
            ? `কণ্ঠের গতি ${formatNum(rate, 'bn')}x সেট হয়েছে`
            : `Voice speed set to ${rate}x`;
        showToast(msg, 'success');
        return msg;
      }
      case 'ask_ai_tutor': {
        const promptText = (action.prompt || action.topic || '').trim();
        if (!promptText) return;
        const subj = action.subject ? normalizeSubjectLabel(action.subject) : undefined;
        setSeededTutorPrompt({ prompt: promptText, subject: subj, nonce: Date.now() });
        navigate('ai-tutor');
        const msg = lang === 'bn' ? 'এআই টিউটরে প্রশ্ন পাঠানো হয়েছে' : 'Sent question to AI Tutor';
        showToast(msg, 'success');
        return msg;
      }
      case 'add_note': {
        const content = (action.noteContent || action.description || action.prompt || '').trim();
        const title = (action.title || action.topic || content.slice(0, 48) || 'Study Note').trim().slice(0, 200);
        if (!title && !content) return;
        const subject = (normalizeSubjectLabel(action.subject || 'General').trim() || 'General').slice(0, 100);
        if (user && user.emailVerified) {
          const now = new Date().toISOString();
          try {
            await addDoc(collection(db, 'notes'), {
              ownerId: user.uid,
              title: title || 'Study Note',
              content: (content || title).slice(0, 14000),
              subject,
              pinned: false,
              createdAt: now,
              updatedAt: now,
            });
            setRefreshNonce((n) => n + 1);
            navigate('notes');
            const msg = lang === 'bn' ? `"${title}" নোট সেভ হয়েছে` : `Saved note "${title}"`;
            showToast(msg, 'success');
            return msg;
          } catch (error) {
            showToast(reportFirestoreError(error, OperationType.CREATE, 'notes', lang), 'error');
            return;
          }
        }
        navigate('notes');
        showToast(
          lang === 'bn' ? 'নোট সেভ করতে ইমেইল যাচাই করুন।' : 'Please verify your email to save notes.',
          'info'
        );
        return;
      }
      case 'search_videos': {
        const query = (action.query || action.topic || '').trim();
        if (!query) return;
        setVideoSearchSeed(`${query}`);
        setRefreshNonce((n) => n + 1);
        navigate('videos');
        return lang === 'bn' ? `ভিডিও খোঁজা হচ্ছে: ${query}` : `Searching videos: ${query}`;
      }
      case 'add_task': {
        const title = (action.title || action.topic || '').trim().slice(0, 200);
        if (!title) return;
        const subject = (normalizeSubjectLabel(action.subject || 'General').trim() || 'General').slice(0, 100);
        const dueDate = (action.dueDate || action.date || '').trim() || new Date().toISOString().slice(0, 10);
        const priority: 'low' | 'medium' | 'high' =
          action.priority === 'high' || action.priority === 'low' ? action.priority : 'medium';
        const durationMinutes = Math.max(10, Math.min(240, Math.round(Number(action.durationMinutes) || 45)));
        if (user && user.emailVerified) {
          const now = new Date().toISOString();
          try {
            await addDoc(collection(db, 'tasks'), {
              ownerId: user.uid,
              title,
              subject,
              dueDate,
              priority,
              completed: false,
              durationMinutes,
              createdAt: now,
              updatedAt: now,
            });
            setRefreshNonce((n) => n + 1);
            navigate('planner');
            const msg = lang === 'bn' ? `"${title}" টাস্ক যুক্ত হয়েছে` : `Added task "${title}"`;
            showToast(msg, 'success');
            return msg;
          } catch (error) {
            showToast(reportFirestoreError(error, OperationType.CREATE, 'tasks', lang), 'error');
            return;
          }
        }
        navigate('planner');
        showToast(
          lang === 'bn' ? 'টাস্ক সেভ করতে ইমেইল যাচাই করুন।' : 'Please verify your email to save planner tasks.',
          'info'
        );
        return;
      }
      case 'complete_task': {
        const needle = (action.match || action.title || action.topic || '').trim().toLowerCase();
        if (!needle && !action.taskId) return;
        if (!user || !user.emailVerified) {
          navigate('planner');
          showToast(
            lang === 'bn' ? 'টাস্ক আপডেট করতে ইমেইল যাচাই করুন।' : 'Please verify your email to update tasks.',
            'info'
          );
          return;
        }
        try {
          const snap = await getDocs(query(collection(db, 'tasks'), where('ownerId', '==', user.uid), limit(50)));
          const wantAll = needle === 'all' || needle === 'সব' || needle === 'সকল';
          const matched = snap.docs.filter((d) => {
            if (action.taskId && d.id === action.taskId) return true;
            const data = d.data() as { title?: string; subject?: string; completed?: boolean };
            if (wantAll) return !data.completed;
            return (
              String(data.title || '').toLowerCase().includes(needle) ||
              String(data.subject || '').toLowerCase().includes(needle)
            );
          });
          if (!matched.length) {
            const miss = lang === 'bn' ? `"${needle}" টাস্ক পাওয়া যায়নি` : `No task matched "${needle}"`;
            showToast(miss, 'error');
            return miss;
          }
          const wantDone = typeof action.done === 'boolean' ? action.done : true;
          const now = new Date().toISOString();
          await Promise.all(matched.map((d) => updateDoc(doc(db, 'tasks', d.id), { completed: wantDone, updatedAt: now })));
          setRefreshNonce((n) => n + 1);
          navigate('planner');
          const msg =
            lang === 'bn'
              ? `${formatNum(matched.length, 'bn')}টি টাস্ক ${wantDone ? 'সম্পন্ন' : 'বাকি'} চিহ্নিত হয়েছে`
              : `Updated ${matched.length} task(s)`;
          showToast(msg, 'success');
          return msg;
        } catch (error) {
          showToast(reportFirestoreError(error, OperationType.UPDATE, 'tasks', lang), 'error');
          return;
        }
      }
      case 'delete_task': {
        const needle = (action.match || action.title || action.topic || '').trim().toLowerCase();
        if (!needle && !action.taskId) return;
        if (!user || !user.emailVerified) {
          navigate('planner');
          showToast(
            lang === 'bn' ? 'টাস্ক মুছতে ইমেইল যাচাই করুন।' : 'Please verify your email to delete tasks.',
            'info'
          );
          return;
        }
        try {
          const snap = await getDocs(query(collection(db, 'tasks'), where('ownerId', '==', user.uid), limit(50)));
          const wantAll = needle === 'all' || needle === 'সব' || needle === 'সকল';
          const matched = snap.docs.filter((d) => {
            if (action.taskId && d.id === action.taskId) return true;
            if (wantAll) return true;
            const data = d.data() as { title?: string; subject?: string };
            return (
              String(data.title || '').toLowerCase().includes(needle) ||
              String(data.subject || '').toLowerCase().includes(needle)
            );
          });
          if (!matched.length) {
            const miss = lang === 'bn' ? `"${needle}" টাস্ক পাওয়া যায়নি` : `No task matched "${needle}"`;
            showToast(miss, 'error');
            return miss;
          }
          await Promise.all(matched.map((d) => deleteDoc(doc(db, 'tasks', d.id))));
          setRefreshNonce((n) => n + 1);
          navigate('planner');
          const msg =
            lang === 'bn'
              ? `${formatNum(matched.length, 'bn')}টি টাস্ক মুছে ফেলা হয়েছে`
              : `Deleted ${matched.length} task(s)`;
          showToast(msg, 'info');
          return msg;
        } catch (error) {
          showToast(reportFirestoreError(error, OperationType.DELETE, 'tasks', lang), 'error');
          return;
        }
      }
      case 'delete_note': {
        const needle = (action.match || action.title || action.topic || '').trim().toLowerCase();
        if (!needle) return;
        if (!user || !user.emailVerified) {
          navigate('notes');
          showToast(
            lang === 'bn' ? 'নোট মুছতে ইমেইল যাচাই করুন।' : 'Please verify your email to delete notes.',
            'info'
          );
          return;
        }
        try {
          const snap = await getDocs(query(collection(db, 'notes'), where('ownerId', '==', user.uid), limit(50)));
          const wantAll = needle === 'all' || needle === 'সব' || needle === 'সকল';
          const matched = snap.docs.filter((d) => {
            if (wantAll) return true;
            const data = d.data() as { title?: string; content?: string; subject?: string };
            return (
              String(data.title || '').toLowerCase().includes(needle) ||
              String(data.content || '').toLowerCase().includes(needle) ||
              String(data.subject || '').toLowerCase().includes(needle)
            );
          });
          if (!matched.length) {
            const miss = lang === 'bn' ? `"${needle}" নোট পাওয়া যায়নি` : `No note matched "${needle}"`;
            showToast(miss, 'error');
            return miss;
          }
          await Promise.all(matched.map((d) => deleteDoc(doc(db, 'notes', d.id))));
          setRefreshNonce((n) => n + 1);
          navigate('notes');
          const msg =
            lang === 'bn'
              ? `${formatNum(matched.length, 'bn')}টি নোট মুছে ফেলা হয়েছে`
              : `Deleted ${matched.length} note(s)`;
          showToast(msg, 'info');
          return msg;
        } catch (error) {
          showToast(reportFirestoreError(error, OperationType.DELETE, 'notes', lang), 'error');
          return;
        }
      }
      case 'set_daily_goal': {
        const rawMins = Number(action.minutes ?? action.durationMinutes ?? 0);
        if (!Number.isFinite(rawMins) || rawMins <= 0) return;
        const mins = Math.max(15, Math.min(720, Math.round(rawMins)));
        if (user) {
          try {
            await updateDoc(doc(db, 'users', user.uid), {
              dailyGoalMinutes: mins,
              updatedAt: new Date().toISOString(),
            });
          } catch {
            // ignore offline update error and still toast cleanly
          }
        }
        setRefreshNonce((n) => n + 1);
        const msg =
          lang === 'bn'
            ? `দৈনিক পড়ার লক্ষ্য ${formatNum(mins, 'bn')} মিনিট সেট হয়েছে`
            : `Daily study goal set to ${mins} minutes`;
        showToast(msg, 'success');
        return msg;
      }
      case 'ai_search': {
        const searchQuery = (action.query || action.prompt || action.topic || '').trim();
        if (!searchQuery) return;
        const subj = action.subject ? normalizeSubjectLabel(action.subject) : undefined;
        setSeededTutorPrompt({ prompt: searchQuery, subject: subj, webSearch: true, nonce: Date.now() });
        navigate('ai-tutor');
        const msg = lang === 'bn' ? `ওয়েবে খুঁজছি: ${searchQuery}` : `AI Search: ${searchQuery}`;
        showToast(msg, 'success');
        return msg;
      }
      case 'open_studio_tool': {
        const validStudioTools: StudioToolId[] = [
          'audio_overview',
          'slide_deck',
          'video_overview',
          'mind_map',
          'report',
          'flashcards',
          'quiz',
          'infographic',
          'sites',
          'comics',
        ];
        const rawTool = String(action.studioTool || 'report').trim() as StudioToolId;
        const tool: StudioToolId = validStudioTools.includes(rawTool) ? rawTool : 'report';
        const topic = (action.topic || action.title || action.prompt || '').trim();
        const subj = action.subject ? normalizeSubjectLabel(action.subject) : undefined;
        setSeededStudioTool({ tool, topic, subject: subj, nonce: Date.now() });
        navigate('ai-tutor');
        const msg =
          lang === 'bn'
            ? `${tool.replace('_', ' ')} স্টুডিও খোলা হয়েছে`
            : `Opened Studio: ${tool.replace('_', ' ')}`;
        showToast(msg, 'success');
        return msg;
      }
      case 'start_chat_quiz': {
        const topic = (action.topic || action.title || action.chapter || (lang === 'bn' ? 'অধ্যায়ভিত্তিক অনুশীলন কুইজ' : 'Practice Quiz')).trim();
        const count = Math.max(3, Math.min(20, Math.round(Number(action.count) || 5)));
        const subj = action.subject ? normalizeSubjectLabel(action.subject) : undefined;
        setSeededQuiz({ topic, subject: subj, count, nonce: Date.now() });
        navigate('ai-tutor');
        const msg =
          lang === 'bn'
            ? `"${topic}" নিয়ে চ্যাট কুইজ শুরু হয়েছে`
            : `Started chat quiz on "${topic}"`;
        showToast(msg, 'success');
        return msg;
      }
      case 'set_theme': {
        const allowedThemes: ThemeId[] = ['bw', 'ocean', 'orange', 'green-red'];
        if (action.themeId && allowedThemes.includes(action.themeId as ThemeId)) {
          setThemeId(action.themeId as ThemeId);
          return lang === 'bn' ? 'থিম পরিবর্তন হয়েছে' : 'Theme updated';
        }
        return;
      }
      case 'set_color_mode': {
        const target = action.mode === 'dark' || action.mode === 'light'
          ? action.mode
          : action.themeId === 'dark'
          ? 'dark'
          : action.themeId === 'light'
          ? 'light'
          : '';
        if ((target === 'dark' && colorMode !== 'dark') || (target === 'light' && colorMode !== 'light')) {
          toggleColorMode();
          return lang === 'bn' ? 'মোড পরিবর্তন হয়েছে' : 'Appearance updated';
        }
        return;
      }
      case 'set_lang': {
        if (action.lang === 'bn' || action.lang === 'en') {
          setLang(action.lang);
          return action.lang === 'bn' ? 'ভাষা বাংলায় সেট হয়েছে' : 'Language set to English';
        }
        return;
      }
      case 'set_auto_speak': {
        const enabled = action.done !== false;
        window.dispatchEvent(new CustomEvent('bp-lynx-voice-prefs', { detail: { autoSpeak: enabled } }));
        return lang === 'bn'
          ? enabled
            ? 'অটো ভয়েস চালু হয়েছে'
            : 'অটো ভয়েস বন্ধ হয়েছে'
          : enabled
          ? 'Auto-speak enabled'
          : 'Auto-speak disabled';
      }
      case 'set_cloud_tts': {
        const enabled = action.done !== false;
        window.dispatchEvent(new CustomEvent('bp-lynx-voice-prefs', { detail: { useCloudTTS: enabled } }));
        return lang === 'bn'
          ? enabled
            ? 'HD মানবিক ভয়েস চালু হয়েছে'
            : 'HD ভয়েস বন্ধ হয়েছে'
          : enabled
          ? 'HD human voice enabled'
          : 'HD voice disabled';
      }
      case 'set_roam': {
        const enabled = action.done !== false;
        window.dispatchEvent(new CustomEvent('bp-lynx-voice-prefs', { detail: { roam: enabled } }));
        return lang === 'bn'
          ? enabled
            ? 'মিনি রোবো ঘোরাঘুরি চালু হয়েছে'
            : 'মিনি রোবো স্থির করা হয়েছে'
          : enabled
          ? 'Mini Robo roaming enabled'
          : 'Mini Robo roaming paused';
      }
      default:
        return;
    }
  };

  return (
    <div
      className={`w-full max-w-full flex flex-col overflow-x-clip ${
        isDedicatedTutor ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
      style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <OfflineBanner />

      {!user.emailVerified && !isDedicatedTutor && (
        <div
          className="mx-3 mt-3 rounded-2xl px-4 py-2.5 text-xs font-bold flex flex-wrap items-center justify-center gap-3 glass-notification"
          style={{ color: 'var(--status-warn)', borderColor: 'var(--status-warn)' }}
        >
          <span>{t.emailVerifyBanner}</span>
          <button
            onClick={() => void resendVerification()}
            className="underline font-extrabold cursor-pointer"
          >
            {t.resendVerify}
          </button>
        </div>
      )}

      {isDedicatedTutor ? (
        <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
          <AITutorView
            onBack={() => navigate('home')}
            seededPrompt={seededTutorPrompt}
            onConsumeSeededPrompt={() => setSeededTutorPrompt(null)}
            seededQuiz={
              active === 'exams'
                ? seededQuiz || {
                    topic: lang === 'bn' ? 'অধ্যায়ভিত্তিক অনুশীলন কুইজ' : 'Practice Quiz',
                    nonce: refreshNonce || 1,
                  }
                : seededQuiz
            }
            onConsumeSeededQuiz={() => setSeededQuiz(null)}
            seededStudioTool={seededStudioTool}
            onConsumeSeededStudioTool={() => setSeededStudioTool(null)}
            onOpenFlashcardsSection={(topic, subj) => {
              setSeededFlashcards({ topic, subject: subj, nonce: Date.now() });
              navigate('flashcards');
            }}
            onExecuteAppAction={(action) => handleLynxAction(action as LynxActionPayload, { suppressNavigate: true })}
            onOpenRoutine={() => navigate('routine')}
          />
        </div>
      ) : (
        <div className="flex-1 flex w-full min-w-0">
          {/* Detached Floating Desktop Sidebar Rail */}
          <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 sticky top-4 h-[calc(100vh-2rem)] m-4 mr-0 rounded-3xl glass-sidebar overflow-hidden">
            <div className="h-16 px-5 flex items-center border-b app-border shrink-0">
              <BrandWordmark onClick={() => navigate('home')} />
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1 no-scrollbar">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm cursor-pointer whitespace-nowrap transition-all ${
                      isActive
                        ? 'btn-primary'
                        : 'text-secondary font-semibold hover:bg-black/5 dark:hover:bg-white/5 hover:text-primary'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.5 : 2.1} />
                    <span className="truncate">{t.nav[item.id]}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t app-border space-y-2 shrink-0">
              <PWAInstallButton compact />
              <button
                onClick={() => void logout()}
                className="btn-secondary w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl text-xs cursor-pointer"
              >
                <LogOut className="w-4 h-4" strokeWidth={2.4} />
                <span>{t.signOut}</span>
              </button>
            </div>
          </aside>

          {/* Floating Mobile Drawer */}
          {drawerOpen && (
            <ModalPortal>
              <div className="fixed inset-0 z-[80] lg:hidden flex p-3">
                <div className="fixed inset-0 bg-black/50 touch-none" onClick={() => setDrawerOpen(false)} />
                <aside className="relative w-72 max-w-[86vw] h-full flex flex-col rounded-3xl glass-sidebar z-10 overflow-hidden overscroll-contain">
                  <div className="h-14 px-4 flex items-center justify-between border-b app-border shrink-0">
                    <BrandWordmark compact onClick={() => navigate('home')} />
                    <button onClick={() => setDrawerOpen(false)} className="btn-secondary p-2 rounded-xl cursor-pointer" aria-label="Close menu">
                      <X className="w-4 h-4" strokeWidth={2.5} />
                    </button>
                  </div>
                  <nav className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-1 no-scrollbar">
                    {sidebarItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = active === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => navigate(item.id)}
                          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm cursor-pointer ${
                            isActive ? 'btn-primary' : 'text-secondary font-semibold hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.5 : 2.1} />
                          <span className="truncate">{t.nav[item.id]}</span>
                        </button>
                      );
                    })}
                  </nav>
                  <div className="p-3 border-t app-border space-y-2 shrink-0">
                    <PWAInstallButton compact />
                    <button
                      onClick={() => void logout()}
                      className="btn-secondary w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl text-xs cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" strokeWidth={2.4} />
                      <span>{t.signOut}</span>
                    </button>
                  </div>
                </aside>
              </div>
            </ModalPortal>
          )}

          {/* Right Main Column */}
          <div className="flex-1 flex flex-col min-w-0 w-full">
            {/* Detached Floating Liquid Glass Top Header */}
            <header
              className="glass-nav sticky z-30 mx-2.5 sm:mx-3 lg:mx-5 h-14 lg:h-16 px-2.5 sm:px-4 rounded-3xl flex items-center justify-between gap-1.5 sm:gap-2 min-w-0"
              style={{
                top: 'max(0.75rem, env(safe-area-inset-top, 0px))',
                marginTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
              }}
            >
              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
                <button
                  onClick={() => setDrawerOpen(true)}
                  className="lg:hidden btn-secondary p-1.5 sm:p-2 rounded-xl sm:rounded-2xl cursor-pointer shrink-0"
                  aria-label="Open menu"
                >
                  <Menu className="w-4 h-4" strokeWidth={2.5} />
                </button>
                <div className="lg:hidden shrink-0">
                  <BrandWordmark compact onClick={() => navigate('home')} />
                </div>

                {/* Global Search */}
                <div className="relative hidden sm:block max-w-md w-full">
                  <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={2.3} />
                  <input
                    type="text"
                    value={globalQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                    onChange={(e) => setGlobalQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="app-input w-full pl-10 pr-3.5 py-2 rounded-2xl text-xs"
                  />
                  {searchFocused && searchResults.length > 0 && (
                    <div className="glass-modal absolute top-full mt-2 inset-x-0 rounded-2xl divide-y app-border z-40 overflow-hidden">
                      {searchResults.map((res, i) => (
                        <button
                          key={i}
                          onMouseDown={() => res.action()}
                          className="w-full px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="text-xs font-bold text-primary truncate">{res.title}</span>
                          <span className="text-[11px] font-bold text-muted shrink-0">{res.type}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleGlobalRefresh}
                  className="btn-secondary p-1.5 sm:p-2 rounded-xl sm:rounded-2xl cursor-pointer shrink-0"
                  aria-label="Refresh view"
                  title={t.refresh}
                >
                  <RefreshCw className={`w-4 h-4 ${refreshSpin ? 'animate-spin' : ''}`} strokeWidth={2.3} />
                </button>
                <button
                  onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                  className="btn-secondary inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Switch language"
                >
                  <Globe className="w-3.5 h-3.5 hidden sm:inline-block" strokeWidth={2.4} />
                  <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
                </button>
                <button
                  onClick={toggleColorMode}
                  className="btn-secondary p-1.5 sm:p-2 rounded-xl sm:rounded-2xl cursor-pointer shrink-0"
                  aria-label="Toggle dark mode"
                >
                  {colorMode === 'dark' ? <Sun className="w-4 h-4" strokeWidth={2.4} /> : <Moon className="w-4 h-4" strokeWidth={2.4} />}
                </button>
                <button
                  onClick={() => navigate('notifications')}
                  className="btn-secondary p-2 rounded-2xl cursor-pointer hidden sm:inline-flex shrink-0"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" strokeWidth={2.3} />
                </button>
                <button
                  onClick={() => navigate('profile')}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl btn-primary overflow-hidden flex items-center justify-center text-xs font-extrabold cursor-pointer shrink-0"
                  aria-label="Profile"
                >
                  {profile?.photoURL ? (
                    <img src={profile.photoURL} alt={profile.fullName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    (profile?.fullName || user.displayName || 'B').charAt(0).toUpperCase()
                  )}
                </button>
              </div>
            </header>

            {/* Main Content Area */}
            <main className="flex-1 w-full min-w-0 mx-auto px-3 sm:px-5 lg:px-7 py-4 sm:py-6 max-w-[1320px] pb-32 lg:pb-12">
              <div
                key={active}
                className="bp-section-enter"
                data-view-anim={
                  (['rise', 'glide', 'pop', 'drift'] as const)[
                    Array.from(String(active)).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 4
                  ]
                }
              >
                {renderContent()}
              </div>
            </main>
          </div>
        </div>
      )}

      {/* Detached Floating Liquid Glass Mobile Bottom Pill Dock (hidden on dedicated AI Tutor page) */}
      {!isDedicatedTutor && (
        <nav
          className="lg:hidden fixed left-3 right-3 max-w-md mx-auto glass-nav rounded-[26px] z-40 px-1.5 py-1.5 grid grid-cols-5 items-center gap-1"
          style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
        >
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = active === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`h-[52px] px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all min-w-0 ${
                  isActive ? 'btn-primary' : 'text-muted hover:text-primary'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.4 : 2.1} />
                <span className="text-[10px] font-bold leading-[1.25] truncate max-w-full">
                  {t.nav[tab.id].split(' ')[0]}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Onboarding modal for new profiles */}
      {profile && !profile.onboardingComplete && <OnboardingModal />}

      {/* First-time Google password setup prompt */}
      {profile?.onboardingComplete && needsPasswordSetup && !linkedProviders.includes('password') && (
        <SetPasswordPromptModal />
      )}

      {/* Global Phone-Style Ringing Alarm Screen */}
      {routineGuard.activeAlarm && (() => {
        const alarm = routineGuard.activeAlarm;
        const parts12 = (() => {
          const [rh, rm] = (alarm.time || '07:00').split(':');
          const h24 = Math.max(0, Math.min(23, Number(rh) || 0));
          const m = Math.max(0, Math.min(59, Number(rm) || 0));
          const period = h24 >= 12 ? 'PM' : 'AM';
          const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
          const mm = String(m).padStart(2, '0');
          const toBn = (s: string | number) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
          return lang === 'bn'
            ? { clock: `${toBn(h12)}:${toBn(mm)}`, period }
            : { clock: `${h12}:${mm}`, period };
        })();
        const bnDateNow = (() => {
          const d = routineGuard.nowClock || new Date();
          const gY = d.getFullYear(), gM = d.getMonth(), gD = d.getDate();
          const curUtc = Date.UTC(gY, gM, gD);
          const pohela = Date.UTC(gY, 3, 14);
          const before = curUtc < pohela;
          const bY = before ? gY - 594 : gY - 593;
          const start = before ? Date.UTC(gY - 1, 3, 14) : pohela;
          const fY = before ? gY : gY + 1;
          const leap = (fY % 4 === 0 && fY % 100 !== 0) || fY % 400 === 0;
          const lens = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, leap ? 30 : 29, 30];
          const months = ['বৈশাখ','জ্যৈষ্ঠ','আষাঢ়','শ্রাবণ','ভাদ্র','আশ্বিন','কার্তিক','অগ্রহায়ণ','পৌষ','মাঘ','ফাল্গুন','চৈত্র'];
          let elapsed = Math.floor((curUtc - start) / 86_400_000);
          let mi = 0;
          while (mi < 11 && elapsed >= lens[mi]) { elapsed -= lens[mi]; mi++; }
          const toBn = (n: number) => String(n).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[Number(x)]);
          return `${toBn(elapsed + 1)} ${months[mi]} ${toBn(bY)}`;
        })();
        return (
          <ModalPortal>
            <div className="fixed inset-0 z-[100] flex flex-col items-center justify-between px-6 py-12 text-white bg-gradient-to-b from-slate-950 via-indigo-950/95 to-slate-950 touch-none overflow-hidden">
              {/* Pulsing ambient alarm rings */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-72 h-72 rounded-full bg-rose-500/15 animate-ping" style={{ animationDuration: '2.2s' }} />
                <div className="absolute w-96 h-96 rounded-full border border-white/10 animate-pulse" />
              </div>

              <div className="relative text-center space-y-2 pt-4">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-rose-300">
                  <AlarmClock className="w-3.5 h-3.5 animate-bounce" />
                  <span>{lang === 'bn' ? 'অ্যালার্ম বাজছে' : 'ALARM RINGING'}</span>
                </span>
                <p className="text-xs text-white/70 font-medium">
                  {lang === 'bn' ? `${bnDateNow} বঙ্গাব্দ` : new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                </p>
              </div>

              <div className="relative text-center space-y-5 my-auto">
                <div className="relative mx-auto w-24 h-24 rounded-full bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shadow-[0_0_60px_rgba(244,63,94,0.45)]">
                  <AlarmClock className="w-12 h-12 text-rose-300 animate-bounce" strokeWidth={2} />
                </div>
                <div className="flex items-baseline justify-center gap-2">
                  <span className="text-6xl sm:text-7xl font-black font-mono-num tracking-tight leading-none text-white">
                    {parts12.clock}
                  </span>
                  <span className="text-2xl font-bold text-rose-300">{parts12.period}</span>
                </div>
                <div className="space-y-1 max-w-xs mx-auto">
                  <h2 className="text-2xl font-extrabold text-white leading-snug">{alarm.title}</h2>
                  {alarm.endTime && (
                    <p className="text-xs font-bold text-rose-200">
                      {formatTimeRange12h(alarm.time, alarm.endTime, lang)}
                    </p>
                  )}
                  <p className="text-sm text-white/70">
                    {lang === 'bn' ? 'আপনার নির্ধারিত রুটিনের সময় হয়েছে!' : 'Time for your scheduled routine!'}
                  </p>
                </div>
              </div>

              <div className="relative w-full max-w-sm space-y-3 pb-2">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => routineGuard.snoozeAlarm(5)}
                    className="py-3.5 rounded-2xl text-sm font-bold bg-white/12 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition-colors"
                  >
                    {lang === 'bn' ? '৫ মি. স্নুজ' : 'Snooze 5m'}
                  </button>
                  <button
                    type="button"
                    onClick={() => routineGuard.snoozeAlarm(10)}
                    className="py-3.5 rounded-2xl text-sm font-bold bg-white/12 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition-colors"
                  >
                    {lang === 'bn' ? '১০ মি. স্নুজ' : 'Snooze 10m'}
                  </button>
                </div>
                <div className="grid grid-cols-12 gap-2.5">
                  {!alarm.isTest && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = routineGuard.toggleRoutineDone(alarm.taskId, (routineGuard.nowClock || new Date()).getDay(), routineGuard.nowClock);
                        if (!res.ok) {
                          showToast(
                            lang === 'bn'
                              ? 'এই টাস্কের লাইভ সময়সীমা শেষ হয়েছে।'
                              : 'This task window has ended.',
                            'error'
                          );
                        }
                        routineGuard.dismissAlarm();
                      }}
                      className="col-span-5 py-4 rounded-2xl text-sm font-bold bg-emerald-500/90 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                    >
                      {lang === 'bn' ? 'সম্পন্ন ✓' : 'Done ✓'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={routineGuard.dismissAlarm}
                    className={`${alarm.isTest ? 'col-span-12' : 'col-span-7'} py-4 rounded-2xl text-base font-extrabold bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center justify-center gap-2 shadow-xl shadow-rose-900/50 cursor-pointer transition-colors`}
                  >
                    <VolumeX className="w-5 h-5" />
                    <span>{lang === 'bn' ? 'অ্যালার্ম বন্ধ করুন' : 'Stop Alarm'}</span>
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Global App Closing Time / Daily Limit Lock Overlay */}
      {routineGuard.lockReason && (
        <ModalPortal>
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 touch-none">
            <div className="glass-modal rounded-3xl w-full max-w-md p-6 sm:p-7 text-center space-y-5 touch-auto overscroll-contain">
              <div className="w-14 h-14 mx-auto rounded-2xl btn-primary flex items-center justify-center">
                <Lock className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-extrabold text-primary">
                  {routineGuard.lockReason === 'closing'
                    ? lang === 'bn'
                      ? 'অ্যাপ বন্ধের সময় হয়েছে'
                      : 'App Closed for Rest'
                    : routineGuard.lockReason === 'daily_limit'
                    ? lang === 'bn'
                      ? 'আজকের ব্যবহারের সীমা পূর্ণ হয়েছে'
                      : 'Daily Screen-Time Limit Reached'
                    : lang === 'bn'
                    ? 'লক স্ক্রিন প্রিভিউ'
                    : 'Lock Screen Preview'}
                </h2>
                <p className="text-xs text-secondary leading-relaxed">
                  {routineGuard.lockReason === 'closing'
                    ? lang === 'bn'
                      ? `নির্ধারিত সময়সূচি: ${routineGuard.limits.closingTime} – ${routineGuard.limits.reopenTime}। এখন বিশ্রাম নিন।`
                      : `Scheduled rest window: ${routineGuard.limits.closingTime} – ${routineGuard.limits.reopenTime}. Take a healthy break.`
                    : lang === 'bn'
                    ? `আজকের স্ক্রিন টাইম: ${formatDuration(routineGuard.todayUsage.totalSeconds, lang)}।`
                    : `Today's foreground screen time: ${formatDuration(routineGuard.todayUsage.totalSeconds, lang)}.`}
                </p>
              </div>

              {routineGuard.lockReason === 'preview' ? (
                <button
                  type="button"
                  onClick={() => routineGuard.setManualLockPreview(false)}
                  className="btn-primary w-full py-3 rounded-2xl text-xs cursor-pointer"
                >
                  {lang === 'bn' ? 'প্রিভিউ বন্ধ করুন' : 'Close Preview'}
                </button>
              ) : !showUnlockChallenge ? (
                <button
                  type="button"
                  onClick={handleOpenUnlockChallenge}
                  className="btn-secondary w-full py-2.5 rounded-2xl text-xs cursor-pointer"
                >
                  {lang === 'bn' ? 'জরুরি ১০ মিনিট আনলক' : 'Emergency 10-min Unlock'}
                </button>
              ) : (
                <form onSubmit={handleVerifyUnlock} className="space-y-3 pt-1">
                  <p className="text-xs font-semibold text-primary">
                    {lang === 'bn'
                      ? `আনলক করতে উত্তর দিন: ${challengePair[0]} + ${challengePair[1]} = ?`
                      : `Solve to unlock for 10 min: ${challengePair[0]} + ${challengePair[1]} = ?`}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={unlockInput}
                      onChange={(e) => setUnlockInput(e.target.value)}
                      placeholder="?"
                      className="app-input flex-1 px-3.5 py-2.5 rounded-xl text-sm text-center font-mono-num"
                      autoFocus
                    />
                    <button type="submit" className="btn-primary px-5 py-2.5 rounded-xl text-xs cursor-pointer">
                      {lang === 'bn' ? 'আনলক' : 'Unlock'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Floating LynX AI Multilingual Voice Assistant */}
      <div className="print-hide">
        <LynxVoiceAssistant
          lang={lang}
          currentSection={active}
          studentContext={{
            classLevel: studentContext.classLevel,
            group: studentContext.group,
            board: studentContext.board,
            targetExam: studentContext.targetExam,
          }}
          appSnapshot={lynxAppSnapshot}
          onExecuteAction={handleLynxAction}
          bottomOffsetClass={isDedicatedTutor ? 'bottom-28 lg:bottom-6' : 'bottom-[5.25rem] lg:bottom-6'}
        />
      </div>

      {/* App Update Notification Popup */}
      <AppUpdatePopup lang={lang} />

      {/* Floating Toast Feedback (positioned bottom-left to avoid overlapping LynX orb) */}
      {toast && (
        <div
          role="status"
          className="print-hide fixed bottom-24 lg:bottom-6 left-4 lg:left-6 z-50 glass-notification rounded-2xl px-4 py-3 text-xs font-bold max-w-xs"
          style={{
            borderColor:
              toast.type === 'error'
                ? 'var(--status-err)'
                : toast.type === 'success'
                ? 'var(--status-ok)'
                : 'var(--border-strong)',
          }}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default function App() {
  if (typeof window !== 'undefined' && window.location.pathname === '/mobile-auth') {
    return (
      <ErrorBoundary>
        <MobileAuthBridgeView />
      </ErrorBoundary>
    );
  }
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
