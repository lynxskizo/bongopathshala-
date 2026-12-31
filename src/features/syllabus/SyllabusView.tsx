import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCheck,
  CheckCircle2,
  Circle,
  Clock3,
  Download,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { addDoc, collection } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db } from '../../services/firebase';
import { api } from '../../services/api';
import { normalizeSubjectLabel } from '../../data/subjects';
import { SYLLABUS_TEMPLATES } from '../../data/bdCurriculumPresets';
import { formatNum } from '../../localization/translations';
import type { NavSection } from '../../types';

export type ChapterStatus = 'not_started' | 'reading' | 'revising' | 'completed';
export type ChapterPriority = 'high' | 'medium' | 'low';

export interface SyllabusChapter {
  id: string;
  title: string;
  status: ChapterStatus;
  confidence: 1 | 2 | 3;
  targetDate?: string;
  priority?: ChapterPriority;
  note?: string;
}

export interface SyllabusSubject {
  id: string;
  name: string;
  chapters: SyllabusChapter[];
}

const STORAGE_KEY = 'bp_syllabus_v1';

const STATUS_ORDER: ChapterStatus[] = ['not_started', 'reading', 'revising', 'completed'];

const STATUS_META: Record<ChapterStatus, { bn: string; en: string; color: string }> = {
  not_started: { bn: 'শুরু হয়নি', en: 'Not Started', color: 'var(--text-muted)' },
  reading: { bn: 'পড়ছি', en: 'Reading', color: '#2563eb' },
  revising: { bn: 'রিভিশন', en: 'Revising', color: '#d97706' },
  completed: { bn: 'সম্পন্ন', en: 'Completed', color: '#16a34a' },
};

const PRIORITY_META: Record<ChapterPriority, { bn: string; en: string; color: string }> = {
  high: { bn: 'জরুরি', en: 'High', color: '#dc2626' },
  medium: { bn: 'মাঝারি', en: 'Med', color: '#d97706' },
  low: { bn: 'স্বাভাবিক', en: 'Low', color: 'var(--text-muted)' },
};

