import { WeaponId } from '../types/game';
import { WEAPONS } from './weapons';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.85;

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.005) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 0.5;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private getOut(): AudioNode {
    return this.masterGain ?? this.ctx!.destination;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.min(1, Math.max(0, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playGunshot(weaponId: WeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const spec = WEAPONS[weaponId].sound;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = weaponId === 'revolver' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(spec.baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(spec.punchFreq, now + 0.085);

    oscGain.gain.setValueAtTime(spec.gain, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(oscGain);
    oscGain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.15);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(spec.noiseFilterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + spec.noiseDuration);
    filter.Q.value = 0.85;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(spec.gain * 1.15, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + spec.noiseDuration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.getOut());
    noise.start(now);
    noise.stop(now + spec.noiseDuration + 0.02);

    const mechStart = now + spec.mechDelayMs / 1000;
    const mechOsc = ctx.createOscillator();
    const mechGain = ctx.createGain();
    mechOsc.type = 'square';
    mechOsc.frequency.setValueAtTime(spec.mechFreq, mechStart);
    mechOsc.frequency.exponentialRampToValueAtTime(spec.mechFreq * 0.45, mechStart + 0.025);

    mechGain.gain.setValueAtTime(0.055, mechStart);
    mechGain.gain.exponentialRampToValueAtTime(0.001, mechStart + 0.03);

    mechOsc.connect(mechGain);
    mechGain.connect(this.getOut());
    mechOsc.start(mechStart);
    mechOsc.stop(mechStart + 0.035);
  }

  public playEmptyClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.02);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playReload(weaponId: WeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const stages =
      weaponId === 'revolver'
        ? [
            { t: 0.05, f1: 720, f2: 420, dur: 0.06, g: 0.14 },
            { t: 0.35, f1: 1150, f2: 680, dur: 0.09, g: 0.11 },
            { t: 1.05, f1: 520, f2: 960, dur: 0.07, g: 0.14 },
            { t: 1.38, f1: 1450, f2: 880, dur: 0.05, g: 0.17 },
          ]
        : [
            { t: 0.04, f1: 950, f2: 480, dur: 0.05, g: 0.13 },
            { t: 0.25, f1: 420, f2: 240, dur: 0.08, g: 0.09 },
            { t: 0.78, f1: 480, f2: 980, dur: 0.07, g: 0.16 },
            { t: 1.02, f1: 1750, f2: 720, dur: 0.06, g: 0.14 },
          ];

    stages.forEach((s) => {
      const start = now + s.t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(s.f1, start);
      osc.frequency.exponentialRampToValueAtTime(s.f2, start + s.dur);
      gain.gain.setValueAtTime(s.g, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + s.dur + 0.01);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(start);
      osc.stop(start + s.dur + 0.02);
    });
  }

  public playTargetHit(streak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchBoost = Math.min(streak, 12) * 32;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760 + pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(1140 + pitchBoost, now + 0.07);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playHeadshotHit(streak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const boost = Math.min(streak, 10) * 38;

    // Bright dual-harmonic helmet/crisp metallic dink
    const freqs = [1380 + boost, 2070 + boost];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, now + 0.16);
      gain.gain.setValueAtTime(idx === 0 ? 0.26 : 0.18, now + idx * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.24);
    });
  }

  public playBodyHit(streak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const boost = Math.min(streak, 10) * 14;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420 + boost, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.085);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playTargetExpire(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playTrackingTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.028);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playMiss(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.06);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playTerminalStart(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(start);
      osc.stop(start + 0.17);
    });
  }

  public playTestFinish(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [659.25, 523.25, 783.99];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(start);
      osc.stop(start + 0.27);
    });
  }

  public playWeaponSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.045);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.055);
  }
}
