export interface ReferenceImageItem {
  url: string;
  thumbUrl: string;
  title: string;
  sourceUrl: string;
  sourceName: string;
}

const IMG_TAG_REGEX = /\[\[IMG_QUERY:\s*([^\]]{2,90})\s*\]\]/gi;

export function stripImgQueryTags(text: string): string {
  return (text || '')
    .replace(IMG_TAG_REGEX, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

export function extractModelImgQueries(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  const re = new RegExp(IMG_TAG_REGEX.source, 'gi');
  while ((match = re.exec(text || '')) !== null) {
    const clean = match[1].replace(/["'`]/g, '').trim();
    const key = clean.toLowerCase();
    if (clean.length >= 2 && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out.slice(0, 2);
}

const VISUAL_CONCEPT_HINTS: Array<{ re: RegExp; query: string }> = [
  { re: /(?:হৃৎপিণ্ড|হৃদপিণ্ড|heart|cardiac)/i, query: 'Human heart anatomy diagram' },
  { re: /(?:নেফ্রন|nephron|বৃক্ক|kidney)/i, query: 'Nephron kidney diagram' },
  { re: /(?:নিউরন|neuron|স্নায়ু|স্নায়ু|brain)/i, query: 'Neuron structure diagram' },
  { re: /(?:সালোকসংশ্লেষণ|photosynthesis|ক্লোরোপ্লাস্ট|chloroplast)/i, query: 'Chloroplast photosynthesis diagram' },
  { re: /(?:ডিএনএ|dna|double\s*helix|ক্রোমোজোম|chromosome)/i, query: 'DNA double helix structure' },
  { re: /(?:কোষ|mitochondria|মাইটোকন্ড্রিয়া|প্রাণীকোষ|উদ্ভিদকোষ|plant cell|animal cell)/i, query: 'Eukaryotic cell structure diagram' },
  { re: /(?:মাইটোসিস|mitosis|মিয়োসিস|meiosis)/i, query: 'Mitosis stages diagram' },
  { re: /(?:প্রিজম|prism|প্রতিসরণ|refraction|লেন্স|lens)/i, query: 'Optical prism light dispersion' },
  { re: /(?:তড়িৎ\s*চুম্বক|electromagnet|solenoid|ফ্যারাডে|transformer)/i, query: 'Electromagnetic induction solenoid' },
  { re: /(?:পর্যায়\s*সারণি|periodic\s*table)/i, query: 'Periodic table elements' },
  { re: /(?:বেনজিন|benzene|অ্যারোম্যাটিক|orbital)/i, query: 'Benzene ring chemical structure' },
  { re: /(?:আগ্নেয়গিরি|volcano|টেকটোনিক|plate tectonics)/i, query: 'Volcano geological cross section' },
  { re: /(?:সৌরজগৎ|solar\s*system|গ্রহ|planet|ব্ল্যাক\s*হোল|black\s*hole)/i, query: 'Solar system planets' },
  { re: /(?:সুন্দরবন|sundarbans|ম্যাংগ্রোভ|mangrove)/i, query: 'Sundarbans mangrove forest Bangladesh' },
  { re: /(?:ষাট\s*গম্বুজ|shat\s*gombuj|লালবাগ|lalbagh|আহসান\s*মঞ্জিল|ahsan\s*manzil|শহীদ\s*মিনার|স্মৃতিসৌধ)/i, query: 'Sixty Dome Mosque Bagerhat Bangladesh' },
  { re: /(?:লজিক\s*গেট|logic\s*gate|nand|nor|xor)/i, query: 'Logic gates symbols table' },
];

const VISUAL_INTENT_RE =
  /(চিত্র|ছবি|ডায়াগ্রাম|আঁকা|দেখাও|দেখতে\s*কেমন|গঠন|কাঠামো|মানচিত্র|diagram|image|picture|photo|illustration|anatomy|structure|map|looks?\s*like|draw|show\s*me)/i;

export function shouldFetchReferenceImages(
  message: string,
  answerText: string,
  plugins?: string[]
): boolean {
  if (extractModelImgQueries(answerText).length > 0) return true;
  if (plugins?.includes('visual_guide')) return true;
  if (VISUAL_INTENT_RE.test(message)) return true;
  if (VISUAL_CONCEPT_HINTS.some((h) => h.re.test(message))) return true;
  return false;
}

export function extractVisualImageQueries(
  message: string,
  answerText: string,
  plugins?: string[],
  subject?: string
): string[] {
  const fromModel = extractModelImgQueries(answerText);
  if (fromModel.length > 0) return fromModel;

  const combined = `${message} ${answerText.slice(0, 600)}`;
  for (const hint of VISUAL_CONCEPT_HINTS) {
    if (hint.re.test(combined)) {
      return [hint.query];
    }
  }

  if (!shouldFetchReferenceImages(message, answerText, plugins)) {
    return [];
  }

  // Fallback: extract clean Latin/keyword phrase if present, or subject + concise terms
  const englishWords = (message.match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || [])
    .filter((w) => !/^(what|how|why|show|give|image|photo|picture|diagram|explain|about|with|for|the|and|please|tell)$/i.test(w));
  if (englishWords.length > 0) {
    return [englishWords.slice(0, 4).join(' ')];
  }

  if (subject && subject !== 'general') {
    return [`${subject} educational diagram`];
  }
  return [];
}

const BLOCKED_IMAGE_NAME_RE =
  /(icon|logo|symbol|flag_of|coat_of_arms|signature|commons-logo|wiki|ambox|question_book|edit-clear|padlock|disambig|stub|arrow|blank|placeholder|\.svg$)/i;

function isSafeHttpsImageUrl(raw?: string): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  if (!/^https:\/\//i.test(raw)) return false;
  if (BLOCKED_IMAGE_NAME_RE.test(raw)) return false;
  return /\.(?:jpe?g|png|webp)(?:$|\?|\/)/i.test(raw) || raw.includes('upload.wikimedia.org/wikipedia/commons/thumb/');
}

async function queryWikipediaImages(searchQuery: string, limit: number): Promise<ReferenceImageItem[]> {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', searchQuery);
  url.searchParams.set('gsrlimit', '5');
  url.searchParams.set('prop', 'pageimages|info');
  url.searchParams.set('inprop', 'url');
  url.searchParams.set('piprop', 'thumbnail|original');
  url.searchParams.set('pithumbsize', '640');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const resp = await fetch(url.toString(), {
    signal: AbortSignal.timeout(1900),
    headers: { 'User-Agent': 'BongoPathshala/2.5 (educational-reference-viewer)' },
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          fullurl?: string;
          thumbnail?: { source?: string; width?: number; height?: number };
          original?: { source?: string };
        }
      >;
    };
  };

  const pages = Object.values(data.query?.pages || {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const results: ReferenceImageItem[] = [];
  for (const p of pages) {
    const thumb = p.thumbnail?.source;
    const orig = p.original?.source;
    if (!isSafeHttpsImageUrl(thumb)) continue;
    if ((p.thumbnail?.width || 0) < 160) continue;
    const fullUrl = isSafeHttpsImageUrl(orig) ? orig : thumb;
    results.push({
      url: fullUrl,
      thumbUrl: thumb,
      title: String(p.title || searchQuery).slice(0, 120),
      sourceUrl: p.fullurl && /^https:\/\//i.test(p.fullurl) ? p.fullurl : `https://en.wikipedia.org/wiki/${encodeURIComponent((p.title || searchQuery).replace(/\s+/g, '_'))}`,
      sourceName: 'Wikipedia',
    });
    if (results.length >= limit) break;
  }
  return results;
}

async function queryWikimediaCommonsImages(searchQuery: string, limit: number): Promise<ReferenceImageItem[]> {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', `${searchQuery} filetype:bitmap`);
  url.searchParams.set('gsrlimit', '6');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|mime');
  url.searchParams.set('iiurlwidth', '640');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const resp = await fetch(url.toString(), {
    signal: AbortSignal.timeout(1900),
    headers: { 'User-Agent': 'BongoPathshala/2.5 (educational-reference-viewer)' },
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          imageinfo?: Array<{
            thumburl?: string;
            url?: string;
            descriptionurl?: string;
            mime?: string;
          }>;
        }
      >;
    };
  };

  const pages = Object.values(data.query?.pages || {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const results: ReferenceImageItem[] = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info) continue;
    if (info.mime && !/^image\/(?:jpeg|png|webp)$/i.test(info.mime)) continue;
    const thumb = info.thumburl || info.url;
    if (!isSafeHttpsImageUrl(thumb)) continue;
    const cleanTitle = String(p.title || searchQuery)
      .replace(/^File:/i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/_/g, ' ')
      .slice(0, 120);
    results.push({
      url: isSafeHttpsImageUrl(info.url) ? info.url : thumb,
      thumbUrl: thumb,
      title: cleanTitle,
      sourceUrl:
        info.descriptionurl && /^https:\/\//i.test(info.descriptionurl)
          ? info.descriptionurl
          : 'https://commons.wikimedia.org',
      sourceName: 'Wikimedia Commons',
    });
    if (results.length >= limit) break;
  }
  return results;
}

export async function fetchEducationalReferenceImages(
  queries: string[],
  limit = 3
): Promise<ReferenceImageItem[]> {
  const cleanQueries = queries.map((q) => q.trim()).filter((q) => q.length >= 2).slice(0, 2);
  if (cleanQueries.length === 0) return [];

  const collected: ReferenceImageItem[] = [];
  const seenUrls = new Set<string>();

  for (const q of cleanQueries) {
    try {
      let batch = await queryWikipediaImages(q, limit);
      if (batch.length === 0) {
        batch = await queryWikimediaCommonsImages(q, limit);
      }
      for (const item of batch) {
        if (!seenUrls.has(item.thumbUrl)) {
          seenUrls.add(item.thumbUrl);
          collected.push(item);
        }
        if (collected.length >= limit) return collected;
      }
    } catch {
      // fail-safe: never disrupt tutoring answer if free image search times out
    }
  }
  return collected.slice(0, limit);
}
