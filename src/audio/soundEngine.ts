import { Rarity } from '../types/game';

export type MusicScene = 'silent' | 'lobby' | 'early' | 'mid' | 'late' | 'boss';

interface MusicTheme {
  bpm: number;
  melody: number[];
  arp: number[];
  bass: number[];
  padRoots: number[];
  leadType: OscillatorType;
  bassType: OscillatorType;
  cutoff: number;
}

const THEMES: Record<Exclude<MusicScene, 'silent'>, MusicTheme> = {
  lobby: {
    bpm: 92,
    melody: [523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0, 440.0, 0, 523.25, 0, 659.25, 0, 587.33, 0],
    arp: [0, 329.63, 0, 392.0, 0, 329.63, 0, 392.0, 0, 261.63, 0, 329.63, 0, 293.66, 0, 349.23],
    bass: [130.81, 0, 0, 0, 110.0, 0, 0, 0, 87.31, 0, 0, 0, 98.0, 0, 0, 0],
    padRoots: [261.63, 220.0, 174.61, 196.0],
    leadType: 'sine',
    bassType: 'sine',
    cutoff: 1400,
  },
  early: {
    bpm: 124,
    melody: [523.25, 587.33, 659.25, 0, 783.99, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 659.25, 783.99, 0, 880.0, 783.99],
    arp: [261.63, 329.63, 392.0, 329.63, 196.0, 246.94, 293.66, 246.94, 220.0, 261.63, 329.63, 261.63, 174.61, 220.0, 261.63, 293.66],
    bass: [130.81, 0, 130.81, 196.0, 98.0, 0, 98.0, 146.83, 110.0, 0, 110.0, 164.81, 87.31, 0, 98.0, 123.47],
    padRoots: [261.63, 196.0, 220.0, 174.61],
    leadType: 'triangle',
    bassType: 'sawtooth',
    cutoff: 2100,
  },
  mid: {
    bpm: 136,
    melody: [659.25, 783.99, 880.0, 659.25, 783.99, 987.77, 880.0, 783.99, 587.33, 659.25, 783.99, 587.33, 659.25, 783.99, 1046.5, 880.0],
    arp: [329.63, 392.0, 493.88, 659.25, 293.66, 392.0, 440.0, 587.33, 261.63, 329.63, 392.0, 523.25, 293.66, 349.23, 440.0, 587.33],
    bass: [164.81, 164.81, 246.94, 164.81, 146.83, 146.83, 220.0, 146.83, 130.81, 130.81, 196.0, 130.81, 146.83, 174.61, 196.0, 220.0],
    padRoots: [164.81, 146.83, 130.81, 196.0],
    leadType: 'sawtooth',
    bassType: 'sawtooth',
    cutoff: 2450,
  },
  late: {
    bpm: 148,
    melody: [880.0, 1046.5, 1174.66, 880.0, 1318.51, 1174.66, 1046.5, 987.77, 880.0, 987.77, 1046.5, 1318.51, 1567.98, 1318.51, 1174.66, 1046.5],
    arp: [440.0, 523.25, 659.25, 880.0, 392.0, 493.88, 587.33, 783.99, 349.23, 440.0, 523.25, 698.46, 392.0, 493.88, 659.25, 783.99],
    bass: [110.0, 220.0, 110.0, 220.0, 130.81, 261.63, 130.81, 261.63, 146.83, 293.66, 146.83, 293.66, 164.81, 329.63, 196.0, 220.0],
    padRoots: [220.0, 261.63, 293.66, 329.63],
    leadType: 'sawtooth',
    bassType: 'sawtooth',
    cutoff: 2900,
  },
  boss: {
    bpm: 156,
    melody: [440.0, 0, 523.25, 493.88, 440.0, 587.33, 659.25, 0, 698.46, 659.25, 587.33, 523.25, 493.88, 523.25, 587.33, 659.25],
    arp: [220.0, 261.63, 329.63, 440.0, 220.0, 277.18, 329.63, 440.0, 174.61, 220.0, 261.63, 349.23, 196.0, 246.94, 329.63, 392.0],
    bass: [110.0, 110.0, 164.81, 110.0, 110.0, 110.0, 174.61, 164.81, 87.31, 87.31, 130.81, 87.31, 98.0, 123.47, 146.83, 164.81],
    padRoots: [110.0, 110.0, 87.31, 98.0],
    leadType: 'sawtooth',
    bassType: 'square',
    cutoff: 2600,
  },
};

