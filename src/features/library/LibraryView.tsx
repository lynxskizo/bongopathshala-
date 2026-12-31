import React, { useEffect, useState } from 'react';
import { BookMarked, ExternalLink, Search, UserCheck } from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { OFFICIAL_LIBRARY_RESOURCES } from '../../data/curriculumCatalog';
import { BD_OPEN_SOURCE_BOOK_PORTALS, BD_REFERENCE_BOOKS_KNOWLEDGE } from '../../data/bdBooksKnowledge';
import { db } from '../../services/firebase';
import { LibraryResourceItem } from '../../types';

export const LibraryView: React.FC = () => {
  const { lang, profile } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [matchProfile, setMatchProfile] = useState(false);
  const [remoteResources, setRemoteResources] = useState<LibraryResourceItem[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'resources'),
            where('verificationStatus', 'in', ['sample', 'official_link', 'verified']),
            limit(40)
          )
        );
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryResourceItem, 'id'>) }));
        setRemoteResources(list);
      } catch {
        // Safe fallback to verified official links
      }
    };
    void load();
  }, []);

  const all = [...remoteResources, ...OFFICIAL_LIBRARY_RESOURCES];
  const filtered = all.filter((r) => {
    if (category !== 'all' && r.category !== category) return false;
    if (matchProfile && profile) {
      const hay = `${r.classLabel} ${r.subject} ${r.titleEn} ${r.titleBn}`.toLowerCase();
      const lvl = (profile.educationLevel || '').toLowerCase();
      const grp = (profile.groupName || '').toLowerCase();
      const lvlMatch =
        hay.includes('all subjects') ||
        hay.includes('1–12') ||
        (lvl === 'primary' && hay.includes('primary')) ||
        (lvl === 'secondary' && (hay.includes('ssc') || hay.includes('6–10') || hay.includes('9–10'))) ||
        (lvl === 'higher_secondary' && (hay.includes('hsc') || hay.includes('11–12'))) ||
        (lvl === 'madrasah' && (hay.includes('madrasah') || hay.includes('dakhil') || hay.includes('alim'))) ||
        (lvl === 'admission' && (hay.includes('admission') || hay.includes('hsc'))) ||
        (lvl === 'job_prep' && (hay.includes('job') || hay.includes('bcs'))) ||
        (lvl === 'university' && (hay.includes('university') || hay.includes('bcs')));
      const subjMatch = (profile.selectedSubjects || []).some((s) =>
        hay.includes(s.toLowerCase())
      );
      const grpMatch = grp ? hay.includes(grp) : false;
      if (!lvlMatch && !subjMatch && !grpMatch) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        r.titleBn.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.classLabel.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const isSafeUrl = (url?: string) => {
    if (!url) return false;
    try {
      const u = new URL(url);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const qLower = search.trim().toLowerCase();
  const visiblePortals = BD_OPEN_SOURCE_BOOK_PORTALS.filter(
    (p) => !qLower || `${p.titleBn} ${p.titleEn} ${p.descriptionBn} ${p.descriptionEn}`.toLowerCase().includes(qLower)
  );
  const visibleRefBooks = BD_REFERENCE_BOOKS_KNOWLEDGE.filter(
    (b) => !qLower || `${b.subject} ${b.subjectBn} ${b.authorsBn} ${b.authorsEn} ${b.keyChapters.join(' ')}`.toLowerCase().includes(qLower)
  );

  return (
    <div className="space-y-6 animate-page-in">
      <div className="app-surface rounded-3xl p-6 flex items-start gap-4">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
          style={{ background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: 'var(--btn-shadow-primary)' }}
        >
          <BookMarked className="w-6 h-6" strokeWidth={2.4} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-primary">
            {lang === 'bn' ? 'ডিজিটাল শিক্ষা লাইব্রেরি ও NCTB বই' : 'Digital Library & NCTB Textbooks'}
          </h1>
          <p className="text-xs md:text-sm text-secondary mt-1 max-w-2xl">
            {lang === 'bn'
              ? 'NCTB ১ম–১২শ অফিসিয়াল PDF, BOU ও OpenStax ওপেন সোর্স বই, এবং HSC লেখকদের (হাজারী-নাগ, ইসহাক, তপন, কেতাব, আবুল হাসান, আজমল স্যার) অধ্যায়ভিত্তিক জ্ঞান সূচি।'
              : 'Official NCTB Class 1–12 PDFs, BOU & OpenStax open-access books, and chapter knowledge indexes for standard HSC Bangladesh authors.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'NCTB, হাজারী-নাগ, ইসহাক, অনার্স বা প্রশ্ন ব্যাংক খুঁজুন...' : 'Search NCTB, Hazari-Nag, Ishaq, Honours or books...'}
            className="app-input w-full pl-9 pr-3 py-2 rounded-xl text-sm"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="app-input px-3 py-2 rounded-xl text-sm">
          <option value="all">{lang === 'bn' ? 'সকল ধরন' : 'All Categories'}</option>
          <option value="official_link">{lang === 'bn' ? 'সরকারি লিংক (NCTB)' : 'Official Links (NCTB)'}</option>
          <option value="study_guide">{lang === 'bn' ? 'প্রশ্ন ব্যাংক ও গাইড' : 'Question Banks & Guides'}</option>
          <option value="teacher_note">{lang === 'bn' ? 'শিক্ষকের নোট' : 'Teacher Notes'}</option>
        </select>
        <button
          type="button"
          onClick={() => setMatchProfile((v) => !v)}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            matchProfile ? 'btn-primary' : 'btn-secondary'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>{lang === 'bn' ? 'আমার প্রোফাইল অনুযায়ী' : 'Match My Profile'}</span>
        </button>
      </div>

      {/* Free Open-Source Official Textbook PDF Portals */}
      {visiblePortals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-primary">
            {lang === 'bn' ? 'বিনামূল্যে অফিসিয়াল PDF ও ওপেন-সোর্স পোর্টাল (১ম শ্রেণি – অনার্স)' : 'Free Official PDF & Open-Source Portals (Class 1 – Honours)'}
          </h2>
          <div className="grid md:grid-cols-2 gap-3.5">
            {visiblePortals.map((portal) => (
              <div key={portal.id} className="app-surface rounded-2xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-muted">
                    {lang === 'bn' ? portal.publisherBn : portal.publisherEn} · {lang === 'bn' ? 'বিনামূল্যে অফিসিয়াল উৎস' : 'Free Official Source'}
                  </p>
                  <h3 className="text-sm font-bold text-primary">
                    {lang === 'bn' ? portal.titleBn : portal.titleEn}
                  </h3>
                  <p className="text-xs text-secondary leading-relaxed">
                    {lang === 'bn' ? portal.descriptionBn : portal.descriptionEn}
                  </p>
                </div>
                {isSafeUrl(portal.url) && (
                  <a
                    href={portal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold w-fit"
                  >
                    <span>{lang === 'bn' ? 'PDF পোর্টাল খুলুন' : 'Open PDF Portal'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* BD Reference Writers Knowledge Index */}
      {visibleRefBooks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-primary">
            {lang === 'bn' ? 'পাঠ্যবই ও খ্যাতনামা লেখকদের জ্ঞান সূচি (AI টিউটরের সাথে সংযুক্ত)' : 'Curriculum & Standard Author Knowledge Index (Synced with AI Tutor)'}
          </h2>
          <div className="grid md:grid-cols-2 gap-3.5">
            {visibleRefBooks.map((book) => (
              <div key={book.id} className="app-surface rounded-2xl p-4 space-y-2">
                <div>
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                    {lang === 'bn' ? book.authorsBn : book.authorsEn}
                  </p>
                  <h3 className="text-sm font-bold text-primary mt-0.5">
                    {lang === 'bn' ? book.subjectBn : book.subject}
                  </h3>
                </div>
                <ul className="space-y-1 text-xs text-secondary list-disc pl-4">
                  {book.keyChapters.map((ch, idx) => (
                    <li key={idx} className="leading-relaxed">{ch}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-muted pt-1 border-t app-border leading-relaxed">
                  {lang === 'bn' ? book.examTipsBn : book.examTipsEn}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {filtered.map((res) => (
          <div key={res.id} className="app-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted">
                {res.subject} · {res.classLabel} · {res.verificationStatus === 'official_link' ? (lang === 'bn' ? 'সরকারি পোর্টাল' : 'Official Portal') : lang === 'bn' ? 'নমুনা' : 'Sample'}
              </p>
              <h2 className="text-base font-bold text-primary">
                {lang === 'bn' ? res.titleBn : res.titleEn}
              </h2>
              <p className="text-xs text-secondary">{res.description}</p>
            </div>
            {isSafeUrl(res.sourceUrl) && (
              <a
                href={res.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium w-fit"
              >
                <span>{lang === 'bn' ? 'উৎস দেখুন' : 'Visit Official Source'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
