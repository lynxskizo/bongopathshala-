import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  ShieldAlert,
  SkipForward,
  Video,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { formatNum } from '../../localization/translations';
import { buildStudentContext } from '../../utils/studentContext';
import type { StudioVivaQuestion, UserProfile } from '../../types';

interface VivaMarkEntry {
  question: string;
  studentSummary: string;
  verdict: 'correct' | 'partial' | 'wrong';
  mark: number;
  remark: string;
}

interface StudioLiveVivaProps {
  topic: string;
  subject: string;
  lang: 'bn' | 'en';
  profile: UserProfile | null;
  questions: StudioVivaQuestion[];
  onSaveToNotes: (title: string, content: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type VivaStage = 'setup' | 'connecting' | 'live' | 'summarizing' | 'scorecard';
type VivaStrictness = 'board_sir' | 'admission_sir' | 'college_sir';
type VivaVoice = 'Charon' | 'Fenrir' | 'Puck' | 'Kore';

const CONDUCT_META: Record<string, { bn: string; en: string; color: string }> = {
  attentive: { bn: 'মনোযোগী', en: 'Attentive', color: '#0ea5e9' },
  respectful: { bn: 'ভদ্র ও সংযত', en: 'Respectful', color: '#10b981' },
  confident: { bn: 'আত্মবিশ্বাসী', en: 'Confident', color: '#16a34a' },
  distracted: { bn: 'অমনোযোগী — ক্যামেরায় তাকান', en: 'Distracted — focus', color: '#ef4444' },
  nervous: { bn: 'সংকোচিত / নার্ভাস', en: 'Tense / Nervous', color: '#f59e0b' },
  uncertain: { bn: 'সন্দিহান / অনুমান করছেন', en: 'Uncertain', color: '#f59e0b' },
};

function downsampleToInt16Base64(input: Float32Array, inputRate: number): string {
  const targetRate = 16000;
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[srcIdx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const bin = atob(base64);
  const byteLen = bin.length - (bin.length % 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(byteLen / 2);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 0x8000;
  return out;
}

export const StudioLiveViva: React.FC<StudioLiveVivaProps> = ({
  topic,
  subject,
  lang,
  profile,
  questions,
  onSaveToNotes,
  showToast,
}) => {
  const [localTopic, setLocalTopic] = useState(topic);
  const [stage, setStage] = useState<VivaStage>('setup');
  const [strictness, setStrictness] = useState<VivaStrictness>('board_sir');
  const [voiceId, setVoiceId] = useState<VivaVoice>('Charon');
  const [cameraOn, setCameraOn] = useState(true);
  const [micMuted, setMicMuted] = useState(false);
  const [isExaminerSpeaking, setIsExaminerSpeaking] = useState(false);
  const [isStudentSpeaking, setIsStudentSpeaking] = useState(false);
  const [mood, setMood] = useState<string>('attentive');
  const [moodTip, setMoodTip] = useState<string>('');
  const [marksLog, setMarksLog] = useState<VivaMarkEntry[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastLine, setLastLine] = useState('');
  const [scorecard, setScorecard] = useState<{
    overallScore: number;
    conductScore: number;
    confidenceScore: number;
    clarityScore: number;
    verdict: 'excellent' | 'good' | 'needs_work';
    expressionSummary: string;
    strengths: string[];
    improvements: string[];
    overallFeedback: string;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const clockIntervalRef = useRef<number | null>(null);
  const inCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const scheduledSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const activeRef = useRef(false);
  const readyRef = useRef(false);
  const micMutedRef = useRef(false);
  const aiSpeakingRef = useRef(false);
  const lastAiSpokeRef = useRef(0);
  const transcriptRef = useRef<{ role: 'examiner' | 'student'; text: string }[]>([]);
  const marksLogRef = useRef<VivaMarkEntry[]>([]);
  const conductLogRef = useRef<string[]>([]);
  const curExaminerBufRef = useRef('');
  const curStudentBufRef = useRef('');
  const startTsRef = useRef(0);

  micMutedRef.current = micMuted;

  useEffect(() => {
    if (topic) setLocalTopic(topic);
  }, [topic]);

  const clearAudioQueue = useCallback(() => {
    for (const src of scheduledSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // ignore
      }
    }
    scheduledSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    aiSpeakingRef.current = false;
    setIsExaminerSpeaking(false);
  }, []);

  const stopResources = useCallback(() => {
    activeRef.current = false;
    readyRef.current = false;
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (clockIntervalRef.current) {
      window.clearInterval(clockIntervalRef.current);
      clockIntervalRef.current = null;
    }
    clearAudioQueue();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (inCtxRef.current) {
      void inCtxRef.current.close().catch(() => undefined);
      inCtxRef.current = null;
    }
    if (outCtxRef.current) {
      void outCtxRef.current.close().catch(() => undefined);
      outCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
  }, [clearAudioQueue]);

  useEffect(() => () => stopResources(), [stopResources]);

  const flushTranscriptBuffers = () => {
    if (curStudentBufRef.current.trim()) {
      transcriptRef.current.push({ role: 'student', text: curStudentBufRef.current.trim() });
      curStudentBufRef.current = '';
    }
    if (curExaminerBufRef.current.trim()) {
      transcriptRef.current.push({ role: 'examiner', text: curExaminerBufRef.current.trim() });
      curExaminerBufRef.current = '';
    }
  };

  const playPcm24k = useCallback((base64: string) => {
    const outCtx = outCtxRef.current;
    if (!outCtx || !activeRef.current) return;
    if (outCtx.state === 'suspended') void outCtx.resume().catch(() => undefined);
    const samples = base64PcmToFloat32(base64);
    if (!samples.length) return;
    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples as unknown as Float32Array<ArrayBuffer>, 0);
    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);
    const startAt = Math.max(outCtx.currentTime + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;
    scheduledSourcesRef.current.add(src);
    aiSpeakingRef.current = true;
    lastAiSpokeRef.current = Date.now();
    setIsExaminerSpeaking(true);
    src.onended = () => {
      scheduledSourcesRef.current.delete(src);
      if (scheduledSourcesRef.current.size === 0) {
        lastAiSpokeRef.current = Date.now();
        window.setTimeout(() => {
          if (scheduledSourcesRef.current.size === 0) {
            aiSpeakingRef.current = false;
            setIsExaminerSpeaking(false);
          }
        }, 160);
      }
    };
    try {
      src.start(startAt);
    } catch {
      scheduledSourcesRef.current.delete(src);
    }
  }, []);

  const startLiveViva = async () => {
    const cleanTopic = localTopic.trim();
    if (!cleanTopic) {
      setErrorMsg(
        lang === 'bn' ? 'দয়া করে আগে ভাইভার টপিক লিখুন।' : 'Please enter a viva topic before starting.'
      );
      return;
    }

    stopResources();
    setErrorMsg(null);
    setScorecard(null);
    setMarksLog([]);
    marksLogRef.current = [];
    conductLogRef.current = [];
    setMood('attentive');
    setMoodTip('');
    setLastLine('');
    setElapsedSec(0);
    transcriptRef.current = [];
    curExaminerBufRef.current = '';
    curStudentBufRef.current = '';
    setStage('connecting');

    if (!navigator.mediaDevices?.getUserMedia || typeof WebSocket === 'undefined') {
      setErrorMsg(
        lang === 'bn'
          ? 'এই ব্রাউজারে লাইভ অডিও/ভিডিও সাপোর্ট নেই। প্র্যাকটিস Q&A মোড ব্যবহার করুন।'
          : 'Live audio/video is not supported in this browser.'
      );
      setStage('setup');
      return;
    }

    const AudioCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) {
      setErrorMsg(lang === 'bn' ? 'অডিও ইঞ্জিন চালু করা যায়নি।' : 'Audio engine unavailable.');
      setStage('setup');
      return;
    }

    let outCtx: AudioContext;
    try {
      outCtx = new AudioCtor({ sampleRate: 24000 });
    } catch {
      outCtx = new AudioCtor();
    }
    if (outCtx.state === 'suspended') void outCtx.resume().catch(() => undefined);
    outCtxRef.current = outCtx;

    let stream: MediaStream;
    let actualCameraUsed = false;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        video: cameraOn ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } } : false,
      });
      actualCameraUsed = stream.getVideoTracks().length > 0;
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        });
        setCameraOn(false);
        showToast(
          lang === 'bn' ? 'ক্যামেরা ছাড়া অডিও মোডে ভাইভা চালু হচ্ছে।' : 'Starting audio-only viva.',
          'info'
        );
      } catch {
        setErrorMsg(
          lang === 'bn'
            ? 'মাইক্রোফোন অনুমতি দিন অথবা প্র্যাকটিস Q&A মোড ব্যবহার করুন।'
            : 'Please allow microphone access or use Practice Q&A.'
        );
        setStage('setup');
        return;
      }
    }

    streamRef.current = stream;
    activeRef.current = true;

    let inCtx: AudioContext;
    try {
      inCtx = new AudioCtor({ sampleRate: 16000 });
    } catch {
      inCtx = new AudioCtor();
    }
    if (inCtx.state === 'suspended') void inCtx.resume().catch(() => undefined);
    inCtxRef.current = inCtx;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/api/live-viva`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (!activeRef.current) return;
      const sCtx = buildStudentContext(profile);
      ws.send(
        JSON.stringify({
          type: 'init',
          topic: cleanTopic,
          subject,
          language: lang,
          strictness,
          voiceId,
          classLevel: sCtx.classLevel,
          board: sCtx.board,
          questions: questions.map((q) => q.question),
        })
      );
    };

    ws.onmessage = (ev) => {
      if (!activeRef.current) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || '');

      if (type === 'ready') {
        readyRef.current = true;
        startTsRef.current = Date.now();
        setStage('live');
        clockIntervalRef.current = window.setInterval(() => {
          setElapsedSec(Math.floor((Date.now() - startTsRef.current) / 1000));
        }, 1000);

        if (videoElRef.current && actualCameraUsed) {
          videoElRef.current.srcObject = stream;
          void videoElRef.current.play().catch(() => undefined);
        }

        const src = inCtx.createMediaStreamSource(stream);
        const proc = inCtx.createScriptProcessor(2048, 1, 1);
        const silent = inCtx.createGain();
        silent.gain.value = 0;
        src.connect(proc);
        proc.connect(silent);
        silent.connect(inCtx.destination);
        processorRef.current = proc;

        proc.onaudioprocess = (audioEv) => {
          if (!activeRef.current || !readyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            return;
          }
          if (micMutedRef.current) return;
          const input = audioEv.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
          const rms = Math.sqrt(sum / input.length);
          const aiWindow = aiSpeakingRef.current || Date.now() - lastAiSpokeRef.current < 380;
          const threshold = aiWindow ? 0.095 : 0.024;
          const speaking = rms > threshold;
          setIsStudentSpeaking(speaking);
          if (aiWindow && !speaking) return;
          const b64 = downsampleToInt16Base64(input, inCtx.sampleRate);
          try {
            wsRef.current.send(JSON.stringify({ type: 'audio', data: b64 }));
          } catch {
            // ignore
          }
        };

        if (actualCameraUsed) {
          frameIntervalRef.current = window.setInterval(() => {
            if (!activeRef.current || !readyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
              return;
            }
            const video = videoElRef.current;
            const canvas = canvasRef.current;
            if (!video || !canvas || video.readyState < 2) return;
            const w = 360;
            const h = Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * w) || 270;
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.drawImage(video, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.55);
            const base64 = dataUrl.split(',')[1];
            if (base64) {
              try {
                wsRef.current.send(JSON.stringify({ type: 'video', data: base64 }));
              } catch {
                // ignore
              }
            }
          }, 1250);
        }
      } else if (type === 'audio' && typeof msg.data === 'string') {
        playPcm24k(msg.data);
      } else if (type === 'inputTranscript' && typeof msg.text === 'string') {
        curStudentBufRef.current = `${curStudentBufRef.current} ${msg.text}`.trim();
      } else if (type === 'outputTranscript' && typeof msg.text === 'string') {
        curExaminerBufRef.current = `${curExaminerBufRef.current} ${msg.text}`.trim();
        setLastLine(curExaminerBufRef.current.slice(-220));
      } else if (type === 'turnComplete') {
        flushTranscriptBuffers();
      } else if (type === 'interrupted') {
        clearAudioQueue();
      } else if (type === 'mood' && typeof msg.mood === 'string') {
        setMood(msg.mood);
        if (conductLogRef.current[conductLogRef.current.length - 1] !== msg.mood) {
          conductLogRef.current = [...conductLogRef.current, msg.mood].slice(-30);
        }
        if (typeof msg.tip === 'string' && msg.tip.trim()) {
          setMoodTip(msg.tip.trim());
        }
      } else if (type === 'mark' && msg.entry && typeof msg.entry === 'object') {
        const entry = msg.entry as VivaMarkEntry;
        marksLogRef.current = [...marksLogRef.current, entry];
        setMarksLog([...marksLogRef.current]);
      } else if (type === 'error' && typeof msg.message === 'string') {
        setErrorMsg(msg.message);
        stopResources();
        setStage('setup');
      } else if (type === 'closed' || type === 'timeout') {
        if (activeRef.current) {
          void finishAndScore();
        }
      }
    };

    ws.onerror = () => {
      if (!activeRef.current) return;
      setErrorMsg(
        lang === 'bn'
          ? 'লাইভ ভাইভা সংযোগ করা যায়নি। প্র্যাকটিস Q&A মোড ব্যবহার করুন।'
          : 'Could not connect live viva. Please try Practice Q&A.'
      );
      stopResources();
      setStage('setup');
    };
  };

  const finishAndScore = async () => {
    flushTranscriptBuffers();
    const duration = Math.max(elapsedSec, startTsRef.current ? Math.floor((Date.now() - startTsRef.current) / 1000) : 0);
    const snapshot = [...transcriptRef.current];
    const marksSnapshot = [...marksLogRef.current];
    const conductSnapshot = [...conductLogRef.current];
    stopResources();
    setStage('summarizing');
    try {
      const res = await api.summarizeVivaSession({
        topic: localTopic.trim() || topic,
        subject,
        language: lang,
        strictness,
        cameraUsed: cameraOn,
        durationSec: duration,
        marksLog: marksSnapshot,
        conductLog: conductSnapshot,
        transcript: snapshot,
      });
      setScorecard(res);
    } catch {
      const avg = marksSnapshot.length
        ? Math.round(marksSnapshot.reduce((a, b) => a + b.mark, 0) / marksSnapshot.length)
        : 0;
      setScorecard({
        overallScore: avg,
        conductScore: 6,
        confidenceScore: avg,
        clarityScore: avg,
        verdict: avg >= 8 ? 'excellent' : avg >= 5 ? 'good' : 'needs_work',
        expressionSummary:
          lang === 'bn' ? 'আচরণ ও মনোযোগের তথ্য সীমিত ছিল।' : 'Limited conduct cues observed.',
        strengths: [],
        improvements: [
          lang === 'bn' ? 'সংজ্ঞা, সূত্র ও একক নির্ভুলভাবে পড়ুন।' : 'Revise exact definitions, formulas, and units.',
        ],
        overallFeedback:
          lang === 'bn' ? 'মূল্যায়ন সম্পন্ন। দুর্বল অংশ পুনরায় প্রস্তুতি নিন।' : 'Evaluation complete. Revise weak areas.',
      });
    } finally {
      setStage('scorecard');
    }
  };

  const toggleCameraLive = () => {
    const tracks = streamRef.current?.getVideoTracks() || [];
    if (tracks.length > 0) {
      const next = !cameraOn;
      tracks.forEach((t) => {
        t.enabled = next;
      });
      setCameraOn(next);
    }
  };

  const askNextQuestion = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      clearAudioQueue();
      wsRef.current.send(JSON.stringify({ type: 'next_question', language: lang }));
    }
  };

  const conductInfo = CONDUCT_META[mood] || CONDUCT_META.attentive;
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
  const correctCount = marksLog.filter((m) => m.verdict === 'correct').length;

  if (stage === 'setup') {
    return (
      <div className="app-surface-alt rounded-3xl p-5 border app-border space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-slate-800 to-rose-700 text-white flex items-center justify-center shrink-0 shadow-md">
            <Video className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm sm:text-base font-extrabold text-primary">
              {lang === 'bn' ? 'বোর্ড পরীক্ষক স্যার — লাইভ ভাইভা রুম' : 'Board Examiner Sir — Live Viva Room'}
            </h4>
            <p className="text-xs text-secondary leading-relaxed mt-0.5">
              {lang === 'bn'
                ? 'কোনো অতিরিক্ত কথা বা বন্ধুভাবাপন্ন আলাপ নয় — সরাসরি আপনার টপিকের ওপর একটি একটি করে প্রশ্ন হবে। প্রতিটি উত্তর ও আপনার আচরণ/মনোযোগ যাচাই করে কঠোরভাবে নম্বর দেওয়া হবে।'
                : 'No small talk or casual chatter — strict, dignified, sequential questioning strictly on your topic. Every answer and your conduct/focus are verified and scored accurately.'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
            {lang === 'bn' ? 'ভাইভার টপিক (আবশ্যক)' : 'Viva Topic (Required)'}
          </label>
          <input
            type="text"
            value={localTopic}
            onChange={(e) => {
              setLocalTopic(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={
              lang === 'bn'
                ? 'যেমন: নিউটনের গতিসূত্র, তড়িৎচৌম্বকীয় আবেশ, জৈব রসায়ন...'
                : 'e.g. Newton Laws, Electromagnetic Induction, Organic Chemistry...'
            }
            className="app-input w-full px-4 py-2.5 rounded-2xl text-sm"
          />
        </div>

        {errorMsg && (
          <div className="rounded-2xl px-3.5 py-2.5 text-xs font-bold border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
              {lang === 'bn' ? 'পরীক্ষকের মান' : 'Examiner Standard'}
            </span>
            <div className="flex gap-1.5">
              {([
                { id: 'board_sir', bn: 'বোর্ড স্যার', en: 'Board Sir' },
                { id: 'admission_sir', bn: 'ভর্তি স্যার', en: 'Admission' },
                { id: 'college_sir', bn: 'কলেজ স্যার', en: 'College' },
              ] as const).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStrictness(s.id)}
                  className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all ${
                    strictness === s.id ? 'btn-primary' : 'app-surface border app-border text-secondary'
                  }`}
                >
                  {lang === 'bn' ? s.bn : s.en}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
              {lang === 'bn' ? 'স্যারের কণ্ঠ' : 'Examiner Voice'}
            </span>
            <div className="flex gap-1.5">
              {(['Charon', 'Fenrir', 'Puck', 'Kore'] as VivaVoice[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVoiceId(v)}
                  className={`flex-1 py-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all ${
                    voiceId === v ? 'btn-primary' : 'app-surface border app-border text-secondary'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setCameraOn((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
              cameraOn
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'app-surface app-border text-secondary'
            }`}
          >
            {cameraOn ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
            <span>
              {cameraOn
                ? lang === 'bn'
                  ? 'ক্যামেরা চালু (আচরণ ও মনোযোগ)'
                  : 'Camera ON (Conduct tracking)'
                : lang === 'bn'
                ? 'শুধু অডিও মোড'
                : 'Audio-only mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void startLiveViva()}
            className="btn-primary px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>{lang === 'bn' ? 'ভাইভা শুরু করুন' : 'Start Formal Viva'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'connecting' || stage === 'summarizing') {
    return (
      <div className="app-surface-alt rounded-3xl p-8 border app-border text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
        <p className="text-sm font-extrabold text-primary">
          {stage === 'connecting'
            ? lang === 'bn'
              ? 'পরীক্ষক স্যারের সাথে সংযুক্ত হচ্ছে...'
              : 'Connecting to examiner...'
            : lang === 'bn'
            ? 'স্যার আপনার উত্তর ও আচরণের মূল্যায়নপত্র তৈরি করছেন...'
            : 'Preparing strict evaluation sheet...'}
        </p>
        <p className="text-[11px] text-muted">
          {lang === 'bn' ? 'সোজা হয়ে বসুন ও ক্যামেরার দিকে তাকান।' : 'Sit upright and maintain eye contact.'}
        </p>
      </div>
    );
  }

  if (stage === 'scorecard' && scorecard) {
    return (
      <div className="app-surface-alt rounded-3xl p-5 border app-border space-y-4 animate-page-in">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[var(--accent)]" />
            <h4 className="text-sm sm:text-base font-extrabold text-primary">
              {lang === 'bn' ? 'পরীক্ষক স্যারের চূড়ান্ত মূল্যায়নপত্র' : 'Examiner Evaluation Sheet'}
            </h4>
          </div>
          <span className="text-[11px] font-bold uppercase px-2.5 py-1 rounded-full app-surface border app-border text-primary">
            {scorecard.verdict.replace('_', ' ')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          {[
            { val: scorecard.overallScore, bn: 'মোট উত্তর মান', en: 'Accuracy', color: '#0ea5e9' },
            { val: scorecard.conductScore, bn: 'আচরণ ও ভদ্রতা', en: 'Conduct', color: '#10b981' },
            { val: scorecard.confidenceScore, bn: 'আত্মবিশ্বাস', en: 'Confidence', color: '#6366f1' },
            { val: scorecard.clarityScore, bn: 'স্পষ্টতা', en: 'Clarity', color: '#f59e0b' },
          ].map((m) => (
            <div key={m.en} className="app-surface rounded-2xl p-3 border app-border">
              <p className="text-xl sm:text-2xl font-extrabold tabular-nums" style={{ color: m.color }}>
                {formatNum(m.val, lang)}/{formatNum(10, lang)}
              </p>
              <p className="text-[10px] font-bold text-muted uppercase tracking-wide mt-0.5">
                {lang === 'bn' ? m.bn : m.en}
              </p>
            </div>
          ))}
        </div>

        {marksLog.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              {lang === 'bn' ? 'প্রশ্নভিত্তিক যাচাই ও নম্বর' : 'Question-by-Question Verification'}
            </p>
            <div className="space-y-2">
              {marksLog.map((m, i) => (
                <div key={i} className="app-surface rounded-2xl p-3 border app-border space-y-1 text-xs studio-prose">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-extrabold text-primary">
                      {formatNum(i + 1, lang)}. {m.question}
                    </p>
                    <span
                      className="shrink-0 inline-flex items-center gap-1 font-extrabold tabular-nums px-2 py-0.5 rounded-lg text-[11px]"
                      style={{
                        color: m.verdict === 'correct' ? '#16a34a' : m.verdict === 'partial' ? '#d97706' : '#dc2626',
                        background: m.verdict === 'correct' ? 'rgba(22,163,74,0.12)' : m.verdict === 'partial' ? 'rgba(217,119,6,0.12)' : 'rgba(220,38,38,0.12)',
                      }}
                    >
                      {m.verdict === 'correct' ? <CheckCircle2 className="w-3 h-3" /> : m.verdict === 'wrong' ? <XCircle className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                      {formatNum(m.mark, lang)}/{formatNum(10, lang)}
                    </span>
                  </div>
                  {m.studentSummary && (
                    <p className="text-[11px] text-secondary">
                      <span className="font-bold text-primary">{lang === 'bn' ? 'আপনার উত্তর: ' : 'Answered: '}</span>
                      {m.studentSummary}
                    </p>
                  )}
                  {m.remark && <p className="text-[11px] text-muted italic">{m.remark}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {scorecard.expressionSummary && (
          <div className="rounded-2xl p-3.5 app-surface border app-border space-y-1 studio-prose">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
              {lang === 'bn' ? 'আচরণ ও মনোযোগ পর্যবেক্ষণ' : 'Conduct & Demeanor Observation'}
            </p>
            <p className="text-xs text-primary leading-relaxed">{scorecard.expressionSummary}</p>
          </div>
        )}

        {scorecard.overallFeedback && (
          <p className="text-xs sm:text-sm text-primary leading-relaxed font-semibold studio-prose">
            {scorecard.overallFeedback}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {scorecard.strengths.length > 0 && (
            <div className="rounded-2xl p-3 bg-emerald-500/10 border border-emerald-500/25 space-y-1">
              <p className="font-extrabold text-emerald-700 dark:text-emerald-300">
                {lang === 'bn' ? 'সঠিক দিকগুলো' : 'Verified Strengths'}
              </p>
              {scorecard.strengths.map((s, i) => (
                <p key={i} className="text-primary leading-snug">• {s}</p>
              ))}
            </div>
          )}
          {scorecard.improvements.length > 0 && (
            <div className="rounded-2xl p-3 bg-rose-500/10 border border-rose-500/25 space-y-1">
              <p className="font-extrabold text-rose-700 dark:text-rose-300">
                {lang === 'bn' ? 'সংশোধনীয় ত্রুটি' : 'Required Corrections'}
              </p>
              {scorecard.improvements.map((s, i) => (
                <p key={i} className="text-primary leading-snug">• {s}</p>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const md = [
                `# Viva Evaluation: ${localTopic || topic}`,
                `- Accuracy: ${scorecard.overallScore}/10 | Conduct: ${scorecard.conductScore}/10 | Confidence: ${scorecard.confidenceScore}/10 | Clarity: ${scorecard.clarityScore}/10`,
                ...(marksLog.length
                  ? [
                      '## Questions',
                      ...marksLog.map(
                        (m, i) => `${i + 1}. **${m.question}** — ${m.verdict.toUpperCase()} (${m.mark}/10) — ${m.remark}`
                      ),
                    ]
                  : []),
                `## Conduct\n${scorecard.expressionSummary}`,
                `## Remark\n${scorecard.overallFeedback}`,
              ].join('\n\n');
              onSaveToNotes(`Viva: ${localTopic || topic}`, md);
            }}
            className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মূল্যায়নপত্র সেভ' : 'Save Sheet'}</span>
          </button>
          <button
            type="button"
            onClick={() => setStage('setup')}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'নতুন ভাইভা' : 'Retake Viva'}</span>
          </button>
        </div>
      </div>
    );
  }

  // LIVE stage
  return (
    <div className="app-surface-alt rounded-3xl p-4 sm:p-5 border app-border space-y-4">
      <canvas ref={canvasRef} className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
          <span className="text-xs font-extrabold text-primary tabular-nums">{formatTime(elapsedSec)}</span>
          {marksLog.length > 0 && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg app-surface border app-border text-primary tabular-nums">
              {lang === 'bn'
                ? `সঠিক: ${formatNum(correctCount, 'bn')}/${formatNum(marksLog.length, 'bn')}`
                : `Right: ${correctCount}/${marksLog.length}`}
            </span>
          )}
        </div>
        <div
          className="px-3 py-1 rounded-full text-[11px] font-extrabold border"
          style={{
            color: conductInfo.color,
            borderColor: conductInfo.color,
            background: `${conductInfo.color}14`,
          }}
        >
          {lang === 'bn' ? conductInfo.bn : conductInfo.en}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
        {/* Strict Examiner Presence Card */}
        <div className="rounded-3xl p-5 bg-gradient-to-br from-slate-950 via-slate-900 to-rose-950 text-white flex flex-col items-center justify-center gap-3 min-h-[200px] border border-white/10">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center transition-transform duration-300 ${
              isExaminerSpeaking ? 'scale-105 ring-4 ring-rose-400/45' : 'scale-100 ring-2 ring-white/20'
            }`}
            style={{ background: 'linear-gradient(135deg, #334155, #be123c)' }}
          >
            <Mic className="w-7 h-7 text-white" />
          </div>
          <div className="text-center space-y-1">
            <p className="text-xs font-extrabold tracking-wide">
              {isExaminerSpeaking
                ? lang === 'bn'
                  ? 'পরীক্ষক স্যার প্রশ্ন করছেন...'
                  : 'Examiner speaking...'
                : isStudentSpeaking
                ? lang === 'bn'
                  ? 'স্যার মনোযোগ দিয়ে শুনছেন...'
                  : 'Listening & verifying...'
                : lang === 'bn'
                ? 'সংক্ষিপ্ত ও সঠিক উত্তর দিন'
                : 'Answer concisely & accurately'}
            </p>
            {lastLine && (
              <p className="text-[11px] text-slate-200/90 line-clamp-2 max-w-[240px] leading-snug">{lastLine}</p>
            )}
          </div>
        </div>

        {/* Mirrored Student Camera Card */}
        <div className="rounded-3xl overflow-hidden bg-slate-950 border border-white/10 relative min-h-[200px] flex items-center justify-center">
          {cameraOn ? (
            <video
              ref={videoElRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover max-h-[240px]"
              style={{ transform: 'scaleX(-1)' }}
            />
          ) : (
            <div className="text-center text-slate-400 space-y-1 p-4">
              <CameraOff className="w-7 h-7 mx-auto opacity-60" />
              <p className="text-[11px] font-semibold">
                {lang === 'bn' ? 'অডিও-অনলি মোড চালু' : 'Audio-only mode active'}
              </p>
            </div>
          )}
          {moodTip && (
            <div className="absolute bottom-2 left-2 right-2 rounded-xl bg-black/75 backdrop-blur-sm text-white text-[11px] font-semibold px-3 py-1.5 text-center border border-white/10">
              {moodTip}
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setMicMuted((m) => !m)}
          className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            micMuted ? 'btn-accent-danger' : 'btn-secondary'
          }`}
        >
          {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{micMuted ? (lang === 'bn' ? 'আনমিউট' : 'Unmute') : (lang === 'bn' ? 'মিউট' : 'Mute')}</span>
        </button>

        {streamRef.current && streamRef.current.getVideoTracks().length > 0 && (
          <button
            type="button"
            onClick={toggleCameraLive}
            className="btn-secondary px-3.5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
            <span>{cameraOn ? (lang === 'bn' ? 'ক্যামেরা বন্ধ' : 'Cam Off') : (lang === 'bn' ? 'ক্যামেরা চালু' : 'Cam On')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={askNextQuestion}
          className="btn-secondary px-3.5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <SkipForward className="w-4 h-4" />
          <span>{lang === 'bn' ? 'পরের প্রশ্ন' : 'Next Q'}</span>
        </button>

        <button
          type="button"
          onClick={() => void finishAndScore()}
          className="btn-accent-danger px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          <span>{lang === 'bn' ? 'শেষ ও নম্বরপত্র' : 'End & Grade'}</span>
        </button>
      </div>
    </div>
  );
};
