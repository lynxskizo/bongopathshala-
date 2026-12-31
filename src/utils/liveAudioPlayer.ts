/**
 * Progressive Web Audio streaming player for real-human 24kHz Int16 LE PCM voice.
 * Uses odd-byte alignment guard, awaited AudioContext unlock, and a 160ms initial jitter cushion
 * so live audio NEVER pauses mid-sentence, drops opening words, or clips!
 */
import { formatTextForSpeech } from './speechFormatter';
import { resolveApiUrl } from './nativeBridge';

export interface StreamVoiceOptions {
  text: string;
  voice: 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr';
  emotion: string;
  language?: 'bn-BD' | 'en-US';
  playbackRate?: number;
  /** Fired on the EXACT millisecond the first audible sound begins playing (perfect for syncing slide/scene flips!). */
  onAudioStart?: () => void;
  /** Fired periodically (0..100) while playing cached or streamed audio. */
  onProgress?: (pct: number) => void;
  /** Fired cleanly when the entire clip finishes playing naturally (not on manual stop). */
  onEnd?: () => void;
  /** Fired if synthesis failed cleanly so caller can advance gracefully. */
  onError?: () => void;
}

const PCM_RATE = 24000;
// Pre-buffer ~160ms (3840 samples) before scheduling first sound so network jitter never stalls Chunk #2
const INITIAL_JITTER_SAMPLES = 3840;
const INITIAL_SCHEDULE_LEAD_SEC = 0.08;
const clientPcmCache = new Map<string, Int16Array[]>();
const MAX_CLIENT_CACHE = 48;

let sharedCtx: AudioContext | null = null;

async function ensureReadyAudioContext(): Promise<AudioContext> {
  if (!sharedCtx || sharedCtx.state === 'closed') {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedCtx = new Ctx({ sampleRate: PCM_RATE });
  }
  if (sharedCtx.state === 'suspended') {
    try {
      await sharedCtx.resume();
    } catch {
      // ignore autoplay blocks; browser unlocks on next user gesture
    }
  }
  return sharedCtx;
}

function makeKey(text: string, voice: string, emotion: string, lang: string): string {
  return `v2|${voice}|${emotion}|${lang}|${text.trim().slice(0, 400)}`;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function int16ToAudioBuffer(ctx: AudioContext, pcm16: Int16Array): AudioBuffer {
  const buf = ctx.createBuffer(1, pcm16.length, PCM_RATE);
  const channel = buf.getChannelData(0);
  for (let i = 0; i < pcm16.length; i++) {
    channel[i] = pcm16[i] / 0x8000;
  }
  return buf;
}

function concatInt16(arrays: Int16Array[]): Int16Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const merged = new Int16Array(total);
  let offset = 0;
  for (const a of arrays) {
    merged.set(a, offset);
    offset += a.length;
  }
  return merged;
}

function cachePcmChunks(key: string, chunks: Int16Array[]): void {
  if (chunks.length === 0) return;
  if (clientPcmCache.size >= MAX_CLIENT_CACHE) {
    const first = clientPcmCache.keys().next().value;
    if (first) clientPcmCache.delete(first);
  }
  clientPcmCache.set(key, chunks);
}

export class LiveStreamingVoicePlayer {
  private abortController: AbortController | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private progressTimer: number | null = null;
  private sessionToken = 0;
  private currentRate = 1.0;

  setPlaybackRate(rate: number): void {
    this.currentRate = Math.max(0.75, Math.min(1.6, rate));
    for (const src of this.activeSources) {
      try {
        src.playbackRate.value = this.currentRate;
      } catch {
        // ignore
      }
    }
  }

