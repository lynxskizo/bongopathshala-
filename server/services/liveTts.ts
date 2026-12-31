import { Modality } from '@google/genai';
import { getLiveGeminiClient, LIVE_VOICE_MODEL, getCachedAIJson, setCachedAIJson, makeCacheKey } from '../config/gemini.ts';
import { formatTextForSpeech } from '../../src/utils/speechFormatter.ts';

const LIVE_ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const EMOTION_DIRECTIVES: Record<string, string> = {
  podcast_host: 'Warm, lively, engaging Bangladeshi podcast host with natural pacing and friendly inflection.',
  warm_mentor: 'Kind, encouraging, calm senior teacher with clear diction and smooth natural flow.',
  cheerful: 'Bright, upbeat, genuinely smiling human voice with lively intonation.',
  energetic: 'Dynamic, enthusiastic, motivating teacher voice with crisp rhythm.',
  storyteller: 'Expressive, vivid storyteller bringing scenes and dialogue to life naturally.',
  calm: 'Gentle, steady, soothing human voice with soft natural flow.',
  serious: 'Composed, authoritative, crisp exam-coach tone with sharp clarity.',
};

export function buildWavFromPcm16(pcm: Buffer, sampleRate = 24000, channels = 1, bitDepth = 16): Buffer {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export function stripWavHeaderIfPresent(buf: Buffer): Buffer {
  if (buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
    return buf.subarray(44);
  }
  return buf;
}

export interface LiveTtsOptions {
  text: string;
  voice?: string;
  emotion?: string;
  language?: string;
  callerKey?: string;
  onPcmChunk?: (base64Chunk: string) => void;
  abortSignal?: AbortSignal;
}

export interface LiveTtsResult {
  pcm: Buffer;
  wavBase64: string;
  mimeType: string;
  cached: boolean;
  sampleRate: number;
}

// Keep in-flight dedupe for identical unary TTS requests
const inflightUnary = new Map<string, Promise<LiveTtsResult | null>>();

export function normalizeSpeechText(raw: string, maxLen = 2400, preferredLang: 'bn' | 'en' | 'auto' = 'auto'): string {
  const spoken = formatTextForSpeech(raw, preferredLang);
  if (spoken.length <= maxLen) return spoken;
  const cut = spoken.slice(0, maxLen);
  const lastStop = Math.max(cut.lastIndexOf('।'), cut.lastIndexOf('.'), cut.lastIndexOf('?'), cut.lastIndexOf(' '));
  return (lastStop > maxLen * 0.6 ? cut.slice(0, lastStop + 1) : cut).trim();
}

function splitSpeechSegments(cleanText: string, maxSegChars = 420): string[] {
  if (cleanText.length <= maxSegChars) return [cleanText];
  const sentences = cleanText
    .split(/(?<=[।.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const segments: string[] = [];
  let buf = '';
  for (const sent of sentences) {
    if (sent.length > maxSegChars) {
      if (buf) {
        segments.push(buf);
        buf = '';
      }
      // Split oversized sentence on commas/spaces cleanly
      const words = sent.split(/\s+/);
      let cur = '';
      for (const w of words) {
        if (cur && cur.length + 1 + w.length > maxSegChars) {
          segments.push(cur);
          cur = w;
        } else {
          cur = cur ? `${cur} ${w}` : w;
        }
      }
      if (cur) segments.push(cur);
      continue;
    }
    if (buf && buf.length + 1 + sent.length > maxSegChars) {
      segments.push(buf);
      buf = sent;
    } else {
      buf = buf ? `${buf} ${sent}` : sent;
    }
  }
  if (buf) segments.push(buf);
  return segments.length ? segments : [cleanText];
}

export function getLiveTtsCacheKey(text: string, voice: string, emotion: string, language: string): string {
  return makeCacheKey('live_tts_v2', { text, voice, emotion, language });
}

export function getCachedLiveTtsPcm(cacheKey: string): Buffer | null {
  const cached = getCachedAIJson<{ pcmBase64: string }>(cacheKey);
  if (!cached?.pcmBase64) return null;
  return Buffer.from(cached.pcmBase64, 'base64');
}

function setCachedLiveTtsPcm(cacheKey: string, pcm: Buffer): void {
  // Cache clips up to ~2.8 MB raw PCM (~58s) so repeat clicks replay instantaneously
  if (pcm.length > 0 && pcm.length <= 2_800_000) {
    setCachedAIJson(cacheKey, { pcmBase64: pcm.toString('base64') }, 4 * 60 * 60_000);
  }
}

async function runSingleSegmentAttempt(
  segmentText: string,
  voice: string,
  emoHint: string,
  langLabel: string,
  callerKey: string | undefined,
  keyOffset: number,
  onPcmChunk?: (base64Chunk: string) => void,
  abortSignal?: AbortSignal
): Promise<Buffer | null> {
  const systemInstruction =
    `You are a smooth, expressive verbatim voice narrator speaking ${langLabel}. ` +
    `Read aloud ONLY the exact text inside <read>...</read> in one continuous steady flow. Style: ${emoHint} ` +
    `CRITICAL: Start on the very first word with clear crisp enunciation. Spell letters, chemical formulas, numbers, and equations exactly as written without skipping or slurring. Do NOT add greetings, intros, explanations, or extra words.`;

  const ai = getLiveGeminiClient(callerKey, keyOffset);
  const chunks: Buffer[] = [];
  let finished = false;
  let firstChunkSeen = false;
  let sessionRef: { close: () => void } | null = null;
  let byteRemainder: Buffer | null = null;

  const closeSafe = () => {
    try {
      sessionRef?.close();
    } catch {
      // ignore close race
    }
    sessionRef = null;
  };

  return await new Promise<Buffer | null>((resolve) => {
    let firstTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let totalTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanupTimers = () => {
      if (firstTimer) {
        clearTimeout(firstTimer);
        firstTimer = null;
      }
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (totalTimer) {
        clearTimeout(totalTimer);
        totalTimer = null;
      }
    };

    const done = (result: Buffer | null) => {
      if (finished) return;
      finished = true;
      cleanupTimers();
      abortSignal?.removeEventListener('abort', onAbort);
      closeSafe();
      resolve(result);
    };

    const armIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        console.warn('[LiveTTS] Idle chunk stall after 6.5s — finishing segment');
        done(chunks.length ? Buffer.concat(chunks) : null);
      }, 6_500);
    };

    const onAbort = () => done(chunks.length ? Buffer.concat(chunks) : null);
    abortSignal?.addEventListener('abort', onAbort, { once: true });

    firstTimer = setTimeout(() => {
      if (!firstChunkSeen) {
        console.warn('[LiveTTS] First audio chunk timed out after 7.5s');
        done(null);
      }
    }, 7_500);

    totalTimer = setTimeout(() => {
      console.warn('[LiveTTS] Segment reached 28s cap; returning collected audio');
      done(chunks.length ? Buffer.concat(chunks) : null);
    }, 28_000);

    ai.live
      .connect({
        model: LIVE_VOICE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice },
            },
          },
          systemInstruction,
        },
        callbacks: {
          onmessage: (msg: unknown) => {
            if (finished) return;
            const sc = (msg as {
              serverContent?: {
                modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> };
                turnComplete?: boolean;
                interrupted?: boolean;
              };
            })?.serverContent;
            const parts = sc?.modelTurn?.parts || [];
            for (const part of parts) {
              const b64 = part?.inlineData?.data;
              if (b64) {
                if (!firstChunkSeen) {
                  firstChunkSeen = true;
                  if (firstTimer) {
                    clearTimeout(firstTimer);
                    firstTimer = null;
                  }
                }
                armIdleTimer();

                // Guarantee even Int16 LE frame boundaries on every emitted chunk so phase never shifts!
                let raw = Buffer.from(b64, 'base64');
                if (byteRemainder && byteRemainder.length > 0) {
                  raw = Buffer.concat([byteRemainder, raw]);
                  byteRemainder = null;
                }
                if (raw.length % 2 === 1) {
                  byteRemainder = raw.subarray(raw.length - 1);
                  raw = raw.subarray(0, raw.length - 1);
                }
                if (raw.length > 0) {
                  chunks.push(raw);
                  try {
                    onPcmChunk?.(raw.toString('base64'));
                  } catch {
                    // ignore consumer write errors
                  }
                }
              }
            }
            if (sc?.turnComplete || sc?.interrupted) {
              done(chunks.length ? Buffer.concat(chunks) : null);
            }
          },
          onerror: (err: unknown) => {
            console.warn('[LiveTTS] Socket error:', (err as Error)?.message?.slice(0, 140));
            done(chunks.length ? Buffer.concat(chunks) : null);
          },
          onclose: () => {
            if (!finished) {
              done(chunks.length ? Buffer.concat(chunks) : null);
            }
          },
        },
      })
      .then((session) => {
        if (finished) {
          try {
            session.close();
          } catch {
            // ignore
          }
          return;
        }
        sessionRef = session;
        session.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: `<read>${segmentText}</read>` }] }],
          turnComplete: true,
        });
      })
      .catch((err) => {
        console.warn('[LiveTTS] Connect failed:', (err as Error)?.message?.slice(0, 160));
        done(null);
      });
  });
}

