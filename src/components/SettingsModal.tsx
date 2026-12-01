import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  EyeOff,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  AnswerVisibility,
  AppSettings,
  CalloutStyle,
  ClassKey,
  ColourStyle,
  ConnectorWord,
  Density,
  LayoutMode,
  PacePreset,
  PlaybackMode,
  PronunciationMap,
  ResolvedLayoutMode,
  ThemeMode,
  VoiceProfile,
} from '../types';
import { ViewportInfo } from '../utils/layout';
import { exportClassToJson, exportClassToMarkdown } from '../utils/parser';
import { answerToSpokenText, findBestVoice, groupVoices, isSpeechSupported, speakUtterance } from '../utils/speech';
import { DEFAULT_PRONUNCIATION_MAP } from '../utils/storage';
import { COLOUR_SCHEMES, getContrastRatio, suggestAccessibleText } from '../utils/themes';

export type SettingsTab =
  | 'voice'
  | 'speed'
  | 'style'
  | 'appearance'
  | 'display'
  | 'data'
  | 'advanced';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onApplyProfile: (profile: VoiceProfile) => void;
  voices: SpeechSynthesisVoice[];
  voicesLoaded: boolean;
  classes: ClassKey[];
  onRenameClass: (id: string, newName: string) => void;
  onToggleHideClass: (id: string) => void;
  onDeleteClass: (id: string) => void;
  onImportAllSettings: (imported: Partial<AppSettings>) => void;
  onClearAllData: () => void;
  wakeLockSupported: boolean;
  wakeLockError: string | null;
  viewportInfo: ViewportInfo;
  resolvedLayout: ResolvedLayoutMode;
}

const PACE_MAP: Record<Exclude<PacePreset, 'custom'>, { rate: number; gap: number; label: string }> = {
  slow: { rate: 0.85, gap: 2.5, label: 'Slow' },
  normal: { rate: 1.0, gap: 1.5, label: 'Normal' },
  fast: { rate: 1.3, gap: 0.9, label: 'Fast' },
  rapid: { rate: 1.65, gap: 0.5, label: 'Rapid' },
};

function downloadFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'voice',
  onClose,
  settings,
  onUpdateSettings,
  onApplyProfile,
  voices,
  voicesLoaded,
  classes,
  onRenameClass,
  onToggleHideClass,
  onDeleteClass,
  onImportAllSettings,
  onClearAllData,
  wakeLockSupported,
  wakeLockError,
  viewportInfo,
  resolvedLayout,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [newProfileName, setNewProfileName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [dataMessage, setDataMessage] = useState('');
  const importSettingsRef = useRef<HTMLInputElement>(null);

  const groupedVoices = useMemo(
    () => groupVoices(voices, settings.showAllLanguages, settings.favouriteVoices),
    [voices, settings.showAllLanguages, settings.favouriteVoices],
  );

  if (!isOpen) return null;

  const speechAvailable = isSpeechSupported();

  const toggleFavouriteVoice = (uri: string) => {
    const exists = settings.favouriteVoices.includes(uri);
    onUpdateSettings({
      favouriteVoices: exists
        ? settings.favouriteVoices.filter((u) => u !== uri)
        : [...settings.favouriteVoices, uri],
    });
  };

  const previewVoice = (voice: SpeechSynthesisVoice) => {
    const sample = `Question 1. ${settings.pronunciationMap.B}. Question 2. ${settings.pronunciationMap.B} ${settings.connectorWord} ${settings.pronunciationMap.C}.`;
    void speakUtterance({
      text: sample,
      voice,
      rate: settings.rate,
      pitch: settings.pitch,
      volume: settings.volume,
      isActive: () => true,
    });
  };

  const testPronunciation = () => {
    const activeVoice = findBestVoice(voices, settings.voiceURI);
    const letters = (['A', 'B', 'C', 'D', 'E'] as const)
      .map((k) => settings.pronunciationMap[k])
      .join('. ');
    const multi = answerToSpokenText(
      ['B', 'C'],
      settings.pronunciationMap,
      settings.connectorWord,
      settings.anyOptionWording,
    );
    void speakUtterance({
      text: `${letters}. Example: Question 3. ${multi}.`,
      voice: activeVoice,
      rate: settings.rate,
      pitch: settings.pitch,
      volume: settings.volume,
      isActive: () => true,
    });
  };

  const saveCustomProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newProfileName.trim();
    if (!name) return;
    const newProfile: VoiceProfile = {
      id: `custom-${Date.now()}`,
      name,
      voiceURI: settings.voiceURI,
      rate: settings.rate,
      pitch: settings.pitch,
      volume: settings.volume,
      isBuiltin: false,
    };
    onUpdateSettings({
      profiles: [...settings.profiles, newProfile],
      activeProfileId: newProfile.id,
    });
    setNewProfileName('');
  };

  const updateCurrentProfile = () => {
    const updated = settings.profiles.map((p) =>
      p.id === settings.activeProfileId
        ? {
            ...p,
            voiceURI: settings.voiceURI,
            rate: settings.rate,
            pitch: settings.pitch,
            volume: settings.volume,
          }
        : p,
    );
    onUpdateSettings({ profiles: updated });
  };

  const deleteCustomProfile = (id: string) => {
    const next = settings.profiles.filter((p) => p.id !== id);
    onUpdateSettings({
      profiles: next,
      activeProfileId: settings.activeProfileId === id ? next[0]?.id ?? 'teacher' : settings.activeProfileId,
    });
  };

  // WCAG AA check for custom colours
  const customBgContrast = getContrastRatio(settings.customColours.background, settings.customColours.text);
  const customSurfaceContrast = getContrastRatio(settings.customColours.surface, settings.customColours.text);
  const contrastFails = Math.min(customBgContrast, customSurfaceContrast) < 4.5;

  const autoFixContrast = () => {
    const fixedText = suggestAccessibleText(
      settings.customColours.surface,
      settings.customColours.text,
    );
    onUpdateSettings({
      customColours: {
        ...settings.customColours,
        text: fixedText,
      },
    });
  };

  const resetCustomToPreset = () => {
    const scheme = COLOUR_SCHEMES.find((s) => s.id === settings.schemeId) ?? COLOUR_SCHEMES[0];
    const p = settings.themeMode === 'dark' ? scheme.dark : scheme.light;
    onUpdateSettings({
      useCustomColours: false,
      customColours: {
        primary: p.primary,
        accent: p.accent,
        background: p.bg,
        surface: p.surface,
        text: p.text,
      },
    });
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'voice', label: 'Voice' },
    { id: 'speed', label: 'Speed & Pace' },
    { id: 'style', label: 'Call-out Style' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'display', label: 'Display & Behaviour' },
    { id: 'data', label: 'Data' },
    { id: 'advanced', label: 'Advanced' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-[min(60rem,96vw)] flex-col overflow-hidden rounded-2xl border shadow-xl"
        style={{ backgroundColor: 'var(--vm-bg)', borderColor: 'var(--vm-border)', color: 'var(--vm-text)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-4 border-b px-4 py-3.5 sm:px-6"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <h2 id="vm-settings-title" className="font-display text-lg font-bold sm:text-xl">
            Settings &amp; Customisation
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border"
            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="flex gap-1 overflow-x-auto border-b px-4 py-2 sm:px-6"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
          role="tablist"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] shrink-0 rounded-lg border px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                activeTab === tab.id ? 'vm-chip-active' : 'border-transparent'
              }`}
              style={
                activeTab === tab.id
                  ? undefined
                  : { color: 'var(--vm-text-muted)' }
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          {/* TAB 1: VOICE */}
          {activeTab === 'voice' && (
            <div className="space-y-6">
              {/* Profiles */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">Voice profiles</h3>
                    <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Switch profiles mid-marking without losing your place.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={updateCurrentProfile}
                    className="min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold"
                    style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }}
                  >
                    Update active profile
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {settings.profiles.map((p) => {
                    const active = settings.activeProfileId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                          active ? 'vm-chip-active' : ''
                        }`}
                        style={
                          active
                            ? undefined
                            : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }
                        }
                      >
                        <button
                          type="button"
                          onClick={() => onApplyProfile(p)}
                          className="flex-1 text-left"
                        >
                          <div className="text-sm font-bold">{p.name}</div>
                          <div className="font-mono-num text-xs opacity-80">
                            {p.rate.toFixed(2)}× · pitch {p.pitch.toFixed(2)} · vol {Math.round(p.volume * 100)}%
                          </div>
                        </button>
                        {!p.isBuiltin && (
                          <button
                            type="button"
                            onClick={() => deleteCustomProfile(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-2 opacity-80 hover:opacity-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <form onSubmit={saveCustomProfile} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="Save current voice settings as profile name…"
                    className="min-h-[44px] flex-1 rounded-lg border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--vm-surface)',
                      borderColor: 'var(--vm-border)',
                      color: 'var(--vm-text)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!newProfileName.trim()}
                    className="vm-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-45"
                  >
                    <Plus className="h-4 w-4" />
                    Save profile
                  </button>
                </form>
              </section>

              {/* Pitch & Volume */}
              <section
                className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <label htmlFor="vm-pitch-slider" className="font-semibold">
                      Pitch
                    </label>
                    <span className="font-mono-num font-bold">{settings.pitch.toFixed(2)}</span>
                  </div>
                  <input
                    id="vm-pitch-slider"
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={settings.pitch}
                    onChange={(e) => onUpdateSettings({ pitch: parseFloat(e.target.value) })}
                    className="vm-slider w-full"
                  />
                  <p className="mt-1.5 text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                    Note: some online/cloud voices ignore pitch adjustments.
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <label htmlFor="vm-volume-slider" className="font-semibold">
                      Volume
                    </label>
                    <span className="font-mono-num font-bold">{Math.round(settings.volume * 100)}%</span>
                  </div>
                  <input
                    id="vm-volume-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.volume}
                    onChange={(e) => onUpdateSettings({ volume: parseFloat(e.target.value) })}
                    className="vm-slider w-full"
                  />
                </div>
              </section>

              {/* Voice Picker */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">Voice picker</h3>
                    <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Star favourites to pin them to the top.
                    </p>
                  </div>
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={settings.showAllLanguages}
                      onChange={(e) => onUpdateSettings({ showAllLanguages: e.target.checked })}
                      className="h-4 w-4 accent-[var(--vm-primary)]"
                    />
                    Show all languages
                  </label>
                </div>

                {!speechAvailable ? (
                  <div
                    className="rounded-xl border p-4 text-sm"
                    style={{ backgroundColor: 'var(--vm-surface)', borderColor: '#dc2626' }}
                  >
                    Speech synthesis is not supported in this browser. Try Chrome, Edge, or Safari to hear spoken answers; you can still read answers on screen.
                  </div>
                ) : groupedVoices.length === 0 ? (
                  <div
                    className="rounded-xl border p-4 text-sm space-y-2"
                    style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
                  >
                    <p className="font-semibold">
                      {voicesLoaded ? 'No matching voices found in this browser.' : 'Loading device voices…'}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Troubleshooting: toggle "Show all languages" above, or install English Text-to-Speech voices in your device’s Language &amp; Speech settings and reload the page.
                    </p>
                  </div>
                ) : (
                  <div
                    className="max-h-72 space-y-4 overflow-y-auto rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
                  >
                    {groupedVoices.map((group) => (
                      <div key={group.id} className="space-y-1.5">
                        <div className="px-1 text-xs font-bold" style={{ color: 'var(--vm-text-muted)' }}>
                          {group.label}
                        </div>
                        <div className="space-y-1">
                          {group.voices.map((v) => {
                            const selected = settings.voiceURI === v.voiceURI;
                            const isFav = settings.favouriteVoices.includes(v.voiceURI);
                            return (
                              <div
                                key={v.voiceURI}
                                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                                  selected ? 'vm-chip-active' : ''
                                }`}
                                style={
                                  selected
                                    ? undefined
                                    : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                                }
                              >
                                <button
                                  type="button"
                                  onClick={() => onUpdateSettings({ voiceURI: v.voiceURI })}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <div className="truncate text-sm font-semibold">{v.name}</div>
                                  <div className="text-xs opacity-80">
                                    {v.lang} · {v.localService ? 'Local (offline)' : 'Online'}
                                  </div>
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => previewVoice(v)}
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold"
                                    style={{
                                      borderColor: 'var(--vm-border)',
                                      backgroundColor: 'var(--vm-surface)',
                                      color: 'var(--vm-text)',
                                    }}
                                  >
                                    <Play className="h-3 w-3" /> Preview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleFavouriteVoice(v.voiceURI)}
                                    aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
                                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md border"
                                    style={{
                                      borderColor: 'var(--vm-border)',
                                      backgroundColor: 'var(--vm-surface)',
                                      color: isFav ? '#eab308' : 'var(--vm-text-muted)',
                                    }}
                                  >
                                    <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Voice Rotation */}
              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">Voice rotation</h3>
                    <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Alternate between two voices to keep focus sharp during long scripts.
                    </p>
                  </div>
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={settings.voiceRotationEnabled}
                      onChange={(e) => onUpdateSettings({ voiceRotationEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[var(--vm-primary)]"
                    />
                    Enable rotation
                  </label>
                </div>
                {settings.voiceRotationEnabled && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                        Second voice
                      </label>
                      <select
                        value={settings.secondaryVoiceURI}
                        onChange={(e) => onUpdateSettings({ secondaryVoiceURI: e.target.value })}
                        className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
                        style={{
                          backgroundColor: 'var(--vm-surface-2)',
                          borderColor: 'var(--vm-border)',
                          color: 'var(--vm-text)',
                        }}
                      >
                        <option value="">Auto-pick another voice</option>
                        {voices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                        Alternate every
                      </label>
                      <select
                        value={settings.voiceRotationEveryN}
                        onChange={(e) => onUpdateSettings({ voiceRotationEveryN: Number(e.target.value) })}
                        className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
                        style={{
                          backgroundColor: 'var(--vm-surface-2)',
                          borderColor: 'var(--vm-border)',
                          color: 'var(--vm-text)',
                        }}
                      >
                        <option value={1}>Every question</option>
                        <option value={5}>Every 5 questions</option>
                        <option value={10}>Every 10 questions</option>
                      </select>
                    </div>
                  </div>
                )}
              </section>

              {/* Pronunciation Map */}
              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">Pronunciation map</h3>
                    <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Fixes engines that mispronounce single letters (e.g. "A" as "uh"). Screen always shows the real letter.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={testPronunciation}
                      className="vm-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <Volume2 className="h-4 w-4" />
                      Test pronunciation
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ pronunciationMap: { ...DEFAULT_PRONUNCIATION_MAP } })}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {(['A', 'B', 'C', 'D', 'E'] as (keyof PronunciationMap)[]).map((letter) => (
                    <div key={letter}>
                      <label className="mb-1 block font-mono-num text-xs font-bold">
                        Option {letter}
                      </label>
                      <input
                        type="text"
                        value={settings.pronunciationMap[letter]}
                        onChange={(e) =>
                          onUpdateSettings({
                            pronunciationMap: {
                              ...settings.pronunciationMap,
                              [letter]: e.target.value,
                            },
                          })
                        }
                        className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm font-medium"
                        style={{
                          backgroundColor: 'var(--vm-surface-2)',
                          borderColor: 'var(--vm-border)',
                          color: 'var(--vm-text)',
                        }}
                      />
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: SPEED & PACE */}
          {activeTab === 'speed' && (
            <div className="space-y-5">
              <section
                className="space-y-4 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <h3 className="font-display text-base font-bold">Pace presets</h3>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(PACE_MAP) as Exclude<PacePreset, 'custom'>[]).map((key) => {
                    const active = settings.pacePreset === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            pacePreset: key,
                            rate: PACE_MAP[key].rate,
                            gapSeconds: PACE_MAP[key].gap,
                          })
                        }
                        className={`min-h-[44px] rounded-lg border px-4 py-2 text-sm font-semibold ${
                          active ? 'vm-chip-active' : ''
                        }`}
                        style={
                          active
                            ? undefined
                            : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                        }
                      >
                        {PACE_MAP[key].label} ({PACE_MAP[key].rate}× · {PACE_MAP[key].gap}s)
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-5 pt-2 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <label htmlFor="vm-settings-rate" className="font-semibold">
                        Voice speed
                      </label>
                      <span className="font-mono-num font-bold">{settings.rate.toFixed(2)}×</span>
                    </div>
                    <input
                      id="vm-settings-rate"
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
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <label htmlFor="vm-settings-gap" className="font-semibold">
                        Gap between calls
                      </label>
                      <span className="font-mono-num font-bold">{settings.gapSeconds.toFixed(1)} s</span>
                    </div>
                    <input
                      id="vm-settings-gap"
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
                </div>
              </section>

              <section
                className="grid gap-4 rounded-xl border p-4 sm:grid-cols-3"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div>
                  <label className="mb-1.5 block text-sm font-semibold">Start countdown</label>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ countdownEnabled: !settings.countdownEnabled })}
                    className={`min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm font-semibold ${
                      settings.countdownEnabled ? 'vm-chip-active' : ''
                    }`}
                    style={
                      settings.countdownEnabled
                        ? undefined
                        : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                    }
                  >
                    {settings.countdownEnabled ? 'On ("3… 2… 1…")' : 'Off'}
                  </button>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold">Checkpoint announcements</label>
                  <select
                    value={settings.checkpointInterval}
                    onChange={(e) =>
                      onUpdateSettings({ checkpointInterval: Number(e.target.value) as 0 | 5 | 10 })
                    }
                    className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm font-medium"
                    style={{
                      backgroundColor: 'var(--vm-surface-2)',
                      borderColor: 'var(--vm-border)',
                      color: 'var(--vm-text)',
                    }}
                  >
                    <option value={0}>Off</option>
                    <option value={5}>Every 5th question</option>
                    <option value={10}>Every 10th question</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold">Repeat each call</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([1, 2, 3] as (1 | 2 | 3)[]).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => onUpdateSettings({ repeatCount: cnt })}
                        className={`min-h-[44px] rounded-lg border font-mono-num text-sm font-bold ${
                          settings.repeatCount === cnt ? 'vm-chip-active' : ''
                        }`}
                        style={
                          settings.repeatCount === cnt
                            ? undefined
                            : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                        }
                      >
                        {cnt}×
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: CALL-OUT STYLE */}
          {activeTab === 'style' && (
            <div className="space-y-5">
              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <h3 className="font-display text-base font-bold">Call-out template</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      { id: 'full', name: 'Full', ex: 'Question {n}. {answer}.' },
                      { id: 'short', name: 'Short', ex: '{n}. {answer}.' },
                      { id: 'letters', name: 'Letters only', ex: '{answer}.' },
                      { id: 'custom', name: 'Custom', ex: settings.customTemplate },
                    ] as { id: CalloutStyle; name: string; ex: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onUpdateSettings({ calloutStyle: st.id })}
                      className={`min-h-[56px] rounded-xl border p-3 text-left ${
                        settings.calloutStyle === st.id ? 'vm-chip-active' : ''
                      }`}
                      style={
                        settings.calloutStyle === st.id
                          ? undefined
                          : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                      }
                    >
                      <div className="text-sm font-bold">{st.name}</div>
                      <div className="font-mono-num text-xs opacity-80">{st.ex}</div>
                    </button>
                  ))}
                </div>

                {settings.calloutStyle === 'custom' && (
                  <div className="pt-2">
                    <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                      Custom template (use {'{n}'} for number and {'{answer}'} for option)
                    </label>
                    <input
                      type="text"
                      value={settings.customTemplate}
                      onChange={(e) => onUpdateSettings({ customTemplate: e.target.value })}
                      className="min-h-[44px] w-full rounded-lg border px-3 py-2 font-mono-num text-sm"
                      style={{
                        backgroundColor: 'var(--vm-surface-2)',
                        borderColor: 'var(--vm-border)',
                        color: 'var(--vm-text)',
                      }}
                    />
                  </div>
                )}
              </section>

              <section
                className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div>
                  <label className="mb-1.5 block text-sm font-semibold">
                    Multi-option connector word
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['or', 'and', 'either'] as ConnectorWord[]).map((word) => (
                      <button
                        key={word}
                        type="button"
                        onClick={() => onUpdateSettings({ connectorWord: word })}
                        className={`min-h-[44px] rounded-lg border text-sm font-semibold capitalize ${
                          settings.connectorWord === word ? 'vm-chip-active' : ''
                        }`}
                        style={
                          settings.connectorWord === word
                            ? undefined
                            : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                        }
                      >
                        {word}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold">
                    Wording for ANY / BONUS
                  </label>
                  <input
                    type="text"
                    value={settings.anyOptionWording}
                    onChange={(e) => onUpdateSettings({ anyOptionWording: e.target.value })}
                    className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--vm-surface-2)',
                      borderColor: 'var(--vm-border)',
                      color: 'var(--vm-text)',
                    }}
                  />
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: APPEARANCE */}
          {activeTab === 'appearance' && (
            <div className="space-y-6">
              {/* Theme Mode */}
              <section className="space-y-2.5">
                <h3 className="font-display text-base font-bold">Theme mode</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'light', label: 'Light' },
                      { id: 'dark', label: 'Dark' },
                      { id: 'system', label: 'System' },
                      { id: 'high-contrast', label: 'High-contrast' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ themeMode: m.id })}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold ${
                        settings.themeMode === m.id ? 'vm-chip-active' : ''
                      }`}
                      style={
                        settings.themeMode === m.id
                          ? undefined
                          : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }
                      }
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Colour Schemes */}
              <section className="space-y-2.5">
                <h3 className="font-display text-base font-bold">Colour scheme</h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                  {COLOUR_SCHEMES.map((scheme) => {
                    const active = !settings.useCustomColours && settings.schemeId === scheme.id;
                    const preview = settings.themeMode === 'dark' ? scheme.dark : scheme.light;
                    return (
                      <button
                        key={scheme.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            schemeId: scheme.id,
                            useCustomColours: false,
                          })
                        }
                        className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all ${
                          active ? 'ring-2 ring-[var(--vm-primary)]' : ''
                        }`}
                        style={{
                          backgroundColor: preview.surface,
                          borderColor: active ? preview.primary : preview.border,
                          color: preview.text,
                        }}
                      >
                        <div className="flex w-full items-center gap-1.5">
                          <span
                            className="h-5 w-5 rounded-full border"
                            style={{ backgroundColor: preview.primary, borderColor: preview.border }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border"
                            style={{ backgroundColor: preview.accent, borderColor: preview.border }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border"
                            style={{ backgroundColor: preview.bg, borderColor: preview.border }}
                          />
                          {active && <Check className="ml-auto h-4 w-4" style={{ color: preview.primary }} />}
                        </div>
                        <span className="text-xs font-bold leading-tight">{scheme.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Custom Colours */}
              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">Custom colours</h3>
                    <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Pick your own palette or tweak any hex code.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={settings.useCustomColours}
                        onChange={(e) => onUpdateSettings({ useCustomColours: e.target.checked })}
                        className="h-4 w-4 accent-[var(--vm-primary)]"
                      />
                      Use custom colours
                    </label>
                    <button
                      type="button"
                      onClick={resetCustomToPreset}
                      className="min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      Reset to preset
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {(
                    [
                      ['primary', 'Primary'],
                      ['accent', 'Accent'],
                      ['background', 'Background'],
                      ['surface', 'Surface'],
                      ['text', 'Text'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                        {label}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={settings.customColours[key]}
                          onChange={(e) =>
                            onUpdateSettings({
                              useCustomColours: true,
                              customColours: {
                                ...settings.customColours,
                                [key]: e.target.value,
                              },
                            })
                          }
                          aria-label={`${label} colour picker`}
                          className="h-10 w-10 shrink-0 cursor-pointer rounded border p-0.5"
                          style={{ borderColor: 'var(--vm-border)' }}
                        />
                        <input
                          type="text"
                          value={settings.customColours[key]}
                          onChange={(e) =>
                            onUpdateSettings({
                              useCustomColours: true,
                              customColours: {
                                ...settings.customColours,
                                [key]: e.target.value,
                              },
                            })
                          }
                          className="min-h-[40px] w-full rounded-lg border px-2 font-mono-num text-xs"
                          style={{
                            backgroundColor: 'var(--vm-surface-2)',
                            borderColor: 'var(--vm-border)',
                            color: 'var(--vm-text)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {settings.useCustomColours && contrastFails && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"
                    style={{ borderColor: '#dc2626', backgroundColor: 'var(--vm-surface-2)' }}
                  >
                    <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        Contrast ratio ({Math.min(customBgContrast, customSurfaceContrast).toFixed(1)}:1) is below WCAG AA (4.5:1).
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={autoFixContrast}
                      className="vm-btn-primary rounded-md px-3 py-1.5 text-xs font-semibold"
                    >
                      Auto-fix text contrast
                    </button>
                  </div>
                )}
              </section>

              {/* Colour Implementation Style */}
              <section className="space-y-2.5">
                <h3 className="font-display text-base font-bold">Colour implementation style</h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      { id: 'solid', name: 'Solid', desc: 'Flat colour fills' },
                      { id: 'soft-tint', name: 'Soft tint', desc: 'Tinted surfaces & borders' },
                      { id: 'gradient', name: 'Gradient', desc: 'Gradient stage & buttons' },
                      { id: 'minimal-outline', name: 'Minimal outline', desc: 'Neutral with coloured outlines' },
                    ] as { id: ColourStyle; name: string; desc: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onUpdateSettings({ colourStyle: st.id })}
                      className={`min-h-[60px] rounded-xl border p-3 text-left ${
                        settings.colourStyle === st.id ? 'vm-chip-active' : ''
                      }`}
                      style={
                        settings.colourStyle === st.id
                          ? undefined
                          : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }
                      }
                    >
                      <div className="text-sm font-bold">{st.name}</div>
                      <div className="text-xs opacity-80">{st.desc}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Scale, Density, Letter Colours, Reduced Motion */}
              <section
                className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <label htmlFor="vm-ui-scale" className="font-semibold">
                      Font size / UI scale
                    </label>
                    <span className="font-mono-num font-bold">{settings.uiScale}%</span>
                  </div>
                  <input
                    id="vm-ui-scale"
                    type="range"
                    min={80}
                    max={160}
                    step={5}
                    value={settings.uiScale}
                    onChange={(e) => onUpdateSettings({ uiScale: Number(e.target.value) })}
                    className="vm-slider w-full"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold">Layout density</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['comfortable', 'compact'] as Density[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onUpdateSettings({ density: d })}
                        className={`min-h-[44px] rounded-lg border text-sm font-semibold capitalize ${
                          settings.density === d ? 'vm-chip-active' : ''
                        }`}
                        style={
                          settings.density === d
                            ? undefined
                            : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                        }
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={settings.letterColourCoding}
                    onChange={(e) => onUpdateSettings({ letterColourCoding: e.target.checked })}
                    className="h-4 w-4 accent-[var(--vm-primary)]"
                  />
                  Answer-letter colour coding (A–E)
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={settings.reduceAnimations}
                    onChange={(e) => onUpdateSettings({ reduceAnimations: e.target.checked })}
                    className="h-4 w-4 accent-[var(--vm-primary)]"
                  />
                  Reduce animations
                </label>
              </section>

              {/* Layout Mode */}
              <section
                className="space-y-2.5 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div>
                  <h3 className="font-display text-base font-bold">Layout</h3>
                  <p className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                    Auto adapts to your screen size and aspect ratio; choose another option to force a layout.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'phone', label: 'Phone' },
                      { id: 'laptop', label: 'Laptop' },
                      { id: 'ultrawide', label: 'Ultrawide' },
                    ] as { id: LayoutMode; label: string }[]
                  ).map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => onUpdateSettings({ layoutMode: lm.id })}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold ${
                        settings.layoutMode === lm.id ? 'vm-chip-active' : ''
                      }`}
                      style={
                        settings.layoutMode === lm.id
                          ? undefined
                          : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                      }
                    >
                      {lm.label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB 5: DISPLAY & BEHAVIOUR */}
          {activeTab === 'display' && (
            <div className="space-y-5">
              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <h3 className="font-display text-base font-bold">Answer visibility on stage</h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'show', label: 'Show answers on screen' },
                      { id: 'hide', label: 'Hide answers (voice only)' },
                      { id: 'after-spoken', label: 'Show after spoken' },
                    ] as { id: AnswerVisibility; label: string }[]
                  ).map((vis) => (
                    <button
                      key={vis.id}
                      type="button"
                      onClick={() => onUpdateSettings({ answerVisibility: vis.id })}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold ${
                        settings.answerVisibility === vis.id ? 'vm-chip-active' : ''
                      }`}
                      style={
                        settings.answerVisibility === vis.id
                          ? undefined
                          : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                      }
                    >
                      {vis.label}
                    </button>
                  ))}
                </div>
              </section>

              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <h3 className="font-display text-base font-bold">Default playback mode</h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'auto', label: 'Auto-run' },
                      { id: 'step', label: 'Step mode (wait for Next)' },
                      { id: 'loop', label: 'Loop range' },
                    ] as { id: PlaybackMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ playbackMode: m.id })}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold ${
                        settings.playbackMode === m.id ? 'vm-chip-active' : ''
                      }`}
                      style={
                        settings.playbackMode === m.id
                          ? undefined
                          : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                      }
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </section>

              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">Show answer grid</div>
                    <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Tap any question tile to jump and speak it immediately.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showAnswerGrid}
                    onChange={(e) => onUpdateSettings({ showAnswerGrid: e.target.checked })}
                    className="h-5 w-5 accent-[var(--vm-primary)]"
                  />
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--vm-border)' }}>
                  <div>
                    <div className="text-sm font-semibold">Fit all questions on one screen</div>
                    <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Automatically sizes tiles so up to 50 questions fill the grid with no scrolling.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.fitAllQuestions}
                    onChange={(e) => onUpdateSettings({ fitAllQuestions: e.target.checked })}
                    className="h-5 w-5 accent-[var(--vm-primary)]"
                  />
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--vm-border)' }}>
                  <div>
                    <div className="text-sm font-semibold">Enable script marking tally (✓ / ✗)</div>
                    <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Track correct/wrong answers for the current student script with a running score.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.markingTallyEnabled}
                    onChange={(e) => onUpdateSettings({ markingTallyEnabled: e.target.checked })}
                    className="h-5 w-5 accent-[var(--vm-primary)]"
                  />
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--vm-border)' }}>
                  <div>
                    <div className="text-sm font-semibold">Keep screen awake while marking</div>
                    <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      {wakeLockSupported
                        ? wakeLockError || 'Prevents your phone or tablet screen from sleeping during playback.'
                        : 'Screen Wake Lock is not supported in this browser.'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!wakeLockSupported}
                    checked={settings.keepScreenAwake}
                    onChange={(e) => onUpdateSettings({ keepScreenAwake: e.target.checked })}
                    className="h-5 w-5 accent-[var(--vm-primary)]"
                  />
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--vm-border)' }}>
                  <div>
                    <div className="text-sm font-semibold">Headset &amp; lock-screen controls (Media Session)</div>
                    <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Use Bluetooth earpiece buttons for Play, Pause, Next and Previous where supported.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.headsetControlsEnabled}
                    onChange={(e) => onUpdateSettings({ headsetControlsEnabled: e.target.checked })}
                    className="h-5 w-5 accent-[var(--vm-primary)]"
                  />
                </label>
              </section>
            </div>
          )}

          {/* TAB 6: DATA */}
          {activeTab === 'data' && (
            <div className="space-y-6">
              <section className="space-y-3">
                <h3 className="font-display text-base font-bold">Manage imported classes ({classes.length})</h3>
                {classes.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--vm-text-muted)' }}>
                    No classes imported yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {classes.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                        style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
                      >
                        <div className="min-w-0 flex-1">
                          {renamingId === cls.id ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                className="min-h-[38px] rounded border px-2.5 text-sm font-semibold"
                                style={{
                                  backgroundColor: 'var(--vm-surface-2)',
                                  borderColor: 'var(--vm-primary)',
                                  color: 'var(--vm-text)',
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameText.trim()) onRenameClass(cls.id, renameText.trim());
                                  setRenamingId(null);
                                }}
                                className="vm-btn-primary rounded px-3 py-1.5 text-xs font-semibold"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div>
                              <div className="font-semibold">
                                {cls.className}{' '}
                                {cls.hidden && (
                                  <span className="text-xs font-normal" style={{ color: 'var(--vm-text-muted)' }}>
                                    (Hidden)
                                  </span>
                                )}
                              </div>
                              <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                                {cls.subject ? `${cls.subject} · ` : ''}
                                {cls.questions.length} questions
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(cls.id);
                              setRenameText(cls.className);
                            }}
                            title="Rename class"
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border"
                            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleHideClass(cls.id)}
                            title={cls.hidden ? 'Show class' : 'Hide class'}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border"
                            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                          >
                            {cls.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadFile(
                                `${cls.className}.md`,
                                exportClassToMarkdown(cls),
                                'text/markdown;charset=utf-8',
                              )
                            }
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold"
                            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                          >
                            <Download className="h-3.5 w-3.5" /> .md
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadFile(
                                `${cls.className}.json`,
                                exportClassToJson(cls),
                                'application/json;charset=utf-8',
                              )
                            }
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold"
                            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                          >
                            <Download className="h-3.5 w-3.5" /> .json
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClass(cls.id)}
                            title="Delete class"
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border text-red-600 dark:text-red-400"
                            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <h3 className="font-display text-base font-bold">Settings backup &amp; reset</h3>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        'voicemark-settings.json',
                        JSON.stringify(settings, null, 2),
                        'application/json;charset=utf-8',
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold"
                    style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                  >
                    <Download className="h-4 w-4" />
                    Export all settings
                  </button>

                  <input
                    ref={importSettingsRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const parsed = JSON.parse(await file.text()) as Partial<AppSettings>;
                        onImportAllSettings(parsed);
                        setDataMessage('Settings imported successfully.');
                      } catch {
                        setDataMessage('Invalid settings JSON file.');
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => importSettingsRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold"
                    style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                  >
                    <Upload className="h-4 w-4" />
                    Import settings
                  </button>

                  {!confirmClearAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold text-red-600 dark:text-red-400"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      <Trash2 className="h-4 w-4" />
                      Clear all data
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                        Erase all classes &amp; settings?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllData();
                          setConfirmClearAll(false);
                          onClose();
                        }}
                        className="min-h-[40px] rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        Yes, clear everything
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-semibold"
                        style={{ borderColor: 'var(--vm-border)' }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
                {dataMessage && <p className="text-xs font-medium">{dataMessage}</p>}
              </section>
            </div>
          )}

          {/* TAB 7: ADVANCED */}
          {activeTab === 'advanced' && (
            <div className="space-y-5">
              <section
                className="space-y-3 rounded-xl border p-4"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">Layout check overlay</div>
                    <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                      Show viewport dimensions, aspect ratio, device pixel ratio, and active layout mode. (Also enabled by adding ?debug=1 to the URL.)
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.layoutDebugOverlay}
                    onChange={(e) => onUpdateSettings({ layoutDebugOverlay: e.target.checked })}
                    className="h-5 w-5 accent-[var(--vm-primary)]"
                  />
                </label>
              </section>

              <section
                className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                    Viewport resolution
                  </div>
                  <div className="font-mono-num text-base font-bold">
                    {viewportInfo.width} × {viewportInfo.height}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                    Aspect ratio &amp; scaling
                  </div>
                  <div className="font-mono-num text-base font-bold">
                    {viewportInfo.aspectRatio.toFixed(2)} · DPR {viewportInfo.dpr.toFixed(2)}×
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                    Active layout mode
                  </div>
                  <div className="font-mono-num text-base font-bold">
                    {resolvedLayout} ({settings.layoutMode === 'auto' ? 'Auto' : `Forced: ${settings.layoutMode}`})
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