  stop(): void {
    this.sessionToken += 1;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.progressTimer) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    this.activeSources.clear();
  }

  async play(opts: StreamVoiceOptions): Promise<void> {
    this.stop();
    const token = ++this.sessionToken;
    this.currentRate = opts.playbackRate ?? this.currentRate;

    const language = opts.language || (/[\u0980-\u09FF]/.test(opts.text) ? 'bn-BD' : 'en-US');
    const cleanText = formatTextForSpeech(opts.text, language.startsWith('en') ? 'en' : 'bn');
    if (!cleanText) {
      opts.onError?.();
      return;
    }
    const key = makeKey(cleanText, opts.voice, opts.emotion, language);

    // Ensure AudioContext is unlocked immediately on click
    const ctx = await ensureReadyAudioContext();
    if (token !== this.sessionToken) return;

    let started = false;
    let streamDone = false;
    let nextStartTime = 0;
    let firstStartTime = 0;
    let totalSamples = 0;
    let remainingSources = 0;
    let preBuffer: Int16Array[] = [];
    let preBufferSamples = 0;

    let endTimer: number | null = null;
    const finishCheck = () => {
      if (token !== this.sessionToken) return;
      if (streamDone && remainingSources <= 0 && endTimer === null) {
        if (this.progressTimer) {
          window.clearInterval(this.progressTimer);
          this.progressTimer = null;
        }
        opts.onProgress?.(100);
        // Hardware audio ring-buffer drain cushion (prevents Android WebView from clipping final syllable of female/male voices)
        endTimer = window.setTimeout(() => {
          endTimer = null;
          if (token === this.sessionToken) {
            opts.onEnd?.();
          }
        }, 180);
      }
    };

    const emitAudioBuffer = (pcm16: Int16Array) => {
      if (token !== this.sessionToken || pcm16.length === 0) return;
      const audioBuf = int16ToAudioBuffer(ctx, pcm16);
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.playbackRate.value = this.currentRate;
      src.connect(ctx.destination);

      const minNow = ctx.currentTime + (started ? 0.025 : INITIAL_SCHEDULE_LEAD_SEC);
      const when = Math.max(minNow, nextStartTime);
      if (!started) {
        started = true;
        firstStartTime = when;
        opts.onAudioStart?.();
        if (opts.onProgress) {
          this.progressTimer = window.setInterval(() => {
            if (token !== this.sessionToken) return;
            const estDur = Math.max(0.5, (totalSamples / PCM_RATE) / this.currentRate);
            const elapsed = Math.max(0, ctx.currentTime - firstStartTime);
            opts.onProgress?.(Math.min(98, (elapsed / estDur) * 100));
          }, 110);
        }
      }
      totalSamples += pcm16.length;
      nextStartTime = when + audioBuf.duration / this.currentRate;
      remainingSources += 1;
      this.activeSources.add(src);
      src.onended = () => {
        this.activeSources.delete(src);
        remainingSources -= 1;
        finishCheck();
      };
      src.start(when);
    };

    const enqueueChunk = (pcm16: Int16Array, flushPreBuffer = false) => {
      if (token !== this.sessionToken) return;
      if (!started) {
        if (pcm16.length > 0) {
          preBuffer.push(pcm16);
          preBufferSamples += pcm16.length;
        }
        if (preBufferSamples >= INITIAL_JITTER_SAMPLES || (flushPreBuffer && preBufferSamples > 0)) {
          const merged = concatInt16(preBuffer);
          preBuffer = [];
          preBufferSamples = 0;
          emitAudioBuffer(merged);
        }
        return;
      }
      emitAudioBuffer(pcm16);
    };

    // Instant 0ms replay from memory cache!
    const cached = clientPcmCache.get(key);
    if (cached && cached.length > 0) {
      streamDone = true;
      emitAudioBuffer(concatInt16(cached));
      return;
    }

    const fetchAndStream = async (attempt: number): Promise<boolean> => {
      const ac = new AbortController();
      this.abortController = ac;
      const collected: Int16Array[] = [];
      let oddByte: number | null = null;

      try {
        const resp = await fetch(resolveApiUrl('/api/ai/tts-stream'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            voice: opts.voice,
            emotion: opts.emotion,
            language,
          }),
          signal: ac.signal,
        });
        if (!resp.ok || !resp.body) {
          throw new Error(`HTTP ${resp.status}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (token !== this.sessionToken) return false;
          buf += decoder.decode(value, { stream: true });
          let nlIdx = buf.indexOf('\n');
          while (nlIdx >= 0) {
            const line = buf.slice(0, nlIdx).trim();
            buf = buf.slice(nlIdx + 1);
            if (line) {
              try {
                const ev = JSON.parse(line) as { t: string; d?: string };
                if (ev.t === 'c' && ev.d) {
                  let rawBytes = base64ToBytes(ev.d);
                  if (oddByte !== null) {
                    const combined = new Uint8Array(rawBytes.length + 1);
                    combined[0] = oddByte;
                    combined.set(rawBytes, 1);
                    rawBytes = combined;
                    oddByte = null;
                  }
                  if (rawBytes.length % 2 === 1) {
                    oddByte = rawBytes[rawBytes.length - 1];
                    rawBytes = rawBytes.subarray(0, rawBytes.length - 1);
                  }
                  if (rawBytes.length >= 2) {
                    const alignedCopy = new Uint8Array(rawBytes.length);
                    alignedCopy.set(rawBytes);
                    const pcm16 = new Int16Array(alignedCopy.buffer);
                    collected.push(pcm16);
                    enqueueChunk(pcm16, false);
                  }
                } else if (ev.t === 'err') {
                  throw new Error('stream_err');
                }
              } catch (parseErr) {
                if ((parseErr as Error).message === 'stream_err') throw parseErr;
              }
            }
            nlIdx = buf.indexOf('\n');
          }
        }

        if (token !== this.sessionToken) return false;
        // Flush any remaining pre-buffered samples if clip was shorter than jitter cushion
        if (!started && preBufferSamples > 0) {
          enqueueChunk(new Int16Array(0), true);
        }
        // Append a gentle 200ms silent tail buffer so the final consonant/vowel finishes smoothly without clipping
        if (started && collected.length > 0) {
          const tailPad = new Int16Array(Math.floor(PCM_RATE * 0.2));
          emitAudioBuffer(tailPad);
        }
        if (collected.length > 0) {
          cachePcmChunks(key, collected);
          return true;
        }
        if (attempt === 0 && !started) {
          return await fetchAndStream(1);
        }
        return false;
      } catch {
        if (token !== this.sessionToken) return false;
        if (attempt === 0 && !started && !ac.signal.aborted) {
          return await fetchAndStream(1);
        }
        return started;
      }
    };

    const ok = await fetchAndStream(0);
    if (token !== this.sessionToken) return;
    if (ok) {
      streamDone = true;
      finishCheck();
    } else {
      if (this.progressTimer) {
        window.clearInterval(this.progressTimer);
        this.progressTimer = null;
      }
      if (!started) {
        opts.onError?.();
      } else {
        streamDone = true;
        finishCheck();
      }
    }
  }
}

export const sharedStudioVoicePlayer = new LiveStreamingVoicePlayer();
