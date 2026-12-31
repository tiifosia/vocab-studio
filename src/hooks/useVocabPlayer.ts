import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutoplaySpeed, MaskMode, VocabWord } from '../types/vocab';
import { wordAudio, type PronounceSource } from '../utils/audioEngine';

interface UseVocabPlayerOptions {
  deckKey: string;
  words: VocabWord[];
  maskMode: MaskMode;
  autoPronounce: boolean;
  autoplaySpeed: AutoplaySpeed;
  pronounceTwice: boolean;
  onWordStudied: (word: string) => void;
  onAutoplayFinished?: () => void;
}

export type AutoplayPhase = 'idle' | 'recall' | 'reveal';

const SPEED_CONFIG: Record<AutoplaySpeed, { recallMs: number; revealMs: number }> = {
  fast: { recallMs: 1600, revealMs: 2400 },
  normal: { recallMs: 2300, revealMs: 3600 },
  relaxed: { recallMs: 3200, revealMs: 5000 },
};

export function useVocabPlayer({
  deckKey,
  words,
  maskMode,
  autoPronounce,
  autoplaySpeed,
  pronounceTwice,
  onWordStudied,
  onAutoplayFinished,
}: UseVocabPlayerOptions) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isRevealed, setIsRevealed] = useState(maskMode === 'show-all');
  const [isAutoplaying, setIsAutoplaying] = useState(false);
  const [autoplayPhase, setAutoplayPhase] = useState<AutoplayPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioSource, setAudioSource] = useState<PronounceSource>('mp3');

  // Prevents auto-pronouncing on initial cold page load before any user gesture
  const hasInteractedRef = useRef(false);
  const runIdRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const wordsRef = useRef(words);
  wordsRef.current = words;
  const maskModeRef = useRef(maskMode);
  maskModeRef.current = maskMode;
  const autoPronounceRef = useRef(autoPronounce);
  autoPronounceRef.current = autoPronounce;
  const speedRef = useRef(autoplaySpeed);
  speedRef.current = autoplaySpeed;
  const twiceRef = useRef(pronounceTwice);
  twiceRef.current = pronounceTwice;
  const onStudiedRef = useRef(onWordStudied);
  onStudiedRef.current = onWordStudied;
  const onFinishedRef = useRef(onAutoplayFinished);
  onFinishedRef.current = onAutoplayFinished;

  const indexRef = useRef(0);
  indexRef.current = currentIndex;
  const revealedRef = useRef(isRevealed);
  revealedRef.current = isRevealed;
  const autoplayRef = useRef(isAutoplaying);
  autoplayRef.current = isAutoplaying;

  const clearRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopAutoplay = useCallback(() => {
    runIdRef.current += 1;
    clearRaf();
    wordAudio.stop();
    setIsSpeaking(false);
    setIsAutoplaying(false);
    setAutoplayPhase('idle');
    setProgress(0);
    setRemainingSec(0);
  }, [clearRaf]);

  const speakWord = useCallback(
    (item: VocabWord | undefined, forceOnce = false): Promise<void> => {
      if (!item) return Promise.resolve();
      hasInteractedRef.current = true;
      const repeat: 1 | 2 = !forceOnce && twiceRef.current ? 2 : 1;
      return wordAudio.playWord(item.w, item.a, {
        repeat,
        onStateChange: (playing, src) => {
          setIsSpeaking(playing);
          setAudioSource(src);
        },
      });
    },
    []
  );

  const runTimedBar = useCallback(
    (durationMs: number, myRunId: number): Promise<boolean> =>
      new Promise((resolve) => {
        clearRaf();
        const startedAt = performance.now();
        const tick = () => {
          if (runIdRef.current !== myRunId) {
            resolve(false);
            return;
          }
          const elapsed = performance.now() - startedAt;
          const left = Math.max(0, durationMs - elapsed);
          setProgress(Math.min(1, elapsed / durationMs));
          setRemainingSec(left / 1000);
          if (left <= 0) {
            resolve(true);
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }),
    [clearRaf]
  );

  const startAutoplayAtRef = useRef<(idx: number) => void>(() => {});

  const startAutoplayAt = useCallback(
    async (idx: number) => {
      const list = wordsRef.current;
      if (!list.length) {
        stopAutoplay();
        return;
      }
      const safeIdx = Math.max(0, Math.min(idx, list.length - 1));
      const item = list[safeIdx];

      runIdRef.current += 1;
      const myRunId = runIdRef.current;
      clearRaf();
      wordAudio.stop();

      setIsAutoplaying(true);
      setCurrentIndex(safeIdx);

      const mode = maskModeRef.current;
      const cfg = SPEED_CONFIG[speedRef.current];

      // Phase 1: Recall window
      setAutoplayPhase('recall');
      setIsRevealed(false);
      setProgress(0);

      if (mode !== 'hide-word') {
        // Pronounce US word and run recall bar concurrently (wait for both!)
        const audioPromise = speakWord(item);
        const timerOk = await runTimedBar(cfg.recallMs, myRunId);
        if (!timerOk || runIdRef.current !== myRunId) return;
        await audioPromise;
        if (runIdRef.current !== myRunId) return;
      } else {
        // In hide-word mode, let user recall English word from Korean meaning silently first
        const timerOk = await runTimedBar(cfg.recallMs, myRunId);
        if (!timerOk || runIdRef.current !== myRunId) return;
      }

      // Phase 2: Reveal meaning / word / collocations / examples
      setAutoplayPhase('reveal');
      setIsRevealed(true);
      setProgress(0);

      const senseCount = item.m.reduce((acc, g) => acc + g.defs.length, 0);
      const extraMs = senseCount >= 4 ? 700 : 0;

      if (mode === 'hide-word') {
        const audioPromise = speakWord(item);
        const timerOk = await runTimedBar(cfg.revealMs + extraMs, myRunId);
        if (!timerOk || runIdRef.current !== myRunId) return;
        await audioPromise;
        if (runIdRef.current !== myRunId) return;
      } else {
        const timerOk = await runTimedBar(cfg.revealMs + extraMs, myRunId);
        if (!timerOk || runIdRef.current !== myRunId) return;
      }

      onStudiedRef.current(item.w);

      const nextIdx = safeIdx + 1;
      if (nextIdx < wordsRef.current.length) {
        startAutoplayAtRef.current(nextIdx);
      } else {
        stopAutoplay();
        onFinishedRef.current?.();
      }
    },
    [clearRaf, runTimedBar, speakWord, stopAutoplay]
  );

  startAutoplayAtRef.current = startAutoplayAt;

  // Reset cleanly on deck change
  useEffect(() => {
    stopAutoplay();
    setCurrentIndex(0);
    setIsRevealed(maskModeRef.current === 'show-all');
  }, [deckKey, stopAutoplay]);

  // Update reveal state when maskMode changes in manual mode
  useEffect(() => {
    if (!autoplayRef.current) {
      setIsRevealed(maskMode === 'show-all');
    }
  }, [maskMode]);

  // Clamp index if filtered list shrinks
  useEffect(() => {
    if (words.length > 0 && currentIndex >= words.length) {
      setCurrentIndex(words.length - 1);
    }
  }, [words.length, currentIndex]);

  useEffect(() => {
    return () => {
      stopAutoplay();
    };
  }, [stopAutoplay]);

  const navigateManual = useCallback(
    (targetIdx: number, triggerSpeak = true) => {
      const list = wordsRef.current;
      if (!list.length) return;
      const safe = Math.max(0, Math.min(targetIdx, list.length - 1));

      if (autoplayRef.current) {
        startAutoplayAt(safe);
        return;
      }

      wordAudio.stop();
      setIsSpeaking(false);
      setCurrentIndex(safe);
      const showAll = maskModeRef.current === 'show-all';
      setIsRevealed(showAll);

      const item = list[safe];
      if (
        triggerSpeak &&
        autoPronounceRef.current &&
        maskModeRef.current !== 'hide-word' &&
        item
      ) {
        void speakWord(item);
      }
    },
    [speakWord, startAutoplayAt]
  );

  const goNext = useCallback(() => {
    const list = wordsRef.current;
    if (!list.length) return;
    if (indexRef.current + 1 < list.length) {
      navigateManual(indexRef.current + 1, true);
    } else if (autoplayRef.current) {
      stopAutoplay();
    }
  }, [navigateManual, stopAutoplay]);

  const goPrev = useCallback(() => {
    const list = wordsRef.current;
    if (!list.length) return;
    if (indexRef.current > 0) {
      navigateManual(indexRef.current - 1, true);
    }
  }, [navigateManual]);

  const toggleReveal = useCallback(() => {
    hasInteractedRef.current = true;
    if (autoplayRef.current) {
      // In autoplay, Space toggles pause/stop cleanly
      stopAutoplay();
      setIsRevealed(true);
      return;
    }
    if (maskModeRef.current === 'show-all') {
      const item = wordsRef.current[indexRef.current];
      if (item) void speakWord(item, true);
      return;
    }
    const nextReveal = !revealedRef.current;
    setIsRevealed(nextReveal);
    const item = wordsRef.current[indexRef.current];
    if (nextReveal && item) {
      onStudiedRef.current(item.w);
      if (maskModeRef.current === 'hide-word' && autoPronounceRef.current) {
        void speakWord(item);
      }
    }
  }, [speakWord, stopAutoplay]);

  const toggleAutoplay = useCallback(() => {
    hasInteractedRef.current = true;
    if (autoplayRef.current) {
      stopAutoplay();
      setIsRevealed(maskModeRef.current === 'show-all');
    } else {
      void startAutoplayAt(indexRef.current);
    }
  }, [startAutoplayAt, stopAutoplay]);

  const pronounceCurrent = useCallback(() => {
    const item = wordsRef.current[indexRef.current];
    if (item) {
      void speakWord(item, true);
    }
  }, [speakWord]);

  const pronounceSpecific = useCallback(
    (item: VocabWord) => {
      if (autoplayRef.current) {
        stopAutoplay();
      }
      void speakWord(item, true);
    },
    [speakWord, stopAutoplay]
  );

  return {
    currentIndex,
    isRevealed,
    isAutoplaying,
    autoplayPhase,
    progress,
    remainingSec,
    isSpeaking,
    audioSource,
    goNext,
    goPrev,
    jumpToIndex: navigateManual,
    toggleReveal,
    toggleAutoplay,
    stopAutoplay,
    pronounceCurrent,
    pronounceSpecific,
  };
}