async function runLiveNarration(opts: LiveTtsOptions): Promise<Buffer | null> {
  const isBn = (opts.language || '').startsWith('bn') || /[\u0980-\u09FF]/.test(opts.text);
  const cleanText = normalizeSpeechText(opts.text, 2400, isBn ? 'bn' : 'en');
  if (!cleanText) return null;

  const voice = opts.voice && LIVE_ALLOWED_VOICES.has(opts.voice) ? opts.voice : 'Kore';
  const emoHint = EMOTION_DIRECTIVES[opts.emotion || 'warm_mentor'] || EMOTION_DIRECTIVES.warm_mentor;
  const langLabel = isBn ? 'natural Bangladeshi Bengali' : 'natural clear English';

  const segments = splitSpeechSegments(cleanText, 420);
  const allPcm: Buffer[] = [];

  for (const seg of segments) {
    if (opts.abortSignal?.aborted) break;
    // Try key slot 0; if socket drops with zero/truncated audio before emitting anything useful, retry on rotated slot 1
    let chunkForwarded = false;
    let segPcm = await runSingleSegmentAttempt(
      seg,
      voice,
      emoHint,
      langLabel,
      opts.callerKey,
      0,
      (b64) => {
        chunkForwarded = true;
        opts.onPcmChunk?.(b64);
      },
      opts.abortSignal
    );

    if ((!segPcm || segPcm.length < 2400) && !chunkForwarded && !opts.abortSignal?.aborted) {
      segPcm = await runSingleSegmentAttempt(
        seg,
        voice,
        emoHint,
        langLabel,
        opts.callerKey,
        1,
        opts.onPcmChunk,
        opts.abortSignal
      );
    }

    if (segPcm && segPcm.length > 0) {
      allPcm.push(segPcm);
    }
  }

  return allPcm.length > 0 ? Buffer.concat(allPcm) : null;
}

