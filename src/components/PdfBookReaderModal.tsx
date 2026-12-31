import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Search,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatNum } from '../localization/translations';

interface PdfBookReaderModalProps {
  open: boolean;
  onClose: () => void;
}

type ReadingTheme = 'light' | 'sepia' | 'night';

interface PdfPageProxyLike {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number }; canvas?: HTMLCanvasElement }) => {
    promise: Promise<void>;
    cancel: () => void;
  };
  getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
}

interface PdfDocProxyLike {
  numPages: number;
  getPage: (n: number) => Promise<PdfPageProxyLike>;
  destroy?: () => Promise<void>;
}

const PROGRESS_KEY = 'bp_pdf_reader_progress_v1';
const RECENT_KEY = 'bp_pdf_reader_recent_v1';

interface RecentBookMeta {
  key: string;
  name: string;
  size: number;
  lastPage: number;
  numPages: number;
  updatedAt: number;
}

function readProgressMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveProgress(bookKey: string, page: number, name: string, size: number, numPages: number) {
  try {
    const map = readProgressMap();
    map[bookKey] = page;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));

    const rawRecent = localStorage.getItem(RECENT_KEY);
    const list: RecentBookMeta[] = rawRecent ? JSON.parse(rawRecent) : [];
    const filtered = list.filter((x) => x.key !== bookKey);
    filtered.unshift({ key: bookKey, name, size, lastPage: page, numPages, updatedAt: Date.now() });
    localStorage.setItem(RECENT_KEY, JSON.stringify(filtered.slice(0, 8)));
  } catch {
    // ignore quota errors
  }
}

