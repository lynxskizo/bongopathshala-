import React, { useState } from 'react';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Layers, ListChecks, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { InlineQuizData } from '../../types';
import { MathText } from '../../components/MathText';
import { formatNum } from '../../localization/translations';

interface InlineChatQuizCardProps {
  quiz: InlineQuizData;
  lang: 'bn' | 'en';
  disabled?: boolean;
  onChange: (nextQuiz: InlineQuizData) => void;
  onRequestMore?: (topic: string, subject: string) => void;
}

const OPTION_LETTERS_BN = ['ক', 'খ', 'গ', 'ঘ'];
const OPTION_LETTERS_EN = ['A', 'B', 'C', 'D'];

export const InlineChatQuizCard: React.FC<InlineChatQuizCardProps> = ({
  quiz,
  lang,
  disabled = false,
  onChange,
  onRequestMore,
}) => {
  const [viewMode, setViewMode] = useState<'step' | 'all'>('step');
  const [activeIdx, setActiveIdx] = useState(0);

  const questions = quiz.questions || [];
  const total = questions.length;
  if (total === 0) return null;

  const safeIdx = Math.max(0, Math.min(total - 1, activeIdx));
  const answeredCount = questions.reduce((acc, _, i) => (quiz.answers[i] !== undefined ? acc + 1 : acc), 0);
  const correctCount = questions.reduce(
    (acc, q, i) => (quiz.answers[i] === q.correctIndex ? acc + 1 : acc),
    0
  );
  const scorePercent = Math.round((correctCount / total) * 100);
  const letters = lang === 'bn' ? OPTION_LETTERS_BN : OPTION_LETTERS_EN;

  const selectOption = (qIndex: number, optIndex: number) => {
    if (quiz.submitted || disabled) return;
    onChange({
      ...quiz,
      answers: {
        ...quiz.answers,
        [qIndex]: optIndex,
      },
    });
  };

  const handleSubmit = () => {
    if (quiz.submitted || disabled || answeredCount === 0) return;
    onChange({
      ...quiz,
      submitted: true,
      submittedAt: new Date().toISOString(),
    });
  };

  const handleRetake = () => {
    if (disabled) return;
    setActiveIdx(0);
    onChange({
      ...quiz,
      answers: {},
      submitted: false,
      submittedAt: undefined,
    });
  };

  const renderQuestionBlock = (qIndex: number) => {
    const q = questions[qIndex];
    const selected = quiz.answers[qIndex];
    const isCorrect = selected === q.correctIndex;

    return (
      <div key={qIndex} className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="text-sm font-bold text-primary leading-relaxed">
            <span className="inline-block mr-1.5 text-muted tabular-nums">
              {formatNum(qIndex + 1, lang)}.
            </span>
            <MathText text={q.question} inline />
          </div>
          {q.topic && (
            <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full app-surface border app-border text-muted max-w-[130px] truncate">
              {q.topic}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          {q.options.map((opt, oi) => {
            const isPicked = selected === oi;
            const isRightOpt = q.correctIndex === oi;
            let stateClass = '';
            if (quiz.submitted) {
              if (isRightOpt) stateClass = 'ai-quiz-option-correct';
              else if (isPicked && !isRightOpt) stateClass = 'ai-quiz-option-wrong';
            } else if (isPicked) {
              stateClass = 'ai-quiz-option-selected';
            }

            return (
              <button
                key={oi}
                type="button"
                disabled={quiz.submitted || disabled}
                onClick={() => selectOption(qIndex, oi)}
                className={`ai-quiz-option w-full rounded-2xl px-3.5 py-2.5 text-left text-xs sm:text-[13px] flex items-center justify-between gap-2.5 cursor-pointer disabled:cursor-default ${stateClass}`}
              >
                <span className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 ${
                      isPicked && !quiz.submitted
                        ? 'btn-primary'
                        : quiz.submitted && isRightOpt
                        ? 'bg-emerald-500 text-white'
                        : quiz.submitted && isPicked && !isRightOpt
                        ? 'bg-rose-500 text-white'
                        : 'app-surface-alt text-muted border app-border'
                    }`}
                  >
                    {letters[oi] || oi + 1}
                  </span>
                  <span className="leading-snug min-w-0 break-words">
                    <MathText text={opt} inline />
                  </span>
                </span>

                {quiz.submitted && isRightOpt && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
                {quiz.submitted && isPicked && !isRightOpt && (
                  <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {quiz.submitted && (
          <div
            className="rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border"
            style={{
              borderColor: isCorrect ? 'var(--status-ok)' : 'var(--status-err)',
              background: isCorrect
                ? 'color-mix(in srgb, var(--status-ok) 10%, transparent)'
                : 'color-mix(in srgb, var(--status-err) 10%, transparent)',
            }}
          >
            <p
              className="font-extrabold mb-1"
              style={{ color: isCorrect ? 'var(--status-ok)' : 'var(--status-err)' }}
            >
              {isCorrect
                ? lang === 'bn'
                  ? 'সঠিক উত্তর!'
                  : 'Correct!'
                : selected === undefined
                ? lang === 'bn'
                  ? `উত্তর দেওয়া হয়নি · সঠিক উত্তর: ${letters[q.correctIndex] || ''}`
                  : `Skipped · Correct: ${letters[q.correctIndex] || ''}`
                : lang === 'bn'
                ? `ভুল হয়েছে · সঠিক উত্তর: ${letters[q.correctIndex] || ''}`
                : `Incorrect · Correct: ${letters[q.correctIndex] || ''}`}
            </p>
            {q.explanation && (
              <div className="text-secondary">
                <MathText text={q.explanation} inline />
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="ai-quiz-card rounded-3xl p-4 sm:p-5 space-y-4 w-full mt-2">
      {/* Quiz Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 ai-hairline-b">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl btn-primary inline-flex items-center justify-center shrink-0">
            <ListChecks className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-extrabold text-primary truncate">{quiz.title}</p>
            <p className="text-[11px] font-semibold text-muted tabular-nums">
              {quiz.submitted
                ? lang === 'bn'
                  ? `স্কোর: ${formatNum(correctCount, 'bn')}/${formatNum(total, 'bn')} (${formatNum(scorePercent, 'bn')}%)`
                  : `Score: ${correctCount}/${total} (${scorePercent}%)`
                : lang === 'bn'
                ? `${formatNum(answeredCount, 'bn')}/${formatNum(total, 'bn')}টি উত্তর দেওয়া হয়েছে`
                : `${answeredCount}/${total} answered`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'step' ? 'all' : 'step'))}
            className="btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Layers className="w-3 h-3" />
            <span>
              {viewMode === 'step'
                ? lang === 'bn'
                  ? 'সব একসাথে'
                  : 'All'
                : lang === 'bn'
                ? 'একে একে'
                : 'Step'}
            </span>
          </button>
        </div>
      </div>

      {/* Question Step Pills (when in step view) */}
      {viewMode === 'step' && total > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {questions.map((q, i) => {
            const isCur = i === safeIdx;
            const picked = quiz.answers[i];
            const isRight = quiz.submitted && picked === q.correctIndex;
            const isWrong = quiz.submitted && picked !== undefined && picked !== q.correctIndex;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setActiveIdx(i)}
                className={`w-7 h-7 rounded-xl text-[11px] font-extrabold tabular-nums shrink-0 cursor-pointer transition-all ${
                  isCur
                    ? 'btn-primary scale-105'
                    : isRight
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                    : isWrong
                    ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40'
                    : picked !== undefined
                    ? 'app-surface-alt border border-[var(--accent)] text-primary'
                    : 'btn-secondary'
                }`}
              >
                {formatNum(i + 1, lang)}
              </button>
            );
          })}
        </div>
      )}

      {/* Question Body */}
      {viewMode === 'step' ? (
        <div className="space-y-4">
          {renderQuestionBlock(safeIdx)}
          {total > 1 && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'পূর্ববর্তী' : 'Prev'}</span>
              </button>
              <button
                type="button"
                disabled={safeIdx >= total - 1}
                onClick={() => setActiveIdx((i) => Math.min(total - 1, i + 1))}
                className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <span>{lang === 'bn' ? 'পরবর্তী' : 'Next'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5 divide-y app-border">
          {questions.map((_, i) => (
            <div key={i} className={i > 0 ? 'pt-4' : ''}>
              {renderQuestionBlock(i)}
            </div>
          ))}
        </div>
      )}

      {/* Submit / Post-Submit Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 ai-hairline-t">
        {!quiz.submitted ? (
          <>
            <span className="text-[11px] font-medium text-muted">
              {answeredCount === 0
                ? lang === 'bn'
                  ? 'অন্তত একটি উত্তর বেছে নিন'
                  : 'Select an option to answer'
                : lang === 'bn'
                ? 'সাবমিট করে ব্যাখ্যাসহ ফলাফল দেখুন'
                : 'Submit to check answers & explanations'}
            </span>
            <button
              type="button"
              disabled={answeredCount === 0 || disabled}
              onClick={handleSubmit}
              className="btn-primary px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>{lang === 'bn' ? 'কুইজ সাবমিট করুন' : 'Submit Quiz'}</span>
            </button>
          </>
        ) : (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRetake}
              className="btn-secondary px-3.5 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আবার দিন' : 'Retake'}</span>
            </button>
            {onRequestMore && (
              <button
                type="button"
                onClick={() => onRequestMore(quiz.title, quiz.subject)}
                className="btn-primary px-3.5 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'আরও প্রশ্ন অনুশীলন' : 'Practice More'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
