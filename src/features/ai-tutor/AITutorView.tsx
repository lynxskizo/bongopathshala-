import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlarmClock,
  AppWindow,
  BookmarkPlus,
  Brain,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  Dumbbell,
  Eraser,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  ListChecks,
  Menu,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  Pin,
  Plug,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  Square,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  BookOpen,
  FileDown,
  FlaskConical,
  ScanText,
  Sigma,
  Smile,
  VolumeX,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { buildStudentContext } from '../../utils/studentContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { api, AIUsageInfo } from '../../services/api';
import { db, formatFirebaseError, OperationType, reportFirestoreError } from '../../services/firebase';
import {
  AIProjectItem,
  AISessionItem,
  AISessionMessage,
  InlineQuizData,
  ReferenceImageItem,
  SkillAppId,
  StudioToolId,
  TutorPluginId,
} from '../../types';
import { InlineChatQuizCard } from './InlineChatQuizCard';
import { TutorStudioPanel } from './TutorStudioPanel';
import { MathText } from '../../components/MathText';
import { AUTO_SUBJECT_VALUE, detectSubjectLocally, getDisplaySubject, isUncategorizedSubject, normalizeSubjectLabel } from '../../data/subjects';
import { formatNum } from '../../localization/translations';
import { useExpressiveVoice, VOICE_EMOTIONS, VOICE_PERSONAS, type HumanVoiceId, type VoiceEmotion } from '../../hooks/useExpressiveVoice';
import {
  buildRagIndex,
  buildRagPayloadForQuery,
  compressImageFileForAI,
  extractTextFilePages,
  type RagDocumentIndex,
} from '../../utils/clientRag';
import { extractPdfPagesForRag, renderPdfPagesAsImages } from '../../utils/pdfExtractor';
import { exportStudyPdf } from '../../utils/pdfExport';
import {
  collectConnectedSkillsContext,
  loadConnectedSkills,
  saveConnectedSkills,
  STUDY_SKILLS_CATALOG,
} from '../../utils/studySkills';

const ComposerOrbIcon: React.FC<{ open: boolean }> = ({ open }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${open ? 'rotate-45' : ''}`}
  >
    <rect
      x="3.2"
      y="3.2"
      width="17.6"
      height="17.6"
      rx="6"
      stroke="currentColor"
      strokeWidth="1.9"
      opacity="0.88"
    />
    <path
      d="M12 7.8V16.2M7.8 12H16.2"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <circle cx="17.4" cy="6.6" r="1.3" fill="currentColor" opacity="0.9" />
  </svg>
);

const BongoAILogo: React.FC<{ size?: 'sm' | 'lg' }> = ({ size = 'sm' }) => {
  const isLg = size === 'lg';
  return (
    <span
      className={`ai-logo-badge inline-flex items-center justify-center shrink-0 ${
        isLg ? 'w-14 h-14 sm:w-16 sm:h-16 rounded-[22px]' : 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl'
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className={isLg ? 'w-8 h-8 sm:w-9 sm:h-9 relative z-10' : 'w-4.5 h-4.5 sm:w-5 sm:h-5 relative z-10'}
      >
        {/* Subtle AI 4-point spark star */}
        <path
          d="M16 4.2L18.15 11.15L25.1 13.3L18.15 15.45L16 22.4L13.85 15.45L6.9 13.3L13.85 11.15L16 4.2Z"
          fill="currentColor"
        />
        {/* Companion micro spark */}
        <circle cx="24" cy="7.5" r="1.4" fill="currentColor" opacity="0.88" />
        {/* Open book horizon curve signifying Bongo Pathshala learning */}
        <path
          d="M6.8 23.6C10.1 21.6 13.3 21.8 16 24C18.7 21.8 21.9 21.6 25.2 23.6"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.92"
        />
      </svg>
    </span>
  );
};

type TutorMode = 'chat' | 'studio' | 'image' | 'pdf' | 'flashcards';
type ThinkingSpeed = 'low' | 'medium' | 'high';

const BENGALI_TO_ASCII_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function normalizeDigits(text: string): string {
  return text.replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII_DIGITS[ch] ?? ch);
}

function isDirectQuizIntent(text: string): boolean {
  const clean = text.trim();
  if (!clean || clean.length > 260) return false;
  const wantsMcqOrQuiz =
    /\b(mcq|mcqs|quiz|quizzes|practice\s*test)\b|কুইজ|নৈর্ব্যক্তিক|বহুনির্বাচনী|মডেল\s*টেস্ট/i.test(clean);
  if (!wantsMcqOrQuiz) return false;
  const wantsWrittenOrCreativeOnly =
    /\b(cq|written|essay|theory)\b|সৃজনশীল|রচনামূলক|বড়\s*প্রশ্ন/i.test(clean);
  return !wantsWrittenOrCreativeOnly;
}

function extractQuizCountFromText(text: string, fallback = 5): number {
  const ascii = normalizeDigits(text);
  const match = ascii.match(/(\d{1,2})\s*(?:টি|টা|টি\s*প্রশ্ন|questions?|mcqs?|mcq|quiz)/i) || ascii.match(/\b(\d{1,2})\b/);
  if (!match) return fallback;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.max(3, Math.min(20, Math.round(parsed)));
}

const SUBJECTS = [
  { id: 'general', bn: 'সাধারণ', en: 'General' },
  { id: 'mathematics', bn: 'গণিত', en: 'Mathematics' },
  { id: 'physics', bn: 'পদার্থবিজ্ঞান', en: 'Physics' },
  { id: 'chemistry', bn: 'রসায়ন', en: 'Chemistry' },
  { id: 'biology', bn: 'জীববিজ্ঞান', en: 'Biology' },
  { id: 'bangla', bn: 'বাংলা', en: 'Bangla' },
  { id: 'english', bn: 'ইংরেজি', en: 'English' },
  { id: 'ict', bn: 'আইসিটি', en: 'ICT' },
  { id: 'accounting', bn: 'হিসাববিজ্ঞান', en: 'Accounting' },
  { id: 'economics', bn: 'অর্থনীতি', en: 'Economics' },
  { id: 'gk', bn: 'সাধারণ জ্ঞান', en: 'GK' },
];

const PROMPT_PACKS_BN: string[][] = [
  [
    'গতির ৪টি সমীকরণ উদাহরণসহ বোঝাও',
    'হাজারী-নাগ স্যারের মতে বেনজিনের প্রতিস্থাপন বিক্রিয়া ও মেকানিজম',
    'ফ্লোচার্টসহ সালোকসংশ্লেষণের আলোক ও অন্ধকার অধ্যায় বোঝাও',
    'রবি থেকে বৃহস্পতি ভোর ৪টা–দুপুর ২টা পড়ার রুটিন সেট করো',
  ],
  [
    'ইসহাক স্যারের প্রাস ও বৃত্তীয় গতির মূল সূত্র ও অঙ্ক দাও',
    'কেতাব উদ্দিন স্যারের ক্যালকুলাস (অন্তরীকরণ) শর্টকাট ও নিয়ম',
    'বাইনারি থেকে হেক্সাডেসিমাল ও ২-এর পরিপূরক রূপান্তর শেখাও',
    'চার্টসহ SSC ও HSC GPA গ্রেডিং স্কেল তুলনা করে দেখাও',
  ],
  [
    'NCTB ১ম–১০ম শ্রেণি ও অনার্সের অফিসিয়াল ফ্রি বই PDF কোথায় পাব?',
    'আবুল হাসান স্যারের কোষ বিভাজন: মাইটোসিস বনাম মিয়োসিস ছক',
    'গাজী আজমল স্যারের মানব হৃৎপিণ্ডে রক্ত সংবহন ফ্লোচার্টসহ বোঝাও',
    'রসায়নে লা-শাতেলিয়ার নীতি ও বাফার দ্রবণের pH গণনা শেখাও',
  ],
];

const PROMPT_PACKS_EN: string[][] = [
  [
    'Explain the 4 equations of motion with worked examples',
    'Hazari & Nag: electrophilic substitution of benzene with mechanism',
    'Draw a flowchart for photosynthesis light & dark reactions',
    'Set my Sunday–Thursday 4:00 AM to 2:00 PM study routine',
  ],
  [
    'Ishaq Sir projectile motion derivations and BUET traps',
    'Ketab Uddin differentiation shortcuts and chain rule examples',
    'Teach decimal to binary, hex & 2’s complement conversion',
    'Show a comparison chart of BD GPA 5.00 grade points',
  ],
  [
    'Where can I get official free NCTB Class 1–10 & Honours PDFs?',
    'Abul Hasan mitosis vs meiosis comparison table',
    'Gazi Ajmal cardiac blood flow explained with a flowchart',
    'Explain Le Chatelier principle & buffer pH math cleanly',
  ],
];

type ReplyLengthMode = 'auto' | 'concise' | 'balanced' | 'detailed' | 'unlimited';
const MEMORY_LOCAL_KEY = 'bp_tutor_memory_v1';
const PERSONA_LOCAL_KEY = 'bp_tutor_persona_v1';
const REPLY_LENGTH_LOCAL_KEY = 'bp_tutor_reply_length_v1';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

const PROJECT_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];
const PROJECTS_LOCAL_KEY = 'bp_ai_projects_v1';
const PLUGINS_LOCAL_KEY = 'bp_tutor_plugins_v1';
const VALID_PLUGIN_IDS: TutorPluginId[] = [
  'syllabus',
  'math_steps',
  'exam_focus',
  'visual_guide',
  'memory_hacks',
  'quick_drill',
  'bd_books',
  'formula_verify',
  'wikipedia_edu',
  'youtube_edu',
];

const TUTOR_PLUGINS_CATALOG: Array<{
  id: TutorPluginId;
  bn: string;
  en: string;
  descBn: string;
  descEn: string;
  icon: React.ElementType;
}> = [
  {
    id: 'syllabus',
    bn: 'সিলেবাস গাইড',
    en: 'Syllabus Guide',
    descBn: 'বোর্ড সিলেবাস অনুযায়ী উত্তর সাজাবে',
    descEn: 'Aligns answers to official curriculum scope',
    icon: Sparkles,
  },
  {
    id: 'math_steps',
    bn: 'গণিত ধাপে ধাপে',
    en: 'Math Step-by-Step',
    descBn: 'প্রতিটি লাইন, একক ও শর্টকাট দেখাবে',
    descEn: 'Detailed steps, unit checks & shortcuts',
    icon: Gauge,
  },
  {
    id: 'exam_focus',
    bn: 'বোর্ড ও ভর্তি প্যাটার্ন',
    en: 'Exam Blueprint',
    descBn: 'সৃজনশীল (ক-ঘ) ও MCQ ফাঁদ চিহ্নিত করবে',
    descEn: 'Maps to CQ & Admission MCQ trap patterns',
    icon: ListChecks,
  },
  {
    id: 'visual_guide',
    bn: 'চিত্র ও রেফারেন্স ছবি',
    en: 'Visual & Ref Images',
    descBn: 'প্রয়োজনে প্রাসঙ্গিক শিক্ষামূলক ছবি দেখাবে',
    descEn: 'Shows relevant visual reference photos',
    icon: Eye,
  },
  {
    id: 'memory_hacks',
    bn: 'মনে রাখার টেকনিক',
    en: 'Memory Hacks',
    descBn: 'সহজ ছন্দ, গল্প ও শর্টকাট যোগ করবে',
    descEn: 'Adds catchy mnemonics & recall hooks',
    icon: Lightbulb,
  },
  {
    id: 'quick_drill',
    bn: 'শেষে ২টি অনুশীলন MCQ',
    en: 'Quick 2-MCQ Drill',
    descBn: 'বোঝানোর পরপরই নিজেকে যাচাই করার প্রশ্ন',
    descEn: 'Tests understanding with 2 quick questions',
    icon: Dumbbell,
  },
  {
    id: 'bd_books',
    bn: 'NCTB ও BD বই কানেক্টর',
    en: 'BD Textbooks Connector',
    descBn: 'হাজারী-নাগ, ইসহাক স্যার, NCTB অনুযায়ী উত্তর',
    descEn: 'Grounds in NCTB, Hazari-Nag & Ishaq Sir texts',
    icon: BookOpen,
  },
  {
    id: 'formula_verify',
    bn: 'সমীকরণ ও রাসায়নিক যাচাই',
    en: 'Formula & Chem Verifier',
    descBn: 'প্রতিটি সমীকরণ, একক ও বিক্রিয়া যাচাই করবে',
    descEn: 'Cross-checks units, stoichiometry & math',
    icon: FlaskConical,
  },
  {
    id: 'wikipedia_edu',
    bn: 'উইকিপিডিয়া ও OpenStax',
    en: 'Wikipedia & OpenStax',
    descBn: 'ওপেন রেফারেন্স লিংক ও তথ্যসূত্র যোগ করবে',
    descEn: 'Links verified open encyclopedias & texts',
    icon: Globe,
  },
  {
    id: 'youtube_edu',
    bn: 'ইউটিউব এডু লেকচার সার্চ',
    en: 'YouTube Edu Connector',
    descBn: 'সম্পর্কিত বাংলা/ইংরেজি ক্লাস সাজেস্ট করবে',
    descEn: 'Suggests matching lecture queries to watch',
    icon: Youtube,
  },
];

function loadSavedPlugins(): TutorPluginId[] {
  try {
    const raw = localStorage.getItem(PLUGINS_LOCAL_KEY);
    if (!raw) return ['syllabus', 'math_steps', 'visual_guide'];
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return arr.filter((id): id is TutorPluginId => VALID_PLUGIN_IDS.includes(id as TutorPluginId));
    }
  } catch {
    // ignore
  }
  return ['syllabus', 'math_steps', 'visual_guide'];
}

interface AITutorViewProps {
  onBack?: () => void;
  seededPrompt?: { prompt: string; subject?: string; webSearch?: boolean; nonce: number } | null;
  onConsumeSeededPrompt?: () => void;
  seededQuiz?: { topic: string; subject?: string; count?: number; nonce: number } | null;
  onConsumeSeededQuiz?: () => void;
  seededStudioTool?: { tool: StudioToolId; topic?: string; subject?: string; nonce: number } | null;
  onConsumeSeededStudioTool?: () => void;
  onOpenFlashcardsSection?: (topic: string, subject?: string) => void;
  onExecuteAppAction?: (action: { type: string; [key: string]: unknown }) => Promise<string | void>;
  onOpenRoutine?: () => void;
}

