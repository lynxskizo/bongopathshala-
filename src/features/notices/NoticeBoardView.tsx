import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  BellRing,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Landmark,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../../contexts/AppContext';
import { BD_EDUCATION_BOARDS, BD_OFFICIAL_PORTALS } from '../../data/curriculumCatalog';
import { api, NoticeAnalyticsResult, NoticeDetailPayload, OfficialNoticeItem } from '../../services/api';
import { formatNum } from '../../localization/translations';
import { MathText } from '../../components/MathText';

const SOURCE_TABS = [
  { id: 'foryou', bn: 'আপনার জন্য', en: 'For You' },
  { id: 'saved', bn: 'সংরক্ষিত', en: 'Saved' },
  { id: 'all', bn: 'সব নোটিশ', en: 'All' },
  { id: 'dshe', bn: 'DSHE', en: 'DSHE' },
  { id: 'board', bn: 'শিক্ষা বোর্ড', en: 'Boards' },
  { id: 'madrasah', bn: 'মাদ্রাসা', en: 'Madrasah' },
  { id: 'technical', bn: 'কারিগরি', en: 'Technical' },
  { id: 'admission', bn: 'ভর্তি ও বিশ্ববিদ্যালয়', en: 'Admission & NU' },
  { id: 'job', bn: 'চাকরি ও BCS', en: 'Jobs & BCS' },
];

const SAVED_NOTICES_KEY = 'bp_saved_notices_v1';

