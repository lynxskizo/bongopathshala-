import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  BookmarkPlus,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  Globe,
  Headphones,
  Layers,
  ListChecks,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Network,
  Pause,
  Play,
  Presentation,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  StudioArtifactPayload,
  StudioArtifactType,
  StudioMindMapNode,
  StudioToolId,
  UserProfile,
} from '../../types';
import { api, AIUsageInfo } from '../../services/api';
import { buildStudentContext } from '../../utils/studentContext';
import { formatNum } from '../../localization/translations';
import { MathText } from '../../components/MathText';
import type { RagQueryContextPayload } from '../../utils/clientRag';
import { StudioComicArt, exportComicStripPng } from './StudioComicArt';
import { StudioVideoPlayer } from './StudioVideoPlayer';
import { StudioLiveViva } from './StudioLiveViva';
import { sharedStudioVoicePlayer } from '../../utils/liveAudioPlayer';

interface SavedStudioEntry {
  id: string;
  topic: string;
  subject: string;
  createdAt: string;
  artifact: StudioArtifactPayload;
}

interface TutorStudioPanelProps {
  lang: 'bn' | 'en';
  subjectLabel: string;
  profile: UserProfile | null;
  defaultTopic?: string;
  ragContext?: RagQueryContextPayload;
  history?: { role: 'user' | 'assistant'; content: string }[];
  autoTrigger?: { tool: StudioToolId; topic?: string; nonce: number } | null;
  onConsumeAutoTrigger?: () => void;
  onStartChatQuiz: (topic: string) => void;
  onOpenFlashcards: (topic: string) => void;
  onSaveToNotes: (title: string, content: string) => void;
  onUsageUpdate?: (usage: AIUsageInfo) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const STUDIO_LIBRARY_KEY_PREFIX = 'bp_studio_library_v2_';
const STUDIO_EMOTIONS = [
  { id: 'podcast_host', bn: 'পডকাস্ট', en: 'Podcast' },
  { id: 'warm_mentor', bn: 'উষ্ণ শিক্ষক', en: 'Warm' },
  { id: 'cheerful', bn: 'প্রাণবন্ত', en: 'Cheerful' },
  { id: 'energetic', bn: 'উদ্দীপ্ত', en: 'Energetic' },
  { id: 'storyteller', bn: 'গল্পকার', en: 'Storyteller' },
  { id: 'calm', bn: 'শান্ত', en: 'Calm' },
  { id: 'serious', bn: 'পরীক্ষা কোচ', en: 'Exam Coach' },
] as const;

type SlideThemeId = 'aurora' | 'emerald' | 'royal' | 'sunset' | 'ocean' | 'paper';

const SLIDE_THEMES: Array<{
  id: SlideThemeId;
  bn: string;
  en: string;
  bg: string;
  glow: string;
  accent: string;
  text: string;
  subText: string;
  noteBg: string;
  border: string;
  swatch: string;
  isLight?: boolean;
}> = [
  {
    id: 'aurora',
    bn: 'অরোরা',
    en: 'Aurora',
    bg: 'linear-gradient(145deg, #0f172a 0%, #1e1b4b 55%, #0c192c 100%)',
    glow: 'radial-gradient(circle at 88% 12%, rgba(56,189,248,0.28), transparent 52%)',
    accent: '#38bdf8',
    text: '#f8fafc',
    subText: '#cbd5e1',
    noteBg: 'rgba(15, 23, 42, 0.58)',
    border: 'rgba(148, 163, 184, 0.25)',
    swatch: 'linear-gradient(135deg, #38bdf8, #4f46e5)',
  },
  {
    id: 'emerald',
    bn: 'বোটানিক্যাল',
    en: 'Emerald',
    bg: 'linear-gradient(145deg, #052e2b 0%, #064e3b 55%, #0b1f1d 100%)',
    glow: 'radial-gradient(circle at 86% 14%, rgba(52,211,153,0.3), transparent 52%)',
    accent: '#34d399',
    text: '#ecfdf5',
    subText: '#a7f3d0',
    noteBg: 'rgba(6, 40, 34, 0.62)',
    border: 'rgba(52, 211, 153, 0.28)',
    swatch: 'linear-gradient(135deg, #34d399, #0d9488)',
  },
  {
    id: 'royal',
    bn: 'রয়েল',
    en: 'Royal',
    bg: 'linear-gradient(145deg, #1b102f 0%, #2e1065 55%, #120b24 100%)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(192,132,252,0.3), transparent 52%)',
    accent: '#c084fc',
    text: '#faf5ff',
    subText: '#ddd6fe',
    noteBg: 'rgba(24, 12, 46, 0.62)',
    border: 'rgba(192, 132, 252, 0.28)',
    swatch: 'linear-gradient(135deg, #c084fc, #7c3aed)',
  },
  {
    id: 'sunset',
    bn: 'সানসেট',
    en: 'Sunset',
    bg: 'linear-gradient(145deg, #27150f 0%, #451a03 55%, #1c1012 100%)',
    glow: 'radial-gradient(circle at 88% 12%, rgba(251,191,36,0.28), transparent 52%)',
    accent: '#fbbf24',
    text: '#fffbeb',
    subText: '#fde68a',
    noteBg: 'rgba(35, 16, 8, 0.62)',
    border: 'rgba(251, 191, 36, 0.28)',
    swatch: 'linear-gradient(135deg, #fbbf24, #ea580c)',
  },
  {
    id: 'ocean',
    bn: 'ওশেন',
    en: 'Ocean',
    bg: 'linear-gradient(145deg, #082f49 0%, #0c4a6e 55%, #07192b 100%)',
    glow: 'radial-gradient(circle at 88% 14%, rgba(56,189,248,0.3), transparent 52%)',
    accent: '#7dd3fc',
    text: '#f0f9ff',
    subText: '#bae6fd',
    noteBg: 'rgba(7, 32, 54, 0.62)',
    border: 'rgba(125, 211, 252, 0.28)',
    swatch: 'linear-gradient(135deg, #0ea5e9, #1d4ed8)',
  },
  {
    id: 'paper',
    bn: 'পেপার',
    en: 'Paper',
    bg: 'linear-gradient(145deg, #fffdf9 0%, #f8f5ef 65%, #f1ede4 100%)',
    glow: 'radial-gradient(circle at 90% 10%, rgba(37,99,235,0.12), transparent 52%)',
    accent: '#2563eb',
    text: '#0f172a',
    subText: '#334155',
    noteBg: 'rgba(37, 99, 235, 0.06)',
    border: 'rgba(15, 23, 42, 0.14)',
    swatch: 'linear-gradient(135deg, #ffffff, #dbeafe)',
    isLight: true,
  },
];

const STUDIO_ITEMS: Array<{
  id: StudioToolId;
  bn: string;
  en: string;
  descBn: string;
  descEn: string;
  icon: React.ElementType;
  accent: string;
  badgeBn?: string;
  badgeEn?: string;
}> = [
  {
    id: 'audio_overview',
    bn: 'অডিও ওভারভিউ',
    en: 'Audio Overview',
    descBn: 'বাস্তব মানবিক কণ্ঠে দুই উপস্থাপকের পডকাস্ট',
    descEn: 'Real human dual-host study podcast',
    icon: Headphones,
    accent: '#2563eb',
    badgeBn: 'HD ভয়েস',
    badgeEn: 'HD Voice',
  },
  {
    id: 'slide_deck',
    bn: 'স্লাইড ডেক',
    en: 'Slide Deck',
    descBn: 'ভিজ্যুয়াল প্রেজেন্টেশন ও মানবিক স্পিকার নোট',
    descEn: 'Visual slides with narrated notes',
    icon: Presentation,
    accent: '#d97706',
  },
  {
    id: 'video_overview',
    bn: 'ভিডিও ওভারভিউ',
    en: 'Video Overview',
    descBn: 'অ্যানিমেটেড দৃশ্য ও ইমোশনাল ভয়েস ব্যাখ্যা',
    descEn: 'Narrated visual storyboard player',
    icon: Film,
    accent: '#059669',
    badgeBn: 'HD ভয়েস',
    badgeEn: 'HD Voice',
  },
  {
    id: 'mind_map',
    bn: 'মাইন্ড ম্যাপ',
    en: 'Mind Map',
    descBn: 'ক্লিকযোগ্য কনসেপ্ট ট্রি ও শাখা',
    descEn: 'Interactive clickable concept tree',
    icon: Network,
    accent: '#7c3aed',
  },
  {
    id: 'cheat_sheet',
    bn: 'ফর্মুলা চিট শিট',
    en: 'Cheat Sheet',
    descBn: 'এক পাতায় সব সূত্র, ট্র্যাপ ও মনে রাখার ট্রিক',
    descEn: 'Formulas, exam traps & mnemonics',
    icon: Calculator,
    accent: '#0ea5e9',
    badgeBn: 'নতুন',
    badgeEn: 'New',
  },
  {
    id: 'viva_coach',
    bn: 'ভাইভা কোচ',
    en: 'Viva Coach',
    descBn: 'বোর্ড স্যারের লাইভ মৌখিক পরীক্ষা, আচরণ ও উত্তর যাচাই',
    descEn: 'Strict Board Sir live oral exam & conduct scoring',
    icon: Mic,
    accent: '#e11d48',
    badgeBn: 'লাইভ স্যার',
    badgeEn: 'Live Sir',
  },
  {
    id: 'report',
    bn: 'রিপোর্ট ও গাইড',
    en: 'Reports',
    descBn: 'পরীক্ষা উপযোগী পূর্ণাঙ্গ ব্রিফিং ও ভয়েস রিড',
    descEn: 'Exam briefing report with audio read',
    icon: FileText,
    accent: '#0284c7',
  },
  {
    id: 'flashcards',
    bn: 'ফ্ল্যাশকার্ডস (০-৫০)',
    en: 'Flashcards (0-50)',
    descBn: 'মূল ফ্ল্যাশকার্ড ডেকে এআই ও পিডিএফ কার্ড সেভ',
    descEn: 'Unified AI & PDF card deck',
    icon: Layers,
    accent: '#ec4899',
  },
  {
    id: 'infographic',
    bn: 'ইনফোগ্রাফিক',
    en: 'Infographic',
    descBn: 'ভিজ্যুয়াল পরিসংখ্যান ও PNG ডাউনলোড',
    descEn: 'Visual summary card with PNG export',
    icon: BarChart3,
    accent: '#ea580c',
  },
  {
    id: 'sites',
    bn: 'স্টাডি সাইট',
    en: 'Sites',
    descBn: 'ইন্টার‍্যাক্টিভ HTML লার্নিং মিনি-সাইট',
    descEn: 'Interactive mini study web page',
    icon: Globe,
    accent: '#0891b2',
  },
  {
    id: 'comics',
    bn: 'কমিক্স গল্প',
    en: 'Comics',
    descBn: 'মজার কার্টুন স্টোরিবোর্ডে পড়া শিখুন',
    descEn: 'Illustrated 4-panel study comic',
    icon: BookOpen,
    accent: '#9333ea',
  },
];

const STUDIO_QUICK_TOPICS: Array<{ bn: string; en: string }> = [
  { bn: 'নিউটনের গতিসূত্র', en: 'Newton Laws' },
  { bn: 'পর্যায় সারণি', en: 'Periodic Table' },
  { bn: 'সালোকসংশ্লেষণ', en: 'Photosynthesis' },
  { bn: 'দ্বিঘাত সমীকরণ', en: 'Quadratic Equations' },
  { bn: 'তাপগতিবিদ্যা', en: 'Thermodynamics' },
  { bn: 'লজিক গেট', en: 'Logic Gates' },
];

function base64ToBlobUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function loadLibrary(uid?: string): SavedStudioEntry[] {
  try {
    const raw = localStorage.getItem(`${STUDIO_LIBRARY_KEY_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
  } catch {
    return [];
  }
}

function saveLibrary(uid: string | undefined, items: SavedStudioEntry[]) {
  try {
    localStorage.setItem(`${STUDIO_LIBRARY_KEY_PREFIX}${uid || 'guest'}`, JSON.stringify(items.slice(0, 24)));
  } catch {
    // ignore storage quota
  }
}

const MindMapBranch: React.FC<{
  node: StudioMindMapNode;
  depth?: number;
  forceExpand?: boolean | null;
  filterQuery?: string;
}> = ({ node, depth = 0, forceExpand = null, filterQuery = '' }) => {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isOpen = forceExpand !== null ? forceExpand : expanded;
  const q = filterQuery.trim().toLowerCase();
  const isMatch = q
    ? node.label.toLowerCase().includes(q) || (node.summary || '').toLowerCase().includes(q)
    : false;

  return (
    <div className={depth > 0 ? 'pl-4 sm:pl-5 border-l-2 border-[var(--border-strong)] ml-2.5 mt-2' : ''}>
      <button
        type="button"
        onClick={() => hasChildren && setExpanded((v) => !v)}
        className={`w-full text-left rounded-2xl px-3.5 py-2.5 transition-all cursor-pointer flex items-start justify-between gap-2 ${
          depth === 0
            ? 'btn-primary'
            : isMatch
            ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'app-surface-alt border app-border hover:border-[var(--accent)]'
        }`}
      >
        <div className="min-w-0 studio-prose">
          <p className={`text-xs sm:text-sm font-extrabold ${depth === 0 ? '' : 'text-primary'}`}>
            <MathText text={node.label} inline />
          </p>
          {node.summary && (
            <p className={`text-[11px] mt-0.5 leading-snug ${depth === 0 ? 'opacity-90' : 'text-secondary'}`}>
              <MathText text={node.summary} inline />
            </p>
          )}
        </div>
        {hasChildren && (
          <ChevronDown
            className={`w-4 h-4 shrink-0 mt-0.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        )}
      </button>
      {isOpen &&
        hasChildren &&
        node.children!.map((child, idx) => (
          <MindMapBranch
            key={idx}
            node={child}
            depth={depth + 1}
            forceExpand={forceExpand}
            filterQuery={filterQuery}
          />
        ))}
    </div>
  );
};

