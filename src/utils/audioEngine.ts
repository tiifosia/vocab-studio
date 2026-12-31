import { assetUrl } from './assetUrl';

export type PronounceSource = 'mp3' | 'tts';

function pickUsEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const enUS = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en-us'));
  const pool = enUS.length > 0 ? enUS : voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  if (!pool.length) return null;

  const preferred = ['aria', 'samantha', 'google us english', 'jenny', 'ava', 'alex'];
  const hit = pool.find((v) => preferred.some((p) => v.name.toLowerCase().includes(p)));
  return hit ?? pool[0];
}

class WordPronunciationEngine {
  private audio: HTMLAudioElement;
  private sessionId = 0;
  private repeatTimer: number | null = null;
  private safetyTimer: number | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
  }

  private clearTimers() {
    if (this.repeatTimer !== null) {
      window.clearTimeout(this.repeatTimer);
      this.repeatTimer = null;
    }
    if (this.safetyTimer !== null) {
      window.clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
  }

  stop() {
    this.sessionId += 1;
    this.clearTimers();
    this.audio.onended = null;
    this.audio.onerror = null;

    try {
      this.audio.pause();
      this.audio.currentTime = 0;
    } catch {
      // Ignore
    }

    if (this.activeUtterance) {
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Play US English word pronunciation (MP3 first, Web Speech API en-US fallback).
   * Resolves when pronunciation (including optional 2nd repeat) finishes.
   */
  playWord(
    word: string,
    audioPath: string,
    options?: {
      repeat?: 1 | 2;
      onStateChange?: (playing: boolean, source: PronounceSource) => void;
    }
  ): Promise<void> {
    this.stop();
    const mySession = this.sessionId;
    const totalPlays = options?.repeat ?? 1;

    const playOnce = (): Promise<void> =>
      new Promise((resolve) => {
        if (mySession !== this.sessionId) {
          resolve();
          return;
        }

        const runTtsFallback = () => {
          if (mySession !== this.sessionId) {
            resolve();
            return;
          }
          options?.onStateChange?.(true, 'tts');

          if (
            typeof window === 'undefined' ||
            !('speechSynthesis' in window) ||
            typeof SpeechSynthesisUtterance === 'undefined'
          ) {
            this.safetyTimer = window.setTimeout(resolve, 650);
            return;
          }

          try {
            window.speechSynthesis.cancel();
            const utt = new SpeechSynthesisUtterance(word);
            utt.lang = 'en-US';
            utt.rate = 0.95;
            const voice = pickUsEnglishVoice();
            if (voice) utt.voice = voice;

            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              if (this.safetyTimer !== null) {
                window.clearTimeout(this.safetyTimer);
                this.safetyTimer = null;
              }
              this.activeUtterance = null;
              resolve();
            };

            utt.onend = finish;
            utt.onerror = finish;
            this.activeUtterance = utt;
            window.speechSynthesis.speak(utt);
            this.safetyTimer = window.setTimeout(finish, 2200);
          } catch {
            this.safetyTimer = window.setTimeout(resolve, 650);
          }
        };

        if (!audioPath) {
          runTtsFallback();
          return;
        }

        let settled = false;
        const finishMp3 = () => {
          if (settled) return;
          settled = true;
          if (this.safetyTimer !== null) {
            window.clearTimeout(this.safetyTimer);
            this.safetyTimer = null;
          }
          resolve();
        };

        let fallbackStarted = false;
        const fallback = () => {
          if (settled || fallbackStarted) return;
          fallbackStarted = true;
          this.audio.onended = null;
          this.audio.onerror = null;
          runTtsFallback();
        };

        this.audio.onended = finishMp3;
        this.audio.onerror = fallback;
        this.audio.src = assetUrl(audioPath);
        this.audio.playbackRate = 1.0;
        this.audio.load();
        options?.onStateChange?.(true, 'mp3');

        const p = this.audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.safetyTimer = window.setTimeout(finishMp3, 3500);
          }).catch(() => {
            fallback();
          });
        } else {
          this.safetyTimer = window.setTimeout(finishMp3, 3500);
        }
      });

    return (async () => {
      await playOnce();
      if (mySession !== this.sessionId) return;

      if (totalPlays === 2) {
        await new Promise<void>((res) => {
          this.repeatTimer = window.setTimeout(res, 320);
        });
        if (mySession !== this.sessionId) return;
        await playOnce();
      }

      if (mySession === this.sessionId) {
        options?.onStateChange?.(false, audioPath ? 'mp3' : 'tts');
      }
    })();
  }
}

export const wordAudio = new WordPronunciationEngine();
