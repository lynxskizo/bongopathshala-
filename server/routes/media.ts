import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';

const router = Router();

// Fast in-memory caches — ZERO Gemini quota used for notices, reader, or YouTube search!
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const noticeCache = new Map<string, CacheEntry<OfficialNoticePayload>>();
const detailCache = new Map<string, CacheEntry<NoticeDetailPayload>>();
const videoCache = new Map<string, CacheEntry<VideoSearchPayload>>();

const NOTICE_CACHE_TTL_MS = 15 * 60 * 1000;
const DETAIL_CACHE_TTL_MS = 30 * 60 * 1000;
const VIDEO_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

function setBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string, data: T, ttlMs: number): void {
  const now = Date.now();
  if (map.size >= MAX_CACHE_ENTRIES) {
    for (const [k, entry] of map.entries()) {
      if (entry.expiresAt <= now) map.delete(k);
    }
  }
  while (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
  map.set(key, { data, expiresAt: now + ttlMs });
}

export interface OfficialNoticeItem {
  id: string;
  title: string;
  authority: string;
  summary: string;
  dateLabel?: string;
  category: 'exam' | 'curriculum' | 'admission' | 'holiday' | 'scholarship' | 'university' | 'job' | 'general';
  url?: string;
  imageUrl?: string;
  pdfUrl?: string;
  storySlug?: string;
  isOfficialDomain: boolean;
  isRelevant?: boolean;
  sourceKind: 'gov_portal' | 'bd_news';
}

interface OfficialNoticePayload {
  source: string;
  fetchedAt: string;
  notices: OfficialNoticeItem[];
  groundedSources: { title?: string; url: string; domain: string }[];
  liveSearchAvailable: boolean;
  note: string;
}

export interface NoticeDetailPayload {
  title: string;
  authority: string;
  dateLabel?: string;
  imageUrl?: string;
  paragraphs: string[];
  pdfUrl?: string;
  sourceUrl: string;
  isOfficialDomain: boolean;
}

export interface EduVideoItem {
  videoId: string;
  title: string;
  channel: string;
  topic: string;
  durationHint?: string;
  viewsHint?: string;
  url: string;
}

interface VideoSearchPayload {
  query: string;
  fetchedAt: string;
  videos: EduVideoItem[];
  liveSearchAvailable: boolean;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const OFFICIAL_DOMAIN_ALLOWLIST = [
  'nctb.gov.bd',
  'dshe.gov.bd',
  'shed.gov.bd',
  'moedu.gov.bd',
  'dhakaeducationboard.gov.bd',
  'rajshahieducationboard.gov.bd',
  'chittagongeducationboard.gov.bd',
  'comillaboard.portal.gov.bd',
  'jessoreboard.gov.bd',
  'barisalboard.gov.bd',
  'sylhetboard.gov.bd',
  'dinajpureducationboard.gov.bd',
  'mymensingheducationboard.gov.bd',
  'bmeb.gov.bd',
  'bteb.gov.bd',
  'dpe.gov.bd',
  'mopme.gov.bd',
  'nu.ac.bd',
  'educationboardresults.gov.bd',
  'xiclassadmission.gov.bd',
  'banbeis.gov.bd',
  'ugc.gov.bd',
  'objectstorage.ap-dcc-gazipur-1.oraclecloud15.com',
  'gov.bd',
];

const DETAIL_FETCH_ALLOWLIST = [
  'www.prothomalo.com',
  'prothomalo.com',
  'dshe.gov.bd',
  'www.dhakaeducationboard.gov.bd',
  'dhakaeducationboard.gov.bd',
  'bmeb.gov.bd',
  'bteb.gov.bd',
  'www.nu.ac.bd',
  'nu.ac.bd',
];

function getDomain(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isOfficialBdDomain(urlStr?: string): boolean {
  if (!urlStr) return false;
  const host = getDomain(urlStr);
  if (!host) return false;
  return OFFICIAL_DOMAIN_ALLOWLIST.some((d) => host === d || host.endsWith(`.${d}`));
}

function safeHttpUrl(urlStr?: string): string | undefined {
  if (!urlStr) return undefined;
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function isAllowedDetailUrl(urlStr: string): string | null {
  const cleanUrl = safeHttpUrl(urlStr);
  if (!cleanUrl) return null;
  const host = new URL(cleanUrl).hostname.toLowerCase();
  return DETAIL_FETCH_ALLOWLIST.some((d) => host === d || host.endsWith(`.${d}`)) ? cleanUrl : null;
}

export function isSafeNoticeSlug(slug: string): boolean {
  return Boolean(
    slug &&
      slug.length <= 240 &&
      /^[a-zA-Z0-9\-/_]+$/.test(slug) &&
      !slug.startsWith('/') &&
      !slug.includes('//') &&
      !slug.includes('..')
  );
}

async function fetchAllowlistedWithRedirects(initialUrl: string, maxRedirects = 2): Promise<{ response: globalThis.Response; finalUrl: string } | null> {
  let currentUrl = isAllowedDetailUrl(initialUrl);
  if (!currentUrl) return null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const response = await fetch(currentUrl, {
      headers: { 'User-Agent': UA },
      redirect: 'manual',
      signal: AbortSignal.timeout(7000),
    });
    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) return null;
      let nextUrl: string;
      try {
        nextUrl = new URL(loc, currentUrl).toString();
      } catch {
        return null;
      }
      const allowedNext = isAllowedDetailUrl(nextUrl);
      if (!allowedNext) return null;
      currentUrl = allowedNext;
      continue;
    }
    return { response, finalUrl: currentUrl };
  }
  return null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' '));
}

