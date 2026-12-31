// Pure client-side Document Chunking, Hybrid BM25 + Stratified RAG Retrieval,
// and smart large-image compression so files/images of any size work reliably.

export interface RagSourcePage {
  page: number;
  text: string;
}

export interface RagChunk {
  id: number;
  page: number;
  text: string;
  termFreq: Record<string, number>;
  length: number;
}

export interface RagDocumentIndex {
  fileName: string;
  fileSizeBytes: number;
  totalPages: number;
  totalChars: number;
  isScannedLikely: boolean;
  chunks: RagChunk[];
  docFreq: Record<string, number>;
  avgChunkLen: number;
  outlineSnippet: string;
  previewImage?: { page: number; base64: string; mime: 'image/jpeg' };
  previewImages?: { page: number; base64: string; mime: 'image/jpeg' }[];
}

export interface RetrievedRagChunk {
  page: number;
  score: number;
  text: string;
}

export interface RagQueryContextPayload {
  fileName: string;
  totalPages: number;
  totalChunks: number;
  outlineSnippet?: string;
  chunks: RetrievedRagChunk[];
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'a', 'an', 'and', 'or', 'of',
  'in', 'on', 'at', 'to', 'for', 'with', 'by', 'from', 'as', 'that', 'this', 'these', 'those',
  'it', 'its', 'what', 'which', 'who', 'whom', 'how', 'why', 'when', 'where', 'please', 'explain',
  'tell', 'about', 'can', 'you', 'me', 'my',
  'এবং', 'ও', 'আর', 'বা', 'কিন্তু', 'তবে', 'যদি', 'তাহলে', 'যে', 'যা', 'যার', 'কে', 'কী', 'কি',
  'কেন', 'কিভাবে', 'কীভাবে', 'কোথায়', 'কখন', 'এই', 'ওই', 'সেই', 'একটি', 'একটা', 'হয়', 'হয়েছে',
  'করে', 'করো', 'বলো', 'দাও', 'নিয়ে', 'সম্পর্কে', 'থেকে', 'জন্য', 'সাথে', 'মধ্যে', 'দিয়ে', 'পর্যন্ত',
]);

const BENGALI_SUFFIXES = ['গুলোকে', 'গুলোর', 'সমূহের', 'সমূহ', 'গুলো', 'গুলি', 'দেরকে', 'দের', 'তে', 'কে', 'এর', 'রা', 'টা', 'টি', 'য়'];

export function normalizeIndicDigits(text: string): string {
  return text.replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch);
}

export function tokenizeForRag(rawText: string): string[] {
  const normalized = normalizeIndicDigits(rawText.toLowerCase());
  const rawTokens = normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const out: string[] = [];

  for (let tok of rawTokens) {
    if (tok.length < 2) continue;
    if (STOPWORDS.has(tok)) continue;

    // Light Bengali inflection normalization
    if (/[\u0980-\u09FF]/.test(tok) && tok.length > 4) {
      for (const suf of BENGALI_SUFFIXES) {
        if (tok.endsWith(suf) && tok.length - suf.length >= 3) {
          tok = tok.slice(0, -suf.length);
          break;
        }
      }
    } else if (/^[a-z]+$/.test(tok) && tok.length > 4) {
      if (tok.endsWith('ing')) tok = tok.slice(0, -3);
      else if (tok.endsWith('ed')) tok = tok.slice(0, -2);
      else if (tok.endsWith('es') && tok.length > 5) tok = tok.slice(0, -2);
      else if (tok.endsWith('s') && !tok.endsWith('ss')) tok = tok.slice(0, -1);
    }

    if (tok.length >= 2 && !STOPWORDS.has(tok)) {
      out.push(tok);
    }
  }
  return out;
}

export function chunkDocumentPages(
  pages: RagSourcePage[],
  chunkSize = 780,
  overlap = 130
): Array<{ page: number; text: string }> {
  const chunks: Array<{ page: number; text: string }> = [];

  for (const { page, text } of pages) {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;

    if (clean.length <= chunkSize) {
      chunks.push({ page, text: clean });
      continue;
    }

    let start = 0;
    while (start < clean.length) {
      let end = Math.min(clean.length, start + chunkSize);
      if (end < clean.length) {
        // Snap cleanly to nearest sentence or whitespace boundary
        const windowStart = Math.max(start + Math.floor(chunkSize * 0.55), start);
        const segment = clean.slice(windowStart, end);
        const sentenceBreak = Math.max(
          segment.lastIndexOf('। '),
          segment.lastIndexOf('. '),
          segment.lastIndexOf('? '),
          segment.lastIndexOf('! ')
        );
        if (sentenceBreak > 0) {
          end = windowStart + sentenceBreak + 1;
        } else {
          const spaceIdx = segment.lastIndexOf(' ');
          if (spaceIdx > 0) {
            end = windowStart + spaceIdx;
          }
        }
      }

      const slice = clean.slice(start, end).trim();
      if (slice.length > 0) {
        chunks.push({ page, text: slice });
      }
      if (end >= clean.length) break;
      const nextStart = Math.max(end - overlap, start + 1);
      start = nextStart;
    }
  }

  return chunks;
}

