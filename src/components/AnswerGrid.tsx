import React, { useEffect, useRef, useState } from 'react';
import { Check, Maximize2, RotateCcw, Search, X } from 'lucide-react';
import { AppSettings, QuestionEntry, TallyMap } from '../types';
import { formatAnswerDisplay } from '../utils/parser';
import { getLetterColourVar } from './CalloutStage';

interface AnswerGridProps {
  questions: QuestionEntry[];
  currentQuestionNumber: number | null;
  completedNumbers: Set<number>;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onJumpToQuestion: (qNum: number, speakImmediately: boolean) => void;
  jumpInputRef: React.RefObject<HTMLInputElement | null>;
  tally: TallyMap;
  onSetTally: (qNum: number, val: 'correct' | 'wrong' | null) => void;
  onResetTally: () => void;
  compact?: boolean;
}

const FIT_ALL_MAX_QUESTIONS = 50;

function computeOptimalGrid(
  width: number,
  height: number,
  count: number,
  gap: number,
  hasTally: boolean,
): { cols: number; rows: number } {
  if (count <= 0 || width <= 0 || height <= 0) return { cols: 1, rows: 1 };

  let bestCols = 1;
  let bestScore = -1;
  const minReadableW = hasTally ? 72 : 46;
  const minReadableH = hasTally ? 68 : 42;

  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cellW = (width - gap * (cols - 1)) / cols;
    const cellH = (height - gap * (rows - 1)) / rows;
    if (cellW < minReadableW * 0.5 || cellH < minReadableH * 0.5) continue;

    // Prefer largest square-ish tiles that fill the container without squeezing height
    const minDim = Math.min(cellW, cellH * 1.25);
    const aspectPenalty = Math.max(cellW / Math.max(1, cellH), cellH / Math.max(1, cellW));
    const score = minDim * 100 - aspectPenalty * 6;
    if (score > bestScore) {
      bestScore = score;
      bestCols = cols;
    }
  }

  return {
    cols: bestCols,
    rows: Math.ceil(count / bestCols),
  };
}

