import { AppSettings, PronunciationMap, QuestionEntry } from '../types';

export interface VoiceGroup {
  id: string;
  label: string;
  voices: SpeechSynthesisVoice[];
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function groupVoices(
  voices: SpeechSynthesisVoice[],
  showAllLanguages: boolean,
  favouriteURIs: string[],
): VoiceGroup[] {
  const favSet = new Set(favouriteURIs);
  const filtered = showAllLanguages
    ? voices
    : voices.filter((v) => v.lang.toLowerCase().startsWith('en'));

  const favourites = filtered.filter((v) => favSet.has(v.voiceURI));
  const nonFav = filtered.filter((v) => !favSet.has(v.voiceURI));

  const buckets: { id: string; label: string; test: (lang: string) => boolean }[] = [
    { id: 'en-NG', label: 'Nigerian English (en-NG)', test: (l) => l === 'en-ng' },
    { id: 'en-GB', label: 'British English (en-GB)', test: (l) => l === 'en-gb' },
    { id: 'en-US', label: 'American English (en-US)', test: (l) => l === 'en-us' },
    { id: 'en-AU', label: 'Australian English (en-AU)', test: (l) => l === 'en-au' },
    { id: 'en-IN', label: 'Indian English (en-IN)', test: (l) => l === 'en-in' },
    { id: 'en-ZA', label: 'South African English (en-ZA)', test: (l) => l === 'en-za' },
    {
      id: 'en-other',
      label: 'Other English',
      test: (l) => l.startsWith('en'),
    },
    {
      id: 'other',
      label: 'Other Languages',
      test: () => true,
    },
  ];

  const groupedMap = new Map<string, SpeechSynthesisVoice[]>();
  for (const b of buckets) groupedMap.set(b.id, []);

  for (const voice of nonFav) {
    const langLower = voice.lang.toLowerCase().replace('_', '-');
    const bucket = buckets.find((b) => b.test(langLower))!;
    groupedMap.get(bucket.id)!.push(voice);
  }

  const groups: VoiceGroup[] = [];
  if (favourites.length > 0) {
    groups.push({ id: 'favourites', label: 'Favourites', voices: favourites });
  }
  for (const b of buckets) {
    const list = groupedMap.get(b.id) ?? [];
    if (list.length > 0) {
      groups.push({ id: b.id, label: b.label, voices: list });
    }
  }
  return groups;
}

export function findBestVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI?: string,
  preferredLangs?: string[],
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  if (preferredLangs && preferredLangs.length > 0) {
    for (const lang of preferredLangs) {
      const lower = lang.toLowerCase();
      const match = voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lower));
      if (match) return match;
    }
  }
  const enDefault =
    voices.find((v) => v.default && v.lang.toLowerCase().startsWith('en')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
    voices.find((v) => v.default) ??
    voices[0];
  return enDefault ?? null;
}

export function answerToSpokenText(
  answer: string[],
  pronunciationMap: PronunciationMap,
  connectorWord: 'or' | 'and' | 'either',
  anyOptionWording: string,
): string {
  if (answer.length === 0) return '';
  if (answer[0] === 'ANY') {
    return anyOptionWording.trim() || 'any option is accepted';
  }
  const spokenLetters = answer.map((letter) => {
    const upper = letter.toUpperCase() as keyof PronunciationMap;
    return pronunciationMap[upper] || letter;
  });

  if (spokenLetters.length === 1) return spokenLetters[0];
  if (connectorWord === 'either') {
    if (spokenLetters.length === 2) {
      return `either ${spokenLetters[0]} or ${spokenLetters[1]}`;
    }
    return `either ${spokenLetters.slice(0, -1).join(', ')} or ${spokenLetters[spokenLetters.length - 1]}`;
  }
  if (spokenLetters.length === 2) {
    return `${spokenLetters[0]} ${connectorWord} ${spokenLetters[1]}`;
  }
  return `${spokenLetters.slice(0, -1).join(', ')} ${connectorWord} ${spokenLetters[spokenLetters.length - 1]}`;
}

