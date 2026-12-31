import React, { useEffect, useState } from 'react';
import { Bookmark, CheckCircle2, Search, Sparkles, XCircle } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { api, ContentAnalysisResult, PublicQuestion } from '../../services/api';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { formatNum } from '../../localization/translations';
import { MathText } from '../../components/MathText';
import { BD_BOARDS, BD_UNIVERSITIES, EXAM_YEARS } from '../../data/bdCurriculumPresets';

export const QuestionBankView: React.FC = () => {
  const { lang, t, user, showToast } = useApp();
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [qType, setQType] = useState('all');
  const [paperType, setPaperType] = useState('all');
  const [year, setYear] = useState('all');
  const [board, setBoard] = useState('all');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<
    Record<string, { isCorrect: boolean; correctOptionId?: string; sampleAnswerBn: string; sampleAnswerEn: string; explanationBn: string; explanationEn: string }>
  >({});
  const [writtenDrafts, setWrittenDrafts] = useState<Record<string, string>>({});
  const [aiFeedback, setAiFeedback] = useState<Record<string, string>>({});
  const [evalBusy, setEvalBusy] = useState<string | null>(null);
  const [analysisMap, setAnalysisMap] = useState<Record<string, ContentAnalysisResult['analysis']>>({});
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getQuestions({
          subject,
          difficulty,
          questionType: qType,
          year: year !== 'all' ? year : undefined,
          board: board !== 'all' ? board : undefined,
          paperType: paperType !== 'all' ? paperType : undefined,
          q: search,
        });
        setQuestions(res.questions);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load questions.', 'error');
      } finally {
        setLoading(false);
      }
    };
    const timer = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(timer);
  }, [subject, difficulty, qType, year, board, paperType, search, showToast]);

  const checkAnswer = async (qid: string) => {
    try {
      const res = await api.checkQuestionAnswer(qid, selected[qid]);
      setChecked((prev) => ({ ...prev, [qid]: res }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Check failed.', 'error');
    }
  };

  const evaluateWritten = async (q: PublicQuestion) => {
    const draft = writtenDrafts[q.id]?.trim();
    if (!draft) return;
    setEvalBusy(q.id);
    try {
      const res = await api.evaluateWritten({
        question: lang === 'bn' ? q.promptBn : q.promptEn,
        studentAnswer: draft,
        subject: q.subject,
        language: lang,
      });
      setAiFeedback((prev) => ({ ...prev, [q.id]: res.feedback }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI feedback failed.', 'error');
    } finally {
      setEvalBusy(null);
    }
  };

  const bookmarkQuestion = async (q: PublicQuestion) => {
    if (!user?.uid || !user.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    const id = `${user.uid}_q_${q.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      await setDoc(doc(db, 'bookmarks', id), {
        ownerId: user.uid,
        itemType: 'question',
        itemId: q.id,
        title: (lang === 'bn' ? q.promptBn : q.promptEn).trim().slice(0, 120) || 'Question',
        createdAt: new Date().toISOString(),
      });
      showToast(lang === 'bn' ? 'প্রশ্ন বুকমার্ক করা হয়েছে।' : 'Question bookmarked.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.WRITE, `bookmarks/${id}`, lang), 'error');
    }
  };

  const analyzeQuestion = async (q: PublicQuestion) => {
    setAnalyzingId(q.id);
    try {
      const res = await api.analyzeContent({
        title: `${q.subject} · ${q.chapter}`,
        content: lang === 'bn' ? q.promptBn : q.promptEn,
        subject: q.subject,
        classLevel: q.classLabel,
        language: lang,
      });
      setAnalysisMap((prev) => ({ ...prev, [q.id]: res.analysis }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI analysis failed.', 'error');
    } finally {
      setAnalyzingId(null);
    }
  };

  const easyCount = questions.filter((q) => q.difficulty === 'easy').length;
  const mediumCount = questions.filter((q) => q.difficulty === 'medium').length;
  const hardCount = questions.filter((q) => q.difficulty === 'hard').length;

  return (
    <div className="space-y-6 animate-page-in">
      <div>
        <h1 className="text-2xl font-bold text-primary">
          {lang === 'bn' ? 'একাডেমিক প্রশ্নব্যাংক' : 'Academic Question Bank'}
        </h1>
        <p className="text-xs text-muted mt-1">
          {t.sampleNotice}{' '}
          {lang === 'bn' ? 'সঠিক উত্তর সার্ভার-সাইডে সংরক্ষিত থাকে।' : 'Answer keys stay strictly server-side.'}
        </p>
      </div>

      {/* Difficulty Analytics Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="app-surface rounded-2xl p-3.5 text-center">
          <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--status-ok)' }}>{formatNum(easyCount, lang)}</div>
          <div className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'সহজ' : 'Easy'}</div>
        </div>
        <div className="app-surface rounded-2xl p-3.5 text-center">
          <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent)' }}>{formatNum(mediumCount, lang)}</div>
          <div className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'মাঝারি' : 'Medium'}</div>
        </div>
        <div className="app-surface rounded-2xl p-3.5 text-center">
          <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--status-err)' }}>{formatNum(hardCount, lang)}</div>
          <div className="text-[11px] font-medium text-muted">{lang === 'bn' ? 'কঠিন' : 'Hard'}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="app-surface rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'প্রশ্ন, বোর্ড, বিশ্ববিদ্যালয় বা সাল খুঁজুন...' : 'Search questions, board, university, or year...'}
            className="app-input w-full pl-9 pr-3 py-2 rounded-lg text-sm"
          />
        </div>
        <select value={paperType} onChange={(e) => setPaperType(e.target.value)} className="app-input px-3 py-2 rounded-lg text-sm">
          <option value="all">{lang === 'bn' ? 'সব (বোর্ড + ভর্তি)' : 'All (Board + Admission)'}</option>
          <option value="board">{lang === 'bn' ? 'শিক্ষা বোর্ড প্রশ্ন' : 'Board Questions'}</option>
          <option value="admission">{lang === 'bn' ? 'বিশ্ববিদ্যালয় / মেডিকেল ভর্তি' : 'Admission Tests'}</option>
        </select>
        <select value={year} onChange={(e) => setYear(e.target.value)} className="app-input px-3 py-2 rounded-lg text-sm font-mono-num">
          <option value="all">{lang === 'bn' ? 'সকল সাল' : 'All Years'}</option>
          {EXAM_YEARS.map((y) => (
            <option key={y} value={String(y)}>{formatNum(y, lang)}</option>
          ))}
        </select>
        <select value={board} onChange={(e) => setBoard(e.target.value)} className="app-input px-3 py-2 rounded-lg text-sm">
          <option value="all">{lang === 'bn' ? 'সকল বোর্ড / বিশ্ববিদ্যালয়' : 'All Boards / Universities'}</option>
          <optgroup label={lang === 'bn' ? 'শিক্ষা বোর্ড' : 'Education Boards'}>
            {BD_BOARDS.map((b) => (
              <option key={b.id} value={b.id}>{lang === 'bn' ? b.bn : b.en}</option>
            ))}
          </optgroup>
          <optgroup label={lang === 'bn' ? 'ভর্তি বিশ্ববিদ্যালয়' : 'Universities'}>
            {BD_UNIVERSITIES.map((u) => (
              <option key={u.id} value={u.id}>{lang === 'bn' ? u.bn : u.en}</option>
            ))}
          </optgroup>
        </select>
        <select value={subject} onChange={(e) => setSubject(e.target.value)} className="app-input px-3 py-2 rounded-lg text-sm">
          <option value="all">{lang === 'bn' ? 'সকল বিষয়' : 'All Subjects'}</option>
          {['Physics', 'Mathematics', 'Chemistry', 'Biology', 'ICT', 'Bangla', 'English'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="app-input px-3 py-2 rounded-lg text-sm">
          <option value="all">{lang === 'bn' ? 'সকল স্তর' : 'All Difficulties'}</option>
          <option value="easy">{lang === 'bn' ? 'সহজ' : 'Easy'}</option>
          <option value="medium">{lang === 'bn' ? 'মাঝারি' : 'Medium'}</option>
          <option value="hard">{lang === 'bn' ? 'কঠিন' : 'Hard'}</option>
        </select>
        <select value={qType} onChange={(e) => setQType(e.target.value)} className="app-input px-3 py-2 rounded-lg text-sm">
          <option value="all">{lang === 'bn' ? 'সকল ধরন' : 'All Types'}</option>
          <option value="mcq">MCQ</option>
          <option value="written">{lang === 'bn' ? 'লিখিত' : 'Written'}</option>
          <option value="creative">{lang === 'bn' ? 'সৃজনশীল' : 'Creative'}</option>
        </select>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="h-32 rounded-2xl skeleton" />
          <div className="h-32 rounded-2xl skeleton" />
        </div>
      ) : questions.length === 0 ? (
        <div className="app-surface rounded-2xl p-10 text-center text-sm text-muted">
          {lang === 'bn' ? 'কোনো প্রশ্ন পাওয়া যায়নি।' : 'No questions matched your search.'}
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q) => {
            const res = checked[q.id];
            return (
              <div key={q.id} className="app-surface rounded-2xl p-5 md:p-6 space-y-4 content-auto">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    {(q.boardOrUniversity || q.year) && (
                      <p className="text-[11px] font-bold text-primary">
                        {q.paperType === 'admission'
                          ? lang === 'bn' ? 'ভর্তি পরীক্ষা' : 'Admission'
                          : lang === 'bn' ? 'বোর্ড পরীক্ষা' : 'Board'}
                        {q.boardOrUniversity ? ` · ${q.boardOrUniversity}` : ''}
                        {q.year ? ` · ${formatNum(q.year, lang)}` : ''}
                      </p>
                    )}
                    <p className="text-xs text-muted">
                      {q.subject} · {q.chapter} · {q.classLabel} · {q.questionType.toUpperCase()} · {q.difficulty} · {lang === 'bn' ? 'নমুনা' : 'Sample'}
                    </p>
                    <h3 className="text-base font-semibold text-primary">
                      {lang === 'bn' ? q.promptBn : q.promptEn}
                    </h3>
                  </div>
                  <button
                    onClick={() => void bookmarkQuestion(q)}
                    className="btn-secondary p-2 rounded-lg cursor-pointer shrink-0"
                    aria-label="Bookmark question"
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                </div>

                {q.questionType === 'mcq' && q.options && (
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setSelected((prev) => ({ ...prev, [q.id]: opt.id }))}
                        className={`p-3 rounded-xl text-left text-sm cursor-pointer transition-colors ${
                          selected[q.id] === opt.id ? 'btn-primary font-medium' : 'btn-secondary'
                        }`}
                      >
                        <span className="font-mono-num mr-2 uppercase">{opt.id}.</span>
                        {lang === 'bn' ? opt.textBn : opt.textEn}
                      </button>
                    ))}
                  </div>
                )}

                {(q.questionType === 'written' || q.questionType === 'creative') && (
                  <div className="space-y-2.5">
                    <textarea
                      rows={3}
                      value={writtenDrafts[q.id] || ''}
                      onChange={(e) => setWrittenDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder={lang === 'bn' ? 'আপনার উত্তর এখানে লিখুন...' : 'Write your answer here for AI feedback...'}
                      className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                    />
                    <button
                      disabled={evalBusy === q.id || !writtenDrafts[q.id]?.trim()}
                      onClick={() => void evaluateWritten(q)}
                      className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {evalBusy === q.id
                        ? '...'
                        : lang === 'bn'
                        ? 'এআই মতামত নিন (সহায়ক মূল্যায়ন)'
                        : 'Get AI Feedback (Advisory)'}
                    </button>
                    {aiFeedback[q.id] && (
                      <div className="app-surface-alt rounded-xl p-4 text-xs space-y-1">
                        <p className="font-semibold text-muted">
                          {lang === 'bn' ? 'এআই-উৎপাদিত মূল্যায়ন (চূড়ান্ত নম্বর নয়)' : 'AI-Assisted Feedback (Not an official grade)'}
                        </p>
                        <MathText text={aiFeedback[q.id]} />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    onClick={() => void checkAnswer(q.id)}
                    className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'bn' ? 'উত্তর যাচাই করুন' : 'Check Answer'}
                  </button>
                  <button
                    type="button"
                    disabled={analyzingId === q.id}
                    onClick={() => void analyzeQuestion(q)}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{analyzingId === q.id ? '...' : lang === 'bn' ? 'এআই বিশ্লেষণ' : 'AI Analyze'}</span>
                  </button>
                </div>

                {analysisMap[q.id] && (
                  <div className="app-surface-alt rounded-xl p-4 space-y-2 text-xs text-secondary">
                    <div className="font-semibold text-primary">
                      <MathText text={analysisMap[q.id].overview} compact />
                    </div>
                    <p>
                      <strong>{lang === 'bn' ? 'পরীক্ষার গুরুত্ব:' : 'Exam Weightage:'}</strong>{' '}
                      <MathText text={analysisMap[q.id].examWeightage} inline />
                    </p>
                    {analysisMap[q.id].studyTips.length > 0 && (
                      <ul className="list-disc pl-4 space-y-0.5">
                        {analysisMap[q.id].studyTips.slice(0, 3).map((tip, i) => (
                          <li key={i}>
                            <MathText text={tip} inline />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {res && (
                  <div className="app-surface-alt rounded-xl p-4 space-y-1.5 text-sm">
                    {q.questionType === 'mcq' && (
                      <div className="flex items-center gap-2 font-semibold" style={{ color: res.isCorrect ? 'var(--status-ok)' : 'var(--status-err)' }}>
                        {res.isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                        <span>
                          {res.isCorrect
                            ? lang === 'bn' ? 'সঠিক উত্তর!' : 'Correct!'
                            : `${lang === 'bn' ? 'সঠিক উত্তর:' : 'Correct answer:'} ${(res.correctOptionId || '').toUpperCase()}`}
                        </span>
                      </div>
                    )}
                    <div className="text-xs text-secondary">
                      <strong>{lang === 'bn' ? 'ব্যাখ্যা:' : 'Explanation:'}</strong>{' '}
                      <MathText text={lang === 'bn' ? res.explanationBn : res.explanationEn} inline />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