function loadSyllabus(): SyllabusSubject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSyllabus(data: SyllabusSubject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

interface SyllabusViewProps {
  onNavigate?: (section: NavSection) => void;
}

export const SyllabusView: React.FC<SyllabusViewProps> = ({ onNavigate }) => {
  const { lang, user, showToast } = useApp();
  const [subjects, setSubjects] = useState<SyllabusSubject[]>(() => loadSyllabus());
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => loadSyllabus()[0]?.id || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | ChapterStatus>('all');
  const [search, setSearch] = useState('');

  const [newSubjectName, setNewSubjectName] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [targetSubjectForChapter, setTargetSubjectForChapter] = useState('');
  const [newTargetDate, setNewTargetDate] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Instant 50-flashcard builder state
  const [generatingKey, setGeneratingKey] = useState<string | null>(null);
  const [genProgress, setGenProgress] = useState<string | null>(null);
  const [justAddedPrompt, setJustAddedPrompt] = useState<{ subject: string; topic: string } | null>(null);

  useEffect(() => {
    saveSyllabus(subjects);
  }, [subjects]);

  useEffect(() => {
    if (!targetSubjectForChapter && subjects.length > 0) {
      setTargetSubjectForChapter(subjects[0].id);
    }
  }, [subjects, targetSubjectForChapter]);

  const stats = useMemo(() => {
    let total = 0;
    let completed = 0;
    let revising = 0;
    let reading = 0;
    let highPriority = 0;
    for (const s of subjects) {
      for (const ch of s.chapters) {
        total += 1;
        if (ch.status === 'completed') completed += 1;
        else if (ch.status === 'revising') revising += 1;
        else if (ch.status === 'reading') reading += 1;
        if (ch.priority === 'high' && ch.status !== 'completed') highPriority += 1;
      }
    }
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, revising, reading, highPriority, pct };
  }, [subjects]);

  const generate50Flashcards = async (key: string, subjectName: string, topicDescription: string) => {
    if (!user?.uid || !user.emailVerified) {
      showToast(
        lang === 'bn'
          ? '৫০টি ফ্ল্যাশকার্ড সেভ করতে লগইন ও ইমেইল ভেরিফাই করুন।'
          : 'Please sign in and verify your email to save 50 flashcards.',
        'error'
      );
      return;
    }
    setGeneratingKey(key);
    setGenProgress(lang === 'bn' ? 'এআই ৫০টি ফ্ল্যাশকার্ড তৈরি করছে...' : 'AI is generating 50 flashcards...');
    try {
      const res = await api.generateFlashcards({
        topic: topicDescription.slice(0, 700),
        subject: subjectName,
        count: 50,
        language: lang,
      });
      const cards = res.cards.slice(0, 50);
      if (cards.length === 0) throw new Error(lang === 'bn' ? 'কার্ড তৈরি হয়নি।' : 'No cards generated.');

      const now = new Date().toISOString();
      const normSub = normalizeSubjectLabel(subjectName).slice(0, 100) || 'General';
      let saved = 0;
      for (let i = 0; i < cards.length; i += 5) {
        const batch = cards.slice(i, i + 5);
        setGenProgress(
          lang === 'bn'
            ? `সংরক্ষণ হচ্ছে: ${formatNum(saved, lang)} / ${formatNum(cards.length, lang)}`
            : `Saving: ${saved} / ${cards.length}`
        );
        const results = await Promise.allSettled(
          batch.map((c) =>
            addDoc(collection(db, 'flashcards'), {
              ownerId: user.uid,
              subject: normalizeSubjectLabel(c.subject || normSub).slice(0, 100) || normSub,
              front: c.front.slice(0, 1000),
              back: c.back.slice(0, 3000),
              easeFactor: 2.5,
              intervalDays: 0,
              repetitions: 0,
              nextReviewAt: now,
              createdAt: now,
              updatedAt: now,
            })
          )
        );
        saved += results.filter((r) => r.status === 'fulfilled').length;
      }

      showToast(
        lang === 'bn'
          ? `${formatNum(saved, lang)}টি ফ্ল্যাশকার্ড "${subjectName}" ডেকের মধ্যে তৈরি হয়েছে!`
          : `Created ${saved} flashcards in "${subjectName}" deck!`,
        'success'
      );
      setJustAddedPrompt(null);
      if (onNavigate && saved > 0) {
        onNavigate('flashcards');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate 50 flashcards.', 'error');
    } finally {
      setGeneratingKey(null);
      setGenProgress(null);
    }
  };

  const importTemplate = (packId: string) => {
    const pack = SYLLABUS_TEMPLATES.find((p) => p.id === packId);
    if (!pack) return;
    const stamp = Date.now();
    const additions: SyllabusSubject[] = pack.subjects.map((sub, si) => ({
      id: `sub_${stamp}_${si}`,
      name: lang === 'bn' ? sub.nameBn : sub.nameEn,
      chapters: sub.chapters.map((c, ci) => ({
        id: `ch_${stamp}_${si}_${ci}`,
        title: lang === 'bn' ? c.bn : c.en,
        status: 'not_started',
        confidence: 1,
        priority: ci < 2 ? 'high' : 'medium',
      })),
    }));
    setSubjects((prev) => {
      const existingNames = new Set(prev.map((s) => s.name.trim().toLowerCase()));
      const filtered = additions.filter((a) => !existingNames.has(a.name.trim().toLowerCase()));
      const next = [...prev, ...filtered];
      if (filtered.length > 0 && selectedSubjectId === 'all') {
        setSelectedSubjectId(filtered[0].id);
        setTargetSubjectForChapter(filtered[0].id);
      }
      return next;
    });
    const first = additions[0];
    if (first) {
      setJustAddedPrompt({
        subject: first.name,
        topic: `${first.name}: ${first.chapters.map((c) => c.title).join(', ')}`,
      });
    }
    showToast(lang === 'bn' ? `${pack.labelBn} যুক্ত হয়েছে!` : `${pack.labelEn} loaded!`, 'success');
  };

  const addSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSubjectName.trim();
    if (!name) return;
    const id = `sub_${Date.now()}`;
    setSubjects((prev) => [...prev, { id, name, chapters: [] }]);
    setTargetSubjectForChapter(id);
    setSelectedSubjectId(id);
    setNewSubjectName('');
    setJustAddedPrompt({ subject: name, topic: name });
    showToast(lang === 'bn' ? 'বিষয় যুক্ত হয়েছে।' : 'Subject added.', 'success');
  };

  const deleteSubject = (id: string) => {
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    if (selectedSubjectId === id) setSelectedSubjectId('all');
    if (targetSubjectForChapter === id) setTargetSubjectForChapter('');
  };

  const markAllInSubject = (id: string, nextStatus: ChapterStatus) => {
    setSubjects((prev) =>
      prev.map((s) =>
        s.id !== id
          ? s
          : {
              ...s,
              chapters: s.chapters.map((c) => ({
                ...c,
                status: nextStatus,
                confidence: nextStatus === 'completed' ? 3 : c.confidence,
              })),
            }
      )
    );
    showToast(lang === 'bn' ? 'সব অধ্যায়ের অবস্থা আপডেট হয়েছে।' : 'Updated all chapters.', 'success');
  };

  const addChapter = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newChapterTitle.trim();
    const sid = targetSubjectForChapter || subjects[0]?.id;
    if (!title || !sid) return;
    const parentSub = subjects.find((s) => s.id === sid);
    setSubjects((prev) =>
      prev.map((s) =>
        s.id === sid
          ? {
              ...s,
              chapters: [
                ...s.chapters,
                {
                  id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                  title,
                  status: 'not_started',
                  confidence: 1,
                  priority: 'medium',
                  targetDate: newTargetDate || undefined,
                },
              ],
            }
          : s
      )
    );
    setNewChapterTitle('');
    setNewTargetDate('');
    if (parentSub) {
      setJustAddedPrompt({ subject: parentSub.name, topic: `${parentSub.name} - ${title}` });
    }
    showToast(lang === 'bn' ? 'অধ্যায় যুক্ত হয়েছে।' : 'Chapter added.', 'success');
  };

  const cycleStatus = (subjectId: string, chapterId: string) => {
    setSubjects((prev) =>
      prev.map((s) =>
        s.id !== subjectId
          ? s
          : {
              ...s,
              chapters: s.chapters.map((c) => {
                if (c.id !== chapterId) return c;
                const idx = STATUS_ORDER.indexOf(c.status);
                const nextStatus = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
                return {
                  ...c,
                  status: nextStatus,
                  confidence: nextStatus === 'completed' ? 3 : nextStatus === 'revising' ? 2 : c.confidence,
                };
              }),
            }
      )
    );
  };

  const updateChapter = (subjectId: string, chapterId: string, patch: Partial<SyllabusChapter>) => {
    setSubjects((prev) =>
      prev.map((s) =>
        s.id !== subjectId
          ? s
          : { ...s, chapters: s.chapters.map((c) => (c.id === chapterId ? { ...c, ...patch } : c)) }
      )
    );
  };

  const deleteChapter = (subjectId: string, chapterId: string) => {
    setSubjects((prev) =>
      prev.map((s) =>
        s.id !== subjectId ? s : { ...s, chapters: s.chapters.filter((c) => c.id !== chapterId) }
      )
    );
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(subjects, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bongo-pathshala-syllabus-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'bn' ? 'সিলেবাস ব্যাকআপ ডাউনলোড হয়েছে।' : 'Syllabus exported as JSON.', 'success');
  };

  const visibleSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects
      .filter((s) => selectedSubjectId === 'all' || s.id === selectedSubjectId)
      .map((s) => ({
        ...s,
        chapters: s.chapters.filter((c) => {
          if (statusFilter !== 'all' && c.status !== statusFilter) return false;
          if (q && !c.title.toLowerCase().includes(q) && !s.name.toLowerCase().includes(q) && !(c.note || '').toLowerCase().includes(q)) return false;
          return true;
        }),
      }));
  }, [subjects, selectedSubjectId, statusFilter, search]);

  return (
    <div className="space-y-5 animate-page-in">
      {/* Header */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary leading-tight">
              {lang === 'bn' ? 'সিলেবাস ট্র্যাকার ও ফ্ল্যাশকার্ড বিল্ডার' : 'Syllabus Tracker & Flashcard Builder'}
            </h1>
            <p className="text-xs text-secondary mt-0.5">
              {lang === 'bn'
                ? 'সিলেবাস ট্র্যাক করুন এবং যেকোনো বিষয় বা অধ্যায় থেকে এক ক্লিকে ৫০টি ফ্ল্যাশকার্ড বানান।'
                : 'Track every chapter, priority, and notes — then generate 50 flashcards in one tap.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {subjects.length > 0 && (
            <button
              type="button"
              onClick={exportJson}
              className="btn-secondary px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
          )}
          <div className="text-right">
            <p className="text-2xl font-bold font-mono-num text-primary">{formatNum(stats.pct, lang)}%</p>
            <p className="text-[11px] text-muted">
              {formatNum(stats.completed, lang)}/{formatNum(stats.total, lang)} {lang === 'bn' ? 'সম্পন্ন' : 'done'}
            </p>
          </div>
        </div>
      </div>

      {/* Instant 50-Flashcard Progress Banner */}
      {genProgress && (
        <div className="liquid-glass rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-primary">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
          <span>{genProgress}</span>
        </div>
      )}

      {/* Post-Add Instant 50 Flashcards CTA */}
      {justAddedPrompt && !generatingKey && (
        <div className="app-surface rounded-2xl p-4 border app-border flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-primary">
              {lang === 'bn'
                ? `"${justAddedPrompt.subject}" থেকে এখনই ৫০টি ফ্ল্যাশকার্ড বানাবেন?`
                : `Ready to create 50 flashcards for "${justAddedPrompt.subject}"?`}
            </p>
            <p className="text-[11px] text-muted mt-0.5 truncate">
              {lang === 'bn' ? 'এআই আপনার সিলেবাস অনুযায়ী গুরুত্বপূর্ণ প্রশ্ন ও উত্তর তৈরি করে দেবে।' : 'AI generates exam-ready cards directly into your deck.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <button
              type="button"
              onClick={() => void generate50Flashcards('cta', justAddedPrompt.subject, justAddedPrompt.topic)}
              className="btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '৫০টি ফ্ল্যাশকার্ড বানান' : 'Generate 50 Cards'}</span>
            </button>
            <button
              type="button"
              onClick={() => setJustAddedPrompt(null)}
              className="btn-secondary px-2.5 py-2 rounded-xl text-xs cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* KPI Progress strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-muted">{lang === 'bn' ? 'মোট অধ্যায়' : 'Total Chapters'}</p>
          <p className="text-2xl font-bold font-mono-num text-primary">{formatNum(stats.total, lang)}</p>
        </div>
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-muted">{lang === 'bn' ? 'জরুরি বাকি' : 'High Priority'}</p>
          <p className="text-2xl font-bold font-mono-num" style={{ color: '#dc2626' }}>{formatNum(stats.highPriority, lang)}</p>
        </div>
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-muted">{lang === 'bn' ? 'রিভিশন চলছে' : 'Revising'}</p>
          <p className="text-2xl font-bold font-mono-num" style={{ color: '#d97706' }}>{formatNum(stats.revising, lang)}</p>
        </div>
        <div className="app-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] text-muted">{lang === 'bn' ? 'সম্পন্ন' : 'Completed'}</p>
          <p className="text-2xl font-bold font-mono-num" style={{ color: '#16a34a' }}>{formatNum(stats.completed, lang)}</p>
        </div>
      </div>

      {/* Preset Packs */}
      <div className="glass-surface rounded-3xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-primary">
          <Sparkles className="w-4 h-4" />
          <span>{lang === 'bn' ? 'দ্রুত সিলেবাস টেমপ্লেট লোড করুন' : 'Load Bangladesh Curriculum Presets'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SYLLABUS_TEMPLATES.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => importTemplate(pack.id)}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer"
            >
              + {lang === 'bn' ? pack.labelBn : pack.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Add Subject & Chapter */}
      <div className="grid md:grid-cols-2 gap-4">
        <form onSubmit={addSubject} className="app-surface rounded-3xl p-4 flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
          <input
            type="text"
            value={newSubjectName}
            onChange={(e) => setNewSubjectName(e.target.value)}
            placeholder={lang === 'bn' ? 'নতুন বিষয়ের নাম লিখুন...' : 'New subject name...'}
            className="app-input flex-1 min-w-[140px] w-full sm:w-auto px-3.5 py-2.5 rounded-xl text-xs"
          />
          <button
            type="submit"
            className="btn-primary px-4 py-2.5 rounded-xl text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'বিষয় যোগ' : 'Add Subject'}</span>
          </button>
        </form>

        <form onSubmit={addChapter} className="app-surface rounded-3xl p-4 flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
          <select
            value={targetSubjectForChapter}
            onChange={(e) => setTargetSubjectForChapter(e.target.value)}
            disabled={subjects.length === 0}
            className="app-input px-2.5 py-2.5 rounded-xl text-xs max-w-full sm:max-w-[140px] min-w-0"
          >
            {subjects.length === 0 && <option value="">{lang === 'bn' ? 'বিষয় নেই' : 'No subject'}</option>}
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            type="text"
            value={newChapterTitle}
            onChange={(e) => setNewChapterTitle(e.target.value)}
            placeholder={lang === 'bn' ? 'নতুন অধ্যায়...' : 'New chapter...'}
            className="app-input flex-1 min-w-[120px] px-3 py-2.5 rounded-xl text-xs"
          />
          <input
            type="date"
            value={newTargetDate}
            onChange={(e) => setNewTargetDate(e.target.value)}
            className="app-input px-2 py-2.5 rounded-xl text-[11px] font-mono-num"
            aria-label="Target date"
          />
          <button
            type="submit"
            disabled={subjects.length === 0}
            className="btn-primary px-3.5 py-2.5 rounded-xl text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'যোগ' : 'Add'}</span>
          </button>
        </form>
      </div>

      {/* Filters & Reset */}
      {subjects.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'bn' ? 'অধ্যায় বা নোট খুঁজুন...' : 'Search chapters or notes...'}
                className="app-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
              />
            </div>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="app-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="all">{lang === 'bn' ? 'সকল বিষয়' : 'All Subjects'}</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ChapterStatus)}
              className="app-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="all">{lang === 'bn' ? 'সব অবস্থা' : 'All Status'}</option>
              {STATUS_ORDER.map((st) => (
                <option key={st} value={st}>{lang === 'bn' ? STATUS_META[st].bn : STATUS_META[st].en}</option>
              ))}
            </select>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="btn-secondary px-3 py-2 rounded-xl text-[11px] font-semibold text-red-500 cursor-pointer"
            >
              {lang === 'bn' ? 'সব রিসেট' : 'Reset All'}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSubjects([]);
                  setSelectedSubjectId('all');
                  setConfirmReset(false);
                }}
                className="px-3 py-2 rounded-xl text-[11px] font-bold bg-red-500 text-white cursor-pointer"
              >
                {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm Clear'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="btn-secondary px-2.5 py-2 rounded-xl text-[11px] cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subject Cards */}
      {subjects.length === 0 ? (
        <div className="app-surface rounded-3xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-primary">
            {lang === 'bn' ? 'এখনো কোনো সিলেবাস যোগ করা হয়নি' : 'No syllabus added yet'}
          </p>
          <p className="text-xs text-muted">
            {lang === 'bn'
              ? 'উপরের SSC / HSC / Admission টেমপ্লেটে ক্লিক করুন অথবা নিজের বিষয় যোগ করুন।'
              : 'Pick a preset above or create your own subject checklist.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleSubjects.map((sub) => {
            const fullSub = subjects.find((x) => x.id === sub.id) || sub;
            const total = fullSub.chapters.length;
            const done = fullSub.chapters.filter((c) => c.status === 'completed').length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const subGenKey = `sub-${sub.id}`;

            return (
              <section key={sub.id} className="app-surface rounded-3xl p-4 sm:p-5 space-y-3.5 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-primary truncate">{sub.name}</h2>
                    <p className="text-[11px] text-muted font-mono-num">
                      {formatNum(done, lang)}/{formatNum(total, lang)} {lang === 'bn' ? 'অধ্যায় সম্পন্ন' : 'chapters done'} ({formatNum(pct, lang)}%)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                    <button
                      type="button"
                      disabled={Boolean(generatingKey)}
                      onClick={() =>
                        void generate50Flashcards(
                          subGenKey,
                          fullSub.name,
                          `${fullSub.name}: ${fullSub.chapters.map((c) => c.title).join(', ') || fullSub.name}`
                        )
                      }
                      className="btn-primary px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title={lang === 'bn' ? 'এই পুরো বিষয় থেকে ৫০টি ফ্ল্যাশকার্ড তৈরি করুন' : 'Generate 50 flashcards for this entire subject'}
                    >
                      {generatingKey === subGenKey ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Layers className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'bn' ? '৫০ ফ্ল্যাশকার্ড' : '50 Cards'}</span>
                    </button>
                    {total > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllInSubject(sub.id, done === total ? 'not_started' : 'completed')}
                        className="btn-secondary p-2 rounded-xl cursor-pointer"
                        title={done === total ? (lang === 'bn' ? 'সব রিসেট' : 'Reset all') : lang === 'bn' ? 'সব সম্পন্ন চিহ্নিত করুন' : 'Mark all complete'}
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteSubject(sub.id)}
                      className="btn-secondary p-2 rounded-xl cursor-pointer"
                      aria-label="Delete subject"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-2 rounded-full overflow-hidden app-surface-alt">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, background: 'var(--accent)' }}
                  />
                </div>

                {sub.chapters.length === 0 ? (
                  <p className="text-xs text-muted py-2">
                    {lang === 'bn' ? 'কোনো অধ্যায় পাওয়া যায়নি।' : 'No matching chapters.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sub.chapters.map((ch) => {
                      const meta = STATUS_META[ch.status];
                      const pri = ch.priority || 'medium';
                      const chGenKey = `ch-${ch.id}`;
                      const isNoteOpen = editingNoteId === ch.id;
                      return (
                        <div key={ch.id} className="app-surface-alt rounded-2xl px-3 sm:px-3.5 py-3 space-y-2 overflow-hidden">
                          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => cycleStatus(sub.id, ch.id)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              title={lang === 'bn' ? 'অবস্থা পরিবর্তন করতে ক্লিক করুন' : 'Click to cycle status'}
                            >
                              {ch.status === 'completed' ? (
                                <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: meta.color }} />
                              ) : ch.status === 'revising' ? (
                                <RotateCw className="w-4 h-4 shrink-0" style={{ color: meta.color }} />
                              ) : ch.status === 'reading' ? (
                                <Clock3 className="w-4 h-4 shrink-0" style={{ color: meta.color }} />
                              ) : (
                                <Circle className="w-5 h-5 shrink-0 text-muted" />
                              )}
                              <span
                                className={`text-xs sm:text-sm font-medium text-primary truncate ${
                                  ch.status === 'completed' ? 'line-through opacity-70' : ''
                                }`}
                              >
                                {ch.title}
                              </span>
                            </button>

                            <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto min-w-0 max-w-full">
                              <button
                                type="button"
                                disabled={Boolean(generatingKey)}
                                onClick={() =>
                                  void generate50Flashcards(
                                    chGenKey,
                                    fullSub.name,
                                    `${fullSub.name} — Chapter: ${ch.title}${ch.note ? `. Notes: ${ch.note}` : ''}`
                                  )
                                }
                                className="btn-secondary px-2 py-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title={lang === 'bn' ? 'এই অধ্যায় থেকে ৫০টি ফ্ল্যাশকার্ড' : '50 flashcards from this chapter'}
                              >
                                {generatingKey === chGenKey ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Layers className="w-3 h-3" />
                                )}
                                <span>50</span>
                              </button>
                              <select
                                value={pri}
                                onChange={(e) => updateChapter(sub.id, ch.id, { priority: e.target.value as ChapterPriority })}
                                className="app-input app-select-compact px-2 py-1 rounded-lg text-[11px] font-bold max-w-full min-w-0"
                                style={{ color: PRIORITY_META[pri].color }}
                                aria-label="Priority"
                              >
                                {(['high', 'medium', 'low'] as ChapterPriority[]).map((p) => (
                                  <option key={p} value={p}>
                                    {lang === 'bn' ? PRIORITY_META[p].bn : PRIORITY_META[p].en}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={ch.status}
                                onChange={(e) => updateChapter(sub.id, ch.id, { status: e.target.value as ChapterStatus })}
                                className="app-input app-select-compact px-2 py-1 rounded-lg text-[11px] font-medium max-w-full min-w-0"
                                style={{ color: meta.color }}
                              >
                                {STATUS_ORDER.map((st) => (
                                  <option key={st} value={st}>
                                    {lang === 'bn' ? STATUS_META[st].bn : STATUS_META[st].en}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isNoteOpen) setEditingNoteId(null);
                                  else {
                                    setEditingNoteId(ch.id);
                                    setNoteDraft(ch.note || '');
                                  }
                                }}
                                className={`btn-secondary p-1.5 rounded-lg cursor-pointer ${ch.note ? 'text-primary' : 'text-muted'}`}
                                title={lang === 'bn' ? 'অধ্যায়ের নোট' : 'Chapter note'}
                              >
                                <StickyNote className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteChapter(sub.id, ch.id)}
                                className="btn-secondary p-1.5 rounded-lg cursor-pointer"
                                aria-label="Delete chapter"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {(ch.note && !isNoteOpen) && (
                            <p className="text-[11px] text-secondary pl-7 italic">{ch.note}</p>
                          )}

                          {isNoteOpen && (
                            <div className="flex items-center gap-2 pl-7">
                              <input
                                type="text"
                                value={noteDraft}
                                onChange={(e) => setNoteDraft(e.target.value)}
                                placeholder={lang === 'bn' ? 'গুরুত্বপূর্ণ সূত্র, পেজ নম্বর বা টার্গেট...' : 'Key formulas, page numbers, or tip...'}
                                className="app-input flex-1 px-2.5 py-1.5 rounded-lg text-xs"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    updateChapter(sub.id, ch.id, { note: noteDraft.trim() || undefined });
                                    setEditingNoteId(null);
                                  }
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  updateChapter(sub.id, ch.id, { note: noteDraft.trim() || undefined });
                                  setEditingNoteId(null);
                                }}
                                className="btn-primary px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                {lang === 'bn' ? 'সেভ' : 'Save'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
