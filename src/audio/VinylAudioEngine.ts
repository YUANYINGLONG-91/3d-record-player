import type { AlbumRecord, TrackItem } from '../types/album';

export interface PlaybackSnapshot {
  isPlaying: boolean;
  progress: number; // 0..1
  currentTime: number;
  duration: number;
  isSynthesized: boolean;
}

/**
 * Dual-mode Turntable Audio Engine:
 * - Plays real audio (uploaded MP3/WAV/FLAC or iTunes 30s AAC previewUrl) when present.
 * - Falls back to warm Web Audio API vinyl surface crackle + genre-matched ambient chord loop
 *   so every vinyl record on the shelf can spin and be auditioned smoothly.
 */
export class VinylAudioEngine {
  private audioEl: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private synthGain: GainNode | null = null;
  private synthOscs: OscillatorNode[] = [];
  private synthInterval = 0;

  private isPlaying = false;
  private isSynthesized = false;
  private synthDuration = 30;
  private synthElapsed = 0;
  private synthTimer = 0;
  private volume = 0.72;
  private crackleEnabled = true;

  private onUpdate?: (snap: PlaybackSnapshot) => void;
  private onEnded?: () => void;

  constructor(onUpdate?: (snap: PlaybackSnapshot) => void, onEnded?: () => void) {
    this.onUpdate = onUpdate;
    this.onEnded = onEnded;

    this.audioEl = new Audio();
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.volume = this.volume;

    this.audioEl.addEventListener('timeupdate', () => this.emitSnapshot());
    this.audioEl.addEventListener('ended', () => {
      this.stop();
      this.onEnded?.();
    });
    this.audioEl.addEventListener('error', () => {
      // Fallback gracefully to synth if remote stream blocked
      if (this.isPlaying && !this.isSynthesized) {
        this.startSynthesizedTrack('Jazz');
      }
    });
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.audioEl.volume = this.volume;
    if (this.synthGain) {
      this.synthGain.gain.setTargetAtTime(this.volume * 0.22, this.ctx?.currentTime ?? 0, 0.05);
    }
    if (this.crackleGain) {
      this.crackleGain.gain.setTargetAtTime(this.crackleEnabled ? this.volume * 0.09 : 0, this.ctx?.currentTime ?? 0, 0.05);
    }
  }