export const AnswerGrid: React.FC<AnswerGridProps> = ({
  questions,
  currentQuestionNumber,
  completedNumbers,
  settings,
  onUpdateSettings,
  onJumpToQuestion,
  jumpInputRef,
  tally,
  onSetTally,
  onResetTally,
  compact = false,
}) => {
  const [jumpVal, setJumpVal] = useState('');
  const gridWrapperRef = useRef<HTMLDivElement | null>(null);
  const [fitDims, setFitDims] = useState<{ cols: number; rows: number }>({ cols: 5, rows: 1 });

  const canFitAll =
    settings.fitAllQuestions && questions.length > 0 && questions.length <= FIT_ALL_MAX_QUESTIONS;

  useEffect(() => {
    if (!canFitAll) return;
    const el = gridWrapperRef.current;
    if (!el) return;

    let rafId: number | null = null;
    const measure = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const gapPx = compact ? 6 : 8;
          setFitDims(
            computeOptimalGrid(
              rect.width,
              rect.height,
              questions.length,
              gapPx,
              settings.markingTallyEnabled,
            ),
          );
        }
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('orientationchange', measure, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [canFitAll, compact, questions.length, settings.markingTallyEnabled, settings.uiScale]);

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
      className={`flex h-full min-h-0 flex-col rounded-2xl border ${
        compact ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-4'
      }`}
      style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
    >
      {/* Header & Jump Input */}
      <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-sm font-bold sm:text-base">Answer grid</h2>
          {questions.length <= FIT_ALL_MAX_QUESTIONS ? (
            <button
              type="button"
              onClick={() => onUpdateSettings({ fitAllQuestions: !settings.fitAllQuestions })}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold whitespace-nowrap ${
                settings.fitAllQuestions ? 'vm-chip-active' : ''
              }`}
              style={
                settings.fitAllQuestions
                  ? undefined
                  : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
              }
              title="Fit all questions on one screen without scrolling"
            >
              <Maximize2 className="h-3 w-3 shrink-0" />
              <span>Fit all</span>
            </button>
          ) : (
            <span className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
              Scrollable (&gt;{FIT_ALL_MAX_QUESTIONS})
            </span>
          )}
        </div>

        <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
          <input
            ref={jumpInputRef}
            type="number"
            min={1}
            value={jumpVal}
            onChange={(e) => setJumpVal(e.target.value)}
            placeholder="Jump #"
            aria-label="Jump to question number"
            className="min-h-[38px] w-20 rounded-lg border px-2 py-1 font-mono-num text-xs font-semibold sm:w-24"
            style={{
              backgroundColor: 'var(--vm-surface-2)',
              borderColor: 'var(--vm-border)',
              color: 'var(--vm-text)',
            }}
          />
          <button
            type="submit"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border px-2 py-1 text-xs font-semibold"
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
          className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5"
          style={{ backgroundColor: 'var(--vm-surface-2)', borderColor: 'var(--vm-border)' }}
        >
          <div className="text-xs font-bold tabular-nums sm:text-sm">
            Correct:{' '}
            <span style={{ color: 'var(--vm-primary)' }}>
              {correctCount} / {questions.length}
            </span>
            <span className="ml-1.5 text-xs font-normal" style={{ color: 'var(--vm-text-muted)' }}>
              ({markedCount} marked)
            </span>
          </div>
          <button
            type="button"
            onClick={onResetTally}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Next script</span>
          </button>
        </div>
      )}

      {/* Grid Area (Fits all in one screen or scrolls cleanly inside itself) */}
      <div
        ref={gridWrapperRef}
        className={`min-h-0 flex-1 ${
          canFitAll ? 'overflow-hidden' : 'overflow-y-auto pr-0.5'
        }`}
      >
        <div
          className={canFitAll ? 'grid h-full w-full' : 'vm-answer-grid-auto w-full'}
          style={
            canFitAll
              ? {
                  gap: compact ? '0.375rem' : '0.5rem',
                  gridTemplateColumns: `repeat(${fitDims.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${fitDims.rows}, minmax(0, 1fr))`,
                }
              : {
                  gap: compact ? '0.375rem' : '0.5rem',
                }
          }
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
                className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border transition-opacity ${
                  isCurrent ? 'ring-2 ring-[var(--vm-primary)]' : ''
                }`}
                style={{
                  borderColor: isCurrent ? 'var(--vm-primary)' : 'var(--vm-border)',
                  backgroundColor: isCurrent ? 'var(--vm-primary-soft)' : 'var(--vm-surface-2)',
                  opacity: isCompleted ? 0.56 : 1,
                }}
              >
                <button
                  type="button"
                  onClick={() => onJumpToQuestion(q.number, true)}
                  className="vm-tile-container flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden p-1 text-center"
                  aria-label={`Question ${q.number}${
                    hiddenMode ? '' : `, answer ${formatAnswerDisplay(q.answer)}`
                  }`}
                  aria-current={isCurrent ? 'true' : undefined}
                >
                  <span
                    className="font-mono-num font-semibold leading-none"
                    style={{
                      fontSize: canFitAll
                        ? 'clamp(0.65rem, 18cqmin, 1.35rem)'
                        : 'clamp(0.65rem, 1.4vmin, 0.95rem)',
                      color: 'var(--vm-text-muted)',
                    }}
                  >
                    {q.number}
                  </span>
                  <span
                    className="mt-0.5 max-w-full truncate font-display font-extrabold leading-none"
                    style={{
                      fontSize: canFitAll
                        ? 'clamp(0.9rem, 34cqmin, 3rem)'
                        : 'clamp(1rem, 2.5vmin, 1.75rem)',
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
                    className="grid shrink-0 grid-cols-2 border-t"
                    style={{ borderColor: 'var(--vm-border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => onSetTally(q.number, mark === 'correct' ? null : 'correct')}
                      aria-label={`Mark question ${q.number} correct`}
                      className={`flex min-h-[28px] items-center justify-center text-xs font-bold transition-colors ${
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
                      className={`flex min-h-[28px] items-center justify-center border-l text-xs font-bold transition-colors ${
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
      </div>
    </section>
  );
};
