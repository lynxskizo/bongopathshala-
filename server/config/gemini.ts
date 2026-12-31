import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { GoogleGenAI } from '@google/genai';

interface KeySlot {
  id: string;
  apiKey: string;
  client: GoogleGenAI | null;
  audioClient: GoogleGenAI | null;
  cooldownUntil: number;
}

const callerStore = new AsyncLocalStorage<string>();
let keyPool: KeySlot[] = [];
let keyPoolFingerprint = '';

function loadConfiguredApiKeys(): string[] {
  const keys: string[] = [];
  const push = (val?: string) => {
    const clean = (val || '').trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  };
  push(process.env.GEMINI_API_KEY);
  for (let i = 2; i <= 10; i++) {
    push(process.env[`GEMINI_API_KEY_${i}`]);
  }
  const csv = process.env.GEMINI_API_KEYS;
  if (csv) {
    csv.split(/[,;\n]+/).forEach((part) => push(part));
  }
  return keys;
}

function ensureKeyPool(): KeySlot[] {
  const rawKeys = loadConfiguredApiKeys();
  const fp = rawKeys.map((k) => `${k.length}:${k.slice(-4)}`).join('|');
  if (fp !== keyPoolFingerprint) {
    keyPoolFingerprint = fp;
    keyPool = rawKeys.map((apiKey, idx) => ({
      id: `key-${idx + 1}`,
      apiKey,
      client: null,
      audioClient: null,
      cooldownUntil: 0,
    }));
  }
  if (keyPool.length === 0) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.');
  }
  return keyPool;
}

export function runWithCallerKey<T>(callerKey: string, fn: () => T): T {
  return callerStore.run(callerKey, fn);
}

export function getApiPoolStatus(): { totalKeys: number; healthyKeys: number } {
  try {
    const pool = ensureKeyPool();
    const now = Date.now();
    return {
      totalKeys: pool.length,
      healthyKeys: pool.filter((s) => s.cooldownUntil <= now).length,
    };
  } catch {
    return { totalKeys: 0, healthyKeys: 0 };
  }
}

function pickKeySlot(callerKey?: string, offset = 0): KeySlot {
  const pool = ensureKeyPool();
  const now = Date.now();
  const effectiveCaller = callerKey || callerStore.getStore() || '';
  let baseIdx = 0;
  if (effectiveCaller && pool.length > 1) {
    const hash = crypto.createHash('sha256').update(effectiveCaller).digest();
    baseIdx = hash.readUInt32BE(0) % pool.length;
  } else if (pool.length > 1) {
    baseIdx = Math.floor(Math.random() * pool.length);
  }

  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[(baseIdx + offset + i) % pool.length];
    if (candidate.cooldownUntil <= now) return candidate;
  }
  // If all keys are cooling, pick the one whose cooldown expires soonest
  return [...pool].sort((a, b) => a.cooldownUntil - b.cooldownUntil)[0];
}

function markKeyCooldown(slot: KeySlot, ms = 30_000): void {
  slot.cooldownUntil = Math.max(slot.cooldownUntil, Date.now() + ms);
}

