import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

interface HandoffEntry {
  idToken?: string;
  accessToken?: string;
  state: string;
  challenge: string;
  expiresAt: number;
}

const HANDOFF_TTL_MS = 90_000;
const MAX_HANDOFF_ENTRIES = 500;
const handoffStore = new Map<string, HandoffEntry>();

const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{32,128}$/;
const CODE_RE = /^[A-Za-z0-9_-]{24,128}$/;

const handoffSchema = z
  .object({
    idToken: z.string().min(1).max(4096).optional(),
    accessToken: z.string().min(1).max(4096).optional(),
    state: z.string().regex(STATE_RE),
    challenge: z.string().regex(CHALLENGE_RE),
  })
  .refine((data) => Boolean(data.idToken || data.accessToken), {
    message: 'Missing Google OAuth credential.',
  });

const exchangeSchema = z.object({
  code: z.string().regex(CODE_RE),
  codeVerifier: z.string().regex(CHALLENGE_RE),
});

function pruneExpired(now: number): void {
  for (const [k, v] of handoffStore.entries()) {
    if (v.expiresAt <= now) {
      handoffStore.delete(k);
    }
  }
}

function sha256Base64Url(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('base64url');
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isSameOriginRequest(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (!host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

const mobileAuthLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait a moment and try again.' },
});

const router = express.Router();

/**
 * Browser-side handoff endpoint called from /mobile-auth after Firebase Google sign-in
 * succeeds inside the system browser (Chrome Custom Tab). Stores the short-lived credential
 * strictly in memory bound to the app's PKCE SHA-256 challenge so no token ever appears in URLs.
 */
router.post('/mobile-handoff', mobileAuthLimiter, (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  if (!isSameOriginRequest(req) || req.headers['x-requested-with'] !== 'BongoPathshalaAuth') {
    res.status(403).json({ error: 'Invalid auth bridge origin.' });
    return;
  }

  const parsed = handoffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sign-in handoff request.' });
    return;
  }

  const now = Date.now();
  pruneExpired(now);
  if (handoffStore.size >= MAX_HANDOFF_ENTRIES) {
    const oldestKey = handoffStore.keys().next().value;
    if (oldestKey) handoffStore.delete(oldestKey);
  }

  const code = crypto.randomBytes(32).toString('base64url');
  handoffStore.set(code, {
    idToken: parsed.data.idToken,
    accessToken: parsed.data.accessToken,
    state: parsed.data.state,
    challenge: parsed.data.challenge,
    expiresAt: now + HANDOFF_TTL_MS,
  });

  res.status(200).json({ code, expiresInSec: Math.floor(HANDOFF_TTL_MS / 1000) });
});

/**
 * Native APK exchange endpoint. Validates the PKCE codeVerifier against the stored
 * SHA-256 challenge using constant-time comparison and immediately deletes the code (single-use).
 */
router.post('/mobile-exchange', mobileAuthLimiter, (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const parsed = exchangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exchange request.' });
    return;
  }

  const now = Date.now();
  pruneExpired(now);

  const entry = handoffStore.get(parsed.data.code);
  // Always delete immediately so every code is strictly single-use
  handoffStore.delete(parsed.data.code);

  if (!entry || entry.expiresAt <= now) {
    res.status(410).json({ error: 'Sign-in session expired. Please try again.' });
    return;
  }

  const computedChallenge = sha256Base64Url(parsed.data.codeVerifier);
  if (!timingSafeEqualString(computedChallenge, entry.challenge)) {
    res.status(403).json({ error: 'Verification failed. Please try signing in again.' });
    return;
  }

  res.status(200).json({
    idToken: entry.idToken || null,
    accessToken: entry.accessToken || null,
    state: entry.state,
  });
});

export default router;