export function buildQuestionUtteranceText(
  question: QuestionEntry,
  settings: AppSettings,
): string {
  const spokenAnswer = answerToSpokenText(
    question.answer,
    settings.pronunciationMap,
    settings.connectorWord,
    settings.anyOptionWording,
  );

  const isCheckpoint =
    settings.checkpointInterval > 0 && question.number % settings.checkpointInterval === 0;

  let template = 'Question {n}. {answer}.';
  if (settings.calloutStyle === 'short') {
    template = '{n}. {answer}.';
  } else if (settings.calloutStyle === 'letters') {
    template = isCheckpoint ? 'Question {n}. {answer}.' : '{answer}.';
  } else if (settings.calloutStyle === 'custom') {
    template = settings.customTemplate || 'Question {n}. {answer}.';
    if (isCheckpoint && !template.includes('{n}')) {
      template = `Question {n}. ${template}`;
    }
  }

  return template
    .replace(/\{n\}/gi, String(question.number))
    .replace(/\{answer\}/gi, spokenAnswer)
    .replace(/\s+/g, ' ')
    .trim();
}

export type SpeakOutcome = 'completed' | 'cancelled' | 'error';

export function cancelSpeechQueue(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel quirks
  }
}

export function speakUtterance(options: {
  text: string;
  voice: SpeechSynthesisVoice | null;
  rate: number;
  pitch: number;
  volume: number;
  isActive: () => boolean;
}): Promise<SpeakOutcome> {
  return new Promise((resolve) => {
    if (!isSpeechSupported() || !options.text.trim()) {
      resolve('error');
      return;
    }

    cancelSpeechQueue();

    const utterance = new SpeechSynthesisUtterance(options.text);
    if (options.voice) {
      utterance.voice = options.voice;
      utterance.lang = options.voice.lang;
    }
    utterance.rate = Math.min(2.5, Math.max(0.5, options.rate));
    utterance.pitch = Math.min(2, Math.max(0.5, options.pitch));
    utterance.volume = Math.min(1, Math.max(0, options.volume));

    let settled = false;
    const finish = (outcome: SpeakOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      resolve(outcome);
    };

    // Safety timeout in case browser speechSynthesis stalls silently
    const estimatedMs = Math.max(4000, (options.text.length * 140) / utterance.rate + 4000);
    const safetyTimer = window.setTimeout(() => {
      if (!options.isActive()) {
        finish('cancelled');
      } else {
        finish('completed');
      }
    }, estimatedMs);

    utterance.onend = () => {
      finish(options.isActive() ? 'completed' : 'cancelled');
    };

    utterance.onerror = (ev) => {
      const err = (ev as SpeechSynthesisErrorEvent).error;
      if (err === 'interrupted' || err === 'canceled' || !options.isActive()) {
        finish('cancelled');
      } else {
        finish('error');
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish('error');
    }
  });
}

export function estimateRemainingSeconds(
  remainingCount: number,
  settings: AppSettings,
): number {
  if (remainingCount <= 0) return 0;
  // Base speaking duration per call at 1.0x depends on callout style
  const baseSpeakSec =
    settings.calloutStyle === 'letters'
      ? 0.75
      : settings.calloutStyle === 'short'
        ? 1.25
        : 1.65;
  const speakPerItem = (baseSpeakSec / Math.max(0.5, settings.rate)) * settings.repeatCount;
  const repeatInternalPause = settings.repeatCount > 1 ? (settings.repeatCount - 1) * 0.35 : 0;
  const gap = settings.playbackMode === 'step' ? 0 : settings.gapSeconds;
  return Math.round(remainingCount * (speakPerItem + repeatInternalPause) + Math.max(0, remainingCount - 1) * gap);
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0s';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}