function getSlotClient(slot: KeySlot): GoogleGenAI {
  if (!slot.client) {
    slot.client = new GoogleGenAI({
      apiKey: slot.apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return slot.client;
}

export function getGeminiClient(callerKey?: string, offset = 0): GoogleGenAI {
  const slot = pickKeySlot(callerKey, offset);
  return getSlotClient(slot);
}

// Audio TTS and transcription require v1beta endpoint in @google/genai.
export function getAudioGeminiClient(callerKey?: string, offset = 0): GoogleGenAI {
  const slot = pickKeySlot(callerKey, offset);
  if (!slot.audioClient) {
    slot.audioClient = new GoogleGenAI({
      apiKey: slot.apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return slot.audioClient;
}

// Live API (BidiGenerateContent) requires v1beta endpoint and shares the pooled audioClient.
export function getLiveGeminiClient(callerKey?: string, offset = 0): GoogleGenAI {
  return getAudioGeminiClient(callerKey, offset);
}

export function getApiPoolCount(): number {
  try {
    return ensureKeyPool().length;
  } catch {
    return 0;
  }
}

export const LIVE_VOICE_MODEL = 'gemini-4-live';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

// Valid free-tier Gemini text/multimodal models ordered by real-world speed & availability.
// gemini-3.5-flash-lite answers in ~0.4–0.8s with generous free-tier quota, so it leads fast/balanced.
// When any model or key hits a rate limit, daily limit, timeout, or transient error, requests fail over automatically.
export const FREE_TIER_MODELS = {
  fast: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'] as const,
  balanced: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'] as const,
  deep: ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const,
  webSearch: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'] as const,
  tts: ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const,
  transcribe: ['gemini-3.5-transcribe'] as const,
};

export type ModelPoolName = keyof typeof FREE_TIER_MODELS;
export type RequestedThinkingLevel = 'low' | 'medium' | 'high';

// Per-model and per-tool circuit breaker cooldown timestamps (epoch ms)
const modelCooldowns = new Map<string, number>();
const toolCooldowns = new Map<string, number>();

export function isRateLimitError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number })?.status;
  return (
    status === 429 ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('rate limit') ||
    raw.includes('Rate limit') ||
    raw.includes('quota') ||
    raw.includes('exceeded your current quota') ||
    /\b429\b/.test(raw)
  );
}

export function isDailyQuotaError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return /per day|daily limit|requests per day/i.test(raw);
}

export function isNotFoundError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number })?.status;
  return status === 404 || raw.includes('NOT_FOUND') || /\b404\b/.test(raw);
}

export function isTimeoutError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  const name = (error as { name?: string })?.name;
  return (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    raw.includes('MODEL_TIMEOUT') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('DEADLINE_EXCEEDED')
  );
}

export function isTransientError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number })?.status;
  return (
    isTimeoutError(error) ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('OVERLOADED') ||
    raw.includes('ECONNRESET') ||
    raw.includes('EMPTY_RESPONSE') ||
    /\b50[0234]\b/.test(raw)
  );
}

export function isAuthOrConfigError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number })?.status;
  return (
    status === 403 ||
    raw.includes('GEMINI_API_KEY is not configured') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID')
  );
}

export function parseRetryAfterMs(error: unknown): number | null {
  const raw = error instanceof Error ? error.message : String(error);

  // Match compound human duration like "retry in 3h13m52s", "retry in 12m30s", "retry in 45.2s"
  const compoundMatch = raw.match(/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (compoundMatch && (compoundMatch[1] || compoundMatch[2] || compoundMatch[3])) {
    const hours = Number(compoundMatch[1] || 0);
    const mins = Number(compoundMatch[2] || 0);
    const secs = Number(compoundMatch[3] || 0);
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    if (Number.isFinite(totalMs) && totalMs > 0) {
      return Math.min(6 * 3600_000, Math.ceil(totalMs));
    }
  }

  // Match JSON retryDelay: "28.5s"
  const retryDelayMatch = raw.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i);
  if (retryDelayMatch) {
    const secs = Number(retryDelayMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(6 * 3600_000, Math.ceil(secs * 1000));
    }
  }

  return null;
}

export function recordModelCooldown(model: string, error: unknown): void {
  const now = Date.now();
  if (isNotFoundError(error)) {
    modelCooldowns.set(model, now + 15 * 60_000);
    return;
  }
  if (isRateLimitError(error)) {
    const hinted = parseRetryAfterMs(error);
    if (hinted) {
      modelCooldowns.set(model, now + Math.min(hinted, 3 * 60_000));
    } else if (isDailyQuotaError(error)) {
      modelCooldowns.set(model, now + 20 * 60_000);
    } else {
      modelCooldowns.set(model, now + 25_000);
    }
    return;
  }
  if (isTimeoutError(error)) {
    // Cool slow/hanging models briefly so users switch instantly without locking out the fastest model for long
    modelCooldowns.set(model, now + 15_000);
    return;
  }
  if (isTransientError(error)) {
    modelCooldowns.set(model, now + 8_000);
  }
}

export function clearModelCooldown(model: string): void {
  modelCooldowns.delete(model);
}

export function isModelCooling(model: string): boolean {
  return (modelCooldowns.get(model) ?? 0) > Date.now();
}