function classifyCategory(text: string): OfficialNoticeItem['category'] {
  const t = text.toLowerCase();
  if (/ছুটি|holiday|বন্ধ|ঈদ|রোজা|vacation/.test(t)) return 'holiday';
  if (/বিসিএস|bcs|নিয়োগ|চাকরি|ntrca|ব্যাংক|job|recruitment|psc/.test(t)) return 'job';
  if (/ভর্তি|admission|xi class|গুচ্ছ|মেডিকেল|বুয়েট|du\b|buet/.test(t)) return 'admission';
  if (/বিশ্ববিদ্যালয়|জাতীয় বিশ্ববিদ্যালয়|nu\b|অনার্স|স্নাতক|ugc|university|campus/.test(t)) return 'university';
  if (/বৃত্তি|scholarship|উপবৃত্তি|stipend/.test(t)) return 'scholarship';
  if (/পাঠ্যবই|পাঠ্যপুস্তক|শিক্ষাক্রম|curriculum|nctb|বই/.test(t)) return 'curriculum';
  if (/পরীক্ষা|রুটিন|ফলাফল|result|rescrutiny|ssc|hsc|দাখিল|আলিম|exam|form/.test(t)) return 'exam';
  return 'general';
}

function scoreRelevance(item: OfficialNoticeItem, profileKeywords: string[]): boolean {
  if (profileKeywords.length === 0) return false;
  const hay = `${item.title} ${item.summary} ${item.authority}`.toLowerCase();
  return profileKeywords.some((kw) => kw.length >= 2 && hay.includes(kw));
}

function buildProfileKeywords(params: { level?: string; classId?: string; board?: string; group?: string; subjects?: string }): string[] {
  const kws: string[] = [];
  const { level, classId, board, group, subjects } = params;
  if (level === 'primary') kws.push('প্রাথমিক', 'primary', 'dpe', 'পঞ্চম', 'ইবতেদায়ি');
  if (level === 'secondary') kws.push('মাধ্যমিক', 'ssc', 'এসএসসি', 'dshe', 'নবম', 'দশম', 'ষষ্ঠ', 'সপ্তম', 'অষ্টম');
  if (level === 'higher_secondary') kws.push('উচ্চমাধ্যমিক', 'উচ্চ মাধ্যমিক', 'hsc', 'এইচএসসি', 'কলেজ', 'একাদশ', 'দ্বাদশ', 'dshe');
  if (level === 'madrasah') kws.push('মাদ্রাসা', 'দাখিল', 'আলিম', 'bmeb', 'ইবতেদায়ি', 'dakhil', 'alim');
  if (level === 'technical') kws.push('কারিগরি', 'ভোকেশনাল', 'ডিপ্লোমা', 'bteb', 'technical');
  if (level === 'admission') kws.push('ভর্তি', 'admission', 'বিশ্ববিদ্যালয়', 'মেডিকেল', 'বুয়েট', 'গুচ্ছ', 'hsc');
  if (level === 'university') kws.push('বিশ্ববিদ্যালয়', 'স্নাতক', 'স্নাতকোত্তর', 'জাতীয় বিশ্ববিদ্যালয়', 'nu', 'honours', 'degree');
  if (level === 'job_prep') kws.push('বিসিএস', 'bcs', 'নিয়োগ', 'ntrca', 'চাকরি', 'ব্যাংক');

  if (classId) {
    if (classId.includes('10') || classId.includes('ssc')) kws.push('ssc', 'এসএসসি');
    if (classId.includes('12') || classId.includes('hsc') || classId.includes('11')) kws.push('hsc', 'এইচএসসি', 'কলেজ');
    if (classId.includes('dakhil')) kws.push('দাখিল', 'মাদ্রাসা');
    if (classId.includes('alim')) kws.push('আলিম', 'মাদ্রাসা');
  }
  if (board) {
    const bMap: Record<string, string[]> = {
      dhaka: ['ঢাকা', 'dhaka'],
      rajshahi: ['রাজশাহী', 'rajshahi'],
      chattogram: ['চট্টগ্রাম', 'chattogram', 'chittagong'],
      cumilla: ['কুমিল্লা', 'cumilla', 'comilla'],
      jashore: ['যশোর', 'jashore', 'jessore'],
      barishal: ['বরিশাল', 'barishal', 'barisal'],
      sylhet: ['সিলেট', 'sylhet'],
      dinajpur: ['দিনাজপুর', 'dinajpur'],
      mymensingh: ['ময়মনসিংহ', 'mymensingh'],
      madrasah: ['মাদ্রাসা', 'bmeb', 'দাখিল', 'আলিম'],
      technical: ['কারিগরি', 'bteb', 'ডিপ্লোমা'],
    };
    if (bMap[board]) kws.push(...bMap[board]);
  }
  if (group === 'science') kws.push('বিজ্ঞান', 'science', 'মেডিকেল', 'ইঞ্জিনিয়ারিং');
  if (group === 'business') kws.push('ব্যবসায়', 'বাণিজ্য', 'হিসাব');
  if (group === 'humanities') kws.push('মানবিক');
  if (subjects) {
    kws.push(...subjects.split(',').map((s) => s.trim().toLowerCase()).filter((s) => s.length >= 2));
  }
  return Array.from(new Set(kws.map((k) => k.toLowerCase())));
}

