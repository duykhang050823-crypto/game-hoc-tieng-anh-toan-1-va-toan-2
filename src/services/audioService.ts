import type { SpellingStandard } from '../types/game';

class AudioAndSpeechService {
  private ctx: AudioContext | null = null;
  private soundEnabled = true;
  private speechEnabled = true;
  private spelling: SpellingStandard = 'US';
  private initializedVisibility = false;

  public configure(opts: {
    soundEnabled?: boolean;
    speechEnabled?: boolean;
    spelling?: SpellingStandard;
  }) {
    if (typeof opts.soundEnabled === 'boolean') this.soundEnabled = opts.soundEnabled;
    if (typeof opts.speechEnabled === 'boolean') this.speechEnabled = opts.speechEnabled;
    if (opts.spelling) this.spelling = opts.spelling;
  }

  private ensureContext(): AudioContext | null {
    if (!this.soundEnabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      if (!this.initializedVisibility) {
        this.initializedVisibility = true;
        document.addEventListener('visibilitychange', () => {
          if (!this.ctx) return;
          if (document.hidden) {
            this.ctx.suspend().catch(() => {});
          } else if (this.soundEnabled) {
            this.ctx.resume().catch(() => {});
          }
        });
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.14,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(540, 0.07, 'sine', 0.08, 0, 680);
  }

  public playFlip() {
    this.playTone(380, 0.09, 'triangle', 0.09, 0, 620);
  }

  public playCorrect(combo = 1) {
    const boost = Math.min(combo - 1, 6) * 28;
    // Warm marimba major triad arpeggio
    this.playTone(523.25 + boost, 0.14, 'triangle', 0.14, 0);
    this.playTone(659.25 + boost, 0.16, 'triangle', 0.13, 0.06);
    this.playTone(783.99 + boost, 0.24, 'sine', 0.12, 0.12);
  }

  public playZap() {
    this.playTone(780, 0.11, 'sine', 0.11, 0, 1320);
    this.playTone(1046, 0.18, 'triangle', 0.1, 0.07);
  }

  public playWrong() {
    // Soft gentle wooden "boop-boop", non-punishing for young learners
    this.playTone(310, 0.14, 'triangle', 0.11, 0, 260);
    this.playTone(235, 0.22, 'sine', 0.1, 0.11, 210);
  }

  public playPortalWhoosh() {
    this.playTone(340, 0.18, 'sine', 0.09, 0, 640);
  }

  public playFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.28, 'triangle', 0.14, i * 0.09);
      this.playTone(n * 0.5, 0.28, 'sine', 0.07, i * 0.09);
    });
  }

  public speak(text: string, force = false, rate = 0.92) {
    if ((!this.speechEnabled && !force) || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;

    const cleanText = text
      .replace(/_{2,}/g, ' blank ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleanText);
      const targetLang = this.spelling === 'UK' ? 'en-GB' : 'en-US';
      utter.lang = targetLang;
      utter.rate = Math.max(0.55, Math.min(1.2, rate));
      utter.pitch = 1.04;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const preferred =
          voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (preferred) utter.voice = preferred;
      }

      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on headless browsers without voices
    }
  }

  public stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }
}

export const audioService = new AudioAndSpeechService();
