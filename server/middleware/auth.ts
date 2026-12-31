import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_ADMIN_EMAILS = ['lynxocrates@gmail.com'];
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) {
    cachedProjectId = fromEnv;
    return fromEnv;
  }
  try {
    const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    if (typeof raw.projectId === 'string' && raw.projectId.trim()) {
      cachedProjectId = raw.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // ignore missing config during isolated tests
  }
  return '';
}

export function parseAdminEmails(envValue = process.env.ADMIN_EMAILS): Set<string> {
  const list = envValue
    ? envValue.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_ADMIN_EMAILS;
  return new Set(list.length > 0 ? list : DEFAULT_ADMIN_EMAILS);
}

export function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

export function validateFirebaseTokenClaims(
  payload: Record<string, unknown>,
  projectId: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): VerifiedUser | null {
  if (!projectId) return null;
  const aud = payload.aud;
  const iss = payload.iss;
  const sub = payload.sub;
  const exp = payload.exp;
  const iat = payload.iat;

  if (aud !== projectId) return null;
  if (iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof sub !== 'string' || sub.length === 0 || sub.length > 128) return null;
  if (typeof exp !== 'number' || exp <= nowSeconds) return null;
  if (typeof iat !== 'number' || iat > nowSeconds + 60) return null;
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSeconds + 60) return null;

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined,
    emailVerified: payload.email_verified === true,
  };
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(CERT_URL, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch public certificates (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60_000, Math.min(Number(maxAgeMatch[1]) * 1000, 6 * 3600_000)) : 3600_000;
  certCache = { certs, expiresAt: now + ttlMs };
  return certs;
}

export async function verifyFirebaseIdToken(token: string, projectId = getFirebaseProjectId()): Promise<VerifiedUser | null> {
  if (!token || !projectId) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  let signature: Buffer;
  try {
    header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as Record<string, unknown>;
    payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as Record<string, unknown>;
    signature = decodeBase64Url(parts[2]);
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const claimsUser = validateFirebaseTokenClaims(payload, projectId);
  if (!claimsUser) return null;

  try {
    const certs = await fetchGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const valid = verifier.verify(cert, signature);
    return valid ? claimsUser : null;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function getVerifiedUser(res: Response): VerifiedUser | null {
  return (res.locals.verifiedUser as VerifiedUser | undefined) ?? null;
}

export async function attachVerifiedUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.locals.verifiedUser = undefined;
    next();
    return;
  }
  const verified = await verifyFirebaseIdToken(token);
  res.locals.verifiedUser = verified ?? undefined;
  next();
}

export function requireVerifiedAdmin(_req: Request, res: Response, next: NextFunction): void {
  const user = getVerifiedUser(res);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const admins = parseAdminEmails();
  if (!user.emailVerified || !user.email || !admins.has(user.email)) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}
