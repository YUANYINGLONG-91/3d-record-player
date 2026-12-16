import type { AlbumRecord, AmbientMixerLevels, LyricLine, TrackItem } from '../types/album';
import { fetchNeteaseLyrics, resolveNeteaseSongUrl } from '../services/neteaseService';
import { fetchQqLyrics, resolveQqSongUrl } from '../services/qqMusicService';
import { fetchLrclibLyrics } from '../services/lrclibService';
import { parseSyncedLyrics } from './lyricsParser';

export type StreamSourceKind = 'netease' | 'qqmusic' | 'spotify' | 'local' | 'preview' | 'synth';

export interface PlaybackSnapshot {
  isPlaying: boolean;
  loading: boolean;
  progress: number; // 0..1
  currentTime: number;
  duration: number;
  isSynthesized: boolean;
  streamSource: StreamSourceKind;
  lyrics: LyricLine[];
  statusNotice?: string;
}

/**
 * Full-Featured Vinyl Turntable Audio Engine:
 * - Resolves live NetEase Cloud Music full-track URLs & synced LRC lyrics dynamically.
 * - Plays multi-track local MP3/FLAC/WAV uploads & Apple Music/iTunes previews.
 * - Falls back to warm Web Audio analog synth + authentic vinyl surface crackle when offline/no audio.
 */
export class VinylAudioEngine {
  private audioEl: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private fireSource: AudioBufferSourceNode | null = null;
  private fireGain: GainNode | null = null;
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanGain: GainNode | null = null;
  private oceanLfo: OscillatorNode | null = null;
  private ambientLevels: AmbientMixerLevels = { crackle: 0.55, rain: 0, fireplace: 0, ocean: 0 };
  private synthGain: GainNode | null = null;
  private synthOscs: OscillatorNode[] = [];
  private synthInterval = 0;

  private isPlaying = false;
  private loading = false;
  private isSynthesized = false;
  private streamSource: StreamSourceKind = 'synth';
  private lyrics: LyricLine[] = [];
  private statusNotice: string | undefined;
  private playRequestSeq = 0;

  private synthDuration = 32;
  private synthElapsed = 0;
  private synthTimer = 0;
  private volume = 0.75;
  private crackleEnabled = true;

  private onUpdate?: (snap: PlaybackSnapshot) => void;
  private onEnded?: () => void;

  constructor(onUpdate?: (snap: PlaybackSnapshot) => void, onEnded?: () => void) {
    this.onUpdate = onUpdate;
    this.onEnded = onEnded;

    this.audioEl = new Audio();
    // Do NOT force crossOrigin='anonymous' so NetEase CDN MP3/FLAC URLs stream cleanly without CORS blocks
    this.audioEl.preload = 'auto';
    this.audioEl.volume = this.volume;

    this.audioEl.addEventListener('timeupdate', () => this.emitSnapshot());
    this.audioEl.addEventListener('loadedmetadata', () => this.emitSnapshot());
    this.audioEl.addEventListener('ended', () => {
      this.isPlaying = false;
      this.stopVinylCrackle();
      this.emitSnapshot();
      this.onEnded?.();
    });
    this.audioEl.addEventListener('error', () => {
      if (this.isPlaying && !this.isSynthesized) {
        this.statusNotice = 'Stream unavailable (VIP/region restricted) — switched to analog preview';
        this.startSynthesizedTrack('Jazz');
        this.emitSnapshot();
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

  public getLiveEnergy(): number {
    if (!this.isPlaying) return 0;
    const t = this.isSynthesized ? this.synthElapsed : this.audioEl.currentTime || 0;
    // Smooth musical beat envelope (subtle breathing glow for 3D credenza LEDs)
    const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 5.8), 2.2);
    const swell = 0.5 + 0.5 * Math.sin(t * 1.45);
    return (0.28 + 0.48 * beat + 0.24 * swell) * Math.max(0.25, this.volume);
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.audioEl.volume = this.volume;
    if (this.synthGain) {
      this.synthGain.gain.setTargetAtTime(this.volume * 0.22, this.ctx?.currentTime ?? 0, 0.05);
    }
    if (this.crackleGain) {
      this.crackleGain.gain.setTargetAtTime(
        this.crackleEnabled && this.isPlaying ? this.volume * 0.095 * this.ambientLevels.crackle : 0,
        this.ctx?.currentTime ?? 0,
        0.05
      );
    }
  }

  public setCrackleEnabled(enabled: boolean): void {
    this.crackleEnabled = enabled;
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(
        enabled && this.isPlaying ? this.volume * 0.095 * this.ambientLevels.crackle : 0,
        this.ctx.currentTime,
        0.06
      );
    }
  }

  public setAmbientMixer(levels: Partial<AmbientMixerLevels>): void {
    this.ambientLevels = { ...this.ambientLevels, ...levels };

    // Crackle level
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(
        this.crackleEnabled && this.isPlaying ? this.volume * 0.095 * this.ambientLevels.crackle : 0,
        this.ctx.currentTime,
        0.08
      );
    }

    // Rain channel
    if (this.ambientLevels.rain > 0.01) this.startRainAmbience(this.ambientLevels.rain);
    else this.stopRainAmbience();

    // Fireplace hearth crackle channel
    if (this.ambientLevels.fireplace > 0.01) this.startFireplaceAmbience(this.ambientLevels.fireplace);
    else this.stopFireplaceAmbience();

    // Ocean surf waves channel
    if (this.ambientLevels.ocean > 0.01) this.startOceanAmbience(this.ambientLevels.ocean);
    else this.stopOceanAmbience();
  }

