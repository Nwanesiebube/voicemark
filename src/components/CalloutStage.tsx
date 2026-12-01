import React from 'react';
import { Eye, EyeOff, Grid3X3, Lock, Unlock, VolumeX } from 'lucide-react';
import { AnswerVisibility, AppSettings, PlaybackStatus, QuestionEntry } from '../types';
import { formatAnswerDisplay } from '../utils/parser';

interface CalloutStageProps {
  currentQuestion: QuestionEntry | null;
  currentIndex: number;
  totalInPlayList: number;
  status: PlaybackStatus;
  countdownValue: number;
  hasSpokenCurrent: boolean;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  speechSupported: boolean;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  compact?: boolean;
  immersive?: boolean;
}

export function getLetterColourVar(letter: string): string {
  switch (letter.toUpperCase()) {
    case 'A':
      return 'var(--vm-letter-a)';
    case 'B':
      return 'var(--vm-letter-b)';
    case 'C':
      return 'var(--vm-letter-c)';
    case 'D':
      return 'var(--vm-letter-d)';
    case 'E':
      return 'var(--vm-letter-e)';
    case 'ANY':
      return 'var(--vm-letter-any)';
    default:
      return 'var(--vm-primary)';
  }
}

export const CalloutStage: React.FC<CalloutStageProps> = ({
  currentQuestion,
  currentIndex,
  totalInPlayList,
  status,
  countdownValue,
  hasSpokenCurrent,
  settings,
  onUpdateSettings,
  speechSupported,
  wakeLockSupported,
  wakeLockActive,
  compact = false,
  immersive = false,
}) => {
  const showAnswer =
    settings.answerVisibility === 'show' ||
    (settings.answerVisibility === 'after-spoken' && hasSpokenCurrent);

  const progressPct =
    totalInPlayList > 0 ? Math.min(100, Math.round(((currentIndex + 1) / totalInPlayList) * 100)) : 0;

  const statusLabel = (() => {
    if (status === 'countdown') return `Starting in ${countdownValue}…`;
    if (status === 'speaking') return 'Speaking…';
    if (status === 'waiting-gap') return 'Pause between calls…';
    if (status === 'paused') return 'Paused';
    if (status === 'waiting-step') return 'Waiting for Next';
    if (status === 'finished') return 'Finished range';
    return 'Ready';
  })();

  const visibilityOptions: { id: AnswerVisibility; label: string }[] = [
    { id: 'show', label: 'Show' },
    { id: 'hide', label: 'Voice only' },
    { id: 'after-spoken', label: 'After spoken' },
  ];

  const isMultiOption = currentQuestion && currentQuestion.answer.length > 1;
  const isAnyOption = currentQuestion && currentQuestion.answer[0] === 'ANY';

  return (
    <section
      aria-label="Current call-out stage"
      className={`vm-stage-card flex h-full min-h-0 flex-col rounded-2xl ${
        compact ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-5'
      }`}
    >
      {/* Top status & progress metadata */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
          <span style={{ color: 'var(--vm-primary)' }}>{statusLabel}</span>
          {!speechSupported && (
            <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
              <VolumeX className="h-3.5 w-3.5" />
              Visual mode
            </span>
          )}
        </div>

        <div
          className="font-mono-num text-xs font-bold tabular-nums sm:text-sm"
          style={{ color: 'var(--vm-text-muted)' }}
        >
          {totalInPlayList > 0 ? `${currentIndex + 1} / ${totalInPlayList}` : '0 / 0'}
        </div>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-2 h-1.5 w-full shrink-0 overflow-hidden rounded-full sm:h-2"
        style={{ backgroundColor: 'var(--vm-surface-2)' }}
        role="progressbar"
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="vm-progress-fill h-full rounded-full transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Hero Number & Option Display (container-query + vmin fluid sizing) */}
      <div className="vm-stage-hero flex min-h-[7.5rem] flex-1 flex-col items-center justify-center overflow-hidden text-center">
        {status === 'countdown' ? (
          <div className="flex flex-col items-center justify-center gap-2">
            <div
              className="font-semibold"
              style={{
                fontSize: 'clamp(0.9rem, min(3vmin, 7cqh), 2rem)',
                color: 'var(--vm-text-muted)',
              }}
            >
              Get ready to mark
            </div>
            <div
              className="font-display font-extrabold leading-none tabular-nums"
              style={{
                fontSize: 'clamp(3rem, min(22vmin, 55cqh, 35cqw), 14rem)',
                color: 'var(--vm-primary)',
              }}
            >
              {countdownValue}
            </div>
          </div>
        ) : currentQuestion ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-[clamp(0.25rem,2cqh,1.25rem)]">
            <div
              className="font-display font-bold leading-tight tracking-tight"
              style={{
                fontSize: 'clamp(1.1rem, min(4.2vmin, 13cqh, 11cqw), 3.4rem)',
                color: 'var(--vm-text-muted)',
              }}
            >
              Question{' '}
              <span className="font-mono-num" style={{ color: 'var(--vm-text)' }}>
                {currentQuestion.number}
              </span>
            </div>

            <div className="flex max-w-full flex-wrap items-center justify-center gap-x-[clamp(0.4rem,2.5cqw,1.5rem)] gap-y-1">
              {!showAnswer ? (
                <div
                  className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold sm:text-base"
                  style={{
                    backgroundColor: 'var(--vm-surface-2)',
                    borderColor: 'var(--vm-border)',
                    color: 'var(--vm-text-muted)',
                  }}
                >
                  <EyeOff className="h-5 w-5 shrink-0" />
                  <span>
                    {settings.answerVisibility === 'after-spoken'
                      ? 'Reveals after spoken'
                      : 'Hidden (voice only)'}
                  </span>
                </div>
              ) : isAnyOption ? (
                <div
                  className="font-display font-extrabold leading-none tracking-tight"
                  style={{
                    fontSize: 'clamp(1.75rem, min(11vmin, 34cqh, 18cqw), 8.5rem)',
                    color: settings.letterColourCoding ? 'var(--vm-letter-any)' : 'var(--vm-primary)',
                  }}
                >
                  ANY OPTION
                </div>
              ) : (
                currentQuestion.answer.map((letter, idx) => (
                  <React.Fragment key={`${letter}-${idx}`}>
                    {idx > 0 && (
                      <span
                        className="font-display font-semibold"
                        style={{
                          fontSize: 'clamp(1.15rem, min(5vmin, 16cqh, 8cqw), 3.75rem)',
                          color: 'var(--vm-text-muted)',
                        }}
                      >
                        {settings.connectorWord === 'either' ? 'or' : settings.connectorWord}
                      </span>
                    )}
                    <span
                      className="font-display font-extrabold leading-none tracking-tight"
                      style={{
                        fontSize: isMultiOption
                          ? 'clamp(2.4rem, min(14vmin, 42cqh, 24cqw), 10.5rem)'
                          : 'clamp(3.25rem, min(22vmin, 56cqh, 38cqw), 15rem)',
                        color: settings.letterColourCoding
                          ? getLetterColourVar(letter)
                          : 'var(--vm-primary)',
                      }}
                    >
                      {letter}
                    </span>
                  </React.Fragment>
                ))
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm" style={{ color: 'var(--vm-text-muted)' }}>
            No questions in this selection.
          </p>
        )}
      </div>

      {/* Screen-reader polite status (active only when speech synthesis is not speaking) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {!speechSupported && currentQuestion
          ? `Question ${currentQuestion.number}, ${formatAnswerDisplay(currentQuestion.answer, settings.connectorWord)}`
          : status !== 'speaking' && currentQuestion
            ? `Question ${currentQuestion.number} selected. ${statusLabel}`
            : ''}
      </div>

      {/* Quick Display & Wake Lock Toolbar (hidden in Immersive view for clean focus) */}
      {!immersive && (
        <div
          className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t pt-2.5"
          style={{ borderColor: 'var(--vm-border)' }}
        >
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Answer visibility">
            <Eye className="mr-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--vm-text-muted)' }} />
            {visibilityOptions.map((opt) => {
              const active = settings.answerVisibility === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ answerVisibility: opt.id })}
                  className={`min-h-[38px] rounded-lg border px-2 py-1 text-xs font-semibold whitespace-nowrap ${
                    active ? 'vm-chip-active' : ''
                  }`}
                  style={
                    active
                      ? undefined
                      : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {wakeLockSupported && (
              <button
                type="button"
                onClick={() => onUpdateSettings({ keepScreenAwake: !settings.keepScreenAwake })}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold whitespace-nowrap ${
                  wakeLockActive ? 'vm-chip-active' : ''
                }`}
                style={
                  wakeLockActive
                    ? undefined
                    : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                }
                title="Keep screen awake while marking"
              >
                {wakeLockActive ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                <span>Awake</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onUpdateSettings({ showAnswerGrid: !settings.showAnswerGrid })}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold whitespace-nowrap ${
                settings.showAnswerGrid ? 'vm-chip-active' : ''
              }`}
              style={
                settings.showAnswerGrid
                  ? undefined
                  : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
              }
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              <span>Grid</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