/**
 * Stream real human 24kHz Int16 LE PCM audio chunks immediately (~0.8s TTFA).
 * Serves from cache instantaneously (~5ms) when already synthesized.
 */
export async function streamSpeechViaLive(opts: LiveTtsOptions): Promise<{ cached: boolean; ok: boolean }> {
  const isBn = (opts.language || '').startsWith('bn') || /[\u0980-\u09FF]/.test(opts.text);
  const cleanText = normalizeSpeechText(opts.text, 2400, isBn ? 'bn' : 'en');
  if (!cleanText) return { cached: false, ok: false };
  const voice = opts.voice && LIVE_ALLOWED_VOICES.has(opts.voice) ? opts.voice : 'Kore';
  const emotion = opts.emotion || 'warm_mentor';
  const language = opts.language || (isBn ? 'bn-BD' : 'en-US');
  const cacheKey = getLiveTtsCacheKey(cleanText, voice, emotion, language);

  const cachedPcm = getCachedLiveTtsPcm(cacheKey);
  if (cachedPcm) {
    // Emit in neat 32KB slices (~0.66s each) for silky zero-jank progressive scheduling
    const sliceSize = 32_768;
    for (let offset = 0; offset < cachedPcm.length; offset += sliceSize) {
      if (opts.abortSignal?.aborted) break;
      opts.onPcmChunk?.(cachedPcm.subarray(offset, offset + sliceSize).toString('base64'));
    }
    return { cached: true, ok: true };
  }

  const pcm = await runLiveNarration({ ...opts, text: cleanText, voice, emotion, language });
  if (!pcm || pcm.length === 0) return { cached: false, ok: false };
  setCachedLiveTtsPcm(cacheKey, pcm);
  return { cached: false, ok: true };
}

/**
 * Synthesize complete RIFF/WAV real human speech via Live API (for standard <audio> callers).
 * Uses in-flight deduplication and 4-hour cache.
 */
export async function synthesizeSpeechViaLive(opts: Omit<LiveTtsOptions, 'onPcmChunk'>): Promise<LiveTtsResult | null> {
  const isBn = (opts.language || '').startsWith('bn') || /[\u0980-\u09FF]/.test(opts.text);
  const cleanText = normalizeSpeechText(opts.text, 2400, isBn ? 'bn' : 'en');
  if (!cleanText) return null;
  const voice = opts.voice && LIVE_ALLOWED_VOICES.has(opts.voice) ? opts.voice : 'Kore';
  const emotion = opts.emotion || 'warm_mentor';
  const language = opts.language || (isBn ? 'bn-BD' : 'en-US');
  const cacheKey = getLiveTtsCacheKey(cleanText, voice, emotion, language);

  const cachedPcm = getCachedLiveTtsPcm(cacheKey);
  if (cachedPcm) {
    return {
      pcm: cachedPcm,
      wavBase64: buildWavFromPcm16(cachedPcm, 24000).toString('base64'),
      mimeType: 'audio/wav',
      cached: true,
      sampleRate: 24000,
    };
  }

  let pending = inflightUnary.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const pcm = await runLiveNarration({ ...opts, text: cleanText, voice, emotion, language });
      if (!pcm || pcm.length === 0) return null;
      setCachedLiveTtsPcm(cacheKey, pcm);
      return {
        pcm,
        wavBase64: buildWavFromPcm16(pcm, 24000).toString('base64'),
        mimeType: 'audio/wav',
        cached: false,
        sampleRate: 24000,
      };
    })().finally(() => {
      inflightUnary.delete(cacheKey);
    });
    inflightUnary.set(cacheKey, pending);
  }
  return await pending;
}