function buildOutlineSnippet(pages: RagSourcePage[]): string {
  if (pages.length === 0) return '';
  const sampleIndices = new Set<number>([0]);
  if (pages.length > 1) sampleIndices.add(1);
  if (pages.length > 4) sampleIndices.add(Math.floor(pages.length * 0.5));
  if (pages.length > 2) sampleIndices.add(pages.length - 1);

  const parts: string[] = [];
  for (const idx of Array.from(sampleIndices).sort((a, b) => a - b)) {
    const p = pages[idx];
    if (p?.text) {
      parts.push(`[Page ${p.page}] ${p.text.slice(0, 220)}`);
    }
  }
  return parts.join('\n').slice(0, 950);
}

export function buildRagIndex(
  fileName: string,
  fileSizeBytes: number,
  pages: RagSourcePage[],
  options?: {
    totalPages?: number;
    isScannedLikely?: boolean;
    previewImage?: { page: number; base64: string; mime: 'image/jpeg' };
    previewImages?: { page: number; base64: string; mime: 'image/jpeg' }[];
    chunkSize?: number;
    overlap?: number;
  }
): RagDocumentIndex {
  const rawChunks = chunkDocumentPages(
    pages,
    options?.chunkSize ?? 780,
    options?.overlap ?? 130
  );
  const docFreq: Record<string, number> = {};
  let totalLen = 0;

  const chunks: RagChunk[] = rawChunks.map((rc, id) => {
    const tokens = tokenizeForRag(rc.text);
    const termFreq: Record<string, number> = {};
    for (const t of tokens) {
      termFreq[t] = (termFreq[t] || 0) + 1;
    }
    for (const uniqueTok of Object.keys(termFreq)) {
      docFreq[uniqueTok] = (docFreq[uniqueTok] || 0) + 1;
    }
    totalLen += tokens.length;
    return {
      id,
      page: rc.page,
      text: rc.text,
      termFreq,
      length: Math.max(1, tokens.length),
    };
  });

  const totalChars = pages.reduce((sum, p) => sum + p.text.length, 0);

  return {
    fileName,
    fileSizeBytes,
    totalPages: options?.totalPages ?? pages.length,
    totalChars,
    isScannedLikely: Boolean(options?.isScannedLikely),
    chunks,
    docFreq,
    avgChunkLen: chunks.length > 0 ? totalLen / chunks.length : 1,
    outlineSnippet: buildOutlineSnippet(pages),
    previewImage: options?.previewImage ?? options?.previewImages?.[0],
    previewImages: options?.previewImages ?? (options?.previewImage ? [options.previewImage] : undefined),
  };
}

