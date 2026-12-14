import type { AlbumRecord, LyricLine, TrackItem } from '../types/album';
import { fetchNeteaseLyrics, resolveNeteaseSongUrl } from '../services/neteaseService';
import { fetchQqLyrics, resolveQqSongUrl } from '../services/qqMusicService';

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
        this.crackleEnabled && this.isPlaying ? this.volume * 0.075 : 0,
        this.ctx?.currentTime ?? 0,
        0.05
      );
    }
  }

  public setCrackleEnabled(enabled: boolean): void {
    this.crackleEnabled = enabled;
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(
        enabled && this.isPlaying ? this.volume * 0.075 : 0,
        this.ctx.currentTime,
        0.06
      );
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
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
