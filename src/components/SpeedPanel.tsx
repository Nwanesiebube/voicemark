import React from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { AppSettings, PacePreset, PlaybackStatus, VoiceProfile } from '../types';
import { estimateRemainingSeconds, formatDuration } from '../utils/speech';

interface SpeedPanelProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onApplyProfile: (profile: VoiceProfile) => void;
  status: PlaybackStatus;
  onApplyNow: () => void;
  remainingCount: number;
  compact?: boolean;
  singleColumn?: boolean;
}

const RATE_PRESETS = [0.75, 1.0, 1.25, 1.5, 2.0];

const PACE_PRESETS: { id: Exclude<PacePreset, 'custom'>; label: string; rate: number; gap: number }[] = [
  { id: 'slow', label: 'Slow', rate: 0.85, gap: 2.5 },
  { id: 'normal', label: 'Normal', rate: 1.0, gap: 1.5 },
  { id: 'fast', label: 'Fast', rate: 1.3, gap: 0.9 },
  { id: 'rapid', label: 'Rapid', rate: 1.65, gap: 0.5 },
];

export const SpeedPanel: React.FC<SpeedPanelProps> = ({
  settings,
  onUpdateSettings,
  onApplyProfile,
  status,
  onApplyNow,
  remainingCount,
  compact = false,
  singleColumn = false,
}) => {
  const estSec = estimateRemainingSeconds(remainingCount, settings);
  const isSpeaking = status === 'speaking';

  return (
    <section
      aria-label="Speed and pace controls"
      className={`rounded-2xl border ${compact ? 'space-y-2.5 p-2.5 sm:p-3' : 'space-y-3 p-3.5 sm:p-4'}`}
      style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
    >
      {/* Top row: Pace Presets & Estimated Time */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {PACE_PRESETS.map((p) => {
            const active = settings.pacePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    pacePreset: p.id,
                    rate: p.rate,
                    gapSeconds: p.gap,
                  })
                }
                className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active ? 'vm-chip-active' : ''
                }`}
                style={
                  active
                    ? undefined
                    : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                }
              >
                {p.label}
              </button>
            );
          })}
          {settings.pacePreset === 'custom' && (
            <span className="vm-chip-active inline-flex min-h-[36px] items-center rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
              Custom
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--vm-text-muted)' }}>
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">Est: {formatDuration(estSec)}</span>
        </div>
      </div>

      {/* Sliders */}
      <div className={`grid gap-3 ${singleColumn ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
        {/* Voice Speed Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            <label htmlFor="vm-main-rate" className="font-semibold">
              Voice speed
            </label>
            <div className="flex items-center gap-1.5">
              {isSpeaking && (
                <button
                  type="button"
                  onClick={onApplyNow}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    borderColor: 'var(--vm-primary)',
                    color: 'var(--vm-primary)',
                    backgroundColor: 'var(--vm-primary-soft)',
                  }}
                  title="Repeat current call immediately with new speed"
                >
                  <RefreshCw className="h-3 w-3" />
                  Apply
                </button>
              )}
              <span className="font-mono-num text-xs font-bold sm:text-sm" style={{ color: 'var(--vm-primary)' }}>
                {settings.rate.toFixed(2)}×
              </span>
            </div>
          </div>
          <input
            id="vm-main-rate"
            type="range"
            min={0.5}
            max={2.5}
            step={0.05}
            value={settings.rate}
            onChange={(e) =>
              onUpdateSettings({ rate: parseFloat(e.target.value), pacePreset: 'custom' })
            }
            className="vm-slider w-full"
          />
          <div className="flex flex-wrap gap-1">
            {RATE_PRESETS.map((r) => {
              const active = Math.abs(settings.rate - r) < 0.01;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateSettings({ rate: r, pacePreset: 'custom' })}
                  className={`min-h-[34px] flex-1 rounded-md border px-1.5 font-mono-num text-xs font-semibold ${
                    active ? 'vm-chip-active' : ''
                  }`}
                  style={
                    active
                      ? undefined
                      : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                  }
                >
                  {r}×
                </button>
              );
            })}
          </div>
        </div>

        {/* Gap Between Calls Slider + Mid-Marking Profile Switcher */}
        <div className="flex flex-col justify-between space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <label htmlFor="vm-main-gap" className="font-semibold">
                Gap between calls
              </label>
              <span className="font-mono-num text-xs font-bold sm:text-sm" style={{ color: 'var(--vm-primary)' }}>
                {settings.gapSeconds.toFixed(1)} s
              </span>
            </div>
            <input
              id="vm-main-gap"
              type="range"
              min={0.2}
              max={10}
              step={0.1}
              value={settings.gapSeconds}
              onChange={(e) =>
                onUpdateSettings({ gapSeconds: parseFloat(e.target.value), pacePreset: 'custom' })
              }
              className="vm-slider w-full"
            />
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="vm-quick-profile"
              className="shrink-0 text-xs font-semibold"
              style={{ color: 'var(--vm-text-muted)' }}
            >
              Voice:
            </label>
            <select
              id="vm-quick-profile"
              value={settings.activeProfileId}
              onChange={(e) => {
                const chosen = settings.profiles.find((p) => p.id === e.target.value);
                if (chosen) onApplyProfile(chosen);
              }}
              className="min-h-[38px] w-full min-w-0 rounded-lg border px-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--vm-surface-2)',
                borderColor: 'var(--vm-border)',
                color: 'var(--vm-text)',
              }}
            >
              {settings.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
};