export const AITutorView: React.FC<AITutorViewProps> = ({
  onBack,
  seededPrompt,
  onConsumeSeededPrompt,
  seededQuiz,
  onConsumeSeededQuiz,
  seededStudioTool,
  onConsumeSeededStudioTool,
  onOpenFlashcardsSection,
  onExecuteAppAction,
  onOpenRoutine,
}) => {
  const { lang, user, profile, showToast } = useApp();
  const [mode, setMode] = useState<TutorMode>('chat');
  const [subject, setSubject] = useState('general');
  const [usage, setUsage] = useState<AIUsageInfo | null>(null);

  // Speed, Plugins, Connected Skills & Study Projects
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingSpeed>('low');
  const [webSearch, setWebSearch] = useState(false);
  const [activePlugins, setActivePlugins] = useState<TutorPluginId[]>(loadSavedPlugins);
  const [connectedSkills, setConnectedSkills] = useState<SkillAppId[]>(loadConnectedSkills);
  const [projects, setProjects] = useState<AIProjectItem[]>(() => {
    try {
      const raw = localStorage.getItem(PROJECTS_LOCAL_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<AIProjectItem | null>(null);
  const [projName, setProjName] = useState('');
  const [projSubject, setProjSubject] = useState('general');
  const [projInstructions, setProjInstructions] = useState('');
  const [projRefNote, setProjRefNote] = useState('');
  const [projColor, setProjColor] = useState(PROJECT_COLORS[0]);
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);

  // Mega Update: Persistent Memory, Custom Persona, Reply Length & Auto-Refreshing Suggestions
  const [replyLength, setReplyLength] = useState<ReplyLengthMode>(() => {
    try {
      const saved = localStorage.getItem(REPLY_LENGTH_LOCAL_KEY);
      if (saved && ['auto', 'concise', 'balanced', 'detailed', 'unlimited'].includes(saved)) {
        return saved as ReplyLengthMode;
      }
    } catch {
      // ignore
    }
    return 'auto';
  });
  const [memoryItems, setMemoryItems] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(MEMORY_LOCAL_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [customPersona, setCustomPersona] = useState<string>(() => {
    try {
      return localStorage.getItem(PERSONA_LOCAL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [promptPackIdx, setPromptPackIdx] = useState(0);

  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [pluginsExpanded, setPluginsExpanded] = useState(false);
  const [skillsExpanded, setSkillsExpanded] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<ReferenceImageItem | null>(null);
  const [brokenImgUrls, setBrokenImgUrls] = useState<Set<string>>(() => new Set());

  // Chat state
  const [sessions, setSessions] = useState<AISessionItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AISessionMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [chatImage, setChatImage] = useState<{ base64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp'; preview: string; name?: string } | null>(null);
  const [chatRagDoc, setChatRagDoc] = useState<RagDocumentIndex | null>(null);
  const [ragIndexing, setRagIndexing] = useState<{ name: string; current: number; total: number } | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [richBarTab, setRichBarTab] = useState<'none' | 'math' | 'chem' | 'emoji'>('none');
  const ocrInputRef = useRef<HTMLInputElement>(null);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');

  // Session drawer helpers
  const [sessionSearch, setSessionSearch] = useState('');
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  useBodyScrollLock(drawerOpen || projectModalOpen || skillsModalOpen || memoryModalOpen || Boolean(lightboxImage));

  useEffect(() => {
    try {
      localStorage.setItem(REPLY_LENGTH_LOCAL_KEY, replyLength);
    } catch {
      // ignore
    }
  }, [replyLength]);

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_LOCAL_KEY, JSON.stringify(memoryItems));
    } catch {
      // ignore
    }
  }, [memoryItems]);

  useEffect(() => {
    try {
      localStorage.setItem(PERSONA_LOCAL_KEY, customPersona);
    } catch {
      // ignore
    }
  }, [customPersona]);

  // Auto-refresh suggestion cards smoothly on empty chat every 25s
  useEffect(() => {
    if (messages.length > 0) return;
    const id = window.setInterval(() => {
      setPromptPackIdx((prev) => (prev + 1) % PROMPT_PACKS_BN.length);
    }, 25000);
    return () => window.clearInterval(id);
  }, [messages.length]);

  useEffect(() => {
    try {
      localStorage.setItem(PLUGINS_LOCAL_KEY, JSON.stringify(activePlugins));
    } catch {
      // ignore
    }
  }, [activePlugins]);

  useEffect(() => {
    saveConnectedSkills(connectedSkills);
  }, [connectedSkills]);

  useEffect(() => {
    if (!drawerOpen && !actionMenuOpen && !projectModalOpen && !skillsModalOpen && !lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setActionMenuOpen(false);
        setProjectModalOpen(false);
        setSkillsModalOpen(false);
        setLightboxImage(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, actionMenuOpen, projectModalOpen, skillsModalOpen, lightboxImage]);

  // Expressive realistic voice & multilingual STT
  const expressiveVoice = useExpressiveVoice(lang);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [showVoiceBar, setShowVoiceBar] = useState(false);
  const listening = expressiveVoice.isListening;
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const streamRafRef = useRef<number | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const actionMenuWrapRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!actionMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (actionMenuWrapRef.current && target && !actionMenuWrapRef.current.contains(target)) {
        setActionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [actionMenuOpen]);

  // Image solver
  const [imgFile, setImgFile] = useState<{ base64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp'; preview: string } | null>(null);
  const [imgNote, setImgNote] = useState('');
  const [imgResult, setImgResult] = useState<string | null>(null);

  // PDF tutor (Client-Side Processing + RAG)
  const [pdfData, setPdfData] = useState<{
    index: RagDocumentIndex;
    scannedPages: { page: number; base64: string; mime: 'image/jpeg' }[];
  } | null>(null);
  const [pdfTask, setPdfTask] = useState<'summary' | 'key_points' | 'qa' | 'revision_notes' | 'questions'>('summary');
  const [pdfQuestion, setPdfQuestion] = useState('');
  const [pdfResult, setPdfResult] = useState<string | null>(null);

  // Studio tool handoff state (Audio/Video Overview, Slides, Mind Map, Reports, Infographic, Sites, Comics)
  const [pendingStudioTool, setPendingStudioTool] = useState<{
    tool: StudioToolId;
    topic?: string;
    nonce: number;
  } | null>(null);

  // Flashcards
  const [fcTopic, setFcTopic] = useState('');
  const [fcCount, setFcCount] = useState(5);
  const [fcPreview, setFcPreview] = useState<{ front: string; back: string; subject?: string }[]>([]);

  const uid = user?.uid;

  useEffect(() => {
    void api.getAIUsage().then(setUsage).catch(() => {});
  }, []);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 180);
    el.style.height = `${Math.max(46, nextHeight)}px`;
  }, [input, mode]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (streamRafRef.current !== null) {
        cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!uid) return;
    const loadSessionsAndProjects = async () => {
      try {
        const [sessSnap, projSnap] = await Promise.all([
          getDocs(query(collection(db, 'ai_sessions'), where('ownerId', '==', uid), limit(35))),
          getDocs(query(collection(db, 'ai_projects'), where('ownerId', '==', uid), limit(25))),
        ]);
        const list = sessSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AISessionItem, 'id'>) }))
          .sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
            return b.updatedAt.localeCompare(a.updatedAt);
          });
        setSessions(list);

        const projList = projSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AIProjectItem, 'id'>) }))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        setProjects(projList);
        try {
          localStorage.setItem(PROJECTS_LOCAL_KEY, JSON.stringify(projList));
        } catch {
          // ignore
        }
      } catch {
        // Non-blocking
      }
    };
    void loadSessionsAndProjects();
  }, [uid]);

  useEffect(() => {
    const box = scrollBoxRef.current;
    if (!box) return;
    // Instant pin while streaming so competing smooth scroll animations never shake the mobile viewport
    box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const box = scrollBoxRef.current;
    if (!box || !busy) return;
    const distFromBottom = box.scrollHeight - box.scrollTop - box.clientHeight;
    if (distFromBottom < 180) {
      box.scrollTop = box.scrollHeight;
    }
  }, [streamingText, busy]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const openProjectEditor = (project?: AIProjectItem) => {
    if (project) {
      setEditingProject(project);
      setProjName(project.name);
      setProjSubject(project.subject || 'general');
      setProjInstructions(project.instructions || '');
      setProjRefNote(project.referenceNote || '');
      setProjColor(project.color || PROJECT_COLORS[0]);
    } else {
      setEditingProject(null);
      setProjName('');
      setProjSubject(subject || 'general');
      setProjInstructions('');
      setProjRefNote('');
      setProjColor(PROJECT_COLORS[projects.length % PROJECT_COLORS.length]);
    }
    setProjectModalOpen(true);
  };

  const saveProject = async () => {
    const cleanName = projName.trim().slice(0, 80);
    if (!cleanName) {
      showToast(lang === 'bn' ? 'প্রজেক্টের নাম লিখুন।' : 'Please enter a project name.', 'error');
      return;
    }
    const cleanSubject = projSubject.trim().slice(0, 64) || 'general';
    const cleanInstructions = projInstructions.trim().slice(0, 2000);
    const cleanRef = projRefNote.trim().slice(0, 6000);
    const now = new Date().toISOString();

    const saveLocalProjects = (list: AIProjectItem[]) => {
      try {
        localStorage.setItem(PROJECTS_LOCAL_KEY, JSON.stringify(list));
      } catch {
        // ignore
      }
    };

    try {
      if (editingProject) {
        if (uid && user?.emailVerified && !editingProject.id.startsWith('local-')) {
          await updateDoc(doc(db, 'ai_projects', editingProject.id), {
            name: cleanName,
            subject: cleanSubject,
            instructions: cleanInstructions,
            referenceNote: cleanRef,
            color: projColor,
            updatedAt: now,
          });
        }
        const nextList = projects.map((p) =>
          p.id === editingProject.id
            ? {
                ...p,
                name: cleanName,
                subject: cleanSubject,
                instructions: cleanInstructions,
                referenceNote: cleanRef,
                color: projColor,
                updatedAt: now,
              }
            : p
        );
        setProjects(nextList);
        saveLocalProjects(nextList);
        showToast(lang === 'bn' ? 'প্রজেক্ট আপডেট হয়েছে।' : 'Project updated.', 'success');
      } else {
        let newId = `local-${Date.now()}`;
        if (uid && user?.emailVerified) {
          const ref = await addDoc(collection(db, 'ai_projects'), {
            ownerId: uid,
            name: cleanName,
            subject: cleanSubject,
            instructions: cleanInstructions,
            referenceNote: cleanRef,
            color: projColor,
            createdAt: now,
            updatedAt: now,
          });
          newId = ref.id;
        }
        const created: AIProjectItem = {
          id: newId,
          ownerId: uid || 'local',
          name: cleanName,
          subject: cleanSubject,
          instructions: cleanInstructions,
          referenceNote: cleanRef,
          color: projColor,
          createdAt: now,
          updatedAt: now,
        };
        const nextList = [created, ...projects];
        setProjects(nextList);
        saveLocalProjects(nextList);
        setActiveProjectId(created.id);
        setSubject(created.subject || 'general');
        showToast(lang === 'bn' ? 'নতুন প্রজেক্ট তৈরি হয়েছে!' : 'Study project created!', 'success');
      }
      setProjectModalOpen(false);
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    }
  };

  const deleteProject = async (id: string) => {
    try {
      if (uid && user?.emailVerified && !id.startsWith('local-')) {
        await deleteDoc(doc(db, 'ai_projects', id));
      }
      const nextList = projects.filter((p) => p.id !== id);
      setProjects(nextList);
      try {
        localStorage.setItem(PROJECTS_LOCAL_KEY, JSON.stringify(nextList));
      } catch {
        // ignore
      }
      if (activeProjectId === id) setActiveProjectId(null);
      showToast(lang === 'bn' ? 'প্রজেক্ট মুছে ফেলা হয়েছে।' : 'Project deleted.', 'success');
    } catch (err) {
      showToast(reportFirestoreError(err, OperationType.DELETE, `ai_projects/${id}`, lang), 'error');
    }
  };

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    const sorted = [...sessions]
      .filter((s) => (!activeProjectId ? true : s.projectId === activeProjectId))
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    if (!q) return sorted;
    return sorted.filter((s) => s.title.toLowerCase().includes(q) || s.subject.toLowerCase().includes(q));
  }, [sessions, sessionSearch, activeProjectId]);

  const persistSession = async (updatedMessages: AISessionMessage[], titleSeed: string, sessionId: string | null) => {
    if (!uid || !user?.emailVerified) return sessionId;
    const now = new Date().toISOString();
    const capped = updatedMessages.slice(-40);
    try {
      if (!sessionId) {
        const cleanTitle = titleSeed.replace(/\s+/g, ' ').trim().slice(0, 64) || (lang === 'bn' ? 'নতুন আলোচনা' : 'New Chat');
        const cleanSubject = subject.trim().slice(0, 64) || 'general';
        const docPayload: Record<string, unknown> = {
          ownerId: uid,
          title: cleanTitle,
          subject: cleanSubject,
          language: lang,
          messageCount: capped.length,
          messages: capped,
          pinned: false,
          createdAt: now,
          updatedAt: now,
        };
        if (activeProjectId) {
          docPayload.projectId = activeProjectId;
        }
        const ref = await addDoc(collection(db, 'ai_sessions'), docPayload);
        setActiveSessionId(ref.id);
        setSessions((prev) => [
          {
            id: ref.id,
            ownerId: uid,
            title: cleanTitle,
            subject: cleanSubject,
            language: lang,
            ...(activeProjectId ? { projectId: activeProjectId } : {}),
            messageCount: capped.length,
            messages: capped,
            pinned: false,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
        return ref.id;
      } else {
        await updateDoc(doc(db, 'ai_sessions', sessionId), {
          messages: capped,
          messageCount: capped.length,
          updatedAt: now,
        });
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, messages: capped, messageCount: capped.length, updatedAt: now } : s))
        );
        return sessionId;
      }
    } catch {
      return sessionId;
    }
  };

  const runStreamTurn = async (
    promptText: string,
    baseHistory: AISessionMessage[],
    attachedImg?: typeof chatImage,
    attachedRag?: RagDocumentIndex | null
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setBusy(true);
    setStreamingText('');

    const safePromptText = promptText.trim().slice(0, 7600) || (lang === 'bn' ? 'এটি বুঝিয়ে দাও।' : 'Please explain this.');
    const ragPayload = attachedRag ? buildRagPayloadForQuery(attachedRag, safePromptText, 12) : undefined;
    const scannedPreviews = attachedRag?.isScannedLikely
      ? attachedRag.previewImages && attachedRag.previewImages.length > 0
        ? attachedRag.previewImages
        : attachedRag.previewImage
        ? [attachedRag.previewImage]
        : []
      : [];

    const effectiveImage =
      attachedImg ||
      (scannedPreviews[0]
        ? {
            base64: scannedPreviews[0].base64,
            mime: scannedPreviews[0].mime,
            preview: scannedPreviews[0].base64,
          }
        : undefined);

    const extraImages =
      !attachedImg && scannedPreviews.length > 1
        ? scannedPreviews.slice(1, 5).map((p) => ({ base64: p.base64, mimeType: p.mime }))
        : undefined;

    const attachmentTags: string[] = [];
    if (attachedImg) attachmentTags.push(lang === 'bn' ? '[ছবি যুক্ত]' : '[Image attached]');
    if (attachedRag) {
      attachmentTags.push(
        `[${lang === 'bn' ? 'ফাইল' : 'File'}: ${attachedRag.fileName.slice(0, 120)} · ${formatNum(attachedRag.totalPages, lang)} ${lang === 'bn' ? 'পৃষ্ঠা' : 'pages'}]`
      );
    }

    const userMsg: AISessionMessage = {
      role: 'user',
      content: attachmentTags.length > 0 ? `${safePromptText}\n${attachmentTags.join(' ')}` : safePromptText,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...baseHistory, userMsg];
    setMessages(nextHistory);

    let fullReply = '';
    let lastFlushAt = 0;
    const cancelPendingFlush = () => {
      if (streamRafRef.current !== null) {
        cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
    };
    let metaSources: AISessionMessage['sources'] = [];
    let webSources: AISessionMessage['webSources'] = [];
    let referenceImages: ReferenceImageItem[] = [];
    let pendingAppActions: Array<{ type: string; [key: string]: unknown }> = [];

    const studentCtx = buildStudentContext(profile);
    const activeProjectPayload = activeProject
      ? {
          name: activeProject.name.slice(0, 100),
          subject: activeProject.subject?.slice(0, 64),
          instructions: activeProject.instructions?.slice(0, 2000),
          referenceNote: activeProject.referenceNote?.slice(0, 6000),
        }
      : undefined;

    let skillsPayload: { connectedApps: string[]; summary: string } | undefined;
    try {
      const effectiveSkills = Array.from(new Set<SkillAppId>([...connectedSkills, 'routine']));
      skillsPayload = await collectConnectedSkillsContext({
        uid,
        connectedSkills: effectiveSkills,
        queryText: safePromptText,
        subject,
        lang,
      });
    } catch {
      skillsPayload = undefined;
    }

    const sanitizedHistory = baseHistory
      .slice(-16)
      .filter((m) => m.content && m.content.trim().length > 0)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 12_000) }));

    try {
      await api.streamTutor(
        {
          message: safePromptText,
          subject: (subject || 'general').slice(0, 60),
          language: lang,
          classLevel: studentCtx.classLevel?.slice(0, 120),
          board: studentCtx.board?.slice(0, 100),
          group: studentCtx.group?.slice(0, 100),
          targetExam: studentCtx.targetExam?.slice(0, 120),
          thinkingLevel,
          replyLength,
          memoryItems: memoryItems.slice(0, 20),
          customPersona: customPersona.trim() || undefined,
          webSearch,
          plugins: activePlugins,
          projectContext: activeProjectPayload,
          skillsContext: skillsPayload,
          ragContext: ragPayload,
          imageBase64: effectiveImage?.base64,
          imageMimeType: effectiveImage?.mime,
          extraImages,
          history: sanitizedHistory,
        },
        {
          onMeta: (m) => {
            metaSources = m.sources || [];
          },
          onDelta: (chunk) => {
            fullReply += chunk;
            if (streamRafRef.current === null) {
              streamRafRef.current = requestAnimationFrame(() => {
                streamRafRef.current = null;
                const now = performance.now();
                if (now - lastFlushAt >= 48) {
                  lastFlushAt = now;
                  setStreamingText(fullReply);
                } else {
                  streamRafRef.current = requestAnimationFrame(() => {
                    streamRafRef.current = null;
                    lastFlushAt = performance.now();
                    setStreamingText(fullReply);
                  });
                }
              });
            }
          },
          onDone: (done) => {
            webSources = done.webSources || [];
            referenceImages = Array.isArray(done.referenceImages) ? done.referenceImages : [];
            if (Array.isArray(done.appActions)) {
              pendingAppActions = done.appActions;
            }
            if (done.usage) setUsage(done.usage);
          },
          onError: (errMsg) => {
            setError(errMsg);
          },
        },
        controller.signal
      );

      cancelPendingFlush();

      const executedActions: { type: string; summary: string }[] = [];
      if (pendingAppActions.length > 0 && onExecuteAppAction) {
        for (const act of pendingAppActions) {
          try {
            const summary = await onExecuteAppAction(act);
            executedActions.push({
              type: String(act.type || 'action'),
              summary:
                typeof summary === 'string' && summary.trim()
                  ? summary.trim()
                  : String(act.title || act.description || act.type || 'Done'),
            });
          } catch (actErr) {
            executedActions.push({
              type: String(act.type || 'action'),
              summary: actErr instanceof Error ? actErr.message : 'Action failed',
            });
          }
        }
      }

      const finalText =
        fullReply.trim() ||
        executedActions.map((a) => `• ${a.summary}`).join('\n');

      if (finalText) {
        const assistantMsg: AISessionMessage = {
          role: 'assistant',
          content: finalText,
          timestamp: new Date().toISOString(),
          sources: metaSources,
          webSources,
          ...(referenceImages.length > 0 ? { referenceImages } : {}),
          ...(executedActions.length > 0 ? { executedActions } : {}),
        };
        const updated = [...nextHistory, assistantMsg];
        // Clear streaming state in the exact same batch as committing final messages
        // so the reply never renders twice during Firestore persistence.
        setStreamingText('');
        setBusy(false);
        setMessages(updated);
        await persistSession(updated, safePromptText, activeSessionId);
      } else {
        setStreamingText('');
        setBusy(false);
      }
    } catch (err) {
      cancelPendingFlush();
      if ((err as { name?: string })?.name === 'AbortError') {
        if (fullReply.trim()) {
          const stoppedMsg: AISessionMessage = {
            role: 'assistant',
            content: fullReply.trim() + (lang === 'bn' ? '\n\n*(থামানো হয়েছে)*' : '\n\n*(Stopped)*'),
            timestamp: new Date().toISOString(),
            sources: metaSources,
            webSources,
          };
          const updated = [...nextHistory, stoppedMsg];
          setStreamingText('');
          setBusy(false);
          setMessages(updated);
          await persistSession(updated, safePromptText, activeSessionId);
        }
      } else {
        setError(err instanceof Error ? err.message : 'AI request failed.');
      }
    } finally {
      cancelPendingFlush();
      setStreamingText('');
      setBusy(false);
      abortRef.current = null;
    }
  };

  const updateMessageQuiz = async (msgIdx: number, nextQuiz: InlineQuizData) => {
    const updated = messages.map((m, i) => (i === msgIdx ? { ...m, inlineQuiz: nextQuiz } : m));
    setMessages(updated);
    if (activeSessionId && uid && user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'ai_sessions', activeSessionId), {
          messages: updated.slice(-40),
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // non-blocking
      }
    }
  };

  const triggerInlineQuizInChat = async (
    topicOrPrompt: string,
    explicitCount?: number,
    baseHistory?: AISessionMessage[],
    attachedRag?: RagDocumentIndex | null
  ) => {
    const cleanTopic = topicOrPrompt.trim().slice(0, 260) || (lang === 'bn' ? 'অধ্যায়ভিত্তিক অনুশীলন কুইজ' : 'Practice Quiz');
    const safeCount = Math.max(3, Math.min(20, Math.round(explicitCount ?? extractQuizCountFromText(cleanTopic, 5))));
    const ragToUse = attachedRag !== undefined ? attachedRag : chatRagDoc;
    const ragPayload = ragToUse ? buildRagPayloadForQuery(ragToUse, cleanTopic, 10) : undefined;
    const hist = baseHistory ?? messages;

    const tag = ragToUse
      ? `\n[${lang === 'bn' ? 'ফাইল' : 'File'}: ${ragToUse.fileName.slice(0, 100)} · ${formatNum(ragToUse.totalPages, lang)} ${lang === 'bn' ? 'পৃষ্ঠা' : 'pages'}]`
      : '';
    const userMsg: AISessionMessage = {
      role: 'user',
      content: `${cleanTopic}${tag}`,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...hist, userMsg];
    setMode('chat');
    setMessages(nextHistory);
    setError(null);
    setBusy(true);
    setStreamingText('');

    try {
      const sCtx = buildStudentContext(profile);
      const subjectEn = SUBJECTS.find((s) => s.id === subject)?.en || 'General';
      const res = await api.generateQuiz({
        subject: subjectEn,
        chapter: cleanTopic,
        classLevel: sCtx.classLevel,
        group: sCtx.group,
        board: sCtx.board,
        targetExam: sCtx.targetExam,
        difficulty: 'mixed',
        count: safeCount,
        language: lang,
        ragContext: ragPayload,
      });
      if (res.usage) setUsage(res.usage);
      const questions = (res.questions || []).slice(0, safeCount);
      if (!questions.length) {
        throw new Error(lang === 'bn' ? 'কুইজ প্রশ্ন তৈরি করা যায়নি, আবার চেষ্টা করুন।' : 'Could not generate quiz questions.');
      }

      const inlineQuiz: InlineQuizData = {
        title:
          cleanTopic.length > 68
            ? `${cleanTopic.slice(0, 65)}...`
            : cleanTopic,
        subject: subjectEn,
        difficulty: 'mixed',
        questions,
        answers: {},
        submitted: false,
      };
      const assistantMsg: AISessionMessage = {
        role: 'assistant',
        content:
          lang === 'bn'
            ? `**${inlineQuiz.title}** — তোমার জন্য ${formatNum(questions.length, 'bn')}টি ইন্টারেক্টিভ MCQ প্রশ্ন তৈরি করা হয়েছে। প্রতিটি প্রশ্নের উত্তর নির্বাচন করে **উত্তর জমা দিন** বাটনে ট্যাপ করো!`
            : `Here is an interactive **${questions.length}-question MCQ quiz** on **${inlineQuiz.title}**. Pick your answers below and tap **Submit Quiz**!`,
        timestamp: new Date().toISOString(),
        inlineQuiz,
      };
      const updated = [...nextHistory, assistantMsg];
      setBusy(false);
      setStreamingText('');
      setMessages(updated);
      await persistSession(updated, cleanTopic, activeSessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'bn' ? 'কুইজ তৈরি ব্যর্থ হয়েছে।' : 'Quiz generation failed.');
    } finally {
      setBusy(false);
      setStreamingText('');
    }
  };

  const sendChat = async (overridePrompt?: string) => {
    const rawText = (overridePrompt ?? input).trim();
    const imgCopy = chatImage;
    const ragCopy = chatRagDoc;
    if ((!rawText && !imgCopy && !ragCopy) || busy || ragIndexing) return;
    const text =
      rawText ||
      (imgCopy
        ? lang === 'bn'
          ? 'এই ছবির প্রশ্ন বা বিষয়টি ধাপে ধাপে সহজভাবে বুঝিয়ে ও সমাধান করে দাও।'
          : 'Please solve and explain what is shown in this image step by step.'
        : lang === 'bn'
        ? `সংযুক্ত "${ragCopy?.fileName}" ফাইলটির মূল বিষয়বস্তু সহজভাবে বুঝিয়ে দাও।`
        : `Please summarize and explain the key topics from "${ragCopy?.fileName}".`);
    if (!overridePrompt) setInput('');
    setChatImage(null);
    if (!imgCopy && isDirectQuizIntent(text)) {
      await triggerInlineQuizInChat(text, extractQuizCountFromText(text, 5), messages, ragCopy);
      return;
    }
    await runStreamTurn(text, messages, imgCopy, ragCopy);
  };

  useEffect(() => {
    if (!seededPrompt?.prompt) return;
    const promptToRun = seededPrompt.prompt;
    const nextSubject = seededPrompt.subject;
    const enableWeb = seededPrompt.webSearch;
    onConsumeSeededPrompt?.();
    if (nextSubject && SUBJECTS.some((s) => s.id === nextSubject)) {
      setSubject(nextSubject);
    }
    if (enableWeb) {
      setWebSearch(true);
    }
    setMode('chat');
    void sendChat(promptToRun);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seededPrompt?.nonce]);

  useEffect(() => {
    if (!seededQuiz?.topic) return;
    const topicToRun = seededQuiz.topic;
    const nextSubject = seededQuiz.subject;
    const nextCount = seededQuiz.count;
    onConsumeSeededQuiz?.();
    if (nextSubject && SUBJECTS.some((s) => s.id === nextSubject)) {
      setSubject(nextSubject);
    }
    setMode('chat');
    void triggerInlineQuizInChat(topicToRun, nextCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seededQuiz?.nonce]);

  useEffect(() => {
    if (!seededStudioTool?.tool) return;
    const { tool, topic, subject: nextSubject, nonce } = seededStudioTool;
    onConsumeSeededStudioTool?.();
    if (nextSubject && SUBJECTS.some((s) => s.id === nextSubject)) {
      setSubject(nextSubject);
    }
    if (tool === 'quiz') {
      setMode('chat');
      void triggerInlineQuizInChat(topic || (lang === 'bn' ? 'অধ্যায়ভিত্তিক অনুশীলন কুইজ' : 'Practice Quiz'), 5);
      return;
    }
    if (tool === 'flashcards') {
      const subjEn = SUBJECTS.find((s) => s.id === (nextSubject || subject))?.en;
      if (onOpenFlashcardsSection) {
        onOpenFlashcardsSection(topic || '', subjEn !== 'General' ? subjEn : undefined);
        return;
      }
      if (topic) setFcTopic(topic);
      setMode('flashcards');
      return;
    }
    setPendingStudioTool({ tool, topic, nonce });
    setMode('studio');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seededStudioTool?.nonce]);

  const stopGenerating = () => {
    abortRef.current?.abort();
  };

  const regenerateLast = async () => {
    if (busy || messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const promptText = messages[lastUserIdx].content.replace(
      /\n(?:\[(?:Image attached|ছবি যুক্ত|RAG:[^\]]+|ফাইল:[^\]]+|File:[^\]]+)\]\s*)+$/,
      ''
    );
    const prior = messages.slice(0, lastUserIdx);
    await runStreamTurn(promptText, prior, undefined, chatRagDoc);
  };

  const submitEditedMessage = async (idx: number) => {
    const trimmed = editingText.trim();
    if (!trimmed || busy) return;
    setEditingIdx(null);
    setEditingText('');
    const prior = messages.slice(0, idx);
    await runStreamTurn(trimmed, prior);
  };

  const toggleFeedback = async (idx: number, value: 'up' | 'down') => {
    const updated = messages.map((m, i) =>
      i === idx ? { ...m, feedback: m.feedback === value ? undefined : value } : m
    );
    setMessages(updated);
    if (activeSessionId && uid && user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'ai_sessions', activeSessionId), {
          messages: updated.slice(-40),
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // non-blocking
      }
    }
  };

  const toggleVoiceInput = () => {
    void expressiveVoice.startListening((transcript) => {
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    });
  };

  const speakMessage = (idx: number, text: string) => {
    const key = `tutor-${idx}`;
    if (speakingIdx === idx && (expressiveVoice.isSpeaking || expressiveVoice.isSynthesizing)) {
      expressiveVoice.stopSpeaking();
      setSpeakingIdx(null);
      return;
    }
    setSpeakingIdx(idx);
    void expressiveVoice.speak(text, { key }).finally(() => {
      // Clear handled naturally when isSpeaking returns false
    });
  };

  useEffect(() => {
    if (!expressiveVoice.isSpeaking && !expressiveVoice.isSynthesizing && speakingIdx !== null) {
      setSpeakingIdx(null);
    }
  }, [expressiveVoice.isSpeaking, expressiveVoice.isSynthesizing, speakingIdx]);

  const saveAnswerToNotes = async (content: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(lang === 'bn' ? 'নোটে সেভ করতে ইমেইল যাচাই করুন।' : 'Verify your email to save notes.', 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      const subjLabel = SUBJECTS.find((s) => s.id === subject)?.en || 'General';
      await addDoc(collection(db, 'notes'), {
        ownerId: uid,
        title: content.replace(/[#*`]/g, '').trim().slice(0, 60) || 'AI Tutor Note',
        content: content.slice(0, 12000) || 'AI Tutor Note',
        subject: subjLabel.slice(0, 100) || 'General',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      });
      showToast(lang === 'bn' ? 'নোটসে সংরক্ষিত হয়েছে।' : 'Saved to your Notes.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    }
  };

  const exportChatMarkdown = () => {
    if (messages.length === 0) return;
    const md = messages
      .map((m) => `### ${m.role === 'user' ? 'Student' : 'Bongo Pathshala AI'}\n\n${m.content}\n`)
      .join('\n---\n\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bongo-pathshala-chat-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'bn' ? 'চ্যাট ডাউনলোড হয়েছে।' : 'Chat exported as Markdown.', 'success');
  };

  const exportAnswerPdf = (content: string, customTitle?: string) => {
    const cleanTitle = (customTitle || content.replace(/[#*`$]/g, '').trim().slice(0, 64) || 'Study Note').trim();
    const subjLabel = SUBJECTS.find((s) => s.id === subject)?.en || 'General';
    const mode = exportStudyPdf({
      title: cleanTitle,
      subtitle: `${subjLabel} · AI Tutor`,
      content,
    });
    showToast(
      mode === 'print'
        ? lang === 'bn' ? 'PDF প্রিন্ট / সেভ ডায়ালগ খোলা হয়েছে।' : 'Opened PDF print/save dialog.'
        : lang === 'bn' ? 'প্রিন্টযোগ্য ফাইল ডাউনলোড হয়েছে।' : 'Downloaded printable HTML file.',
      'success'
    );
  };

  const exportChatPdf = () => {
    if (messages.length === 0) return;
    const md = messages
      .map((m) => `## ${m.role === 'user' ? (lang === 'bn' ? 'শিক্ষার্থী' : 'Student') : 'Bongo Pathshala AI'}\n\n${m.content}\n`)
      .join('\n---\n\n');
    exportAnswerPdf(md, lang === 'bn' ? 'এআই টিউটর সম্পূর্ণ আলোচনা' : 'AI Tutor Full Session');
  };

  const handleOcrCameraPick = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setOcrBusy(true);
    setError(null);
    try {
      const payload = await compressImageFileForAI(file);
      const res = await api.extractImageText({
        imageBase64: payload.base64,
        mimeType: payload.mime,
        language: lang,
      });
      const extracted = (res.text || '').trim();
      if (!extracted) {
        showToast(lang === 'bn' ? 'ছবি থেকে লেখা পড়া যায়নি।' : 'No readable text found.', 'error');
        return;
      }
      setInput((prev) => (prev.trim() ? `${prev.trim()}\n${extracted}` : extracted));
      showToast(
        lang === 'bn' ? 'ক্যামেরা থেকে লেখা ইনপুট বক্সে যোগ হয়েছে!' : 'Text extracted into typing box!',
        'success'
      );
      setTimeout(() => composerRef.current?.focus(), 80);
    } catch {
      showToast(lang === 'bn' ? 'OCR করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।' : 'Could not scan text from photo.', 'error');
    } finally {
      setOcrBusy(false);
    }
  };

  const insertSnippet = (snippet: string) => {
    const el = composerRef.current;
    if (!el) {
      setInput((prev) => `${prev}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const next = `${input.slice(0, start)}${snippet}${input.slice(end)}`;
    setInput(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      try { el.setSelectionRange(pos, pos); } catch { /* ignore */ }
    });
  };

  const copyAllChat = () => {
    if (messages.length === 0) return;
    const txt = messages.map((m) => `${m.role === 'user' ? 'You' : 'AI'}: ${m.content}`).join('\n\n');
    void navigator.clipboard.writeText(txt);
    showToast(lang === 'bn' ? 'সম্পূর্ণ আলোচনা কপি হয়েছে।' : 'Full chat copied.', 'success');
  };

  const togglePinSession = async (s: AISessionItem) => {
    const nextPinned = !s.pinned;
    setSessions((prev) => prev.map((it) => (it.id === s.id ? { ...it, pinned: nextPinned } : it)));
    try {
      await updateDoc(doc(db, 'ai_sessions', s.id), { pinned: nextPinned, updatedAt: new Date().toISOString() });
    } catch {
      // non-blocking
    }
  };

  const saveRenameSession = async (id: string) => {
    const title = renameDraft.trim().slice(0, 64);
    setRenamingSessionId(null);
    if (!title) return;
    setSessions((prev) => prev.map((it) => (it.id === id ? { ...it, title } : it)));
    try {
      await updateDoc(doc(db, 'ai_sessions', id), { title, updatedAt: new Date().toISOString() });
    } catch {
      // non-blocking
    }
  };

  const deleteSession = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'ai_sessions', id));
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `ai_sessions/${id}`, lang), 'error');
    }
  };

  const reportAIAnswer = async (snippet: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(lang === 'bn' ? 'রিপোর্ট করতে ইমেইল যাচাই করুন।' : 'Verify your email to submit a report.', 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'reports'), {
        reporterId: uid,
        targetType: 'ai_answer',
        targetId: activeSessionId || 'ad-hoc',
        reason: snippet.trim().slice(0, 400) || 'AI answer feedback',
        status: 'open',
        createdAt: now,
        updatedAt: now,
      });
      showToast(lang === 'bn' ? 'ভুল উত্তরের রিপোর্ট গৃহীত হয়েছে।' : 'AI answer reported for review.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    }
  };

  const pickImageFor = async (file: File | undefined, target: 'chat' | 'solver') => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(lang === 'bn' ? 'দয়া করে একটি বৈধ ছবি নির্বাচন করুন।' : 'Please select a valid image file.');
      return;
    }
    setError(null);
    try {
      const payload = await compressImageFileForAI(file);
      if (target === 'chat') {
        setChatImage({ ...payload, name: file.name });
      } else {
        setImgFile(payload);
      }
    } catch {
      setError(lang === 'bn' ? 'ছবি প্রক্রিয়া করতে সমস্যা হয়েছে। অন্য ছবি চেষ্টা করুন।' : 'Could not process the selected image.');
    }
  };

  const handleChatFilePick = async (file: File | undefined) => {
    if (!file) return;
    if (file.type.startsWith('image/')) {
      await pickImageFor(file, 'chat');
      return;
    }
    setError(null);
    setRagIndexing({ name: file.name, current: 0, total: 1 });
    try {
      const lower = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      if (isPdf) {
        const extracted = await extractPdfPagesForRag(
          file,
          (current, total) => setRagIndexing({ name: file.name, current, total }),
          500
        );
        let previewImages: { page: number; base64: string; mime: 'image/jpeg' }[] = [];
        if (extracted.isScannedLikely) {
          const total = Math.max(1, extracted.pageCount);
          const candidatePages =
            total >= 20
              ? [1, 4, 6, 8, Math.min(total, 18)]
              : total >= 6
              ? [1, 2, 4, 6]
              : [1, 2, 3];
          const targetPages = Array.from(new Set(candidatePages.filter((p) => p >= 1 && p <= total)));
          previewImages = await renderPdfPagesAsImages(file, targetPages, 1050);
        }
        const index = buildRagIndex(file.name, file.size, extracted.pages, {
          totalPages: extracted.pageCount,
          isScannedLikely: extracted.isScannedLikely,
          previewImage: previewImages[0],
          previewImages,
        });
        if (index.chunks.length === 0 && previewImages.length === 0) {
          setError(
            lang === 'bn'
              ? 'এই PDF থেকে কোনো লেখা বা ছবি পড়া যায়নি।'
              : 'Could not extract readable text or pages from this PDF.'
          );
          return;
        }
        setChatRagDoc(index);
        showToast(
          lang === 'bn'
            ? `"${file.name}" (${formatNum(index.totalPages, lang)} পৃষ্ঠা) পড়ার জন্য প্রস্তুত!`
            : `"${file.name}" (${index.totalPages} pages) ready to study!`,
          'success'
        );
      } else {
        const pages = await extractTextFilePages(file);
        const index = buildRagIndex(file.name, file.size, pages, {
          totalPages: pages.length || 1,
          isScannedLikely: false,
        });
        if (index.chunks.length === 0) {
          setError(lang === 'bn' ? 'ফাইলটি খালি বা পড়া যাচ্ছে না।' : 'This file is empty or unreadable.');
          return;
        }
        setChatRagDoc(index);
        showToast(
          lang === 'bn'
            ? `"${file.name}" (${formatNum(index.chunks.length, lang)}টি অংশ) পড়ার জন্য প্রস্তুত!`
            : `"${file.name}" (${index.chunks.length} sections) ready to study!`,
          'success'
        );
      }
    } catch {
      setError(
        lang === 'bn'
          ? 'ফাইলটি প্রক্রিয়া করা যায়নি। অনুগ্রহ করে বৈধ PDF বা ডকুমেন্ট ফাইল দিন।'
          : 'Failed to process this file locally. Please try a valid PDF or text file.'
      );
    } finally {
      setRagIndexing(null);
    }
  };

  const handlePdfPick = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError(lang === 'bn' ? 'কেবল PDF ফাইল আপলোড করুন।' : 'Only PDF files are supported.');
      return;
    }
    setError(null);
    setRagIndexing({ name: file.name, current: 0, total: 1 });
    try {
      const extracted = await extractPdfPagesForRag(
        file,
        (current, total) => setRagIndexing({ name: file.name, current, total }),
        500
      );
      const scannedPages = extracted.isScannedLikely
        ? await renderPdfPagesAsImages(file, [1, 2, 3], 1450)
        : [];
      const index = buildRagIndex(file.name, file.size, extracted.pages, {
        totalPages: extracted.pageCount,
        isScannedLikely: extracted.isScannedLikely,
        previewImage: scannedPages[0],
      });
      if (index.chunks.length === 0 && scannedPages.length === 0) {
        setError(lang === 'bn' ? 'PDF থেকে কোনো তথ্য পড়া যায়নি।' : 'Could not extract readable pages from this PDF.');
        return;
      }
      setPdfData({ index, scannedPages });
    } catch {
      setError(lang === 'bn' ? 'PDF পড়তে সমস্যা হয়েছে।' : 'Failed to parse PDF locally.');
    } finally {
      setRagIndexing(null);
    }
  };

  const saveGeneratedFlashcards = async () => {
    if (!uid || !user?.emailVerified) {
      showToast(lang === 'bn' ? 'সংরক্ষণ করতে ইমেইল যাচাই করুন।' : 'Verify your email to save flashcards.', 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      const fallbackSubject = SUBJECTS.find((s) => s.id === subject)?.en || 'General';
      await Promise.all(
        fcPreview.map((card) => {
          const detected =
            card.subject && !isUncategorizedSubject(card.subject)
              ? normalizeSubjectLabel(card.subject)
              : fallbackSubject !== 'General'
              ? normalizeSubjectLabel(fallbackSubject)
              : detectSubjectLocally(`${fcTopic} ${card.front} ${card.back}`);
          return addDoc(collection(db, 'flashcards'), {
            ownerId: uid,
            subject: detected.slice(0, 100) || 'General',
            front: card.front.trim().slice(0, 1000) || fcTopic.trim().slice(0, 100) || 'Study Card',
            back: card.back.trim().slice(0, 3000) || 'See study notes',
            easeFactor: 2.5,
            intervalDays: 0,
            repetitions: 0,
            nextReviewAt: now,
            createdAt: now,
            updatedAt: now,
          });
        })
      );
      showToast(lang === 'bn' ? 'ফ্ল্যাশকার্ডগুলো সংরক্ষিত হয়েছে।' : 'Flashcards saved to your deck.', 'success');
      setFcPreview([]);
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.WRITE, 'flashcards', lang), 'error');
    }
  };

  const modes: { id: TutorMode; bn: string; en: string; icon: React.ElementType }[] = [
    { id: 'chat', bn: 'এআই চ্যাট', en: 'Chat', icon: Send },
    { id: 'studio', bn: 'স্টুডিও', en: 'Studio', icon: Presentation },
    { id: 'image', bn: 'ছবি সমাধান', en: 'Image', icon: ImageIcon },
    { id: 'pdf', bn: 'PDF টিউটর', en: 'PDF', icon: FileText },
    { id: 'flashcards', bn: 'কার্ড', en: 'Cards', icon: Layers },
  ];

  const followUps = lang === 'bn'
    ? ['আরও সহজ উদাহরণ দাও', 'বোর্ড পরীক্ষার জন্য সংক্ষিপ্ত নোট বানাও', 'এই টপিক থেকে ৫টি MCQ কুইজ দাও']
    : ['Give a simpler example', 'Summarize for board exam revision', 'Give me a 5-MCQ quiz on this'];

  const activeModeMeta = modes.find((m) => m.id === mode);
  const activeSubjectLabel = (() => {
    const found = SUBJECTS.find((s) => s.id === subject);
    return lang === 'bn' ? found?.bn || 'সাধারণ' : found?.en || 'General';
  })();

  const handleNewChat = () => {
    abortRef.current?.abort();
    setActiveSessionId(null);
    setMessages([]);
    setChatImage(null);
    setChatRagDoc(null);
    setInput('');
    setError(null);
    setActionMenuOpen(false);
    setMode('chat');
    setDrawerOpen(false);
  };

  return (
    <div className="h-full w-full flex flex-col min-h-0 overflow-hidden relative">
      {/* Compact Centered Full-Screen Liquid Glass Top Header */}
      <header className="h-14 sm:h-16 shrink-0 px-2.5 sm:px-4 flex items-center justify-between gap-2 z-20 glass-nav rounded-none border-x-0 border-t-0 ai-hairline-b overflow-hidden">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="glass-composer-btn w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl inline-flex items-center justify-center cursor-pointer shrink-0"
            aria-label={lang === 'bn' ? 'এআই মেনু খুলুন' : 'Open AI menu'}
            title={lang === 'bn' ? 'মেনু' : 'Menu'}
          >
            <Menu className="w-4.5 h-4.5" strokeWidth={2.3} />
          </button>

          {/* Brand Logo & Title (guaranteed non-overlapping on narrow mobile) */}
          <button
            type="button"
            onClick={() => setMode('chat')}
            className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none text-left overflow-hidden"
            aria-label="বঙ্গ পাঠশালা এআই"
          >
            <span className="shrink-0">
              <BongoAILogo size="sm" />
            </span>
            <div className="flex flex-col items-start min-w-0 flex-1 overflow-hidden">
              <span className="font-bn text-[13px] sm:text-[15px] font-extrabold text-primary leading-tight truncate w-full">
                বঙ্গ পাঠশালা এআই
              </span>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-muted leading-none truncate w-full mt-0.5">
                {activeProject
                  ? activeProject.name
                  : mode === 'chat'
                  ? 'AI Tutor'
                  : lang === 'bn'
                  ? activeModeMeta?.bn
                  : activeModeMeta?.en}
              </span>
            </div>
          </button>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode((prev) => (prev === 'studio' ? 'chat' : 'studio'))}
            className={`h-9 sm:h-10 w-9 sm:w-auto sm:px-3 rounded-xl sm:rounded-2xl inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
              mode === 'studio' ? 'btn-primary' : 'glass-composer-btn'
            }`}
            aria-label={lang === 'bn' ? 'স্টুডিও খুলুন' : 'Open Studio'}
            title={lang === 'bn' ? 'স্টুডিও (অডিও, স্লাইড, মাইন্ডম্যাপ, কুইজ ও আরও)' : 'Studio (Audio, Slides, Mind Map, Quiz & more)'}
          >
            <Presentation className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            <span className="hidden sm:inline">{lang === 'bn' ? 'স্টুডিও' : 'Studio'}</span>
          </button>
          <button
            type="button"
            onClick={handleNewChat}
            className="glass-composer-btn w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl inline-flex items-center justify-center cursor-pointer shrink-0"
            aria-label={lang === 'bn' ? 'নতুন চ্যাট' : 'New chat'}
            title={lang === 'bn' ? 'নতুন চ্যাট' : 'New chat'}
          >
            <SquarePen className="w-4 h-4" strokeWidth={2.2} />
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="glass-composer-btn w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl inline-flex items-center justify-center cursor-pointer shrink-0"
              aria-label={lang === 'bn' ? 'হোমে ফিরুন' : 'Back to home'}
              title={lang === 'bn' ? 'হোমে ফিরুন' : 'Back to home'}
            >
              <Home className="w-4 h-4" strokeWidth={2.2} />
            </button>
          )}
        </div>
      </header>

      {/* GPU-Animated Left Slide-In Liquid Glass Menu Drawer (all moved controls & history) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`fixed inset-0 z-[80] flex ${drawerOpen ? '' : 'pointer-events-none'}`}
            aria-hidden={!drawerOpen}
          >
            <div
              data-open={drawerOpen ? 'true' : 'false'}
              onClick={() => setDrawerOpen(false)}
              className="ai-drawer-backdrop fixed inset-0 touch-none"
            />
            <aside
              data-open={drawerOpen ? 'true' : 'false'}
              className="ai-drawer-panel relative z-10 w-[304px] max-w-[85vw] h-[100dvh] flex flex-col glass-sidebar rounded-r-[28px] border-y-0 border-l-0 ai-hairline-r overflow-hidden overscroll-contain"
              style={{
                paddingTop: 'env(safe-area-inset-top, 0px)',
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              }}
            >
              {/* Drawer Brand Header */}
              <div className="h-14 sm:h-16 px-4 flex items-center justify-between gap-2 ai-hairline-b shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BongoAILogo size="sm" />
                  <div className="min-w-0">
                    <p className="font-bn text-[15px] font-extrabold text-primary leading-tight truncate">
                      বঙ্গ পাঠশালা এআই
                    </p>
                    <p className="text-[10px] font-semibold text-muted uppercase tracking-wider leading-none mt-0.5">
                      AI Learning Studio
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="glass-composer-btn w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0"
                  aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
                >
                  <X className="w-4 h-4" strokeWidth={2.4} />
                </button>
              </div>

              {/* Scrollable Drawer Content */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-4 no-scrollbar">
                {/* New Chat Action */}
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="btn-primary w-full py-2.5 px-4 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                  <span>{lang === 'bn' ? 'নতুন চ্যাট শুরু করুন' : 'New Chat'}</span>
                </button>

                {/* Study Projects (ChatGPT-style Workspaces) */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted inline-flex items-center gap-1.5">
                      <FolderKanban className="w-3.5 h-3.5" strokeWidth={2.3} />
                      <span>{lang === 'bn' ? 'প্রজেক্ট ও স্টাডি ফোল্ডার' : 'Study Projects'}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => openProjectEditor()}
                      className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
                      <span>{lang === 'bn' ? 'নতুন' : 'New'}</span>
                    </button>
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setActiveProjectId(null)}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                        activeProjectId === null ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      <span className="truncate">{lang === 'bn' ? 'সকল সাধারণ আলোচনা' : 'All General Chats'}</span>
                    </button>

                    {projects.map((p) => {
                      const isSel = activeProjectId === p.id;
                      return (
                        <div
                          key={p.id}
                          className={`group rounded-xl px-2.5 py-2 text-xs flex items-center justify-between gap-1.5 cursor-pointer border ${
                            isSel
                              ? 'app-surface-alt text-primary font-bold app-border'
                              : 'border-transparent text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                          onClick={() => {
                            setActiveProjectId(p.id);
                            if (p.subject) setSubject(p.subject);
                            setMode('chat');
                          }}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: p.color || '#3b82f6' }}
                            />
                            <span className="truncate">{p.name}</span>
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => openProjectEditor(p)}
                              className="p-1 text-muted hover:text-primary cursor-pointer"
                              title={lang === 'bn' ? 'প্রজেক্ট সেটিংস' : 'Project settings'}
                            >
                              <Settings2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteProject(p.id)}
                              className="p-1 text-muted hover:text-red-500 cursor-pointer"
                              title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* AI Studio Modes */}
                <div className="space-y-2 pt-3 ai-hairline-t">
                  <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    {lang === 'bn' ? 'এআই মোড' : 'Tutor Mode'}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {modes.map((m) => {
                      const Icon = m.icon;
                      const isActive = mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (m.id === 'flashcards' && onOpenFlashcardsSection) {
                              setDrawerOpen(false);
                              const subjEn = SUBJECTS.find((s) => s.id === subject)?.en;
                              onOpenFlashcardsSection(activeProject?.name || '', subjEn !== 'General' ? subjEn : undefined);
                              return;
                            }
                            setMode(m.id);
                            setError(null);
                            setDrawerOpen(false);
                          }}
                          className={`px-3 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-w-0 ${
                            isActive ? 'btn-primary' : 'btn-secondary'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.3} />
                          <span className="truncate">{lang === 'bn' ? m.bn : m.en}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chat Controls (moved from top toolbar) */}
                <div className="space-y-3 pt-3 ai-hairline-t">
                  <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    {lang === 'bn' ? 'চ্যাট সেটিংস' : 'Chat Controls'}
                  </p>

                  {/* Speed / Thinking Depth */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'low', bn: 'দ্রুত', en: 'Fast' },
                      { id: 'medium', bn: 'সুষম', en: 'Balanced' },
                      { id: 'high', bn: 'গভীর', en: 'Deep' },
                    ] as const).map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setThinkingLevel(sp.id)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold cursor-pointer text-center ${
                          thinkingLevel === sp.id ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {lang === 'bn' ? sp.bn : sp.en}
                      </button>
                    ))}
                  </div>

                  {/* Web Search Toggle */}
                  <button
                    type="button"
                    onClick={() => setWebSearch((v) => !v)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center justify-between gap-2 cursor-pointer ${
                      webSearch ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Globe className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                      <span>{lang === 'bn' ? 'ওয়েব সার্চ' : 'Web Search'}</span>
                    </span>
                    <span className="text-[10px] font-extrabold opacity-85 uppercase">
                      {webSearch ? (lang === 'bn' ? 'চালু' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}
                    </span>
                  </button>

                  {/* Subject Selector */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ai-subject-select"
                      className="px-1 text-[11px] font-bold text-muted block"
                    >
                      {lang === 'bn' ? 'বিষয় নির্বাচন করুন' : 'Subject Focus'}
                    </label>
                    <select
                      id="ai-subject-select"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
                    >
                      {SUBJECTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'bn' ? s.bn : s.en}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Chat Actions (Copy, Download, Clear) */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        copyAllChat();
                        setDrawerOpen(false);
                      }}
                      disabled={messages.length === 0}
                      className="btn-secondary py-2 px-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                      title={lang === 'bn' ? 'সব কপি করুন' : 'Copy all'}
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                      <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportChatPdf();
                        setDrawerOpen(false);
                      }}
                      disabled={messages.length === 0}
                      className="btn-secondary py-2 px-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                      title={lang === 'bn' ? 'PDF তৈরি করুন' : 'Export PDF'}
                    >
                      <FileDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(null);
                        setMessages([]);
                        setDrawerOpen(false);
                      }}
                      disabled={messages.length === 0}
                      className="btn-secondary py-2 px-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                      title={lang === 'bn' ? 'চ্যাট পরিষ্কার করুন' : 'Clear chat'}
                    >
                      <Eraser className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                      <span>{lang === 'bn' ? 'মুছুন' : 'Clear'}</span>
                    </button>
                  </div>

                  {/* Daily Usage Meter */}
                  {usage && (
                    <div className="app-surface-alt rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-primary tabular-nums">
                      <span className="inline-flex items-center gap-1.5 text-muted font-semibold">
                        <Zap className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                        <span>{lang === 'bn' ? 'আজকের ব্যবহার' : 'Today'}</span>
                      </span>
                      <span>
                        {formatNum(usage.requests, lang)} / {formatNum(usage.dailyRequestLimit, lang)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Chat History List */}
                <div className="space-y-2.5 pt-3 ai-hairline-t">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {lang === 'bn' ? 'হিস্ট্রি' : 'History'} ({formatNum(sessions.length, lang)})
                    </p>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder={lang === 'bn' ? 'আলোচনা খুঁজুন...' : 'Search chats...'}
                      className="app-input w-full pl-8 pr-3 py-2 rounded-xl text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    {filteredSessions.length === 0 ? (
                      <p className="text-xs text-muted px-2 py-2 font-medium">
                        {lang === 'bn' ? 'কোনো আলোচনা পাওয়া যায়নি।' : 'No saved chats found.'}
                      </p>
                    ) : (
                      filteredSessions.map((s) => (
                        <div
                          key={s.id}
                          className={`group rounded-2xl px-3 py-2.5 text-xs cursor-pointer transition-colors border ${
                            activeSessionId === s.id
                              ? 'app-surface-alt text-primary font-bold app-border'
                              : 'border-transparent text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                          onClick={() => {
                            setActiveSessionId(s.id);
                            setMessages(s.messages || []);
                            setSubject(s.subject || 'general');
                            setMode('chat');
                            setDrawerOpen(false);
                          }}
                        >
                          {renamingSessionId === s.id ? (
                            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <input
                                autoFocus
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void saveRenameSession(s.id);
                                  if (e.key === 'Escape') setRenamingSessionId(null);
                                }}
                                className="app-input flex-1 px-2 py-1 rounded-lg text-xs"
                              />
                              <button onClick={() => void saveRenameSession(s.id)} className="btn-primary p-1 rounded-lg cursor-pointer">
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="truncate flex items-center gap-1">
                                {s.pinned && <Pin className="w-3 h-3 shrink-0" strokeWidth={2.5} />}
                                <span className="truncate">{s.title}</span>
                              </span>
                              <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                                <button
                                  onClick={() => void togglePinSession(s)}
                                  className="p-1 text-muted hover:text-primary cursor-pointer"
                                  title={lang === 'bn' ? 'পিন করুন' : 'Pin'}
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => {
                                    setRenamingSessionId(s.id);
                                    setRenameDraft(s.title);
                                  }}
                                  className="p-1 text-muted hover:text-primary cursor-pointer"
                                  title={lang === 'bn' ? 'নাম পরিবর্তন' : 'Rename'}
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => void deleteSession(s.id)}
                                  className="p-1 text-muted hover:text-red-500 cursor-pointer"
                                  title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              {onBack && (
                <div className="p-3.5 ai-hairline-t shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onBack();
                    }}
                    className="btn-secondary w-full py-2.5 px-3.5 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Home className="w-4 h-4" strokeWidth={2.2} />
                    <span>{lang === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}</span>
                  </button>
                </div>
              )}
            </aside>
          </div>,
          document.body
        )}

      {/* Inline Error Notice */}
      {error && (
        <div className="px-3 sm:px-6 pt-2.5 shrink-0 max-w-3xl mx-auto w-full">
          <div
            className="glass-notification rounded-2xl px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2"
            style={{ color: 'var(--status-err)', borderColor: 'var(--status-err)' }}
          >
            <span className="min-w-0 break-words">{error}</span>
            <button onClick={() => setError(null)} className="cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* FULL-SCREEN CHAT MODE */}
      {mode === 'chat' && (
        <div className="flex-1 min-h-0 w-full flex flex-col ai-chat-canvas">
          {/* Messages area */}
          <div
            ref={scrollBoxRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-4"
            style={{ overflowAnchor: 'none' }}
          >
            <div className="max-w-3xl mx-auto w-full min-h-full flex flex-col gap-4">
              {messages.length === 0 && !busy ? (
                <div className="my-auto py-4 flex flex-col items-center justify-center text-center max-w-lg mx-auto w-full space-y-4">
                  <BongoAILogo size="lg" />
                  <div className="space-y-1.5 px-2">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-primary leading-tight">
                      {lang === 'bn' ? 'যেকোনো একাডেমিক প্রশ্ন করুন' : 'Ask anything from your syllabus'}
                    </h2>
                    <p className="text-xs sm:text-[13px] font-medium text-muted leading-relaxed">
                      {lang === 'bn'
                        ? 'লিখুন, ভয়েসে বলুন বা প্রশ্নের ছবি যুক্ত করুন — এআই ধাপে ধাপে বুঝিয়ে দেবে ও চ্যাটেই কুইজ নেবে।'
                        : 'Type, speak, attach a photo/PDF, or ask for an MCQ quiz right in chat.'}
                    </p>
                  </div>
                  <div className="w-full space-y-2 pt-1">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-muted">
                        {lang === 'bn' ? 'স্মার্ট সাজেশন (স্বয়ংক্রিয় আপডেট)' : 'Smart suggestions (auto-refresh)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPromptPackIdx((prev) => (prev + 1) % PROMPT_PACKS_BN.length)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-primary cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'নতুন সাজেশন' : 'Refresh'}</span>
                      </button>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5 w-full">
                      {(lang === 'bn' ? PROMPT_PACKS_BN[promptPackIdx] : PROMPT_PACKS_EN[promptPackIdx]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => void sendChat(p)}
                          className="ai-studio-card px-4 py-3 rounded-2xl text-xs sm:text-[13px] text-left font-semibold cursor-pointer leading-snug text-primary"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMode('studio')}
                    className="btn-primary px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Presentation className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'স্টুডিও খুলুন (অডিও, স্লাইড, মাইন্ডম্যাপ, কমিকস)' : 'Open Studio (Audio, Slides, Mind Map, Comics)'}</span>
                  </button>
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    {editingIdx === idx ? (
                      <div className="w-full max-w-[88%] app-surface-alt rounded-2xl p-3 space-y-2 border app-border">
                        <textarea
                          rows={3}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="app-input w-full rounded-xl p-2.5 text-sm resize-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditingIdx(null)} className="btn-secondary px-3 py-1.5 rounded-xl text-xs cursor-pointer">
                            {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                          </button>
                          <button onClick={() => void submitEditedMessage(idx)} className="btn-primary px-3.5 py-1.5 rounded-xl text-xs cursor-pointer">
                            {lang === 'bn' ? 'আবার পাঠান' : 'Resend'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`max-w-[92%] sm:max-w-[86%] rounded-[24px] px-4 py-3.5 text-sm ${
                          m.role === 'user' ? 'ai-msg-user rounded-br-lg font-medium' : 'ai-msg-assistant rounded-bl-lg space-y-3'
                        }`}
                      >
                        {m.role === 'assistant' ? (
                          <>
                            <MathText text={m.content} />
                            {m.executedActions && m.executedActions.length > 0 && (
                              <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                                {m.executedActions.map((act, actIdx) => (
                                  <div
                                    key={`${act.type}-${actIdx}`}
                                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                                  >
                                    <span className="inline-flex items-center gap-1.5 min-w-0">
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                      <span className="truncate">{act.summary}</span>
                                    </span>
                                  </div>
                                ))}
                                {onOpenRoutine &&
                                  m.executedActions.some((a) => a.type.includes('routine')) && (
                                    <button
                                      type="button"
                                      onClick={onOpenRoutine}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold cursor-pointer transition-colors"
                                    >
                                      <AlarmClock className="w-3.5 h-3.5" />
                                      <span>{lang === 'bn' ? 'রুটিন দেখুন' : 'Open Routine'}</span>
                                    </button>
                                  )}
                              </div>
                            )}
                            {m.inlineQuiz && (
                              <InlineChatQuizCard
                                quiz={m.inlineQuiz}
                                lang={lang}
                                onChange={(next) => void updateMessageQuiz(idx, next)}
                                onRequestMore={(topicPrompt) =>
                                  void triggerInlineQuizInChat(topicPrompt, m.inlineQuiz?.questions.length || 5)
                                }
                              />
                            )}
                          </>
                        ) : (
                          <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                        )}
                      </div>
                    )}

                    {/* Message action row */}
                    {m.role === 'user' && editingIdx !== idx && !busy && (
                      <button
                        onClick={() => {
                          setEditingIdx(idx);
                          setEditingText(m.content.replace(/\n\[Image attached\]$/, ''));
                        }}
                        className="mt-1 px-2 text-[11px] font-semibold text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                      </button>
                    )}

                    {m.role === 'assistant' && (
                      <div className="mt-1.5 px-1 space-y-2 max-w-[90%]">
                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-muted">
                          <button
                            onClick={() => {
                              void navigator.clipboard.writeText(m.content);
                              showToast(lang === 'bn' ? 'কপি হয়েছে।' : 'Copied.', 'success');
                            }}
                            className="inline-flex items-center gap-1 hover:text-primary cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                          </button>
                          <button
                            onClick={() => speakMessage(idx, m.content)}
                            className="inline-flex items-center gap-1 hover:text-primary cursor-pointer"
                            title={lang === 'bn' ? 'রিয়েলিস্টিক ভয়েসে শুনুন (গণিত সমীকরণ সহ)' : 'Listen in realistic voice (math-aware)'}
                          >
                            {speakingIdx === idx ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                            <span>
                              {speakingIdx === idx
                                ? expressiveVoice.isSynthesizing
                                  ? lang === 'bn'
                                    ? 'প্রস্তুত হচ্ছে...'
                                    : 'Loading...'
                                  : lang === 'bn'
                                  ? 'থামুন'
                                  : 'Stop'
                                : lang === 'bn'
                                ? 'শুনুন'
                                : 'Read'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowVoiceBar((v) => !v)}
                            className="inline-flex items-center gap-1 hover:text-primary cursor-pointer opacity-75 hover:opacity-100"
                            title={lang === 'bn' ? 'কণ্ঠ ও টোন বদলান' : 'Voice & tone'}
                          >
                            <span>{expressiveVoice.prefs.voiceId}</span>
                          </button>
                          <button
                            onClick={() => void saveAnswerToNotes(m.content)}
                            className="inline-flex items-center gap-1 hover:text-primary cursor-pointer"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'নোটে সেভ' : 'Save Note'}</span>
                          </button>
                          <button
                            onClick={() => exportAnswerPdf(m.content)}
                            className="inline-flex items-center gap-1 hover:text-primary cursor-pointer"
                            title={lang === 'bn' ? 'PDF হিসেবে ডাউনলোড/প্রিন্ট' : 'Export as PDF'}
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            onClick={() => void toggleFeedback(idx, 'up')}
                            className={`cursor-pointer ${m.feedback === 'up' ? 'text-green-600 dark:text-green-400' : 'hover:text-primary'}`}
                            aria-label="Helpful"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => void toggleFeedback(idx, 'down')}
                            className={`cursor-pointer ${m.feedback === 'down' ? 'text-red-600 dark:text-red-400' : 'hover:text-primary'}`}
                            aria-label="Not helpful"
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                          {idx === messages.length - 1 && !busy && (
                            <>
                              <button
                                onClick={() =>
                                  void sendChat(
                                    lang === 'bn'
                                      ? 'ঠিক যেখানে শেষ করেছো সেখান থেকে বাকি অংশ সম্পূর্ণ বিস্তারিতভাবে চালিয়ে যাও (পুনরাবৃত্তি করো না)।'
                                      : 'Continue seamlessly from exactly where you left off without repeating anything.'
                                  )
                                }
                                className="inline-flex items-center gap-1 hover:text-primary cursor-pointer font-semibold"
                                style={{ color: 'var(--accent)' }}
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{lang === 'bn' ? 'আরও চালিয়ে যান' : 'Continue'}</span>
                              </button>
                              <button
                                onClick={() => void regenerateLast()}
                                className="inline-flex items-center gap-1 hover:text-primary cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>{lang === 'bn' ? 'পুনরায়' : 'Retry'}</span>
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => void reportAIAnswer(m.content)}
                            className="inline-flex items-center gap-1 hover:text-primary cursor-pointer"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'রিপোর্ট' : 'Report'}</span>
                          </button>
                        </div>

                        {m.referenceImages &&
                          m.referenceImages.filter((img) => !brokenImgUrls.has(img.thumbUrl)).length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                              {m.referenceImages
                                .filter((img) => !brokenImgUrls.has(img.thumbUrl))
                                .slice(0, 3)
                                .map((img, rIdx) => (
                                  <div
                                    key={`${img.thumbUrl}-${rIdx}`}
                                    className="rounded-2xl overflow-hidden border app-border app-surface flex flex-col"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setLightboxImage(img)}
                                      className="relative aspect-[4/3] w-full overflow-hidden bg-black/5 dark:bg-white/5 cursor-pointer group"
                                      title={img.title}
                                    >
                                      <img
                                        src={img.thumbUrl}
                                        alt={img.title}
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          setBrokenImgUrls((prev) => {
                                            const next = new Set(prev);
                                            next.add(img.thumbUrl);
                                            return next;
                                          })
                                        }
                                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                      />
                                    </button>
                                    <div className="px-2.5 py-1.5 flex items-center justify-between gap-1 text-[10px] font-semibold">
                                      <span className="truncate text-primary">{img.title}</span>
                                      {isSafeHttpUrl(img.sourceUrl) && (
                                        <a
                                          href={img.sourceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="shrink-0 text-muted hover:text-primary inline-flex items-center gap-0.5"
                                          title={img.sourceName}
                                        >
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                ))}
                            </div>
                          )}

                        {m.webSources && m.webSources.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {m.webSources.filter((w) => isSafeHttpUrl(w.url)).map((w, wi) => (
                              <a
                                key={wi}
                                href={w.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-secondary px-2.5 py-1 rounded-xl text-[11px] inline-flex items-center gap-1 max-w-[220px]"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span className="truncate">{w.title || w.url}</span>
                              </a>
                            ))}
                          </div>
                        )}

                        {idx === messages.length - 1 && !busy && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {followUps.map((f) => (
                              <button
                                key={f}
                                onClick={() => void sendChat(f)}
                                className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}

              {busy && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[92%] sm:max-w-[86%] ai-msg-assistant rounded-[24px] rounded-bl-lg px-4 py-3.5 text-sm">
                    {streamingText ? (
                      <MathText text={streamingText} />
                    ) : (
                      <div className="flex flex-col gap-2 min-w-[160px]">
                        <div className="glass-loader-bar h-1.5 rounded-full w-40" />
                        <span className="text-xs font-bold text-muted">{lang === 'bn' ? 'এআই চিন্তা করছে...' : 'Thinking...'}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          {/* Floating Pure Liquid Glass Composer (bottom-pinned, zero harsh dividers) */}
          <div
            className="shrink-0 px-3 sm:px-6 pt-2"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="max-w-3xl mx-auto w-full">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendChat();
                }}
                className="glass-composer rounded-[28px] px-3.5 pt-3 pb-2.5 sm:px-4 sm:pt-3.5 sm:pb-3 space-y-2"
              >
                {(chatImage || chatRagDoc || ragIndexing) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {chatImage && (
                      <div className="flex items-center gap-2.5 glass-composer-btn pl-1.5 pr-2 py-1.5 rounded-2xl w-fit max-w-full">
                        <img
                          src={chatImage.preview}
                          alt="Attachment"
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-primary truncate max-w-[160px]">
                            {chatImage.name || (lang === 'bn' ? 'ছবি যুক্ত হয়েছে' : 'Image attached')}
                          </p>
                          <p className="text-[10px] text-muted">
                            {lang === 'bn' ? 'স্মার্ট ভিশন প্রস্তুত' : 'Smart vision ready'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setChatImage(null)}
                          aria-label={lang === 'bn' ? 'ছবি সরান' : 'Remove image'}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {ragIndexing && (
                      <div className="flex items-center gap-2.5 glass-composer-btn px-3 py-2 rounded-2xl w-fit max-w-full">
                        <RefreshCw className="w-4 h-4 animate-spin text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-primary truncate max-w-[190px]">
                            {ragIndexing.name}
                          </p>
                          <p className="text-[10px] text-muted tabular-nums">
                            {lang === 'bn'
                              ? `ডকুমেন্ট পড়া হচ্ছে (${formatNum(ragIndexing.current, lang)}/${formatNum(ragIndexing.total, lang)} পৃষ্ঠা)...`
                              : `Reading document (${ragIndexing.current}/${ragIndexing.total} pages)...`}
                          </p>
                        </div>
                      </div>
                    )}

                    {chatRagDoc && !ragIndexing && (
                      <div className="flex items-center gap-2.5 glass-composer-btn pl-2.5 pr-2 py-1.5 rounded-2xl w-fit max-w-full">
                        <div className="w-9 h-9 rounded-xl app-surface-alt flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-primary" strokeWidth={2.2} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-primary truncate max-w-[180px] sm:max-w-[240px]">
                            {chatRagDoc.fileName}
                          </p>
                          <p className="text-[10px] text-muted tabular-nums">
                            {lang === 'bn'
                              ? `${formatNum(chatRagDoc.totalPages, lang)} পৃষ্ঠা · পড়ার জন্য প্রস্তুত`
                              : `${chatRagDoc.totalPages} pages · Ready`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setChatRagDoc(null)}
                          aria-label={lang === 'bn' ? 'ফাইল সরান' : 'Remove file'}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Hidden OCR Camera Input -> extracts text directly into typing box */}
                <input
                  ref={ocrInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void handleOcrCameraPick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                {/* Compact Rich Academic Input Ribbon (Math, Chem, Emoji, Camera OCR, Chapter Note, Chat Quiz) */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setRichBarTab((t) => (t === 'math' ? 'none' : 'math'))}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-all ${
                      richBarTab === 'math' ? 'btn-primary' : 'glass-composer-btn'
                    }`}
                  >
                    <Sigma className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'গণিত/পদার্থ' : 'Math'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRichBarTab((t) => (t === 'chem' ? 'none' : 'chem'))}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-all ${
                      richBarTab === 'chem' ? 'btn-primary' : 'glass-composer-btn'
                    }`}
                  >
                    <FlaskConical className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'রসায়ন' : 'Chem'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRichBarTab((t) => (t === 'emoji' ? 'none' : 'emoji'))}
                    className={`px-2 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-all ${
                      richBarTab === 'emoji' ? 'btn-primary' : 'glass-composer-btn'
                    }`}
                    aria-label="Emoji picker"
                  >
                    <Smile className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={ocrBusy}
                    onClick={() => ocrInputRef.current?.click()}
                    className="glass-composer-btn px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    title={lang === 'bn' ? 'ক্যামেরা থেকে প্রশ্ন স্ক্যান করে টাইপিং বক্সে আনুন' : 'Scan text/question via camera to typing box'}
                  >
                    <ScanText className="w-3 h-3" />
                    <span>{ocrBusy ? (lang === 'bn' ? 'স্ক্যান...' : 'OCR...') : (lang === 'bn' ? 'স্ক্যান টেক্সট' : 'Scan OCR')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const topicPrompt = input.trim();
                      if (topicPrompt) {
                        void triggerInlineQuizInChat(topicPrompt, 5);
                        setInput('');
                      } else {
                        void triggerInlineQuizInChat(
                          lang === 'bn' ? `${SUBJECTS.find((s) => s.id === subject)?.bn || 'সাধারণ বিজ্ঞান'} গুরুত্বপূর্ণ প্রশ্ন` : `${SUBJECTS.find((s) => s.id === subject)?.en || 'General Science'} key concepts`,
                          5
                        );
                      }
                    }}
                    className="glass-composer-btn px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    title={lang === 'bn' ? 'সরাসরি চ্যাটে উত্তর জমা দেওয়ার MCQ কুইজ শুরু করুন' : 'Start submittable MCQ quiz inside chat'}
                  >
                    <ListChecks className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'MCQ কুইজ' : 'MCQ Quiz'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyLength('unlimited');
                      setInput((prev) =>
                        prev.trim()
                          ? `${prev.trim()} — ${lang === 'bn' ? 'সম্পূর্ণ অধ্যায় নোট (সব তত্ত্ব, সূত্র, উদাহরণ, বোর্ড CQ/MCQ ও অনুশীলনীসহ কোনো অংশ বাদ না দিয়ে বিস্তারিতভাবে দাও)' : 'Create a complete chapter note covering 100% of theory, formulas, worked examples, board traps, and practice questions with zero omissions.'}`
                          : lang === 'bn'
                          ? 'এই অধ্যায়ের সম্পূর্ণ অধ্যায় নোট তৈরি করো (সব তত্ত্ব, সূত্র, উদাহরণ, চিত্র/ফ্লোচার্ট, বোর্ড CQ/MCQ ফাঁদ ও অনুশীলনীসহ): '
                          : 'Make a complete chapter note (all theory, formulas, worked examples, flowchart/chart, board traps, and practice): '
                      );
                      setTimeout(() => composerRef.current?.focus(), 60);
                    }}
                    className="glass-composer-btn px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    title={lang === 'bn' ? 'আনলিমিটেড পূর্ণাঙ্গ অধ্যায় নোট মোড' : 'Unlimited full chapter note mode'}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'পূর্ণ অধ্যায় নোট' : 'Chapter Note'}</span>
                  </button>
                </div>

                {richBarTab !== 'none' && (
                  <div className="flex flex-wrap gap-1.5 px-1.5 py-1.5 rounded-2xl app-surface-alt">
                    {(richBarTab === 'math'
                      ? ['∑', '∫', '√', 'π', 'Δ', 'θ', 'α', 'β', '≤', '≥', '≠', '±', '∞', '×', '÷', '$F = ma$', '$v = u + at$', '$E = mc^2$', '$a^2 + b^2 = c^2$', '$\\frac{d}{dx}$']
                      : richBarTab === 'chem'
                      ? ['→', '⇌', 'ΔH', '↑', '↓', 'H₂O', 'CO₂', 'H₂SO₄', 'NaOH', 'CH₄', 'C₆H₁₂O₆', 'pH', 'mol/L', '$PV = nRT$', '$2H_2 + O_2 \\rightarrow 2H_2O$']
                      : ['📚', '📐', '🧪', '⚡', '🔥', '✅', '❓', '📝', '🎯', '💡', '📊', '🏆']
                    ).map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => insertSnippet(chip.startsWith('$') ? ` ${chip} ` : chip)}
                        className="px-2 py-1 rounded-xl text-xs font-semibold app-surface text-primary hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                      >
                        {chip.replace(/\$/g, '')}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  ref={composerRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendChat();
                    }
                  }}
                  placeholder={
                    listening
                      ? lang === 'bn'
                        ? 'শুনছি... কথা বলুন'
                        : 'Listening... speak now'
                      : chatRagDoc
                      ? lang === 'bn'
                        ? `"${chatRagDoc.fileName}" থেকে যেকোনো প্রশ্ন করুন...`
                        : `Ask anything about "${chatRagDoc.fileName}"...`
                      : lang === 'bn'
                      ? 'আপনার প্রশ্ন, সমীকরণ বা স্ক্যান টেক্সট লিখুন...'
                      : 'Ask any question, formula, or scan text...'
                  }
                  className="w-full bg-transparent border-0 text-primary placeholder:text-muted/80 px-1 py-0.5 text-sm sm:text-[15px] leading-relaxed resize-none overflow-y-auto overscroll-contain min-h-[46px] max-h-[180px] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 ai-hairline-t">
                  <div className="flex items-center gap-2 relative" ref={actionMenuWrapRef}>
                    {/* Hidden Native File Inputs triggered by Liquid Glass Action Menu */}
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        void pickImageFor(e.target.files?.[0], 'chat');
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void pickImageFor(e.target.files?.[0], 'chat');
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.txt,.md,.csv,.json,.tex,application/pdf,text/plain,text/markdown"
                      className="hidden"
                      onChange={(e) => {
                        void handleChatFilePick(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />

                    {/* Liquid Glass Floating Action Menu (Camera, Photos, Files, Plugins, Think harder) */}
                    {actionMenuOpen && (
                      <div
                        role="menu"
                        aria-label={lang === 'bn' ? 'এআই সংযুক্তি ও টুলস' : 'AI attachments and tools'}
                        className="absolute bottom-full left-0 mb-3 z-40 w-[268px] max-w-[calc(100vw-2rem)] max-h-[68dvh] overflow-y-auto overscroll-contain rounded-[28px] liquid-glass p-2 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionMenuOpen(false);
                            cameraInputRef.current?.click();
                          }}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center gap-3.5 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="w-9 h-9 rounded-full glass-composer-btn inline-flex items-center justify-center shrink-0">
                            <Camera className="w-[18px] h-[18px]" strokeWidth={2.1} />
                          </span>
                          <span className="truncate">{lang === 'bn' ? 'ক্যামেরা' : 'Camera'}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionMenuOpen(false);
                            photoInputRef.current?.click();
                          }}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center gap-3.5 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="w-9 h-9 rounded-full glass-composer-btn inline-flex items-center justify-center shrink-0">
                            <ImageIcon className="w-[18px] h-[18px]" strokeWidth={2.1} />
                          </span>
                          <span className="truncate">{lang === 'bn' ? 'ছবি (Photos)' : 'Photos'}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionMenuOpen(false);
                            fileInputRef.current?.click();
                          }}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center gap-3.5 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="w-9 h-9 rounded-full glass-composer-btn inline-flex items-center justify-center shrink-0">
                            <Paperclip className="w-[18px] h-[18px]" strokeWidth={2.1} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{lang === 'bn' ? 'ফাইল / PDF' : 'Files'}</span>
                            <span className="block text-[10px] text-muted truncate">
                              {lang === 'bn' ? 'যেকোনো সাইজ · স্মার্ট পাঠক' : 'Any size · Smart Reader'}
                            </span>
                          </span>
                        </button>

                        {/* Study Projects Quick Launcher */}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionMenuOpen(false);
                            openProjectEditor(activeProject || undefined);
                          }}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center justify-between gap-2 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-3.5 min-w-0">
                            <span className="w-9 h-9 rounded-full glass-composer-btn inline-flex items-center justify-center shrink-0">
                              <FolderKanban className="w-[18px] h-[18px]" strokeWidth={2.1} />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate">{lang === 'bn' ? 'প্রজেক্ট সেটিংস' : 'Project Settings'}</span>
                              <span className="block text-[10px] text-muted truncate">
                                {activeProject ? activeProject.name : lang === 'bn' ? 'নতুন ফোল্ডার তৈরি' : 'Create study folder'}
                              </span>
                            </span>
                          </span>
                        </button>

                        {/* Plugins Accordion (6 Plugins + Web Search) */}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setPluginsExpanded((prev) => !prev)}
                          aria-expanded={pluginsExpanded}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center justify-between gap-2 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-3.5 min-w-0">
                            <span className="w-9 h-9 rounded-full glass-composer-btn inline-flex items-center justify-center shrink-0">
                              <Plug className="w-[18px] h-[18px]" strokeWidth={2.1} />
                            </span>
                            <span className="truncate">{lang === 'bn' ? 'প্লাগইনস' : 'Plugins'}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted shrink-0">
                            <span>
                              {formatNum(activePlugins.length + (webSearch ? 1 : 0), lang)}
                            </span>
                            <ChevronRight
                              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                pluginsExpanded ? 'rotate-90' : ''
                              }`}
                            />
                          </span>
                        </button>

                        {pluginsExpanded && (
                          <div className="mx-1.5 my-1 p-1.5 rounded-2xl app-surface-alt border app-border space-y-1">
                            <button
                              type="button"
                              onClick={() => setWebSearch((v) => !v)}
                              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              <span className="truncate inline-flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 shrink-0" />
                                <span>{lang === 'bn' ? 'লাইভ ওয়েব সার্চ' : 'Live Web Search'}</span>
                              </span>
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold shrink-0"
                                style={{ color: webSearch ? 'var(--accent)' : 'var(--text-muted)' }}
                              >
                                {webSearch && <Check className="w-3 h-3" strokeWidth={2.8} />}
                                <span>{webSearch ? (lang === 'bn' ? 'চালু' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}</span>
                              </span>
                            </button>
                            {TUTOR_PLUGINS_CATALOG.map((pl) => {
                              const PlIcon = pl.icon;
                              const isOn = activePlugins.includes(pl.id);
                              return (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() =>
                                    setActivePlugins((prev) =>
                                      prev.includes(pl.id) ? prev.filter((p) => p !== pl.id) : [...prev, pl.id]
                                    )
                                  }
                                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                  <span className="truncate inline-flex items-center gap-1.5">
                                    <PlIcon className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate">{lang === 'bn' ? pl.bn : pl.en}</span>
                                  </span>
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold shrink-0"
                                    style={{ color: isOn ? 'var(--accent)' : 'var(--text-muted)' }}
                                  >
                                    {isOn && <Check className="w-3 h-3" strokeWidth={2.8} />}
                                    <span>{isOn ? (lang === 'bn' ? 'চালু' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}</span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Skills / Connected Apps Accordion */}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setSkillsExpanded((prev) => !prev)}
                          aria-expanded={skillsExpanded}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center justify-between gap-2 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-3.5 min-w-0">
                            <span className="w-9 h-9 rounded-full glass-composer-btn inline-flex items-center justify-center shrink-0">
                              <AppWindow className="w-[18px] h-[18px]" strokeWidth={2.1} />
                            </span>
                            <span className="truncate">{lang === 'bn' ? 'অ্যাপ স্কিলস' : 'Skills & Apps'}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted shrink-0">
                            <span>{formatNum(connectedSkills.length, lang)}</span>
                            <ChevronRight
                              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                skillsExpanded ? 'rotate-90' : ''
                              }`}
                            />
                          </span>
                        </button>

                        {skillsExpanded && (
                          <div className="mx-1.5 my-1 p-1.5 rounded-2xl app-surface-alt border app-border space-y-1">
                            {STUDY_SKILLS_CATALOG.map((sk) => {
                              const isOn = connectedSkills.includes(sk.id);
                              return (
                                <button
                                  key={sk.id}
                                  type="button"
                                  onClick={() =>
                                    setConnectedSkills((prev) =>
                                      prev.includes(sk.id) ? prev.filter((id) => id !== sk.id) : [...prev, sk.id]
                                    )
                                  }
                                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                  <span className="truncate">{lang === 'bn' ? sk.labelBn : sk.labelEn}</span>
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold shrink-0"
                                    style={{ color: isOn ? 'var(--accent)' : 'var(--text-muted)' }}
                                  >
                                    {isOn && <Check className="w-3 h-3" strokeWidth={2.8} />}
                                    <span>{isOn ? (lang === 'bn' ? 'যুক্ত' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}</span>
                                  </span>
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                setActionMenuOpen(false);
                                setSkillsModalOpen(true);
                              }}
                              className="w-full py-1.5 text-[11px] font-bold text-primary hover:underline cursor-pointer text-center"
                            >
                              {lang === 'bn' ? 'বিস্তারিত দেখুন' : 'Manage connected apps'}
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setThinkingLevel((prev) => (prev === 'high' ? 'low' : 'high'));
                            setActionMenuOpen(false);
                          }}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center justify-between gap-2 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 ${
                                thinkingLevel === 'high' ? 'btn-primary' : 'glass-composer-btn'
                              }`}
                            >
                              <Gauge className="w-[18px] h-[18px]" strokeWidth={2.1} />
                            </span>
                            <span className="truncate">{lang === 'bn' ? 'গভীর চিন্তা' : 'Think harder'}</span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-bold shrink-0"
                            style={{ color: thinkingLevel === 'high' ? 'var(--accent)' : 'var(--text-muted)' }}
                          >
                            {thinkingLevel === 'high' && <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                            <span>
                              {thinkingLevel === 'high'
                                ? lang === 'bn'
                                  ? 'চালু'
                                  : 'ON'
                                : lang === 'bn'
                                ? 'বন্ধ'
                                : 'OFF'}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionMenuOpen(false);
                            setMemoryModalOpen(true);
                          }}
                          className="w-full min-h-[46px] px-2.5 py-2 rounded-2xl flex items-center justify-between gap-2 text-left text-[15px] font-medium text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-3.5 min-w-0">
                            <span className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 ${memoryItems.length > 0 || customPersona.trim() || replyLength !== 'auto' ? 'btn-primary' : 'glass-composer-btn'}`}>
                              <Brain className="w-[18px] h-[18px]" strokeWidth={2.1} />
                            </span>
                            <span className="truncate">{lang === 'bn' ? 'মেমোরি, দৈর্ঘ্য ও কাস্টমাইজ' : 'Memory, Length & Customize'}</span>
                          </span>
                          <span className="text-[11px] font-bold text-muted shrink-0">
                            {replyLength === 'auto' ? (memoryItems.length > 0 ? `${memoryItems.length}` : 'Auto') : replyLength}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Unique Action Hub Button (Replaces plain Image Icon) */}
                    <button
                      type="button"
                      onClick={() => setActionMenuOpen((prev) => !prev)}
                      aria-expanded={actionMenuOpen}
                      aria-haspopup="menu"
                      aria-label={lang === 'bn' ? 'ফাইল, ছবি ও এআই টুলস' : 'Attachments and AI tools'}
                      title={lang === 'bn' ? 'ক্যামেরা, ছবি, ফাইল ও গভীর চিন্তা' : 'Camera, Photos, Files, Plugins & Think harder'}
                      className={`h-9 sm:h-10 px-3 sm:px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap ${
                        actionMenuOpen || thinkingLevel === 'high' ? 'btn-primary' : 'glass-composer-btn'
                      }`}
                    >
                      <ComposerOrbIcon open={actionMenuOpen} />
                      <span className="hidden min-[380px]:inline">
                        {thinkingLevel === 'high'
                          ? lang === 'bn'
                            ? 'গভীর'
                            : 'Deep'
                          : lang === 'bn'
                          ? 'সংযুক্তি'
                          : 'Attach'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`h-9 sm:h-10 px-3 sm:px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap transition-transform active:scale-95 ${
                        listening ? 'btn-accent-danger shadow-lg' : 'glass-composer-btn'
                      }`}
                      title={lang === 'bn' ? 'উন্নত ভয়েস টাইপিং (বাংলা ও ইংরেজি)' : 'Upgraded speech-to-typing (Bangla & English)'}
                    >
                      {listening ? (
                        <span className="inline-flex items-center gap-0.5 h-3.5" aria-hidden="true">
                          <span className="w-0.5 h-2.5 bg-current rounded-full animate-pulse" />
                          <span className="w-0.5 h-3.5 bg-current rounded-full animate-pulse [animation-delay:120ms]" />
                          <span className="w-0.5 h-2 bg-current rounded-full animate-pulse [animation-delay:240ms]" />
                        </span>
                      ) : (
                        <Mic className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                      )}
                      <span className="hidden min-[380px]:inline">
                        {listening
                          ? lang === 'bn'
                            ? 'টাইপ হচ্ছে...'
                            : 'Listening...'
                          : expressiveVoice.isTranscribing
                          ? lang === 'bn'
                            ? 'বিশ্লেষণ...'
                            : 'Analyzing...'
                          : lang === 'bn'
                          ? 'ভয়েস'
                          : 'Voice'}
                      </span>
                    </button>

                    {showVoiceBar && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <select
                          value={expressiveVoice.prefs.voiceId}
                          onChange={(e) => expressiveVoice.updatePrefs({ voiceId: e.target.value as HumanVoiceId })}
                          className="app-surface-alt border app-border rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary focus:outline-none"
                          aria-label="Voice persona"
                        >
                          {VOICE_PERSONAS.map((v) => (
                            <option key={v.id} value={v.id}>
                              {lang === 'bn' ? v.nameBn : v.nameEn}
                            </option>
                          ))}
                        </select>
                        <select
                          value={expressiveVoice.prefs.emotion}
                          onChange={(e) => expressiveVoice.updatePrefs({ emotion: e.target.value as VoiceEmotion })}
                          className="app-surface-alt border app-border rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary focus:outline-none"
                          aria-label="Voice emotion"
                        >
                          {VOICE_EMOTIONS.map((em) => (
                            <option key={em.id} value={em.id}>
                              {lang === 'bn' ? em.labelBn : em.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {input.trim().length > 0 && !busy && (
                      <button
                        type="button"
                        onClick={() => setInput('')}
                        className="glass-composer-btn h-9 w-9 sm:h-10 sm:w-10 rounded-full inline-flex items-center justify-center text-muted hover:text-primary cursor-pointer shrink-0"
                        title={lang === 'bn' ? 'লেখা মুছুন' : 'Clear input'}
                        aria-label={lang === 'bn' ? 'লেখা মুছুন' : 'Clear input'}
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={2.4} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 ml-auto shrink-0">
                    {input.length > 400 && (
                      <span className="text-[11px] font-medium text-muted tabular-nums">
                        {formatNum(input.length, lang)}
                      </span>
                    )}
                    <span className="hidden md:inline text-[11px] font-medium text-muted whitespace-nowrap">
                      {lang === 'bn' ? 'Shift+Enter নতুন লাইন' : 'Shift+Enter new line'}
                    </span>

                    {busy ? (
                      <button
                        type="button"
                        onClick={stopGenerating}
                        className="btn-accent-danger h-9 sm:h-10 px-4 sm:px-5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>{lang === 'bn' ? 'থামুন' : 'Stop'}</span>
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={(!input.trim() && !chatImage && !chatRagDoc) || Boolean(ragIndexing)}
                        className="btn-primary h-9 sm:h-10 px-4 sm:px-5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 shrink-0 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                        <span>{lang === 'bn' ? 'পাঠান' : 'Send'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* NON-CHAT MODES (scrollable full-screen viewport) */}
      {mode !== 'chat' && (
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-5"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="max-w-3xl mx-auto w-full space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-muted">
                {lang === 'bn' ? `বিষয়: ${activeSubjectLabel}` : `Subject: ${activeSubjectLabel}`}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'মোড ও বিষয় বদলান' : 'Switch Mode / Subject'}
              </button>
            </div>

            {/* IMAGE SOLVER MODE */}
            {mode === 'image' && (
              <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
                <h2 className="text-lg font-extrabold text-primary">
                  {lang === 'bn' ? 'ছবি থেকে প্রশ্ন সমাধান' : 'Image Question Solver'}
                </h2>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => pickImageFor(e.target.files?.[0], 'solver')}
            className="block w-full text-xs text-secondary file:mr-4 file:py-2.5 file:px-4 file:rounded-2xl file:border-0 file:text-xs file:font-bold file:cursor-pointer"
          />
          {imgFile && (
            <img src={imgFile.preview} alt="Uploaded question preview" className="max-h-72 rounded-2xl border app-border object-contain" />
          )}
          <input
            type="text"
            value={imgNote}
            onChange={(e) => setImgNote(e.target.value)}
            placeholder={lang === 'bn' ? 'ঐচ্ছিক নির্দেশনা (যেমন: কেবল খ নম্বর অংশ বোঝাও)' : 'Optional note (e.g. explain part b only)'}
            className="app-input w-full px-4 py-3 rounded-2xl text-sm"
          />
          <button
            disabled={!imgFile || busy}
            onClick={async () => {
              if (!imgFile) return;
              setBusy(true); setError(null);
              try {
                const sCtx = buildStudentContext(profile);
                const res = await api.solveImage({
                  imageBase64: imgFile.base64,
                  mimeType: imgFile.mime,
                  questionNote: imgNote,
                  language: lang,
                  classLevel: sCtx.classLevel,
                  group: sCtx.group,
                  board: sCtx.board,
                  targetExam: sCtx.targetExam,
                });
                setImgResult(res.answer);
                setUsage(res.usage);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Image solving failed.');
              } finally {
                setBusy(false);
              }
            }}
            className="btn-primary px-6 py-3 rounded-2xl text-sm cursor-pointer disabled:opacity-50"
          >
            {busy ? (lang === 'bn' ? 'বিশ্লেষণ চলছে...' : 'Analyzing...') : lang === 'bn' ? 'সমাধান তৈরি করুন' : 'Solve Question'}
          </button>
          {imgResult && (
            <div className="app-surface-alt rounded-2xl p-5 text-sm space-y-3">
              <MathText text={imgResult} />
              <button onClick={() => void saveAnswerToNotes(imgResult)} className="btn-secondary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নোটে সেভ করুন' : 'Save to Notes'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* PDF TUTOR MODE */}
      {mode === 'pdf' && (
        <div className="app-surface rounded-3xl p-6 space-y-5 max-w-3xl">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-primary">
              {lang === 'bn' ? 'PDF টিউটর ও ডকুমেন্ট বিশ্লেষক' : 'PDF Tutor & Document Analyzer'}
            </h2>
            <p className="text-xs text-muted">
              {lang === 'bn'
                ? 'যেকোনো সাইজের PDF বই বা নোট ব্রাউজারে দ্রুত বিশ্লেষণ হয়ে প্রাসঙ্গিক অংশ অনুযায়ী নিখুঁত উত্তর দেবে।'
                : 'Large PDF books or notes are processed cleanly right in your browser for fast, accurate answers.'}
            </p>
          </div>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => void handlePdfPick(e.target.files?.[0])}
            className="block w-full text-xs text-secondary"
          />
          {ragIndexing && (
            <p className="text-xs font-semibold text-primary tabular-nums">
              {lang === 'bn'
                ? `ডকুমেন্ট পড়া হচ্ছে: ${ragIndexing.name} (${formatNum(ragIndexing.current, lang)}/${formatNum(ragIndexing.total, lang)} পৃষ্ঠা)`
                : `Reading document: ${ragIndexing.name} (${ragIndexing.current}/${ragIndexing.total} pages)`}
            </p>
          )}
          {pdfData && !ragIndexing && (
            <p className="text-xs font-bold text-primary tabular-nums">
              {pdfData.index.fileName} · {formatNum(pdfData.index.totalPages, lang)}{' '}
              {lang === 'bn' ? 'পৃষ্ঠা · বিশ্লেষণের জন্য প্রস্তুত' : 'pages · Ready'}
            </p>
          )}
          <select
            value={pdfTask}
            onChange={(e) => setPdfTask(e.target.value as typeof pdfTask)}
            className="app-input px-4 py-3 rounded-2xl text-sm w-full sm:w-auto"
          >
            <option value="summary">{lang === 'bn' ? 'অধ্যায় সারাংশ' : 'Chapter Summary'}</option>
            <option value="key_points">{lang === 'bn' ? 'গুরুত্বপূর্ণ সূত্র ও পয়েন্ট' : 'Key Points & Formulas'}</option>
            <option value="revision_notes">{lang === 'bn' ? 'রিভিশন নোট' : 'Revision Notes'}</option>
            <option value="questions">{lang === 'bn' ? 'অনুশীলন প্রশ্ন' : 'Practice Questions'}</option>
            <option value="qa">{lang === 'bn' ? 'PDF থেকে প্রশ্নোত্তর' : 'Ask a Question About PDF'}</option>
          </select>
          {pdfTask === 'qa' && (
            <input
              type="text"
              value={pdfQuestion}
              onChange={(e) => setPdfQuestion(e.target.value)}
              placeholder={lang === 'bn' ? 'PDF বিষয়ে আপনার প্রশ্ন লিখুন' : 'Ask a question about this PDF'}
              className="app-input w-full px-4 py-3 rounded-2xl text-sm"
            />
          )}
          <button
            disabled={!pdfData || busy || Boolean(ragIndexing)}
            onClick={async () => {
              if (!pdfData) return;
              setBusy(true); setError(null);
              try {
                const ragQuery =
                  pdfTask === 'qa'
                    ? pdfQuestion || 'main topics'
                    : pdfTask === 'key_points'
                    ? 'key points definitions formulas equations গুরুত্বপূর্ণ সূত্র সংজ্ঞা'
                    : pdfTask === 'questions'
                    ? 'practice questions problems উদাহরণ অনুশীলনী প্রশ্ন'
                    : 'summary overview chapter মূল বিষয়বস্তু সারাংশ';
                const ragContext =
                  pdfData.index.chunks.length > 0
                    ? buildRagPayloadForQuery(pdfData.index, ragQuery, 10)
                    : undefined;
                const res = await api.askPdf({
                  ragContext,
                  pageImages: pdfData.scannedPages.length > 0 ? pdfData.scannedPages : undefined,
                  task: pdfTask,
                  question: pdfQuestion,
                  language: lang,
                });
                setPdfResult(res.answer);
                setUsage(res.usage);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'PDF analysis failed.');
              } finally {
                setBusy(false);
              }
            }}
            className="btn-primary px-6 py-3 rounded-2xl text-sm cursor-pointer disabled:opacity-50"
          >
            {busy ? (lang === 'bn' ? 'বিশ্লেষণ চলছে...' : 'Processing...') : lang === 'bn' ? 'বিশ্লেষণ করুন' : 'Analyze PDF'}
          </button>
          {pdfResult && (
            <div className="app-surface-alt rounded-2xl p-5 text-sm space-y-3">
              <MathText text={pdfResult} />
              <button onClick={() => void saveAnswerToNotes(pdfResult)} className="btn-secondary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নোটে সেভ করুন' : 'Save to Notes'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* STUDIO MODE (Audio/Video Overview, Slide Deck, Mind Map, Reports, Flashcards, Chat Quiz, Infographic, Sites, Comics) */}
      {mode === 'studio' && (
        <TutorStudioPanel
          lang={lang}
          subjectLabel={SUBJECTS.find((s) => s.id === subject)?.en || 'General'}
          profile={profile}
          defaultTopic={activeProject?.name || ''}
          ragContext={
            chatRagDoc
              ? buildRagPayloadForQuery(chatRagDoc, activeProject?.name || chatRagDoc.fileName, 10)
              : undefined
          }
          history={messages.slice(-10).map((m) => ({ role: m.role, content: m.content }))}
          autoTrigger={pendingStudioTool}
          onConsumeAutoTrigger={() => setPendingStudioTool(null)}
          onStartChatQuiz={(topic) => {
            setMode('chat');
            void triggerInlineQuizInChat(topic, 5);
          }}
          onOpenFlashcards={(topic) => {
            const subjEn = SUBJECTS.find((s) => s.id === subject)?.en;
            if (onOpenFlashcardsSection) {
              onOpenFlashcardsSection(topic, subjEn !== 'General' ? subjEn : undefined);
              return;
            }
            setFcTopic(topic);
            setMode('flashcards');
          }}
          onSaveToNotes={(title, content) => {
            void saveAnswerToNotes(`**${title}**\n\n${content}`);
          }}
          onUsageUpdate={(u) => setUsage(u)}
          showToast={showToast}
        />
      )}

      {/* FLASHCARD GENERATOR */}
      {mode === 'flashcards' && (
        <div className="app-surface rounded-3xl p-6 space-y-4 max-w-3xl">
          <h2 className="text-lg font-extrabold text-primary">
            {lang === 'bn' ? 'এআই ফ্ল্যাশকার্ড জেনারেটর' : 'AI Flashcard Generator'}
          </h2>
          <textarea
            rows={3}
            value={fcTopic}
            onChange={(e) => setFcTopic(e.target.value)}
            placeholder={lang === 'bn' ? 'বিষয় বা নোট লিখুন যা থেকে ফ্ল্যাশকার্ড তৈরি হবে...' : 'Enter a topic or notes to convert into flashcards...'}
            className="app-input w-full px-4 py-3 rounded-2xl text-sm"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={50}
                value={fcCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  setFcCount(Math.min(50, Math.max(1, Math.floor(val))));
                }}
                aria-label={lang === 'bn' ? 'কার্ডের সংখ্যা (১-৫০)' : 'Number of flashcards (1-50)'}
                className="app-input w-20 px-3 py-2 rounded-2xl text-sm tabular-nums font-bold text-center"
              />
              <span className="text-[11px] font-semibold text-muted whitespace-nowrap">
                {lang === 'bn' ? 'সর্বোচ্চ ৫০টি' : 'max 50'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[5, 10, 20, 30, 50].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFcCount(preset)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold tabular-nums cursor-pointer transition-all ${
                    fcCount === preset ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <button
              disabled={!fcTopic.trim() || busy}
              onClick={async () => {
                setBusy(true); setError(null);
                try {
                  const selectedEn = SUBJECTS.find((s) => s.id === subject)?.en;
                  const res = await api.generateFlashcards({
                    topic: fcTopic,
                    subject: !selectedEn || selectedEn === 'General' ? AUTO_SUBJECT_VALUE : selectedEn,
                    count: fcCount,
                    language: lang,
                  });
                  setFcPreview(
                    res.cards.map((c) => ({
                      ...c,
                      subject:
                        c.subject && !isUncategorizedSubject(c.subject)
                          ? normalizeSubjectLabel(c.subject)
                          : detectSubjectLocally(`${fcTopic} ${c.front} ${c.back}`),
                    }))
                  );
                  setUsage(res.usage);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Flashcard generation failed.');
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-primary px-6 py-2.5 rounded-2xl text-xs cursor-pointer disabled:opacity-50"
            >
              {busy ? '...' : lang === 'bn' ? 'কার্ড তৈরি করুন' : 'Generate Cards'}
            </button>
          </div>
          {fcPreview.length > 0 && (
            <div className="space-y-3 pt-3 border-t app-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-secondary tabular-nums">
                  {lang === 'bn'
                    ? `${fcPreview.length}টি ফ্ল্যাশকার্ড তৈরি হয়েছে`
                    : `${fcPreview.length} flashcards generated`}
                </p>
                <button
                  onClick={() => void saveGeneratedFlashcards()}
                  className="btn-primary px-5 py-2 rounded-2xl text-xs cursor-pointer"
                >
                  {lang === 'bn' ? 'আমার ডেকে সংরক্ষণ করুন' : 'Save to My Flashcards'}
                </button>
              </div>
              {fcPreview.map((c, idx) => (
                <div key={idx} className="app-surface-alt rounded-2xl p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-primary">
                      {idx + 1}. <MathText text={c.front} inline />
                    </div>
                    {c.subject && (
                      <span className="text-[10px] font-bold text-muted shrink-0 uppercase tracking-wide">
                        {getDisplaySubject(c.subject, lang)}
                      </span>
                    )}
                  </div>
                  <MathText text={c.back} compact className="text-xs text-secondary" />
                </div>
              ))}
              <button
                onClick={() => void saveGeneratedFlashcards()}
                className="btn-primary px-6 py-3 rounded-2xl text-sm cursor-pointer"
              >
                {lang === 'bn' ? 'আমার ডেকে সংরক্ষণ করুন' : 'Save to My Flashcards'}
              </button>
            </div>
          )}
        </div>
      )}
          </div>
        </div>
      )}

      {/* Study Project Settings Modal */}
      {typeof document !== 'undefined' &&
        projectModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setProjectModalOpen(false)}
          >
            <div
              className="liquid-glass w-full max-w-md rounded-3xl p-5 space-y-4 max-h-[88dvh] overflow-y-auto overscroll-contain"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-primary inline-flex items-center gap-2">
                  <FolderKanban className="w-4.5 h-4.5" />
                  <span>
                    {editingProject
                      ? lang === 'bn'
                        ? 'প্রজেক্ট সেটিংস'
                        : 'Project Settings'
                      : lang === 'bn'
                      ? 'নতুন স্টাডি প্রজেক্ট'
                      : 'New Study Project'}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="glass-composer-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-muted mb-1">
                    {lang === 'bn' ? 'প্রজেক্টের নাম' : 'Project Name'}
                  </label>
                  <input
                    type="text"
                    value={projName}
                    onChange={(e) => setProjName(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: HSC পদার্থবিজ্ঞান মিশন' : 'e.g. HSC Physics Revision'}
                    className="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-muted mb-1">
                      {lang === 'bn' ? 'মূল বিষয়' : 'Subject'}
                    </label>
                    <select
                      value={projSubject}
                      onChange={(e) => setProjSubject(e.target.value)}
                      className="app-input w-full px-3 py-2.5 rounded-2xl text-xs font-semibold"
                    >
                      {SUBJECTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'bn' ? s.bn : s.en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-muted mb-1">
                      {lang === 'bn' ? 'রঙের চিহ্ন' : 'Accent'}
                    </label>
                    <div className="flex items-center gap-2 pt-1.5">
                      {PROJECT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setProjColor(c)}
                          className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                            projColor === c ? 'scale-125 ring-2 ring-offset-2 ring-primary' : 'opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={c}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted mb-1">
                    {lang === 'bn' ? 'বিশেষ নির্দেশনা (AI কীভাবে পড়াবে)' : 'Custom Instructions'}
                  </label>
                  <textarea
                    rows={3}
                    value={projInstructions}
                    onChange={(e) => setProjInstructions(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: প্রতিটি উত্তর বোর্ড পরীক্ষার সৃজনশীল ধাঁচে এবং সহজ বাংলায় দেবে...'
                        : 'e.g. Always teach with Bangladeshi examples and highlight board MCQ traps...'
                    }
                    className="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted mb-1">
                    {lang === 'bn' ? 'রেফারেন্স নোট / সিলেবাস অংশ' : 'Project Reference Notes'}
                  </label>
                  <textarea
                    rows={3}
                    value={projRefNote}
                    onChange={(e) => setProjRefNote(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'অধ্যায়ের গুরুত্বপূর্ণ সূত্র বা নোট এখানে লিখে রাখতে পারেন...'
                        : 'Paste syllabus points, key formulas, or context notes for this project...'
                    }
                    className="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="btn-secondary px-4 py-2 rounded-2xl text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void saveProject()}
                  className="btn-primary px-5 py-2 rounded-2xl text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Project'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Connected Apps & Skills Manager Modal */}
      {typeof document !== 'undefined' &&
        skillsModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setSkillsModalOpen(false)}
          >
            <div
              className="liquid-glass w-full max-w-md rounded-3xl p-5 space-y-4 max-h-[86dvh] overflow-y-auto overscroll-contain"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-primary inline-flex items-center gap-2">
                    <AppWindow className="w-4.5 h-4.5" />
                    <span>{lang === 'bn' ? 'অ্যাপ স্কিলস ও ডাটা সংযোগ' : 'Connected Apps & Skills'}</span>
                  </h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    {lang === 'bn'
                      ? 'এআই টিউটর কোন কোন অংশের তথ্য দেখে আপনাকে উত্তর দেবে তা ঠিক করুন।'
                      : 'Choose which study modules feed live context into your AI answers.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSkillsModalOpen(false)}
                  className="glass-composer-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {STUDY_SKILLS_CATALOG.map((sk) => {
                  const isOn = connectedSkills.includes(sk.id);
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() =>
                        setConnectedSkills((prev) =>
                          prev.includes(sk.id) ? prev.filter((id) => id !== sk.id) : [...prev, sk.id]
                        )
                      }
                      className={`w-full p-3 rounded-2xl text-left flex items-start justify-between gap-3 border transition-colors cursor-pointer ${
                        isOn ? 'app-surface-alt border-primary/40' : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-primary">
                          {lang === 'bn' ? sk.labelBn : sk.labelEn}
                        </p>
                        <p className="text-[11px] text-muted mt-0.5">
                          {lang === 'bn' ? sk.descBn : sk.descEn}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 ${
                          isOn ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {isOn ? (lang === 'bn' ? 'যুক্ত' : 'ON') : lang === 'bn' ? 'বন্ধ' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSkillsModalOpen(false)}
                  className="btn-primary px-5 py-2 rounded-2xl text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Fullscreen Educational Image Lightbox */}
      {typeof document !== 'undefined' &&
        lightboxImage &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onClick={() => setLightboxImage(null)}
          >
            <div
              className="liquid-glass max-w-2xl w-full rounded-3xl overflow-hidden border app-border"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-3.5 flex items-center justify-between gap-2 ai-hairline-b">
                <span className="text-xs font-bold text-primary truncate">{lightboxImage.title}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {isSafeHttpUrl(lightboxImage.sourceUrl) && (
                    <a
                      href={lightboxImage.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <span>{lightboxImage.sourceName}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxImage(null)}
                    className="glass-composer-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-3 flex items-center justify-center max-h-[75dvh] bg-black/20">
                <img
                  src={lightboxImage.url || lightboxImage.thumbUrl}
                  alt={lightboxImage.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[70dvh] w-auto object-contain rounded-2xl"
                />
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Persistent Memory, Reply Length & Custom Persona Modal */}
      {typeof document !== 'undefined' &&
        memoryModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[94] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setMemoryModalOpen(false)}
          >
            <div
              className="glass-modal w-full max-w-lg rounded-[2rem] p-6 space-y-5 max-h-[88dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl btn-primary flex items-center justify-center shrink-0">
                    <Brain className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-primary">
                      {lang === 'bn' ? 'AI মেমোরি ও কাস্টমাইজেশন' : 'AI Memory & Customization'}
                    </h3>
                    <p className="text-[11px] text-muted">
                      {lang === 'bn' ? 'উত্তরের দৈর্ঘ্য, স্থায়ী স্মৃতি ও ব্যক্তিগত নির্দেশনা' : 'Control reply length, persistent memory & style'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMemoryModalOpen(false)}
                  className="glass-composer-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Reply Length Mode */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-primary">
                  {lang === 'bn' ? 'উত্তরের দৈর্ঘ্য (কখনই মাঝপথে কাটবে না)' : 'Reply Length Mode (Never Cuts Off)'}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {([
                    { id: 'auto', bn: 'অটো', en: 'Auto' },
                    { id: 'concise', bn: 'সংক্ষিপ্ত', en: 'Short' },
                    { id: 'balanced', bn: 'মাঝারি', en: 'Medium' },
                    { id: 'detailed', bn: 'বিস্তারিত', en: 'Detailed' },
                    { id: 'unlimited', bn: 'আনলিমিটেড', en: 'Unlimited' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReplyLength(opt.id)}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all ${
                        replyLength === opt.id ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {lang === 'bn' ? opt.bn : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Persistent Memory List */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-primary">
                  {lang === 'bn' ? 'স্থায়ী মেমোরি (AI সব চ্যাটে মনে রাখবে)' : 'Persistent Memory (Recalled Across Chats)'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={memoryDraft}
                    onChange={(e) => setMemoryDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && memoryDraft.trim()) {
                        setMemoryItems((prev) => [memoryDraft.trim().slice(0, 260), ...prev].slice(0, 20));
                        setMemoryDraft('');
                      }
                    }}
                    placeholder={lang === 'bn' ? 'যেমন: আমি HSC ২৬ বিজ্ঞান, জৈব রসায়নে দুর্বল...' : 'e.g. HSC 26 Science, weak in Organic Chemistry...'}
                    className="app-input flex-1 px-3.5 py-2 rounded-xl text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!memoryDraft.trim()) return;
                      setMemoryItems((prev) => [memoryDraft.trim().slice(0, 260), ...prev].slice(0, 20));
                      setMemoryDraft('');
                    }}
                    className="btn-primary px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {memoryItems.length === 0 ? (
                  <p className="text-[11px] text-muted py-1">
                    {lang === 'bn' ? 'কোনো মেমোরি যোগ করা হয়নি।' : 'No saved memories yet.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {memoryItems.map((item, idx) => (
                      <div key={idx} className="app-surface-alt rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs text-primary">
                        <span className="min-w-0 break-words">{item}</span>
                        <button
                          type="button"
                          onClick={() => setMemoryItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-muted hover:text-red-500 cursor-pointer shrink-0"
                          aria-label="Delete memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Tutor Style / Remote Prompt */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-primary">
                  {lang === 'bn' ? 'কাস্টম শিক্ষাদান নির্দেশনা (ঐচ্ছিক)' : 'Custom Teaching Style (Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={customPersona}
                  onChange={(e) => setCustomPersona(e.target.value.slice(0, 800))}
                  placeholder={lang === 'bn' ? 'যেমন: সবসময় সহজ বাংলায়, হাজারী-নাগ ও ইসহাক স্যারের রেফারেন্স ও ফ্লোচার্টসহ বোঝাবে...' : 'e.g. Always explain with step-by-step proofs, flowcharts, and board exam tips...'}
                  className="app-input w-full px-3.5 py-2.5 rounded-xl text-xs resize-none"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setMemoryModalOpen(false)}
                  className="btn-primary px-5 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save & Close'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
