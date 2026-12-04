/**
 * Zero-dependency Web Audio API Sound Effects & Ambient Game Music Synthesizer
 */
class SoundManager {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = false;
    this.sfxVolume = 0.7;
    this.musicVolume = 0.25;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  configure({ soundEnabled, musicEnabled, sfxVolume, musicVolume }) {
    if (soundEnabled !== undefined) this.soundEnabled = soundEnabled;
    if (sfxVolume !== undefined) this.sfxVolume = sfxVolume;
    if (musicVolume !== undefined) this.musicVolume = musicVolume;
    if (musicEnabled !== undefined) {
      const changed = this.musicEnabled !== musicEnabled;
      this.musicEnabled = musicEnabled;
      if (changed) {
        if (musicEnabled) this.startMusic();
        else this.stopMusic();
      }
    }
  }

  playTone({ freq = 440, type = 'sine', duration = 0.12, gain = 0.2, delay = 0, slideTo = null }) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    const vol = Math.max(0.001, gain * this.sfxVolume);
    amp.gain.setValueAtTime(vol, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playDiceRoll() {
    if (!this.soundEnabled) return;
    const taps = [0, 0.055, 0.115, 0.18, 0.25, 0.33];
    taps.forEach((d, i) => {
      this.playTone({
        freq: 220 + (i % 3) * 85 + Math.random() * 40,
        type: 'triangle',
        duration: 0.045,
        gain: 0.16,
        delay: d,
        slideTo: 140,
      });
    });
  }

  playStepHop(stepIdx = 0) {
    this.playTone({
      freq: 420 + (stepIdx % 6) * 35,
      type: 'sine',
      duration: 0.08,
      gain: 0.18,
      slideTo: 560 + (stepIdx % 6) * 30,
    });
  }

  playSixSparkle() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone({ freq: f, type: 'triangle', duration: 0.14, gain: 0.16, delay: idx * 0.055 });
    });
  }

  playCapture() {
    this.playTone({ freq: 520, type: 'sawtooth', duration: 0.16, gain: 0.2, slideTo: 110 });
    this.playTone({ freq: 180, type: 'square', duration: 0.22, gain: 0.15, delay: 0.08, slideTo: 70 });
  }

  playHomeReach() {
    [587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
      this.playTone({ freq: f, type: 'sine', duration: 0.2, gain: 0.2, delay: idx * 0.07 });
    });
  }

  playWinFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
    const times = [0, 0.11, 0.22, 0.34, 0.48, 0.6, 0.74];
    notes.forEach((f, i) => {
      this.playTone({
        freq: f,
        type: 'triangle',
        duration: i === notes.length - 1 ? 0.5 : 0.16,
        gain: 0.24,
        delay: times[i],
      });
    });
  }

  playClick() {
    this.playTone({ freq: 620, type: 'sine', duration: 0.045, gain: 0.08, slideTo: 480 });
  }

  playEmoji() {
    this.playTone({ freq: 740, type: 'sine', duration: 0.09, gain: 0.1, slideTo: 980 });
  }

  playLadderClimb() {
    [440, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone({ freq: f, type: 'triangle', duration: 0.12, gain: 0.17, delay: idx * 0.075 });
    });
  }

  playSnakeSlide() {
    this.playTone({ freq: 620, type: 'sawtooth', duration: 0.28, gain: 0.15, slideTo: 165 });
    this.playTone({ freq: 340, type: 'sine', duration: 0.25, gain: 0.14, delay: 0.16, slideTo: 110 });
  }

  playOvershoot() {
    this.playTone({ freq: 320, type: 'triangle', duration: 0.12, gain: 0.13, slideTo: 220 });
  }

  startMusic() {
    this.stopMusic();
    if (!this.musicEnabled) return;
    const scale = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23];
    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const freq = scale[this.musicStep % scale.length];
      this.musicStep += 1;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const vol = Math.max(0.001, 0.08 * this.musicVolume);
      amp.gain.setValueAtTime(0.001, now);
      amp.gain.linearRampToValueAtTime(vol, now + 0.04);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    }, 480);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundManager = new SoundManager();