export function recordToolCooldown(tool: string, error: unknown): void {
  const now = Date.now();
  const hinted = parseRetryAfterMs(error);
  if (hinted) {
    toolCooldowns.set(tool, now + Math.min(hinted, 30 * 60_000));
  } else if (isRateLimitError(error)) {
    toolCooldowns.set(tool, now + 5 * 60_000);
  } else {
    toolCooldowns.set(tool, now + 90_000);
  }
}

export function clearToolCooldown(tool: string): void {
  toolCooldowns.delete(tool);
}

export function isToolCooling(tool: string): boolean {
  return (toolCooldowns.get(tool) ?? 0) > Date.now();
}

export function getShortestCooldownSeconds(pool: readonly string[] = FREE_TIER_MODELS.fast): number {
  const now = Date.now();
  let shortestMs = Infinity;
  for (const model of pool) {
    const until = modelCooldowns.get(model) ?? 0;
    const remaining = Math.max(0, until - now);
    if (remaining < shortestMs) shortestMs = remaining;
  }
  if (!Number.isFinite(shortestMs) || shortestMs <= 0) return 3;
  return Math.max(2, Math.min(15, Math.ceil(shortestMs / 1000)));
}

export function orderModelsByHealth(pool: readonly string[]): string[] {
  const now = Date.now();
  const healthy: string[] = [];
  const cooling: { model: string; until: number }[] = [];

  for (const model of pool) {
    const until = modelCooldowns.get(model) ?? 0;
    if (until <= now) {
      healthy.push(model);
    } else {
      cooling.push({ model, until });
    }
  }

  // Try healthy models strictly in preferred speed order; only touch cooling models last (soonest expiry first)
  cooling.sort((a, b) => a.until - b.until);
  return [...healthy, ...cooling.map((c) => c.model)];
}

export function buildGenerationConfig(
  model: string,
  requestedLevel: RequestedThinkingLevel = 'low'
): { thinking_level?: 'minimal' | RequestedThinkingLevel } | undefined {
  // gemini-3.5-flash-lite defaults to minimal/no thinking (fastest & lowest quota burn).
  if (model === 'gemini-3.5-flash-lite') {
    return undefined;
  }
  // gemini-helium supports 'minimal' for ultra-low latency
  if (model === 'gemini-helium' && requestedLevel === 'low') {
    return { thinking_level: 'minimal' };
  }
  // gemini-helium and gemini-4-hydrogen support 'low' | 'medium' | 'high'
  return { thinking_level: requestedLevel };
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label = 'MODEL_TIMEOUT'): Promise<T> {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label}: exceeded ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function defaultTimeoutForModel(model: string, baseMs = 20_000): number {
  if (model === 'gemini-3.5-flash-lite') return Math.max(baseMs, 22_000);
  if (model === 'gemini-helium') return Math.max(baseMs, 24_000);
  return Math.max(baseMs, 28_000);
}

