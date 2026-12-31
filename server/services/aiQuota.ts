export interface QuotaEntry {
  date: string;
  requests: number;
  estimatedTokens: number;
}

export interface QuotaConfig {
  dailyRequestLimit: number;
  dailyTokenLimit: number;
}

const DEFAULT_QUOTA: QuotaConfig = {
  dailyRequestLimit: 5000,
  dailyTokenLimit: 10_000_000,
};

const MAX_TRACKED_USERS = 2000;
let dynamicQuota: QuotaConfig = { ...DEFAULT_QUOTA };
const usageStore = new Map<string, QuotaEntry>();

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function pruneStaleUsers(today: string): void {
  if (usageStore.size < MAX_TRACKED_USERS) return;
  for (const [k, v] of usageStore.entries()) {
    if (v.date !== today) usageStore.delete(k);
  }
  while (usageStore.size >= MAX_TRACKED_USERS) {
    const oldest = usageStore.keys().next().value;
    if (!oldest) break;
    usageStore.delete(oldest);
  }
}

export function getQuotaConfig(): QuotaConfig {
  return { ...dynamicQuota };
}

export function updateQuotaConfig(next: Partial<QuotaConfig>): QuotaConfig {
  if (typeof next.dailyRequestLimit === 'number' && next.dailyRequestLimit >= 5 && next.dailyRequestLimit <= 25000) {
    dynamicQuota.dailyRequestLimit = Math.floor(next.dailyRequestLimit);
  }
  if (typeof next.dailyTokenLimit === 'number' && next.dailyTokenLimit >= 10000 && next.dailyTokenLimit <= 50000000) {
    dynamicQuota.dailyTokenLimit = Math.floor(next.dailyTokenLimit);
  }
  return getQuotaConfig();
}

export function getUserUsage(userKey: string): QuotaEntry & QuotaConfig {
  const today = todayKey();
  const existing = usageStore.get(userKey);
  if (!existing || existing.date !== today) {
    return {
      date: today,
      requests: 0,
      estimatedTokens: 0,
      ...dynamicQuota,
    };
  }
  return { ...existing, ...dynamicQuota };
}

export function checkAndRecordUsage(
  userKey: string,
  estimatedInputTokens: number
): { allowed: boolean; usage: QuotaEntry & QuotaConfig; reason?: string } {
  const today = todayKey();
  const current = usageStore.get(userKey);
  const entry: QuotaEntry =
    current && current.date === today
      ? current
      : { date: today, requests: 0, estimatedTokens: 0 };

  if (entry.requests >= dynamicQuota.dailyRequestLimit) {
    return {
      allowed: false,
      usage: { ...entry, ...dynamicQuota },
      reason: 'Daily AI request limit reached. You can continue using lessons, notes, flashcards, notices, videos, and exams offline or try again tomorrow.',
    };
  }

  if (entry.estimatedTokens + estimatedInputTokens > dynamicQuota.dailyTokenLimit) {
    return {
      allowed: false,
      usage: { ...entry, ...dynamicQuota },
      reason: 'Daily AI token quota reached. Please try again tomorrow.',
    };
  }

  entry.requests += 1;
  entry.estimatedTokens += Math.max(50, Math.floor(estimatedInputTokens));
  pruneStaleUsers(today);
  usageStore.set(userKey, entry);

  return {
    allowed: true,
    usage: { ...entry, ...dynamicQuota },
  };
}

export function recordOutputTokens(userKey: string, outputChars: number): void {
  const today = todayKey();
  const entry = usageStore.get(userKey);
  if (!entry || entry.date !== today) return;
  entry.estimatedTokens += Math.ceil(outputChars / 4);
  usageStore.set(userKey, entry);
}

export function estimateTokens(text: string): number {
  return Math.max(20, Math.ceil(text.length / 4));
}

export function getAggregateUsageStats(): { activeUsersToday: number; totalRequestsToday: number; totalEstimatedTokensToday: number } {
  const today = todayKey();
  let activeUsersToday = 0;
  let totalRequestsToday = 0;
  let totalEstimatedTokensToday = 0;
  for (const entry of usageStore.values()) {
    if (entry.date === today) {
      activeUsersToday += 1;
      totalRequestsToday += entry.requests;
      totalEstimatedTokensToday += entry.estimatedTokens;
    }
  }
  return { activeUsersToday, totalRequestsToday, totalEstimatedTokensToday };
}
