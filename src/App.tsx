import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HelpCircle,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { AnswerGrid } from './components/AnswerGrid';
import { CalloutStage } from './components/CalloutStage';
import { HelpModal } from './components/HelpModal';
import { ConflictResolution, ImportReviewView } from './components/ImportReviewView';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import { SpeedPanel } from './components/SpeedPanel';
import {
  AppSettings,
  ClassKey,
  ParsedClassDraft,
  PlaybackMode,
  PlaybackStatus,
  RangeMode,
  TallyMap,
  TallyValue,
  VoiceProfile,
} from './types';
import { resolveLayoutMode, useViewportInfo } from './utils/layout';
import {
  buildQuestionUtteranceText,
  cancelSpeechQueue,
  findBestVoice,
  isSpeechSupported,
  speakUtterance,
} from './utils/speech';
import {
  clearAllVoiceMarkStorage,
  DEFAULT_SETTINGS,
  loadActiveClassId,
  loadClasses,
  loadSettings,
  saveActiveClassId,
  saveClasses,
  saveSettings,
} from './utils/storage';
import { applyThemeToDocument, resolveEffectiveDark } from './utils/themes';

export default function App() {
  const [classes, setClasses] = useState<ClassKey[]>(() => loadClasses());
  const [activeClassId, setActiveClassId] = useState<string>(() => loadActiveClassId());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  // Fluid viewport & layout mode tracking (resizes, orientation, DPR changes)
  const viewportInfo = useViewportInfo();
  const resolvedLayout = useMemo(
    () => resolveLayoutMode(viewportInfo, settings.layoutMode),
    [viewportInfo, settings.layoutMode],
  );

  // URL ?debug=1 check
  const [urlDebugEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debug') === '1';
  });
  const [debugDismissed, setDebugDismissed] = useState(false);

  // Voices state
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const speechSupported = useMemo(() => isSpeechSupported(), []);

  // Playback state
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [countdownValue, setCountdownValue] = useState(3);
  const [hasSpokenCurrent, setHasSpokenCurrent] = useState(false);
  const [completedNumbers, setCompletedNumbers] = useState<Set<number>>(() => new Set());
  const [resumePromptPos, setResumePromptPos] = useState<number | null>(null);

  // Range state
  const [rangeMode, setRangeMode] = useState<RangeMode>('all');
  const [rangeFrom, setRangeFrom] = useState<number>(1);
  const [rangeTo, setRangeTo] = useState<number>(50);
  const [singleNumber, setSingleNumber] = useState<number>(1);

  // Marking tally (per session)
  const [tally, setTally] = useState<TallyMap>({});

  // Immersive & Fullscreen state
  const [immersiveView, setImmersiveView] = useState(false);
  const [immersiveControlsVisible, setImmersiveControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);
  const immersiveTimerRef = useRef<number | null>(null);

  // Phone portrait speed drawer toggle so bottom thumb bar remains compact
  const [mobileSpeedExpanded, setMobileSpeedExpanded] = useState(false);

  // Modals
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('voice');
  const [helpOpen, setHelpOpen] = useState(false);

  // Wake lock
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockError, setWakeLockError] = useState<string | null>(null);
  const wakeLockSentinelRef = useRef<WakeLockSentinel | null>(null);

  // Refs for queue-safe speech engine
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const playbackEpochRef = useRef(0);
  const gapTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const jumpInputRef = useRef<HTMLInputElement | null>(null);

  const clearPlaybackTimers = useCallback(() => {
    if (gapTimerRef.current !== null) {
      window.clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  // Visible classes & active class resolution
  const visibleClasses = useMemo(() => classes.filter((c) => !c.hidden), [classes]);

  const activeClass = useMemo(() => {
    const found = visibleClasses.find((c) => c.id === activeClassId);
    return found ?? visibleClasses[0] ?? null;
  }, [visibleClasses, activeClassId]);

  const uniqueClassGroups = useMemo(() => {
    const map = new Map<string, ClassKey[]>();
    for (const c of visibleClasses) {
      const list = map.get(c.className) ?? [];
      list.push(c);
      map.set(c.className, list);
    }
    return Array.from(map.entries()).map(([className, entries]) => ({
      className,
      entries,
    }));
  }, [visibleClasses]);

  const activeClassSiblings = useMemo(() => {
    if (!activeClass) return [];
    return visibleClasses.filter((c) => c.className === activeClass.className);
  }, [visibleClasses, activeClass]);

  const sortedQuestions = useMemo(() => {
    if (!activeClass) return [];
    return [...activeClass.questions].sort((a, b) => a.number - b.number);
  }, [activeClass]);

  const playList = useMemo(() => {
    if (sortedQuestions.length === 0) return [];
    if (rangeMode === 'all') return sortedQuestions;
    if (rangeMode === 'single') {
      const exact = sortedQuestions.find((q) => q.number === singleNumber);
      return exact ? [exact] : [sortedQuestions[0]];
    }
    const low = Math.min(rangeFrom, rangeTo);
    const high = Math.max(rangeFrom, rangeTo);
    const filtered = sortedQuestions.filter((q) => q.number >= low && q.number <= high);
    return filtered.length > 0 ? filtered : sortedQuestions;
  }, [sortedQuestions, rangeMode, rangeFrom, rangeTo, singleNumber]);

  const playListRef = useRef(playList);
  playListRef.current = playList;

  const currentQuestion = playList[currentIndex] ?? playList[0] ?? null;

  // Apply theme & persist settings
  useEffect(() => {
    applyThemeToDocument(settings);
    saveSettings(settings);
  }, [settings]);

  // Listen to system theme change
  useEffect(() => {
    if (settings.themeMode !== 'system') return;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = () => applyThemeToDocument(settingsRef.current);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings.themeMode]);

  // Persist classes & activeClassId
  useEffect(() => {
    saveClasses(classes);
  }, [classes]);

  useEffect(() => {
    if (activeClass) {
      saveActiveClassId(activeClass.id);
    }
  }, [activeClass]);

  // Fullscreen event listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    setFullscreenNotice(null);
    if (typeof document === 'undefined' || !document.fullscreenEnabled) {
      setFullscreenNotice('Full screen is not supported in this browser or window.');
      window.setTimeout(() => setFullscreenNotice(null), 4000);
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setFullscreenNotice('Full screen could not be entered (blocked by browser or embed).');
      window.setTimeout(() => setFullscreenNotice(null), 4000);
    }
  }, []);

  // Immersive controls fade-out after 3s of no movement; wake on mousemove, tap, or any key
  const wakeImmersiveControls = useCallback(() => {
    setImmersiveControlsVisible(true);
    if (immersiveTimerRef.current !== null) {
      window.clearTimeout(immersiveTimerRef.current);
    }
    immersiveTimerRef.current = window.setTimeout(() => {
      setImmersiveControlsVisible(false);
    }, 3000);
  }, []);

  useEffect(() => {
    if (!immersiveView) {
      if (immersiveTimerRef.current !== null) {
        window.clearTimeout(immersiveTimerRef.current);
        immersiveTimerRef.current = null;
      }
      setImmersiveControlsVisible(true);
      return;
    }

    wakeImmersiveControls();
    const onActivity = () => wakeImmersiveControls();
    window.addEventListener('mousemove', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });

    return () => {
      if (immersiveTimerRef.current !== null) {
        window.clearTimeout(immersiveTimerRef.current);
        immersiveTimerRef.current = null;
      }
      window.removeEventListener('mousemove', onActivity);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [immersiveView, wakeImmersiveControls]);

  // Load speech voices
  useEffect(() => {
    if (!speechSupported) {
      setVoicesLoaded(true);
      return;
    }
    const refreshVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        setVoices(list);
        setVoicesLoaded(true);
      }
    };
    refreshVoices();
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);

    let attempts = 0;
    const poll = window.setInterval(() => {
      attempts += 1;
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0 || attempts >= 16) {
        if (list.length > 0) setVoices(list);
        setVoicesLoaded(true);
        window.clearInterval(poll);
      }
    }, 250);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
      window.clearInterval(poll);
    };
  }, [speechSupported]);

  // Initialise range bounds & check resume prompt when activeClass changes
  const prevActiveIdRef = useRef<string>('');
  useEffect(() => {
    if (!activeClass) return;
    if (prevActiveIdRef.current !== activeClass.id) {
      prevActiveIdRef.current = activeClass.id;
      playbackEpochRef.current += 1;
      clearPlaybackTimers();
      cancelSpeechQueue();
      setStatus('idle');
      setCurrentIndex(0);
      setHasSpokenCurrent(false);
      setCompletedNumbers(new Set());
      setTally({});

      const nums = activeClass.questions.map((q) => q.number).sort((a, b) => a - b);
      if (nums.length > 0) {
        setRangeFrom(nums[0]);
        setRangeTo(nums[nums.length - 1]);
        setSingleNumber(nums[0]);
        if (
          activeClass.lastPosition &&
          activeClass.lastPosition > nums[0] &&
          nums.includes(activeClass.lastPosition)
        ) {
          setResumePromptPos(activeClass.lastPosition);
        } else {
          setResumePromptPos(null);
        }
      } else {
        setResumePromptPos(null);
      }
    }
  }, [activeClass, clearPlaybackTimers]);

  useEffect(() => {
    if (playList.length > 0 && currentIndex >= playList.length) {
      setCurrentIndex(0);
    }
  }, [playList.length, currentIndex]);

  const recordPosition = useCallback((classId: string, qNumber: number) => {
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, lastPosition: qNumber } : c)),
    );
  }, []);

  // Core queue-safe speech loop (unchanged)
  const runQuestionAt = useCallback(
    async (index: number, autoContinue: boolean) => {
      const list = playListRef.current;
      if (list.length === 0) return;
      const safeIndex = Math.max(0, Math.min(index, list.length - 1));
      const question = list[safeIndex];

      playbackEpochRef.current += 1;
      const myEpoch = playbackEpochRef.current;
      clearPlaybackTimers();
      cancelSpeechQueue();

      setCurrentIndex(safeIndex);
      setHasSpokenCurrent(false);
      setResumePromptPos(null);
      if (activeClass) {
        recordPosition(activeClass.id, question.number);
      }

      const curSettings = settingsRef.current;
      const textToSpeak = buildQuestionUtteranceText(question, curSettings);

      const activeProfile = curSettings.profiles.find((p) => p.id === curSettings.activeProfileId);
      const primaryVoice = findBestVoice(
        voices,
        curSettings.voiceURI || activeProfile?.voiceURI,
        activeProfile?.preferredLangs,
      );

      let chosenVoice = primaryVoice;
      if (curSettings.voiceRotationEnabled && voices.length > 1) {
        const blockIndex = Math.floor(safeIndex / Math.max(1, curSettings.voiceRotationEveryN));
        if (blockIndex % 2 === 1) {
          const secondary =
            voices.find((v) => v.voiceURI === curSettings.secondaryVoiceURI) ??
            voices.find((v) => v.voiceURI !== primaryVoice?.voiceURI && v.lang.startsWith('en')) ??
            voices.find((v) => v.voiceURI !== primaryVoice?.voiceURI) ??
            primaryVoice;
          chosenVoice = secondary ?? primaryVoice;
        }
      }

      setStatus('speaking');

      const repeats = Math.max(1, curSettings.repeatCount);
      for (let r = 0; r < repeats; r++) {
        if (playbackEpochRef.current !== myEpoch) return;
        const latestSettings = settingsRef.current;

        if (!speechSupported) {
          await new Promise<void>((res) => {
            gapTimerRef.current = window.setTimeout(res, Math.round(1200 / latestSettings.rate));
          });
        } else {
          const outcome = await speakUtterance({
            text: textToSpeak,
            voice: chosenVoice,
            rate: latestSettings.rate,
            pitch: latestSettings.pitch,
            volume: latestSettings.volume,
            isActive: () => playbackEpochRef.current === myEpoch,
          });
          if (outcome === 'cancelled' || playbackEpochRef.current !== myEpoch) return;
        }

        if (r < repeats - 1 && playbackEpochRef.current === myEpoch) {
          await new Promise<void>((res) => {
            gapTimerRef.current = window.setTimeout(res, 320);
          });
        }
      }

      if (playbackEpochRef.current !== myEpoch) return;

      setHasSpokenCurrent(true);
      setCompletedNumbers((prev) => {
        const next = new Set(prev);
        next.add(question.number);
        return next;
      });

      if (!autoContinue) {
        setStatus('paused');
        return;
      }

      const mode = settingsRef.current.playbackMode;
      if (mode === 'step') {
        setStatus('waiting-step');
        return;
      }

      const hasNext = safeIndex + 1 < playListRef.current.length;
      if (!hasNext && mode !== 'loop') {
        setStatus('finished');
        return;
      }

      const nextIndex = hasNext ? safeIndex + 1 : 0;
      const gapMs = Math.max(200, Math.round(settingsRef.current.gapSeconds * 1000));
      setStatus('waiting-gap');

      gapTimerRef.current = window.setTimeout(() => {
        if (playbackEpochRef.current !== myEpoch) return;
        void runQuestionAt(nextIndex, true);
      }, gapMs);
    },
    [activeClass, clearPlaybackTimers, recordPosition, speechSupported, voices],
  );

  const startPlaybackWithOptionalCountdown = useCallback(
    (startIdx: number) => {
      if (playListRef.current.length === 0) return;

      if (
        settingsRef.current.countdownEnabled &&
        (status === 'idle' || status === 'finished')
      ) {
        playbackEpochRef.current += 1;
        const myEpoch = playbackEpochRef.current;
        clearPlaybackTimers();
        cancelSpeechQueue();
        setStatus('countdown');
        setCountdownValue(3);

        const stepTick = (val: number) => {
          if (playbackEpochRef.current !== myEpoch) return;
          setCountdownValue(val);
          if (speechSupported) {
            const v = findBestVoice(voices, settingsRef.current.voiceURI);
            void speakUtterance({
              text: String(val),
              voice: v,
              rate: Math.min(1.4, settingsRef.current.rate),
              pitch: settingsRef.current.pitch,
              volume: settingsRef.current.volume,
              isActive: () => playbackEpochRef.current === myEpoch,
            });
          }
          if (val > 1) {
            countdownTimerRef.current = window.setTimeout(() => stepTick(val - 1), 900);
          } else {
            countdownTimerRef.current = window.setTimeout(() => {
              if (playbackEpochRef.current === myEpoch) {
                void runQuestionAt(startIdx, true);
              }
            }, 900);
          }
        };
        stepTick(3);
      } else {
        void runQuestionAt(startIdx, true);
      }
    },
    [clearPlaybackTimers, runQuestionAt, speechSupported, status, voices],
  );

  const handlePlayPause = useCallback(() => {
    if (playListRef.current.length === 0) return;
    if (status === 'speaking' || status === 'waiting-gap' || status === 'countdown') {
      playbackEpochRef.current += 1;
      clearPlaybackTimers();
      cancelSpeechQueue();
      setStatus('paused');
    } else if (status === 'waiting-step') {
      const next = currentIndex + 1;
      if (next < playListRef.current.length) {
        void runQuestionAt(next, true);
      } else {
        setStatus('finished');
      }
    } else if (status === 'finished') {
      setCompletedNumbers(new Set());
      startPlaybackWithOptionalCountdown(0);
    } else {
      startPlaybackWithOptionalCountdown(currentIndex);
    }
  }, [clearPlaybackTimers, currentIndex, runQuestionAt, startPlaybackWithOptionalCountdown, status]);

  const handleNext = useCallback(() => {
    if (playListRef.current.length === 0) return;
    const nextIdx =
      currentIndex + 1 < playListRef.current.length
        ? currentIndex + 1
        : settingsRef.current.playbackMode === 'loop'
          ? 0
          : playListRef.current.length - 1;
    const shouldContinue =
      status === 'speaking' ||
      status === 'waiting-gap' ||
      status === 'waiting-step' ||
      settingsRef.current.playbackMode === 'step';
    if (shouldContinue) {
      void runQuestionAt(nextIdx, true);
    } else {
      setCurrentIndex(nextIdx);
      setHasSpokenCurrent(false);
    }
  }, [currentIndex, runQuestionAt, status]);

  const handlePrevious = useCallback(() => {
    if (playListRef.current.length === 0) return;
    const prevIdx = Math.max(0, currentIndex - 1);
    const shouldContinue =
      status === 'speaking' ||
      status === 'waiting-gap' ||
      status === 'waiting-step';
    if (shouldContinue) {
      void runQuestionAt(prevIdx, true);
    } else {
      setCurrentIndex(prevIdx);
      setHasSpokenCurrent(false);
    }
  }, [currentIndex, runQuestionAt, status]);

  const handleRepeat = useCallback(() => {
    if (playListRef.current.length === 0) return;
    const shouldContinue = status === 'speaking' || status === 'waiting-gap';
    void runQuestionAt(currentIndex, shouldContinue);
  }, [currentIndex, runQuestionAt, status]);

  const handleStopRestart = useCallback(() => {
    playbackEpochRef.current += 1;
    clearPlaybackTimers();
    cancelSpeechQueue();
    setStatus('idle');
    setCurrentIndex(0);
    setHasSpokenCurrent(false);
    setCompletedNumbers(new Set());
  }, [clearPlaybackTimers]);

  const handleJumpToQuestion = useCallback(
    (qNum: number, speakImmediately: boolean) => {
      const idx = playListRef.current.findIndex((q) => q.number === qNum);
      if (idx === -1) {
        const fullIdx = sortedQuestions.findIndex((q) => q.number === qNum);
        if (fullIdx !== -1) {
          setRangeMode('all');
          window.setTimeout(() => {
            if (speakImmediately) {
              void runQuestionAt(fullIdx, status === 'speaking' || status === 'waiting-gap');
            } else {
              setCurrentIndex(fullIdx);
            }
          }, 0);
        }
        return;
      }
      if (speakImmediately) {
        const autoContinue = status === 'speaking' || status === 'waiting-gap';
        void runQuestionAt(idx, autoContinue);
      } else {
        setCurrentIndex(idx);
        setHasSpokenCurrent(false);
      }
    },
    [runQuestionAt, sortedQuestions, status],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      playbackEpochRef.current += 1;
      clearPlaybackTimers();
      cancelSpeechQueue();
    };
  }, [clearPlaybackTimers]);

  // Screen Wake Lock
  useEffect(() => {
    if (!wakeLockSupported) return;
    let cancelled = false;

    const releaseLock = async () => {
      try {
        await wakeLockSentinelRef.current?.release();
      } catch {
        // Ignore
      }
      wakeLockSentinelRef.current = null;
      if (!cancelled) setWakeLockActive(false);
    };

    const acquireLock = async () => {
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        wakeLockSentinelRef.current = sentinel;
        setWakeLockActive(true);
        setWakeLockError(null);
        sentinel.addEventListener('release', () => {
          if (!cancelled) setWakeLockActive(false);
        });
      } catch {
        if (!cancelled) {
          setWakeLockActive(false);
          setWakeLockError('Screen Wake Lock was blocked by your browser.');
        }
      }
    };

    if (settings.keepScreenAwake) {
      void acquireLock();
    } else {
      void releaseLock();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && settingsRef.current.keepScreenAwake) {
        void acquireLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseLock();
    };
  }, [settings.keepScreenAwake, wakeLockSupported]);

  // Media Session API
  useEffect(() => {
    if (
      !settings.headsetControlsEnabled ||
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator)
    ) {
      return;
    }

    const ms = navigator.mediaSession;
    if (currentQuestion && activeClass) {
      ms.metadata = new MediaMetadata({
        title: `Question ${currentQuestion.number}`,
        artist: `${activeClass.className}${activeClass.subject ? ` · ${activeClass.subject}` : ''}`,
        album: 'VoiceMark Marking Caller',
      });
    }

    ms.playbackState =
      status === 'speaking' || status === 'waiting-gap' || status === 'countdown'
        ? 'playing'
        : status === 'paused' || status === 'waiting-step'
          ? 'paused'
          : 'none';

    try {
      ms.setActionHandler('play', () => handlePlayPause());
      ms.setActionHandler('pause', () => handlePlayPause());
      ms.setActionHandler('nexttrack', () => handleNext());
      ms.setActionHandler('previoustrack', () => handlePrevious());
      ms.setActionHandler('stop', () => handleStopRestart());
    } catch {
      // Ignore unsupported handlers
    }

    return () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('nexttrack', null);
        ms.setActionHandler('previoustrack', null);
        ms.setActionHandler('stop', null);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [
    activeClass,
    currentQuestion,
    handleNext,
    handlePlayPause,
    handlePrevious,
    handleStopRestart,
    settings.headsetControlsEnabled,
    status,
  ]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyVoiceProfile = useCallback((profile: VoiceProfile) => {
    setSettings((prev) => ({
      ...prev,
      activeProfileId: profile.id,
      voiceURI: profile.voiceURI || prev.voiceURI,
      rate: profile.rate,
      pitch: profile.pitch,
      volume: profile.volume,
      pacePreset: 'custom',
    }));
  }, []);

  const toggleQuickTheme = useCallback(() => {
    setSettings((prev) => {
      const currentlyDark = resolveEffectiveDark(prev.themeMode);
      return {
        ...prev,
        themeMode: currentlyDark ? 'light' : 'dark',
      };
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }

      if (e.key === 'Escape') {
        if (helpOpen) setHelpOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (importOpen) setImportOpen(false);
        else if (immersiveView) setImmersiveView(false);
        return;
      }

      if (importOpen || settingsOpen || helpOpen) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevious();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRepeat();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleStopRestart();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateSettings({
          rate: Math.min(2.5, Math.round((settingsRef.current.rate + 0.05) * 100) / 100),
          pacePreset: 'custom',
        });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateSettings({
          rate: Math.max(0.5, Math.round((settingsRef.current.rate - 0.05) * 100) / 100),
          pacePreset: 'custom',
        });
      } else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        jumpInputRef.current?.focus();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        toggleQuickTheme();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setImmersiveView((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleNext,
    handlePlayPause,
    handlePrevious,
    handleRepeat,
    handleStopRestart,
    helpOpen,
    immersiveView,
    importOpen,
    settingsOpen,
    toggleFullscreen,
    toggleQuickTheme,
    updateSettings,
  ]);

  const handleSaveDrafts = (
    items: { draft: ParsedClassDraft; conflictAction: ConflictResolution }[],
  ) => {
    let lastSavedId = '';
    setClasses((prev) => {
      const next = [...prev];
      for (const { draft, conflictAction } of items) {
        if (conflictAction === 'cancel') continue;
        const cleanName = draft.className.trim();
        if (!cleanName) continue;

        const existingIdx = next.findIndex(
          (c) =>
            c.className.toLowerCase() === cleanName.toLowerCase() &&
            (c.subject ?? '').toLowerCase() === (draft.subject ?? '').trim().toLowerCase(),
        );

        if (existingIdx !== -1 && conflictAction === 'replace') {
          next[existingIdx] = {
            ...next[existingIdx],
            className: cleanName,
            subject: draft.subject.trim() || undefined,
            questions: [...draft.questions].sort((a, b) => a.number - b.number),
            hidden: false,
            updatedAt: Date.now(),
            lastPosition: undefined,
          };
          lastSavedId = next[existingIdx].id;
        } else if (existingIdx !== -1 && conflictAction === 'merge') {
          const map = new Map<number, typeof draft.questions[0]>();
          for (const q of next[existingIdx].questions) map.set(q.number, q);
          for (const q of draft.questions) map.set(q.number, q);
          const merged = Array.from(map.values()).sort((a, b) => a.number - b.number);
          next[existingIdx] = {
            ...next[existingIdx],
            questions: merged,
            hidden: false,
            updatedAt: Date.now(),
          };
          lastSavedId = next[existingIdx].id;
        } else {
          const newId = `cls-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          next.push({
            id: newId,
            className: cleanName,
            subject: draft.subject.trim() || undefined,
            questions: [...draft.questions].sort((a, b) => a.number - b.number),
            updatedAt: Date.now(),
          });
          lastSavedId = newId;
        }
      }
      return next;
    });

    if (lastSavedId) {
      setActiveClassId(lastSavedId);
    }
    setImportOpen(false);
  };

  const isPlaying = status === 'speaking' || status === 'waiting-gap' || status === 'countdown';
  const isDarkNow = resolveEffectiveDark(settings.themeMode);
  const remainingCount = Math.max(0, playList.length - currentIndex);
  const isThreeZone = resolvedLayout === 'laptop' || resolvedLayout === 'ultrawide';
  const isCompactMode =
    resolvedLayout === 'narrow' ||
    resolvedLayout === 'phone-landscape' ||
    settings.density === 'compact';

  const openSettings = (tab: SettingsTab = 'voice') => {
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  };

  const handleSetTally = (qNum: number, val: TallyValue | null) => {
    setTally((prev) => {
      const next = { ...prev };
      if (val === null) delete next[qNum];
      else next[qNum] = val;
      return next;
    });
  };

  // Reusable Class Chips Strip
  const renderClassChips = (verticalWrap = false) =>
    uniqueClassGroups.length > 0 && (
      <div
        className={
          verticalWrap
            ? 'flex flex-wrap gap-1.5'
            : 'flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5'
        }
      >
        {uniqueClassGroups.map((grp) => {
          const isSelected = activeClass?.className === grp.className;
          const firstEntry = grp.entries[0];
          return (
            <button
              key={grp.className}
              type="button"
              onClick={() => setActiveClassId(firstEntry.id)}
              className={`min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
                isSelected ? 'vm-chip-active' : ''
              }`}
              style={
                isSelected
                  ? undefined
                  : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
              }
            >
              {grp.className}
              <span className="ml-1 font-mono-num text-xs font-semibold opacity-80">
                ({firstEntry.questions.length})
              </span>
            </button>
          );
        })}
      </div>
    );

  // Reusable Mode / Range / Subject / Resume Bar
  const renderClassControls = (stacked = false) =>
    activeClass && (
      <section
        aria-label="Class and playback options"
        className={`rounded-2xl border ${
          isCompactMode ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'
        }`}
        style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
      >
        {/* Class title + Subject + Resume */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <h1 className="font-display text-base font-extrabold sm:text-lg">
                {activeClass.className}
              </h1>
              {activeClass.subject && (
                <span className="truncate text-xs font-medium sm:text-sm" style={{ color: 'var(--vm-text-muted)' }}>
                  · {activeClass.subject}
                </span>
              )}
            </div>
          </div>

          {activeClassSiblings.length > 1 && (
            <select
              aria-label="Select subject"
              value={activeClass.id}
              onChange={(e) => setActiveClassId(e.target.value)}
              className="min-h-[38px] rounded-lg border px-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--vm-surface-2)',
                borderColor: 'var(--vm-border)',
                color: 'var(--vm-text)',
              }}
            >
              {activeClassSiblings.map((sib) => (
                <option key={sib.id} value={sib.id}>
                  {sib.subject || 'General'} ({sib.questions.length})
                </option>
              ))}
            </select>
          )}
        </div>

        {stacked && renderClassChips(true)}

        {resumePromptPos !== null && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                handleJumpToQuestion(resumePromptPos, false);
                setResumePromptPos(null);
              }}
              className="vm-chip-active min-h-[38px] rounded-lg border px-2.5 py-1 text-xs font-bold"
            >
              Resume Q{resumePromptPos}
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentIndex(0);
                setResumePromptPos(null);
              }}
              className="min-h-[38px] rounded-lg border px-2.5 py-1 text-xs font-semibold"
              style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
            >
              Start from 1
            </button>
          </div>
        )}

        {/* Mode & Range */}
        <div className={`flex flex-wrap items-center gap-2 ${stacked ? 'justify-between' : ''}`}>
          <div
            className="flex items-center gap-1 rounded-xl border p-1"
            style={{ backgroundColor: 'var(--vm-surface-2)', borderColor: 'var(--vm-border)' }}
            role="group"
            aria-label="Playback mode"
          >
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'step', label: 'Step' },
                { id: 'loop', label: 'Loop' },
              ] as { id: PlaybackMode; label: string }[]
            ).map((m) => {
              const active = settings.playbackMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ playbackMode: m.id })}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                    active ? 'vm-chip-active border' : ''
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Question range mode"
              value={rangeMode}
              onChange={(e) => {
                setRangeMode(e.target.value as RangeMode);
                setCurrentIndex(0);
              }}
              className="min-h-[38px] rounded-lg border px-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--vm-surface-2)',
                borderColor: 'var(--vm-border)',
                color: 'var(--vm-text)',
              }}
            >
              <option value="all">All ({sortedQuestions.length})</option>
              <option value="range">Range</option>
              <option value="single">Single</option>
            </select>

            {rangeMode === 'range' && (
              <div className="flex items-center gap-1 font-mono-num text-xs">
                <input
                  type="number"
                  min={1}
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(Math.max(1, Number(e.target.value)))}
                  aria-label="Range start question"
                  className="min-h-[38px] w-14 rounded-lg border px-1.5 text-center font-bold"
                  style={{
                    backgroundColor: 'var(--vm-surface-2)',
                    borderColor: 'var(--vm-border)',
                    color: 'var(--vm-text)',
                  }}
                />
                <span>–</span>
                <input
                  type="number"
                  min={1}
                  value={rangeTo}
                  onChange={(e) => setRangeTo(Math.max(1, Number(e.target.value)))}
                  aria-label="Range end question"
                  className="min-h-[38px] w-14 rounded-lg border px-1.5 text-center font-bold"
                  style={{
                    backgroundColor: 'var(--vm-surface-2)',
                    borderColor: 'var(--vm-border)',
                    color: 'var(--vm-text)',
                  }}
                />
              </div>
            )}

            {rangeMode === 'single' && (
              <input
                type="number"
                min={1}
                value={singleNumber}
                onChange={(e) => setSingleNumber(Math.max(1, Number(e.target.value)))}
                aria-label="Single question number"
                className="min-h-[38px] w-16 rounded-lg border px-1.5 font-mono-num text-xs font-bold"
                style={{
                  backgroundColor: 'var(--vm-surface-2)',
                  borderColor: 'var(--vm-border)',
                  color: 'var(--vm-text)',
                }}
              />
            )}
          </div>
        </div>
      </section>
    );

  // Reusable Transport Buttons Row
  const renderTransportControls = (options?: { compact?: boolean; fadeSecondary?: boolean }) => {
    const compact = options?.compact ?? false;
    const fadeSec = options?.fadeSecondary ?? false;
    const secondaryClass = fadeSec
      ? `transition-opacity duration-300 ${
          immersiveControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`
      : '';
    const primaryClass = fadeSec
      ? `transition-opacity duration-300 ${
          immersiveControlsVisible ? 'opacity-100' : 'opacity-45 hover:opacity-100'
        }`
      : '';

    return (
      <div
        className={`flex items-center justify-center ${
          compact ? 'gap-1.5' : 'gap-2 sm:gap-3'
        }`}
      >
        <button
          type="button"
          onClick={handleStopRestart}
          aria-label="Stop and restart"
          title="Stop / Restart (S)"
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border ${secondaryClass}`}
          style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
        >
          <Square className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
        </button>

        <button
          type="button"
          onClick={handlePrevious}
          aria-label="Previous question"
          title="Previous (←)"
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border ${secondaryClass}`}
          style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
        >
          <SkipBack className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
        </button>

        <button
          type="button"
          onClick={handlePlayPause}
          aria-label={
            isPlaying ? 'Pause' : status === 'waiting-step' ? 'Next' : status === 'paused' ? 'Resume' : 'Play'
          }
          className={`vm-btn-primary inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold sm:max-w-[16rem] sm:px-4 sm:text-base ${primaryClass}`}
        >
          {isPlaying ? (
            <>
              <Pause className="h-5 w-5 shrink-0" />
              <span className={resolvedLayout === 'narrow' ? 'sr-only' : ''}>Pause</span>
            </>
          ) : status === 'waiting-step' ? (
            <>
              <SkipForward className="h-5 w-5 shrink-0" />
              <span className={resolvedLayout === 'narrow' ? 'sr-only' : ''}>Next</span>
            </>
          ) : (
            <>
              <Play className="h-5 w-5 shrink-0" />
              <span className={resolvedLayout === 'narrow' ? 'sr-only' : ''}>
                {status === 'paused' ? 'Resume' : 'Play'}
              </span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Next question"
          title="Next (→)"
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border ${secondaryClass}`}
          style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
        >
          <SkipForward className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
        </button>

        <button
          type="button"
          onClick={handleRepeat}
          aria-label="Repeat current question"
          title="Repeat (R)"
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border ${secondaryClass}`}
          style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
        >
          <RotateCcw className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
        </button>
      </div>
    );
  };

  const showDebugOverlay = (urlDebugEnabled || settings.layoutDebugOverlay) && !debugDismissed;

  return (
    <div
      className="vm-shell flex flex-col"
      style={{ backgroundColor: 'var(--vm-bg)', color: 'var(--vm-text)' }}
    >
      {/* Top Bar (hidden in Immersive view; full-width edge-to-edge) */}
      {!immersiveView && (
        <header
          className="z-30 shrink-0 border-b pt-safe"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <div className="flex w-full items-center justify-between gap-1.5 px-2 py-2 sm:gap-2 sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <span
                className={`font-display font-extrabold tracking-tight whitespace-nowrap ${
                  resolvedLayout === 'narrow' ? 'text-base' : 'text-lg sm:text-xl'
                }`}
                style={{ color: 'var(--vm-primary)' }}
              >
                VoiceMark
              </span>

              {/* Show class chips in header on non-3-zone desktop modes when space permits */}
              {!isThreeZone && resolvedLayout !== 'narrow' && (
                <div className="hidden min-w-0 sm:flex">{renderClassChips(false)}</div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                aria-label="Import answer key"
                className="vm-btn-primary inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold whitespace-nowrap sm:px-3.5 sm:text-sm"
                title="Import answer key"
              >
                <Upload className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Import</span>
              </button>

              {activeClass && resolvedLayout !== 'narrow' && (
                <button
                  type="button"
                  onClick={() => setImmersiveView(true)}
                  aria-label="Immersive view"
                  title="Immersive view (I)"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border"
                  style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                >
                  <Monitor className="h-4 w-4 shrink-0" />
                </button>
              )}

              {viewportInfo.width >= 480 && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                  title="Full screen (F)"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border"
                  style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={toggleQuickTheme}
                aria-label={isDarkNow ? 'Switch to light mode' : 'Switch to dark mode'}
                title="Toggle theme (T)"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border"
                style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
              >
                {isDarkNow ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {viewportInfo.width >= 480 && (
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  aria-label="Help and keyboard shortcuts"
                  title="Help & Shortcuts (?)"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border"
                  style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => openSettings('voice')}
                aria-label="Open settings"
                title="Settings"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border"
                style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile/Narrow class chip strip under header row */}
          {!isThreeZone && uniqueClassGroups.length > 0 && (
            <div className="px-2.5 pb-2 sm:hidden">{renderClassChips(false)}</div>
          )}
        </header>
      )}

      {/* Fullscreen Fallback Notice */}
      {fullscreenNotice && (
        <div
          role="status"
          className="shrink-0 border-b px-4 py-2 text-center text-xs font-semibold"
          style={{ backgroundColor: 'var(--vm-primary-soft)', borderColor: 'var(--vm-primary)' }}
        >
          {fullscreenNotice}
        </div>
      )}

      {/* Main Content Area (100% width, flex-1 min-h-0 so zero page scroll) */}
      <main className="min-h-0 w-full flex-1 overflow-hidden">
        {!activeClass ? (
          <div className="h-full w-full overflow-y-auto px-3 py-4 pb-safe sm:px-6 sm:py-6">
            <ImportReviewView existingClasses={classes} onSaveDrafts={handleSaveDrafts} />
          </div>
        ) : immersiveView ? (
          /* IMMERSIVE VIEW: Full-screen stage + fading controls (Play/Pause never hidden permanently) */
          <div
            className="relative flex h-full w-full flex-col gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5"
          >
            {/* Floating Immersive Bar (fades after 3s idle) */}
            <div
              className={`flex shrink-0 items-center justify-between gap-2 transition-opacity duration-300 ${
                immersiveControlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <div className="text-sm font-bold" style={{ color: 'var(--vm-text-muted)' }}>
                {activeClass.className}
                {activeClass.subject ? ` · ${activeClass.subject}` : ''} · {settings.rate.toFixed(2)}×
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }}
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                  <span>{isFullscreen ? 'Exit full screen' : 'Full screen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImmersiveView(false)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }}
                >
                  <X className="h-4 w-4" />
                  <span>Exit immersive</span>
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1">
              <CalloutStage
                currentQuestion={currentQuestion}
                currentIndex={currentIndex}
                totalInPlayList={playList.length}
                status={status}
                countdownValue={countdownValue}
                hasSpokenCurrent={hasSpokenCurrent}
                settings={settings}
                onUpdateSettings={updateSettings}
                speechSupported={speechSupported}
                wakeLockSupported={wakeLockSupported}
                wakeLockActive={wakeLockActive}
                immersive
              />
            </div>

            <div className="mx-auto w-full max-w-[36rem] shrink-0">
              {renderTransportControls({ fadeSecondary: true })}
            </div>
          </div>
        ) : resolvedLayout === 'ultrawide' ? (
          /* ULTRAWIDE (21:9, 32:9): 3-Zone Dashboard across full width */
          <div
            className={`grid h-full min-h-0 w-full gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] ${
              settings.showAnswerGrid
                ? 'grid-cols-[minmax(18rem,21%)_minmax(24rem,37%)_1fr]'
                : 'grid-cols-[minmax(20rem,26%)_1fr]'
            }`}
          >
            {/* Left Rail: Class, Voice & Speed */}
            <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5">
              {renderClassControls(true)}
              <SpeedPanel
                settings={settings}
                onUpdateSettings={updateSettings}
                onApplyProfile={applyVoiceProfile}
                status={status}
                onApplyNow={() => void runQuestionAt(currentIndex, isPlaying)}
                remainingCount={remainingCount}
                singleColumn
                compact={settings.density === 'compact'}
              />
            </aside>

            {/* Centre: Very Large Stage + Transport */}
            <div className="flex min-h-0 flex-col gap-3">
              <div className="min-h-0 flex-1">
                <CalloutStage
                  currentQuestion={currentQuestion}
                  currentIndex={currentIndex}
                  totalInPlayList={playList.length}
                  status={status}
                  countdownValue={countdownValue}
                  hasSpokenCurrent={hasSpokenCurrent}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  speechSupported={speechSupported}
                  wakeLockSupported={wakeLockSupported}
                  wakeLockActive={wakeLockActive}
                  compact={settings.density === 'compact'}
                />
              </div>
              <div
                className="shrink-0 rounded-2xl border p-3"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                {renderTransportControls()}
              </div>
            </div>

            {/* Right: Wide Multi-Column Answer Grid */}
            {settings.showAnswerGrid && (
              <div className="min-h-0">
                <AnswerGrid
                  questions={playList}
                  currentQuestionNumber={currentQuestion?.number ?? null}
                  completedNumbers={completedNumbers}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  onJumpToQuestion={handleJumpToQuestion}
                  jumpInputRef={jumpInputRef}
                  tally={tally}
                  onSetTally={handleSetTally}
                  onResetTally={() => setTally({})}
                  compact={settings.density === 'compact'}
                />
              </div>
            )}
          </div>
        ) : resolvedLayout === 'laptop' ? (
          /* LAPTOP / DESKTOP (16:9, 16:10): 3 Zones */
          <div
            className={`grid h-full min-h-0 w-full gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
              settings.showAnswerGrid
                ? 'grid-cols-[minmax(16rem,25%)_1fr_minmax(17rem,30%)]'
                : 'grid-cols-[minmax(18rem,28%)_1fr]'
            }`}
          >
            {/* Left Rail: Class chips, Voice & Speed */}
            <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5">
              {renderClassControls(true)}
              <SpeedPanel
                settings={settings}
                onUpdateSettings={updateSettings}
                onApplyProfile={applyVoiceProfile}
                status={status}
                onApplyNow={() => void runQuestionAt(currentIndex, isPlaying)}
                remainingCount={remainingCount}
                singleColumn
                compact={settings.density === 'compact'}
              />
            </aside>

            {/* Centre: Large Stage + Transport */}
            <div className="flex min-h-0 flex-col gap-3">
              <div className="min-h-0 flex-1">
                <CalloutStage
                  currentQuestion={currentQuestion}
                  currentIndex={currentIndex}
                  totalInPlayList={playList.length}
                  status={status}
                  countdownValue={countdownValue}
                  hasSpokenCurrent={hasSpokenCurrent}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  speechSupported={speechSupported}
                  wakeLockSupported={wakeLockSupported}
                  wakeLockActive={wakeLockActive}
                  compact={settings.density === 'compact'}
                />
              </div>
              <div
                className="shrink-0 rounded-2xl border p-3"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                {renderTransportControls()}
              </div>
            </div>

            {/* Right: Answer Grid */}
            {settings.showAnswerGrid && (
              <div className="min-h-0">
                <AnswerGrid
                  questions={playList}
                  currentQuestionNumber={currentQuestion?.number ?? null}
                  completedNumbers={completedNumbers}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  onJumpToQuestion={handleJumpToQuestion}
                  jumpInputRef={jumpInputRef}
                  tally={tally}
                  onSetTally={handleSetTally}
                  onResetTally={() => setTally({})}
                  compact={settings.density === 'compact'}
                />
              </div>
            )}
          </div>
        ) : resolvedLayout === 'tablet' ? (
          /* TABLET & SQUARE-ISH (0.8 - 1.35): Two comfortable columns */
          <div
            className={`grid h-full min-h-0 w-full gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
              settings.showAnswerGrid ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5">
              {renderClassControls(false)}
              <div className="min-h-[14rem] flex-1">
                <CalloutStage
                  currentQuestion={currentQuestion}
                  currentIndex={currentIndex}
                  totalInPlayList={playList.length}
                  status={status}
                  countdownValue={countdownValue}
                  hasSpokenCurrent={hasSpokenCurrent}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  speechSupported={speechSupported}
                  wakeLockSupported={wakeLockSupported}
                  wakeLockActive={wakeLockActive}
                  compact={settings.density === 'compact'}
                />
              </div>
              <div
                className="shrink-0 rounded-2xl border p-2.5"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                {renderTransportControls()}
              </div>
              <div className="shrink-0">
                <SpeedPanel
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  onApplyProfile={applyVoiceProfile}
                  status={status}
                  onApplyNow={() => void runQuestionAt(currentIndex, isPlaying)}
                  remainingCount={remainingCount}
                  compact={settings.density === 'compact'}
                />
              </div>
            </div>

            {settings.showAnswerGrid && (
              <div className="min-h-0">
                <AnswerGrid
                  questions={playList}
                  currentQuestionNumber={currentQuestion?.number ?? null}
                  completedNumbers={completedNumbers}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  onJumpToQuestion={handleJumpToQuestion}
                  jumpInputRef={jumpInputRef}
                  tally={tally}
                  onSetTally={handleSetTally}
                  onResetTally={() => setTally({})}
                  compact={settings.density === 'compact'}
                />
              </div>
            )}
          </div>
        ) : resolvedLayout === 'phone-landscape' ? (
          /* PHONE LANDSCAPE / SHORT SCREEN (height < 500px): Two compact columns */
          <div
            className={`grid h-full min-h-0 w-full gap-2 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${
              settings.showAnswerGrid ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {/* Left: Stage + Transport + Compact Speed */}
            <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5">
              <div className="min-h-[10.5rem] flex-1">
                <CalloutStage
                  currentQuestion={currentQuestion}
                  currentIndex={currentIndex}
                  totalInPlayList={playList.length}
                  status={status}
                  countdownValue={countdownValue}
                  hasSpokenCurrent={hasSpokenCurrent}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  speechSupported={speechSupported}
                  wakeLockSupported={wakeLockSupported}
                  wakeLockActive={wakeLockActive}
                  compact
                />
              </div>
              <div
                className="shrink-0 rounded-xl border p-1.5"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                {renderTransportControls({ compact: true })}
              </div>
              <div className="shrink-0">
                <SpeedPanel
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  onApplyProfile={applyVoiceProfile}
                  status={status}
                  onApplyNow={() => void runQuestionAt(currentIndex, isPlaying)}
                  remainingCount={remainingCount}
                  compact
                />
              </div>
            </div>

            {/* Right: Mode/Range + Answer Grid */}
            {settings.showAnswerGrid && (
              <div className="flex min-h-0 flex-col gap-1.5">
                <div className="shrink-0">{renderClassControls(false)}</div>
                <div className="min-h-0 flex-1">
                  <AnswerGrid
                    questions={playList}
                    currentQuestionNumber={currentQuestion?.number ?? null}
                    completedNumbers={completedNumbers}
                    settings={settings}
                    onUpdateSettings={updateSettings}
                    onJumpToQuestion={handleJumpToQuestion}
                    jumpInputRef={jumpInputRef}
                    tally={tally}
                    onSetTally={handleSetTally}
                    onResetTally={() => setTally({})}
                    compact
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          /* PHONE PORTRAIT & NARROW (< 320px): Stage top -> Grid middle -> Sticky bottom Transport + Speed bar */
          <div className="flex h-full min-h-0 w-full flex-col gap-2 p-2 pb-0">
            {/* Top: Stage */}
            <div
              className="shrink-0"
              style={{
                height: settings.showAnswerGrid
                  ? resolvedLayout === 'narrow'
                    ? '34%'
                    : '36%'
                  : '100%',
                minHeight: '10.5rem',
                flex: settings.showAnswerGrid ? '0 0 auto' : '1 1 0%',
              }}
            >
              <CalloutStage
                currentQuestion={currentQuestion}
                currentIndex={currentIndex}
                totalInPlayList={playList.length}
                status={status}
                countdownValue={countdownValue}
                hasSpokenCurrent={hasSpokenCurrent}
                settings={settings}
                onUpdateSettings={updateSettings}
                speechSupported={speechSupported}
                wakeLockSupported={wakeLockSupported}
                wakeLockActive={wakeLockActive}
                compact
              />
            </div>

            {/* Middle: Answer Grid (or Mode/Range when grid hidden) */}
            {settings.showAnswerGrid && (
              <div className="min-h-0 flex-1">
                <AnswerGrid
                  questions={playList}
                  currentQuestionNumber={currentQuestion?.number ?? null}
                  completedNumbers={completedNumbers}
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  onJumpToQuestion={handleJumpToQuestion}
                  jumpInputRef={jumpInputRef}
                  tally={tally}
                  onSetTally={handleSetTally}
                  onResetTally={() => setTally({})}
                  compact
                />
              </div>
            )}

            {/* Bottom Sticky Thumb Bar: Transport + Live Speed Controls */}
            <div
              className="shrink-0 -mx-2 border-t px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
              style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
            >
              {/* Expandable full Speed, Mode & Quick Actions drawer */}
              {mobileSpeedExpanded && (
                <div className="mb-2 max-h-[42dvh] space-y-2 overflow-y-auto">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setImmersiveView(true)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      <Monitor className="h-4 w-4" />
                      <span>Immersive</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                      <span>{isFullscreen ? 'Exit full' : 'Full screen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHelpOpen(true)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      <HelpCircle className="h-4 w-4" />
                      <span>Help</span>
                    </button>
                  </div>
                  {renderClassControls(false)}
                  <SpeedPanel
                    settings={settings}
                    onUpdateSettings={updateSettings}
                    onApplyProfile={applyVoiceProfile}
                    status={status}
                    onApplyNow={() => void runQuestionAt(currentIndex, isPlaying)}
                    remainingCount={remainingCount}
                    compact
                  />
                </div>
              )}

              {/* Compact Always-Reachable Speed Strip */}
              <div className="mb-1.5 flex items-center gap-2">
                <label
                  htmlFor="vm-mobile-rate"
                  className="shrink-0 font-mono-num text-xs font-bold"
                  style={{ color: 'var(--vm-primary)' }}
                >
                  {settings.rate.toFixed(2)}×
                </label>
                <input
                  id="vm-mobile-rate"
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  value={settings.rate}
                  onChange={(e) =>
                    updateSettings({ rate: parseFloat(e.target.value), pacePreset: 'custom' })
                  }
                  aria-label="Voice speed"
                  className="vm-slider flex-1"
                />
                <span className="shrink-0 font-mono-num text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                  {settings.gapSeconds.toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSpeedExpanded((v) => !v)}
                  aria-expanded={mobileSpeedExpanded}
                  aria-label="More pace and range controls"
                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2 text-xs font-semibold ${
                    mobileSpeedExpanded ? 'vm-chip-active' : ''
                  }`}
                  style={
                    mobileSpeedExpanded
                      ? undefined
                      : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                  }
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {resolvedLayout !== 'narrow' && <span>Pace</span>}
                </button>
              </div>

              {renderTransportControls({ compact: true })}
            </div>
          </div>
        )}
      </main>

      {/* Layout Check Debug Overlay (?debug=1 or Settings > Advanced) */}
      {showDebugOverlay && (
        <aside
          aria-label="Layout check overlay"
          className="fixed bottom-2 left-2 z-50 flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono-num text-xs shadow-lg"
          style={{
            backgroundColor: 'var(--vm-surface)',
            borderColor: 'var(--vm-primary)',
            color: 'var(--vm-text)',
          }}
        >
          <span>
            {viewportInfo.width}×{viewportInfo.height} · AR {viewportInfo.aspectRatio.toFixed(2)} · DPR{' '}
            {viewportInfo.dpr.toFixed(2)} · {resolvedLayout}
            {settings.layoutMode !== 'auto' ? ` (${settings.layoutMode})` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              if (settings.layoutDebugOverlay) {
                updateSettings({ layoutDebugOverlay: false });
              } else {
                setDebugDismissed(true);
              }
            }}
            aria-label="Close layout check"
            className="rounded p-1 hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </aside>
      )}

      {/* Import Modal (centred up to 60rem) */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vm-import-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportOpen(false);
          }}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-[min(60rem,96vw)] flex-col overflow-hidden rounded-2xl border shadow-xl"
            style={{ backgroundColor: 'var(--vm-bg)', borderColor: 'var(--vm-border)', color: 'var(--vm-text)' }}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
            >
              <h2 id="vm-import-title" className="font-display text-lg font-bold">
                Import Answer Key
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                aria-label="Close import"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border"
                style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <ImportReviewView
                existingClasses={classes}
                onSaveDrafts={handleSaveDrafts}
                onCancel={() => setImportOpen(false)}
                isModal
              />
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          isOpen={settingsOpen}
          initialTab={settingsInitialTab}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={updateSettings}
          onApplyProfile={applyVoiceProfile}
          voices={voices}
          voicesLoaded={voicesLoaded}
          classes={classes}
          onRenameClass={(id, newName) =>
            setClasses((prev) => prev.map((c) => (c.id === id ? { ...c, className: newName } : c)))
          }
          onToggleHideClass={(id) =>
            setClasses((prev) => prev.map((c) => (c.id === id ? { ...c, hidden: !c.hidden } : c)))
          }
          onDeleteClass={(id) => setClasses((prev) => prev.filter((c) => c.id !== id))}
          onImportAllSettings={(imported) =>
            setSettings((prev) => ({
              ...prev,
              ...imported,
              pronunciationMap: {
                ...prev.pronunciationMap,
                ...(imported.pronunciationMap ?? {}),
              },
              customColours: {
                ...prev.customColours,
                ...(imported.customColours ?? {}),
              },
            }))
          }
          onClearAllData={() => {
            handleStopRestart();
            clearAllVoiceMarkStorage();
            setClasses([]);
            setActiveClassId('');
            setSettings(DEFAULT_SETTINGS);
          }}
          wakeLockSupported={wakeLockSupported}
          wakeLockError={wakeLockError}
          viewportInfo={viewportInfo}
          resolvedLayout={resolvedLayout}
        />
      )}

      {/* Help & Shortcuts Modal */}
      <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