function readRecentList(): RecentBookMeta[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export const PdfBookReaderModal: React.FC<PdfBookReaderModalProps> = ({ open, onClose }) => {
  const { lang } = useApp();
  const isBn = lang === 'bn';

  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [bookKey, setBookKey] = useState('');
  const [pdfDoc, setPdfDoc] = useState<PdfDocProxyLike | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1.25);
  const [fitWidth, setFitWidth] = useState(true);
  const [theme, setTheme] = useState<ReadingTheme>('light');
  const [fullscreen, setFullscreen] = useState(false);

  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [recentBooks, setRecentBooks] = useState<RecentBookMeta[]>([]);

  // In-PDF Text Search
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [searchIdx, setSearchIdx] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportBoxRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const pdfDocRef = useRef<PdfDocProxyLike | null>(null);

  useEffect(() => {
    if (open) setRecentBooks(readRecentList());
  }, [open]);

  // Clean up PDF document when modal closes
  useEffect(() => {
    if (!open && pdfDocRef.current) {
      renderTaskRef.current?.cancel();
      void pdfDocRef.current.destroy?.();
      pdfDocRef.current = null;
      setPdfDoc(null);
      setNumPages(0);
      setFileName('');
      setBookKey('');
      setError(null);
      setSearchMatches([]);
    }
  }, [open]);

  const loadPdfFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        setError(isBn ? 'অনুগ্রহ করে একটি বৈধ PDF ফাইল নির্বাচন করুন।' : 'Please select a valid PDF file.');
        return;
      }
      setLoadingDoc(true);
      setError(null);
      setSearchMatches([]);
      try {
        renderTaskRef.current?.cancel();
        if (pdfDocRef.current) {
          await pdfDocRef.current.destroy?.();
          pdfDocRef.current = null;
        }
        const buffer = await file.arrayBuffer();
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString();

        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        const doc = (await loadingTask.promise) as unknown as PdfDocProxyLike;
        pdfDocRef.current = doc;

        const key = `${file.name}::${file.size}`;
        const savedPage = readProgressMap()[key];
        const initialPage = savedPage && savedPage >= 1 && savedPage <= doc.numPages ? savedPage : 1;

        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setFileName(file.name);
        setFileSize(file.size);
        setBookKey(key);
        setPageNumber(initialPage);
        setPageInput(String(initialPage));
        saveProgress(key, initialPage, file.name, file.size, doc.numPages);
        setRecentBooks(readRecentList());
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isBn
            ? 'PDF ফাইলটি খোলা যায়নি। ফাইলটি পাসওয়ার্ড-লক বা নষ্ট হতে পারে।'
            : 'Could not open PDF. The file may be corrupted or password-protected.'
        );
      } finally {
        setLoadingDoc(false);
      }
    },
    [isBn]
  );

  // Render active page to HiDPI canvas
  const renderPage = useCallback(
    async (doc: PdfDocProxyLike, targetPage: number) => {
      const canvas = canvasRef.current;
      const box = viewportBoxRef.current;
      if (!canvas) return;
      renderTaskRef.current?.cancel();
      setRenderingPage(true);
      try {
        const page = await doc.getPage(targetPage);
        const baseViewport = page.getViewport({ scale: 1 });
        let scale = zoom;
        if (fitWidth && box) {
          const availableW = Math.max(260, box.clientWidth - 24);
          scale = Math.max(0.5, Math.min(2.6, availableW / baseViewport.width));
        }
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('cancel')) {
          setError(isBn ? 'পৃষ্ঠা রেন্ডার করা যায়নি।' : 'Could not render this page.');
        }
      } finally {
        setRenderingPage(false);
      }
    },
    [fitWidth, zoom, isBn]
  );

  useEffect(() => {
    if (!open || !pdfDoc || pageNumber < 1 || pageNumber > numPages) return;
    setPageInput(String(pageNumber));
    void renderPage(pdfDoc, pageNumber);
    if (bookKey) {
      saveProgress(bookKey, pageNumber, fileName, fileSize, numPages);
    }
  }, [open, pdfDoc, pageNumber, numPages, zoom, fitWidth, renderPage, bookKey, fileName, fileSize]);

  // Keyboard navigation
  useEffect(() => {
    if (!open || !pdfDoc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setPageNumber((p) => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setPageNumber((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, pdfDoc, numPages]);

  const handleSearch = async () => {
    const q = searchQuery.trim().toLowerCase();
    if (!pdfDoc || !q) return;
    setSearching(true);
    setSearchMatches([]);
    try {
      const hits: number[] = [];
      const limit = Math.min(numPages, 250);
      for (let i = 1; i <= limit; i += 1) {
        const page = await pdfDoc.getPage(i);
        const content = await page.getTextContent();
        const text = content.items.map((it) => it.str || '').join(' ').toLowerCase();
        if (text.includes(q)) hits.push(i);
      }
      setSearchMatches(hits);
      setSearchIdx(0);
      if (hits.length > 0) setPageNumber(hits[0]);
    } catch {
      // ignore text extraction edge errors
    } finally {
      setSearching(false);
    }
  };

  const jumpSearch = (dir: 1 | -1) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (searchIdx + dir + searchMatches.length) % searchMatches.length;
    setSearchIdx(nextIdx);
    setPageNumber(searchMatches[nextIdx]);
  };

  const handleJumpInput = () => {
    const n = Number(pageInput);
    if (Number.isFinite(n) && n >= 1 && n <= numPages) {
      setPageNumber(Math.round(n));
    } else {
      setPageInput(String(pageNumber));
    }
  };

  if (!open) return null;

  const canvasFilter =
    theme === 'night'
      ? 'invert(0.92) hue-rotate(180deg) contrast(0.95)'
      : theme === 'sepia'
      ? 'sepia(0.32) contrast(0.96) brightness(0.98)'
      : 'none';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md ${
        fullscreen ? 'p-0' : 'p-2 sm:p-4'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'সরাসরি PDF বই রিডার' : 'In-App PDF Book Reader'}
    >
      <div
        className={`app-surface w-full flex flex-col overflow-hidden shadow-2xl border app-border ${
          fullscreen ? 'h-full rounded-none' : 'max-w-5xl h-[93vh] rounded-3xl'
        }`}
      >
        {/* Top Toolbar */}
        <header className="px-3 sm:px-5 py-3 border-b app-border flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl btn-primary flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-extrabold text-primary truncate">
                {fileName || (isBn ? 'সরাসরি PDF বই রিডার' : 'Direct PDF Book Reader')}
              </h2>
              <p className="text-[10px] text-muted truncate">
                {pdfDoc
                  ? isBn
                    ? `পৃষ্ঠা ${formatNum(pageNumber, lang)} / ${formatNum(numPages, lang)} · শেষ পৃষ্ঠা স্বয়ংক্রিয়ভাবে সংরক্ষিত`
                    : `Page ${pageNumber} of ${numPages} · Auto-saved progress`
                  : isBn
                  ? 'NCTB বই, টেস্ট পেপার বা প্রশ্ন ব্যাংক PDF সরাসরি অ্যাপে পড়ুন'
                  : 'Open any NCTB book, test paper, or question bank PDF directly'}
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void loadPdfFile(f);
            }}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-primary px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{pdfDoc ? (isBn ? 'অন্য বই' : 'Open PDF') : isBn ? 'PDF নির্বাচন' : 'Open PDF'}</span>
            </button>

            {pdfDoc && (
              <>
                <button
                  type="button"
                  onClick={() => setShowSearch((v) => !v)}
                  className={`p-2 rounded-xl cursor-pointer ${showSearch ? 'btn-primary' : 'btn-secondary'}`}
                  title={isBn ? 'PDF-এ খুঁজুন' : 'Search inside PDF'}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'light' ? 'sepia' : t === 'sepia' ? 'night' : 'light'))}
                  className="btn-secondary p-2 rounded-xl cursor-pointer"
                  title={
                    theme === 'light'
                      ? isBn
                        ? 'সেপিয়া মোড'
                        : 'Sepia Mode'
                      : theme === 'sepia'
                      ? isBn
                        ? 'নাইট মোড'
                        : 'Night Mode'
                      : isBn
                      ? 'সাদা মোড'
                      : 'Light Mode'
                  }
                >
                  {theme === 'night' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="btn-secondary p-2 rounded-xl cursor-pointer hidden sm:inline-flex"
              title={fullscreen ? (isBn ? 'স্বাভাবিক' : 'Exit Fullscreen') : isBn ? 'ফুলস্ক্রিন' : 'Fullscreen'}
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="btn-secondary p-2 rounded-xl cursor-pointer"
              aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Search Bar */}
        {pdfDoc && showSearch && (
          <div className="px-4 py-2 border-b app-border bg-slate-500/5 flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSearch();
              }}
              placeholder={isBn ? 'শব্দ লিখে Enter চাপুন...' : 'Search word or formula...'}
              className="flex-1 min-w-[160px] app-input rounded-xl px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={searching}
              onClick={() => void handleSearch()}
              className="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>{isBn ? 'খুঁজুন' : 'Find'}</span>
            </button>
            {searchMatches.length > 0 && (
              <div className="flex items-center gap-1 text-xs font-bold tabular-nums">
                <span className="text-muted">
                  {formatNum(searchIdx + 1, lang)}/{formatNum(searchMatches.length, lang)}
                </span>
                <button type="button" onClick={() => jumpSearch(-1)} className="btn-secondary p-1 rounded-lg cursor-pointer">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => jumpSearch(1)} className="btn-secondary p-1 rounded-lg cursor-pointer">
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Reader Body */}
        <div
          ref={viewportBoxRef}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void loadPdfFile(f);
          }}
          className={`flex-1 overflow-auto p-3 sm:p-5 flex flex-col items-center ${
            theme === 'night'
              ? 'bg-slate-950'
              : theme === 'sepia'
              ? 'bg-[#efe6d5]'
              : 'bg-slate-200/70 dark:bg-slate-900/70'
          }`}
        >
          {error && (
            <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300 mb-3">
              {error}
            </div>
          )}

          {loadingDoc && (
            <div className="my-auto flex flex-col items-center gap-2 text-primary">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--accent)' }} />
              <p className="text-xs font-bold">{isBn ? 'বই খোলা হচ্ছে...' : 'Opening PDF book...'}</p>
            </div>
          )}

          {!loadingDoc && !pdfDoc && (
            <div
              className={`my-auto w-full max-w-xl rounded-3xl border-2 border-dashed p-8 text-center space-y-4 transition ${
                isDragging
                  ? 'border-teal-500 bg-teal-500/10'
                  : 'border-slate-400/50 dark:border-slate-600 bg-white/80 dark:bg-slate-900/60'
              }`}
            >
              <div className="w-14 h-14 mx-auto rounded-2xl btn-primary flex items-center justify-center">
                <BookOpen className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-primary">
                  {isBn ? 'আপনার PDF বই বা টেস্ট পেপার এখানে খুলুন' : 'Open Your PDF Book or Test Paper'}
                </h3>
                <p className="text-xs text-secondary max-w-md mx-auto leading-relaxed">
                  {isBn
                    ? 'NCTB বই, জয়কলি, পাঞ্জেরী, উদ্ভাস বা যেকোনো প্রশ্ন ব্যাংক PDF বেছে নিন — ফাইলটি আপনার ডিভাইসেই নিরাপদে খোলা হবে, ইন্টারনেট খরচ হবে না এবং শেষ পড়া পৃষ্ঠা মনে রাখবে।'
                    : 'Pick any downloaded NCTB textbook, Joykoly, Panjeree, Udvash, or test paper PDF. Opens locally in your browser with zero upload, night/sepia mode, search & saved page progress.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary px-6 py-3 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                <span>{isBn ? 'ডিভাইস থেকে PDF বেছে নিন' : 'Choose PDF from Device'}</span>
              </button>

              {recentBooks.length > 0 && (
                <div className="pt-3 border-t app-border text-left space-y-1.5">
                  <p className="text-[11px] font-bold text-muted">
                    {isBn ? 'সম্প্রতি পড়া বইসমূহ (পুনরায় খুললে আগের পৃষ্ঠা থেকে শুরু হবে):' : 'Recently read (re-open file to resume):'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {recentBooks.slice(0, 4).map((item) => (
                      <div
                        key={item.key}
                        className="app-surface-alt rounded-xl px-3 py-2 text-[11px] border app-border flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-semibold text-primary">{item.name}</span>
                        <span className="text-muted shrink-0 tabular-nums">
                          {formatNum(item.lastPage, lang)}/{formatNum(item.numPages, lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!loadingDoc && pdfDoc && (
            <div className="relative shadow-xl rounded-lg overflow-hidden bg-white">
              {renderingPage && (
                <div className="absolute top-2 right-2 z-10 p-1.5 rounded-lg bg-slate-900/60 text-white">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                </div>
              )}
              <canvas
                ref={canvasRef}
                style={{ filter: canvasFilter }}
                className="block max-w-none"
              />
            </div>
          )}
        </div>

        {/* Bottom Navigation Bar */}
        {pdfDoc && (
          <footer className="px-3 sm:px-5 py-2.5 border-t app-border flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className="btn-secondary p-2 rounded-xl cursor-pointer disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1 text-xs font-bold tabular-nums">
                <input
                  type="number"
                  min={1}
                  max={numPages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={handleJumpInput}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleJumpInput();
                  }}
                  className="w-12 text-center app-input rounded-lg py-1 text-xs font-extrabold"
                />
                <span className="text-muted">/ {formatNum(numPages, lang)}</span>
              </div>
              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                className="btn-secondary p-2 rounded-xl cursor-pointer disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFitWidth(false);
                  setZoom((z) => Math.max(0.65, Math.round((z - 0.2) * 100) / 100));
                }}
                className="btn-secondary p-2 rounded-xl cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFitWidth((fw) => !fw)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                  fitWidth ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {fitWidth ? (isBn ? 'ফিট' : 'Fit') : `${Math.round(zoom * 100)}%`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitWidth(false);
                  setZoom((z) => Math.min(2.4, Math.round((z + 0.2) * 100) / 100));
                }}
                className="btn-secondary p-2 rounded-xl cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
