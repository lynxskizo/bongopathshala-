import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Gauge,
  Loader2,
  Mic,
  Minimize2,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { api } from '../services/api';
import {
  useExpressiveVoice,
  VOICE_EMOTIONS,
  VOICE_PERSONAS,
  type HumanVoiceId,
  type VoiceEmotion,
} from '../hooks/useExpressiveVoice';
import { useGeminiLiveCall } from '../hooks/useGeminiLiveCall';
import type { VoiceLangCode } from '../utils/speechFormatter';

export interface LynxActionPayload {
  type: string;
  section?: string;
  topic?: string;
  subject?: string;
  count?: number;
  description?: string;
  scope?: 'all' | 'daily' | 'weekly' | 'today';
  match?: string;
  done?: boolean;
  time?: string;
  endTime?: string;
  daysOfWeek?: number[];
  replace?: boolean;
  durationMinutes?: number;
  alarmEnabled?: boolean;
  status?: 'completed' | 'revising' | 'reading' | 'not_started';
  priority?: 'high' | 'medium' | 'low';
  mode?: 'daily' | 'weekly' | 'today' | 'light' | 'dark';
  chapter?: string;
  title?: string;
  date?: string;
  dueDate?: string;
  category?: string;
  query?: string;
  themeId?: string;
  lang?: 'bn' | 'en';
  minutes?: number;
  voiceId?: string;
  emotion?: string;
  prompt?: string;
  noteContent?: string;
  speed?: number;
  studioTool?: string;
  taskId?: string;
}

interface LynxHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface LynxVoiceAssistantProps {
  lang: 'bn' | 'en';
  currentSection: string;
  studentContext: {
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
  };
  appSnapshot?: string;
  onExecuteAction: (action: LynxActionPayload) => Promise<string | void> | string | void;
  bottomOffsetClass?: string;
}

const LANG_OPTIONS: { value: 'auto' | VoiceLangCode; label: string }[] = [
  { value: 'auto', label: 'Auto (All)' },
  { value: 'bn-BD', label: 'বাংলা (BN)' },
  { value: 'en-US', label: 'English (EN)' },
  { value: 'hi-IN', label: 'हिन्दी (HI)' },
  { value: 'ar-SA', label: 'العربية (AR)' },
  { value: 'ur-PK', label: 'اردو (UR)' },
  { value: 'ja-JP', label: '日本語 (JA)' },
  { value: 'es-ES', label: 'Español (ES)' },
  { value: 'fr-FR', label: 'Français (FR)' },
];

const ROAM_STORAGE_KEY = 'bp_lynx_roam_v1';
const ROBO_SIZE = 42;
const SILENCE_WAIT_MS = 1000;
type VoiceFocusMode = 'assistant' | 'quiz' | 'tutor_handoff';

// Hide the roaming Mini Robo in exams and important focused/account sections
const HIDDEN_ROBO_SECTIONS = new Set<string>([
  'exams',
  'question-bank',
  'test-papers',
  'ai-tutor',
  'admin',
  'profile',
  'settings',
]);

type RoboMood =
  | 'happy'
  | 'shy'
  | 'curious'
  | 'sleepy'
  | 'excited'
  | 'listening'
  | 'thinking'
  | 'speaking';

