import { useCallback, useEffect, useRef, useState } from 'react';
import type { LynxActionPayload } from '../components/LynxVoiceAssistant';

export type LiveCallStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface GeminiLiveInitConfig {
  voiceId: string;
  emotion: string;
  language: string;
  currentSection: string;
  classLevel?: string;
  group?: string;
  board?: string;
  targetExam?: string;
  appSnapshot?: string;
}

interface UseGeminiLiveCallCallbacks {
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onToolCall?: (action: LynxActionPayload) => Promise<string | void> | string | void;
  onFallbackNeeded?: (reason?: string) => void;
}

function downsampleToInt16Base64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[srcIdx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = byteLen / 2;
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

export function useGeminiLiveCall(callbacks: UseGeminiLiveCallCallbacks) {
  const [status, setStatus] = useState<LiveCallStatus>('idle');
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const scheduledSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const activeRef = useRef(false);
  const readyRef = useRef(false);
  const aiSpeakingRef = useRef(false);
  const lastAiSpokeAtRef = useRef(0);
  const userSpeakingRef = useRef(false);
  const speakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearScheduledAudio = useCallback(() => {
    for (const src of scheduledSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // ignore already-stopped node
      }
    }
    scheduledSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    if (speakingTimerRef.current) {
      clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    aiSpeakingRef.current = false;
    setIsAiSpeaking(false);
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false;
    readyRef.current = false;
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
    clearScheduledAudio();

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
      try {
        void inCtxRef.current.close();
      } catch {
        // ignore
      }
      inCtxRef.current = null;
    }
    if (outCtxRef.current) {
      try {
        void outCtxRef.current.close();
      } catch {
        // ignore
      }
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
    userSpeakingRef.current = false;
    setIsUserSpeaking(false);
    setMicLevel(0);
    setStatus('idle');
  }, [clearScheduledAudio]);

  const playPcm24k = useCallback((base64: string) => {
    const outCtx = outCtxRef.current;
    if (!outCtx || !activeRef.current) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume().catch(() => {});
    }
    const samples = base64PcmToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples as unknown as Float32Array<ArrayBuffer>, 0);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;
    scheduledSourcesRef.current.add(source);

    if (!aiSpeakingRef.current) {
      aiSpeakingRef.current = true;
      setIsAiSpeaking(true);
    }
    lastAiSpokeAtRef.current = Date.now();

    source.onended = () => {
      scheduledSourcesRef.current.delete(source);
      if (scheduledSourcesRef.current.size === 0) {
        lastAiSpokeAtRef.current = Date.now();
        if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
        speakingTimerRef.current = setTimeout(() => {
          if (scheduledSourcesRef.current.size === 0) {
            aiSpeakingRef.current = false;
            lastAiSpokeAtRef.current = Date.now();
            setIsAiSpeaking(false);
          }
        }, 140);
      }
    };

    try {
      source.start(startAt);
    } catch {
      scheduledSourcesRef.current.delete(source);
    }
  }, []);

  const start = useCallback(
    async (config: GeminiLiveInitConfig): Promise<boolean> => {
      stop();
      setError(null);
      setStatus('connecting');

      if (!navigator.mediaDevices?.getUserMedia || typeof WebSocket === 'undefined') {
        setError('লাইভ অডিও সাপোর্ট নেই।');
        setStatus('error');
        cbRef.current.onFallbackNeeded?.('unsupported');
        return false;
      }

      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        setError('অডিও ইঞ্জিন চালু করা যায়নি।');
        setStatus('error');
        cbRef.current.onFallbackNeeded?.('no_audio_ctx');
        return false;
      }

      // Open output AudioContext synchronously inside user gesture so mobile Chrome/Safari never mutes playback!
      let outCtx: AudioContext;
      try {
        outCtx = new AudioCtor({ sampleRate: 24000 });
      } catch {
        outCtx = new AudioCtor();
      }
      if (outCtx.state === 'suspended') void outCtx.resume().catch(() => {});
      outCtxRef.current = outCtx;

      // Capture microphone with hardware echo cancellation & noise suppression
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        const msg =
          name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError'
            ? 'মাইক্রোফোন অনুমতি বন্ধ আছে। ব্রাউজারের অ্যাড্রেস বারের 🔒 আইকন থেকে Microphone Allow করে আবার ট্যাপ করুন।'
            : name === 'NotReadableError' || name === 'TrackStartError'
            ? 'অন্য কোনো অ্যাপ মাইক্রোফোন ব্যবহার করছে। সেটি বন্ধ করে চেষ্টা করুন।'
            : 'মাইক্রোফোন চালু করা যায়নি।';
        stop();
        setError(msg);
        setStatus('error');
        return false;
      }

      streamRef.current = stream;
      activeRef.current = true;

      let inCtx: AudioContext;
      try {
        inCtx = new AudioCtor({ sampleRate: 16000 });
      } catch {
        inCtx = new AudioCtor();
      }
      if (inCtx.state === 'suspended') void inCtx.resume().catch(() => {});
      inCtxRef.current = inCtx;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/live-lynx`;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const finishResolve = (ok: boolean, fallbackReason?: string) => {
          if (settled) return;
          settled = true;
          if (connectTimeoutRef.current) {
            clearTimeout(connectTimeoutRef.current);
            connectTimeoutRef.current = null;
          }
          if (!ok && fallbackReason) {
            cbRef.current.onFallbackNeeded?.(fallbackReason);
          }
          resolve(ok);
        };

        let ws: WebSocket;
        try {
          ws = new WebSocket(wsUrl);
        } catch {
          stop();
          setStatus('error');
          finishResolve(false, 'ws_open_failed');
          return;
        }
        wsRef.current = ws;

        connectTimeoutRef.current = setTimeout(() => {
          if (!readyRef.current) {
            stop();
            setStatus('error');
            finishResolve(false, 'timeout');
          }
        }, 5500);

        ws.onopen = () => {
          if (!activeRef.current) {
            ws.close();
            finishResolve(false);
            return;
          }
          ws.send(JSON.stringify({ type: 'init', ...config }));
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
            setStatus('connected');

            // Start streaming 16kHz PCM mic chunks
            const micSource = inCtx.createMediaStreamSource(stream);
            const processor = inCtx.createScriptProcessor(2048, 1, 1);
            const silentGain = inCtx.createGain();
            silentGain.gain.value = 0;
            micSource.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(inCtx.destination);
            processorRef.current = processor;

            let noiseFloor = 0.012;
            let lastUiAt = 0;
            let lastVoiceAt = 0;

            processor.onaudioprocess = (audioEv) => {
              if (!activeRef.current || !readyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                return;
              }
              const input = audioEv.inputBuffer.getChannelData(0);
              let sum = 0;
              for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
              const rms = Math.sqrt(sum / input.length);
              const now = Date.now();
              const aiOutputWindow = aiSpeakingRef.current || now - lastAiSpokeAtRef.current < 380;

              if (!aiOutputWindow && rms < 0.035) {
                noiseFloor = noiseFloor * 0.96 + rms * 0.04;
              }

              // Require stronger energy during AI output so speaker bleed does not echo back as user speech
              const threshold = aiOutputWindow
                ? Math.max(0.085, noiseFloor * 4.5)
                : Math.max(0.025, noiseFloor * 2.5);
              const speakingNow = rms > threshold;
              if (speakingNow) lastVoiceAt = now;
              const activeSpeech = now - lastVoiceAt < 450;
              if (activeSpeech !== userSpeakingRef.current) {
                userSpeakingRef.current = activeSpeech;
                setIsUserSpeaking(activeSpeech);
              }
              if (now - lastUiAt > 70) {
                lastUiAt = now;
                setMicLevel(aiOutputWindow && !speakingNow ? 0 : Math.min(1, rms * 8.5));
              }

              // During AI speaker playback + short echo tail, suppress speaker-echo frames unless loud user barge-in occurs
              if (aiOutputWindow && !activeSpeech) {
                return;
              }

              const base64 = downsampleToInt16Base64(input, inCtx.sampleRate);
              try {
                wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
              } catch {
                // ignore send race
              }
            };

            finishResolve(true);
          } else if (type === 'audio' && typeof msg.data === 'string') {
            playPcm24k(msg.data);
          } else if (type === 'interrupted') {
            clearScheduledAudio();
          } else if (type === 'inputTranscript' && typeof msg.text === 'string') {
            cbRef.current.onInputTranscript?.(msg.text);
          } else if (type === 'outputTranscript' && typeof msg.text === 'string') {
            cbRef.current.onOutputTranscript?.(msg.text);
          } else if (type === 'turnComplete') {
            cbRef.current.onTurnComplete?.();
          } else if (type === 'toolCall' && typeof msg.id === 'string' && msg.action && typeof msg.action === 'object') {
            const callId = msg.id;
            const callName = typeof msg.name === 'string' ? msg.name : 'run_lynx_action';
            const action = msg.action as LynxActionPayload;
            void (async () => {
              let resultText = 'Action completed.';
              try {
                const res = await cbRef.current.onToolCall?.(action);
                if (typeof res === 'string' && res.trim()) resultText = res.trim();
              } catch (err) {
                resultText = err instanceof Error ? err.message : 'Action failed.';
              }
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({ type: 'toolResult', id: callId, name: callName, result: resultText })
                );
              }
            })();
          } else if (type === 'error') {
            const errMsg = typeof msg.message === 'string' ? msg.message : 'Live connection error.';
            setError(errMsg);
            const shouldFallback = Boolean(msg.fallback) && !settled;
            stop();
            setStatus('error');
            finishResolve(false, shouldFallback ? errMsg : undefined);
          } else if (type === 'timeout' || type === 'closed') {
            if (activeRef.current) {
              stop();
              finishResolve(false, type === 'closed' && !readyRef.current ? 'closed_early' : undefined);
            }
          }
        };

        ws.onerror = () => {
          if (!settled) {
            stop();
            setStatus('error');
            finishResolve(false, 'ws_error');
          }
        };

        ws.onclose = () => {
          if (!settled) {
            stop();
            finishResolve(false, 'ws_closed');
          } else if (activeRef.current) {
            stop();
          }
        };
      });
    },
    [clearScheduledAudio, playPcm24k, stop]
  );

  const sendText = useCallback((text: string): boolean => {
    const clean = text.trim();
    if (!clean || !readyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return false;
    }
    clearScheduledAudio();
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    return true;
  }, [clearScheduledAudio]);

  const sendContext = useCallback((config: GeminiLiveInitConfig) => {
    if (!readyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'context', ...config }));
  }, []);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    status,
    isConnected: status === 'connected',
    isConnecting: status === 'connecting',
    isAiSpeaking,
    isUserSpeaking,
    micLevel,
    error,
    start,
    stop,
    sendText,
    sendContext,
    interruptAi: clearScheduledAudio,
  };
}