  public setCrackleEnabled(enabled: boolean): void {
    this.crackleEnabled = enabled;
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(enabled && this.isPlaying ? this.volume * 0.09 : 0, this.ctx.currentTime, 0.06);
    }
  }

  private startVinylCrackle(): void {
    const ctx = this.ensureContext();
    this.stopVinylCrackle();

    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Warm pink-ish rumble + occasional micro dust pop
      last = (last + 0.03 * white) / 1.03;
      const pop = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.55 : 0;
      data[i] = last * 0.28 + pop;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = this.crackleEnabled ? this.volume * 0.09 : 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.crackleSource = src;
    this.crackleGain = gain;
  }

  private stopVinylCrackle(): void {
    try {
      this.crackleSource?.stop();
      this.crackleSource?.disconnect();
      this.crackleGain?.disconnect();
    } catch {
      // ignore
    }
    this.crackleSource = null;
    this.crackleGain = null;
  }

  private playNeedleDropClick(): void {
    try {
      const ctx = this.ensureContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(this.volume * 0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.095);
    } catch {
      // ignore
    }
  }

  private startSynthesizedTrack(genre: string): void {
    this.stopSynthesizedTrack();
    const ctx = this.ensureContext();
    this.isSynthesized = true;
    this.synthElapsed = 0;
    this.synthDuration = 32;

    const master = ctx.createGain();
    master.gain.value = this.volume * 0.22;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1250;

    master.connect(lowpass);
    lowpass.connect(ctx.destination);
    this.synthGain = master;

    // Warm Rhodes/pad chord voicings tailored roughly by genre
    const isDark = /rock|house|electronic|idm/i.test(genre);
    const chords = isDark
      ? [
          [146.83, 220.0, 261.63, 329.63], // Dm9
          [130.81, 196.0, 246.94, 293.66], // Cmaj9
          [116.54, 174.61, 220.0, 261.63], // Bbmaj9
          [110.0, 164.81, 196.0, 246.94], // Am7
        ]
      : [
          [174.61, 220.0, 261.63, 329.63], // Fmaj7
          [164.81, 196.0, 246.94, 293.66], // Em7
          [146.83, 174.61, 220.0, 261.63], // Dm7
          [130.81, 196.0, 246.94, 329.63], // Cmaj7
        ];

    let chordIdx = 0;
    const playChord = (freqs: number[]) => {
      this.synthOscs.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      this.synthOscs = [];

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.22 / freqs.length, ctx.currentTime + 0.45);
        g.gain.exponentialRampToValueAtTime(0.11 / freqs.length, ctx.currentTime + 3.4);
        osc.connect(g);
        g.connect(master);
        osc.start();
        this.synthOscs.push(osc);
      });
    };

    playChord(chords[0]);
    this.synthInterval = window.setInterval(() => {
      chordIdx = (chordIdx + 1) % chords.length;
      playChord(chords[chordIdx]);
    }, 3600);

    this.synthTimer = window.setInterval(() => {
      if (!this.isPlaying) return;
      this.synthElapsed += 0.25;
      if (this.synthElapsed >= this.synthDuration) {
        this.synthElapsed = 0;
      }
      this.emitSnapshot();
    }, 250);
  }

  private stopSynthesizedTrack(): void {
    window.clearInterval(this.synthInterval);
    window.clearInterval(this.synthTimer);
    this.synthOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    this.synthOscs = [];
    this.synthGain?.disconnect();
    this.synthGain = null;
  }

  public async playAlbumTrack(album: AlbumRecord, track?: TrackItem): Promise<void> {
    this.stop(false);
    this.isPlaying = true;
    this.playNeedleDropClick();
    this.startVinylCrackle();

    const srcUrl = track?.previewUrl || album.audioUrl;
    if (srcUrl) {
      this.isSynthesized = false;
      this.audioEl.src = srcUrl;
      this.audioEl.currentTime = 0;
      try {
        await this.audioEl.play();
        this.emitSnapshot();
        return;
      } catch {
        // Fall through to synthesized ambient audition if autoplay or source fails
      }
    }

    this.startSynthesizedTrack(album.genre);
    this.emitSnapshot();
  }

  public togglePause(): boolean {
    if (this.isPlaying) {
      this.isPlaying = false;
      if (!this.isSynthesized) {
        this.audioEl.pause();
      } else {
        this.stopSynthesizedTrack();
      }
      this.stopVinylCrackle();
    } else {
      this.isPlaying = true;
      this.playNeedleDropClick();
      this.startVinylCrackle();
      if (!this.isSynthesized && this.audioEl.src) {
        void this.audioEl.play();
      } else {
        this.startSynthesizedTrack('Jazz');
      }
    }
    this.emitSnapshot();
    return this.isPlaying;
  }

  public seek(progress: number): void {
    const p = Math.max(0, Math.min(1, progress));
    if (!this.isSynthesized && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
      this.audioEl.currentTime = p * this.audioEl.duration;
    } else {
      this.synthElapsed = p * this.synthDuration;
    }
    this.emitSnapshot();
  }

  public stop(emit = true): void {
    this.isPlaying = false;
    this.audioEl.pause();
    this.audioEl.removeAttribute('src');
    this.stopSynthesizedTrack();
    this.stopVinylCrackle();
    if (emit) this.emitSnapshot();
  }

  private emitSnapshot(): void {
    if (!this.onUpdate) return;
    if (!this.isSynthesized) {
      const duration = Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0 ? this.audioEl.duration : 30;
      const currentTime = this.audioEl.currentTime || 0;
      this.onUpdate({
        isPlaying: this.isPlaying,
        progress: Math.min(1, currentTime / duration),
        currentTime,
        duration,
        isSynthesized: false,
      });
    } else {
      this.onUpdate({
        isPlaying: this.isPlaying,
        progress: this.synthElapsed / this.synthDuration,
        currentTime: this.synthElapsed,
        duration: this.synthDuration,
        isSynthesized: true,
      });
    }
  }

  public dispose(): void {
    this.stop(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