// 1. Live Prothom Alo Education API (real Bengali headlines, real CDN images, full readable articles!)
async function fetchProthomAloCollection(slug: string, limit = 8): Promise<OfficialNoticeItem[]> {
  try {
    const r = await fetch(`https://www.prothomalo.com/api/v1/collections/${encodeURIComponent(slug)}?limit=${limit}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return [];
    const data = (await r.json()) as {
      items?: Array<{
        type?: string;
        story?: {
          id?: string;
          slug?: string;
          headline?: string;
          summary?: string;
          url?: string;
          'published-at'?: number;
          'hero-image-s3-key'?: string;
        };
      }>;
    };
    const items: OfficialNoticeItem[] = [];
    for (const it of data.items || []) {
      const s = it.story;
      if (!s?.headline || !s?.url) continue;
      const cleanHeadline = decodeHtmlEntities(s.headline);
      const cleanSummary = decodeHtmlEntities(s.summary || '');
      const imgKey = s['hero-image-s3-key'];
      const imageUrl = imgKey
        ? `https://media.prothomalo.com/${imgKey.replace(/^\/+/, '')}?auto=format&fit=max&w=900`
        : undefined;
      const dateLabel = s['published-at']
        ? new Date(s['published-at']).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : '';
      items.push({
        id: `pa-${s.id || s.slug || items.length}`,
        title: cleanHeadline,
        authority: 'প্রথম আলো শিক্ষা',
        summary: cleanSummary || cleanHeadline,
        dateLabel,
        category: classifyCategory(`${cleanHeadline} ${cleanSummary}`),
        url: safeHttpUrl(s.url),
        imageUrl,
        storySlug: s.slug,
        isOfficialDomain: false,
        sourceKind: 'bd_news',
      });
    }
    return items;
  } catch {
    return [];
  }
}