function detectExplicitPages(queryText: string): Set<number> {
  const normalized = normalizeIndicDigits(queryText.toLowerCase());
  const pages = new Set<number>();
  const matches = normalized.matchAll(/(?:page|pg|p\.|পৃষ্ঠা|পৃঃ|পেজ)\s*[:#-]?\s*(\d{1,4})/gi);
  for (const m of matches) {
    const num = Number(m[1]);
    if (Number.isFinite(num) && num > 0) pages.add(num);
  }
  return pages;
}

function isGlobalSummaryIntent(queryText: string): boolean {
  const normalized = normalizeIndicDigits(queryText.toLowerCase()).trim();
  if (!normalized || normalized.length < 10) return true;
  return /(summar|overview|key\s*point|revision|whole|entire|full\s*(?:file|pdf|book|doc)|explain\s*(?:this|the)\s*(?:file|pdf|doc)|quiz|model\s*test|mcq|schedule|daily\s*(?:plan|test|quiz)|study\s*plan|chapters?|table\s*of\s*contents|সারাংশ|সারসংক্ষেপ|মূল\s*কথা|গুরুত্বপূর্ণ|সব|পুরো|সম্পূর্ণ|ব্যাখ্যা\s*কর|বুঝিয়ে\s*দাও|রিভিশন|প্রশ্ন\s*বানাও|কুইজ|মডেল\s*টেস্ট|পরীক্ষা|ব্যবস্থা|রুটিন|অধ্যায়|সূচী|প্রতিদিন)/i.test(
    normalized
  );
}

export function retrieveRagChunks(
  index: RagDocumentIndex,
  queryText: string,
  topK = 8
): RetrievedRagChunk[] {
  const { chunks, docFreq, avgChunkLen } = index;
  if (chunks.length === 0) return [];

  if (chunks.length <= topK) {
    return chunks
      .map((c) => ({
        page: Math.max(1, Number(c.page) || 1),
        score: 1,
        text: c.text.trim().slice(0, 2400),
      }))
      .filter((c) => c.text.length > 0);
  }

  const queryTokens = Array.from(new Set(tokenizeForRag(queryText)));
  const explicitPages = detectExplicitPages(queryText);
  const globalIntent = isGlobalSummaryIntent(queryText);
  const totalDocs = chunks.length;
  const k1 = 1.4;
  const b = 0.65;

  const normalizedQueryPhrase = normalizeIndicDigits(queryText.toLowerCase()).trim();
  const scored = chunks.map((chunk) => {
    let score = 0;
    for (const qt of queryTokens) {
      const tf = chunk.termFreq[qt] || 0;
      if (tf > 0) {
        const df = docFreq[qt] || 1;
        const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
        const denom = tf + k1 * (1 - b + b * (chunk.length / Math.max(1, avgChunkLen)));
        score += idf * ((tf * (k1 + 1)) / denom);
      }
    }

    if (explicitPages.has(chunk.page)) {
      score += 6.5;
    }

    if (normalizedQueryPhrase.length >= 6 && normalizedQueryPhrase.length <= 80) {
      const lowerChunk = normalizeIndicDigits(chunk.text.toLowerCase());
      if (lowerChunk.includes(normalizedQueryPhrase)) {
        score += 3.5;
      }
    }

    return { chunk, score };
  });

  const pickedIds = new Set<number>();
  const picked: Array<{ chunk: RagChunk; score: number }> = [];

  if (globalIntent) {
    // Stratified coverage across the full document + top keyword hits
    const stratifiedTarget = Math.max(3, Math.ceil(topK * 0.65));
    for (let i = 0; i < stratifiedTarget; i++) {
      const pos = Math.min(
        chunks.length - 1,
        Math.floor((i * (chunks.length - 1)) / Math.max(1, stratifiedTarget - 1))
      );
      const item = scored[pos];
      if (!pickedIds.has(item.chunk.id)) {
        pickedIds.add(item.chunk.id);
        picked.push({ chunk: item.chunk, score: Math.max(item.score, 0.5) });
      }
    }
  }

  // Fill remaining slots with highest BM25 matches
  const sortedByScore = [...scored].sort((a, bItem) => bItem.score - a.score);
  for (const item of sortedByScore) {
    if (picked.length >= topK) break;
    if (pickedIds.has(item.chunk.id)) continue;
    if (item.score > 0 || picked.length < Math.min(4, topK)) {
      pickedIds.add(item.chunk.id);
      picked.push(item);
    }
  }

  // Sort returned excerpts chronologically by chunk order (natural reading flow)
  picked.sort((a, bItem) => a.chunk.id - bItem.chunk.id);

  return picked
    .map(({ chunk, score }) => ({
      page: Math.max(1, Number(chunk.page) || 1),
      score: Number(Math.max(0, score).toFixed(3)),
      text: chunk.text.trim().slice(0, 2400),
    }))
    .filter((c) => c.text.length > 0);
}

export function buildRagPayloadForQuery(
  index: RagDocumentIndex,
  queryText: string,
  topK = 8
): RagQueryContextPayload {
  const safeFileName = (index.fileName || 'Document.pdf').trim().slice(0, 280) || 'Document.pdf';
  const safeOutline = (index.outlineSnippet || '').trim().slice(0, 2000);
  return {
    fileName: safeFileName,
    totalPages: Math.max(1, Math.round(Number(index.totalPages) || 1)),
    totalChunks: Math.max(0, index.chunks.length),
    ...(safeOutline ? { outlineSnippet: safeOutline } : {}),
    chunks: retrieveRagChunks(index, queryText, Math.min(12, Math.max(1, topK))),
  };
}

export async function extractTextFilePages(file: File): Promise<RagSourcePage[]> {
  const raw = await file.text();
  const clean = raw.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const pageSize = 2400;
  const pages: RagSourcePage[] = [];
  let pageNum = 1;
  for (let i = 0; i < clean.length; i += pageSize) {
    const slice = clean.slice(i, i + pageSize).trim();
    if (slice) {
      pages.push({ page: pageNum++, text: slice });
    }
  }
  return pages;
}

export async function compressImageFileForAI(
  file: File,
  maxDimension = 1800,
  quality = 0.86
): Promise<{ base64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp'; preview: string }> {
  const isSupportedMime = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
  const readAsDataUrl = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });

  // Fast path for already compact standard images
  if (isSupportedMime && file.size <= 1.2 * 1024 * 1024) {
    const dataUrl = await readAsDataUrl();
    return {
      base64: dataUrl,
      mime: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
      preview: dataUrl,
    };
  }

  // Client-side canvas resize/compression for huge camera photos (5MB–50MB+)
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image'));
      el.src = objectUrl;
    });

    const w = img.naturalWidth || img.width || 1200;
    const h = img.naturalHeight || img.height || 1200;
    const scale = Math.min(1, maxDimension / Math.max(w, h, 1));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const rawUrl = await readAsDataUrl();
      return {
        base64: rawUrl,
        mime: (isSupportedMime ? file.type : 'image/jpeg') as 'image/jpeg' | 'image/png' | 'image/webp',
        preview: rawUrl,
      };
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const compressedUrl = canvas.toDataURL('image/jpeg', quality);
    return {
      base64: compressedUrl,
      mime: 'image/jpeg',
      preview: compressedUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