const CATEGORY_LABELS: Record<OfficialNoticeItem['category'], { bn: string; en: string }> = {
  exam: { bn: 'পরীক্ষা', en: 'Exam' },
  curriculum: { bn: 'পাঠ্যক্রম ও বই', en: 'Curriculum' },
  admission: { bn: 'ভর্তি', en: 'Admission' },
  university: { bn: 'বিশ্ববিদ্যালয়', en: 'University' },
  job: { bn: 'চাকরি ও BCS', en: 'Job & BCS' },
  holiday: { bn: 'ছুটি', en: 'Holiday' },
  scholarship: { bn: 'বৃত্তি', en: 'Scholarship' },
  general: { bn: 'সাধারণ', en: 'General' },
};

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export const NoticeBoardView: React.FC = () => {
  const { lang, t, profile, showToast } = useApp();
  const [source, setSource] = useState('foryou');
  const [queryText, setQueryText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notices, setNotices] = useState<OfficialNoticeItem[]>([]);
  const [note, setNote] = useState('');
  const [fetchedAt, setFetchedAt] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_NOTICES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const toggleSaveNotice = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem(SAVED_NOTICES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(
        next.includes(id)
          ? lang === 'bn'
            ? 'নোটিশ সংরক্ষিত হয়েছে।'
            : 'Notice saved.'
          : lang === 'bn'
          ? 'সংরক্ষণ তালিকা থেকে সরানো হয়েছে।'
          : 'Removed from saved.',
        'info'
      );
      return next;
    });
  };

  const copyNoticeLink = (n: OfficialNoticeItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const text = `${n.title} — ${n.authority}${n.url ? `\n${n.url}` : ''}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        showToast(lang === 'bn' ? 'নোটিশের তথ্য কপি হয়েছে!' : 'Notice link copied!', 'success');
      });
    }
  };

  // In-app Reader modal
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerItem, setReaderItem] = useState<OfficialNoticeItem | null>(null);
  const [readerDetail, setReaderDetail] = useState<NoticeDetailPayload | null>(null);

  // Pure AI Analytics
  const [analyzing, setAnalyzing] = useState(false);
  const [aiAnalytics, setAiAnalytics] = useState<NoticeAnalyticsResult['analysis'] | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadNotices = useCallback(
    async (src: string, force = false) => {
      if (force) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await api.getOfficialNotices(src, lang, force, {
          level: profile?.educationLevel,
          classId: profile?.classId,
          board: profile?.educationBoard,
          group: profile?.groupName,
          subjects: profile?.selectedSubjects,
        });
        setNotices(res.notices || []);
        setNote(res.note || '');
        setFetchedAt(res.fetchedAt || '');
        if (force) {
          showToast(lang === 'bn' ? 'সর্বশেষ নোটিশ হালনাগাদ হয়েছে।' : 'Notices refreshed.', 'success');
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
            ? 'লাইভ নোটিশ লোড করা যায়নি।'
            : 'Could not load live notices.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [lang, profile?.educationLevel, profile?.classId, profile?.educationBoard, profile?.groupName, profile?.selectedSubjects, showToast]
  );

  useEffect(() => {
    void loadNotices(source === 'saved' ? 'all' : source, false);
  }, [source, loadNotices]);

  const openReader = async (item: OfficialNoticeItem) => {
    setReaderItem(item);
    setReaderDetail(null);
    setReaderOpen(true);
    setReaderLoading(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
    try {
      const detail = await api.getNoticeDetail({
        slug: item.storySlug,
        url: item.url,
      });
      setReaderDetail(detail);
    } catch {
      setReaderDetail({
        title: item.title,
        authority: item.authority,
        dateLabel: item.dateLabel,
        imageUrl: item.imageUrl,
        paragraphs: [item.summary],
        pdfUrl: item.pdfUrl,
        sourceUrl: item.url || '',
        isOfficialDomain: item.isOfficialDomain,
      });
    } finally {
      setReaderLoading(false);
    }
  };

  const closeReader = () => {
    setReaderOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const filteredNotices = notices.filter((n) => {
    if (source === 'saved' && !savedIds.includes(n.id)) return false;
    if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
    if (queryText.trim()) {
      const q = queryText.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.authority.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const relevantCount = notices.filter((n) => n.isRelevant).length;

  const categoryChartData = Object.entries(CATEGORY_LABELS)
    .map(([key, label]) => ({
      name: lang === 'bn' ? label.bn : label.en,
      count: notices.filter((n) => n.category === key).length,
    }))
    .filter((d) => d.count > 0);

  const runAIAnalytics = async () => {
    if (notices.length === 0) return;
    setAnalyzing(true);
    setAiError(null);
    try {
      const res = await api.analyzeNotices({
        notices: notices.slice(0, 12).map((n) => ({
          title: n.title,
          authority: n.authority,
          category: n.category,
          summary: n.summary,
          dateLabel: n.dateLabel,
        })),
        classLevel: profile?.classId,
        board: profile?.educationBoard,
        group: profile?.groupName,
        language: lang,
      });
      setAiAnalytics(res.analysis);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'এআই বিশ্লেষণ করা যায়নি।'
          : 'Could not run AI analytics.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  if (readerOpen && readerItem) {
    const externalUrl = readerDetail?.pdfUrl || readerDetail?.sourceUrl || readerItem.url;
    return (
      <div className="space-y-5 animate-page-in max-w-4xl mx-auto w-full min-w-0 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={closeReader}
            className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'নোটিশ বোর্ডে ফিরুন' : 'Back to Notices'}</span>
          </button>

          {isSafeHttpUrl(externalUrl) && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary px-4 py-2.5 rounded-2xl text-xs inline-flex items-center gap-1.5"
            >
              <span>{lang === 'bn' ? 'মূল লিংক / ডাউনলোড' : 'Open Original / PDF'}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          )}
        </div>

        <article className="app-surface rounded-3xl overflow-hidden">
          <div className="p-5 sm:p-7 space-y-5">
            <div className="space-y-2 border-b app-border pb-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                <span>{readerItem.authority}</span>
                {readerItem.dateLabel && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5" />
                      {readerItem.dateLabel}
                    </span>
                  </>
                )}
                {readerItem.isOfficialDomain && (
                  <span className="inline-flex items-center gap-1" style={{ color: 'var(--status-ok)' }}>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {lang === 'bn' ? 'সরকারি' : 'Official'}
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-primary leading-snug">
                {readerDetail?.title || readerItem.title}
              </h1>
            </div>

            {readerLoading ? (
              <div className="space-y-3 py-2">
                <div className="h-52 sm:h-64 rounded-2xl skeleton" />
                <div className="glass-loader-bar h-1.5 rounded-full w-48" />
                <div className="h-4 rounded skeleton w-5/6" />
                <div className="h-4 rounded skeleton w-4/6" />
                <div className="h-4 rounded skeleton w-full" />
              </div>
            ) : (
              <>
                {(readerDetail?.imageUrl || readerItem.imageUrl) && (
                  <img
                    src={readerDetail?.imageUrl || readerItem.imageUrl}
                    alt={readerItem.title}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[420px] object-cover rounded-2xl"
                  />
                )}

                {readerDetail?.paragraphs && readerDetail.paragraphs.length > 0 ? (
                  <div className="space-y-4 text-sm sm:text-[15px] text-primary leading-8">
                    {readerDetail.paragraphs.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm sm:text-[15px] text-secondary leading-8">{readerItem.summary}</p>
                )}

                {(readerDetail?.pdfUrl || readerItem.pdfUrl) && (
                  <div className="space-y-2.5 pt-2">
                    <p className="text-xs font-semibold text-primary">
                      {lang === 'bn' ? 'অফিসিয়াল PDF সংযুক্তি' : 'Official PDF Attachment'}
                    </p>
                    <iframe
                      src={readerDetail?.pdfUrl || readerItem.pdfUrl}
                      title={readerItem.title}
                      className="w-full h-[460px] rounded-2xl border app-border bg-white"
                    />
                  </div>
                )}
              </>
            )}

            <div className="pt-4 border-t app-border flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={closeReader}
                className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{lang === 'bn' ? 'সব নোটিশে ফিরুন' : 'Back to Notices'}</span>
              </button>
              {isSafeHttpUrl(externalUrl) && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary px-5 py-2.5 rounded-2xl text-xs inline-flex items-center gap-1.5"
                >
                  <span>{lang === 'bn' ? 'মূল লিংক / ডাউনলোড' : 'Open Original / PDF'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-page-in">
      {/* Liquid Glass Header */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl btn-primary flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary">
              {lang === 'bn' ? 'লাইভ শিক্ষা নোটিশ ও খবর' : 'Live BD Education Notices'}
            </h1>
            <p className="text-xs text-secondary mt-0.5">
              {lang === 'bn'
                ? 'আপনার প্রোফাইল (বোর্ড, শ্রেণি ও বিভাগ) অনুযায়ী সাজানো — আসল ছবি ও অ্যাপের ভেতরেই পড়ার সুবিধা।'
                : 'Ranked for your board, class & stream — with real photos and an in-app article/PDF reader.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading || analyzing || notices.length === 0}
            onClick={() => void runAIAnalytics()}
            className="btn-secondary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" strokeWidth={2} />
            <span>{analyzing ? (lang === 'bn' ? 'বিশ্লেষণ হচ্ছে...' : 'Analyzing...') : lang === 'bn' ? 'এআই বিশ্লেষণ' : 'AI Analytics'}</span>
          </button>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadNotices(source, true)}
            className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} />
            <span>{t.refresh}</span>
          </button>
        </div>
      </div>

      {/* Pure AI Analytics Panel */}
      {(analyzing || aiAnalytics || aiError || categoryChartData.length > 0) && (
        <section className="app-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-primary inline-flex items-center gap-2">
              <BarChart2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>{lang === 'bn' ? 'এআই নিউজ অ্যানালিটিক্স ও বিভাগ চিত্র' : 'Pure AI Feed Analytics & Category Breakdown'}</span>
            </h2>
            {aiAnalytics && (
              <span className="btn-primary px-3 py-1 rounded-xl text-[11px] font-bold tabular-nums whitespace-nowrap">
                {lang === 'bn' ? 'পরীক্ষার প্রভাব:' : 'Exam Impact:'} {formatNum(aiAnalytics.examImpactScore, lang)}/100
              </span>
            )}
          </div>

          {analyzing && (
            <div className="space-y-2 py-3">
              <div className="glass-loader-bar h-1.5 rounded-full w-56" />
              <p className="text-xs text-muted">
                {lang === 'bn' ? 'সর্বশেষ নোটিশগুলো বিশ্লেষণ করা হচ্ছে...' : 'Analyzing live notices for your board and exam schedule...'}
              </p>
            </div>
          )}

          {aiError && !analyzing && (
            <p className="text-xs font-medium" style={{ color: 'var(--status-err)' }}>{aiError}</p>
          )}

          <div className="grid lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 space-y-3">
              {aiAnalytics ? (
                <>
                  <div className="text-xs sm:text-sm text-secondary leading-relaxed">
                    <MathText text={aiAnalytics.executiveSummary} compact />
                  </div>
                  {aiAnalytics.urgentAlerts.length > 0 && (
                    <div className="space-y-2">
                      {aiAnalytics.urgentAlerts.slice(0, 3).map((al, i) => (
                        <div key={i} className="app-surface-alt rounded-2xl p-3 flex items-start gap-2.5">
                          <AlertTriangle
                            className="w-4 h-4 shrink-0 mt-0.5"
                            style={{ color: al.priority === 'high' ? 'var(--status-err)' : 'var(--status-warn)' }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-primary">
                              <MathText text={al.title} inline />
                            </p>
                            <p className="text-[11px] text-secondary">
                              <MathText text={al.reason} inline />
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {aiAnalytics.actionChecklist.length > 0 && (
                    <div className="grid sm:grid-cols-2 gap-2">
                      {aiAnalytics.actionChecklist.slice(0, 4).map((step, i) => (
                        <div key={i} className="app-surface-alt rounded-xl p-2.5 flex items-start gap-2 text-[11px] text-primary">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--status-ok)' }} />
                          <MathText text={step} inline />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="app-surface-alt rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-secondary">
                    {lang === 'bn'
                      ? 'বর্তমান নোটিশগুলোর গুরুত্ব, জরুরি তারিখ ও প্রস্তুতির চেকলিস্ট পেতে এআই বিশ্লেষণ চালান।'
                      : 'Run AI Analytics to summarize urgency, exam impact score, and action checklists from the live feed.'}
                  </p>
                  <button
                    type="button"
                    disabled={loading || notices.length === 0}
                    onClick={() => void runAIAnalytics()}
                    className="btn-primary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {lang === 'bn' ? 'এখনই বিশ্লেষণ করুন' : 'Analyze Feed'}
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 h-44 w-full min-w-0">
              {categoryChartData.length > 0 && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.16} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--bg-glass-strong)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Authority Tabs */}
      <div className="glass-surface rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {SOURCE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSource(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer transition-all inline-flex items-center gap-1.5 ${
              source === tab.id ? 'btn-primary' : 'text-secondary hover:text-primary font-medium'
            }`}
          >
            {tab.id === 'foryou' && <Sparkles className="w-3.5 h-3.5" />}
            <span>{lang === 'bn' ? tab.bn : tab.en}</span>
          </button>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-muted space-y-0.5">
          {relevantCount > 0 && (
            <p className="font-semibold text-primary">
              {lang === 'bn'
                ? `আপনার প্রোফাইলের সাথে মিলেছে এমন ${relevantCount}টি আপডেট উপরে দেখানো হচ্ছে।`
                : `${relevantCount} updates tailored to your profile are prioritized first.`}
            </p>
          )}
          {fetchedAt && (
            <p className="text-[11px]">
              {note} · {new Date(fetchedAt).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US')}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={lang === 'bn' ? 'নোটিশ খুঁজুন...' : 'Search notices...'}
              className="app-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="app-input px-3 py-2 rounded-xl text-xs"
          >
            <option value="all">{t.all}</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {lang === 'bn' ? v.bn : v.en}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="app-surface rounded-2xl p-4 text-xs font-medium" style={{ color: 'var(--status-warn)' }}>
          {error}
        </div>
      )}

      {/* Rich Feed with Real Photos & In-App Reader */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-64 rounded-3xl skeleton" />
          ))}
        </div>
      ) : filteredNotices.length === 0 ? (
        <div className="app-surface rounded-3xl p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-primary">
            {lang === 'bn' ? 'এই ফিল্টারে কোনো নোটিশ পাওয়া যায়নি।' : 'No notices matched this filter.'}
          </p>
          <p className="text-xs text-muted">
            {lang === 'bn' ? 'অন্য ট্যাব নির্বাচন করুন অথবা রিফ্রেশ করুন।' : 'Try another filter tab or click Refresh.'}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotices.map((n) => (
            <article
              key={n.id}
              onClick={() => void openReader(n)}
              className="app-card-interactive rounded-3xl overflow-hidden flex flex-col cursor-pointer content-auto"
            >
              {n.imageUrl ? (
                <div className="aspect-[16/9] w-full overflow-hidden bg-black/5 dark:bg-white/5 shrink-0">
                  <img
                    src={n.imageUrl}
                    alt={n.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                    loading="lazy"
                  />
                </div>
              ) : (
                <div className="h-20 px-5 flex items-center justify-between app-surface-alt border-b app-border shrink-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    {n.pdfUrl ? <FileText className="w-4 h-4" /> : <Landmark className="w-4 h-4" />}
                    <span className="truncate">{n.authority}</span>
                  </div>
                  {n.isOfficialDomain && (
                    <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--status-ok)' }} />
                  )}
                </div>
              )}

              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-muted">
                    {n.isRelevant && (
                      <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                        ★ {lang === 'bn' ? 'আপনার জন্য' : 'For You'} ·
                      </span>
                    )}
                    <span>{n.authority}</span>
                    <span>·</span>
                    <span>{lang === 'bn' ? CATEGORY_LABELS[n.category].bn : CATEGORY_LABELS[n.category].en}</span>
                    {n.dateLabel && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          {n.dateLabel}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-primary leading-snug line-clamp-3">{n.title}</h3>
                  {n.summary && <p className="text-xs text-secondary line-clamp-2 leading-relaxed">{n.summary}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t app-border">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{n.pdfUrl ? (lang === 'bn' ? 'PDF পড়ুন' : 'View PDF') : lang === 'bn' ? 'অ্যাপে পড়ুন' : 'Read in App'}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => copyNoticeLink(n, e)}
                      className="p-1.5 rounded-lg text-muted hover:text-primary cursor-pointer"
                      aria-label={lang === 'bn' ? 'কপি ও শেয়ার' : 'Copy & share'}
                      title={lang === 'bn' ? 'কপি ও শেয়ার' : 'Copy & share'}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => toggleSaveNotice(n.id, e)}
                      className="p-1.5 rounded-lg text-muted hover:text-primary cursor-pointer"
                      style={savedIds.includes(n.id) ? { color: 'var(--accent)' } : undefined}
                      aria-label={lang === 'bn' ? 'সংরক্ষণ করুন' : 'Bookmark notice'}
                      title={lang === 'bn' ? 'সংরক্ষণ করুন' : 'Bookmark notice'}
                    >
                      {savedIds.includes(n.id) ? (
                        <BookmarkCheck className="w-3.5 h-3.5" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Official Portals & All 11 Boards Directory */}
      <section className="app-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-primary" strokeWidth={2} />
          <h2 className="text-base font-bold text-primary">
            {lang === 'bn' ? 'সরাসরি সরকারি পোর্টাল ও ১১টি শিক্ষা বোর্ড' : 'Direct Official Portals & 11 Education Boards'}
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {BD_OFFICIAL_PORTALS.map((portal) => (
            <a
              key={portal.id}
              href={portal.noticesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-3 rounded-2xl text-xs flex items-center justify-between gap-2"
            >
              <span className="truncate font-medium">{lang === 'bn' ? portal.nameBn : portal.nameEn}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 text-muted" />
            </a>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-2 border-t app-border">
          {BD_EDUCATION_BOARDS.map((b) => (
            <a
              key={b.id}
              href={b.noticesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-surface-alt px-3 py-2 rounded-xl text-[11px] font-medium text-secondary hover:text-primary flex items-center justify-between gap-1.5"
            >
              <span className="truncate">{lang === 'bn' ? b.nameBn : b.nameEn}</span>
              <ExternalLink className="w-3 h-3 shrink-0 text-muted" />
            </a>
          ))}
        </div>
      </section>

    </div>
  );
};
