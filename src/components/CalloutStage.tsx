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

  return (
    <section
      aria-label="Current call-out stage"
      className={`vm-stage-card rounded-2xl ${compact ? 'p-4' : 'p-5 sm:p-6'}`}
    >
      {/* Top status & progress metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span style={{ color: 'var(--vm-primary)' }}>{statusLabel}</span>
          {!speechSupported && (
            <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
              <VolumeX className="h-3.5 w-3.5" />
              Visual mode (speech unsupported)
            </span>
          )}
        </div>

        <div className="font-mono-num text-sm font-bold tabular-nums" style={{ color: 'var(--vm-text-muted)' }}>
          {totalInPlayList > 0 ? `${currentIndex + 1} / ${totalInPlayList}` : '0 / 0'}
        </div>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full"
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

      {/* Hero Number & Option Display */}
      <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-4' : 'py-6 sm:py-8'}`}>
        {status === 'countdown' ? (
          <div className="space-y-2">
            <div className="text-sm font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
              Get ready to mark
            </div>
            <div
              className="font-display font-extrabold leading-none tabular-nums"
              style={{ fontSize: 'clamp(4rem, 12vw, 7rem)', color: 'var(--vm-primary)' }}
            >
              {countdownValue}
            </div>
          </div>
        ) : currentQuestion ? (
          <>
            <div
              className="font-display font-bold tracking-tight"
              style={{
                fontSize: 'clamp(1.25rem, 2.8vw, 1.85rem)',
                color: 'var(--vm-text-muted)',
              }}
            >
              Question <span className="font-mono-num" style={{ color: 'var(--vm-text)' }}>{currentQuestion.number}</span>
            </div>

            <div className="mt-3 flex min-h-[5rem] flex-wrap items-center justify-center gap-3 sm:min-h-[6.5rem]">
              {!showAnswer ? (
                <div
                  className="inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-base font-semibold"
                  style={{
                    backgroundColor: 'var(--vm-surface-2)',
                    borderColor: 'var(--vm-border)',
                    color: 'var(--vm-text-muted)',
                  }}
                >
                  <EyeOff className="h-5 w-5" />
                  {settings.answerVisibility === 'after-spoken'
                    ? 'Reveals after spoken'
                    : 'Hidden (voice only)'}
                </div>
              ) : currentQuestion.answer[0] === 'ANY' ? (
                <div
                  className="font-display font-extrabold tracking-tight"
                  style={{
                    fontSize: 'clamp(2.5rem, 7vw, 4.75rem)',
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
                        className="font-display text-2xl font-semibold sm:text-3xl"
                        style={{ color: 'var(--vm-text-muted)' }}
                      >
                        {settings.connectorWord === 'either' ? 'or' : settings.connectorWord}
                      </span>
                    )}
                    <span
                      className="font-display font-extrabold leading-none tracking-tight"
                      style={{
                        fontSize: 'clamp(4rem, 14vw, 7.5rem)',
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
          </>
        ) : (
          <p className="py-6 text-base" style={{ color: 'var(--vm-text-muted)' }}>
            No questions in this selection.
          </p>
        )}
      </div>

      {/* Screen-reader polite status (active only when speech synthesis is not speaking to prevent double-speaking) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {!speechSupported && currentQuestion
          ? `Question ${currentQuestion.number}, ${formatAnswerDisplay(currentQuestion.answer, settings.connectorWord)}`
          : status !== 'speaking' && currentQuestion
            ? `Question ${currentQuestion.number} selected. ${statusLabel}`
            : ''}
      </div>

      {/* Quick Display & Wake Lock Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
        style={{ borderColor: 'var(--vm-border)' }}
      >
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Answer visibility">
          <Eye className="mr-1 h-4 w-4 shrink-0" style={{ color: 'var(--vm-text-muted)' }} />
          {visibilityOptions.map((opt) => {
            const active = settings.answerVisibility === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ answerVisibility: opt.id })}
                className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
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

        <div className="flex flex-wrap items-center gap-1.5">
          {wakeLockSupported && (
            <button
              type="button"
              onClick={() => onUpdateSettings({ keepScreenAwake: !settings.keepScreenAwake })}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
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
              Awake
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdateSettings({ showAnswerGrid: !settings.showAnswerGrid })}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
              settings.showAnswerGrid ? 'vm-chip-active' : ''
            }`}
            style={
              settings.showAnswerGrid
                ? undefined
                : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
            }
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Grid
          </button>
        </div>
      </div>
    </section>
  );
};
