import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Download,
  Eye,
  FileUp,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { api } from '../../services/api';
import { FlashcardItem } from '../../types';
import { calculateNextReview, isDueForReview } from '../../utils/spacedRepetition';
import { buildStudentContext } from '../../utils/studentContext';
import { extractTextFromPdf, fileToBase64 } from '../../utils/pdfExtractor';
import { formatNum } from '../../localization/translations';
import { MathText } from '../../components/MathText';
import { useExpressiveVoice, VOICE_PERSONAS, type HumanVoiceId } from '../../hooks/useExpressiveVoice';
import {
  AUTO_SUBJECT_VALUE,
  CANONICAL_SUBJECT_NAMES,
  detectSubjectLocally,
  getDisplaySubject,
  isUncategorizedSubject,
  normalizeSubjectLabel,
} from '../../data/subjects';

type PracticeMode = 'none' | 'due' | 'free';
type ComposerTab = 'manual' | 'ai' | 'pdf';

interface DeckStats {
  key: string;
  label: string;
  total: number;
  due: number;
  mastered: number;
}

interface DeckMeta {
  customTitle?: string;
  updatedAt: string;
}

const DECK_META_KEY = 'bp_flashcard_decks_v1';

function loadDeckMeta(): Record<string, DeckMeta> {
  try {
    const raw = localStorage.getItem(DECK_META_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, DeckMeta>;
  } catch {
    return {};
  }
}

function saveDeckMeta(meta: Record<string, DeckMeta>) {
  try {
    localStorage.setItem(DECK_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

interface FlashcardsViewProps {
  initialSeed?: { topic: string; subject?: string; count?: number; nonce: number } | null;
  onConsumeSeed?: () => void;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({ initialSeed, onConsumeSeed }) => {
  const { lang, t, user, profile, showToast } = useApp();
  const studentCtx = useMemo(() => buildStudentContext(profile), [profile]);
  const voice = useExpressiveVoice(lang);
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deckMeta, setDeckMeta] = useState<Record<string, DeckMeta>>(loadDeckMeta);
  const [renamingDeck, setRenamingDeck] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteDeck, setConfirmDeleteDeck] = useState(false);

  // Subject filtering & practice state
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('none');
  const [practiceQueue, setPracticeQueue] = useState<FlashcardItem[]>([]);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  // Composer state
  const [composerTab, setComposerTab] = useState<ComposerTab>('manual');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [subject, setSubject] = useState<string>(AUTO_SUBJECT_VALUE);
  const [customSubject, setCustomSubject] = useState('');
  const [savingCard, setSavingCard] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);

  // AI Generator state
  const [aiTopic, setAiTopic] = useState('');
  const [aiSubject, setAiSubject] = useState<string>(AUTO_SUBJECT_VALUE);
  const [aiCount, setAiCount] = useState(12);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPreview, setAiPreview] = useState<{ front: string; back: string; subject: string }[]>([]);

  // Large PDF Generator state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfSubject, setPdfSubject] = useState<string>(AUTO_SUBJECT_VALUE);
  const [pdfCount, setPdfCount] = useState(25);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Batch auto-categorize state
  const [categorizing, setCategorizing] = useState(false);

  useEffect(() => {
    if (!initialSeed) return;
    setComposerTab('ai');
    if (initialSeed.topic) setAiTopic(initialSeed.topic);
    if (initialSeed.subject && !isUncategorizedSubject(initialSeed.subject)) {
      const normalized = normalizeSubjectLabel(initialSeed.subject);
      setAiSubject(normalized);
      setSelectedSubject(normalized);
    }
    if (typeof initialSeed.count === 'number' && Number.isFinite(initialSeed.count)) {
      setAiCount(Math.max(1, Math.min(50, Math.round(initialSeed.count))));
    }
    onConsumeSeed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSeed?.nonce]);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(query(collection(db, 'flashcards'), where('ownerId', '==', uid), limit(250)));
        setCards(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FlashcardItem, 'id'>) })));
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'flashcards', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [uid, lang, showToast]);

  // Aggregate subject decks dynamically with optional custom deck names
  const subjectDecks = useMemo<DeckStats[]>(() => {
    const map = new Map<string, DeckStats>();
    for (const c of cards) {
      const key = normalizeSubjectLabel(c.subject);
      const custom = deckMeta[key]?.customTitle;
      const existing = map.get(key) || {
        key,
        label: custom || getDisplaySubject(key, lang),
        total: 0,
        due: 0,
        mastered: 0,
      };
      existing.total += 1;
      if (isDueForReview(c.nextReviewAt)) existing.due += 1;
      if (c.repetitions >= 2 && c.intervalDays >= 6) existing.mastered += 1;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.due - a.due || b.total - a.total || a.label.localeCompare(b.label));
  }, [cards, deckMeta, lang]);

  const uncategorizedCount = useMemo(
    () => cards.filter((c) => isUncategorizedSubject(c.subject)).length,
    [cards]
  );

  const filteredCards = useMemo(() => {
    if (selectedSubject === 'all') return cards;
    return cards.filter((c) => normalizeSubjectLabel(c.subject) === selectedSubject);
  }, [cards, selectedSubject]);

  const filteredDueQueue = useMemo(
    () => filteredCards.filter((c) => isDueForReview(c.nextReviewAt)),
    [filteredCards]
  );

  const allDueCount = useMemo(
    () => cards.filter((c) => isDueForReview(c.nextReviewAt)).length,
    [cards]
  );

  const activeCard =
    practiceMode === 'due'
      ? filteredDueQueue[0]
      : practiceMode === 'free'
      ? practiceQueue[practiceIdx]
      : undefined;

  const exitPractice = () => {
    voice.stopSpeaking();
    setPracticeMode('none');
    setPracticeQueue([]);
    setPracticeIdx(0);
    setRevealed(false);
  };

  const startDueReview = (subjectKey = selectedSubject) => {
    setSelectedSubject(subjectKey);
    const pool = subjectKey === 'all'
      ? cards.filter((c) => isDueForReview(c.nextReviewAt))
      : cards.filter((c) => normalizeSubjectLabel(c.subject) === subjectKey && isDueForReview(c.nextReviewAt));
    if (pool.length === 0) {
      showToast(
        lang === 'bn' ? 'এই বিষয়ে এখনো কোনো রিভিশন বাকি নেই। ফ্রি প্র্যাকটিস শুরু করুন!' : 'No due cards in this subject. Try Free Practice!',
        'info'
      );
      return;
    }
    setRevealed(false);
    setPracticeMode('due');
  };

  const startFreePractice = (subjectKey = selectedSubject, shuffle = true) => {
    setSelectedSubject(subjectKey);
    const pool = subjectKey === 'all'
      ? [...cards]
      : cards.filter((c) => normalizeSubjectLabel(c.subject) === subjectKey);
    if (pool.length === 0) return;
    if (shuffle) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    setPracticeQueue(pool);
    setPracticeIdx(0);
    setRevealed(false);
    setPracticeMode('free');
  };

  const resolveSubjectForNewCard = async (cardFront: string, cardBack: string): Promise<string> => {
    if (subject === '__custom__') {
      return normalizeSubjectLabel(customSubject || detectSubjectLocally(`${cardFront} ${cardBack}`));
    }
    if (subject !== AUTO_SUBJECT_VALUE) {
      return normalizeSubjectLabel(subject);
    }
    const localGuess = detectSubjectLocally(`${cardFront} ${cardBack}`);
    try {
      const res = await api.categorizeFlashcards({
        cards: [{ id: 'new-1', front: cardFront.slice(0, 350), back: cardBack.slice(0, 350) }],
        language: lang,
      });
      const aiPick = res.categories[0]?.subject;
      if (aiPick && aiPick !== 'General') return normalizeSubjectLabel(aiPick);
    } catch {
      // Gracefully fall back to fast offline keyword classifier
    }
    return localGuess;
  };

  const createCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (!front.trim() || !back.trim()) return;
    setSavingCard(true);
    try {
      const resolvedSubject = await resolveSubjectForNewCard(front.trim(), back.trim());
      const now = new Date().toISOString();
      const payload = {
        ownerId: uid,
        subject: resolvedSubject.slice(0, 100) || 'General',
        front: front.trim().slice(0, 1000),
        back: back.trim().slice(0, 3000),
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        nextReviewAt: now,
        createdAt: now,
        updatedAt: now,
      };
      const ref = await addDoc(collection(db, 'flashcards'), payload);
      setCards((prev) => [{ id: ref.id, ...payload }, ...prev]);
      setFront('');
      setBack('');
      showToast(
        lang === 'bn'
          ? `কার্ড "${getDisplaySubject(resolvedSubject, lang)}" বিভাগে যুক্ত হয়েছে।`
          : `Card added to ${getDisplaySubject(resolvedSubject, lang)}.`,
        'success'
      );
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'flashcards', lang), 'error');
    } finally {
      setSavingCard(false);
    }
  };

  const handleGenerateAI = async () => {
    if (!aiTopic.trim()) return;
    setAiBusy(true);
    try {
      const res = await api.generateFlashcards({
        topic: aiTopic.trim(),
        subject: aiSubject === AUTO_SUBJECT_VALUE ? 'auto' : aiSubject,
        count: aiCount,
        language: lang,
      });
      const enriched = res.cards.map((c) => {
        const picked = c.subject && !isUncategorizedSubject(c.subject)
          ? normalizeSubjectLabel(c.subject)
          : detectSubjectLocally(`${aiTopic} ${c.front} ${c.back}`);
        return { front: c.front, back: c.back, subject: picked };
      });
      setAiPreview(enriched);
      showToast(
        lang === 'bn'
          ? `${formatNum(enriched.length, lang)}টি ফ্ল্যাশকার্ড তৈরি ও অটো-ক্যাটাগরাইজ হয়েছে।`
          : `Generated & categorized ${enriched.length} flashcards.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Flashcard generation failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateFromPdf = async () => {
    if (!pdfFile) return;
    setPdfBusy(true);
    setPdfStatus(lang === 'bn' ? 'PDF পড়া হচ্ছে...' : 'Reading PDF pages...');
    try {
      const extracted = await extractTextFromPdf(
        pdfFile,
        (cur, tot) => {
          setPdfStatus(
            lang === 'bn'
              ? `পৃষ্ঠা বিশ্লেষণ হচ্ছে: ${formatNum(cur, lang)} / ${formatNum(tot, lang)}`
              : `Extracting page ${cur} / ${tot}`
          );
        },
        200
      );

      let payload: Parameters<typeof api.generateFlashcardsFromPdf>[0];
      if (!extracted.isScannedLikely && extracted.text.length >= 60) {
        setPdfStatus(
          lang === 'bn'
            ? `AI ${formatNum(pdfCount, lang)}টি গুরুত্বপূর্ণ ফ্ল্যাশকার্ড বানাচ্ছে...`
            : `AI is crafting ${pdfCount} high-yield flashcards...`
        );
        payload = {
          extractedText: extracted.text,
          fileName: pdfFile.name,
          subject: pdfSubject === AUTO_SUBJECT_VALUE ? '__auto__' : pdfSubject,
          count: pdfCount,
          language: lang,
          classLevel: studentCtx.classLevel,
          group: studentCtx.group,
          board: studentCtx.board,
        };
      } else {
        if (pdfFile.size > 9.5 * 1024 * 1024) {
          throw new Error(
            lang === 'bn'
              ? 'স্ক্যান করা PDF ফাইলটি ৯.৫MB এর ছোট হতে হবে। টেক্সট-ভিত্তিক PDF হলে যেকোনো সাইজ চলবে।'
              : 'Scanned image-only PDFs must be under 9.5 MB. Text-based PDFs work at any size.'
          );
        }
        setPdfStatus(
          lang === 'bn'
            ? `স্ক্যানড PDF AI দিয়ে পড়া হচ্ছে...`
            : `Analyzing scanned PDF with AI...`
        );
        const base64 = await fileToBase64(pdfFile);
        payload = {
          pdfBase64: base64,
          fileName: pdfFile.name,
          subject: pdfSubject === AUTO_SUBJECT_VALUE ? '__auto__' : pdfSubject,
          count: pdfCount,
          language: lang,
          classLevel: studentCtx.classLevel,
          group: studentCtx.group,
          board: studentCtx.board,
        };
      }

      const res = await api.generateFlashcardsFromPdf(payload);
      const enriched = res.cards.map((c) => ({
        front: c.front,
        back: c.back,
        subject: normalizeSubjectLabel(c.subject || res.detectedSubject || detectSubjectLocally(`${pdfFile.name} ${c.front}`)),
      }));
      setAiPreview(enriched);
      setPdfStatus(null);
      showToast(
        lang === 'bn'
          ? `PDF থেকে ${formatNum(enriched.length, lang)}টি ফ্ল্যাশকার্ড তৈরি হয়েছে! নিচে থেকে সংরক্ষণ করুন।`
          : `Created ${enriched.length} flashcards from PDF! Click Save All below.`,
        'success'
      );
    } catch (err) {
      setPdfStatus(null);
      showToast(err instanceof Error ? err.message : 'PDF processing failed.', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  // Upgraded reliable batched deck saver (chunks of 5 parallel writes + progress bar + strict schema)
  const saveAIPreview = async () => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (aiPreview.length === 0) return;
    setSavingCard(true);
    setSaveProgress({ done: 0, total: aiPreview.length });

    const now = new Date().toISOString();
    const created: FlashcardItem[] = [];
    const failed: typeof aiPreview = [];
    const chunkSize = 5;

    try {
      for (let i = 0; i < aiPreview.length; i += chunkSize) {
        const chunk = aiPreview.slice(i, i + chunkSize);
        const results = await Promise.allSettled(
          chunk.map(async (item) => {
            const payload = {
              ownerId: uid,
              subject: normalizeSubjectLabel(item.subject).slice(0, 100) || 'General',
              front: item.front.trim().slice(0, 1000) || 'Study Card',
              back: item.back.trim().slice(0, 3000) || 'Review notes',
              easeFactor: 2.5,
              intervalDays: 0,
              repetitions: 0,
              nextReviewAt: now,
              createdAt: now,
              updatedAt: now,
            };
            const ref = await addDoc(collection(db, 'flashcards'), payload);
            return { id: ref.id, ...payload } as FlashcardItem;
          })
        );
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') created.push(r.value);
          else failed.push(chunk[idx]);
        });
        setSaveProgress({ done: Math.min(aiPreview.length, i + chunk.length), total: aiPreview.length });
      }

      if (created.length > 0) {
        setCards((prev) => [...created, ...prev]);
      }
      setAiPreview(failed);
      if (failed.length === 0) {
        setAiTopic('');
        setPdfFile(null);
        showToast(
          lang === 'bn'
            ? `${formatNum(created.length, lang)}টি কার্ড ডেকের মধ্যে নিরাপদে সংরক্ষিত হয়েছে!`
            : `Saved ${created.length} cards safely to your decks!`,
          'success'
        );
      } else {
        showToast(
          lang === 'bn'
            ? `${formatNum(created.length, lang)}টি সেভ হয়েছে, ${formatNum(failed.length, lang)}টি বাকি — আবার Save All চাপুন।`
            : `Saved ${created.length} cards; ${failed.length} failed — click Save All to retry.`,
          'info'
        );
      }
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'flashcards', lang), 'error');
    } finally {
      setSavingCard(false);
      setSaveProgress(null);
    }
  };

  const exportDeck = (format: 'json' | 'csv') => {
    const pool = filteredCards;
    if (pool.length === 0) return;
    const deckName = (selectedSubject === 'all' ? 'all-decks' : selectedSubject).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let content = '';
    let mime = 'application/json;charset=utf-8';
    if (format === 'json') {
      content = JSON.stringify(
        pool.map((c) => ({ subject: c.subject, front: c.front, back: c.back, intervalDays: c.intervalDays, repetitions: c.repetitions })),
        null,
        2
      );
    } else {
      mime = 'text/csv;charset=utf-8';
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      content = ['Subject,Front,Back', ...pool.map((c) => `${esc(c.subject)},${esc(c.front)},${esc(c.back)}`)].join('\n');
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bongo-pathshala-${deckName}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'bn' ? `ডেক ${format.toUpperCase()} ফাইল ডাউনলোড হয়েছে।` : `Exported deck as ${format.toUpperCase()}.`, 'success');
  };

  const startRenameActiveDeck = () => {
    if (selectedSubject === 'all') return;
    setRenameDraft(deckMeta[selectedSubject]?.customTitle || getDisplaySubject(selectedSubject, lang));
    setRenamingDeck(true);
    setConfirmDeleteDeck(false);
  };

  const commitRenameActiveDeck = () => {
    if (selectedSubject === 'all' || !renameDraft.trim()) {
      setRenamingDeck(false);
      return;
    }
    const updated = {
      ...deckMeta,
      [selectedSubject]: { customTitle: renameDraft.trim().slice(0, 60), updatedAt: new Date().toISOString() },
    };
    setDeckMeta(updated);
    saveDeckMeta(updated);
    setRenamingDeck(false);
    showToast(lang === 'bn' ? 'ডেকের নাম আপডেট হয়েছে।' : 'Deck name updated.', 'success');
  };

  const deleteActiveDeck = async () => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (selectedSubject === 'all' || filteredCards.length === 0) return;
    setConfirmDeleteDeck(false);
    setSavingCard(true);
    try {
      const targets = [...filteredCards];
      for (let i = 0; i < targets.length; i += 5) {
        await Promise.allSettled(targets.slice(i, i + 5).map((c) => deleteDoc(doc(db, 'flashcards', c.id))));
      }
      const removedIds = new Set(targets.map((c) => c.id));
      setCards((prev) => prev.filter((c) => !removedIds.has(c.id)));
      setSelectedSubject('all');
      showToast(lang === 'bn' ? 'ডেক মুছে ফেলা হয়েছে।' : 'Deck deleted.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, 'flashcards', lang), 'error');
    } finally {
      setSavingCard(false);
    }
  };

  const autoCategorizeExisting = async (onlyUncategorized: boolean) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    const targetCards = onlyUncategorized
      ? cards.filter((c) => isUncategorizedSubject(c.subject))
      : cards;
    if (targetCards.length === 0) {
      showToast(
        lang === 'bn' ? 'সব কার্ড ইতিমধ্যেই বিষয়ভিত্তিক সাজানো আছে।' : 'All cards are already categorized.',
        'info'
      );
      return;
    }

    setCategorizing(true);
    try {
      const updatedMap = new Map<string, string>();
      const batchSize = 40;
      for (let i = 0; i < targetCards.length; i += batchSize) {
        const batch = targetCards.slice(i, i + batchSize);
        try {
          const res = await api.categorizeFlashcards({
            cards: batch.map((c) => ({
              id: c.id,
              front: c.front.slice(0, 300),
              back: c.back.slice(0, 260),
            })),
            language: lang,
          });
          for (const item of res.categories) {
            if (item.subject) updatedMap.set(item.id, normalizeSubjectLabel(item.subject));
          }
        } catch {
          for (const c of batch) {
            const guess = detectSubjectLocally(`${c.front} ${c.back}`);
            if (guess !== 'General') updatedMap.set(c.id, guess);
          }
        }
      }

      const now = new Date().toISOString();
      let changedCount = 0;
      for (const c of targetCards) {
        const nextSubject = updatedMap.get(c.id) || detectSubjectLocally(`${c.front} ${c.back}`);
        if (nextSubject && nextSubject !== c.subject) {
          await updateDoc(doc(db, 'flashcards', c.id), {
            subject: nextSubject.slice(0, 100),
            updatedAt: now,
          });
          updatedMap.set(c.id, nextSubject);
          changedCount += 1;
        }
      }

      setCards((prev) =>
        prev.map((c) => {
          const next = updatedMap.get(c.id);
          return next && next !== c.subject ? { ...c, subject: next, updatedAt: now } : c;
        })
      );

      showToast(
        changedCount > 0
          ? lang === 'bn'
            ? `${formatNum(changedCount, lang)}টি কার্ড এআই দিয়ে বিষয়ভিত্তিক সাজানো হয়েছে!`
            : `Auto-categorized ${changedCount} cards into subjects!`
          : lang === 'bn'
          ? 'সব কার্ডের বিষয় ইতিমধ্যেই সঠিক আছে।'
          : 'All cards already match their best subject.',
        'success'
      );
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, 'flashcards', lang), 'error');
    } finally {
      setCategorizing(false);
    }
  };

  const updateCardSubject = async (card: FlashcardItem, nextRaw: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    const nextSubject = normalizeSubjectLabel(nextRaw);
    if (nextSubject === card.subject) return;
    const updatedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'flashcards', card.id), { subject: nextSubject, updatedAt });
      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, subject: nextSubject, updatedAt } : c)));
      showToast(
        lang === 'bn'
          ? `বিষয় পরিবর্তন হয়েছে: ${getDisplaySubject(nextSubject, lang)}`
          : `Moved to ${getDisplaySubject(nextSubject, lang)}`,
        'success'
      );
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `flashcards/${card.id}`, lang), 'error');
    }
  };

  const gradeCard = async (card: FlashcardItem, quality: 1 | 3 | 5) => {
    voice.stopSpeaking();
    const next = calculateNextReview(card, quality);
    const updatedAt = new Date().toISOString();
    try {
      if (uid && user?.emailVerified) {
        await updateDoc(doc(db, 'flashcards', card.id), { ...next, updatedAt });
      }
      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, ...next, updatedAt } : c)));
      setRevealed(false);
      if (practiceMode === 'free') {
        if (practiceIdx + 1 < practiceQueue.length) {
          setPracticeIdx((i) => i + 1);
        } else {
          showToast(
            lang === 'bn' ? 'দারুণ! এই বিষয়ের সব কার্ড অনুশীলন সম্পন্ন হয়েছে।' : 'Great job! Completed all cards in this deck.',
            'success'
          );
          exitPractice();
        }
      }
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `flashcards/${card.id}`, lang), 'error');
    }
  };

  const removeCard = async (id: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'flashcards', id));
      setCards((prev) => prev.filter((c) => c.id !== id));
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `flashcards/${id}`, lang), 'error');
    }
  };

  const activeDeckLabel =
    selectedSubject === 'all'
      ? lang === 'bn'
        ? 'সব বিষয়'
        : 'All Subjects'
      : deckMeta[selectedSubject]?.customTitle || getDisplaySubject(selectedSubject, lang);

  return (
    <div className="space-y-6 animate-page-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            {lang === 'bn' ? 'ফ্ল্যাশকার্ড ও স্পেসড রিপিটিশন' : 'Flashcards & Spaced Repetition'}
          </h1>
          <p className="text-xs text-muted mt-1 tabular-nums">
            SM-2 · {formatNum(allDueCount, lang)} {lang === 'bn' ? 'টি রিভিশন বাকি' : 'due'} ·{' '}
            {formatNum(cards.length, lang)} {lang === 'bn' ? 'টি মোট কার্ড' : 'total'} ·{' '}
            {formatNum(subjectDecks.length, lang)} {lang === 'bn' ? 'টি ডেক' : 'decks'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {practiceMode !== 'none' ? (
            <button
              type="button"
              onClick={exitPractice}
              className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'তালিকায় ফিরুন' : 'Exit Practice'}</span>
            </button>
          ) : (
            <>
              {cards.length > 0 && (
                <button
                  type="button"
                  disabled={categorizing}
                  onClick={() => void autoCategorizeExisting(uncategorizedCount > 0)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${categorizing ? 'animate-pulse' : ''}`} />
                  <span>
                    {categorizing
                      ? lang === 'bn'
                        ? 'সাজানো হচ্ছে...'
                        : 'Categorizing...'
                      : uncategorizedCount > 0
                      ? lang === 'bn'
                        ? `অটো-ক্যাটাগরি (${formatNum(uncategorizedCount, lang)})`
                        : `Auto-Categorize (${uncategorizedCount})`
                      : lang === 'bn'
                      ? 'এআই রি-ক্যাটাগরি'
                      : 'AI Re-Categorize'}
                  </span>
                </button>
              )}
              {filteredDueQueue.length > 0 && (
                <button
                  type="button"
                  onClick={() => startDueReview(selectedSubject)}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? `রিভিশন (${formatNum(filteredDueQueue.length, lang)})`
                      : `Review Due (${filteredDueQueue.length})`}
                  </span>
                </button>
              )}
              {filteredCards.length > 0 && (
                <button
                  type="button"
                  onClick={() => startFreePractice(selectedSubject, true)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্র্যাকটিস করুন' : 'Practice Deck'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* ACTIVE PRACTICE / REVIEW STAGE */}
      {practiceMode !== 'none' && activeCard ? (
        <div className="max-w-2xl mx-auto app-surface rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
            <div className="flex items-center gap-2 min-w-0">
              <span className="app-surface-alt px-2.5 py-1 rounded-lg text-[11px] font-bold text-primary truncate">
                {getDisplaySubject(activeCard.subject, lang)}
              </span>
              <span className="text-xs text-muted tabular-nums">
                {practiceMode === 'due'
                  ? `${formatNum(filteredDueQueue.length, lang)} ${lang === 'bn' ? 'টি বাকি' : 'remaining'}`
                  : `${formatNum(practiceIdx + 1, lang)} / ${formatNum(practiceQueue.length, lang)}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={voice.prefs.voiceId}
                onChange={(e) => voice.updatePrefs({ voiceId: e.target.value as HumanVoiceId })}
                className="app-surface-alt border app-border rounded-lg px-2 py-1 text-[11px] font-semibold text-primary focus:outline-none"
                aria-label="Select voice"
              >
                {VOICE_PERSONAS.map((v) => (
                  <option key={v.id} value={v.id}>{v.id}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void voice.speak(revealed ? `${activeCard.front}. ${activeCard.back}` : activeCard.front, { key: `fc-${activeCard.id}` })}
                className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                {voice.activeKey === `fc-${activeCard.id}` && (voice.isSpeaking || voice.isSynthesizing) ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Volume2 className="w-3 h-3" />
                )}
                <span>{lang === 'bn' ? 'শুনুন' : 'Listen'}</span>
              </button>
            </div>
          </div>

          <div className="py-2 sm:py-4 text-left sm:text-center">
            <MathText text={activeCard.front} className="text-lg sm:text-xl font-bold text-primary" />
          </div>

          {revealed ? (
            <div className="space-y-5">
              <div className="app-surface-alt rounded-2xl p-5 text-left text-sm sm:text-[15px] text-primary">
                <MathText text={activeCard.back} />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => void gradeCard(activeCard, 1)}
                  className="btn-secondary py-2.5 px-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ color: 'var(--status-err)' }}
                >
                  {lang === 'bn' ? 'আবার পড়তে হবে' : 'Needs Revision'}
                </button>
                <button
                  type="button"
                  onClick={() => void gradeCard(activeCard, 3)}
                  className="btn-secondary py-2.5 px-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {lang === 'bn' ? 'মোটামুটি' : 'Hard'}
                </button>
                <button
                  type="button"
                  onClick={() => void gradeCard(activeCard, 5)}
                  className="btn-primary py-2.5 px-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {lang === 'bn' ? 'ভালোভাবে জানা' : 'Known'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>{lang === 'bn' ? 'উত্তর দেখুন' : 'Reveal Answer'}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* SUBJECT-WISE DECK SELECTOR */}
          {cards.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-primary inline-flex items-center gap-2">
                  <Layers className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <span>{lang === 'bn' ? 'বিষয়ভিত্তিক ডেকসমূহ' : 'Subject Decks'}</span>
                </h2>
                <span className="text-[11px] text-muted">
                  {lang === 'bn' ? 'যেকোনো বিষয়ে ক্লিক করে প্র্যাকটিস ও সংরক্ষণ করুন' : 'Tap any deck to practice or export'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedSubject('all')}
                  className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer ${
                    selectedSubject === 'all' ? 'btn-primary' : 'app-surface hover:opacity-95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <BookOpen className="w-4 h-4 shrink-0 opacity-85" />
                    <span className="text-[11px] font-bold tabular-nums opacity-80">
                      {formatNum(allDueCount, lang)} {lang === 'bn' ? 'বাকি' : 'due'}
                    </span>
                  </div>
                  <p className="text-sm font-bold mt-2 truncate">{lang === 'bn' ? 'সব বিষয়' : 'All Subjects'}</p>
                  <p className="text-[11px] tabular-nums opacity-75 mt-0.5">
                    {formatNum(cards.length, lang)} {lang === 'bn' ? 'টি কার্ড' : 'cards'}
                  </p>
                </button>

                {subjectDecks.map((deck) => {
                  const active = selectedSubject === deck.key;
                  const masteryPct = deck.total > 0 ? Math.round((deck.mastered / deck.total) * 100) : 0;
                  return (
                    <button
                      key={deck.key}
                      type="button"
                      onClick={() => setSelectedSubject(deck.key)}
                      className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer ${
                        active ? 'btn-primary' : 'app-surface hover:opacity-95'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tabular-nums opacity-80">
                          {formatNum(deck.total, lang)} {lang === 'bn' ? 'টি' : 'cards'}
                        </span>
                        <span
                          className="text-[11px] font-bold tabular-nums"
                          style={!active && deck.due > 0 ? { color: 'var(--status-warn)' } : { opacity: 0.8 }}
                        >
                          {formatNum(deck.due, lang)} {lang === 'bn' ? 'বাকি' : 'due'}
                        </span>
                      </div>
                      <p className="text-sm font-bold mt-2 truncate">{deck.label}</p>
                      <div className="mt-2 h-1 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/15">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${masteryPct}%`,
                            background: active ? 'currentColor' : 'var(--accent)',
                            opacity: active ? 0.8 : 1,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* MAIN WORKSPACE */}
          <div className="grid lg:grid-cols-12 gap-6">
            {/* LEFT: Manual / AI / Large PDF Generator */}
            <div className="lg:col-span-5 app-surface rounded-2xl p-5 sm:p-6 space-y-4 h-fit">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl app-surface-alt">
                <button
                  type="button"
                  onClick={() => setComposerTab('manual')}
                  className={`py-2 rounded-lg text-[11px] sm:text-xs font-semibold cursor-pointer transition-all ${
                    composerTab === 'manual' ? 'app-surface text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  {lang === 'bn' ? 'নতুন কার্ড' : 'Manual'}
                </button>
                <button
                  type="button"
                  onClick={() => setComposerTab('ai')}
                  className={`py-2 rounded-lg text-[11px] sm:text-xs font-semibold cursor-pointer transition-all inline-flex items-center justify-center gap-1 ${
                    composerTab === 'ai' ? 'app-surface text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'এআই' : 'AI'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setComposerTab('pdf')}
                  className={`py-2 rounded-lg text-[11px] sm:text-xs font-semibold cursor-pointer transition-all inline-flex items-center justify-center gap-1 ${
                    composerTab === 'pdf' ? 'app-surface text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>

              {composerTab === 'manual' && (
                <form onSubmit={(e) => void createCard(e)} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted">
                      {lang === 'bn' ? 'বিষয় (এআই স্বয়ংক্রিয় নির্বাচন সমর্থিত)' : 'Subject (Auto AI Category supported)'}
                    </label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                    >
                      <option value={AUTO_SUBJECT_VALUE}>
                        {lang === 'bn' ? 'স্বয়ংক্রিয় এআই বিভাগ (Auto Detect)' : 'Auto AI Category'}
                      </option>
                      {CANONICAL_SUBJECT_NAMES.map((name) => (
                        <option key={name} value={name}>
                          {getDisplaySubject(name, lang)}
                        </option>
                      ))}
                      <option value="__custom__">{lang === 'bn' ? 'কাস্টম বিষয় লিখুন...' : 'Custom subject...'}</option>
                    </select>
                    {subject === '__custom__' && (
                      <input
                        type="text"
                        value={customSubject}
                        onChange={(e) => setCustomSubject(e.target.value)}
                        placeholder={lang === 'bn' ? 'যেমন: উচ্চতর গণিত' : 'e.g. Organic Chemistry'}
                        className="app-input w-full px-3.5 py-2 rounded-xl text-sm"
                      />
                    )}
                  </div>

                  <textarea
                    required
                    rows={3}
                    value={front}
                    onChange={(e) => setFront(e.target.value)}
                    placeholder={lang === 'bn' ? 'প্রশ্ন বা টার্ম (**bold**, $v = u + at$)' : 'Question / Term (**bold**, `code`, $math$)'}
                    className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                  <textarea
                    required
                    rows={3}
                    value={back}
                    onChange={(e) => setBack(e.target.value)}
                    placeholder={lang === 'bn' ? 'উত্তর বা ব্যাখ্যা (পিছনে)' : 'Answer / Explanation (Back)'}
                    className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingCard}
                    className="btn-primary w-full py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{savingCard ? (lang === 'bn' ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : lang === 'bn' ? 'কার্ড যোগ করুন' : 'Add Card'}</span>
                  </button>
                </form>
              )}

              {composerTab === 'ai' && (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-muted">{lang === 'bn' ? 'টার্গেট বিষয়' : 'Target Subject'}</label>
                      <button
                        type="button"
                        onClick={() => void voice.startListening((tx) => setAiTopic((p) => (p ? `${p} ${tx}` : tx)))}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          voice.isListening ? 'bg-rose-500 text-white animate-pulse' : 'app-surface-alt text-secondary hover:text-primary'
                        }`}
                      >
                        {voice.isListening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                        <span>{voice.isListening ? (lang === 'bn' ? 'শুনছি...' : 'Listening...') : lang === 'bn' ? 'ভয়েসে বলুন' : 'Voice'}</span>
                      </button>
                    </div>
                    <select
                      value={aiSubject}
                      onChange={(e) => setAiSubject(e.target.value)}
                      className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                    >
                      <option value={AUTO_SUBJECT_VALUE}>{lang === 'bn' ? 'স্বয়ংক্রিয় এআই বিভাগ (Auto Detect)' : 'Auto AI Category (Per Card)'}</option>
                      {CANONICAL_SUBJECT_NAMES.filter((n) => n !== 'General').map((name) => (
                        <option key={name} value={name}>{getDisplaySubject(name, lang)}</option>
                      ))}
                    </select>
                  </div>

                  <textarea
                    rows={3}
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'অধ্যায়, নোট লিখুন বা ভয়েসে বলুন — সর্বোচ্চ ৫০টি কার্ড তৈরি হবে...'
                        : 'Type, paste notes, or speak — generate up to 50 flashcards...'
                    }
                    className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={aiCount}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) setAiCount(Math.min(50, Math.max(1, Math.floor(v))));
                      }}
                      className="app-input w-20 px-2.5 py-2 rounded-xl text-xs font-bold tabular-nums text-center"
                    />
                    {[5, 10, 20, 30, 50].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAiCount(preset)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold tabular-nums cursor-pointer ${
                          aiCount === preset ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!aiTopic.trim() || aiBusy}
                    onClick={() => void handleGenerateAI()}
                    className="btn-primary w-full py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{aiBusy ? (lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Generating...') : lang === 'bn' ? 'এআই ফ্ল্যাশকার্ড তৈরি করুন' : 'Generate Flashcards'}</span>
                  </button>
                </div>
              )}

              {composerTab === 'pdf' && (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted">{lang === 'bn' ? 'বিষয় / ডেক' : 'Subject / Deck'}</label>
                    <select
                      value={pdfSubject}
                      onChange={(e) => setPdfSubject(e.target.value)}
                      className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                    >
                      <option value={AUTO_SUBJECT_VALUE}>{lang === 'bn' ? 'স্বয়ংক্রিয় এআই বিভাগ (Auto Detect)' : 'Auto AI Category'}</option>
                      {CANONICAL_SUBJECT_NAMES.filter((n) => n !== 'General').map((name) => (
                        <option key={name} value={name}>{getDisplaySubject(name, lang)}</option>
                      ))}
                    </select>
                  </div>

                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setPdfFile(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="w-full rounded-2xl border-2 border-dashed app-border app-surface-alt px-4 py-5 text-center space-y-1.5 cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    <FileUp className="w-6 h-6 mx-auto" style={{ color: 'var(--accent)' }} />
                    <p className="text-xs font-bold text-primary truncate">
                      {pdfFile ? pdfFile.name : lang === 'bn' ? 'বড় PDF ফাইল নির্বাচন করুন' : 'Choose a large PDF file'}
                    </p>
                    <p className="text-[11px] text-muted">
                      {pdfFile
                        ? `${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB`
                        : lang === 'bn'
                        ? 'বই, অধ্যায় বা লেকচার শীট (সর্বোচ্চ ৫০টি কার্ড)'
                        : 'Textbooks, chapters, lecture sheets (up to 50 cards)'}
                    </p>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-muted">{lang === 'bn' ? 'কার্ড সংখ্যা:' : 'Cards:'}</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={pdfCount}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) setPdfCount(Math.min(50, Math.max(1, Math.floor(v))));
                      }}
                      className="app-input w-16 px-2 py-1.5 rounded-xl text-xs font-bold tabular-nums text-center"
                    />
                    {[10, 20, 30, 50].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPdfCount(preset)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums cursor-pointer ${
                          pdfCount === preset ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {pdfStatus && (
                    <div className="app-surface-alt rounded-xl px-3 py-2 text-xs text-secondary flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>{pdfStatus}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!pdfFile || pdfBusy}
                    onClick={() => void handleGenerateFromPdf()}
                    className="btn-primary w-full py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {pdfBusy
                        ? lang === 'bn'
                          ? 'PDF থেকে তৈরি হচ্ছে...'
                          : 'Generating from PDF...'
                        : lang === 'bn'
                        ? `PDF থেকে ${formatNum(pdfCount, lang)}টি কার্ড বানান`
                        : `Generate ${pdfCount} Cards from PDF`}
                    </span>
                  </button>
                </div>
              )}

              {/* Shared AI / PDF Preview & Batched Save */}
              {aiPreview.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t app-border max-h-80 overflow-y-auto pr-1">
                  <div className="flex items-center justify-between gap-2 sticky top-0 app-surface py-1 z-10">
                    <span className="text-[11px] font-bold text-secondary tabular-nums">
                      {formatNum(aiPreview.length, lang)} {lang === 'bn' ? 'টি প্রিভিউ' : 'preview cards'}
                    </span>
                    <button
                      type="button"
                      disabled={savingCard}
                      onClick={() => void saveAIPreview()}
                      className="btn-primary px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                    >
                      {savingCard && saveProgress
                        ? `${saveProgress.done}/${saveProgress.total}`
                        : lang === 'bn'
                        ? 'সব ডেকে সংরক্ষণ করুন'
                        : 'Save All to Deck'}
                    </button>
                  </div>
                  {aiPreview.map((item, idx) => (
                    <div key={idx} className="app-surface-alt rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-block text-[10px] font-bold text-muted uppercase tracking-wide">
                          {getDisplaySubject(item.subject, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void voice.speak(`${item.front}. ${item.back}`, { key: `pv-${idx}` })}
                          className="p-1 text-muted hover:text-primary cursor-pointer"
                          aria-label="Listen preview card"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <MathText text={item.front} compact className="text-xs font-semibold text-primary" />
                      <MathText text={item.back} compact className="text-[11.5px] text-secondary" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT: Filtered Subject Card List + Deck Actions */}
            <div className="lg:col-span-7 app-surface rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b app-border flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-primary">{activeDeckLabel}</p>
                  <p className="text-[11px] text-muted tabular-nums">
                    {formatNum(filteredCards.length, lang)} {lang === 'bn' ? 'টি কার্ড' : 'cards'} ·{' '}
                    {formatNum(filteredDueQueue.length, lang)} {lang === 'bn' ? 'টি বাকি' : 'due'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {filteredCards.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => exportDeck('json')}
                        className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                        title="Export JSON"
                      >
                        <Download className="w-3 h-3" />
                        <span>JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportDeck('csv')}
                        className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                        title="Export CSV"
                      >
                        <Download className="w-3 h-3" />
                        <span>CSV</span>
                      </button>
                    </>
                  )}
                  {selectedSubject !== 'all' && (
                    <>
                      {renamingDeck ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRenameActiveDeck();
                              if (e.key === 'Escape') setRenamingDeck(false);
                            }}
                            className="app-input px-2 py-1 rounded-lg text-[11px] w-28"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={commitRenameActiveDeck}
                            className="btn-primary px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            {lang === 'bn' ? 'সেভ' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingDeck(false)}
                            className="btn-secondary px-2 py-1 rounded-lg text-[11px] cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={startRenameActiveDeck}
                          className="btn-secondary px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          {lang === 'bn' ? 'নাম বদল' : 'Rename'}
                        </button>
                      )}
                      {filteredCards.length > 0 && !confirmDeleteDeck && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDeck(true)}
                          className="btn-secondary px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-red-500 cursor-pointer"
                          title={lang === 'bn' ? 'ডেক মুছুন' : 'Delete deck'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {confirmDeleteDeck && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void deleteActiveDeck()}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-red-500 text-white cursor-pointer"
                          >
                            {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDeck(false)}
                            className="btn-secondary px-2 py-1.5 rounded-lg text-[11px] cursor-pointer"
                          >
                            {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                          </button>
                        </div>
                      )}
                      {filteredCards.length > 0 && (
                        <button
                          type="button"
                          onClick={() => startFreePractice(selectedSubject, true)}
                          className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'প্র্যাকটিস' : 'Practice'}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="divide-y app-border">
                {loading ? (
                  <div className="p-6 space-y-3">
                    <div className="h-14 rounded-xl skeleton" />
                    <div className="h-14 rounded-xl skeleton" />
                  </div>
                ) : filteredCards.length === 0 ? (
                  <p className="p-8 text-center text-sm text-muted">
                    {cards.length === 0
                      ? lang === 'bn'
                        ? 'কোনো ফ্ল্যাশকার্ড নেই। নতুন কার্ড, এআই বা PDF থেকে তৈরি করুন।'
                        : 'No flashcards yet. Create one, use AI, or upload a PDF.'
                      : lang === 'bn'
                      ? 'এই বিষয়ে কোনো কার্ড নেই।'
                      : 'No flashcards in this subject yet.'}
                  </p>
                ) : (
                  filteredCards.map((c) => {
                    const normalized = normalizeSubjectLabel(c.subject);
                    const dueNow = isDueForReview(c.nextReviewAt);
                    return (
                      <div key={c.id} className="p-4 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={lang === 'bn' ? 'বিষয় পরিবর্তন' : 'Change subject'}
                              value={CANONICAL_SUBJECT_NAMES.includes(normalized) ? normalized : '__custom__'}
                              onChange={(e) => {
                                if (e.target.value !== '__custom__') void updateCardSubject(c, e.target.value);
                              }}
                              className="app-surface-alt px-2 py-0.5 rounded-md text-[11px] font-semibold text-secondary cursor-pointer border-0 outline-none"
                            >
                              {!CANONICAL_SUBJECT_NAMES.includes(normalized) && (
                                <option value="__custom__">{c.subject}</option>
                              )}
                              {CANONICAL_SUBJECT_NAMES.map((name) => (
                                <option key={name} value={name}>
                                  {getDisplaySubject(name, lang)}
                                </option>
                              ))}
                            </select>
                            <span className="text-[11px] text-muted tabular-nums">
                              {lang === 'bn' ? 'বিরতি:' : 'Interval:'} {formatNum(c.intervalDays, lang)}d
                            </span>
                            {dueNow && (
                              <span className="text-[10px] font-bold" style={{ color: 'var(--status-warn)' }}>
                                {lang === 'bn' ? 'রিভিশন বাকি' : 'Due'}
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-primary">
                            <MathText text={c.front} compact />
                          </div>
                          <div className="text-xs text-secondary line-clamp-3">
                            <MathText text={c.back} compact />
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void voice.speak(`${c.front}. ${c.back}`, { key: `row-${c.id}` })}
                            className="p-2 text-muted hover:text-primary cursor-pointer"
                            aria-label="Listen card"
                          >
                            {voice.activeKey === `row-${c.id}` && voice.isSpeaking ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void gradeCard(c, 1)}
                            className="p-2 text-muted hover:text-primary cursor-pointer"
                            aria-label="Reset card review"
                            title={lang === 'bn' ? 'রিভিশন রিসেট' : 'Reset review'}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeCard(c.id)}
                            className="p-2 text-muted hover:text-red-500 cursor-pointer"
                            aria-label="Delete card"
                            title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