  public setRainAmbience(enabled: boolean, level?: number): void {
    const target = enabled ? (typeof level === 'number' ? level : Math.max(0.45, this.ambientLevels.rain || 0.45)) : 0;
    this.setAmbientMixer({ rain: target });
  }

  private startRainAmbience(level: number): void {
    try {
      const ctx = this.ensureContext();
      if (this.rainSource && this.rainGain) {
        this.rainGain.gain.setTargetAtTime(level * 0.28, ctx.currentTime, 0.25);
        return;
      }

      const length = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const out = buffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
          b6 = white * 0.115926;

          const drop = Math.random() < 0.00032 ? (Math.random() * 2 - 1) * 0.28 : 0;
          const edge = Math.min(1, i / 2048, (length - 1 - i) / 2048);
          out[i] = (pink + drop) * edge;
        }
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1750;
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 170;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(level * 0.28, ctx.currentTime + 0.55);

      src.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.rainSource = src;
      this.rainGain = gain;
    } catch {
      // ignore before gesture
    }
  }

  private stopRainAmbience(): void {
    if (this.rainGain && this.ctx) {
      try {
        this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      } catch { /* ignore */ }
    }
    const oldSrc = this.rainSource;
    this.rainSource = null;
    this.rainGain = null;
    if (oldSrc) {
      setTimeout(() => {
        try { oldSrc.stop(); oldSrc.disconnect(); } catch { /* ignore */ }
      }, 260);
    }
  }

  private startFireplaceAmbience(level: number): void {
    try {
      const ctx = this.ensureContext();
      if (this.fireSource && this.fireGain) {
        this.fireGain.gain.setTargetAtTime(level * 0.34, ctx.currentTime, 0.25);
        return;
      }

      // Warm brownian hearth roar + crisp organic pine-wood ember crackles
      const length = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const out = buffer.getChannelData(ch);
        let brown = 0;
        let popDecay = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          brown = (brown + 0.018 * white) / 1.018;
          if (Math.random() < 0.00042) {
            popDecay = (0.4 + Math.random() * 0.6) * (Math.random() < 0.5 ? 1 : -1);
          }
          popDecay *= 0.94;
          const edge = Math.min(1, i / 2048, (length - 1 - i) / 2048);
          out[i] = (brown * 0.55 + popDecay * 0.32) * edge;
        }
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1100;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(level * 0.34, ctx.currentTime + 0.55);

      src.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.fireSource = src;
      this.fireGain = gain;
    } catch { /* ignore */ }
  }

  private stopFireplaceAmbience(): void {
    if (this.fireGain && this.ctx) {
      try { this.fireGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15); } catch { /* ignore */ }
    }
    const oldSrc = this.fireSource;
    this.fireSource = null;
    this.fireGain = null;
    if (oldSrc) {
      setTimeout(() => {
        try { oldSrc.stop(); oldSrc.disconnect(); } catch { /* ignore */ }
      }, 260);
    }
  }

  private startOceanAmbience(level: number): void {
    try {
      const ctx = this.ensureContext();
      if (this.oceanSource && this.oceanGain) {
        this.oceanGain.gain.setTargetAtTime(level * 0.26, ctx.currentTime, 0.25);
        return;
      }

      // Soft rolling stereo ocean surf modulated by a slow 0.11 Hz wave LFO
      const length = ctx.sampleRate * 5;
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const out = buffer.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lp = lp * 0.96 + white * 0.04;
          const edge = Math.min(1, i / 4096, (length - 1 - i) / 4096);
          out[i] = lp * 0.9 * edge;
        }
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 320;
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start();

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(level * 0.26, ctx.currentTime + 0.7);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.oceanSource = src;
      this.oceanGain = gain;
      this.oceanLfo = lfo;
    } catch { /* ignore */ }
  }

  private stopOceanAmbience(): void {
    if (this.oceanGain && this.ctx) {
      try { this.oceanGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15); } catch { /* ignore */ }
    }
    const oldSrc = this.oceanSource;
    const oldLfo = this.oceanLfo;
    this.oceanSource = null;
    this.oceanGain = null;
    this.oceanLfo = null;
    if (oldSrc || oldLfo) {
      setTimeout(() => {
        try { oldSrc?.stop(); oldSrc?.disconnect(); } catch { /* ignore */ }
        try { oldLfo?.stop(); oldLfo?.disconnect(); } catch { /* ignore */ }
      }, 260);
    }
  }

  private startVinylCrackle(): void {
    try {
      const ctx = this.ensureContext();
      this.stopVinylCrackle();

      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.03 * white) / 1.03;
        const pop = Math.random() < 0.0005 ? (Math.random() * 2 - 1) * 0.48 : 0;
        data[i] = last * 0.24 + pop;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = this.crackleEnabled ? this.volume * 0.075 : 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.crackleSource = src;
      this.crackleGain = gain;
    } catch {
      // ignore if audio context blocked
    }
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
      gain.gain.setValueAtTime(this.volume * 0.14, ctx.currentTime);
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
    this.streamSource = 'synth';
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

    const isDark = /rock|house|electronic|idm/i.test(genre);
    const chords = isDark
      ? [
          [146.83, 220.0, 261.63, 329.63],
          [130.81, 196.0, 246.94, 293.66],
          [116.54, 174.61, 220.0, 261.63],
          [110.0, 164.81, 196.0, 246.94],
        ]
      : [
          [174.61, 220.0, 261.63, 329.63],
          [164.81, 196.0, 246.94, 293.66],
          [146.83, 174.61, 220.0, 261.63],
          [130.81, 196.0, 246.94, 329.63],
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
        this.isPlaying = false;
        this.stopSynthesizedTrack();
        this.stopVinylCrackle();
        this.emitSnapshot();
        this.onEnded?.();
        return;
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
    const seq = ++this.playRequestSeq;
    this.stop(false);
    this.loading = true;
    this.lyrics = [];
    this.statusNotice = undefined;
    this.emitSnapshot();

    let resolvedUrl: string | undefined;
    let sourceKind: StreamSourceKind = 'synth';

    if (track?.neteaseId) {
      const [songUrl, lrc] = await Promise.all([
        resolveNeteaseSongUrl(track.neteaseId),
        fetchNeteaseLyrics(track.neteaseId),
      ]);
      if (seq !== this.playRequestSeq) return;
      this.lyrics = lrc;
      if (songUrl) {
        resolvedUrl = songUrl;
        sourceKind = 'netease';
      }
    } else if (track?.qqSongMid) {
      const [songUrl, lrc] = await Promise.all([
        resolveQqSongUrl(track.qqSongMid),
        fetchQqLyrics(track.qqSongMid),
      ]);
      if (seq !== this.playRequestSeq) return;
      this.lyrics = lrc;
      if (songUrl) {
        resolvedUrl = songUrl;
        sourceKind = 'qqmusic';
      }
    } else if (track?.audioUrl) {
      resolvedUrl = track.audioUrl;
      sourceKind = 'local';
    } else if (track?.previewUrl) {
      resolvedUrl = track.previewUrl;
      sourceKind = track.spotifyId ? 'spotify' : 'preview';
    } else if (album.audioUrl) {
      resolvedUrl = album.audioUrl;
      sourceKind = album.audioUrl.startsWith('blob:') ? 'local' : album.spotifyId ? 'spotify' : 'preview';
    }

    if (seq !== this.playRequestSeq) return;

    // 1. Instant local .lrc parsing if dropped with local audio folder
    if (this.lyrics.length === 0 && track?.lrcText) {
      this.lyrics = parseSyncedLyrics(track.lrcText);
    }

    // 2. Non-blocking LRCLIB synced lyrics fallback for all curated / iTunes / Spotify / local tracks!
    if (this.lyrics.length === 0) {
      const targetTitle = track?.title || album.title;
      const targetArtist = track?.artist || album.artist;
      void fetchLrclibLyrics(targetTitle, targetArtist, album.title, track?.durationMs ? track.durationMs / 1000 : undefined).then(
        (fallbackLines) => {
          if (seq !== this.playRequestSeq || this.lyrics.length > 0 || fallbackLines.length === 0) return;
          this.lyrics = fallbackLines;
          this.emitSnapshot();
        }
      );
    }

    this.loading = false;
    this.isPlaying = true;
    this.playNeedleDropClick();
    this.startVinylCrackle();

    if (resolvedUrl) {
      this.isSynthesized = false;
      this.streamSource = sourceKind;
      this.audioEl.src = resolvedUrl;
      this.audioEl.currentTime = 0;
      try {
        await this.audioEl.play();
        this.emitSnapshot();
        return;
      } catch {
        // Fallback smoothly if remote stream fails or is VIP-locked
        this.statusNotice =
          sourceKind === 'netease'
            ? 'Track requires VIP or bridge — switched to analog preview'
            : undefined;
      }
    }

    this.startSynthesizedTrack(album.genre);
    this.emitSnapshot();
  }

  public togglePause(): boolean {
    if (this.loading) return false;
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

  public seekToTime(seconds: number): void {
    const sec = Math.max(0, seconds);
    if (!this.isSynthesized && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
      this.audioEl.currentTime = Math.min(this.audioEl.duration - 0.1, sec);
    } else {
      this.synthElapsed = Math.min(this.synthDuration - 0.1, sec);
    }
    this.emitSnapshot();
  }

  public stop(emit = true): void {
    this.isPlaying = false;
    this.loading = false;
    this.audioEl.pause();
    this.audioEl.removeAttribute('src');
    this.stopSynthesizedTrack();
    this.stopVinylCrackle();
    if (emit) this.emitSnapshot();
  }

  private emitSnapshot(): void {
    if (!this.onUpdate) return;
    if (!this.isSynthesized) {
      const duration =
        Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0 ? this.audioEl.duration : 30;
      const currentTime = this.audioEl.currentTime || 0;
      this.onUpdate({
        isPlaying: this.isPlaying,
        loading: this.loading,
        progress: Math.min(1, currentTime / duration),
        currentTime,
        duration,
        isSynthesized: false,
        streamSource: this.streamSource,
        lyrics: this.lyrics,
        statusNotice: this.statusNotice,
      });
    } else {
      this.onUpdate({
        isPlaying: this.isPlaying,
        loading: this.loading,
        progress: this.synthElapsed / this.synthDuration,
        currentTime: this.synthElapsed,
        duration: this.synthDuration,
        isSynthesized: true,
        streamSource: 'synth',
        lyrics: this.lyrics,
        statusNotice: this.statusNotice,
      });
    }
  }

  public dispose(): void {
    this.stop(false);
    this.stopRainAmbience();
    this.stopFireplaceAmbience();
    this.stopOceanAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