export async function runWithModelFallback<T>(options: {
  pool?: ModelPoolName;
  models?: readonly string[];
  timeoutMs?: number;
  skipCoolingIfAnyHealthy?: boolean;
  skipFinalRetries?: boolean;
  skipKeyCooldown?: boolean;
  finalRetryDelayMs?: number;
  execute: (model: string, attempt: number) => Promise<T>;
}): Promise<{ result: T; model: string }> {
  const basePool = options.models ?? FREE_TIER_MODELS[options.pool ?? 'balanced'];
  const ordered = orderModelsByHealth(basePool);
  const healthyCount = ordered.filter((m) => !isModelCooling(m)).length;

  // Always try healthy models first; if every healthy model failed, automatically fall back to cooling ones too!
  const healthyCandidates = ordered.filter((m) => !isModelCooling(m));
  const coolingCandidates = ordered.filter((m) => isModelCooling(m));
  const candidates =
    options.skipCoolingIfAnyHealthy === false || healthyCount === 0
      ? ordered
      : [...healthyCandidates, ...coolingCandidates];

  let lastError: unknown;
  let lastFailedModel = '';
  let allRetryable = true;
  let attemptCounter = 0;

  for (const model of candidates) {
    const attemptTimeout = options.timeoutMs ?? defaultTimeoutForModel(model);
    try {
      const result = await withTimeout(options.execute(model, attemptCounter++), attemptTimeout, 'MODEL_TIMEOUT');
      clearModelCooldown(model);
      return { result, model };
    } catch (error) {
      lastError = error;
      lastFailedModel = model;
      if (isAuthOrConfigError(error)) {
        throw error;
      }
      const retryable = isRateLimitError(error) || isTransientError(error) || isNotFoundError(error);
      if (!retryable) {
        allRetryable = false;
        throw error;
      }
      recordModelCooldown(model, error);
      if (!options.skipKeyCooldown && (isRateLimitError(error) || isTimeoutError(error)) && keyPool.length > 1) {
        markKeyCooldown(
          pickKeySlot(),
          isRateLimitError(error) && isDailyQuotaError(error) ? 10 * 60_000 : 18_000
        );
      }
      const reason = isNotFoundError(error)
        ? '404'
        : isTimeoutError(error)
        ? 'timeout'
        : isRateLimitError(error)
        ? isDailyQuotaError(error)
          ? '429-daily'
          : '429'
        : 'transient';
      console.warn(`[AI Fallback] ${model} hit ${reason}; switching to next healthy model/key.`);
    }
  }

  // Last-chance rotated retries across alternate free models so Studio/tutor/voice never stalls on a blip
  if (!options.skipFinalRetries && allRetryable && ordered.length > 0 && !isNotFoundError(lastError)) {
    const retryOrder = [
      ...ordered.filter((m) => m !== lastFailedModel),
      ordered.includes(lastFailedModel) ? lastFailedModel : FREE_TIER_MODELS.fast[0],
    ].slice(0, 2);

    for (let i = 0; i < retryOrder.length; i++) {
      const altModel = retryOrder[i];
      const waitMs = (options.finalRetryDelayMs ?? 250) + i * 300 + Math.floor(Math.random() * 180);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      try {
        const retryTimeout = Math.max(options.timeoutMs ?? defaultTimeoutForModel(altModel), 28_000);
        const result = await withTimeout(options.execute(altModel, attemptCounter++), retryTimeout, 'MODEL_TIMEOUT');
        clearModelCooldown(altModel);
        return { result, model: altModel };
      } catch (retryErr) {
        lastError = retryErr;
        if (isAuthOrConfigError(retryErr)) {
          throw retryErr;
        }
        recordModelCooldown(altModel, retryErr);
      }
    }
  }

  throw lastError;
}

// Kept for backward compatibility
export async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isTransient = isTransientError(error) || (attempt === 0 && isRateLimitError(error));
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

export function extractGeminiErrorMessage(error: unknown): {
  status: number;
  message: string;
  retryAfterSeconds?: number;
} {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message: 'AI service key is not configured on the server. Please configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'The server AI API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (isRateLimitError(error)) {
    const retryAfterSeconds = getShortestCooldownSeconds();
    return {
      status: 429,
      retryAfterSeconds,
      message: `All free AI models are temporarily busy right now. Please wait about ${retryAfterSeconds} seconds and retry.`,
    };
  }
  if (isTimeoutError(error)) {
    return {
      status: 504,
      message: 'নেটওয়ার্ক বা সার্ভারের সাড়া আসতে একটু দেরি হচ্ছে। আরেকবার চেষ্টা করুন।',
    };
  }
  if (raw.includes('Unable to process input') || raw.includes('INVALID_ARGUMENT') || raw.includes('corrupted, or malformed')) {
    return {
      status: 400,
      message: 'অডিওটি স্পষ্ট শোনা যায়নি, দয়া করে আবার একটু স্পষ্ট করে বলুন।',
    };
  }
  if (raw.includes('JSON') || error instanceof SyntaxError) {
    return {
      status: 502,
      message: 'উত্তর তৈরি করতে সাময়িক সমস্যা হয়েছে, আবার বলুন।',
    };
  }
  console.warn('[Gemini Unmapped Error]', raw.slice(0, 220));
  return {
    status: 502,
    message: 'AI service could not complete the request. Please try again.',
  };
}

// Lightweight SHA-256 TTL response cache to prevent duplicate free-tier quota burn
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 300;
const responseCache = new Map<string, CacheEntry<unknown>>();

export function makeCacheKey(namespace: string, payload: unknown): string {
  const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 32);
  return `${namespace}:${hash}`;
}

export function getCachedAIJson<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  responseCache.delete(key);
  responseCache.set(key, entry);
  return entry.value as T;
}

export function setCachedAIJson<T>(key: string, value: T, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}
