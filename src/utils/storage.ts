import { AppSettings, ClassKey, PronunciationMap, VoiceProfile } from '../types';

const STORAGE_KEYS = {
  classes: 'voicemark_classes_v1',
  settings: 'voicemark_settings_v1',
  activeClassId: 'voicemark_active_class_v1',
};

export const DEFAULT_PRONUNCIATION_MAP: PronunciationMap = {
  A: 'Ay',
  B: 'Bee',
  C: 'See',
  D: 'Dee',
  E: 'Ee',
};

export const BUILTIN_VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'teacher',
    name: 'Teacher (clear & steady)',
    voiceURI: '',
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0,
    isBuiltin: true,
    preferredLangs: ['en-NG', 'en-GB', 'en'],
  },
  {
    id: 'newsreader',
    name: 'Newsreader (crisp)',
    voiceURI: '',
    rate: 1.15,
    pitch: 1.05,
    volume: 1.0,
    isBuiltin: true,
    preferredLangs: ['en-GB', 'en-US', 'en'],
  },
  {
    id: 'calm',
    name: 'Calm (slow & low)',
    voiceURI: '',
    rate: 0.85,
    pitch: 0.9,
    volume: 0.95,
    isBuiltin: true,
    preferredLangs: ['en-GB', 'en-NG', 'en'],
  },
  {
    id: 'energetic',
    name: 'Energetic (fast & bright)',
    voiceURI: '',
    rate: 1.35,
    pitch: 1.15,
    volume: 1.0,
    isBuiltin: true,
    preferredLangs: ['en-US', 'en-NG', 'en'],
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  voiceURI: '',
  secondaryVoiceURI: '',
  voiceRotationEnabled: false,
  voiceRotationEveryN: 1,
  activeProfileId: 'teacher',
  profiles: BUILTIN_VOICE_PROFILES,
  pitch: 1.0,
  volume: 1.0,
  pronunciationMap: { ...DEFAULT_PRONUNCIATION_MAP },
  showAllLanguages: false,
  favouriteVoices: [],

  rate: 1.0,
  gapSeconds: 1.5,
  pacePreset: 'normal',
  countdownEnabled: false,
  checkpointInterval: 5,
  repeatCount: 1,

  calloutStyle: 'full',
  customTemplate: 'Question {n}. {answer}.',
  connectorWord: 'or',
  anyOptionWording: 'any option is accepted',

  themeMode: 'system',
  schemeId: 'ocean-blue',
  useCustomColours: false,
  customColours: {
    primary: '#0369a1',
    accent: '#0284c7',
    background: '#f8fafc',
    surface: '#ffffff',
    text: '#0f172a',
  },
  colourStyle: 'solid',
  letterColourCoding: true,
  uiScale: 100,
  density: 'comfortable',
  reduceAnimations: false,
  layoutMode: 'auto',

  answerVisibility: 'show',
  showAnswerGrid: true,
  fitAllQuestions: true,
  keepScreenAwake: false,
  playbackMode: 'auto',
  markingTallyEnabled: false,
  headsetControlsEnabled: true,

  layoutDebugOverlay: false,
};

export function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeWriteStorage<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadClasses(): ClassKey[] {
  const data = safeReadStorage<ClassKey[]>(STORAGE_KEYS.classes, []);
  return Array.isArray(data) ? data : [];
}

export function saveClasses(classes: ClassKey[]): void {
  safeWriteStorage(STORAGE_KEYS.classes, classes);
}

export function loadActiveClassId(): string {
  return safeReadStorage<string>(STORAGE_KEYS.activeClassId, '');
}

export function saveActiveClassId(id: string): void {
  safeWriteStorage(STORAGE_KEYS.activeClassId, id);
}

export function loadSettings(): AppSettings {
  const stored = safeReadStorage<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
  const mergedProfiles =
    Array.isArray(stored.profiles) && stored.profiles.length > 0
      ? stored.profiles
      : BUILTIN_VOICE_PROFILES;

  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    pronunciationMap: {
      ...DEFAULT_PRONUNCIATION_MAP,
      ...(stored.pronunciationMap ?? {}),
    },
    customColours: {
      ...DEFAULT_SETTINGS.customColours,
      ...(stored.customColours ?? {}),
    },
    profiles: mergedProfiles,
    favouriteVoices: Array.isArray(stored.favouriteVoices) ? stored.favouriteVoices : [],
  };
}

export function saveSettings(settings: AppSettings): void {
  safeWriteStorage(STORAGE_KEYS.settings, settings);
}

export function clearAllVoiceMarkStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.classes);
    localStorage.removeItem(STORAGE_KEYS.settings);
    localStorage.removeItem(STORAGE_KEYS.activeClassId);
    localStorage.removeItem('voicemark_boot_theme_v1');
  } catch {
    // Ignore storage block
  }
}