function loadRoamPref(): boolean {
  try {
    const raw = localStorage.getItem(ROAM_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

const CLOSE_CMD_CLIENT_RE =
  /(?:^|\s)(?:বন্ধ\s*(?:হয়ে\s*|হয়ে\s*)?(?:যাও|হও|কর|করো|দাও)|চুপ\s*(?:হও|কর|করো|থাকো)|কল\s*(?:কাটো|কেটে\s*দাও|বন্ধ\s*করো)|(?:অ্যাসিস্ট্যান্ট|এআই|ভয়েস|ভয়েস|মিনি\s*রোবো|নিজে)\s*বন্ধ|বিদায়|বিদায়|bondho\s*(?:hoye\s*)?(?:jao|ho|koro|dao)|chup\s*(?:koro|ho|thako)|call\s*(?:kato|cut|bondho|stop)|assistant\s*(?:off|bondho|close)|close\s+(?:the\s+)?(?:assistant|voice|lynx|robo|yourself)|turn\s+off(?:\s+yourself)?|shut\s*(?:up|down)|stop\s+(?:listening|talking|voice|call)|end\s+(?:the\s+)?call|exit\s+assistant)(?:[.!?\s]*)$/i;
const SHORT_CLOSE_CLIENT_RE = /^(?:বন্ধ|close|exit|quit|bye|goodbye|stop|shut\s*down|turn\s*off)[.!?\s]*$/i;
const NON_CLOSE_QUESTION_RE =
  /(\?|কী\s*হবে|কি\s*হবে|কেন|কীভাবে|কিভাবে|কাকে\s*বলে|ব্যাখ্যা|সংজ্ঞা|what\s+if|why|how\s+to|explain|meaning|circuit|switch|tag|file|html)/i;

function isCloseCommandClient(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean || clean.length > 90) return false;
  if (NON_CLOSE_QUESTION_RE.test(clean)) return false;
  if (SHORT_CLOSE_CLIENT_RE.test(clean)) return true;
  return CLOSE_CMD_CLIENT_RE.test(clean);
}

function getViewportSize() {
  if (typeof window === 'undefined') return { vw: 375, vh: 700 };
  const vv = window.visualViewport;
  return {
    vw: Math.round(vv?.width ?? window.innerWidth),
    vh: Math.round(vv?.height ?? window.innerHeight),
  };
}

function getSafeBounds() {
  if (typeof window === 'undefined') {
    return { minX: 12, maxX: 300, minY: 72, maxY: 500 };
  }
  const { vw, vh } = getViewportSize();
  const isMobile = vw < 1024;
  return {
    minX: 12,
    maxX: Math.max(16, vw - ROBO_SIZE - 12),
    minY: isMobile ? 76 : 20,
    maxY: Math.max(96, vh - ROBO_SIZE - (isMobile ? 96 : 24)),
  };
}

function clampPos(x: number, y: number) {
  const b = getSafeBounds();
  return {
    x: Math.max(b.minX, Math.min(b.maxX, x)),
    y: Math.max(b.minY, Math.min(b.maxY, y)),
  };
}

function pickInitialPos() {
  const b = getSafeBounds();
  return { x: b.maxX, y: b.maxY };
}

function pickRandomPos(prev: { x: number; y: number }) {
  const b = getSafeBounds();
  const spanX = Math.max(1, b.maxX - b.minX);
  const spanY = Math.max(1, b.maxY - b.minY);
  let nextX = prev.x;
  let nextY = prev.y;
  for (let i = 0; i < 6; i++) {
    const candX = b.minX + Math.random() * spanX;
    const candY = b.minY + Math.random() * spanY;
    const dist = Math.hypot(candX - prev.x, candY - prev.y);
    nextX = candX;
    nextY = candY;
    if (dist > Math.min(spanX, spanY) * 0.35) break;
  }
  return clampPos(nextX, nextY);
}

const MiniRoboIcon: React.FC<{
  mood: RoboMood;
  facingLeft: boolean;
  peekingSide: 'none' | 'left' | 'right';
}> = ({ mood, facingLeft, peekingSide }) => {
  const eyeColor =
    mood === 'listening'
      ? '#fb7185'
      : mood === 'speaking'
      ? '#38bdf8'
      : mood === 'thinking'
      ? '#fbbf24'
      : mood === 'shy'
      ? '#f9a8d4'
      : mood === 'excited'
      ? '#6ee7b7'
      : mood === 'sleepy'
      ? '#c4b5fd'
      : '#67e8f9';
  const antennaColor =
    mood === 'listening'
      ? '#f43f5e'
      : mood === 'speaking'
      ? '#38bdf8'
      : mood === 'thinking'
      ? '#f59e0b'
      : mood === 'excited'
      ? '#34d399'
      : '#a5f3fc';

  const peekTilt =
    peekingSide === 'left'
      ? 'rotate(18deg)'
      : peekingSide === 'right'
      ? 'rotate(-18deg)'
      : mood === 'curious'
      ? 'rotate(-6deg)'
      : 'rotate(0deg)';

  return (
    <div
      className={`lynx-robo-float relative w-full h-full flex items-center justify-center transition-transform duration-500 ${
        mood === 'speaking'
          ? 'lynx-robo-speaking'
          : mood === 'listening'
          ? 'lynx-robo-listening'
          : ''
      }`}
      style={{ transform: peekTilt }}
    >
      {(mood === 'listening' || mood === 'speaking' || mood === 'thinking') && (
        <span
          className="lynx-robo-ring absolute -inset-1 rounded-full pointer-events-none"
          style={{
            borderColor:
              mood === 'listening'
                ? 'rgba(251, 113, 133, 0.85)'
                : mood === 'thinking'
                ? 'rgba(251, 191, 36, 0.85)'
                : 'rgba(56, 189, 248, 0.9)',
          }}
        />
      )}

      {/* Compact 42px liquid-glass robot badge */}
      <div className="relative w-[42px] h-[42px] rounded-[16px] lynx-orb flex items-center justify-center shadow-xl overflow-visible select-none">
        {mood === 'sleepy' && (
          <span className="absolute -top-2 -right-1 text-[9px] font-bold text-indigo-200 animate-pulse pointer-events-none">
            z
          </span>
        )}
        <svg
          viewBox="0 0 64 64"
          className="w-9 h-9 transition-transform duration-500"
          style={{ transform: facingLeft ? 'scaleX(-1)' : 'scaleX(1)' }}
          aria-hidden="true"
        >
          <line x1="32" y1="8" x2="32" y2="17" stroke="rgba(255,255,255,0.88)" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="32" cy="7.5" r="3.8" fill={antennaColor} />
          <rect x="8" y="29" width="5" height="12" rx="2.5" fill="rgba(255,255,255,0.82)" />
          <rect x="51" y="29" width="5" height="12" rx="2.5" fill="rgba(255,255,255,0.82)" />
          <rect x="13" y="18" width="38" height="32" rx="12" fill="rgba(255,255,255,0.96)" />
          <path d="M19 22.5 C25 20.2, 39 20.2, 45 22.5" stroke="rgba(255,255,255,0.95)" strokeWidth="2" strokeLinecap="round" fill="none" />
          <rect x="18" y="24" width="28" height="20" rx="8" fill="#0f172a" />

          {/* Shy / Excited rosy cheeks */}
          {(mood === 'shy' || mood === 'excited' || mood === 'happy') && (
            <>
              <ellipse cx="22.5" cy="36.2" rx="2.6" ry="1.4" fill="#f472b6" opacity={mood === 'shy' ? 0.72 : 0.35} />
              <ellipse cx="41.5" cy="36.2" rx="2.6" ry="1.4" fill="#f472b6" opacity={mood === 'shy' ? 0.72 : 0.35} />
            </>
          )}

          {/* Expressive Eyes */}
          <g className={mood === 'sleepy' ? '' : 'lynx-robo-eye-blink'} style={{ transformOrigin: '32px 32px' }}>
            {mood === 'sleepy' ? (
              <>
                <path d="M23 32.5 Q26 35 29 32.5" stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M35 32.5 Q38 35 41 32.5" stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
              </>
            ) : mood === 'excited' ? (
              <>
                <path d="M23 33 L26 29.5 L29 33" stroke={eyeColor} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d="M35 33 L38 29.5 L41 33" stroke={eyeColor} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </>
            ) : (
              <>
                <circle cx={peekingSide === 'left' ? 27.5 : peekingSide === 'right' ? 24.5 : 26} cy="31.8" r={mood === 'curious' ? 4.0 : mood === 'listening' ? 3.8 : 3.2} fill={eyeColor} />
                <circle cx={peekingSide === 'left' ? 39.5 : peekingSide === 'right' ? 36.5 : 38} cy="31.8" r={mood === 'curious' ? 2.9 : mood === 'listening' ? 3.8 : 3.2} fill={eyeColor} />
                <circle cx="27.2" cy="30.5" r="1.1" fill="#ffffff" />
                <circle cx="39.2" cy="30.5" r="1.1" fill="#ffffff" />
              </>
            )}
          </g>

          {/* Expressive Mouth */}
          {mood === 'speaking' ? (
            <rect x="25.5" y="38.2" width="13" height="3.2" rx="1.6" fill="#38bdf8" className="lynx-robo-mouth" />
          ) : mood === 'listening' ? (
            <circle cx="32" cy="39.6" r="2.2" fill="#fb7185" />
          ) : mood === 'thinking' ? (
            <line x1="27" y1="39.6" x2="37" y2="39.6" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
          ) : mood === 'curious' ? (
            <circle cx="32" cy="39.5" r="1.8" fill="#67e8f9" />
          ) : mood === 'shy' ? (
            <path d="M29 39.2 Q32 41 35 39.2" stroke="#f9a8d4" strokeWidth="2" strokeLinecap="round" fill="none" />
          ) : mood === 'excited' ? (
            <path d="M26 37.8 Q32 43.4 38 37.8 Z" fill="#6ee7b7" />
          ) : (
            <path d="M27 38.6 Q32 42.4 37 38.6" stroke="#67e8f9" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          )}

          <rect x="21" y="51" width="8" height="4.5" rx="2.25" fill="rgba(255,255,255,0.86)" />
          <rect x="35" y="51" width="8" height="4.5" rx="2.25" fill="rgba(255,255,255,0.86)" />
        </svg>
      </div>
    </div>
  );
};

export const LynxVoiceAssistant: React.FC<LynxVoiceAssistantProps> = ({
  lang,
  currentSection,
  studentContext,
  appSnapshot,
  onExecuteAction,
}) => {
  const isBn = lang === 'bn';
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceFocusMode>('assistant');
  const [roamEnabled, setRoamEnabled] = useState<boolean>(loadRoamPref);
  const [inputText, setInputText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [lastEmotion, setLastEmotion] = useState<VoiceEmotion>('warm_mentor');
  const [recentExecutedActions, setRecentExecutedActions] = useState<string[]>([]);
  const [actionsPending, setActionsPending] = useState(false);
  const [hasTurnActivity, setHasTurnActivity] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Roaming, hide-and-seek, mood & dragging state for Mini Robo
  const [roboPos, setRoboPos] = useState<{ x: number; y: number }>(pickInitialPos);
  const [facingLeft, setFacingLeft] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [idleMood, setIdleMood] = useState<RoboMood>('happy');
  const [peekingSide, setPeekingSide] = useState<'none' | 'left' | 'right'>('none');
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, originX: 0, originY: 0, moved: false });

  const liveModeRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thinkingRef = useRef(false);
  // Silent conversational context for backend multi-turn memory ONLY (never rendered as text chat)
  const historyRef = useRef<LynxHistoryTurn[]>([]);

  const voice = useExpressiveVoice(lang);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  liveModeRef.current = liveMode;
  thinkingRef.current = thinking;

  const liveInputBufRef = useRef('');
  const liveOutputBufRef = useRef('');
  const liveFallbackActiveRef = useRef(false);
  const recentToolActionsRef = useRef<Map<string, number>>(new Map());
  const lastToolActionAtRef = useRef(0);
  const lastContextSigRef = useRef('');
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleCloseRef = useRef<() => void>(() => {});
  const onExecuteActionRef = useRef(onExecuteAction);
  onExecuteActionRef.current = onExecuteAction;

  const pushSilentHistory = useCallback((role: 'user' | 'assistant', content: string) => {
    const clean = content.trim();
    if (!clean) return;
    historyRef.current = [...historyRef.current, { role, content: clean.slice(0, 600) }].slice(-8);
    setHasTurnActivity(true);
  }, []);

  const liveCall = useGeminiLiveCall({
    onInputTranscript: (text) => {
      setThinking(false);
      thinkingRef.current = false;
      liveInputBufRef.current = `${liveInputBufRef.current} ${text}`.trim().slice(-240);
      if (isCloseCommandClient(liveInputBufRef.current)) {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => {
          closeTimerRef.current = null;
          handleCloseRef.current();
        }, 700);
      }
    },
    onOutputTranscript: (text) => {
      setThinking(false);
      thinkingRef.current = false;
      liveOutputBufRef.current = `${liveOutputBufRef.current} ${text}`.trim().slice(-500);
    },
    onTurnComplete: () => {
      if (liveInputBufRef.current) pushSilentHistory('user', liveInputBufRef.current);
      if (liveOutputBufRef.current) pushSilentHistory('assistant', liveOutputBufRef.current);
      liveInputBufRef.current = '';
      liveOutputBufRef.current = '';
      setThinking(false);
      thinkingRef.current = false;
    },
    onToolCall: async (action) => {
      lastToolActionAtRef.current = Date.now();
      if (action.type === 'close_assistant') {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => {
          closeTimerRef.current = null;
          handleCloseRef.current();
        }, 450);
        return isBn ? 'অ্যাসিস্ট্যান্ট বন্ধ করা হচ্ছে' : 'Closing assistant';
      }
      const actionKey = JSON.stringify(action);
      const now = Date.now();
      const prevAt = recentToolActionsRef.current.get(actionKey) || 0;
      if (now - prevAt < 4500) {
        return 'Already completed silently. Confirm once or stay silent.';
      }
      recentToolActionsRef.current.set(actionKey, now);

      setActionsPending(true);
      try {
        const feedback = await onExecuteActionRef.current(action);
        const label = typeof feedback === 'string' && feedback.trim() ? feedback.trim() : `Done: ${action.type}`;
        setRecentExecutedActions((prev) => [label, ...prev.filter((p) => p !== label)].slice(0, 4));
        setHasTurnActivity(true);
        return label;
      } finally {
        setActionsPending(false);
      }
    },
  });
  const liveCallRef = useRef(liveCall);
  liveCallRef.current = liveCall;

  // Keep open screen / app snapshot synced with active Gemini Live call (debounced & muted around active turns)
  useEffect(() => {
    if (!liveCall.isConnected) {
      lastContextSigRef.current = '';
      return;
    }
    const payload = {
      voiceId: voice.prefs.voiceId,
      emotion: voice.prefs.emotion,
      language: voice.prefs.language,
      currentSection,
      classLevel: studentContext.classLevel,
      group: studentContext.group,
      board: studentContext.board,
      targetExam: studentContext.targetExam,
      appSnapshot,
    };
    const sig = JSON.stringify(payload);
    if (sig === lastContextSigRef.current) return;

    const timer = window.setTimeout(() => {
      if (!liveCallRef.current.isConnected) return;
      if (liveCallRef.current.isAiSpeaking || thinkingRef.current) return;
      if (Date.now() - lastToolActionAtRef.current < 1800) return;
      lastContextSigRef.current = sig;
      liveCallRef.current.sendContext(payload);
    }, 950);

    return () => window.clearTimeout(timer);
  }, [
    appSnapshot,
    currentSection,
    liveCall.isConnected,
    liveCall.isAiSpeaking,
    studentContext.board,
    studentContext.classLevel,
    studentContext.group,
    studentContext.targetExam,
    voice.prefs.emotion,
    voice.prefs.language,
    voice.prefs.voiceId,
  ]);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  // Pre-warm browser voice list so fallback speech sounds natural on the very first turn
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  // Listen to voice-command persona & speed updates dispatched from App.tsx
  useEffect(() => {
    const onPersonaEvent = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          voiceId?: string;
          emotion?: string;
          rate?: number;
          autoSpeak?: boolean;
          useCloudTTS?: boolean;
          roam?: boolean;
        }>
      ).detail;
      if (!detail) return;
      const patch: Partial<{
        voiceId: HumanVoiceId;
        emotion: VoiceEmotion;
        rate: number;
        autoSpeak: boolean;
        useCloudTTS: boolean;
      }> = {};
      if (detail.voiceId && VOICE_PERSONAS.some((p) => p.id === detail.voiceId)) {
        patch.voiceId = detail.voiceId as HumanVoiceId;
      }
      if (detail.emotion && VOICE_EMOTIONS.some((e) => e.id === detail.emotion)) {
        patch.emotion = detail.emotion as VoiceEmotion;
      }
      if (typeof detail.rate === 'number' && Number.isFinite(detail.rate)) {
        patch.rate = Math.max(0.75, Math.min(1.35, Number(detail.rate)));
      }
      if (typeof detail.autoSpeak === 'boolean') {
        patch.autoSpeak = detail.autoSpeak;
      }
      if (typeof detail.useCloudTTS === 'boolean') {
        patch.useCloudTTS = detail.useCloudTTS;
      }
      if (typeof detail.roam === 'boolean') {
        handleToggleRoam(detail.roam);
      }
      if (Object.keys(patch).length > 0) {
        voiceRef.current.updatePrefs(patch);
      }
    };
    window.addEventListener('bp-lynx-voice-prefs', onPersonaEvent);
    return () => window.removeEventListener('bp-lynx-voice-prefs', onPersonaEvent);
  }, []);

  // Keep Mini Robo strictly inside viewport bounds on resize / rotation / virtual keyboard
  useEffect(() => {
    const onResize = () => {
      setRoboPos((prev) => clampPos(prev.x, prev.y));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, []);

  // Autonomous roaming, expressive mood cycling, and playful hide-and-seek edge peeking (strictly inside viewport)
  const isRoboHiddenInSection = HIDDEN_ROBO_SECTIONS.has(currentSection);

  useEffect(() => {
    if (!roamEnabled || open || minimized || liveMode || isDragging || isRoboHiddenInSection) {
      setPeekingSide('none');
      if (minimized || liveMode) {
        setRoboPos((prev) => clampPos(prev.x, prev.y));
      }
      return;
    }

    const moodPool: RoboMood[] = ['happy', 'curious', 'excited', 'sleepy', 'happy'];
    let tick = 0;

    const kickoff = window.setTimeout(() => {
      setPeekingSide('none');
      setRoboPos((prev) => {
        const next = pickRandomPos(prev);
        setFacingLeft(next.x < prev.x);
        return next;
      });
    }, 1800);

    const id = window.setInterval(() => {
      tick += 1;
      // Every 3rd turn play hide-and-seek by peeking shyly right inside the left/right border
      if (tick % 3 === 0) {
        const b = getSafeBounds();
        const hideLeft = Math.random() > 0.5;
        setPeekingSide(hideLeft ? 'left' : 'right');
        setIdleMood('shy');
        setFacingLeft(!hideLeft);
        setRoboPos((prev) => ({
          x: hideLeft ? Math.max(6, b.minX - 4) : Math.min(b.maxX + 4, getViewportSize().vw - ROBO_SIZE - 6),
          y: Math.max(b.minY, Math.min(b.maxY, prev.y + (Math.random() - 0.5) * 90)),
        }));
      } else {
        setPeekingSide('none');
        setIdleMood(moodPool[tick % moodPool.length]);
        setRoboPos((prev) => {
          const next = pickRandomPos(prev);
          setFacingLeft(next.x < prev.x);
          return next;
        });
      }
    }, 5200);

    return () => {
      window.clearTimeout(kickoff);
      window.clearInterval(id);
    };
  }, [roamEnabled, open, minimized, liveMode, isDragging, isRoboHiddenInSection]);

  const runActionsAsync = useCallback(
    (pendingActions: LynxActionPayload[]): boolean => {
      if (!pendingActions.length) {
        setActionsPending(false);
        return false;
      }
      const shouldCloseAfter = pendingActions.some((a) => a.type === 'close_assistant');
      setActionsPending(true);
      setRecentExecutedActions([]);
      void (async () => {
        const executedLabels: string[] = [];
        for (const act of pendingActions) {
          if (act.type === 'close_assistant') {
            continue;
          }
          try {
            const feedback = await onExecuteActionRef.current(act);
            if (typeof feedback === 'string' && feedback.trim()) {
              const cleanLabel = feedback.trim();
              if (!executedLabels.includes(cleanLabel)) {
                executedLabels.push(cleanLabel);
              }
              setRecentExecutedActions(executedLabels.slice(0, 4));
            }
          } catch {
            // continue executing remaining actions in multi-tasking sequence
          }
        }
        setActionsPending(false);
      })();
      return shouldCloseAfter;
    },
    []
  );

  const resumeLiveListeningNow = useCallback(() => {
    if (liveModeRef.current && !thinkingRef.current && voiceRef.current.micPermission !== 'denied') {
      voiceRef.current.setLiveCallPaused(false);
    }
  }, []);

  const handleSend = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean || thinkingRef.current) return;
      clearResumeTimer();
      setInputText('');
      setStatusNote(null);

      // Pause fallback mic detection while thinking & speaking so AI never echoes itself
      voiceRef.current.setLiveCallPaused(true);
      voiceRef.current.stopSpeaking();

      if (isCloseCommandClient(clean)) {
        handleCloseRef.current();
        return;
      }

      if (liveCallRef.current.isConnected) {
        liveInputBufRef.current = '';
        liveOutputBufRef.current = '';
        setThinking(true);
        thinkingRef.current = true;
        if (liveCallRef.current.sendText(clean)) {
          return;
        }
      }

      const nextHistory = [...historyRef.current, { role: 'user' as const, content: clean }].slice(-8);
      pushSilentHistory('user', clean);
      setThinking(true);
      thinkingRef.current = true;

      try {
        const res = await api.sendLynxCommand({
          transcript: clean,
          language: voiceRef.current.prefs.language,
          currentSection,
          classLevel: studentContext.classLevel,
          group: studentContext.group,
          board: studentContext.board,
          targetExam: studentContext.targetExam,
          appSnapshot,
          history: nextHistory,
        });

        const pendingActions = res.actions || [];
        if (res.emotion) setLastEmotion(res.emotion);
        pushSilentHistory('assistant', res.reply);
        setThinking(false);
        thinkingRef.current = false;

        const shouldCloseAfter = runActionsAsync(pendingActions);

        if (shouldCloseAfter) {
          handleCloseRef.current();
          return;
        }

        if (voiceRef.current.prefs.autoSpeak) {
          void voiceRef.current.speak(res.reply, {
            key: `lynx-${Date.now()}`,
            emotion: res.emotion,
            langOverride:
              voiceRef.current.prefs.language !== 'auto'
                ? voiceRef.current.prefs.language
                : (res.detectedLang as VoiceLangCode) || 'auto',
            onEnd: () => {
              clearResumeTimer();
              resumeTimerRef.current = setTimeout(resumeLiveListeningNow, 480);
            },
          });
        } else {
          resumeLiveListeningNow();
        }
        return;
      } catch (err) {
        setStatusNote(
          err instanceof Error
            ? err.message
            : isBn
            ? 'এখন সংযোগে সমস্যা হচ্ছে, একটু পর আবার বলুন।'
            : 'Connection hiccup — please try again in a moment.'
        );
        resumeLiveListeningNow();
      } finally {
        setThinking(false);
        thinkingRef.current = false;
      }
    },
    [appSnapshot, clearResumeTimer, currentSection, isBn, pushSilentHistory, resumeLiveListeningNow, runActionsAsync, studentContext]
  );

  const handleAudioTurn = useCallback(
    async (audioBase64: string, mimeType: string) => {
      if (thinkingRef.current || !liveModeRef.current) return;
      clearResumeTimer();
      setStatusNote(null);
      voiceRef.current.setLiveCallPaused(true);

      const recentHistory = historyRef.current.slice(-6);

      setThinking(true);
      thinkingRef.current = true;

      try {
        const res = await api.sendLynxVoiceTurn({
          audioBase64,
          mimeType,
          language: voiceRef.current.prefs.language,
          currentSection,
          classLevel: studentContext.classLevel,
          group: studentContext.group,
          board: studentContext.board,
          targetExam: studentContext.targetExam,
          appSnapshot,
          history: recentHistory,
        });

        setThinking(false);
        thinkingRef.current = false;

        // Ignore fans, bumps, taps, or silence silently and keep the live call open!
        if (res.isNoise || !res.transcript?.trim()) {
          resumeLiveListeningNow();
          return;
        }

        const pendingActions = res.actions || [];
        if (res.emotion) setLastEmotion(res.emotion);
        pushSilentHistory('user', res.transcript.trim());
        pushSilentHistory('assistant', res.reply);

        // Run app actions in parallel so voice reply starts immediately with zero delay
        const shouldCloseAfter = runActionsAsync(pendingActions) || isCloseCommandClient(res.transcript);

        if (shouldCloseAfter) {
          if (voiceRef.current.prefs.autoSpeak && res.reply) {
            void voiceRef.current.speak(res.reply, {
              key: `lynx-close-${Date.now()}`,
              emotion: res.emotion,
              langOverride:
                voiceRef.current.prefs.language !== 'auto'
                  ? voiceRef.current.prefs.language
                  : (res.detectedLang as VoiceLangCode) || 'auto',
              onEnd: () => handleCloseRef.current(),
            });
          } else {
            handleCloseRef.current();
          }
          return;
        }

        if (voiceRef.current.prefs.autoSpeak) {
          void voiceRef.current.speak(res.reply, {
            key: `lynx-${Date.now()}`,
            emotion: res.emotion,
            langOverride:
              voiceRef.current.prefs.language !== 'auto'
                ? voiceRef.current.prefs.language
                : (res.detectedLang as VoiceLangCode) || 'auto',
            onEnd: () => {
              clearResumeTimer();
              resumeTimerRef.current = setTimeout(resumeLiveListeningNow, 480);
            },
          });
        } else {
          resumeLiveListeningNow();
        }
      } catch (err) {
        setThinking(false);
        thinkingRef.current = false;
        setStatusNote(
          err instanceof Error
            ? err.message
            : isBn
            ? 'কথা বুঝতে সমস্যা হয়েছে, আবার বলুন।'
            : 'Could not catch that — please speak again.'
        );
        clearResumeTimer();
        resumeTimerRef.current = setTimeout(resumeLiveListeningNow, 450);
      }
    },
    [appSnapshot, clearResumeTimer, currentSection, isBn, pushSilentHistory, resumeLiveListeningNow, runActionsAsync, studentContext]
  );

  const handleAudioTurnRef = useRef(handleAudioTurn);
  handleAudioTurnRef.current = handleAudioTurn;

  useEffect(() => {
    return () => {
      clearResumeTimer();
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [clearResumeTimer]);

  const startRestFallbackCall = useCallback(() => {
    liveFallbackActiveRef.current = true;
    void voiceRef.current
      .startLiveCall((audioBase64, mimeType) => void handleAudioTurnRef.current(audioBase64, mimeType), {
        silenceMs: SILENCE_WAIT_MS,
        onBargeIn: () => {
          clearResumeTimer();
          voiceRef.current.stopSpeaking();
        },
      })
      .then((ok) => {
        if (!ok) {
          liveFallbackActiveRef.current = false;
          setLiveMode(false);
          liveModeRef.current = false;
        }
      });
  }, [clearResumeTimer]);

  const startContinuousTurn = useCallback(
    (_forceStart = true) => {
      clearResumeTimer();
      setStatusNote(null);
      liveFallbackActiveRef.current = false;
      liveInputBufRef.current = '';
      liveOutputBufRef.current = '';
      voiceRef.current.unlockAudio();
      voiceRef.current.stopSpeaking();
      voiceRef.current.endLiveCall();
      setLiveMode(true);
      liveModeRef.current = true;

      // Primary: Native Gemini Live API (gemini-4-live) — ultra-fast real human voice, zero beep, true barge-in!
      void liveCallRef.current
        .start({
          voiceId: voiceRef.current.prefs.voiceId,
          emotion: voiceRef.current.prefs.emotion,
          language: voiceRef.current.prefs.language,
          currentSection,
          classLevel: studentContext.classLevel,
          group: studentContext.group,
          board: studentContext.board,
          targetExam: studentContext.targetExam,
          appSnapshot,
        })
        .then((ok) => {
          if (!ok && liveModeRef.current) {
            // Permission denied? Do not loop fallback.
            if (/অনুমতি|blocked|permission/i.test(liveCallRef.current.error || '')) {
              setLiveMode(false);
              liveModeRef.current = false;
              setStatusNote(liveCallRef.current.error);
              return;
            }
            // Otherwise seamlessly fall back to universal 16kHz WAV REST voice turn!
            setStatusNote(
              isBn
                ? 'সাধারণ লাইভ মোড চালু হয়েছে।'
                : 'Switched to standard live voice mode.'
            );
            startRestFallbackCall();
          }
        });
    },
    [appSnapshot, clearResumeTimer, currentSection, isBn, startRestFallbackCall, studentContext]
  );

  const endCallSession = useCallback(() => {
    clearResumeTimer();
    liveFallbackActiveRef.current = false;
    liveInputBufRef.current = '';
    liveOutputBufRef.current = '';
    setLiveMode(false);
    liveModeRef.current = false;
    setThinking(false);
    thinkingRef.current = false;
    liveCallRef.current.stop();
    voiceRef.current.endLiveCall();
    voiceRef.current.stopBargeInMonitor();
    voiceRef.current.stopListening();
    voiceRef.current.stopSpeaking();
  }, [clearResumeTimer]);

  const handleMicToggle = () => {
    if (liveMode && liveCall.isConnected) {
      if (liveCall.isAiSpeaking) {
        liveCall.interruptAi();
        return;
      }
      endCallSession();
      return;
    }
    if (liveMode && voice.isLiveCallActive) {
      if (voice.isUserSpeaking) {
        voice.flushLiveUtterance();
        return;
      }
      if (voice.isSpeaking) {
        voice.stopSpeaking();
        voice.setLiveCallPaused(false);
        return;
      }
      endCallSession();
      return;
    }
    startContinuousTurn(true);
  };

  const handleToggleLiveMode = () => {
    if (liveMode) {
      endCallSession();
    } else {
      startContinuousTurn(true);
    }
  };

  const handleMinimize = () => {
    setOpen(false);
    setMinimized(true);
  };

  const handleClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    endCallSession();
    setMinimized(false);
    setOpen(false);
    setRoboPos((prev) => clampPos(prev.x, prev.y));
  }, [endCallSession]);
  handleCloseRef.current = handleClose;

  const handleToggleRoam = (enabled: boolean) => {
    setRoamEnabled(enabled);
    try {
      localStorage.setItem(ROAM_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  // Pointer drag + tap handler for the roaming Mini Robo
  const handleRoboPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: roboPos.x,
      originY: roboPos.y,
      moved: false,
    };
  };

  const handleRoboPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 8) {
      st.moved = true;
      setIsDragging(true);
    }
    if (st.moved) {
      const next = clampPos(st.originX + dx, st.originY + dy);
      setFacingLeft(dx < -2);
      setRoboPos(next);
    }
  };

  const handleRoboPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.active = false;
    setIsDragging(false);
    if (st.moved) return;

    // Pure tap! Restore if minimized with live session, or open + immediately listen!
    if (minimized) {
      setMinimized(false);
      setOpen(true);
      if (liveMode && !voice.isListening && !voice.isSpeaking && !thinking) {
        startContinuousTurn(true);
      }
    } else {
      setOpen(true);
      // Invoke startListening synchronously inside the tap gesture so Android/iOS mic popup shows immediately
      startContinuousTurn(true);
    }
  };

  const cycleVoiceSpeed = () => {
    const steps = [0.9, 1.0, 1.15, 1.3];
    const cur = voice.prefs.rate;
    const idx = steps.findIndex((s) => Math.abs(s - cur) < 0.06);
    const next = steps[(idx + 1) % steps.length];
    voice.updatePrefs({ rate: next });
  };

  const resetVoiceSession = () => {
    voice.stopSpeaking();
    historyRef.current = [];
    setRecentExecutedActions([]);
    setActionsPending(false);
    setHasTurnActivity(false);
    setStatusNote(null);
  };

  const quickChips =
    voiceMode === 'quiz'
      ? isBn
        ? [
            'আমাকে পদার্থবিজ্ঞান থেকে ৫টা মৌখিক প্রশ্ন করো',
            'চ্যাটে পদার্থবিজ্ঞান নিয়ে ৫টি কুইজ শুরু করো',
            'রসায়নের পর্যায় সারণি নিয়ে দ্রুত কুইজ নাও',
            'আমার উত্তর যাচাই করে নম্বর দাও',
          ]
        : [
            'Ask me 5 rapid oral Physics questions',
            'Start a 5-question chat quiz on Chemistry',
            'Quiz me orally on Periodic Table trends',
            'Grade my spoken answer concisely',
          ]
      : voiceMode === 'tutor_handoff'
      ? isBn
        ? [
            'স্লাইড ডেক বানাও: সালোকসংশ্লেষণ',
            'অডিও ওভারভিউ শোনাও: নিউটনের গতিসূত্র',
            'মাইন্ড ম্যাপ দেখাও: জৈব রসায়ন',
            'ওহমের সূত্র নিয়ে ইন্টারেক্টিভ সাইট বানাও',
          ]
        : [
            'Build a Slide Deck on Photosynthesis',
            'Play Audio Overview on Newton laws',
            'Show a Mind Map on Organic Chemistry',
            'Search web for SSC/HSC exam updates',
          ]
      : isBn
      ? [
          'ফিজিক্স অধ্যায় ৪ টাস্ক অ্যাড করো ও সকাল ৭টায় অ্যালার্ম দাও',
          'নোট সেভ করো: ওহমের সূত্র V = IR',
          'থিম ডার্ক করে ওশান মোডে দাও',
          'দৈনিক পড়ার লক্ষ্য ১৮০ মিনিট করো',
        ]
      : [
          'Add Physics task to Planner and 7 AM alarm',
          'Save note: Ohm law V = IR',
          'Switch theme to ocean dark mode',
          'Set daily study goal to 180 minutes',
        ];

  const emotionLabel = (e?: VoiceEmotion) => {
    const found = VOICE_EMOTIONS.find((x) => x.id === e);
    return found ? (isBn ? found.labelBn : found.labelEn) : isBn ? 'আন্তরিক' : 'Warm';
  };

  const isCallAiSpeaking = liveCall.isAiSpeaking || voice.isSpeaking;
  const isCallUserSpeaking = liveCall.isUserSpeaking || voice.isUserSpeaking;
  const activeMicLevel = liveCall.isConnected ? liveCall.micLevel : voice.micLevel;
  const isCallListening = liveCall.isConnected || voice.isListening;

  const roboMood: RoboMood = isCallAiSpeaking
    ? 'speaking'
    : liveCall.isConnecting || thinking || voice.isTranscribing || voice.isSynthesizing
    ? 'thinking'
    : isCallListening
    ? 'listening'
    : idleMood;

  const isActiveVoice = roboMood === 'listening' || roboMood === 'thinking' || roboMood === 'speaking';
  const hideFloatingRobo = open || (isRoboHiddenInSection && !isActiveVoice && !minimized);
  const { vw: curVw } = getViewportSize();
  const safeRoboPos = clampPos(roboPos.x, roboPos.y);
  const statusPillOnLeft = safeRoboPos.x > curVw * 0.42;
  const showFloatingPill = !open && !hideFloatingRobo && (minimized || liveMode || isActiveVoice);

  return (
    <>
      {/* Roaming Mini Robo Floating Trigger (42px anchored strictly inside viewport; pill floats beside without shifting Robo off-screen) */}
      <div
        className={`lynx-robo-wrap fixed left-0 top-0 z-[45] w-[42px] h-[42px] ${
          hideFloatingRobo ? 'opacity-0 pointer-events-none scale-75' : 'opacity-100 scale-100'
        }`}
        style={{
          transform: `translate3d(${Math.round(peekingSide !== 'none' ? roboPos.x : safeRoboPos.x)}px, ${Math.round(safeRoboPos.y)}px, 0)`,
          transition: isDragging
            ? 'none'
            : peekingSide !== 'none'
            ? 'transform 1.1s cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
            : 'transform 3.2s cubic-bezier(0.37, 0, 0.63, 1), opacity 180ms ease',
        }}
      >
        <button
          type="button"
          onPointerEnter={() => {
            if (peekingSide !== 'none') {
              setPeekingSide('none');
              setIdleMood('excited');
              setRoboPos((prev) => clampPos(prev.x, prev.y));
            }
          }}
          onPointerDown={(e) => {
            if (peekingSide !== 'none') {
              setPeekingSide('none');
              setIdleMood('excited');
            }
            handleRoboPointerDown(e);
          }}
          onPointerMove={handleRoboPointerMove}
          onPointerUp={handleRoboPointerUp}
          onPointerCancel={handleRoboPointerUp}
          className="relative w-[42px] h-[42px] rounded-[16px] p-0 border-0 bg-transparent cursor-grab active:cursor-grabbing touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          aria-label={isBn ? 'LynX AI মিনি রোবো চালু করুন' : 'Tap LynX AI Mini Robo to talk'}
          title={isBn ? 'ট্যাপ করে কথা বলুন • টেনে সরান' : 'Tap to talk • Drag to move'}
        >
          <MiniRoboIcon mood={roboMood} facingLeft={facingLeft} peekingSide={peekingSide} />
        </button>

        {showFloatingPill && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 liquid-glass rounded-full pl-2.5 pr-1.5 py-1 text-[11px] font-semibold text-primary flex items-center gap-1.5 shadow-lg whitespace-nowrap max-w-[calc(100vw-78px)] ${
              statusPillOnLeft ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'
            }`}
          >
            {isCallAiSpeaking ? (
              <button
                type="button"
                onClick={() => {
                  liveCall.interruptAi();
                  voice.stopSpeaking();
                }}
                className="flex items-center gap-1 cursor-pointer"
                aria-label={isBn ? 'ভয়েস থামান' : 'Stop voice'}
              >
                <AudioLines className="w-3.5 h-3.5 animate-pulse shrink-0" style={{ color: 'var(--accent)' }} />
                <span>LynX</span>
                <Square className="w-2.5 h-2.5 fill-current opacity-80 shrink-0" />
              </button>
            ) : liveCall.isConnecting || thinking || voice.isTranscribing ? (
              <button
                type="button"
                onClick={() => {
                  setMinimized(false);
                  setOpen(true);
                }}
                className="flex items-center gap-1 cursor-pointer"
              >
                <Loader2 className="w-3 h-3 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
                <span>{isBn ? 'ভাবছি…' : 'Thinking…'}</span>
              </button>
            ) : isCallListening ? (
              <button
                type="button"
                onClick={() => {
                  setMinimized(false);
                  setOpen(true);
                }}
                className="flex items-center gap-1.5 cursor-pointer"
              >
                <span className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${isCallUserSpeaking ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                <span>
                  {liveCall.isConnected
                    ? isCallUserSpeaking
                      ? isBn ? 'শুনছি…' : 'Hearing…'
                      : isBn ? 'লাইভ HD' : 'Live HD'
                    : voice.silenceSecondsLeft
                    ? `${isBn ? 'শুনছি' : 'Listening'} ${voice.silenceSecondsLeft}s`
                    : isBn
                    ? 'শুনছি…'
                    : 'Listening…'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMinimized(false);
                  setOpen(true);
                }}
                className="cursor-pointer"
              >
                {isBn ? 'লাইভ' : 'Live'}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClose();
              }}
              className="w-5 h-5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 inline-flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={isBn ? 'LynX বন্ধ করুন' : 'Close LynX'}
              title={isBn ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-3 h-3" strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>

      {/* Expanded Liquid-Glass LynX Voice Sheet */}
      {open && (
        <ModalPortal onClose={handleMinimize}>
          <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-1.5 sm:p-4">
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={handleMinimize}
              aria-hidden="true"
            />
            <div
              className="relative w-full max-w-full sm:max-w-lg max-h-[86dvh] flex flex-col rounded-[1.75rem] sm:rounded-[2rem] liquid-glass border app-border shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-6 duration-200"
              role="dialog"
              aria-modal="true"
              aria-label="LynX AI Voice Assistant"
            >
              {/* Header */}
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b app-border">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 lynx-orb ${
                      isCallListening || isCallAiSpeaking || thinking ? 'lynx-orb-active' : ''
                    }`}
                  >
                    {isCallListening || isCallAiSpeaking ? (
                      <AudioLines className="w-4 h-4 animate-pulse" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="text-sm font-extrabold text-primary truncate">LynX AI</h2>
                      <span className="text-[11px] font-semibold text-muted shrink-0">
                        ·{' '}
                        {liveCall.isConnected
                          ? isBn ? 'লাইভ HD' : 'Live HD'
                          : liveCall.isConnecting
                          ? isBn ? 'যুক্ত হচ্ছে…' : 'Connecting…'
                          : liveMode
                          ? isBn ? 'লাইভ কল' : 'Live Call'
                          : isBn ? 'ভয়েস এআই' : 'Voice AI'}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted truncate flex items-center gap-1.5">
                      {liveCall.isConnecting ? (
                        <span>{isBn ? 'মানবিক লাইভ ভয়েস যুক্ত হচ্ছে…' : 'Connecting human live voice…'}</span>
                      ) : thinking ? (
                        <span>{isBn ? 'কাজ ও ভয়েস প্রস্তুত হচ্ছে…' : 'Processing command…'}</span>
                      ) : isCallAiSpeaking ? (
                        `${emotionLabel(lastEmotion)} • ${
                          isBn ? 'কথা বলে থামাতে পারেন' : 'Speak to interrupt'
                        }`
                      ) : isCallUserSpeaking ? (
                        <>
                          <span>{isBn ? 'আপনার কথা শুনছি…' : 'Hearing you…'}</span>
                          {!liveCall.isConnected && voice.silenceSecondsLeft !== null && (
                            <span className="font-mono-num text-rose-500 font-bold text-[10px]">
                              {voice.silenceSecondsLeft}s
                            </span>
                          )}
                        </>
                      ) : liveCall.isConnected ? (
                        <span>{isBn ? 'রিয়েল-টাইম HD ভয়েস চালু — সরাসরি বলুন' : 'Real-time HD voice active'}</span>
                      ) : liveMode ? (
                        <span>{isBn ? 'ভয়েস স্টুডিও চালু — সরাসরি বলুন' : 'Voice studio active — speak freely'}</span>
                      ) : isBn ? (
                        'সম্পূর্ণ অ্যাপ কন্ট্রোল ও ভয়েস স্টুডিও'
                      ) : (
                        'Full app control & voice studio'
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowSettings((s) => !s)}
                    className={`p-2 rounded-xl hover:bg-white/10 cursor-pointer transition-colors ${
                      showSettings ? 'text-primary app-surface-alt' : 'text-muted hover:text-primary'
                    }`}
                    title={isBn ? 'ভয়েস সেটিংস' : 'Voice settings'}
                  >
                    <Settings2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleMinimize}
                    className="p-2 rounded-xl hover:bg-white/10 text-muted hover:text-primary cursor-pointer transition-colors"
                    aria-label={isBn ? 'মিনিমাইজ করুন' : 'Minimize LynX AI'}
                    title={isBn ? 'মিনিমাইজ করুন (কথা চলতে থাকবে)' : 'Minimize (keep talking)'}
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="p-2 rounded-xl hover:bg-white/10 text-muted hover:text-primary cursor-pointer transition-colors"
                    aria-label="Close LynX AI"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Voice Mode Focus Strip & Quick Audio Controls (Zero-overlap scrollable bar) */}
              <div className="shrink-0 px-4 py-2 border-b app-border flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1.5 shrink-0">
                  {(
                    [
                      { id: 'assistant', bn: 'স্মার্ট সহায়ক', en: 'Smart Assistant' },
                      { id: 'quiz', bn: 'মৌখিক কুইজ', en: 'Oral Quiz' },
                      { id: 'tutor_handoff', bn: 'স্টুডিও ও সার্চ', en: 'Studio & Search' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setVoiceMode(m.id)}
                      className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                        voiceMode === m.id
                          ? 'text-white shadow-sm'
                          : 'app-surface-alt border app-border text-secondary hover:text-primary'
                      }`}
                      style={voiceMode === m.id ? { background: 'var(--accent)' } : undefined}
                    >
                      {isBn ? m.bn : m.en}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={cycleVoiceSpeed}
                    className="px-2 py-1 rounded-xl app-surface-alt text-muted hover:text-primary text-[11px] font-bold font-mono-num inline-flex items-center gap-1 cursor-pointer transition-colors"
                    title={isBn ? 'কথার গতি বদলান' : 'Cycle voice speed'}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    <span>{voice.prefs.rate.toFixed(2).replace(/\.00$/, '.0')}x</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleLiveMode}
                    className={`p-1.5 rounded-xl cursor-pointer transition-colors ${
                      liveMode
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'app-surface-alt text-muted hover:text-primary'
                    }`}
                    title={
                      liveMode
                        ? isBn
                          ? 'লাইভ মোড চালু (ট্যাপ করে বন্ধ করুন)'
                          : 'Continuous live mode ON'
                        : isBn
                        ? 'লাইভ কথোপকথন চালু করুন'
                        : 'Start continuous live talk'
                    }
                  >
                    <Radio className={`w-3.5 h-3.5 ${liveMode ? 'animate-pulse' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => voice.updatePrefs({ autoSpeak: !voice.prefs.autoSpeak })}
                    className="p-1.5 rounded-xl app-surface-alt text-muted hover:text-primary cursor-pointer transition-colors"
                    title={voice.prefs.autoSpeak ? 'Mute auto reply' : 'Unmute auto reply'}
                  >
                    {voice.prefs.autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                  {(hasTurnActivity || recentExecutedActions.length > 0) && (
                    <button
                      type="button"
                      onClick={resetVoiceSession}
                      className="p-1.5 rounded-xl app-surface-alt text-muted hover:text-primary cursor-pointer transition-colors"
                      title={isBn ? 'সেশন রিসেট করুন' : 'Reset voice session'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Voice Settings Drawer */}
              {showSettings && (
                <div className="shrink-0 max-h-[34dvh] overflow-y-auto px-4 py-3 border-b app-border app-surface-alt space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-muted">{isBn ? 'মানবিক কণ্ঠ' : 'Human Voice'}</span>
                      <select
                        value={voice.prefs.voiceId}
                        onChange={(e) => voice.updatePrefs({ voiceId: e.target.value as HumanVoiceId })}
                        className="w-full rounded-xl border app-border app-surface px-2.5 py-1.5 text-xs text-primary focus:outline-none"
                      >
                        {VOICE_PERSONAS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {isBn ? p.nameBn : p.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-muted">{isBn ? 'আবেগ ও টোন' : 'Tone & Emotion'}</span>
                      <select
                        value={voice.prefs.emotion}
                        onChange={(e) => voice.updatePrefs({ emotion: e.target.value as VoiceEmotion })}
                        className="w-full rounded-xl border app-border app-surface px-2.5 py-1.5 text-xs text-primary focus:outline-none"
                      >
                        {VOICE_EMOTIONS.map((em) => (
                          <option key={em.id} value={em.id}>
                            {isBn ? em.labelBn : em.labelEn}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 items-end">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-muted">{isBn ? 'ভাষা' : 'Language'}</span>
                      <select
                        value={voice.prefs.language}
                        onChange={(e) => voice.updatePrefs({ language: e.target.value as 'auto' | VoiceLangCode })}
                        className="w-full rounded-xl border app-border app-surface px-2.5 py-1.5 text-xs text-primary focus:outline-none"
                      >
                        {LANG_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-muted flex justify-between">
                        <span>{isBn ? 'গতি' : 'Speed'}</span>
                        <span className="font-mono-num">{voice.prefs.rate.toFixed(2)}x</span>
                      </span>
                      <input
                        type="range"
                        min={0.75}
                        max={1.35}
                        step={0.05}
                        value={voice.prefs.rate}
                        onChange={(e) => voice.updatePrefs({ rate: Number(e.target.value) })}
                        className="w-full accent-[var(--accent)]"
                      />
                    </label>
                  </div>
                  <label className="flex items-center justify-between pt-0.5 cursor-pointer">
                    <span className="text-[11px] font-medium text-secondary">
                      {isBn ? 'HD মানবিক ক্লাউড ভয়েস (ফ্রি ফেইলওভার সহ)' : 'HD Human Cloud Voice (with auto fallback)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={voice.prefs.useCloudTTS}
                      onChange={(e) => voice.updatePrefs({ useCloudTTS: e.target.checked })}
                      className="rounded accent-[var(--accent)]"
                    />
                  </label>
                  <label className="flex items-center justify-between pt-0.5 cursor-pointer">
                    <span className="text-[11px] font-medium text-secondary">
                      {isBn ? 'মিনি রোবো স্ক্রিনে ঘুরে বেড়াবে' : 'Let Mini Robo roam the screen'}
                    </span>
                    <input
                      type="checkbox"
                      checked={roamEnabled}
                      onChange={(e) => handleToggleRoam(e.target.checked)}
                      className="rounded accent-[var(--accent)]"
                    />
                  </label>
                </div>
              )}

              {/* Voice-First Animated Studio Stage (Zero Text Chat Transcript) */}
              <div className="flex-1 flex flex-col items-center justify-center px-5 py-5 min-h-[160px] text-center space-y-4 overflow-y-auto no-scrollbar">
                <button
                  type="button"
                  onClick={handleMicToggle}
                  className="relative w-32 h-32 rounded-full flex items-center justify-center cursor-pointer group focus:outline-none"
                  aria-label={isCallAiSpeaking ? (isBn ? 'থামিয়ে কথা বলুন' : 'Interrupt & speak') : liveMode ? (isBn ? 'কল শেষ করুন' : 'End voice call') : (isBn ? 'কথা বলা শুরু করুন' : 'Tap to speak')}
                >
                  <span
                    className={`lynx-voice-orb-stage absolute -inset-4 rounded-full pointer-events-none transition-transform duration-300 ${
                      isCallUserSpeaking ? 'scale-110' : isCallAiSpeaking ? 'scale-105' : ''
                    }`}
                  />
                  <span className="relative z-10 inline-flex items-center justify-center scale-[1.85] transition-transform duration-200 group-active:scale-[1.75]">
                    <MiniRoboIcon mood={roboMood} facingLeft={false} peekingSide="none" />
                  </span>
                </button>

                {/* Live Voice Soundbar Equalizer */}
                <div className="flex items-end justify-center gap-1.5 h-8" aria-hidden="true">
                  {[0.45, 0.72, 1.0, 0.82, 0.94, 0.65, 0.88, 0.6, 0.42].map((weight, i) => {
                    const active = isCallAiSpeaking || isCallUserSpeaking || liveMode;
                    const scale = isCallAiSpeaking
                      ? Math.max(0.32, Math.min(1, 0.38 + 0.62 * Math.abs(Math.sin(i * 1.15 + 0.4))))
                      : isCallUserSpeaking
                      ? Math.max(0.28, Math.min(1, Math.min(1, activeMicLevel) * 1.15 * weight + 0.2))
                      : 0.35;
                    return (
                      <span
                        key={i}
                        className={`lynx-soundbar w-1.5 h-7 rounded-full ${
                          isCallUserSpeaking
                            ? 'bg-rose-500'
                            : isCallAiSpeaking
                            ? 'bg-sky-400'
                            : liveMode
                            ? 'bg-emerald-500'
                            : 'bg-[var(--accent)]/65 lynx-soundbar-idle'
                        }`}
                        style={{
                          transform: active ? `scaleY(${scale.toFixed(2)})` : undefined,
                          animationDelay: active ? undefined : `${i * 110}ms`,
                        }}
                      />
                    );
                  })}
                </div>

                {/* Single-line Voice State Label */}
                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-extrabold text-primary">
                    {liveCall.isConnecting
                      ? isBn
                        ? 'HD ভয়েস যুক্ত হচ্ছে…'
                        : 'Connecting HD voice…'
                      : thinking
                      ? isBn
                        ? 'ভাবছি ও কাজ করছি…'
                        : 'Thinking & executing…'
                      : isCallAiSpeaking
                      ? isBn
                        ? 'LynX বলছে… (ট্যাপ বা কথা বলে থামান)'
                        : 'LynX speaking… (tap or speak to interrupt)'
                      : isCallUserSpeaking
                      ? isBn
                        ? 'শুনছি — বলুন…'
                        : 'Listening to you…'
                      : liveMode
                      ? isBn
                        ? 'লাইভ ভয়েস চালু — বলুন কী করতে হবে'
                        : 'Live voice active — tell me what to do'
                      : isBn
                      ? 'উপরে ট্যাপ করে সরাসরি কথা বলুন'
                      : 'Tap the orb above & speak freely'}
                  </p>
                  <p className="text-[11px] text-muted">
                    {emotionLabel(lastEmotion)} · {voice.prefs.rate.toFixed(2).replace(/\.00$/, '.0')}x ·{' '}
                    {isBn ? 'সম্পূর্ণ ভয়েস ও অ্যাপ কন্ট্রোল' : 'Voice-first full app control'}
                  </p>
                </div>

                {/* Compact Executed-Action Confirmation Strip (Multi-task feedback without chat text) */}
                {(actionsPending || recentExecutedActions.length > 0) && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-md pt-1">
                    {actionsPending && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full app-surface-alt border app-border text-primary">
                        <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />
                        <span>{isBn ? 'কাজ সম্পন্ন হচ্ছে…' : 'Executing tasks…'}</span>
                      </span>
                    )}
                    {recentExecutedActions.map((label, i) => (
                      <span
                        key={`${label}-${i}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      >
                        <Check className="w-3 h-3 shrink-0" strokeWidth={2.8} />
                        <span className="truncate max-w-[220px]">{label}</span>
                      </span>
                    ))}
                  </div>
                )}

                {(voice.voiceError || statusNote) && (
                  <div className="text-[11px] text-center text-rose-500 font-medium px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                    {voice.voiceError || statusNote}
                  </div>
                )}
              </div>

              {/* Quick Command Chips */}
              {(!hasTurnActivity || voiceMode !== 'assistant') && (
                <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void handleSend(chip)}
                      className="shrink-0 text-[11px] font-medium px-3 py-1.5 rounded-full app-surface-alt border app-border text-secondary hover:text-primary cursor-pointer transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Live Call Waveform Bar (Real-time Gemini Live HD or WAV Fallback) */}
              {liveMode && (
                <div className="px-3.5 py-2 border-t app-border bg-emerald-500/8 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isCallUserSpeaking ? 'bg-rose-500 animate-pulse' : liveCall.isConnecting || thinking ? 'bg-amber-400 animate-pulse' : isCallAiSpeaking ? 'bg-sky-400 animate-pulse' : 'bg-emerald-500 animate-pulse'}`} />
                    <div className="flex items-center gap-0.5 h-4 shrink-0" aria-hidden="true">
                      {[0.45, 0.8, 1, 0.7, 0.5, 0.9, 0.6].map((w, i) => {
                        const h = isCallAiSpeaking
                          ? Math.max(4, Math.round(14 * (0.4 + 0.6 * Math.abs(Math.sin(i * 1.1)))))
                          : Math.max(3, Math.round(Math.min(1, activeMicLevel) * 16 * w + 3));
                        return (
                          <span
                            key={i}
                            className={`w-1 rounded-full transition-all duration-75 ${isCallUserSpeaking ? 'bg-rose-500' : isCallAiSpeaking ? 'bg-sky-400' : 'bg-emerald-500'}`}
                            style={{ height: `${h}px` }}
                          />
                        );
                      })}
                    </div>
                    <span className="text-[11px] font-bold text-primary truncate">
                      {liveCall.isConnecting
                        ? isBn ? 'HD কল যুক্ত হচ্ছে…' : 'Connecting HD call…'
                        : thinking
                        ? isBn ? 'উত্তর আসছে…' : 'Replying…'
                        : isCallAiSpeaking
                        ? isBn ? 'LynX বলছে… (কথা বলে থামাতে পারেন)' : 'Speaking…'
                        : isCallUserSpeaking
                        ? isBn ? 'শুনছি — বলুন…' : 'Listening to you…'
                        : liveCall.isConnected
                        ? isBn ? 'লাইভ HD কল চালু — বিপ-ফ্রি' : 'Live HD call active'
                        : isBn ? 'লাইভ কল চালু — বিপ-ফ্রি' : 'Live call active'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!liveCall.isConnected && voice.isUserSpeaking && (
                      <button
                        type="button"
                        onClick={() => voice.flushLiveUtterance()}
                        className="px-2.5 py-1 rounded-xl text-[10px] font-bold text-white cursor-pointer"
                        style={{ background: 'var(--accent)' }}
                      >
                        {isBn ? 'পাঠান' : 'Send'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startContinuousTurn(true)}
                      className="p-1.5 rounded-xl app-surface border app-border text-secondary hover:text-primary cursor-pointer"
                      title={isBn ? 'পুনরায় যুক্ত করুন' : 'Reconnect voice call'}
                      aria-label={isBn ? 'পুনরায় যুক্ত করুন' : 'Reconnect voice call'}
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={endCallSession}
                      className="px-2.5 py-1 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <PhoneOff className="w-3 h-3" />
                      <span>{isBn ? 'কল শেষ' : 'End'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Composer + Big Mic Live Call Trigger */}
              <div className="p-3 border-t app-border flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleMicToggle}
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer transition-all shadow-md ${
                    liveMode && isCallUserSpeaking
                      ? 'bg-rose-500 text-white animate-pulse scale-105'
                      : liveMode
                      ? 'bg-emerald-500 text-white'
                      : 'text-white lynx-orb hover:brightness-110'
                  }`}
                  aria-label={liveMode ? 'Live call active' : 'Start live call with LynX AI'}
                  title={isBn ? 'লাইভ কল চালু করুন (কোনো গুগল বিপ শব্দ ছাড়াই)' : 'Start beep-free live call'}
                >
                  <Mic className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend(inputText);
                    }
                  }}
                  placeholder={
                    liveMode
                      ? isBn
                        ? 'সরাসরি কথা বলুন (নয়েজ ফিল্টার চালু)...'
                        : 'Speak freely (noise filter active)...'
                      : isBn
                      ? 'যেকোনো ভাষায় লিখুন বা মাইকে কল করুন...'
                      : 'Type or tap mic for live call...'
                  }
                  className="flex-1 min-w-0 rounded-2xl border app-border app-surface px-3.5 py-2.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />

                <button
                  type="button"
                  onClick={() => void handleSend(inputText)}
                  disabled={!inputText.trim() || thinking}
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white disabled:opacity-40 cursor-pointer transition-transform active:scale-95"
                  style={{ background: 'var(--accent)' }}
                  aria-label="Send message to LynX AI"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