function flattenMindMapMd(node: StudioMindMapNode, depth = 0): string {
  const indent = '  '.repeat(depth);
  const line = `${indent}- **${node.label}**${node.summary ? `: ${node.summary}` : ''}`;
  const kids = (node.children || []).map((c) => flattenMindMapMd(c, depth + 1)).join('\n');
  return kids ? `${line}\n${kids}` : line;
}

export const TutorStudioPanel: React.FC<TutorStudioPanelProps> = ({
  lang,
  subjectLabel,
  profile,
  defaultTopic = '',
  ragContext,
  history,
  autoTrigger,
  onConsumeAutoTrigger,
  onStartChatQuiz,
  onOpenFlashcards,
  onSaveToNotes,
  onUsageUpdate,
  showToast,
}) => {
  const [topic, setTopic] = useState('');
  const [selectedTool, setSelectedTool] = useState<StudioToolId | null>(null);
  const [depth, setDepth] = useState<'quick' | 'standard' | 'deep' | 'mega'>('deep');
  const [emotion, setEmotion] = useState<string>('podcast_host');
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [busyTool, setBusyTool] = useState<StudioArtifactType | null>(null);
  const [artifact, setArtifact] = useState<StudioArtifactPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [library, setLibrary] = useState<SavedStudioEntry[]>(() => loadLibrary(profile?.uid));
  const [showLibrary, setShowLibrary] = useState(false);
  const topicInputRef = useRef<HTMLInputElement | null>(null);

  // Real human audio engine refs & states (ZERO robotic speechSynthesis!)
  const genAbortRef = useRef<AbortController | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const audioInflightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const audioSeqRef = useRef(0);
  const audioCancelRef = useRef(false);
  const slideTimerRef = useRef<number | null>(null);
  const comicTimerRef = useRef<number | null>(null);

  const [audioLoading, setAudioLoading] = useState(false);
  const [audioPlayingIdx, setAudioPlayingIdx] = useState<number | null>(null);
  const [fullPodcastUrl, setFullPodcastUrl] = useState<string | null>(null);
  const [fullPodcastPlaying, setFullPodcastPlaying] = useState(false);
  const [podcastTime, setPodcastTime] = useState(0);
  const [podcastDuration, setPodcastDuration] = useState(0);
  const [speakingTag, setSpeakingTag] = useState<string | null>(null);

  // Slide Deck state
  const [slideIdx, setSlideIdx] = useState(0);
  const [slideAutoPlay, setSlideAutoPlay] = useState(false);
  const [slideTheme, setSlideTheme] = useState<SlideThemeId>('aurora');

  // Mind Map state
  const [mindMapQuery, setMindMapQuery] = useState('');
  const [mindMapForceExpand, setMindMapForceExpand] = useState<boolean | null>(null);

  // Infographic theme
  const [infoTheme, setInfoTheme] = useState<'midnight' | 'ocean' | 'warm'>('midnight');

  // Interactive Site expand
  const [siteExpanded, setSiteExpanded] = useState(false);

  // Comic Reader state
  const [comicMode, setComicMode] = useState<'grid' | 'reader'>('grid');
  const [comicIdx, setComicIdx] = useState(0);
  const [comicPlaying, setComicPlaying] = useState(false);
  const [extendingBatch, setExtendingBatch] = useState(false);

  // Viva Coach state (defaults to real-life Live Viva room!)
  const [vivaTab, setVivaTab] = useState<'live' | 'practice'>('live');
  const [vivaIdx, setVivaIdx] = useState(0);
  const [vivaAnswer, setVivaAnswer] = useState('');
  const [vivaGrading, setVivaGrading] = useState(false);
  const [vivaResult, setVivaResult] = useState<{
    score: number;
    verdict: 'excellent' | 'good' | 'needs_work';
    feedback: string;
    improvedAnswer: string;
    tip: string;
  } | null>(null);
  const [showVivaIdeal, setShowVivaIdeal] = useState(false);

  useEffect(() => {
    setLibrary(loadLibrary(profile?.uid));
  }, [profile?.uid]);

  const stopAllAudio = () => {
    audioCancelRef.current = true;
    audioSeqRef.current += 1;
    sharedStudioVoicePlayer.stop();
    audioAbortRef.current?.abort();
    audioAbortRef.current = null;
    if (slideTimerRef.current) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (comicTimerRef.current) {
      window.clearTimeout(comicTimerRef.current);
      comicTimerRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.onended = null;
      audioElRef.current.ontimeupdate = null;
      audioElRef.current.onerror = null;
      audioElRef.current = null;
    }
    setAudioLoading(false);
    setAudioPlayingIdx(null);
    setFullPodcastPlaying(false);
    setSlideAutoPlay(false);
    setComicPlaying(false);
    setSpeakingTag(null);
  };

  useEffect(() => {
    const cacheMap = audioUrlCacheRef.current;
    return () => {
      genAbortRef.current?.abort();
      stopAllAudio();
      cacheMap.forEach((url) => URL.revokeObjectURL(url));
      cacheMap.clear();
    };
  }, []);

  useEffect(() => {
    sharedStudioVoicePlayer.setPlaybackRate(playbackRate);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const getSlideVoiceText = (slide: { title: string; bullets: string[]; speakerNote?: string }): string => {
    const note = (slide.speakerNote || '').trim();
    if (note.length >= 16) return note.slice(0, 480);
    return `${slide.title}. ${slide.bullets.slice(0, 3).join('. ')}`.slice(0, 420);
  };

  // Deduplicated, non-aborting persistent TTS cache so prefetch & Play share the exact same promise (0ms gap!)
  const fetchHumanAudioUrl = (
    text: string,
    voice: 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr',
    emo: string,
    signal?: AbortSignal
  ): Promise<string | null> => {
    const clean = text
      .replace(/\*\*/g, '')
      .replace(/\$+/g, '')
      .replace(/[`#]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);
    if (!clean) return Promise.resolve(null);
    const key = `${voice}|${emo}|${lang}|${clean.slice(0, 320)}`;
    const cached = audioUrlCacheRef.current.get(key);
    if (cached) return Promise.resolve(cached);

    const existing = audioInflightRef.current.get(key);
    if (existing) {
      return existing.then((url) => (signal?.aborted ? null : url));
    }

    const reqPromise = api
      .synthesizeSpeech({
        text: clean,
        voice,
        emotion: emo,
        language: /[\u0980-\u09FF]/.test(clean) ? 'bn-BD' : 'en-US',
      })
      .then((res) => {
        if (!res.audioBase64) return null;
        const url = base64ToBlobUrl(res.audioBase64, res.mimeType || 'audio/wav');
        audioUrlCacheRef.current.set(key, url);
        return url;
      })
      .catch(() => null)
      .finally(() => {
        audioInflightRef.current.delete(key);
      });

    audioInflightRef.current.set(key, reqPromise);
    return reqPromise.then((url) => (signal?.aborted ? null : url));
  };

  // Play a single real-human streaming voice clip (~0.85s start, 0ms cached replay!)
  const playSingleHumanClip = async (
    text: string,
    tag: string,
    voice: 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Kore',
    emo: string = emotion
  ) => {
    if (speakingTag === tag) {
      stopAllAudio();
      return;
    }
    stopAllAudio();
    const seq = ++audioSeqRef.current;
    audioCancelRef.current = false;
    setAudioLoading(true);
    setSpeakingTag(tag);

    await sharedStudioVoicePlayer.play({
      text,
      voice,
      emotion: emo,
      language: /[\u0980-\u09FF]/.test(text) ? 'bn-BD' : 'en-US',
      playbackRate,
      onAudioStart: () => {
        if (seq === audioSeqRef.current) setAudioLoading(false);
      },
      onEnd: () => {
        if (seq === audioSeqRef.current) {
          setAudioLoading(false);
          setSpeakingTag(null);
        }
      },
      onError: () => {
        if (seq === audioSeqRef.current) {
          setAudioLoading(false);
          setSpeakingTag(null);
          showToast(lang === 'bn' ? 'ভয়েস চালু করতে সাময়িক সমস্যা হয়েছে, আবার ট্যাপ করুন।' : 'Voice temporarily busy, tap again.', 'error');
        }
      },
    });
  };

  // Start dual-host podcast INSTANTLY via live progressive streaming (Sakib = Puck, Riya = Kore, ~0.85s start!)
  const playFullPodcast = async () => {
    if (!artifact?.audioDialogue?.length) return;
    await playAudioScriptFrom(0);
  };

  // Dual-host real-human streaming podcast playback
  const playAudioScriptFrom = async (startIndex: number) => {
    const lines = artifact?.audioDialogue || [];
    if (!lines.length) return;
    stopAllAudio();
    const seq = ++audioSeqRef.current;
    audioCancelRef.current = false;

    const episodeSeed = (artifact?.title || '').length;
    const maleVoices: Array<'Puck' | 'Charon' | 'Fenrir'> = ['Puck', 'Charon', 'Fenrir'];
    const femaleVoices: Array<'Kore' | 'Zephyr'> = ['Kore', 'Zephyr'];
    const hostAVoice = maleVoices[episodeSeed % maleVoices.length];
    const hostBVoice = femaleVoices[episodeSeed % femaleVoices.length];
    const getLineVoice = (speaker: 'Host A' | 'Host B'): 'Puck' | 'Charon' | 'Fenrir' | 'Kore' | 'Zephyr' =>
      speaker === 'Host B' ? hostBVoice : hostAVoice;
    const getLineEmo = (line: { speaker: 'Host A' | 'Host B'; emotion?: string }) =>
      line.emotion || (line.speaker === 'Host B' ? 'cheerful' : 'podcast_host');

    const playAt = (idx: number) => {
      if (seq !== audioSeqRef.current || audioCancelRef.current || idx >= lines.length) {
        if (seq === audioSeqRef.current) {
          setAudioPlayingIdx(null);
          setAudioLoading(false);
        }
        return;
      }

      const line = lines[idx];
      setAudioLoading(true);

      void sharedStudioVoicePlayer.play({
        text: line.text,
        voice: getLineVoice(line.speaker),
        emotion: getLineEmo(line),
        language: /[\u0980-\u09FF]/.test(line.text) ? 'bn-BD' : 'en-US',
        playbackRate,
        onAudioStart: () => {
          if (seq !== audioSeqRef.current) return;
          setAudioLoading(false);
          setAudioPlayingIdx(idx);
        },
        onEnd: () => {
          if (seq === audioSeqRef.current && !audioCancelRef.current) {
            playAt(idx + 1);
          }
        },
        onError: () => {
          if (seq === audioSeqRef.current && !audioCancelRef.current) {
            playAt(idx + 1);
          }
        },
      });
    };

    playAt(startIndex);
  };

  // Comic Reader Auto-Play: panel flips on EXACT onAudioStart (~0.85s real human voice!)
  const playComicAutoFrom = async (startIdx: number) => {
    const panels = artifact?.comicPanels || [];
    if (!panels.length) return;
    stopAllAudio();
    const seq = ++audioSeqRef.current;
    audioCancelRef.current = false;
    setComicMode('reader');
    setComicPlaying(true);

    const run = (idx: number) => {
      if (seq !== audioSeqRef.current || audioCancelRef.current || idx >= panels.length) {
        if (seq === audioSeqRef.current) {
          setComicPlaying(false);
          setAudioLoading(false);
          setSpeakingTag(null);
        }
        return;
      }

      const cur = panels[idx];
      setAudioLoading(true);

      const advance = () => {
        if (seq === audioSeqRef.current && !audioCancelRef.current) {
          run(idx + 1);
        }
      };

      const pickComicVoice = (speaker: string): 'Puck' | 'Charon' | 'Fenrir' | 'Kore' | 'Zephyr' => {
        const s = speaker || '';
        if (/হাকিম|করিম|hakim|karim|sir|স্যার|prof|প্রফেসর/i.test(s)) return 'Charon';
        if (/সাকিব|রাফিক|আরিফ|তারেক|জারিফ|sakib|rafiq|arif|tarek|zarif/i.test(s)) return 'Puck';
        if (/মেহেদী|নাফিস|mehedi|nafis/i.test(s)) return 'Fenrir';
        if (/নাদিয়া|তাসফিয়া|আনিকা|সামিরা|মিম|nadia|tasfia|anika|samira|mim/i.test(s)) return 'Zephyr';
        return 'Kore';
      };

      void sharedStudioVoicePlayer.play({
        text: cur.dialogue,
        voice: pickComicVoice(cur.speaker),
        emotion: 'storyteller',
        language: /[\u0980-\u09FF]/.test(cur.dialogue) ? 'bn-BD' : 'en-US',
        playbackRate,
        onAudioStart: () => {
          if (seq !== audioSeqRef.current) return;
          setAudioLoading(false);
          setComicIdx(idx);
          setSpeakingTag(`comic-${idx}`);
        },
        onEnd: advance,
        onError: () => {
          if (seq !== audioSeqRef.current) return;
          setAudioLoading(false);
          setComicIdx(idx);
          comicTimerRef.current = window.setTimeout(advance, 4200);
        },
      });
    };

    run(startIdx);
  };

  // Slide Deck Auto-Play: slide flips on EXACT onAudioStart (~0.85s real human teacher voice!)
  const playSlideAutoFrom = async (startIdx: number) => {
    const slides = artifact?.slides || [];
    if (!slides.length) return;
    stopAllAudio();
    const seq = ++audioSeqRef.current;
    audioCancelRef.current = false;
    setSlideAutoPlay(true);

    const run = (idx: number) => {
      if (seq !== audioSeqRef.current || audioCancelRef.current || idx >= slides.length) {
        if (seq === audioSeqRef.current) {
          setSlideAutoPlay(false);
          setAudioLoading(false);
          setSpeakingTag(null);
        }
        return;
      }

      const cur = slides[idx];
      const text = getSlideVoiceText(cur);
      setAudioLoading(true);

      const advance = () => {
        if (seq === audioSeqRef.current && !audioCancelRef.current) {
          run(idx + 1);
        }
      };

      void sharedStudioVoicePlayer.play({
        text,
        voice: 'Puck',
        emotion,
        language: /[\u0980-\u09FF]/.test(text) ? 'bn-BD' : 'en-US',
        playbackRate,
        onAudioStart: () => {
          if (seq !== audioSeqRef.current) return;
          setAudioLoading(false);
          setSlideIdx(idx);
          setSpeakingTag(`slide-${idx}`);
        },
        onEnd: advance,
        onError: () => {
          if (seq !== audioSeqRef.current) return;
          setAudioLoading(false);
          setSlideIdx(idx);
          slideTimerRef.current = window.setTimeout(advance, 4800);
        },
      });
    };

    run(startIdx);
  };

  const launchTool = async (tool: StudioToolId, overrideTopic?: string) => {
    const resolvedTopic = (overrideTopic ?? topic).trim();
    if (!resolvedTopic) {
      stopAllAudio();
      setSelectedTool(tool);
      setError(
        lang === 'bn'
          ? 'আগে একটি টপিক লিখুন অথবা নিচের সাজেশন থেকে বেছে নিন।'
          : 'Please enter a topic first or choose a suggestion below.'
      );
      window.setTimeout(() => topicInputRef.current?.focus(), 60);
      return;
    }

    if (tool === 'quiz') {
      setError(null);
      onStartChatQuiz(resolvedTopic);
      return;
    }
    if (tool === 'flashcards') {
      setError(null);
      onOpenFlashcards(resolvedTopic);
      return;
    }

    const mappedType: StudioArtifactType = tool === 'sites' ? 'site' : tool === 'comics' ? 'comic' : tool;
    stopAllAudio();
    genAbortRef.current?.abort();
    const ac = new AbortController();
    genAbortRef.current = ac;

    setError(null);
    setBusyTool(mappedType);
    setFullPodcastUrl(null);
    setPodcastTime(0);
    setPodcastDuration(0);
    setSlideIdx(0);
    setSlideAutoPlay(false);
    setComicIdx(0);
    setComicPlaying(false);
    setMindMapQuery('');
    setMindMapForceExpand(null);
    setVivaIdx(0);
    setVivaAnswer('');
    setVivaResult(null);
    setShowVivaIdeal(false);

    try {
      const sCtx = buildStudentContext(profile);
      const res = await api.generateStudioArtifact(
        {
          artifactType: mappedType,
          topic: resolvedTopic,
          subject: subjectLabel,
          language: lang,
          depth,
          classLevel: sCtx.classLevel,
          group: sCtx.group,
          board: sCtx.board,
          targetExam: sCtx.targetExam,
          ragContext,
          history,
        },
        ac.signal
      );
      if (ac.signal.aborted) return;
      setArtifact(res.artifact);
      if (res.usage) onUsageUpdate?.(res.usage);

      // Save to persistent Studio Library for instant 0ms reopen later
      const entry: SavedStudioEntry = {
        id: `${mappedType}-${Date.now()}`,
        topic: resolvedTopic,
        subject: subjectLabel,
        createdAt: new Date().toISOString(),
        artifact: res.artifact,
      };
      const nextLib = [entry, ...library.filter((x) => !(x.topic === entry.topic && x.artifact.type === mappedType))].slice(0, 24);
      setLibrary(nextLib);
      saveLibrary(profile?.uid, nextLib);
    } catch (err) {
      if (ac.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'স্টুডিও কনটেন্ট তৈরি করা যায়নি।'
          : 'Could not generate Studio view.'
      );
    } finally {
      if (genAbortRef.current === ac) {
        genAbortRef.current = null;
        setBusyTool(null);
      }
    }
  };

  const appendMoreBatch = async (kind: 'slide_deck' | 'comic') => {
    if (!artifact || extendingBatch) return;
    setExtendingBatch(true);
    setError(null);
    try {
      const sCtx = buildStudentContext(profile);
      const existingSlides = artifact.slides || [];
      const existingPanels = artifact.comicPanels || [];
      const batchStart = kind === 'slide_deck' ? existingSlides.length + 1 : existingPanels.length + 1;
      const existingTitles =
        kind === 'slide_deck'
          ? existingSlides.map((s) => s.title).filter(Boolean)
          : existingPanels.map((p) => `${p.scene} | ${p.lessonPoint}`).filter(Boolean);

      const res = await api.generateStudioArtifact({
        artifactType: kind,
        topic: artifact.title || topic || subjectLabel,
        subject: subjectLabel,
        language: lang,
        depth: 'mega',
        classLevel: sCtx.classLevel,
        group: sCtx.group,
        board: sCtx.board,
        targetExam: sCtx.targetExam,
        ragContext,
        history,
        batchStart,
        batchSize: 10,
        existingTitles,
      });

      if (kind === 'slide_deck') {
        const incoming = res.artifact.slides || [];
        const seen = new Set(existingSlides.map((s) => s.title.trim().toLowerCase()));
        const uniqueNew = incoming.filter((s) => {
          const key = s.title.trim().toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        if (uniqueNew.length === 0) {
          showToast(lang === 'bn' ? 'নতুন স্লাইড যোগ করা যায়নি, আবার চেষ্টা করুন।' : 'No new slides returned — retry once.', 'error');
          return;
        }
        const merged = { ...artifact, slides: [...existingSlides, ...uniqueNew] };
        setArtifact(merged);
        showToast(
          lang === 'bn'
            ? `+${formatNum(uniqueNew.length, 'bn')}টি নতুন স্লাইড যুক্ত হয়েছে! (মোট ${formatNum(merged.slides.length, 'bn')}টি)`
            : `Added +${uniqueNew.length} new slides! (Total ${merged.slides.length})`,
          'success'
        );
      } else {
        const incoming = res.artifact.comicPanels || [];
        const seen = new Set(existingPanels.map((p) => p.dialogue.trim().toLowerCase()));
        const uniqueNew = incoming
          .filter((p) => {
            const key = p.dialogue.trim().toLowerCase();
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .map((p, idx) => ({ ...p, panelNumber: existingPanels.length + idx + 1 }));
        if (uniqueNew.length === 0) {
          showToast(lang === 'bn' ? 'নতুন প্যানেল যোগ করা যায়নি, আবার চেষ্টা করুন।' : 'No new panels returned — retry once.', 'error');
          return;
        }
        const merged = { ...artifact, comicPanels: [...existingPanels, ...uniqueNew] };
        setArtifact(merged);
        showToast(
          lang === 'bn'
            ? `+${formatNum(uniqueNew.length, 'bn')}টি নতুন মাঙ্গা প্যানেল যুক্ত হয়েছে! (মোট ${formatNum(merged.comicPanels.length, 'bn')}টি)`
            : `Added +${uniqueNew.length} manga panels! (Total ${merged.comicPanels.length})`,
          'success'
        );
      }
    } catch {
      showToast(lang === 'bn' ? 'আরও অংশ তৈরি করতে সমস্যা হয়েছে।' : 'Could not load next batch.', 'error');
    } finally {
      setExtendingBatch(false);
    }
  };

  useEffect(() => {
    if (!autoTrigger) return;
    const { tool, topic: seedTopic } = autoTrigger;
    onConsumeAutoTrigger?.();
    stopAllAudio();
    setArtifact(null);
    setError(null);
    setShowLibrary(false);
    setSelectedTool(tool);
    if (seedTopic && seedTopic.trim() && seedTopic.trim() !== subjectLabel.trim()) {
      setTopic(seedTopic.trim());
    }
    // Never auto-generate before the user explicitly confirms topic and taps Generate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTrigger?.nonce]);

  const exportInfographicPng = () => {
    if (!artifact || artifact.type !== 'infographic') return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    if (infoTheme === 'ocean') {
      grad.addColorStop(0, '#0c4a6e');
      grad.addColorStop(1, '#1e3a8a');
    } else if (infoTheme === 'warm') {
      grad.addColorStop(0, '#451a03');
      grad.addColorStop(1, '#7c2d12');
    } else {
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.fillStyle = infoTheme === 'warm' ? '#fbbf24' : '#38bdf8';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('BONGO PATHSHALA STUDIO INFOGRAPHIC', 64, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(artifact.title.slice(0, 38), 64, 136);

    const stats = artifact.infographicStats || [];
    stats.slice(0, 4).forEach((st, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 64 + col * 488;
      const y = 190 + row * 210;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, 460, 180);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(st.value.slice(0, 18), x + 28, y + 68);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(st.label.slice(0, 32), x + 28, y + 112);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px sans-serif';
      ctx.fillText(st.note.slice(0, 44), x + 28, y + 148);
    });

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(lang === 'bn' ? 'মূল ধাপসমূহ' : 'Key Steps', 64, 650);

    (artifact.infographicSteps || []).slice(0, 5).forEach((step, idx) => {
      const y = 710 + idx * 96;
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.fillRect(64, y - 34, 952, 74);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '22px sans-serif';
      ctx.fillText(`${idx + 1}. ${step.slice(0, 68)}`, 88, y + 10);
    });

    if (artifact.infographicTakeaway) {
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(artifact.infographicTakeaway.slice(0, 74), 64, 1260);
    }

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `bongo-infographic-${Date.now()}.png`;
    a.click();
    showToast(lang === 'bn' ? 'ইনফোগ্রাফিক PNG ডাউনলোড হয়েছে!' : 'Infographic PNG downloaded!', 'success');
  };

  const downloadSiteHtml = () => {
    if (!artifact?.siteHtml) return;
    const blob = new Blob([artifact.siteHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(artifact.title || 'study-site').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'bn' ? 'ইন্টার‍্যাক্টিভ সাইট ডাউনলোড হয়েছে!' : 'Interactive HTML saved!', 'success');
  };

  const downloadPodcastWav = () => {
    if (!fullPodcastUrl || !artifact) return;
    const a = document.createElement('a');
    a.href = fullPodcastUrl;
    a.download = `${(artifact.title || 'bongo-podcast').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`;
    a.click();
    showToast(lang === 'bn' ? 'পডকাস্ট WAV ডাউনলোড হয়েছে!' : 'Podcast WAV downloaded!', 'success');
  };

  const submitVivaAnswer = async () => {
    if (!artifact?.vivaQuestions?.length || !vivaAnswer.trim() || vivaGrading) return;
    const q = artifact.vivaQuestions[vivaIdx];
    setVivaGrading(true);
    try {
      const res = await api.gradeVivaAnswer({
        topic: artifact.title,
        question: q.question,
        idealAnswer: q.idealAnswer,
        studentAnswer: vivaAnswer.trim(),
        language: lang,
      });
      setVivaResult(res);
      void playSingleHumanClip(
        `${res.feedback} ${res.tip}`,
        `viva-feedback-${vivaIdx}`,
        'Kore',
        res.score >= 8 ? 'cheerful' : 'warm_mentor'
      );
    } catch {
      showToast(lang === 'bn' ? 'মূল্যায়ন করা যায়নি, আবার চেষ্টা করুন।' : 'Could not grade answer.', 'error');
    } finally {
      setVivaGrading(false);
    }
  };

  const renderEmotionBar = () => (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
      <span className="text-[10px] font-bold uppercase tracking-wider text-muted shrink-0 mr-1">
        {lang === 'bn' ? 'ভয়েস টোন:' : 'Tone:'}
      </span>
      {STUDIO_EMOTIONS.map((em) => (
        <button
          key={em.id}
          type="button"
          onClick={() => setEmotion(em.id)}
          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
            emotion === em.id ? 'btn-primary' : 'app-surface-alt border app-border text-secondary'
          }`}
        >
          {lang === 'bn' ? em.bn : em.en}
        </button>
      ))}
    </div>
  );

  const renderArtifactViewer = () => {
    if (!artifact) return null;

    return (
      <div className="app-surface rounded-3xl p-4 sm:p-6 space-y-5 animate-page-in">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 ai-hairline-b">
          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              setArtifact(null);
              setSelectedTool(null);
              setError(null);
            }}
            className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সব স্টুডিও টুল' : 'All Studio Tools'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStartChatQuiz(artifact.title)}
              className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'কুইজ' : 'Quiz'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenFlashcards(artifact.title)}
              className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'কার্ড' : 'Cards'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const asTool: StudioToolId =
                  artifact.type === 'site' ? 'sites' : artifact.type === 'comic' ? 'comics' : artifact.type;
                void launchTool(asTool, artifact.title);
              }}
              className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'নতুন' : 'Regen'}</span>
            </button>
          </div>
        </div>

        <div className="studio-prose">
          <h3 className="text-lg sm:text-xl font-extrabold text-primary leading-snug">
            <MathText text={artifact.title} inline />
          </h3>
          {artifact.subtitle && (
            <p className="text-xs text-muted mt-0.5 leading-relaxed">
              <MathText text={artifact.subtitle} inline />
            </p>
          )}
        </div>

        {/* 1. Audio Overview — REAL HUMAN DUAL-HOST PODCAST */}
        {artifact.type === 'audio_overview' && (
          <div className="space-y-4">
            {renderEmotionBar()}
            <div className="app-surface-alt rounded-2xl p-4 space-y-3 border app-border">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl btn-primary flex items-center justify-center shrink-0">
                    <Headphones className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-primary">
                      {lang === 'bn' ? 'HD মানবিক পডকাস্ট প্লেয়ার' : 'HD Human Podcast Player'}
                    </p>
                    <p className="text-[11px] text-muted">
                      {audioLoading
                        ? lang === 'bn'
                          ? 'বাস্তব মানবিক কণ্ঠ তৈরি হচ্ছে…'
                          : 'Synthesizing real human voices…'
                        : fullPodcastPlaying
                        ? `${formatClock(podcastTime)} / ${formatClock(podcastDuration)}`
                        : audioPlayingIdx !== null
                        ? lang === 'bn'
                          ? `চলছে: অংশ ${formatNum(audioPlayingIdx + 1, 'bn')}`
                          : `Playing segment ${audioPlayingIdx + 1}`
                        : lang === 'bn'
                        ? 'সাকিব ও রিয়া — ইমোশনাল কণ্ঠে শুনুন'
                        : 'Sakib & Riya — expressive dual-host audio'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPlaybackRate((r) => (r >= 1.4 ? 0.8 : Number((r + 0.1).toFixed(1))))
                    }
                    className="btn-secondary px-2.5 py-2 rounded-xl text-[11px] font-bold tabular-nums cursor-pointer"
                  >
                    {playbackRate.toFixed(1)}x
                  </button>
                  {fullPodcastUrl && (
                    <button
                      type="button"
                      onClick={downloadPodcastWav}
                      className="btn-secondary px-2.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      aria-label={lang === 'bn' ? 'পডকাস্ট ডাউনলোড' : 'Download podcast WAV'}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {fullPodcastPlaying || audioPlayingIdx !== null || audioLoading ? (
                    <button
                      type="button"
                      onClick={stopAllAudio}
                      className="btn-accent-danger px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {audioLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5 fill-current" />}
                      <span>{lang === 'bn' ? 'থামান' : 'Stop'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void playFullPodcast()}
                      className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{lang === 'bn' ? 'সম্পূর্ণ পডকাস্ট' : 'Play Podcast'}</span>
                    </button>
                  )}
                </div>
              </div>

              {fullPodcastUrl && podcastDuration > 0 && (
                <input
                  type="range"
                  min={0}
                  max={podcastDuration}
                  step={0.2}
                  value={podcastTime}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setPodcastTime(next);
                    if (audioElRef.current) audioElRef.current.currentTime = next;
                  }}
                  className="w-full accent-[var(--accent)]"
                />
              )}
            </div>

            <div className="space-y-2.5">
              {(artifact.audioDialogue || []).map((line, i) => {
                const isHostA = line.speaker === 'Host A';
                const activeLine = audioPlayingIdx === i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => void playAudioScriptFrom(i)}
                    className={`w-full text-left rounded-2xl p-3.5 border transition-all cursor-pointer studio-prose ${
                      activeLine
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'app-surface-alt app-border hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[11px] font-extrabold uppercase tracking-wide ${
                          isHostA ? 'text-sky-600 dark:text-sky-400' : 'text-violet-600 dark:text-violet-400'
                        }`}
                      >
                        {isHostA
                          ? lang === 'bn'
                            ? 'উপস্থাপক ক (সাকিব)'
                            : 'Sakib (Host A)'
                          : lang === 'bn'
                          ? 'উপস্থাপক খ (রিয়া)'
                          : 'Riya (Host B)'}
                      </span>
                      <Volume2 className={`w-3.5 h-3.5 ${activeLine ? 'text-[var(--accent)] animate-pulse' : 'text-muted'}`} />
                    </div>
                    <p className="text-xs sm:text-sm text-primary leading-relaxed">
                      <MathText text={line.text} inline />
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const md = `# ${artifact.title}\n\n${(artifact.audioDialogue || [])
                    .map((l) => `**${l.speaker === 'Host A' ? 'Sakib' : 'Riya'}:** ${l.text}`)
                    .join('\n\n')}`;
                  onSaveToNotes(artifact.title, md);
                }}
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'স্ক্রিপ্ট নোটে সেভ' : 'Save Script'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const txt = (artifact.audioDialogue || [])
                    .map((l) => `${l.speaker === 'Host A' ? 'Sakib' : 'Riya'}: ${l.text}`)
                    .join('\n\n');
                  void navigator.clipboard.writeText(txt);
                  showToast(lang === 'bn' ? 'স্ক্রিপ্ট কপি হয়েছে।' : 'Transcript copied.', 'success');
                }}
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 2. Slide Deck — THEMED PRESENTATION CARDS + 30–50 SLIDE MEGA NAV + ZERO OVERFLOW */}
        {artifact.type === 'slide_deck' && ((artifact.slides || []).length === 0 ? (
          <div className="app-surface-alt rounded-3xl p-6 text-center space-y-3 border app-border">
            <p className="text-xs font-bold text-secondary">
              {lang === 'bn' ? 'স্লাইড তৈরি হয়নি — আরেকবার চেষ্টা করুন।' : 'No slides were generated — please retry.'}
            </p>
            <button
              type="button"
              onClick={() => void launchTool('slide_deck', artifact.title)}
              className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আবার তৈরি করুন' : 'Retry'}</span>
            </button>
          </div>
        ) : (() => {
          const slides = artifact.slides!;
          const safeIdx = Math.max(0, Math.min(slides.length - 1, slideIdx));
          const cur = slides[safeIdx];
          const slideVoiceText = getSlideVoiceText(cur);
          const theme = SLIDE_THEMES.find((t) => t.id === slideTheme) || SLIDE_THEMES[0];
          const ratio = slides.length > 1 ? safeIdx / (slides.length - 1) : 0;
          const phaseLabel =
            ratio < 0.34
              ? lang === 'bn' ? 'মৌলিক ধারণা' : 'Foundations'
              : ratio < 0.67
              ? lang === 'bn' ? 'গভীর বিশ্লেষণ' : 'Deep Core'
              : lang === 'bn' ? 'বোর্ড ও অ্যাডমিশন' : 'Board & Admission';
          const progressPct = Math.round(((safeIdx + 1) / slides.length) * 100);
          return (
            <div className="space-y-3.5 min-w-0 max-w-full">
              {renderEmotionBar()}

              {/* Themed Presentation Slide Card */}
              <div
                className="relative rounded-3xl p-5 sm:p-7 min-h-[290px] flex flex-col justify-between gap-4 overflow-hidden shadow-xl transition-all duration-300 studio-prose"
                style={{
                  background: theme.bg,
                  border: `1px solid ${theme.border}`,
                  color: theme.text,
                }}
              >
                {/* Top accent bar */}
                <div
                  className="pointer-events-none absolute top-0 left-0 right-0 h-1.5"
                  style={{ background: theme.swatch }}
                />
                {/* Ambient radial glow */}
                <div className="pointer-events-none absolute inset-0" style={{ background: theme.glow }} />
                {/* Oversized faint watermark slide number */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -bottom-4 right-3 text-7xl sm:text-8xl font-black font-mono-num leading-none opacity-[0.06]"
                  style={{ color: theme.accent }}
                >
                  {String(safeIdx + 1).padStart(2, '0')}
                </span>

                <div className="relative space-y-3.5 min-w-0 max-w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-[11px] font-extrabold tabular-nums uppercase tracking-wider px-2.5 py-1 rounded-lg"
                        style={{
                          background: theme.isLight ? 'rgba(37,99,235,0.1)' : 'rgba(255,255,255,0.1)',
                          color: theme.accent,
                        }}
                      >
                        {lang === 'bn'
                          ? `স্লাইড ${formatNum(safeIdx + 1, 'bn')} / ${formatNum(slides.length, 'bn')}`
                          : `Slide ${safeIdx + 1} / ${slides.length}`}
                      </span>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md border"
                        style={{ borderColor: theme.border, color: theme.subText }}
                      >
                        {phaseLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (slideAutoPlay) {
                            stopAllAudio();
                          } else {
                            void playSlideAutoFrom(safeIdx);
                          }
                        }}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-sm"
                        style={{ background: theme.accent, color: theme.isLight ? '#ffffff' : '#0b1220' }}
                      >
                        {audioLoading && slideAutoPlay ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : slideAutoPlay ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>{slideAutoPlay ? (lang === 'bn' ? 'বিরতি' : 'Pause') : lang === 'bn' ? 'অটো প্লে' : 'Auto Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void playSingleHumanClip(slideVoiceText, `slide-${safeIdx}`, 'Puck', emotion)}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border"
                        style={{
                          borderColor: theme.border,
                          background: theme.noteBg,
                          color: theme.text,
                        }}
                      >
                        {audioLoading && speakingTag === `slide-${safeIdx}` && !slideAutoPlay ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {speakingTag === `slide-${safeIdx}` && !slideAutoPlay
                            ? lang === 'bn' ? 'থামান' : 'Stop'
                            : lang === 'bn' ? 'শুনুন' : 'Listen'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <h4
                    className="text-base sm:text-xl font-extrabold leading-snug break-words"
                    style={{ color: theme.text }}
                  >
                    <MathText text={cur.title} inline />
                  </h4>

                  <ul className="space-y-2.5 pt-1 min-w-0 max-w-full">
                    {cur.bullets.map((b, bi) => (
                      <li
                        key={bi}
                        className="text-[13px] sm:text-sm flex items-start gap-2.5 leading-relaxed min-w-0 max-w-full"
                        style={{ color: theme.text }}
                      >
                        <span
                          className="w-2 h-2 rounded-full mt-2 shrink-0"
                          style={{ background: theme.accent }}
                        />
                        <span className="min-w-0 flex-1 overflow-x-auto no-scrollbar break-words">
                          <MathText text={b} inline />
                        </span>
                      </li>
                    ))}
                  </ul>

                  {cur.visualHint && (
                    <div
                      className="rounded-xl px-3 py-2 text-[11.5px] leading-relaxed border flex items-start gap-2 min-w-0 max-w-full"
                      style={{
                        background: theme.isLight ? 'rgba(37,99,235,0.05)' : 'rgba(255,255,255,0.05)',
                        borderColor: theme.border,
                        color: theme.subText,
                      }}
                    >
                      <Presentation className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: theme.accent }} />
                      <span className="min-w-0 flex-1 overflow-x-auto no-scrollbar">
                        <strong style={{ color: theme.text }}>{lang === 'bn' ? 'ভিজ্যুয়াল গাইড: ' : 'Visual Hint: '}</strong>
                        <MathText text={cur.visualHint} inline />
                      </span>
                    </div>
                  )}
                </div>

                {cur.speakerNote && (
                  <div
                    className="relative rounded-2xl p-3 text-xs leading-relaxed border min-w-0 max-w-full"
                    style={{
                      background: theme.noteBg,
                      borderColor: theme.border,
                      color: theme.subText,
                    }}
                  >
                    <span className="font-bold mr-1" style={{ color: theme.text }}>
                      {lang === 'bn' ? 'স্পিকার নোট:' : 'Speaker Note:'}
                    </span>
                    <MathText text={cur.speakerNote} inline />
                  </div>
                )}
              </div>

              {/* Deck Progress Bar */}
              <div className="h-1.5 w-full rounded-full overflow-hidden app-surface-alt">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%`, background: theme.swatch }}
                />
              </div>

              {/* Mobile-proof Previous / Counter / Next bar (NEVER overflows even with 50 slides!) */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => {
                    stopAllAudio();
                    setSlideIdx((s) => Math.max(0, s - 1));
                  }}
                  className="btn-secondary px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'পূর্ববর্তী' : 'Previous'}</span>
                </button>
                <span className="text-xs font-mono-num font-extrabold text-primary tabular-nums">
                  {lang === 'bn'
                    ? `${formatNum(safeIdx + 1, 'bn')} / ${formatNum(slides.length, 'bn')}`
                    : `${safeIdx + 1} / ${slides.length}`}
                </span>
                <button
                  type="button"
                  disabled={safeIdx >= slides.length - 1}
                  onClick={() => {
                    stopAllAudio();
                    setSlideIdx((s) => Math.min(slides.length - 1, s + 1));
                  }}
                  className="btn-primary px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <span>{lang === 'bn' ? 'পরবর্তী' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={extendingBatch}
                  onClick={() => void appendMoreBatch('slide_deck')}
                  className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {extendingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>
                    {extendingBatch
                      ? (lang === 'bn' ? 'পরবর্তী ব্যাচ তৈরি হচ্ছে...' : 'Generating next batch...')
                      : (lang === 'bn' ? '+১০টি নতুন স্লাইড যোগ করুন' : '+10 More Slides')}
                  </span>
                </button>
              </div>

              {/* Scrollable Numbered Slide Jump Strip (perfect for 30–50 slide Mega Decks) */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
                {slides.map((_, si) => {
                  const active = si === safeIdx;
                  return (
                    <button
                      key={si}
                      type="button"
                      onClick={() => {
                        stopAllAudio();
                        setSlideIdx(si);
                      }}
                      className={`min-w-[2rem] h-7 px-2 rounded-lg text-[11px] font-bold font-mono-num cursor-pointer shrink-0 transition-all ${
                        active ? 'text-white shadow-sm' : 'app-surface-alt border app-border text-secondary hover:text-primary'
                      }`}
                      style={active ? { background: theme.swatch, color: theme.id === 'paper' ? '#0f172a' : '#fff' } : undefined}
                      aria-label={`Slide ${si + 1}`}
                    >
                      {lang === 'bn' ? formatNum(si + 1, 'bn') : si + 1}
                    </button>
                  );
                })}
              </div>

              {/* Restored Curated Slide Theme Picker */}
              <div className="app-surface-alt rounded-2xl p-2.5 border app-border flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted shrink-0 pl-1">
                  {lang === 'bn' ? 'থিম:' : 'Theme:'}
                </span>
                {SLIDE_THEMES.map((tOpt) => {
                  const active = tOpt.id === slideTheme;
                  return (
                    <button
                      key={tOpt.id}
                      type="button"
                      onClick={() => setSlideTheme(tOpt.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer transition-all border ${
                        active ? 'border-[var(--accent)] app-surface text-primary shadow-sm' : 'border-transparent text-secondary hover:text-primary'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                        style={{ background: tOpt.swatch }}
                      />
                      <span>{lang === 'bn' ? tOpt.bn : tOpt.en}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const md = `# ${artifact.title}\n\n${slides
                      .map((s, i) => `## Slide ${i + 1}: ${s.title}\n${s.bullets.map((b) => `- ${b}`).join('\n')}\n> ${s.speakerNote}`)
                      .join('\n\n')}`;
                    onSaveToNotes(artifact.title, md);
                  }}
                  className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ডেক নোটে সেভ' : 'Save Deck'}</span>
                </button>
              </div>
            </div>
          );
        })())}

        {/* 3. Video Overview — UPGRADED KINETIC STUDIO VIDEO PLAYER */}
        {artifact.type === 'video_overview' && ((artifact.videoScenes || []).length === 0 ? (
          <div className="app-surface-alt rounded-3xl p-6 text-center space-y-3 border app-border">
            <p className="text-xs font-bold text-secondary">
              {lang === 'bn' ? 'ভিডিও দৃশ্য তৈরি হয়নি — আরেকবার চেষ্টা করুন।' : 'No video scenes generated — please retry.'}
            </p>
            <button
              type="button"
              onClick={() => void launchTool('video_overview', artifact.title)}
              className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আবার তৈরি করুন' : 'Retry'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {renderEmotionBar()}
            <StudioVideoPlayer
              title={artifact.title}
              scenes={artifact.videoScenes!}
              lang={lang}
              emotion={emotion}
              playbackRate={playbackRate}
              onChangePlaybackRate={setPlaybackRate}
              fetchHumanAudioUrl={fetchHumanAudioUrl}
            />
            <button
              type="button"
              onClick={() => {
                const md = `# ${artifact.title}\n\n${(artifact.videoScenes || [])
                  .map((s, i) => `## Scene ${i + 1}: ${s.sceneTitle}\n${s.narration}\n> ${s.visualCaption}`)
                  .join('\n\n')}`;
                onSaveToNotes(artifact.title, md);
              }}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'স্টোরিবোর্ড নোটে সেভ' : 'Save Storyboard'}</span>
            </button>
          </div>
        ))}

        {/* 4. Mind Map — SEARCH + EXPAND ALL + MATH SAFE */}
        {artifact.type === 'mind_map' && artifact.mindMapRoot && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mindMapQuery}
                  onChange={(e) => setMindMapQuery(e.target.value)}
                  placeholder={lang === 'bn' ? 'নোড খুঁজুন...' : 'Filter nodes...'}
                  className="app-input w-full pl-8 pr-3 py-1.5 rounded-xl text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setMindMapForceExpand(true)}
                className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'সব খুলুন' : 'Expand All'}
              </button>
              <button
                type="button"
                onClick={() => setMindMapForceExpand(false)}
                className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'সব বন্ধ' : 'Collapse'}
              </button>
            </div>
            <div className="space-y-2 overflow-x-auto">
              <MindMapBranch
                node={artifact.mindMapRoot}
                forceExpand={mindMapForceExpand}
                filterQuery={mindMapQuery}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSaveToNotes(artifact.title, `# ${artifact.title}\n\n${flattenMindMapMd(artifact.mindMapRoot!)}`)}
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নোটে সেভ' : 'Save Outline'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(flattenMindMapMd(artifact.mindMapRoot!));
                  showToast(lang === 'bn' ? 'মাইন্ড ম্যাপ কপি হয়েছে।' : 'Mind map copied.', 'success');
                }}
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 5. Formula Cheat Sheet — INTACT EQUATIONS + COPY */}
        {artifact.type === 'cheat_sheet' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(artifact.cheatSheetFormulas || []).map((f, idx) => (
                <div key={idx} className="app-surface-alt rounded-2xl p-4 border app-border space-y-2 studio-prose">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-extrabold text-primary leading-snug">
                      <MathText text={f.title} inline />
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(`${f.title}: ${f.formula}`);
                        showToast(lang === 'bn' ? 'সূত্র কপি হয়েছে।' : 'Formula copied.', 'success');
                      }}
                      className="text-muted hover:text-primary p-1 cursor-pointer shrink-0"
                      aria-label="Copy formula"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="rounded-xl px-3 py-2.5 app-surface border app-border text-sm font-bold text-sky-600 dark:text-sky-400 studio-formula-box">
                    <MathText text={f.formula} inline />
                  </div>
                  <p className="text-xs text-secondary leading-relaxed">
                    <MathText text={f.meaning} inline />
                  </p>
                  {f.tip && (
                    <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 leading-snug">
                      <MathText text={f.tip} inline />
                    </p>
                  )}
                </div>
              ))}
            </div>
            {(artifact.cheatSheetTraps || []).length > 0 && (
              <div className="rounded-2xl p-4 bg-rose-500/10 border border-rose-500/25 space-y-2 studio-prose">
                <p className="text-xs font-extrabold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                  {lang === 'bn' ? 'পরীক্ষার সাধারণ ভুল (এড়িয়ে চলুন)' : 'Common Exam Traps'}
                </p>
                <ul className="space-y-1.5 text-xs text-primary">
                  {artifact.cheatSheetTraps!.map((t, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-rose-500 font-bold shrink-0">!</span>
                      <span className="min-w-0 flex-1">
                        <MathText text={t} inline />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(artifact.cheatSheetMnemonics || []).length > 0 && (
              <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/25 space-y-2 studio-prose">
                <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                  {lang === 'bn' ? 'সহজে মনে রাখার ট্রিক' : 'Memory Mnemonics'}
                </p>
                <ul className="space-y-1.5 text-xs text-primary">
                  {artifact.cheatSheetMnemonics!.map((m, i) => (
                    <li key={i}>
                      <MathText text={m} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const md = [
                    `# ${artifact.title}`,
                    ...(artifact.cheatSheetFormulas || []).map(
                      (f) => `### ${f.title}\n- **Formula:** ${f.formula}\n- ${f.meaning}${f.tip ? `\n- Tip: ${f.tip}` : ''}`
                    ),
                    ...(artifact.cheatSheetTraps?.length ? ['## Common Traps', ...artifact.cheatSheetTraps.map((t) => `- ${t}`)] : []),
                    ...(artifact.cheatSheetMnemonics?.length ? ['## Mnemonics', ...artifact.cheatSheetMnemonics.map((m) => `- ${m}`)] : []),
                  ].join('\n\n');
                  onSaveToNotes(artifact.title, md);
                }}
                className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'চিট শিট নোটে সেভ' : 'Save to Notes'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void playSingleHumanClip(
                    (artifact.cheatSheetFormulas || [])
                      .slice(0, 5)
                      .map((f) => `${f.title}: ${f.meaning}`)
                      .join('. '),
                    'cheat-summary',
                    'Kore',
                    emotion
                  )
                }
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{speakingTag === 'cheat-summary' ? (lang === 'bn' ? 'থামান' : 'Stop') : (lang === 'bn' ? 'সারসংক্ষেপ শুনুন' : 'Listen')}</span>
              </button>
            </div>
          </div>
        )}

        {/* 6. Viva Coach — REAL-LIFE LIVE CAMERA/VOICE ROOM + PRACTICE Q&A */}
        {artifact.type === 'viva_coach' && (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-2xl app-surface-alt border app-border">
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setVivaTab('live');
                }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                  vivaTab === 'live' ? 'btn-primary' : 'text-secondary hover:text-primary'
                }`}
              >
                {lang === 'bn' ? 'লাইভ ভাইভা (ক্যামেরা ও ভয়েস)' : 'Live Viva (Camera & Voice)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setVivaTab('practice');
                }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                  vivaTab === 'practice' ? 'btn-primary' : 'text-secondary hover:text-primary'
                }`}
              >
                {lang === 'bn' ? 'প্র্যাকটিস প্রশ্নোত্তর' : 'Practice Q&A'}
              </button>
            </div>

            {vivaTab === 'live' ? (
              <StudioLiveViva
                topic={artifact.title}
                subject={subjectLabel}
                lang={lang}
                profile={profile}
                questions={artifact.vivaQuestions || []}
                onSaveToNotes={onSaveToNotes}
                showToast={showToast}
              />
            ) : (artifact.vivaQuestions || []).length > 0 ? (() => {
              const qs = artifact.vivaQuestions!;
              const cur = qs[Math.max(0, Math.min(qs.length - 1, vivaIdx))];
              return (
                <div className="space-y-4">
                  {renderEmotionBar()}
                  <div className="app-surface-alt rounded-3xl p-5 border app-border space-y-4 studio-prose">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-muted uppercase tracking-wider">
                        {lang === 'bn'
                          ? `প্রশ্ন ${formatNum(vivaIdx + 1, 'bn')} / ${formatNum(qs.length, 'bn')}`
                          : `Question ${vivaIdx + 1} / ${qs.length}`}
                      </span>
                      <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full app-surface border app-border text-primary">
                        {cur.difficulty}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm sm:text-base font-extrabold text-primary leading-snug">
                        <MathText text={cur.question} inline />
                      </p>
                      <button
                        type="button"
                        onClick={() => void playSingleHumanClip(cur.question, `viva-q-${vivaIdx}`, 'Charon', 'serious')}
                        className="btn-primary w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label={lang === 'bn' ? 'প্রশ্ন শুনুন' : 'Hear examiner question'}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {cur.hint && (
                      <p className="text-xs text-muted italic">
                        {lang === 'bn' ? 'ইঙ্গিত:' : 'Hint:'} <MathText text={cur.hint} inline />
                      </p>
                    )}

                    <textarea
                      rows={3}
                      value={vivaAnswer}
                      onChange={(e) => setVivaAnswer(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'মৌখিক পরীক্ষার মতো নিজের উত্তর লিখুন...'
                          : 'Type your oral exam answer here...'
                      }
                      className="app-input w-full px-4 py-3 rounded-2xl text-sm"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!vivaAnswer.trim() || vivaGrading}
                        onClick={() => void submitVivaAnswer()}
                        className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {vivaGrading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>{lang === 'bn' ? 'মূল্যায়ন করুন' : 'Grade Answer'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowVivaIdeal((v) => !v)}
                        className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        {showVivaIdeal
                          ? lang === 'bn'
                            ? 'উত্তর লুকান'
                            : 'Hide Ideal'
                          : lang === 'bn'
                          ? 'আদর্শ উত্তর দেখুন'
                          : 'Show Ideal Answer'}
                      </button>
                    </div>

                    {vivaResult && (
                      <div className="rounded-2xl p-4 app-surface border app-border space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-primary">
                            {lang === 'bn' ? 'স্কোর:' : 'Score:'}{' '}
                            <span style={{ color: vivaResult.score >= 8 ? '#16a34a' : vivaResult.score >= 5 ? '#d97706' : '#e11d48' }}>
                              {formatNum(vivaResult.score, lang)} / {formatNum(10, lang)}
                            </span>
                          </span>
                          <span className="text-[11px] font-bold uppercase text-muted">{vivaResult.verdict.replace('_', ' ')}</span>
                        </div>
                        <p className="text-xs text-primary leading-relaxed">
                          <MathText text={vivaResult.feedback} inline />
                        </p>
                        {vivaResult.improvedAnswer && (
                          <p className="text-xs text-secondary leading-relaxed">
                            <span className="font-bold text-primary">{lang === 'bn' ? 'আদর্শ উত্তর: ' : 'Model Answer: '}</span>
                            <MathText text={vivaResult.improvedAnswer} inline />
                          </p>
                        )}
                        {vivaResult.tip && (
                          <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <MathText text={vivaResult.tip} inline />
                          </p>
                        )}
                      </div>
                    )}

                    {showVivaIdeal && !vivaResult && (
                      <div className="rounded-2xl p-3.5 app-surface border app-border text-xs text-secondary leading-relaxed">
                        <MathText text={cur.idealAnswer} inline />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={vivaIdx === 0}
                      onClick={() => {
                        stopAllAudio();
                        setVivaIdx((v) => Math.max(0, v - 1));
                        setVivaAnswer('');
                        setVivaResult(null);
                        setShowVivaIdeal(false);
                      }}
                      className="btn-secondary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'আগের প্রশ্ন' : 'Previous'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={vivaIdx >= qs.length - 1}
                      onClick={() => {
                        stopAllAudio();
                        setVivaIdx((v) => Math.min(qs.length - 1, v + 1));
                        setVivaAnswer('');
                        setVivaResult(null);
                        setShowVivaIdeal(false);
                      }}
                      className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <span>{lang === 'bn' ? 'পরের প্রশ্ন' : 'Next'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })() : null}
          </div>
        )}

        {/* 7. Reports — MATH SAFE + VOICE READ */}
        {artifact.type === 'report' && (
          <div className="space-y-4">
            {renderEmotionBar()}
            {(artifact.reportSections || []).map((sec, idx) => (
              <div key={idx} className="app-surface-alt rounded-2xl p-4 space-y-2 border app-border studio-prose">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm sm:text-base font-extrabold text-primary leading-snug">
                    <MathText text={sec.heading} inline />
                  </h4>
                  <button
                    type="button"
                    onClick={() => void playSingleHumanClip(`${sec.heading}. ${sec.content}`, `report-${idx}`, 'Kore', emotion)}
                    className="btn-secondary px-2 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{speakingTag === `report-${idx}` ? (lang === 'bn' ? 'থামান' : 'Stop') : (lang === 'bn' ? 'শুনুন' : 'Read')}</span>
                  </button>
                </div>
                <div className="text-xs sm:text-sm text-secondary leading-relaxed">
                  <MathText text={sec.content} />
                </div>
                {sec.keyFormulaOrFact && (
                  <div className="rounded-xl px-3 py-2 app-surface border app-border text-xs font-bold text-primary studio-formula-box">
                    <MathText text={sec.keyFormulaOrFact} inline />
                  </div>
                )}
              </div>
            ))}
            {artifact.reportConclusion && (
              <div className="rounded-2xl p-4 border border-[var(--accent)] bg-[var(--accent-soft)] text-xs sm:text-sm text-primary font-medium studio-prose">
                <MathText text={artifact.reportConclusion} inline />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const md = `# ${artifact.title}\n\n${(artifact.reportSections || [])
                    .map((s) => `## ${s.heading}\n${s.content}\n${s.keyFormulaOrFact ? `> ${s.keyFormulaOrFact}` : ''}`)
                    .join('\n\n')}`;
                  onSaveToNotes(artifact.title, md);
                }}
                className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নোটে সেভ করুন' : 'Save Report to Notes'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const txt = `${artifact.title}\n\n${(artifact.reportSections || [])
                    .map((s) => `${s.heading}\n${s.content}`)
                    .join('\n\n')}`;
                  void navigator.clipboard.writeText(txt);
                  showToast(lang === 'bn' ? 'রিপোর্ট কপি হয়েছে।' : 'Report copied.', 'success');
                }}
                className="btn-secondary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 8. Infographic — THEME PICKER + MATH SAFE + PNG */}
        {artifact.type === 'infographic' && (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5">
              {([
                { id: 'midnight', bn: 'মিডনাইট', en: 'Midnight' },
                { id: 'ocean', bn: 'ওশেন', en: 'Ocean' },
                { id: 'warm', bn: 'ওয়ার্ম', en: 'Warm' },
              ] as const).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setInfoTheme(th.id)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                    infoTheme === th.id ? 'btn-primary' : 'app-surface-alt border app-border text-secondary'
                  }`}
                >
                  {lang === 'bn' ? th.bn : th.en}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(artifact.infographicStats || []).map((st, i) => (
                <div key={i} className="app-surface-alt rounded-2xl p-4 border app-border space-y-1 studio-prose">
                  <p className="text-xl sm:text-2xl font-extrabold studio-formula-box" style={{ color: 'var(--accent)' }}>
                    <MathText text={st.value} inline />
                  </p>
                  <p className="text-xs font-bold text-primary">
                    <MathText text={st.label} inline />
                  </p>
                  {st.note && (
                    <p className="text-[11px] text-muted">
                      <MathText text={st.note} inline />
                    </p>
                  )}
                </div>
              ))}
            </div>
            {(artifact.infographicSteps || []).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  {lang === 'bn' ? 'মূল ধাপসমূহ' : 'Core Flow'}
                </p>
                {artifact.infographicSteps!.map((step, i) => (
                  <div key={i} className="app-surface-alt rounded-2xl px-3.5 py-2.5 border app-border flex items-start gap-2.5 text-xs sm:text-sm studio-prose">
                    <span className="w-6 h-6 rounded-lg btn-primary text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                      {formatNum(i + 1, lang)}
                    </span>
                    <span className="text-primary leading-relaxed min-w-0 flex-1">
                      <MathText text={step} inline />
                    </span>
                  </div>
                ))}
              </div>
            )}
            {artifact.infographicTakeaway && (
              <div className="rounded-2xl p-3.5 border border-[var(--status-ok)] text-xs font-bold text-primary studio-prose">
                <MathText text={artifact.infographicTakeaway} inline />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportInfographicPng}
                className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'PNG ডাউনলোড করুন' : 'Download PNG'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const md = `# ${artifact.title}\n\n${(artifact.infographicStats || [])
                    .map((s) => `- **${s.label}:** ${s.value} (${s.note})`)
                    .join('\n')}\n\n${(artifact.infographicSteps || []).map((s, i) => `${i + 1}. ${s}`).join('\n')}`;
                  onSaveToNotes(artifact.title, md);
                }}
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নোটে সেভ' : 'Save Notes'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 9. Interactive Study Site — EXPANDABLE + DOWNLOAD */}
        {artifact.type === 'site' && (
          <div className="space-y-3">
            {artifact.siteHtml ? (
              <>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSiteExpanded((v) => !v)}
                    className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {siteExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span>{siteExpanded ? (lang === 'bn' ? 'ছোট করুন' : 'Collapse') : (lang === 'bn' ? 'বড় করুন' : 'Expand')}</span>
                  </button>
                </div>
                <div className="rounded-2xl overflow-hidden border app-border bg-slate-950">
                  <iframe
                    title={artifact.title}
                    sandbox="allow-scripts"
                    srcDoc={artifact.siteHtml}
                    className={`w-full border-0 transition-all ${siteExpanded ? 'h-[620px]' : 'h-[380px] sm:h-[440px]'}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={downloadSiteHtml}
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? '.html ফাইল সেভ করুন' : 'Download .html'}</span>
                </button>
              </>
            ) : (
              <p className="text-xs text-muted">
                {lang === 'bn' ? 'সাইট প্রিভিউ তৈরি করা যায়নি।' : 'Could not build site preview.'}
              </p>
            )}
          </div>
        )}

        {/* 10. Illustrated Comics — REAL COMIC ART + SYNCED AUTO-PLAY + PNG EXPORT */}
        {artifact.type === 'comic' && ((artifact.comicPanels || []).length === 0 ? (
          <div className="app-surface-alt rounded-3xl p-6 text-center space-y-3 border app-border">
            <p className="text-xs font-bold text-secondary">
              {lang === 'bn' ? 'কমিক প্যানেল তৈরি হয়নি — আরেকবার চেষ্টা করুন।' : 'No comic panels generated — please retry.'}
            </p>
            <button
              type="button"
              onClick={() => void launchTool('comics', artifact.title)}
              className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আবার তৈরি করুন' : 'Retry'}</span>
            </button>
          </div>
        ) : (() => {
          const panels = artifact.comicPanels!;
          const safeComicIdx = Math.max(0, Math.min(panels.length - 1, comicIdx));
          const activePanel = panels[safeComicIdx];
          return (
            <div className="space-y-4">
              {renderEmotionBar()}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setComicMode('grid')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      comicMode === 'grid' ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {lang === 'bn' ? 'গ্রিড ভিউ' : 'Grid'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setComicMode('reader')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      comicMode === 'reader' ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {lang === 'bn' ? 'রিডার মোড' : 'Reader'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (comicPlaying) {
                        stopAllAudio();
                      } else {
                        void playComicAutoFrom(safeComicIdx);
                      }
                    }}
                    className="btn-primary px-3.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {audioLoading && comicPlaying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : comicPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>{comicPlaying ? (lang === 'bn' ? 'বিরতি' : 'Pause') : (lang === 'bn' ? 'ভয়েসে পড়ুন' : 'Play Story')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={extendingBatch}
                    onClick={() => void appendMoreBatch('comic')}
                    className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    title={lang === 'bn' ? 'আরও ১০টি মাঙ্গা প্যানেল যোগ করুন' : 'Generate 10 more manga panels'}
                  >
                    {extendingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{lang === 'bn' ? '+১০' : '+10'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportComicStripPng(artifact.title, panels, lang);
                      showToast(lang === 'bn' ? 'কমিক স্ট্রিপ PNG ডাউনলোড হয়েছে!' : 'Comic PNG downloaded!', 'success');
                    }}
                    className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    aria-label="Download comic strip PNG"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {comicMode === 'reader' && activePanel ? (
                <div className="space-y-3 animate-page-in">
                  <div className="app-surface-alt rounded-3xl p-4 sm:p-5 border-2 border-slate-900 dark:border-white/25 space-y-3">
                    <StudioComicArt panel={activePanel} index={safeComicIdx} active={comicPlaying} lang={lang} />
                    <p className="text-[11px] font-semibold italic text-muted studio-prose">
                      <MathText text={activePanel.scene} inline />
                    </p>
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-white/25 px-4 py-3 text-sm font-extrabold text-slate-900 dark:text-white leading-relaxed studio-prose">
                      “<MathText text={activePanel.dialogue} inline />”
                    </div>
                    {activePanel.lessonPoint && (
                      <div className="rounded-xl px-3.5 py-2 bg-amber-300/30 dark:bg-amber-400/15 border border-amber-500/40 text-xs font-bold text-primary studio-prose">
                        <MathText text={activePanel.lessonPoint} inline />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={safeComicIdx === 0}
                      onClick={() => {
                        stopAllAudio();
                        setComicIdx((c) => Math.max(0, c - 1));
                      }}
                      className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'আগের' : 'Prev'}</span>
                    </button>
                    <span className="text-xs font-extrabold text-muted tabular-nums">
                      {formatNum(safeComicIdx + 1, lang)} / {formatNum(panels.length, lang)}
                    </span>
                    <button
                      type="button"
                      disabled={safeComicIdx >= panels.length - 1}
                      onClick={() => {
                        stopAllAudio();
                        setComicIdx((c) => Math.min(panels.length - 1, c + 1));
                      }}
                      className="btn-primary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <span>{lang === 'bn' ? 'পরের' : 'Next'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {panels.map((panel, idx) => (
                    <div
                      key={idx}
                      className="app-surface-alt rounded-3xl p-3.5 border-2 border-slate-900/20 dark:border-white/15 flex flex-col justify-between gap-3 studio-prose"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-extrabold text-muted">
                          <span>
                            {lang === 'bn' ? `প্যানেল ${formatNum(panel.panelNumber || idx + 1, 'bn')}` : `Panel ${panel.panelNumber || idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void playSingleHumanClip(
                                panel.dialogue,
                                `comic-${idx}`,
                                /সাকিব|sakib/i.test(panel.speaker) ? 'Puck' : 'Kore',
                                'storyteller'
                              )
                            }
                            className="text-primary inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                          >
                            <span>{panel.speaker}</span>
                            <Volume2 className={`w-3.5 h-3.5 ${speakingTag === `comic-${idx}` ? 'text-[var(--accent)] animate-pulse' : ''}`} />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            stopAllAudio();
                            setComicIdx(idx);
                            setComicMode('reader');
                          }}
                          className="w-full text-left cursor-pointer"
                        >
                          <StudioComicArt panel={panel} index={idx} active={speakingTag === `comic-${idx}`} lang={lang} />
                        </button>
                        <p className="text-[11px] text-muted italic leading-snug">
                          <MathText text={panel.scene} inline />
                        </p>
                        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-900/20 dark:border-white/15 px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                          “<MathText text={panel.dialogue} inline />”
                        </div>
                      </div>
                      {panel.lessonPoint && (
                        <div className="rounded-xl px-3 py-1.5 bg-amber-300/25 dark:bg-amber-400/15 border border-amber-500/35 text-[11px] font-bold text-primary">
                          <MathText text={panel.lessonPoint} inline />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })())}
      </div>
    );
  };

  const activeToolMeta = selectedTool ? STUDIO_ITEMS.find((i) => i.id === selectedTool) || null : null;
  const openToolSetup = (toolId: StudioToolId) => {
    stopAllAudio();
    setError(null);
    setShowLibrary(false);
    setSelectedTool(toolId);
  };

  const renderToolLaunchView = () => {
    if (!activeToolMeta) return null;
    const Icon = activeToolMeta.icon;
    const isViva = activeToolMeta.id === 'viva_coach';
    const isQuiz = activeToolMeta.id === 'quiz';
    const isFlash = activeToolMeta.id === 'flashcards';
    const ctaLabel = isQuiz
      ? lang === 'bn'
        ? 'ইন্টার‍্যাক্টিভ কুইজ শুরু করুন'
        : 'Start Interactive Quiz'
      : isFlash
      ? lang === 'bn'
        ? 'ফ্ল্যাশকার্ড ডেক খুলুন'
        : 'Open Flashcard Deck'
      : lang === 'bn'
      ? 'এখন তৈরি করুন'
      : 'Generate Now';

    return (
      <div className="space-y-4 animate-page-in">
        {/* Back + Selected Tool Hero Card */}
        <div
          className="app-surface rounded-3xl p-4 sm:p-6 space-y-4 relative overflow-hidden"
          style={{ borderColor: `${activeToolMeta.accent}35` }}
        >
          <div
            className="pointer-events-none absolute -top-14 -right-14 w-44 h-44 rounded-full opacity-20 blur-2xl"
            style={{ background: activeToolMeta.accent }}
          />
          <div className="flex items-center justify-between gap-2 relative">
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                setSelectedTool(null);
                setError(null);
              }}
              className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সব স্টুডিও টুল' : 'All Studio Tools'}</span>
            </button>
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
              {lang === 'bn' ? '∞ আনলিমিটেড' : '∞ Unlimited'}
            </span>
          </div>

          <div className="flex items-start gap-3.5 relative">
            <div
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl inline-flex items-center justify-center text-white shadow-lg shrink-0"
              style={{
                background: `linear-gradient(135deg, ${activeToolMeta.accent}, ${activeToolMeta.accent}cc)`,
                boxShadow: `0 10px 24px -8px ${activeToolMeta.accent}80`,
              }}
            >
              <Icon className="w-6 h-6" strokeWidth={2.2} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-extrabold text-primary leading-tight">
                  {lang === 'bn' ? activeToolMeta.bn : activeToolMeta.en}
                </h3>
                {(activeToolMeta.badgeBn || activeToolMeta.badgeEn) && (
                  <span
                    className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full text-white"
                    style={{ background: activeToolMeta.accent }}
                  >
                    {lang === 'bn' ? activeToolMeta.badgeBn : activeToolMeta.badgeEn}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-secondary leading-relaxed">
                {lang === 'bn' ? activeToolMeta.descBn : activeToolMeta.descEn}
              </p>
            </div>
          </div>

          {/* Quick Topic Chips — fills input cleanly without auto-generating */}
          <div className="space-y-1.5 relative">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
              {lang === 'bn' ? 'দ্রুত টপিক বাছুন (ট্যাপ করলেই বসবে)' : 'Quick topics (tap to fill)'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STUDIO_QUICK_TOPICS.map((chip) => {
                const label = lang === 'bn' ? chip.bn : chip.en;
                const active = topic.trim() === label;
                return (
                  <button
                    key={chip.en}
                    type="button"
                    onClick={() => {
                      setTopic(label);
                      setError(null);
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-all border ${
                      active
                        ? 'text-white border-transparent shadow-sm'
                        : 'app-surface-alt app-border text-secondary hover:text-primary'
                    }`}
                    style={active ? { background: activeToolMeta.accent } : undefined}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {!isViva && (
            <div className="space-y-3.5 relative pt-1">
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
                  {lang === 'bn' ? 'আপনার টপিক লিখুন (আবশ্যক)' : 'Enter your topic (required)'}
                </label>
                <div className="relative">
                  <input
                    ref={topicInputRef}
                    type="text"
                    value={topic}
                    onChange={(e) => {
                      setTopic(e.target.value);
                      if (error) setError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void launchTool(activeToolMeta.id);
                      }
                    }}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: নিউটনের গতিসূত্র, পর্যায় সারণি, জৈব রসায়ন...'
                        : 'e.g. Newton Laws, Periodic Table, Calculus...'
                    }
                    className={`app-input w-full px-4 py-3 pr-9 rounded-2xl text-sm font-medium ${
                      error && !topic.trim() ? 'ring-2 ring-rose-500/60 border-rose-500' : ''
                    }`}
                  />
                  {topic && (
                    <button
                      type="button"
                      onClick={() => setTopic('')}
                      aria-label={lang === 'bn' ? 'মুছুন' : 'Clear'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full app-surface-alt inline-flex items-center justify-center text-muted hover:text-primary cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {!isQuiz && !isFlash && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted mr-1">
                    {lang === 'bn' ? 'গভীরতা:' : 'Depth:'}
                  </span>
                  {([
                    { id: 'quick', bn: 'দ্রুত রিভিশন', en: 'Quick' },
                    { id: 'standard', bn: 'স্ট্যান্ডার্ড', en: 'Standard' },
                    { id: 'deep', bn: 'বোর্ড + অ্যাডমিশন', en: 'Board + Adm' },
                    { id: 'mega', bn: 'মেগা প্রজেক্ট', en: 'Mega' },
                  ] as const).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDepth(d.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-all ${
                        depth === d.id ? 'btn-primary' : 'app-surface-alt border app-border text-secondary'
                      }`}
                    >
                      {lang === 'bn' ? d.bn : d.en}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => void launchTool(activeToolMeta.id)}
                className="w-full py-3 px-4 rounded-2xl text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.985] shadow-md"
                style={{
                  background: `linear-gradient(135deg, ${activeToolMeta.accent}, ${activeToolMeta.accent}dd)`,
                  boxShadow: `0 10px 26px -10px ${activeToolMeta.accent}`,
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>{ctaLabel}</span>
              </button>
            </div>
          )}
        </div>

        {/* For Viva Coach: Open the strict real Board Sir Live Viva room directly! */}
        {isViva && (
          <div className="space-y-3">
            <StudioLiveViva
              topic={topic}
              subject={subjectLabel}
              lang={lang}
              profile={profile}
              questions={[]}
              onSaveToNotes={onSaveToNotes}
              showToast={showToast}
            />
            <div className="app-surface rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-primary">
                  {lang === 'bn' ? 'লিখিত প্র্যাকটিস প্রশ্নোত্তর ডেক লাগবে?' : 'Need a written Q&A practice deck?'}
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  {lang === 'bn'
                    ? 'ওপরে একটি টপিক লিখে বা বেছে নিয়ে বাটনে ট্যাপ করুন।'
                    : 'Enter or select a topic above, then tap to generate.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void launchTool('viva_coach')}
                className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'প্রশ্নোত্তর তৈরি করুন' : 'Generate Q&A Deck'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 max-w-3xl mx-auto w-full">
      {/* Studio Header Card — single-row header so Saved never wraps awkwardly on mobile */}
      {!selectedTool && !artifact && !busyTool && (
        <div className="app-surface rounded-3xl p-4 sm:p-5 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-2xl btn-primary inline-flex items-center justify-center shrink-0">
                <Sparkles className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-primary leading-tight truncate">
                  {lang === 'bn' ? 'এআই লার্নিং স্টুডিও' : 'AI Learning Studio'}
                </h2>
                <p className="text-[11px] text-muted truncate">
                  {lang === 'bn'
                    ? 'টপিক লিখুন ও পছন্দমতো টুল চালু করুন'
                    : 'Enter a topic & launch any tool'}
                </p>
              </div>
            </div>
            {library.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLibrary((v) => !v)}
                className="btn-secondary px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lang === 'bn' ? `সংরক্ষিত (${formatNum(library.length, 'bn')})` : `Saved (${library.length})`}
                </span>
              </button>
            )}
          </div>

          <div className="relative">
            <input
              ref={topicInputRef}
              type="text"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                lang === 'bn'
                  ? 'টপিক লিখুন (যেমন: নিউটনের গতিসূত্র, পর্যায় সারণি)...'
                  : 'Enter a topic (e.g. Newton Laws, Periodic Table)...'
              }
              className="app-input w-full px-4 py-2.5 pr-9 rounded-2xl text-sm"
            />
            {topic && (
              <button
                type="button"
                onClick={() => setTopic('')}
                aria-label={lang === 'bn' ? 'মুছুন' : 'Clear'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full app-surface-alt inline-flex items-center justify-center text-muted hover:text-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {([
                { id: 'quick', bn: 'দ্রুত', en: 'Quick' },
                { id: 'standard', bn: 'স্ট্যান্ডার্ড', en: 'Standard' },
                { id: 'deep', bn: 'বোর্ড + অ্যাডমিশন', en: 'Board + Adm' },
                { id: 'mega', bn: 'মেগা', en: 'Mega' },
              ] as const).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDepth(d.id)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-all whitespace-nowrap ${
                    depth === d.id ? 'btn-primary' : 'app-surface-alt border app-border text-secondary'
                  }`}
                >
                  {lang === 'bn' ? d.bn : d.en}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              {lang === 'bn' ? '∞ আনলিমিটেড' : '∞ Unlimited'}
            </span>
          </div>
        </div>
      )}

      {/* Saved Studio Library Drawer */}
      {showLibrary && !busyTool && !selectedTool && (
        <div className="app-surface rounded-3xl p-4 space-y-2.5 animate-page-in">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
              {lang === 'bn' ? 'আগের তৈরি স্টুডিও আইটেম' : 'Saved Studio Library'}
            </p>
            <button
              type="button"
              onClick={() => setShowLibrary(false)}
              className="btn-secondary w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-60 overflow-y-auto no-scrollbar">
            {library.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2 app-surface-alt border app-border"
              >
                <button
                  type="button"
                  onClick={() => {
                    stopAllAudio();
                    setArtifact(entry.artifact);
                    setSelectedTool(null);
                    setError(null);
                    setTopic(entry.topic);
                    setFullPodcastUrl(null);
                    setShowLibrary(false);
                  }}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <p className="text-xs font-bold text-primary truncate">{entry.artifact.title}</p>
                  <p className="text-[10px] text-muted uppercase tracking-wide">{entry.artifact.type.replace('_', ' ')}</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = library.filter((x) => x.id !== entry.id);
                    setLibrary(next);
                    saveLibrary(profile?.uid, next);
                  }}
                  className="text-muted hover:text-rose-500 p-1 cursor-pointer"
                  aria-label="Delete saved item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div
          className="glass-notification rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2"
          style={{ color: 'var(--status-err)', borderColor: 'var(--status-err)' }}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss"
            className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {busyTool ? (
        <div className="app-surface rounded-3xl p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-[var(--accent-soft)]">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent)' }} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-primary">
              {lang === 'bn' ? 'দ্রুত স্টুডিও কনটেন্ট তৈরি হচ্ছে...' : 'Building your Studio experience...'}
            </p>
            <p className="text-[11px] text-muted truncate max-w-xs mx-auto">
              {topic.trim() || (lang === 'bn' ? 'কয়েক সেকেন্ডেই প্রস্তুত হবে' : 'Ready in seconds')}
            </p>
          </div>
          <div className="glass-loader-bar h-2 rounded-full max-w-xs mx-auto" />
          <button
            type="button"
            onClick={() => {
              genAbortRef.current?.abort();
              genAbortRef.current = null;
              setBusyTool(null);
            }}
            className="btn-secondary px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            {lang === 'bn' ? 'বাতিল করুন' : 'Cancel'}
          </button>
        </div>
      ) : artifact ? (
        renderArtifactViewer()
      ) : selectedTool ? (
        renderToolLaunchView()
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {STUDIO_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openToolSetup(item.id)}
                className="ai-studio-card group rounded-3xl p-4 sm:p-5 text-left flex flex-col justify-between gap-3.5 cursor-pointer relative overflow-hidden min-h-[144px]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-20 blur-xl transition-opacity duration-200 group-hover:opacity-35"
                  style={{ background: item.accent }}
                />
                <div className="flex items-start justify-between gap-2 w-full relative">
                  <div
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl inline-flex items-center justify-center text-white shadow-md shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{
                      background: `linear-gradient(135deg, ${item.accent}, ${item.accent}cc)`,
                      boxShadow: `0 8px 20px -8px ${item.accent}99`,
                    }}
                  >
                    <Icon className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  {(item.badgeBn || item.badgeEn) ? (
                    <span
                      className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 text-white"
                      style={{ background: item.accent }}
                    >
                      {lang === 'bn' ? item.badgeBn : item.badgeEn}
                    </span>
                  ) : (
                    <ArrowUpRight className="w-4 h-4 text-muted opacity-40 group-hover:opacity-90 transition-opacity shrink-0 mt-1" />
                  )}
                </div>
                <div className="space-y-1 min-w-0 relative">
                  <p className="text-sm sm:text-[15px] font-extrabold text-primary leading-tight">
                    {lang === 'bn' ? item.bn : item.en}
                  </p>
                  <p className="text-[11px] sm:text-xs text-muted leading-snug line-clamp-2">
                    {lang === 'bn' ? item.descBn : item.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
