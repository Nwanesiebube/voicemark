import React, { useState } from 'react';
import { Check, RotateCcw, Search, X } from 'lucide-react';
import { AppSettings, QuestionEntry, TallyMap } from '../types';
import { formatAnswerDisplay } from '../utils/parser';
import { getLetterColourVar } from './CalloutStage';

interface AnswerGridProps {
  questions: QuestionEntry[];
  currentQuestionNumber: number | null;
  completedNumbers: Set<number>;
  settings: AppSettings;
  onJumpToQuestion: (qNum: number, speakImmediately: boolean) => void;
  jumpInputRef: React.RefObject<HTMLInputElement | null>;
  tally: TallyMap;
  onSetTally: (qNum: number, val: 'correct' | 'wrong' | null) => void;
  onResetTally: () => void;
}

export const AnswerGrid: React.FC<AnswerGridProps> = ({
  questions,
  currentQuestionNumber,
  completedNumbers,
  settings,
  onJumpToQuestion,
  jumpInputRef,
  tally,
  onSetTally,
  onResetTally,
}) => {
  const [jumpVal, setJumpVal] = useState('');

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpVal.trim(), 10);
    if (!Number.isNaN(num)) {
      onJumpToQuestion(num, true);
      setJumpVal('');
    }
  };

  const correctCount = questions.filter((q) => tally[q.number] === 'correct').length;
  const markedCount = questions.filter((q) => tally[q.number] !== undefined).length;

  return (
    <section
      aria-label="Answer grid"
      className="flex flex-col rounded-2xl border p-4 sm:p-5"
      style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
    >
      {/* Header & Jump Input */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold">Answer grid</h2>
          <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
            Tap any question to jump &amp; speak it.
          </p>
        </div>

        <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
          <div className="relative">
            <input
              ref={jumpInputRef}
              type="number"
              min={1}
              value={jumpVal}
              onChange={(e) => setJumpVal(e.target.value)}
              placeholder="Jump to #"
              aria-label="Jump to question number"
              className="min-h-[40px] w-28 rounded-lg border px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              style={{
                backgroundColor: 'var(--vm-surface-2)',
                borderColor: 'var(--vm-border)',
                color: 'var(--vm-text)',
              }}
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
            aria-label="Go to question"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Optional Marking Tally Summary */}
      {settings.markingTallyEnabled && (
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--vm-surface-2)', borderColor: 'var(--vm-border)' }}
        >
          <div className="text-sm font-bold tabular-nums">
            Correct: <span style={{ color: 'var(--vm-primary)' }}>{correctCount} / {questions.length}</span>
            <span className="ml-2 text-xs font-normal" style={{ color: 'var(--vm-text-muted)' }}>
              ({markedCount} marked)
            </span>
          </div>
          <button
            type="button"
            onClick={onResetTally}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold"
            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Next script
          </button>
        </div>
      )}

      {/* Responsive Grid */}
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: settings.markingTallyEnabled
            ? 'repeat(auto-fill, minmax(92px, 1fr))'
            : 'repeat(auto-fill, minmax(72px, 1fr))',
        }}
      >
        {questions.map((q) => {
          const isCurrent = currentQuestionNumber === q.number;
          const isCompleted = completedNumbers.has(q.number) && !isCurrent;
          const mark = tally[q.number];
          const hiddenMode =
            settings.answerVisibility === 'hide' ||
            (settings.answerVisibility === 'after-spoken' && !isCompleted && !isCurrent);

          const primaryLetter = q.answer[0] ?? 'A';

          return (
            <div
              key={q.number}
              className={`flex flex-col rounded-xl border transition-all ${
                isCurrent ? 'ring-2 ring-[var(--vm-primary)]' : ''
              }`}
              style={{
                borderColor: isCurrent ? 'var(--vm-primary)' : 'var(--vm-border)',
                backgroundColor: isCurrent
                  ? 'var(--vm-primary-soft)'
                  : 'var(--vm-surface-2)',
                opacity: isCompleted ? 0.58 : 1,
              }}
            >
              <button
                type="button"
                onClick={() => onJumpToQuestion(q.number, true)}
                className="flex min-h-[52px] w-full flex-col items-center justify-center px-2 py-1.5 text-center"
                aria-label={`Question ${q.number}${hiddenMode ? '' : `, answer ${formatAnswerDisplay(q.answer)}`}`}
                aria-current={isCurrent ? 'true' : undefined}
              >
                <span className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                  {q.number}
                </span>
                <span
                  className="font-display text-base font-extrabold leading-tight"
                  style={{
                    color: hiddenMode
                      ? 'var(--vm-text-muted)'
                      : settings.letterColourCoding
                        ? getLetterColourVar(primaryLetter)
                        : 'var(--vm-text)',
                  }}
                >
                  {hiddenMode ? '•' : formatAnswerDisplay(q.answer, '/')}
                </span>
              </button>

              {settings.markingTallyEnabled && (
                <div
                  className="grid grid-cols-2 border-t"
                  style={{ borderColor: 'var(--vm-border)' }}
                >
                  <button
                    type="button"
                    onClick={() => onSetTally(q.number, mark === 'correct' ? null : 'correct')}
                    aria-label={`Mark question ${q.number} correct`}
                    className={`flex min-h-[34px] items-center justify-center rounded-bl-xl text-xs font-bold transition-colors ${
                      mark === 'correct'
                        ? 'bg-emerald-600 text-white'
                        : 'hover:bg-emerald-500/15'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTally(q.number, mark === 'wrong' ? null : 'wrong')}
                    aria-label={`Mark question ${q.number} wrong`}
                    className={`flex min-h-[34px] items-center justify-center rounded-br-xl border-l text-xs font-bold transition-colors ${
                      mark === 'wrong'
                        ? 'bg-rose-600 text-white'
                        : 'hover:bg-rose-500/15'
                    }`}
                    style={{ borderColor: 'var(--vm-border)' }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