// 2. Live DSHE official government notices scraper (real gov.bd notices!)
async function fetchDsheNotices(): Promise<OfficialNoticeItem[]> {
  try {
    const r = await fetch('https://dshe.gov.bd', {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out: OfficialNoticeItem[] = [];
    const seen = new Set<string>();
    const matches = html.matchAll(/<a[^>]+href=["'](\/pages\/notices\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi);
    for (const m of matches) {
      if (out.length >= 6) break;
      const rel = m[1].trim();
      const rawText = stripTags(m[2]);
      if (!rawText || rawText.length < 12 || rawText.includes('সকল নোটিশ')) continue;
      const fullUrl = `https://dshe.gov.bd${rel}`;
      if (seen.has(fullUrl)) continue;
      seen.add(fullUrl);
      const dateMatch = rawText.match(/([০-৯0-9]{2}-[০-৯0-9]{2}-[০-৯0-9]{4})/);
      const title = rawText
        .replace(/([০-৯0-9]{2}-[০-৯0-9]{2}-[০-৯0-9]{4})/g, '')
        .replace(/\b(নতুন|সাধারণ|জরুরি)\b/g, '')
        .trim()
        .slice(0, 200);
      out.push({
        id: `dshe-${out.length}`,
        title,
        authority: 'DSHE (সরকারি)',
        summary: 'মাধ্যমিক ও উচ্চশিক্ষা অধিদপ্তর (dshe.gov.bd) থেকে প্রকাশিত সরকারি বিজ্ঞপ্তি — সম্পূর্ণ নোটিশ ও PDF দেখতে ক্লিক করুন।',
        dateLabel: dateMatch?.[1] || '',
        category: classifyCategory(title),
        url: fullUrl,
        isOfficialDomain: true,
        sourceKind: 'gov_portal',
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 3. Live Dhaka Education Board official notices & PDFs
async function fetchDhakaBoardNotices(): Promise<OfficialNoticeItem[]> {
  try {
    const r = await fetch('https://www.dhakaeducationboard.gov.bd', {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out: OfficialNoticeItem[] = [];
    const seen = new Set<string>();
    const matches = html.matchAll(/<a[^>]+href=["']([^"']+\.pdf)["'][^>]*>([\s\S]*?)<\/a>/gi);
    for (const m of matches) {
      if (out.length >= 6) break;
      let href = m[1].trim();
      if (!href.startsWith('http')) {
        href = `https://www.dhakaeducationboard.gov.bd/${href.replace(/^\/+/, '')}`;
      }
      const cleanUrl = safeHttpUrl(href);
      if (!cleanUrl || seen.has(cleanUrl)) continue;
      const title = stripTags(m[2]).replace(/Click to View|PDF Link:?/gi, '').trim().slice(0, 190);
      if (title.length < 10) continue;
      seen.add(cleanUrl);
      out.push({
        id: `dhaka-${out.length}`,
        title,
        authority: 'Dhaka Education Board',
        summary: 'মাধ্যমিক ও উচ্চমাধ্যমিক শিক্ষা বোর্ড, ঢাকা — অফিসিয়াল PDF বিজ্ঞপ্তি।',
        dateLabel: '',
        category: classifyCategory(title),
        url: cleanUrl,
        pdfUrl: cleanUrl,
        isOfficialDomain: true,
        sourceKind: 'gov_portal',
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 4. Live Madrasah Board (BMEB) & Technical Board (BTEB) official PDFs
async function fetchMinistryBoardPdfs(boardKey: 'bmeb' | 'bteb'): Promise<OfficialNoticeItem[]> {
  const cfg =
    boardKey === 'bmeb'
      ? { url: 'https://bmeb.gov.bd', label: 'Madrasah Board (BMEB)', desc: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (bmeb.gov.bd) — অফিসিয়াল বিজ্ঞপ্তি।' }
      : { url: 'https://bteb.gov.bd', label: 'Technical Board (BTEB)', desc: 'বাংলাদেশ কারিগরি শিক্ষা বোর্ড (bteb.gov.bd) — অফিসিয়াল বিজ্ঞপ্তি।' };
  try {
    const r = await fetch(cfg.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return [];
    const html = await r.text();
    const out: OfficialNoticeItem[] = [];
    const seen = new Set<string>();
    const matches = html.matchAll(/<a[^>]+href=["'](https:\/\/[^"']+\.pdf)["'][^>]*>([\s\S]*?)<\/a>/gi);
    for (const m of matches) {
      if (out.length >= 5) break;
      const cleanUrl = safeHttpUrl(m[1].trim());
      if (!cleanUrl || seen.has(cleanUrl)) continue;
      const title = stripTags(m[2]).slice(0, 190);
      if (title.length < 10) continue;
      seen.add(cleanUrl);
      out.push({
        id: `${boardKey}-${out.length}`,
        title,
        authority: cfg.label,
        summary: cfg.desc,
        dateLabel: '',
        category: classifyCategory(title),
        url: cleanUrl,
        pdfUrl: cleanUrl,
        isOfficialDomain: true,
        sourceKind: 'gov_portal',
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 5. Live Google News RSS (BD Education, Admission, University, BCS & Jobs — zero Gemini quota!)
async function fetchGoogleNewsBdEdu(
  queryText: string,
  authorityLabel: string,
  fallbackCategory: OfficialNoticeItem['category'],
  limit = 8
): Promise<OfficialNoticeItem[]> {
  try {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(queryText)}&hl=bn&gl=BD&ceid=BD:bn`;
    const r = await fetch(rssUrl, {
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(5500),
    });
    if (!r.ok) return [];
    const xml = await r.text();
    const out: OfficialNoticeItem[] = [];
    const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
    for (const m of itemMatches) {
      if (out.length >= limit) break;
      const block = m[1];
      const titleRaw = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] || '';
      const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '';
      const pubRaw = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '';
      const sourceRaw = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '';

      const title = decodeHtmlEntities(titleRaw).replace(/\s+-\s+[^-]+$/, '').trim();
      const url = safeHttpUrl(linkRaw.trim());
      if (!title || title.length < 10 || !url) continue;

      const dateObj = pubRaw ? new Date(pubRaw) : null;
      const dateLabel =
        dateObj && !Number.isNaN(dateObj.getTime())
          ? dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : '';
      const sourceName = decodeHtmlEntities(sourceRaw) || authorityLabel;
      const detected = classifyCategory(title);

      out.push({
        id: `gn-${fallbackCategory}-${out.length}-${Buffer.from(title.slice(0, 24)).toString('base64').replace(/=+$/g, '').slice(0, 10)}`,
        title: title.slice(0, 200),
        authority: sourceName,
        summary: `${sourceName} — সর্বশেষ বাংলাদেশ শিক্ষা ও পরীক্ষা আপডেট। সম্পূর্ণ সংবাদ পড়তে ক্লিক করুন।`,
        dateLabel,
        category: detected === 'general' ? fallbackCategory : detected,
        url,
        isOfficialDomain: isOfficialBdDomain(url),
        sourceKind: 'bd_news',
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 6. Live National University (NU) official notices scraper
async function fetchNuNotices(): Promise<OfficialNoticeItem[]> {
  try {
    const r = await fetch('https://www.nu.ac.bd/notice-home.php', {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(5500),
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out: OfficialNoticeItem[] = [];
    const seen = new Set<string>();
    const matches = html.matchAll(/<a[^>]+href=["']([^"']*notice[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);
    for (const m of matches) {
      if (out.length >= 6) break;
      let href = m[1].trim();
      if (!href.startsWith('http')) {
        href = `https://www.nu.ac.bd/${href.replace(/^\/+/, '')}`;
      }
      const cleanUrl = safeHttpUrl(href);
      const title = stripTags(m[2]).slice(0, 190);
      if (!cleanUrl || title.length < 14 || seen.has(cleanUrl)) continue;
      seen.add(cleanUrl);
      out.push({
        id: `nu-${out.length}`,
        title,
        authority: 'National University (NU)',
        summary: 'জাতীয় বিশ্ববিদ্যালয় (nu.ac.bd) থেকে প্রকাশিত অফিসিয়াল নোটিশ।',
        dateLabel: '',
        category: classifyCategory(title) === 'general' ? 'university' : classifyCategory(title),
        url: cleanUrl,
        isOfficialDomain: true,
        sourceKind: 'gov_portal',
      });
    }
    return out;
  } catch {
    return [];
  }
}

router.get('/notices/official', async (req: Request, res: Response) => {
  const sourceParam = typeof req.query.source === 'string' ? req.query.source.toLowerCase() : 'all';
  const langParam = req.query.lang === 'en' ? 'en' : 'bn';
  const forceRefresh = req.query.refresh === '1';

  const profileKeywords = buildProfileKeywords({
    level: typeof req.query.level === 'string' ? req.query.level : undefined,
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    board: typeof req.query.board === 'string' ? req.query.board : undefined,
    group: typeof req.query.group === 'string' ? req.query.group : undefined,
    subjects: typeof req.query.subjects === 'string' ? req.query.subjects : undefined,
  });

  const baseCacheKey = `${sourceParam}:${langParam}`;
  let basePayload: OfficialNoticePayload | undefined;

  if (!forceRefresh) {
    const cached = noticeCache.get(baseCacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      basePayload = cached.data;
    }
  }

  if (!basePayload) {
    const jobs: Promise<OfficialNoticeItem[]>[] = [];

    if (sourceParam === 'all' || sourceParam === 'foryou') {
      jobs.push(
        fetchProthomAloCollection('education-top5', 6),
        fetchProthomAloCollection('education-rest15', 8),
        fetchProthomAloCollection('scholarship-admission', 5),
        fetchProthomAloCollection('hsc-exam-2026-education', 5),
        fetchGoogleNewsBdEdu('বাংলাদেশ শিক্ষা SSC HSC NCTB পরীক্ষা', 'BD Edu News', 'exam', 8),
        fetchGoogleNewsBdEdu('বিশ্ববিদ্যালয় মেডিকেল ভর্তি BUET DU GST বাংলাদেশ', 'Admission News', 'admission', 6),
        fetchGoogleNewsBdEdu('বিসিএস BCS ব্যাংক চাকরি নিয়োগ NTRCA বাংলাদেশ', 'Job & BCS News', 'job', 6),
        fetchDsheNotices(),
        fetchDhakaBoardNotices(),
        fetchMinistryBoardPdfs('bmeb'),
        fetchMinistryBoardPdfs('bteb'),
        fetchNuNotices()
      );
    } else if (sourceParam === 'dshe' || sourceParam === 'moedu') {
      jobs.push(fetchDsheNotices(), fetchProthomAloCollection('education-top5', 6), fetchGoogleNewsBdEdu('DSHE শিক্ষা মন্ত্রণালয় বিজ্ঞপ্তি বাংলাদেশ', 'Edu News', 'general', 6));
    } else if (sourceParam === 'board') {
      jobs.push(fetchDhakaBoardNotices(), fetchMinistryBoardPdfs('bmeb'), fetchMinistryBoardPdfs('bteb'), fetchProthomAloCollection('hsc-exam-2026-education', 6), fetchGoogleNewsBdEdu('SSC HSC শিক্ষা বোর্ড রুটিন ফলাফল', 'Board News', 'exam', 6));
    } else if (sourceParam === 'madrasah') {
      jobs.push(fetchMinistryBoardPdfs('bmeb'), fetchDsheNotices(), fetchGoogleNewsBdEdu('মাদ্রাসা দাখিল আলিম BMEB বাংলাদেশ', 'Madrasah News', 'exam', 5));
    } else if (sourceParam === 'technical') {
      jobs.push(fetchMinistryBoardPdfs('bteb'), fetchProthomAloCollection('education-rest15', 5), fetchGoogleNewsBdEdu('কারিগরি শিক্ষা বোর্ড BTEB ডিপ্লোমা', 'BTEB News', 'exam', 5));
    } else if (sourceParam === 'admission' || sourceParam === 'scholarship' || sourceParam === 'nu') {
      jobs.push(
        fetchProthomAloCollection('scholarship-admission', 8),
        fetchNuNotices(),
        fetchGoogleNewsBdEdu('বিশ্ববিদ্যালয় মেডিকেল BUET DU GST ভর্তি বাংলাদেশ', 'Admission News', 'admission', 8),
        fetchProthomAloCollection('education-top5', 4)
      );
    } else if (sourceParam === 'job' || sourceParam === 'bcs') {
      jobs.push(fetchGoogleNewsBdEdu('বিসিএস BCS সরকারি চাকরি ব্যাংক নিয়োগ NTRCA বাংলাদেশ', 'BCS & Job News', 'job', 12));
    } else if (sourceParam === 'nctb' || sourceParam === 'dpe') {
      jobs.push(fetchDsheNotices(), fetchProthomAloCollection('education-top5', 6), fetchProthomAloCollection('education-rest15', 6), fetchGoogleNewsBdEdu('NCTB পাঠ্যবই শিক্ষাক্রম প্রাথমিক DPE', 'NCTB News', 'curriculum', 6));
    } else {
      jobs.push(fetchProthomAloCollection('education-top5', 6), fetchGoogleNewsBdEdu('বাংলাদেশ শিক্ষা সংবাদ', 'BD Edu News', 'general', 6), fetchDsheNotices(), fetchDhakaBoardNotices());
    }

    const results = await Promise.all(jobs);
    const merged: OfficialNoticeItem[] = [];
    const seenTitle = new Set<string>();
    for (const group of results) {
      for (const item of group) {
        const key = item.title.toLowerCase().slice(0, 60);
        if (seenTitle.has(key)) continue;
        seenTitle.add(key);
        merged.push(item);
      }
    }

    basePayload = {
      source: sourceParam,
      fetchedAt: new Date().toISOString(),
      notices: merged.slice(0, 45),
      groundedSources: [
        { title: 'DSHE Official', url: 'https://dshe.gov.bd', domain: 'dshe.gov.bd' },
        { title: 'Dhaka Education Board', url: 'https://www.dhakaeducationboard.gov.bd', domain: 'dhakaeducationboard.gov.bd' },
        { title: 'Madrasah Board (BMEB)', url: 'https://bmeb.gov.bd', domain: 'bmeb.gov.bd' },
        { title: 'Technical Board (BTEB)', url: 'https://bteb.gov.bd', domain: 'bteb.gov.bd' },
        { title: 'National University (NU)', url: 'https://www.nu.ac.bd', domain: 'nu.ac.bd' },
        { title: 'Prothom Alo Education', url: 'https://www.prothomalo.com/education', domain: 'prothomalo.com' },
        { title: 'Google News BD Education', url: 'https://news.google.com', domain: 'news.google.com' },
      ],
      liveSearchAvailable: merged.length > 0,
      note:
        langParam === 'bn'
          ? 'সরাসরি সরকারি শিক্ষা পোর্টাল, NU, প্রথম আলো শিক্ষা ও গুগল নিউজ বিডি থেকে লাইভ সংগৃহীত — কোনো কোটা খরচ নেই।'
          : 'Live directly from Bangladesh government education portals, NU, Prothom Alo & Google News BD — zero quota.',
    };

    if (merged.length > 0) {
      setBoundedCache(noticeCache, baseCacheKey, basePayload, NOTICE_CACHE_TTL_MS);
    }
  }

  // Personalize ordering and relevance flag per user profile (without polluting shared cache!)
  const personalized = basePayload.notices.map((n) => ({
    ...n,
    isRelevant: scoreRelevance(n, profileKeywords),
  }));
  personalized.sort((a, b) => {
    if (Boolean(a.isRelevant) !== Boolean(b.isRelevant)) return a.isRelevant ? -1 : 1;
    // Prioritize items with real photos slightly when both match
    if (Boolean(a.imageUrl) !== Boolean(b.imageUrl)) return a.imageUrl ? -1 : 1;
    return 0;
  });

  res.json({
    ...basePayload,
    notices: personalized,
  });
});

// In-app article / official notice reader endpoint (strict allowlist!)
router.get('/notices/detail', async (req: Request, res: Response) => {
  const urlStr = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const slug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';

  const validSlug = isSafeNoticeSlug(slug);
  if (slug && !validSlug) {
    res.status(400).json({ error: 'Invalid article slug.' });
    return;
  }

  // Case 1: Prothom Alo full readable article via official JSON API
  if (validSlug) {
    const cacheKey = `slug:${slug}`;
    const cached = detailCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
    try {
      const r = await fetch(`https://www.prothomalo.com/api/v1/stories-by-slug?slug=${encodeURIComponent(slug)}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (r.ok) {
        const json = (await r.json()) as {
          story?: {
            headline?: string;
            url?: string;
            'published-at'?: number;
            'hero-image-s3-key'?: string;
            cards?: Array<{
              'story-elements'?: Array<{ type?: string; text?: string }>;
            }>;
          };
        };
        const st = json.story;
        const paragraphs: string[] = [];
        for (const card of st?.cards || []) {
          for (const el of card['story-elements'] || []) {
            if (el.type === 'text' && el.text) {
              const clean = stripTags(el.text);
              if (clean.length > 5) paragraphs.push(clean);
            }
          }
        }
        const imgKey = st?.['hero-image-s3-key'];
        const payload: NoticeDetailPayload = {
          title: decodeHtmlEntities(st?.headline || ''),
          authority: 'প্রথম আলো শিক্ষা',
          dateLabel: st?.['published-at']
            ? new Date(st['published-at']).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : '',
          imageUrl: imgKey ? `https://media.prothomalo.com/${imgKey.replace(/^\/+/, '')}?auto=format&fit=max&w=1000` : undefined,
          paragraphs: paragraphs.slice(0, 30),
          sourceUrl: safeHttpUrl(st?.url) || 'https://www.prothomalo.com/education',
          isOfficialDomain: false,
        };
        setBoundedCache(detailCache, cacheKey, payload, DETAIL_CACHE_TTL_MS);
        res.json(payload);
        return;
      }
    } catch {
      // fall through
    }
  }

  // Case 2: Official government notice page or PDF on strict allowlist
  const allowedUrl = isAllowedDetailUrl(urlStr);
  if (!allowedUrl) {
    if (!safeHttpUrl(urlStr)) {
      res.status(400).json({ error: 'Invalid notice URL.' });
      return;
    }
    res.status(403).json({ error: 'URL host is not in the readable allowlist.' });
    return;
  }
  const host = new URL(allowedUrl).hostname.toLowerCase();

  if (allowedUrl.toLowerCase().endsWith('.pdf')) {
    const payload: NoticeDetailPayload = {
      title: 'Official PDF Notice',
      authority: host,
      paragraphs: [],
      pdfUrl: allowedUrl,
      sourceUrl: allowedUrl,
      isOfficialDomain: true,
    };
    res.json(payload);
    return;
  }

  const cacheKey = `url:${allowedUrl}`;
  const cached = detailCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }

  try {
    const fetched = await fetchAllowlistedWithRedirects(allowedUrl);
    if (!fetched) {
      res.status(403).json({ error: 'Notice redirect target is not allowed.' });
      return;
    }
    const { response: r, finalUrl } = fetched;
    if (!r.ok) {
      res.status(502).json({ error: 'Could not load official notice details.' });
      return;
    }
    const html = await r.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pdfMatches = [...html.matchAll(/https:\/\/[^\s"'<>]+\.pdf/gi)].map((m) => m[0]);
    const ogImg = (html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i) || [])[1];
    const pMatches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripTags(m[1]))
      .filter((t) => t.length > 35 && !/copyright|স্বত্ব|সর্বস্বত্ব/i.test(t))
      .slice(0, 14);

    const payload: NoticeDetailPayload = {
      title: stripTags(titleMatch?.[1] || 'Official Notice').slice(0, 200),
      authority: new URL(finalUrl).hostname.toLowerCase(),
      imageUrl: safeHttpUrl(ogImg),
      paragraphs: pMatches,
      pdfUrl: safeHttpUrl(pdfMatches[0]),
      sourceUrl: finalUrl,
      isOfficialDomain: isOfficialBdDomain(finalUrl),
    };
    setBoundedCache(detailCache, cacheKey, payload, DETAIL_CACHE_TTL_MS);
    res.json(payload);
  } catch {
    res.status(502).json({ error: 'Could not reach the official notice portal.' });
  }
});

// Direct YouTube Bangladesh Education live search — ZERO Gemini quota used!
const videoSearchSchema = z.object({
  query: z.string().min(2).max(160),
  classLevel: z.string().max(60).optional(),
  subject: z.string().max(60).optional(),
  channel: z.string().max(80).optional(),
});

function parseYouTubeInitialData(html: string, fallbackTopic: string): EduVideoItem[] {
  const marker = 'var ytInitialData = ';
  const start = html.indexOf(marker);
  if (start < 0) return [];
  const jsonStart = start + marker.length;
  const end = html.indexOf(';</script>', jsonStart);
  if (end < 0) return [];

  let root: unknown;
  try {
    root = JSON.parse(html.slice(jsonStart, end));
  } catch {
    return [];
  }

  const results: EduVideoItem[] = [];
  const seen = new Set<string>();

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object' || results.length >= 16) return;
    if (Array.isArray(node)) {
      for (const el of node) walk(el);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
      const vr = obj.videoRenderer as {
        videoId?: string;
        title?: { runs?: { text?: string }[]; simpleText?: string };
        ownerText?: { runs?: { text?: string }[] };
        longBylineText?: { runs?: { text?: string }[] };
        lengthText?: { simpleText?: string };
        shortViewCountText?: { simpleText?: string };
      };
      const id = vr.videoId;
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id) && !seen.has(id)) {
        seen.add(id);
        const title =
          vr.title?.runs?.map((r) => r.text || '').join('') ||
          vr.title?.simpleText ||
          'Bangladesh Education Video';
        const channel =
          vr.ownerText?.runs?.[0]?.text ||
          vr.longBylineText?.runs?.[0]?.text ||
          'YouTube';
        results.push({
          videoId: id,
          title: title.trim().slice(0, 160),
          channel: channel.trim().slice(0, 80),
          topic: fallbackTopic.slice(0, 80),
          durationHint: vr.lengthText?.simpleText,
          viewsHint: vr.shortViewCountText?.simpleText,
          url: `https://www.youtube.com/watch?v=${id}`,
        });
      }
      return;
    }
    for (const v of Object.values(obj)) {
      walk(v);
    }
  };

  walk(root);
  return results;
}

router.get('/videos/search', async (req: Request, res: Response) => {
  const parsed = videoSearchSchema.safeParse({
    query: typeof req.query.q === 'string' ? req.query.q : '',
    classLevel: typeof req.query.classLevel === 'string' ? req.query.classLevel : undefined,
    subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
    channel: typeof req.query.channel === 'string' ? req.query.channel : undefined,
  });

  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid search query (2–160 characters).' });
    return;
  }

  const { query, classLevel, subject, channel } = parsed.data;
  const fullQuery = [query, classLevel || '', subject || '', channel || ''].filter(Boolean).join(' ').trim();
  const cacheKey = fullQuery.toLowerCase();
  const forceRefresh = req.query.refresh === '1';

  if (!forceRefresh) {
    const cached = videoCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
  }

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(fullQuery)}`;
    const r = await fetch(searchUrl, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      res.status(502).json({ error: 'YouTube search is temporarily unavailable.', query, videos: [], liveSearchAvailable: false });
      return;
    }
    const html = await r.text();
    const videos = parseYouTubeInitialData(html, subject || query).slice(0, 12);

    const payload: VideoSearchPayload = {
      query: fullQuery,
      fetchedAt: new Date().toISOString(),
      videos,
      liveSearchAvailable: true,
    };

    if (videos.length > 0) {
      setBoundedCache(videoCache, cacheKey, payload, VIDEO_CACHE_TTL_MS);
    }
    res.json(payload);
  } catch {
    res.status(502).json({
      error: 'Could not reach YouTube right now. Paste any YouTube link directly to play inside the app.',
      query,
      videos: [],
      liveSearchAvailable: false,
    });
  }
});

export default router;
