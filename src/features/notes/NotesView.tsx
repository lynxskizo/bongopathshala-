import React, { useEffect, useState } from 'react';
import { Download, Eye, Pencil, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { NoteItem } from '../../types';
import { MathText } from '../../components/MathText';

export const NotesView: React.FC = () => {
  const { lang, t, user, showToast } = useApp();
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<NoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('General');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(query(collection(db, 'notes'), where('ownerId', '==', uid), limit(100)));
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<NoteItem, 'id'>) }))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
        setNotes(list);
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'notes', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [uid, lang, showToast]);

  const startNew = () => {
    setEditing(null);
    setTitle('');
    setSubject('General');
    setContent('');
  };

  const selectNote = (note: NoteItem) => {
    setEditing(note);
    setTitle(note.title);
    setSubject(note.subject);
    setContent(note.content);
  };

  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (!title.trim()) return;
    setSaving(true);
    const now = new Date().toISOString();
    try {
      if (editing) {
        const updates = {
          title: title.trim().slice(0, 200),
          subject: subject.trim().slice(0, 100) || 'General',
          content: content.slice(0, 15000),
          updatedAt: now,
        };
        await updateDoc(doc(db, 'notes', editing.id), updates);
        setNotes((prev) =>
          prev
            .map((n) => (n.id === editing.id ? { ...n, ...updates } : n))
            .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
        );
        setEditing((prev) => (prev ? { ...prev, ...updates } : null));
      } else {
        const payload = {
          ownerId: uid,
          title: title.trim().slice(0, 200),
          subject: subject.trim().slice(0, 100) || 'General',
          content: content.slice(0, 15000),
          pinned: false,
          createdAt: now,
          updatedAt: now,
        };
        const ref = await addDoc(collection(db, 'notes'), payload);
        const created = { id: ref.id, ...payload };
        setNotes((prev) => [created, ...prev]);
        setEditing(created);
      }
      showToast(lang === 'bn' ? 'নোট সংরক্ষিত হয়েছে।' : 'Note saved.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.WRITE, 'notes', lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePin = async (note: NoteItem) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      const next = !note.pinned;
      await updateDoc(doc(db, 'notes', note.id), { pinned: next, updatedAt: new Date().toISOString() });
      setNotes((prev) =>
        prev
          .map((n) => (n.id === note.id ? { ...n, pinned: next } : n))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
      );
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `notes/${note.id}`, lang), 'error');
    }
  };

  const removeNote = async (id: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'notes', id));
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (editing?.id === id) startNew();
      showToast(lang === 'bn' ? 'নোট মুছে ফেলা হয়েছে।' : 'Note deleted.', 'info');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `notes/${id}`, lang), 'error');
    }
  };

  const exportNotes = () => {
    const md = notes.map((n) => `# ${n.title}\nSubject: ${n.subject}\n\n${n.content}\n`).join('\n---\n\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bongo-pathshala-notes.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = notes.filter((n) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.subject.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 animate-page-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            {lang === 'bn' ? 'ব্যক্তিগত নোটস' : 'Private Study Notes'}
          </h1>
          <p className="text-xs text-muted mt-1">
            {lang === 'bn' ? 'আপনার নোটগুলো সম্পূর্ণ ব্যক্তিগত এবং কেবল আপনার জন্য সংরক্ষিত।' : 'Notes remain private to your account.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {notes.length > 0 && (
            <button onClick={exportNotes} className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'এক্সপোর্ট' : 'Export'}</span>
            </button>
          )}
          <button onClick={startNew} className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'নতুন নোট' : 'New Note'}</span>
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'bn' ? 'নোট খুঁজুন...' : 'Search notes...'}
              className="app-input w-full pl-9 pr-3 py-2 rounded-xl text-sm"
            />
          </div>
          <div className="app-surface rounded-2xl divide-y app-border max-h-[520px] overflow-y-auto">
            {loading ? (
              <div className="p-5 space-y-2">
                <div className="h-12 rounded-lg skeleton" />
                <div className="h-12 rounded-lg skeleton" />
              </div>
            ) : filtered.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted">
                {lang === 'bn' ? 'কোনো নোট সংরক্ষিত নেই।' : 'No notes yet.'}
              </p>
            ) : (
              filtered.map((n) => (
                <div
                  key={n.id}
                  onClick={() => selectNote(n)}
                  className={`p-4 cursor-pointer transition-colors ${editing?.id === n.id ? 'app-surface-alt' : 'hover:bg-black/5 dark:hover:bg-white/5'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-primary truncate">{n.title}</p>
                      <p className="text-xs text-muted mt-0.5">{n.subject}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={(e) => { e.stopPropagation(); void togglePin(n); }}
                        className="p-1 text-muted hover:text-primary cursor-pointer"
                        aria-label="Pin note"
                      >
                        <Pin className={`w-3.5 h-3.5 ${n.pinned ? 'fill-current text-primary' : ''}`} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); void removeNote(n.id); }}
                        className="p-1 text-muted hover:text-red-500 cursor-pointer"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <form onSubmit={(e) => void saveNote(e)} className="lg:col-span-8 app-surface rounded-2xl p-6 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'নোটের শিরোনাম' : 'Note title'}
              className="app-input sm:col-span-2 px-3.5 py-2.5 rounded-lg text-sm font-semibold"
            />
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={lang === 'bn' ? 'বিষয়' : 'Subject'}
              className="app-input px-3.5 py-2.5 rounded-lg text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted">
              {lang === 'bn' ? 'Markdown ও সূত্র ($...$) সমর্থিত' : 'Supports Markdown & math ($...$)'}
            </span>
            <div className="inline-flex gap-1 p-0.5 rounded-lg app-surface-alt">
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  !previewMode ? 'app-surface text-primary' : 'text-muted hover:text-primary'
                }`}
              >
                <Pencil className="w-3 h-3" />
                <span>{lang === 'bn' ? 'লিখুন' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  previewMode ? 'app-surface text-primary' : 'text-muted hover:text-primary'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>{lang === 'bn' ? 'প্রিভিউ' : 'Preview'}</span>
              </button>
            </div>
          </div>
          {previewMode ? (
            <div className="app-surface-alt rounded-xl p-4 sm:p-5 min-h-[280px] text-sm text-primary">
              {content.trim() ? (
                <MathText text={content} />
              ) : (
                <p className="text-xs text-muted">
                  {lang === 'bn' ? 'প্রিভিউ দেখার মতো কিছু লেখা হয়নি।' : 'Nothing to preview yet.'}
                </p>
              )}
            </div>
          ) : (
            <textarea
              rows={14}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={lang === 'bn' ? 'এখানে আপনার পড়ার নোট লিখুন...' : 'Write your study notes here...'}
              className="app-input w-full px-4 py-3 rounded-xl text-sm leading-relaxed"
            />
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? '...' : t.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
