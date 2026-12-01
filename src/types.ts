export type OptionLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'ANY';

export interface QuestionEntry {
  number: number;
  answer: string[]; // e.g. ['B'] or ['B', 'C'] or ['ANY']
  raw?: string;
}

export interface ClassKey {
  id: string;
  className: string;
  subject?: string;
  questions: QuestionEntry[];
  hidden?: boolean;
  updatedAt: number;
  lastPosition?: number; // Question number last stopped at
}

export type PlaybackStatus =
  | 'idle'
  | 'countdown'
  | 'speaking'
  | 'waiting-gap'
  | 'paused'
  | 'waiting-step'
  | 'finished';

export type PlaybackMode = 'auto' | 'step' | 'loop';
export type RangeMode = 'all' | 'range' | 'single';
export type CalloutStyle = 'full' | 'short' | 'letters' | 'custom';
export type PacePreset = 'slow' | 'normal' | 'fast' | 'rapid' | 'custom';
export type AnswerVisibility = 'show' | 'hide' | 'after-spoken';
export type ThemeMode = 'light' | 'dark' | 'system' | 'high-contrast';
export type ColourStyle = 'solid' | 'soft-tint' | 'gradient' | 'minimal-outline';
export type Density = 'comfortable' | 'compact';
export type ConnectorWord = 'or' | 'and' | 'either';
export type LayoutMode = 'auto' | 'phone' | 'laptop' | 'ultrawide';
export type ResolvedLayoutMode =
  | 'narrow'
  | 'phone-portrait'
  | 'phone-landscape'
  | 'tablet'
  | 'laptop'
  | 'ultrawide';

export interface PronunciationMap {
  A: string;
  B: string;
  C: string;
  D: string;
  E: string;
}

export interface VoiceProfile {
  id: string;
  name: string;
  voiceURI: string;
  rate: number;
  pitch: number;
  volume: number;
  isBuiltin?: boolean;
  preferredLangs?: string[];
}

export interface CustomColours {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
}

export interface ColourScheme {
  id: string;
  name: string;
  light: {
    bg: string;
    surface: string;
    surface2: string;
    text: string;
    textMuted: string;
    primary: string;
    primaryContrast: string;
    accent: string;
    accentContrast: string;
    border: string;
  };
  dark: {
    bg: string;
    surface: string;
    surface2: string;
    text: string;
    textMuted: string;
    primary: string;
    primaryContrast: string;
    accent: string;
    accentContrast: string;
    border: string;
  };
}

export interface AppSettings {
  // Voice
  voiceURI: string;
  secondaryVoiceURI: string;
  voiceRotationEnabled: boolean;
  voiceRotationEveryN: number; // 1 = every question, N = every N questions
  activeProfileId: string;
  profiles: VoiceProfile[];
  pitch: number; // 0.5 - 2
  volume: number; // 0 - 1
  pronunciationMap: PronunciationMap;
  showAllLanguages: boolean;
  favouriteVoices: string[];

  // Speed & Pace
  rate: number; // 0.5 - 2.5
  gapSeconds: number; // 0.2 - 10
  pacePreset: PacePreset;
  countdownEnabled: boolean;
  checkpointInterval: 0 | 5 | 10;
  repeatCount: 1 | 2 | 3;

  // Call-out Style
  calloutStyle: CalloutStyle;
  customTemplate: string;
  connectorWord: ConnectorWord;
  anyOptionWording: string;

  // Appearance
  themeMode: ThemeMode;
  schemeId: string;
  useCustomColours: boolean;
  customColours: CustomColours;
  colourStyle: ColourStyle;
  letterColourCoding: boolean;
  uiScale: number; // 80 - 160
  density: Density;
  reduceAnimations: boolean;
  layoutMode: LayoutMode;

  // Display & Behaviour
  answerVisibility: AnswerVisibility;
  showAnswerGrid: boolean;
  fitAllQuestions: boolean;
  keepScreenAwake: boolean;
  playbackMode: PlaybackMode;
  markingTallyEnabled: boolean;
  headsetControlsEnabled: boolean;

  // Advanced
  layoutDebugOverlay: boolean;
}

export interface DuplicateGroup {
  number: number;
  occurrences: { id: string; answer: string[]; rawLine: string }[];
  selectedIndex: number;
}

export interface ParsedClassDraft {
  draftId: string;
  className: string;
  needsClassName: boolean;
  subject: string;
  questions: QuestionEntry[];
  missingNumbers: number[];
  duplicates: DuplicateGroup[];
  unreadableLines: string[];
  sourceName: string;
}

export type TallyValue = 'correct' | 'wrong';
export type TallyMap = Record<number, TallyValue>;
