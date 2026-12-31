// Client-side PDF text extraction & scanned-page rasterization using pdfjs-dist
// so arbitrarily large PDFs (even 30–150+ MB) process locally in the browser.

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  extractedPages: number;
  isScannedLikely: boolean;
}

export interface PdfPageText {
  page: number;
  text: string;
}

export interface PdfRagExtractionResult {
  pages: PdfPageText[];
  pageCount: number;
  extractedPages: number;
  totalChars: number;
  isScannedLikely: boolean;
}

async function loadPdfDocument(file: File) {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  return loadingTask.promise;
}

export async function extractTextFromPdf(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void,
  maxPages = 180
): Promise<PdfExtractionResult> {
  const pdf = await loadPdfDocument(file);
  const totalPages = pdf.numPages;
  const targetPages = Math.min(totalPages, maxPages);

  const chunks: string[] = [];
  for (let p = 1; p <= targetPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = (content.items as Array<{ str?: string }>)
      .map((item) => item.str || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      chunks.push(`[Page ${p}] ${pageText}`);
    }
    onProgress?.(p, targetPages);
    if (p % 10 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const fullText = chunks.join('\n\n').trim();
  return {
    text: fullText.slice(0, 88_000),
    pageCount: totalPages,
    extractedPages: targetPages,
    isScannedLikely: fullText.length < Math.min(120, targetPages * 15),
  };
}

export async function extractPdfPagesForRag(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void,
  maxPages = 500
): Promise<PdfRagExtractionResult> {
  const pdf = await loadPdfDocument(file);
  const totalPages = pdf.numPages;
  const targetPages = Math.min(totalPages, maxPages);

  const pages: PdfPageText[] = [];
  let totalChars = 0;

  for (let p = 1; p <= targetPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = (content.items as Array<{ str?: string }>)
      .map((item) => item.str || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      pages.push({ page: p, text: pageText });
      totalChars += pageText.length;
    }
    onProgress?.(p, targetPages);
    if (p % 8 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  return {
    pages,
    pageCount: totalPages,
    extractedPages: targetPages,
    totalChars,
    isScannedLikely: totalChars < Math.min(140, targetPages * 18),
  };
}

export async function renderPdfPagesAsImages(
  file: File,
  pageNumbers: number[] = [1, 2],
  maxDimension = 1500
): Promise<{ page: number; base64: string; mime: 'image/jpeg' }[]> {
  if (typeof document === 'undefined') return [];
  const pdf = await loadPdfDocument(file);
  const out: { page: number; base64: string; mime: 'image/jpeg' }[] = [];

  for (const rawNum of pageNumbers) {
    if (rawNum < 1 || rawNum > pdf.numPages) continue;
    const page = await pdf.getPage(rawNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(
      2.2,
      Math.max(1, maxDimension / Math.max(baseViewport.width, baseViewport.height, 1))
    );
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
    const base64 = canvas.toDataURL('image/jpeg', 0.85);
    out.push({ page: rawNum, base64, mime: 'image/jpeg' });
  }

  return out;
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