type AudioCategory = 'combat' | 'summon' | 'ui' | 'event';

const CATEGORY_CAPS: Record<AudioCategory, number> = {
  combat: 3,
  summon: 2,
  ui: 3,
  event: 4,
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicDelay: DelayNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.32;
  private musicVolume = 0.135;
  private activeSfxVoices = 0;
  private readonly maxSfxVoices = 8;
  private categoryVoices: Record<AudioCategory, number> = {
    combat: 0,
    summon: 0,
    ui: 0,
    event: 0,
  };

  private lastShotTime = 0;
  private lastShotByUnit: Record<number, number> = {};
  private lastHitTime = 0;
  private lastSummonTime = 0;
  private lastTreeDmgTime = 0;
  private lastDisruptorTime = 0;
  private lastUiTapTime = 0;
  private lastChimeTime = 0;

  private musicScene: MusicScene = 'silent';
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private nextNoteTime = 0;
  private unlockBound = false;

  constructor() {
    this.bindAutoUnlock();
  }

  private bindAutoUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'running' && this.musicScene !== 'silent' && this.musicTimerId === null) {
        this.startMusicLoop();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopMusicLoop();
      } else if (!this.muted && this.musicScene !== 'silent') {
        this.startMusicLoop();
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 4;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.08;
      comp.connect(limiter);
      limiter.connect(ctx.destination);

      const sfxWarmFilter = ctx.createBiquadFilter();
      sfxWarmFilter.type = 'lowpass';
      sfxWarmFilter.frequency.value = 3200;
      sfxWarmFilter.Q.value = 0.55;
      sfxWarmFilter.connect(comp);

      const sfx = ctx.createGain();
      sfx.gain.value = this.volume;
      sfx.connect(sfxWarmFilter);
      this.sfxBus = sfx;

      const duck = ctx.createGain();
      duck.gain.value = 1.0;
      duck.connect(comp);
      this.musicDuckGain = duck;

      const mus = ctx.createGain();
      mus.gain.value = this.musicVolume;
      mus.connect(duck);
      this.musicBus = mus;

      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.24;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const dFilter = ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 1900;
      delay.connect(dFilter);
      dFilter.connect(fb);
      fb.connect(delay);
      dFilter.connect(mus);
      this.musicDelay = delay;

      const len = Math.floor(ctx.sampleRate * 0.65);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.75 * b0 + 0.25 * white;
        data[i] = b0 * 1.2;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private duckMusic(depth = 0.62, holdSec = 0.3) {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(depth, now, 0.025);
    this.musicDuckGain.gain.setTargetAtTime(1.0, now + holdSec, 0.16);
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(m ? 0 : this.musicVolume, this.ctx.currentTime, 0.03);
    }
    if (m) {
      this.stopMusicLoop();
    } else if (this.musicScene !== 'silent') {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicScene(scene: MusicScene) {
    if (this.musicScene === scene) return;
    this.musicScene = scene;
    this.musicStep = 0;
    this.stopMusicLoop();
    if (!this.muted && scene !== 'silent') {
      this.startMusicLoop();
    }
  }

  private stopMusicLoop() {
    if (this.musicTimerId !== null) {
      clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicStep(now: number, stepSec: number, idx: number, barIdx: number) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const activeTheme = THEMES[this.musicScene === 'silent' ? 'lobby' : this.musicScene];
    const isLobby = this.musicScene === 'lobby';

    // 1. Warm Chord Pad every 4 steps (battle themes only)
    if (!isLobby && idx % 4 === 0) {
      const root = activeTheme.padRoots[barIdx];
      for (const mult of [1, 1.5]) {
        const pad = ctx.createOscillator();
        const pFilt = ctx.createBiquadFilter();
        const pGain = ctx.createGain();
        pad.type = 'triangle';
        pad.frequency.setValueAtTime(root * mult, now);
        pFilt.type = 'lowpass';
        pFilt.frequency.setValueAtTime(540, now);
        pGain.gain.setValueAtTime(0.0005, now);
        pGain.gain.linearRampToValueAtTime(0.024, now + 0.06);
        pGain.gain.exponentialRampToValueAtTime(0.0005, now + stepSec * 3.1);
        pad.connect(pFilt);
        pFilt.connect(pGain);
        pGain.connect(this.musicBus);
        pad.start(now);
        pad.stop(now + stepSec * 3.2);
      }
    }

    // 2. Clean Pluck Marimba / Synth Arpeggio
    const arpFreq = activeTheme.arp[idx];
    if (arpFreq > 0) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = isLobby ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(arpFreq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(activeTheme.cutoff, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(isLobby ? 0.042 : 0.052, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, now + stepSec * (isLobby ? 0.58 : 0.74));
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicBus);
      if (!isLobby && this.musicDelay) g.connect(this.musicDelay);
      osc.start(now);
      osc.stop(now + stepSec * 0.82);
    }

    // 3. Lead Melody (soft-attack lowpassed synth)
    const mel = activeTheme.melody[idx];
    if (mel > 0) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = activeTheme.leadType;
      osc.frequency.setValueAtTime(mel, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(Math.min(2600, activeTheme.cutoff + 220), now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(isLobby ? 0.064 : 0.072, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0005, now + stepSec * (isLobby ? 0.72 : 0.96));
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicBus);
      if (!isLobby && this.musicDelay) g.connect(this.musicDelay);
      osc.start(now);
      osc.stop(now + stepSec * 1.04);
    }

    // 4. Gentle Sub-Bassline
    const bass = activeTheme.bass[idx];
    if (bass > 0) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = activeTheme.bassType === 'square' ? 'triangle' : activeTheme.bassType;
      osc.frequency.setValueAtTime(bass, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(isLobby ? 320 : 380, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(isLobby ? 0.075 : 0.105, now + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0005, now + stepSec * 0.8);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + stepSec * 0.86);
    }

    // 5. Crisp Non-Clipped Percussion (battle themes only)
    if (!isLobby && idx % 4 === 0) {
      const k = ctx.createOscillator();
      const kg = ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(118, now);
      k.frequency.exponentialRampToValueAtTime(44, now + 0.1);
      kg.gain.setValueAtTime(0.14, now);
      kg.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
      k.connect(kg);
      kg.connect(this.musicBus);
      k.start(now);
      k.stop(now + 0.13);
    } else if (!isLobby && idx % 2 === 1 && this.noiseBuffer) {
      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4600;
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.032, now);
      hg.gain.exponentialRampToValueAtTime(0.0005, now + 0.042);
      hat.connect(hp);
      hp.connect(hg);
      hg.connect(this.musicBus);
      hat.start(now);
      hat.stop(now + 0.05);
    }
  }

  private startMusicLoop() {
    if (this.muted || this.musicScene === 'silent') return;
    this.stopMusicLoop();
    const ctx = this.ensureContext();
    if (ctx) {
      this.nextNoteTime = ctx.currentTime + 0.04;
    }

    // Lookahead scheduler prevents timer jitter & audio stutters during heavy combat frames
    this.musicTimerId = window.setInterval(() => {
      if (this.muted || this.musicScene === 'silent') return;
      const c = this.ensureContext();
      if (!c || !this.musicBus || c.state !== 'running') return;
      const activeTheme = THEMES[this.musicScene];
      const stepSec = 60 / activeTheme.bpm / 2;

      if (this.nextNoteTime < c.currentTime - 0.25) {
        this.nextNoteTime = c.currentTime + 0.04;
      }

      while (this.nextNoteTime < c.currentTime + 0.14) {
        const idx = this.musicStep % 16;
        const barIdx = Math.floor(this.musicStep / 4) % 4;
        this.scheduleMusicStep(this.nextNoteTime, stepSec, idx, barIdx);
        this.musicStep++;
        this.nextNoteTime += stepSec;
      }
    }, 45);
  }

  private canAllocateVoice(category: AudioCategory, bypassCap: boolean): boolean {
    if (bypassCap) return this.activeSfxVoices < this.maxSfxVoices + 2;
    if (this.activeSfxVoices >= this.maxSfxVoices) return false;
    return this.categoryVoices[category] < CATEGORY_CAPS[category];
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
    bypassCap = false,
    category: AudioCategory = 'combat',
    filterHz = 2800
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (!this.canAllocateVoice(category, bypassCap)) return;

    const now = ctx.currentTime + 0.01 + delaySec;
    const osc = ctx.createOscillator();
    const vFilter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35, endFreq), now + duration);

    vFilter.type = 'lowpass';
    vFilter.frequency.setValueAtTime(type === 'sawtooth' ? Math.min(2000, filterHz) : filterHz, now);
    vFilter.Q.value = 0.65;

    // Gentle scaling under load prevents cumulative summing distortion
    const concurrencyScale = Math.max(0.6, 1 - this.activeSfxVoices * 0.07);
    const peak = Math.min(0.22, gainPeak * concurrencyScale);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + Math.min(0.018, duration * 0.28));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vFilter);
    vFilter.connect(g);
    g.connect(this.sfxBus);

    this.activeSfxVoices++;
    this.categoryVoices[category]++;
    osc.onended = () => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      this.categoryVoices[category] = Math.max(0, this.categoryVoices[category] - 1);
    };
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoise(
    duration: number,
    filterHz: number,
    gainPeak: number,
    delaySec = 0,
    category: AudioCategory = 'combat',
    bypassCap = false
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    if (!this.canAllocateVoice(category, bypassCap)) return;

    const now = ctx.currentTime + 0.01 + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(2400, filterHz), now);
    filter.Q.value = 1.1;

    const concurrencyScale = Math.max(0.6, 1 - this.activeSfxVoices * 0.07);
    const peak = Math.min(0.15, gainPeak * concurrencyScale);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + Math.min(0.016, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);

    this.activeSfxVoices++;
    this.categoryVoices[category]++;
    src.onended = () => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      this.categoryVoices[category] = Math.max(0, this.categoryVoices[category] - 1);
    };
    src.start(now);
    src.stop(now + duration + 0.025);
  }

  public playUiTap() {
    const now = performance.now();
    if (now - this.lastUiTapTime < 85) return;
    this.lastUiTapTime = now;
    const j = 0.97 + Math.random() * 0.06;
    this.playTone(660 * j, 860 * j, 0.05, 'sine', 0.095, 0, false, 'ui');
  }

  public playJump() {
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(260 * j, 540 * j, 0.13, 'triangle', 0.18, 0, false, 'ui');
  }

  public playHeroAbility(heroId: string) {
    this.duckMusic(0.55, 0.45);
    if (heroId === 'jm') {
      this.playTone(1180, 220, 0.44, 'sine', 0.22, 0, true, 'event');
      this.playTone(880, 310, 0.38, 'triangle', 0.15, 0.05, true, 'event');
    } else if (heroId === 'raizel') {
      this.playTone(330, 660, 0.26, 'sawtooth', 0.18, 0, true, 'event', 1800);
      this.playTone(495, 990, 0.26, 'triangle', 0.15, 0.05, true, 'event');
      this.playNoise(0.2, 2000, 0.14, 0.02, 'event', true);
    } else {
      [440, 554, 659, 880].forEach((f, i) => {
        this.playTone(f, f * 1.12, 0.14, 'triangle', 0.17, i * 0.055, true, 'event');
      });
    }
  }

  public playPlace() {
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(310 * j, 600 * j, 0.09, 'triangle', 0.19, 0, false, 'ui');
    this.playTone(465 * j, 740 * j, 0.11, 'sine', 0.15, 0.04, false, 'ui');
    this.playNoise(0.05, 1400, 0.07, 0, 'ui');
  }

  public playUpgrade() {
    this.playTone(523.25, 659.25, 0.11, 'triangle', 0.19, 0, false, 'ui');
    this.playTone(659.25, 1046.5, 0.17, 'sine', 0.19, 0.075, false, 'ui');
  }

  public playTraitUnlock() {
    this.duckMusic(0.65, 0.35);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, f * 1.03, 0.2, 'triangle', 0.17, i * 0.055, true, 'event');
    });
  }

  public playDisruptorBurst() {
    const now = performance.now();
    if (now - this.lastDisruptorTime < 180) return;
    this.lastDisruptorTime = now;
    const j = 0.94 + Math.random() * 0.12;
    this.playTone(210 * j, 72, 0.22, 'triangle', 0.13, 0, false, 'combat', 1400);
    this.playTone(620 * j, 290, 0.18, 'sine', 0.09, 0.02, false, 'combat', 2200);
    this.playNoise(0.14, 980, 0.08, 0, 'combat');
  }

  public playSell() {
    this.playTone(880, 520, 0.13, 'sine', 0.17, 0, false, 'ui');
    this.playTone(660, 990, 0.13, 'triangle', 0.14, 0.055, false, 'ui');
  }

  public playDewdropChime() {
    const now = performance.now();
    if (now - this.lastChimeTime < 360) return;
    this.lastChimeTime = now;
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(987 * j, 1318 * j, 0.11, 'sine', 0.11, 0, false, 'ui');
  }

  public playPlantShoot(unitId: number) {
    const now = performance.now();
    const lastForUnit = this.lastShotByUnit[unitId] || 0;
    if (now - this.lastShotTime < 140 || now - lastForUnit < 230) return;
    this.lastShotTime = now;
    this.lastShotByUnit[unitId] = now;
    const jitter = 0.94 + Math.random() * 0.12;
    if (unitId === 19 || unitId === 20) {
      this.playTone(610 * jitter, 240, 0.13, 'triangle', 0.068, 0, false, 'combat');
    } else if (unitId === 11 || unitId === 15 || unitId === 18) {
      this.playTone(720 * jitter, 330, 0.1, 'sine', 0.064, 0, false, 'combat');
    } else if (unitId === 8 || unitId === 17) {
      this.playTone(155 * jitter, 58, 0.15, 'triangle', 0.092, 0, false, 'combat');
    } else {
      this.playTone(410 * jitter, 210, 0.07, 'sine', 0.058, 0, false, 'combat');
    }
  }

  public playBugPop(isBoss = false) {
    const now = performance.now();
    if (!isBoss && now - this.lastHitTime < 120) return;
    this.lastHitTime = now;
    const j = 0.94 + Math.random() * 0.12;
    if (isBoss) {
      this.duckMusic(0.55, 0.45);
      this.playTone(165, 58, 0.28, 'triangle', 0.17, 0, true, 'event');
      this.playNoise(0.2, 520, 0.12, 0, 'event', true);
    } else {
      this.playTone(460 * j, 190 * j, 0.06, 'sine', 0.055, 0, false, 'combat');
    }
  }

  public playSummon(isBoss = false) {
    const now = performance.now();
    if (!isBoss && now - this.lastSummonTime < 260) return;
    this.lastSummonTime = now;
    const j = 0.95 + Math.random() * 0.1;
    if (isBoss) {
      this.duckMusic(0.52, 0.55);
      this.playTone(135, 60, 0.44, 'triangle', 0.18, 0, true, 'event');
      this.playTone(202, 92, 0.38, 'sine', 0.14, 0.06, true, 'event');
    } else {
      this.playTone(240 * j, 330 * j, 0.08, 'sine', 0.048, 0, false, 'summon');
    }
  }

  public playErupt() {
    this.playTone(210, 620, 0.18, 'triangle', 0.095, 0, false, 'combat');
  }

  public playPhaseTransition(phase: 'bloom' | 'overgrowth' | 'apex') {
    this.duckMusic(0.58, 0.45);
    const notes =
      phase === 'bloom'
        ? [523.25, 659.25, 783.99]
        : phase === 'overgrowth'
        ? [587.33, 739.99, 880, 1174.66]
        : [659.25, 880, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.22, 'triangle', 0.12, i * 0.08, true, 'event');
    });
  }

  public playTreeDamage() {
    const now = performance.now();
    if (now - this.lastTreeDmgTime < 380) return;
    this.lastTreeDmgTime = now;
    const j = 0.94 + Math.random() * 0.12;
    this.playTone(135 * j, 58, 0.18, 'triangle', 0.13, 0, false, 'combat');
  }

  public playPodDrop() {
    this.playTone(220, 95, 0.24, 'triangle', 0.2, 0, true, 'event');
    this.playNoise(0.16, 600, 0.13, 0, 'event', true);
  }

  public playPodCharge(step: number) {
    const base = 360 + step * 140;
    this.playTone(base, base * 1.25, 0.16, 'sine', 0.18, 0, true, 'event');
  }

  public playPodBurst(rarity: Rarity) {
    this.duckMusic(0.55, 0.45);
    this.playNoise(0.28, 1500, 0.18, 0, 'event', true);
    const notes =
      rarity === 'Mythic'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : rarity === 'Legendary'
        ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.26, 'triangle', 0.18, i * 0.07, true, 'event');
    });
  }

  public playDialogueStep(stepIndex = 0) {
    const pitch = 520 + (stepIndex % 4) * 90;
    this.playTone(pitch, pitch * 1.16, 0.075, 'triangle', 0.12, 0, false, 'ui');
    this.playTone(pitch * 1.5, pitch * 1.62, 0.06, 'sine', 0.08, 0.04, false, 'ui');
  }

  public playCutsceneBeat(sfx: 'chime' | 'alert' | 'roar' | 'warp') {
    this.duckMusic(0.58, 0.35);
    if (sfx === 'chime') {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        this.playTone(f, f * 1.05, 0.18, 'sine', 0.13, i * 0.055, true, 'event');
      });
    } else if (sfx === 'alert') {
      this.playTone(440, 880, 0.14, 'triangle', 0.16, 0, true, 'event');
      this.playTone(660, 990, 0.16, 'triangle', 0.14, 0.07, true, 'event');
    } else if (sfx === 'roar') {
      this.playTone(145, 58, 0.34, 'sawtooth', 0.14, 0, true, 'event', 1100);
      this.playNoise(0.24, 600, 0.12, 0.02, 'event', true);
    } else {
      this.playTone(330, 1180, 0.26, 'sine', 0.16, 0, true, 'event');
      this.playTone(495, 1320, 0.24, 'triangle', 0.11, 0.05, true, 'event');
    }
  }

  public playPadEnter() {
    this.playTone(440, 660, 0.11, 'sine', 0.14, 0, false, 'ui');
    this.playTone(660, 880, 0.14, 'triangle', 0.12, 0.05, false, 'ui');
  }

  public playVictory() {
    this.duckMusic(0.45, 0.8);
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.28, 'triangle', 0.2, i * 0.09, true, 'event');
    });
  }

  public playDefeat() {
    this.duckMusic(0.45, 0.8);
    [392, 349.23, 311.13, 261.63].forEach((n, i) => {
      this.playTone(n, n * 0.94, 0.3, 'sawtooth', 0.15, i * 0.11, true, 'event', 1500);
    });
  }
}

export const soundEngine = new SoundEngine();
