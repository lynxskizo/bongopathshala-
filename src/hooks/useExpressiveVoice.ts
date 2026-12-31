import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { detectLanguageCode, formatTextForSpeech, splitSpokenWords, type VoiceLangCode } from '../utils/speechFormatter';
import { sharedStudioVoicePlayer } from '../utils/liveAudioPlayer';

export type HumanVoiceId = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type VoiceEmotion = 'warm_mentor' | 'cheerful' | 'calm' | 'energetic' | 'empathetic' | 'serious';

export interface VoicePersona {
  id: HumanVoiceId;
  nameBn: string;
  nameEn: string;
  roleBn: string;
  roleEn: string;
  pitch: number;
  rate: number;
  preferGender: 'female' | 'male';
}

export const VOICE_PERSONAS: VoicePersona[] = [
  { id: 'Kore', nameBn: 'কোর (নরম ও স্পষ্ট)', nameEn: 'Kore (Warm & Clear)', roleBn: 'বন্ধুসুলভ শিক্ষিকা', roleEn: 'Friendly Teacher', pitch: 1.04, rate: 0.96, preferGender: 'female' },
  { id: 'Zephyr', nameBn: 'জেফির (প্রাণবন্ত)', nameEn: 'Zephyr (Bright)', roleBn: 'উৎসাহী মেন্টর', roleEn: 'Upbeat Mentor', pitch: 1.08, rate: 1.02, preferGender: 'female' },
  { id: 'Puck', nameBn: 'পাক (তরুণ ও দ্রুত)', nameEn: 'Puck (Youthful)', roleBn: 'স্মার্ট স্টাডি বাডি', roleEn: 'Study Buddy', pitch: 1.02, rate: 1.04, preferGender: 'male' },
  { id: 'Charon', nameBn: 'চারন (গভীর ও শান্ত)', nameEn: 'Charon (Deep & Calm)', roleBn: 'অভিজ্ঞ অধ্যাপক', roleEn: 'Calm Professor', pitch: 0.88, rate: 0.94, preferGender: 'male' },
  { id: 'Fenrir', nameBn: 'ফেনরির (আত্মবিশ্বাসী)', nameEn: 'Fenrir (Confident)', roleBn: 'এক্সাম কোচ', roleEn: 'Exam Coach', pitch: 0.92, rate: 0.98, preferGender: 'male' },
];

export const VOICE_EMOTIONS: { id: VoiceEmotion; labelBn: string; labelEn: string }[] = [
  { id: 'warm_mentor', labelBn: 'আন্তরিক মেন্টর', labelEn: 'Warm Mentor' },
  { id: 'cheerful', labelBn: 'হাসিখুশি', labelEn: 'Cheerful' },
  { id: 'calm', labelBn: 'শান্ত', labelEn: 'Calm' },
  { id: 'energetic', labelBn: 'উদ্যমী', labelEn: 'Energetic' },
  { id: 'empathetic', labelBn: 'সহানুভূতিশীল', labelEn: 'Empathetic' },
  { id: 'serious', labelBn: 'ফোকাসড কোচ', labelEn: 'Focused Coach' },
];

export interface VoicePrefs {
  voiceId: HumanVoiceId;
  emotion: VoiceEmotion;
  rate: number;
  language: 'auto' | VoiceLangCode;
  useCloudTTS: boolean;
  autoSpeak: boolean;
}

const PREFS_KEY = 'bp_voice_prefs_v1';

const DEFAULT_PREFS: VoicePrefs = {
  voiceId: 'Kore',
  emotion: 'warm_mentor',
  rate: 1.0,
  language: 'auto',
  useCloudTTS: true,
  autoSpeak: true,
};

function loadPrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    return {
      voiceId: VOICE_PERSONAS.some((v) => v.id === parsed.voiceId) ? (parsed.voiceId as HumanVoiceId) : 'Kore',
      emotion: VOICE_EMOTIONS.some((e) => e.id === parsed.emotion) ? (parsed.emotion as VoiceEmotion) : 'warm_mentor',
      rate: typeof parsed.rate === 'number' && parsed.rate >= 0.7 && parsed.rate <= 1.5 ? parsed.rate : 1.0,
      language: typeof parsed.language === 'string' ? (parsed.language as VoicePrefs['language']) : 'auto',
      useCloudTTS: parsed.useCloudTTS !== false,
      autoSpeak: parsed.autoSpeak !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

// Note: Streaming audio caching is handled in sharedStudioVoicePlayer (liveAudioPlayer.ts).

// Encodes captured Float32 PCM chunks into a universally accepted 16kHz mono 16-bit WAV base64 string.
// Prevents Android MediaRecorder WebM header corruption errors on Gemini audio endpoints.
function encodeWav16kBase64(chunks: Float32Array[], inputSampleRate: number): string | null {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;
  if (totalSamples < inputSampleRate * 0.25) return null;

  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(totalSamples / ratio));
  const pcmBytes = outLen * 2;
  const buffer = new ArrayBuffer(44 + pcmBytes);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes, true);

  for (let i = 0; i < outLen; i++) {
    const srcIdx = Math.min(totalSamples - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, merged[srcIdx]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  length: number;
  [index: number]: { transcript: string };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((ev: { results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

// Deduplicates overlapping chunks that Android Chrome SpeechRecognition sometimes emits
function mergeTranscript(base: string, next: string): string {
  const a = base.replace(/\s+/g, ' ').trim();
  const b = next.replace(/\s+/g, ' ').trim();
  if (!a) return b;
  if (!b) return a;
  const al = a.toLowerCase();
  const bl = b.toLowerCase();
  if (bl === al || al.endsWith(bl)) return a;
  if (bl.startsWith(al)) return b;
  // Find longest word overlap between end of a and start of b
  const aWords = a.split(' ');
  const bWords = b.split(' ');
  const maxOverlap = Math.min(aWords.length, bWords.length, 10);
  for (let k = maxOverlap; k >= 1; k--) {
    const tail = aWords.slice(-k).join(' ').toLowerCase();
    const head = bWords.slice(0, k).join(' ').toLowerCase();
    if (tail === head) {
      return [...aWords, ...bWords.slice(k)].join(' ').trim();
    }
  }
  return `${a} ${b}`.trim();
}

export function useExpressiveVoice(appLang: 'bn' | 'en' = 'bn') {
  const [prefs, setPrefsState] = useState<VoicePrefs>(loadPrefs);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [spokenWords, setSpokenWords] = useState<string[]>([]);
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const [ttsSource, setTtsSource] = useState<'gemini' | 'browser' | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [isLiveCallActive, setIsLiveCallActive] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [silenceSecondsLeft, setSilenceSecondsLeft] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied' | 'prompt'>('unknown');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const browserWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speakSeqRef = useRef(0);
  const speakOnEndRef = useRef<(() => void) | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceTickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const manualStopRef = useRef(false);
  const committedRef = useRef(false);
  const accumulatedRef = useRef('');
  const liveTranscriptRef = useRef('');
  const lastNormalizedRef = useRef('');
  const lastSpeechAtRef = useRef(0);
  const activeCommitRef = useRef<(() => void) | null>(null);
  const micGrantedRef = useRef(false);
  const bargeCtxRef = useRef<AudioContext | null>(null);
  const bargeStreamRef = useRef<MediaStream | null>(null);
  const bargeRafRef = useRef<number | null>(null);

  // Live Call (Zero-Beep) refs — keeps a SINGLE getUserMedia stream alive with zero SpeechRecognition restarts!
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveCtxRef = useRef<AudioContext | null>(null);
  const liveRafRef = useRef<number | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const livePcmChunksRef = useRef<Float32Array[]>([]);
  const liveActiveRef = useRef(false);
  const livePausedRef = useRef(false);
  const liveSpeakingRef = useRef(false);
  const liveAiSpeakingRef = useRef(false);
  const liveSpeechStartAtRef = useRef(0);
  const liveLastLoudAtRef = useRef(0);
  const liveOnAudioRef = useRef<((base64: string, mimeType: string) => void) | null>(null);
  const liveOnBargeInRef = useRef<(() => void) | null>(null);
  const liveSilenceMsRef = useRef(1200);
  const isSpeakingRef = useRef(false);
  isSpeakingRef.current = isSpeaking;
  liveAiSpeakingRef.current = isSpeaking;

  const AUDIO_CONSTRAINTS: MediaStreamConstraints = {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  };

  const updatePrefs = useCallback((patch: Partial<VoicePrefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const clearWordTimer = useCallback(() => {
    if (wordTimerRef.current) {
      clearInterval(wordTimerRef.current);
      wordTimerRef.current = null;
    }
    if (browserWatchdogRef.current) {
      clearTimeout(browserWatchdogRef.current);
      browserWatchdogRef.current = null;
    }
  }, []);

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const ctx = new AudioCtor();
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        window.setTimeout(() => {
          void ctx.close().catch(() => {});
        }, 250);
      }
    } catch {
      // ignore unlock errors
    }
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    speakSeqRef.current += 1;
    speakOnEndRef.current = null;
    clearWordTimer();
    sharedStudioVoicePlayer.stop();
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
    setIsSynthesizing(false);
    setActiveKey(null);
    setActiveWordIndex(-1);
  }, [clearWordTimer]);

  const speakWithBrowser = useCallback(
    (
      cleanText: string,
      words: string[],
      langCode: VoiceLangCode,
      voiceId: HumanVoiceId,
      rate: number,
      seq: number
    ) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        setActiveKey(null);
        setVoiceError(appLang === 'bn' ? 'এই ব্রাউজারে ভয়েস সাপোর্ট নেই।' : 'Voice playback is not supported in this browser.');
        return;
      }
      const persona = VOICE_PERSONAS.find((v) => v.id === voiceId) || VOICE_PERSONAS[0];
      const utt = new SpeechSynthesisUtterance(cleanText);
      utt.lang = langCode;
      // Keep pitch & rate tightly natural so Android/Chrome Bengali voices never sound cartoonish or robotic
      utt.rate = Math.max(0.88, Math.min(1.22, persona.rate * rate));
      utt.pitch = persona.preferGender === 'male' ? Math.max(0.94, Math.min(1.0, persona.pitch)) : Math.max(0.98, Math.min(1.04, persona.pitch));

      const available = window.speechSynthesis.getVoices();
      const langPrefix = langCode.split('-')[0].toLowerCase();
      const matching = available.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
      const pool = matching.length > 0 ? matching : available;
      const scoreVoice = (v: SpeechSynthesisVoice): number => {
        let s = 0;
        const n = v.name.toLowerCase();
        if (n.includes('natural') || n.includes('neural') || n.includes('online')) s += 8;
        if (n.includes('google')) s += 5;
        if (n.includes('network') || n.includes('wavenet')) s += 4;
        if (persona.preferGender === 'female' && /female|woman|zira|aria|kalpana|priya|tanisha|heera|nabanita|tuli/.test(n)) s += 3;
        if (persona.preferGender === 'male' && /male|man|david|mark|hemant|pradeep|bashkar/.test(n)) s += 3;
        if (v.localService === false) s += 2;
        return s;
      };
      const picked = [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0];
      if (picked) utt.voice = picked;

      setTtsSource('browser');
      setIsSpeaking(true);
      setActiveWordIndex(0);

      // Estimate word timing + refine with onboundary when supported
      let boundaryFired = false;
      const charPositions: number[] = [];
      let cursor = 0;
      for (const w of words) {
        charPositions.push(cursor);
        cursor += w.length + 1;
      }

      utt.onboundary = (ev) => {
        if (seq !== speakSeqRef.current) return;
        boundaryFired = true;
        const ci = ev.charIndex ?? 0;
        let idx = 0;
        for (let i = 0; i < charPositions.length; i++) {
          if (charPositions[i] <= ci) idx = i;
          else break;
        }
        setActiveWordIndex(idx);
      };

      let timerIdx = 0;
      const avgMs = Math.max(190, Math.round(330 / Math.max(0.7, rate)));
      clearWordTimer();
      wordTimerRef.current = setInterval(() => {
        if (seq !== speakSeqRef.current) {
          clearWordTimer();
          return;
        }
        if (boundaryFired) return;
        timerIdx = Math.min(words.length - 1, timerIdx + 1);
        setActiveWordIndex(timerIdx);
      }, avgMs);

      const finishSpeak = () => {
        if (seq !== speakSeqRef.current) return;
        clearWordTimer();
        setIsSpeaking(false);
        setActiveKey(null);
        setActiveWordIndex(-1);
        const cb = speakOnEndRef.current;
        speakOnEndRef.current = null;
        cb?.();
      };

      utt.onend = finishSpeak;
      utt.onerror = finishSpeak;
      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utt);
        window.speechSynthesis.resume();
        // Android Chrome safety watchdog in case speechSynthesis silently drops onend
        const estMs = Math.min(35000, Math.max(4000, cleanText.length * 120));
        browserWatchdogRef.current = setTimeout(finishSpeak, estMs);
      } catch {
        finishSpeak();
      }
    },
    [appLang, clearWordTimer]
  );

  const speak = useCallback(
    async (
      rawText: string,
      options?: {
        key?: string;
        emotion?: VoiceEmotion;
        voiceId?: HumanVoiceId;
        langOverride?: 'auto' | VoiceLangCode;
        forceCloud?: boolean;
        preferInstant?: boolean;
        onEnd?: () => void;
      }
    ) => {
      const targetKey = options?.key || 'default';
      if (isSpeaking && activeKey === targetKey && !options?.onEnd) {
        stopSpeaking();
        return;
      }
      stopSpeaking();
      setVoiceError(null);

      const seq = ++speakSeqRef.current;
      speakOnEndRef.current = options?.onEnd || null;
      const langPref = options?.langOverride ?? prefs.language;
      const cleanText = formatTextForSpeech(
        rawText,
        langPref === 'auto' ? 'auto' : langPref.startsWith('en') ? 'en' : 'bn'
      );
      if (!cleanText) {
        const cb = speakOnEndRef.current;
        speakOnEndRef.current = null;
        cb?.();
        return;
      }

      const langCode: VoiceLangCode =
        langPref === 'auto'
          ? detectLanguageCode(cleanText, appLang === 'en' ? 'en-US' : 'bn-BD')
          : langPref;
      const voiceId = options?.voiceId ?? prefs.voiceId;
      const emotion = options?.emotion ?? prefs.emotion;
      const words = splitSpokenWords(cleanText);

      setSpokenWords(words);
      setActiveKey(targetKey);
      setActiveWordIndex(-1);

      const shouldTryCloud =
        options?.forceCloud === true ||
        (!options?.preferInstant && prefs.useCloudTTS);

      if (!shouldTryCloud) {
        speakWithBrowser(cleanText, words, langCode, voiceId, prefs.rate, seq);
        return;
      }

      const clippedForCloud = cleanText.slice(0, 2400);
      const streamLang: 'bn-BD' | 'en-US' = langCode === 'en-US' ? 'en-US' : 'bn-BD';

      setIsSynthesizing(true);
      await sharedStudioVoicePlayer.play({
        text: clippedForCloud,
        voice: voiceId,
        emotion,
        language: streamLang,
        playbackRate: Math.max(0.75, Math.min(1.5, prefs.rate)),
        onAudioStart: () => {
          if (seq !== speakSeqRef.current) return;
          setTtsSource('gemini');
          setIsSynthesizing(false);
          setIsSpeaking(true);
          setActiveWordIndex(0);
        },
        onProgress: (pct) => {
          if (seq !== speakSeqRef.current || words.length === 0) return;
          const idx = Math.min(words.length - 1, Math.floor((pct / 100) * words.length));
          setActiveWordIndex(idx);
        },
        onEnd: () => {
          if (seq !== speakSeqRef.current) return;
          setIsSynthesizing(false);
          setIsSpeaking(false);
          setActiveKey(null);
          setActiveWordIndex(-1);
          const cb = speakOnEndRef.current;
          speakOnEndRef.current = null;
          cb?.();
        },
        onError: () => {
          if (seq !== speakSeqRef.current) return;
          setIsSynthesizing(false);
          speakWithBrowser(cleanText, words, langCode, voiceId, prefs.rate, seq);
        },
      });
    },
    [activeKey, appLang, isSpeaking, prefs, speakWithBrowser, stopSpeaking]
  );

  const clearSilenceTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (silenceTickRef.current) {
      clearInterval(silenceTickRef.current);
      silenceTickRef.current = null;
    }
    setSilenceSecondsLeft(null);
  }, []);

  const stopBargeInMonitor = useCallback(() => {
    if (bargeRafRef.current !== null) {
      cancelAnimationFrame(bargeRafRef.current);
      bargeRafRef.current = null;
    }
    if (bargeStreamRef.current) {
      bargeStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      bargeStreamRef.current = null;
    }
    if (bargeCtxRef.current) {
      try {
        void bargeCtxRef.current.close();
      } catch {
        // ignore
      }
      bargeCtxRef.current = null;
    }
  }, []);

  // Monitors microphone RMS energy while AI is speaking so ONLY sustained human speech
  // (ignoring room noise and speaker echo) lets the user interrupt/cross-talk over LynX.
  const startBargeInMonitor = useCallback(
    async (onUserCrossTalk: () => void) => {
      stopBargeInMonitor();
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
        bargeStreamRef.current = stream;
        const ctx = new AudioContext();
        bargeCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        let speechFrames = 0;
        const startedAt = Date.now();

        const tick = () => {
          if (!bargeCtxRef.current) return;
          // Ignore the first 450ms to prevent TTS start click from false-triggering
          if (Date.now() - startedAt > 450) {
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            if (rms > 0.085) {
              speechFrames += 1;
              if (speechFrames >= 10) {
                stopBargeInMonitor();
                // Brief release pause so Android audio route frees the mic before SpeechRecognition starts
                window.setTimeout(() => {
                  onUserCrossTalk();
                }, 80);
                return;
              }
            } else {
              speechFrames = Math.max(0, speechFrames - 1);
            }
          }
          bargeRafRef.current = requestAnimationFrame(tick);
        };
        bargeRafRef.current = requestAnimationFrame(tick);
      } catch {
        // Silently skip barge-in monitor if mic is unavailable
      }
    },
    [stopBargeInMonitor]
  );

  const releaseMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    committedRef.current = true;
    activeCommitRef.current = null;
    clearSilenceTimers();
    stopBargeInMonitor();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    } else {
      releaseMediaStream();
    }
    accumulatedRef.current = '';
    liveTranscriptRef.current = '';
    lastNormalizedRef.current = '';
    setInterimTranscript('');
    setIsListening(false);
  }, [clearSilenceTimers, releaseMediaStream, stopBargeInMonitor]);

  // Immediately commits & sends whatever transcript has been heard so far
  const commitListening = useCallback(() => {
    if (activeCommitRef.current) {
      activeCommitRef.current();
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    } else {
      stopListening();
    }
  }, [stopListening]);

  const startRecorderFallback = useCallback(
    (stream: MediaStream, onFinalText: (text: string) => void, langOverride?: 'auto' | VoiceLangCode) => {
      if (typeof MediaRecorder === 'undefined') {
        stream.getTracks().forEach((t) => t.stop());
        setVoiceError(
          appLang === 'bn'
            ? 'এই ব্রাউজারে অডিও রেকর্ডিং সাপোর্ট নেই।'
            : 'Audio recording is not supported in this browser.'
        );
        return;
      }

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime = candidates.find((m) => {
        try {
          return MediaRecorder.isTypeSupported(m);
        } catch {
          return false;
        }
      });

      const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
      const effectiveMime = recorder.mimeType || supportedMime || 'audio/webm';
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };
      recorder.onerror = () => {
        releaseMediaStream();
        setIsListening(false);
        setVoiceError(
          appLang === 'bn' ? 'মাইক্রোফোন রেকর্ড করতে সমস্যা হয়েছে।' : 'Failed to record audio from microphone.'
        );
      };
      recorder.onstop = async () => {
        releaseMediaStream();
        mediaRecorderRef.current = null;
        setIsListening(false);
        const blob = new Blob(mediaChunksRef.current, { type: effectiveMime });
        if (blob.size < 450) return;
        setIsTranscribing(true);
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('read_failed'));
            reader.readAsDataURL(blob);
          });
          const res = await api.transcribeAudio({
            audioBase64: dataUrl,
            mimeType: effectiveMime,
            languageHint: langOverride || prefs.language,
          });
          if (res.text?.trim()) onFinalText(res.text.trim());
        } catch {
          setVoiceError(
            appLang === 'bn' ? 'অডিও বুঝতে সমস্যা হয়েছে, আবার বলুন।' : 'Could not transcribe audio, please try again.'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      setIsListening(true);
      recorder.start();
    },
    [appLang, prefs.language, releaseMediaStream]
  );

  const startListening = useCallback(
    async (
      onFinalText: (text: string) => void,
      langOverride?: 'auto' | VoiceLangCode,
      listenOpts?: { continuous?: boolean; silenceMs?: number; forceStart?: boolean }
    ) => {
      setVoiceError(null);
      setInterimTranscript('');
      stopBargeInMonitor();
      stopSpeaking();

      if (isListening && !listenOpts?.forceStart) {
        stopListening();
        return;
      }

      manualStopRef.current = false;
      committedRef.current = false;
      accumulatedRef.current = '';
      liveTranscriptRef.current = '';
      lastNormalizedRef.current = '';
      lastSpeechAtRef.current = 0;
      const isContinuous = listenOpts?.continuous === true;
      const silenceMs = listenOpts?.silenceMs ?? 2000;

      const targetLang =
        langOverride && langOverride !== 'auto'
          ? langOverride
          : prefs.language !== 'auto'
          ? prefs.language
          : appLang === 'en'
          ? 'en-US'
          : 'bn-BD';

      // Probe microphone permission ONLY once per session (inside the user tap gesture) so
      // Android/iOS shows the native permission popup immediately WITHOUT repeatedly opening
      // and closing the hardware mic before SpeechRecognition.start() on every turn!
      let grantedStream: MediaStream | null = null;
      let justProbed = false;
      if (navigator.mediaDevices?.getUserMedia && !micGrantedRef.current) {
        try {
          grantedStream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
          micGrantedRef.current = true;
          justProbed = true;
          setMicPermission('granted');
        } catch (err) {
          const name = (err as { name?: string })?.name || '';
          if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            setVoiceError(
              appLang === 'bn'
                ? 'এই ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি।'
                : 'No microphone was found on this device.'
            );
          } else if (name === 'NotReadableError' || name === 'TrackStartError') {
            setVoiceError(
              appLang === 'bn'
                ? 'অন্য কোনো অ্যাপ মাইক্রোফোন ব্যবহার করছে। সেটি বন্ধ করে আবার চেষ্টা করুন।'
                : 'Microphone is busy in another app. Close it and try again.'
            );
          } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
            micGrantedRef.current = false;
            setMicPermission('denied');
            const inIframe = (() => {
              try {
                return window.self !== window.top;
              } catch {
                return true;
              }
            })();
            setVoiceError(
              inIframe
                ? appLang === 'bn'
                  ? 'মাইক্রোফোন পপ-আপ ব্লক আছে। পেজটি নতুন ট্যাবে/ব্রাউজারে খুলে Allow করুন অথবা অ্যাড্রেস বারের 🔒 আইকন থেকে Microphone চালু করুন।'
                  : 'Microphone prompt is blocked inside this preview frame. Open the app in a new tab or allow Microphone in the browser address bar.'
                : appLang === 'bn'
                ? 'মাইক্রোফোন অনুমতি বন্ধ আছে। ব্রাউজারের অ্যাড্রেস বারের 🔒 আইকন বা ফোনের App Settings → Permissions → Microphone থেকে Allow করে রিলোড দিন।'
                : 'Microphone is blocked. Allow Microphone from your browser address bar lock icon or device Settings → Permissions, then reload.'
            );
          } else {
            setVoiceError(
              appLang === 'bn'
                ? 'মাইক্রোফোন চালু করা যায়নি। দয়া করে আবার চেষ্টা করুন।'
                : 'Could not start microphone. Please try again.'
            );
          }
          setIsListening(false);
          return;
        }
      }

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (SpeechCtor) {
        if (grantedStream) {
          grantedStream.getTracks().forEach((t) => t.stop());
          grantedStream = null;
        }

        const commitAndSend = () => {
          if (committedRef.current) return;
          committedRef.current = true;
          manualStopRef.current = true;
          activeCommitRef.current = null;
          clearSilenceTimers();

          // Always read liveTranscriptRef FIRST so words heard inside continuous mode are NEVER lost!
          const finalUtterance = (liveTranscriptRef.current || accumulatedRef.current || '').replace(/\s+/g, ' ').trim();
          accumulatedRef.current = '';
          liveTranscriptRef.current = '';
          lastNormalizedRef.current = '';
          setInterimTranscript('');
          setIsListening(false);

          if (recognitionRef.current) {
            try {
              recognitionRef.current.stop();
            } catch {
              // ignore
            }
            recognitionRef.current = null;
          }
          if (finalUtterance) {
            onFinalText(finalUtterance);
          }
        };

        activeCommitRef.current = commitAndSend;

        const scheduleSilenceCommit = () => {
          if (!isContinuous) return;
          clearSilenceTimers();
          const deadline = Date.now() + silenceMs;
          setSilenceSecondsLeft(Math.ceil(silenceMs / 1000));
          silenceTickRef.current = setInterval(() => {
            const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
            setSilenceSecondsLeft(left > 0 ? left : null);
          }, 250);
          silenceTimerRef.current = setTimeout(() => {
            commitAndSend();
          }, silenceMs);
        };

        const launchRecognizer = () => {
          if (manualStopRef.current || committedRef.current) return;
          try {
            const rec = new SpeechCtor();
            rec.lang = targetLang;
            // On Android Chrome, continuous=false + fast auto-restart avoids duplicate/hung sessions cleanly!
            const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
            rec.continuous = isContinuous && !isAndroid;
            rec.interimResults = true;
            if ('maxAlternatives' in rec) rec.maxAlternatives = 1;

            let sessionText = '';
            let fellBackToRecorder = false;

            rec.onresult = (ev) => {
              let finalPart = '';
              let interimPart = '';
              for (let i = 0; i < ev.results.length; i++) {
                const resItem = ev.results[i];
                const piece = (resItem[0]?.transcript || '').trim();
                if (!piece) continue;
                if (resItem.isFinal) {
                  finalPart = mergeTranscript(finalPart, piece);
                } else {
                  interimPart = mergeTranscript(interimPart, piece);
                }
              }
              sessionText = mergeTranscript(finalPart, interimPart);
              if (sessionText) {
                const combined = isContinuous
                  ? mergeTranscript(accumulatedRef.current, sessionText)
                  : sessionText;
                const normalized = combined.toLowerCase();
                liveTranscriptRef.current = combined;
                setInterimTranscript(combined);
                // Reset the 5s countdown ONLY when actual new words arrive (ignore duplicate heartbeats)
                if (normalized !== lastNormalizedRef.current) {
                  lastNormalizedRef.current = normalized;
                  lastSpeechAtRef.current = Date.now();
                  scheduleSilenceCommit();
                }
              }
            };

            rec.onerror = async (ev) => {
              const errCode = ev.error || '';
              if ((errCode === 'service-not-allowed' || errCode === 'not-allowed') && navigator.mediaDevices?.getUserMedia) {
                fellBackToRecorder = true;
                micGrantedRef.current = false;
                clearSilenceTimers();
                activeCommitRef.current = null;
                recognitionRef.current = null;
                try {
                  const stream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
                  micGrantedRef.current = true;
                  setMicPermission('granted');
                  startRecorderFallback(stream, onFinalText, langOverride);
                  return;
                } catch {
                  setMicPermission('denied');
                  setVoiceError(
                    appLang === 'bn'
                      ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। ব্রাউজার/ডিভাইস সেটিংস থেকে Microphone Allow করুন।'
                      : 'Microphone permission was denied. Please allow Microphone in browser/device settings.'
                  );
                }
                setIsListening(false);
              } else if (errCode === 'audio-capture') {
                setVoiceError(
                  appLang === 'bn' ? 'মাইক্রোফোন পাওয়া যায়নি।' : 'No microphone detected.'
                );
                clearSilenceTimers();
                activeCommitRef.current = null;
                setIsListening(false);
              }
              // Ignore 'no-speech' / 'aborted' during continuous mode so the 5s window completes cleanly
            };

            rec.onend = () => {
              if (fellBackToRecorder) return;
              if (sessionText) {
                accumulatedRef.current = isContinuous
                  ? mergeTranscript(accumulatedRef.current, sessionText)
                  : sessionText;
                liveTranscriptRef.current = accumulatedRef.current;
                sessionText = '';
              }

              // Already committed or cancelled by user
              if (manualStopRef.current || committedRef.current) {
                setIsListening(false);
                recognitionRef.current = null;
                return;
              }

              if (isContinuous) {
                const elapsedSinceSpeech = lastSpeechAtRef.current ? Date.now() - lastSpeechAtRef.current : 0;
                if (liveTranscriptRef.current && elapsedSinceSpeech >= silenceMs - 200) {
                  commitAndSend();
                  return;
                }
                window.setTimeout(() => {
                  if (!manualStopRef.current && !committedRef.current) {
                    launchRecognizer();
                  }
                }, 140);
                return;
              }

              setIsListening(false);
              recognitionRef.current = null;
              commitAndSend();
            };

            recognitionRef.current = rec;
            setIsListening(true);
            rec.start();
          } catch {
            if (!isContinuous) {
              setIsListening(false);
            } else {
              window.setTimeout(() => {
                if (!manualStopRef.current && !committedRef.current) {
                  launchRecognizer();
                }
              }, 220);
            }
          }
        };

        // Wait briefly only right after the very first getUserMedia probe so mobile hardware frees the mic
        if (justProbed) {
          setIsListening(true);
          window.setTimeout(() => {
            if (!manualStopRef.current && !committedRef.current) {
              launchRecognizer();
            }
          }, 90);
        } else {
          launchRecognizer();
        }
        return;
      }

      // Fallback: MediaRecorder -> /api/ai/transcribe (gemini-3.5-transcribe)
      if (!grantedStream) {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
          setVoiceError(
            appLang === 'bn'
              ? 'এই ডিভাইসে মাইক্রোফোন রেকর্ডিং সাপোর্ট নেই।'
              : 'Microphone recording is not supported on this device.'
          );
          return;
        }
        try {
          grantedStream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
          setMicPermission('granted');
        } catch {
          setMicPermission('denied');
          setVoiceError(
            appLang === 'bn' ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি।' : 'Microphone permission denied.'
          );
          setIsListening(false);
          return;
        }
      }

      startRecorderFallback(grantedStream, onFinalText, langOverride);
    },
    [appLang, clearSilenceTimers, isListening, prefs.language, startRecorderFallback, stopBargeInMonitor, stopListening, stopSpeaking]
  );

  // ===== ZERO-BEEP WAV LIVE CALL ENGINE (REST Fallback when WebSocket is unavailable) =====
  // Uses raw Float32 PCM -> clean 16kHz mono WAV so Android NEVER emits corrupted WebM headers!
  const endLiveCall = useCallback(() => {
    liveActiveRef.current = false;
    livePausedRef.current = false;
    liveSpeakingRef.current = false;
    liveOnAudioRef.current = null;
    liveOnBargeInRef.current = null;
    livePcmChunksRef.current = [];

    if (liveRafRef.current !== null) {
      cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    if (liveProcessorRef.current) {
      try {
        liveProcessorRef.current.disconnect();
        liveProcessorRef.current.onaudioprocess = null;
      } catch {
        // ignore
      }
      liveProcessorRef.current = null;
    }
    if (liveCtxRef.current) {
      try {
        void liveCtxRef.current.close();
      } catch {
        // ignore
      }
      liveCtxRef.current = null;
    }
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      liveStreamRef.current = null;
    }
    setIsLiveCallActive(false);
    setIsUserSpeaking(false);
    setIsListening(false);
    setMicLevel(0);
    setSilenceSecondsLeft(null);
  }, []);

  const commitWavSegment = useCallback((discard = false) => {
    const chunks = livePcmChunksRef.current;
    livePcmChunksRef.current = [];
    liveSpeakingRef.current = false;
    setIsUserSpeaking(false);
    setSilenceSecondsLeft(null);
    if (discard || !liveActiveRef.current || chunks.length === 0 || !liveCtxRef.current) return;
    const base64Wav = encodeWav16kBase64(chunks, liveCtxRef.current.sampleRate);
    if (base64Wav && liveOnAudioRef.current) {
      liveOnAudioRef.current(base64Wav, 'audio/wav');
    }
  }, []);

  const setLiveCallPaused = useCallback((paused: boolean) => {
    livePausedRef.current = paused;
    if (paused) {
      commitWavSegment(true);
    } else if (liveActiveRef.current) {
      setIsListening(true);
    }
  }, [commitWavSegment]);

  const flushLiveUtterance = useCallback(() => {
    commitWavSegment(false);
  }, [commitWavSegment]);

  const startLiveCall = useCallback(
    async (
      onAudioTurn: (audioBase64: string, mimeType: string) => void,
      options?: {
        silenceMs?: number;
        onBargeIn?: () => void;
      }
    ): Promise<boolean> => {
      setVoiceError(null);
      unlockAudio();
      stopBargeInMonitor();
      stopListening();

      if (liveActiveRef.current && liveStreamRef.current) {
        liveOnAudioRef.current = onAudioTurn;
        liveOnBargeInRef.current = options?.onBargeIn || null;
        liveSilenceMsRef.current = options?.silenceMs ?? 1200;
        livePausedRef.current = false;
        setIsListening(true);
        return true;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setVoiceError(
          appLang === 'bn'
            ? 'এই ব্রাউজারে লাইভ ভয়েস কল সাপোর্ট নেই।'
            : 'Live voice call is not supported in this browser.'
        );
        return false;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
        micGrantedRef.current = true;
        setMicPermission('granted');
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          micGrantedRef.current = false;
          setMicPermission('denied');
          setVoiceError(
            appLang === 'bn'
              ? 'মাইক্রোফোন অনুমতি বন্ধ আছে। ব্রাউজারের অ্যাড্রেস বারের 🔒 আইকন থেকে Microphone Allow করে আবার ট্যাপ করুন।'
              : 'Microphone permission is blocked. Allow Microphone from your browser address bar, then try again.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setVoiceError(
            appLang === 'bn'
              ? 'অন্য কোনো অ্যাপ মাইক্রোফোন ব্যবহার করছে। সেটি বন্ধ করে চেষ্টা করুন।'
              : 'Microphone is busy in another app. Close it and try again.'
          );
        } else {
          setVoiceError(
            appLang === 'bn' ? 'মাইক্রোফোন চালু করা যায়নি।' : 'Could not open microphone.'
          );
        }
        return false;
      }

      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtor();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      liveStreamRef.current = stream;
      liveCtxRef.current = ctx;
      liveProcessorRef.current = processor;
      livePcmChunksRef.current = [];
      liveOnAudioRef.current = onAudioTurn;
      liveOnBargeInRef.current = options?.onBargeIn || null;
      liveSilenceMsRef.current = options?.silenceMs ?? 1200;
      liveActiveRef.current = true;
      livePausedRef.current = false;
      liveSpeakingRef.current = false;
      setIsLiveCallActive(true);
      setIsListening(true);

      let noiseFloor = 0.012;
      let loudFrames = 0;
      let bargeFrames = 0;
      let lastLevelUiAt = 0;
      let lastSilenceSecShown: number | null = null;
      const callStartedAt = Date.now();
      const preRoll: Float32Array[] = [];

      processor.onaudioprocess = (ev) => {
        if (!liveActiveRef.current || !liveCtxRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);

        let sum = 0;
        for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
        const rms = Math.sqrt(sum / copy.length);
        const now = Date.now();

        if (now - lastLevelUiAt > 75) {
          lastLevelUiAt = now;
          setMicLevel(Math.min(1, rms * 8.5));
        }

        if (!liveSpeakingRef.current && !liveAiSpeakingRef.current) {
          noiseFloor = noiseFloor * 0.94 + Math.min(rms, 0.04) * 0.06;
          preRoll.push(copy);
          if (preRoll.length > 2) preRoll.shift();
        }

        if (now - callStartedAt < 200) return;

        if (liveAiSpeakingRef.current) {
          const bargeThreshold = Math.max(0.08, noiseFloor * 3.8);
          if (rms > bargeThreshold) {
            bargeFrames += 1;
            if (bargeFrames >= 3) {
              bargeFrames = 0;
              liveOnBargeInRef.current?.();
              livePausedRef.current = false;
              liveSpeakingRef.current = true;
              liveSpeechStartAtRef.current = now;
              liveLastLoudAtRef.current = now;
              livePcmChunksRef.current = [...preRoll, copy];
              setIsUserSpeaking(true);
              setIsListening(true);
            }
          } else {
            bargeFrames = Math.max(0, bargeFrames - 1);
          }
          return;
        }

        if (livePausedRef.current) return;

        const speechThreshold = Math.max(0.025, noiseFloor * 2.5);
        const sustainThreshold = Math.max(0.018, noiseFloor * 1.85);

        if (!liveSpeakingRef.current) {
          if (rms > speechThreshold) {
            loudFrames += 1;
            if (loudFrames >= 2) {
              loudFrames = 0;
              liveSpeakingRef.current = true;
              liveSpeechStartAtRef.current = now;
              liveLastLoudAtRef.current = now;
              livePcmChunksRef.current = [...preRoll, copy];
              setIsUserSpeaking(true);
              if (lastSilenceSecShown !== null) {
                lastSilenceSecShown = null;
                setSilenceSecondsLeft(null);
              }
            }
          } else {
            loudFrames = Math.max(0, loudFrames - 1);
          }
        } else {
          livePcmChunksRef.current.push(copy);
          if (rms > sustainThreshold) {
            liveLastLoudAtRef.current = now;
            if (lastSilenceSecShown !== null) {
              lastSilenceSecShown = null;
              setSilenceSecondsLeft(null);
            }
          } else {
            const quietMs = now - liveLastLoudAtRef.current;
            const spokenMs = liveLastLoudAtRef.current - liveSpeechStartAtRef.current;
            const silenceLimit = liveSilenceMsRef.current;
            const leftSec = Math.max(1, Math.ceil((silenceLimit - quietMs) / 1000));
            if (quietMs > 280 && leftSec !== lastSilenceSecShown) {
              lastSilenceSecShown = leftSec;
              setSilenceSecondsLeft(leftSec);
            }
            if (quietMs >= silenceLimit || now - liveSpeechStartAtRef.current > 20_000) {
              lastSilenceSecShown = null;
              commitWavSegment(spokenMs < 240);
            }
          }
        }
      };

      return true;
    },
    [appLang, commitWavSegment, stopBargeInMonitor, stopListening, unlockAudio]
  );

  useEffect(() => {
    return () => {
      clearSilenceTimers();
      stopBargeInMonitor();
      endLiveCall();
      stopSpeaking();
      stopListening();
      releaseMediaStream();
    };
  }, [clearSilenceTimers, endLiveCall, releaseMediaStream, stopBargeInMonitor, stopListening, stopSpeaking]);

  return {
    prefs,
    updatePrefs,
    isSpeaking,
    isSynthesizing,
    activeKey,
    spokenWords,
    activeWordIndex,
    ttsSource,
    isListening,
    isLiveCallActive,
    isUserSpeaking,
    micLevel,
    isTranscribing,
    interimTranscript,
    silenceSecondsLeft,
    voiceError,
    setVoiceError,
    micPermission,
    unlockAudio,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
    commitListening,
    startLiveCall,
    endLiveCall,
    setLiveCallPaused,
    flushLiveUtterance,
    startBargeInMonitor,
    stopBargeInMonitor,
  };
}
