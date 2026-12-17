import * as THREE from 'three';
import type { RoomAmbianceMode } from '../../types/album';
import {
  buildCustomDreamworldMood,
  DREAMWORLD_MOODS,
  type CustomMediaFeed,
  type DreamworldMood,
  type IDreamworldScene,
} from './DreamworldTypes';
import { KyotoBambooWorld } from './KyotoBambooWorld';
import { MalibuMirrorSeaWorld } from './MalibuMirrorSeaWorld';
import { TokyoRainRooftopWorld } from './TokyoRainRooftopWorld';
import { NordicAuroraWorld } from './NordicAuroraWorld';
import { CyberNeonAlleyWorld } from './CyberNeonAlleyWorld';
import { CustomDreamSanctuaryWorld } from './CustomDreamSanctuaryWorld';

const SWITCH_DURATION_MS = 620;

/**
 * Lazy-Cached Dreamworld Stage Orchestrator:
 * - Instantiates each high-detail 3D Dreamworld only when first entered (zero cold-start penalty!)
 * - Drives smooth Room <-> Dreamworld spatial morphs (driven by stageBlend)
 * - Drives CLEAN SEQUENTIAL Dreamworld <-> Dreamworld transitions (outgoing world dips cleanly to 0
 *   before incoming world emerges from mist, guaranteeing ZERO overlapping 3D geometry between worlds!)
 */
export class DreamworldManager {
  public readonly root = new THREE.Group();

  private cache = new Map<RoomAmbianceMode, IDreamworldScene>();
  private activeMode: RoomAmbianceMode = 'malibu-sunset';
  private prevMode: RoomAmbianceMode | null = null;
  private switchStartMs = 0;
  private switchProgress = 1.0; // 0..0.44 = prev fades out, 0.44..1.0 = active rises in
  private elapsed = 0;

  constructor() {
    this.root.name = 'dreamworlds-orchestrator';
    this.root.visible = false;
  }

  private getOrCreateWorld(mode: RoomAmbianceMode): IDreamworldScene {
    const existing = this.cache.get(mode);
    if (existing) return existing;

    let world: IDreamworldScene;
    switch (mode) {
      case 'kyoto-sunny':
        world = new KyotoBambooWorld();
        break;
      case 'tokyo-rain':
        world = new TokyoRainRooftopWorld();
        break;
      case 'nordic-cabin':
        world = new NordicAuroraWorld();
        break;
      case 'neon-bar':
        world = new CyberNeonAlleyWorld();
        break;
      case 'custom':
        world = new CustomDreamSanctuaryWorld();
        break;
      case 'malibu-sunset':
      default:
        world = new MalibuMirrorSeaWorld();
        break;
    }

    this.cache.set(mode, world);
    this.root.add(world.root);
    return world;
  }

  public setAmbiance(mode: RoomAmbianceMode, stageCurrentlyVisible: boolean): void {
    if (mode === this.activeMode) return;
    if (stageCurrentlyVisible) {
      // Immediately hide any older dormant world so at most one world is ever visible
      for (const [m, w] of this.cache.entries()) {
        if (m !== this.activeMode && w.root.visible) {
          w.update({ dt: 0, elapsed: this.elapsed, blend: 0, audioEnergy: 0, qualityScale: 1 });
        }
      }
      this.prevMode = this.activeMode;
      this.switchStartMs = performance.now();
      this.switchProgress = 0.0;
    } else {
      this.prevMode = null;
      this.switchProgress = 1.0;
    }
    this.activeMode = mode;
  }

  public getMoodForMode(mode: RoomAmbianceMode, customTintHex?: string): DreamworldMood {
    if (mode === 'custom') {
      return buildCustomDreamworldMood(customTintHex);
    }
    return DREAMWORLD_MOODS[mode] ?? DREAMWORLD_MOODS['malibu-sunset'];
  }

  public getActiveMode(): RoomAmbianceMode {
    return this.activeMode;
  }

  public getBuiltWorldCount(): number {
    return this.cache.size;
  }

  public update(
    dt: number,
    effectiveBlend: number,
    audioEnergy: number,
    qualityScale: number,
    customMedia?: CustomMediaFeed | null
  ): void {
    this.elapsed += dt;

    if (effectiveBlend <= 0.002) {
      this.root.visible = false;
      this.prevMode = null;
      this.switchProgress = 1.0;
      for (const world of this.cache.values()) {
        if (world.root.visible) {
          world.update({
            dt,
            elapsed: this.elapsed,
            blend: 0,
            audioEnergy: 0,
            qualityScale,
            customMedia,
          });
        }
      }
      return;
    }

    this.root.visible = true;

    if (this.switchProgress < 1.0) {
      const elapsedMs = performance.now() - this.switchStartMs;
      this.switchProgress = Math.min(1.0, Math.max(0, elapsedMs / SWITCH_DURATION_MS));
      if (this.switchProgress >= 1.0) {
        this.prevMode = null;
      }
    }

    // Sequential non-overlapping transition:
    // Phase A (0.00 .. 0.44): outgoing world fades cleanly to 0 while incoming stays hidden.
    // Phase B (0.44 .. 1.00): outgoing world is 100% hidden while incoming world emerges cleanly!
    const split = 0.44;
    let showingMode: RoomAmbianceMode = this.activeMode;
    let localFactor = 1.0;

    if (this.prevMode && this.prevMode !== this.activeMode && this.switchProgress < split) {
      showingMode = this.prevMode;
      localFactor = Math.max(0, 1.0 - this.switchProgress / split);
    } else if (this.switchProgress < 1.0) {
      showingMode = this.activeMode;
      localFactor = Math.max(0, Math.min(1, (this.switchProgress - split) / (1.0 - split)));
    }

    const showingWorld = this.getOrCreateWorld(showingMode);
    showingWorld.update({
      dt,
      elapsed: this.elapsed,
      blend: effectiveBlend * localFactor,
      audioEnergy,
      qualityScale,
      customMedia,
    });

    // Guarantee EVERY other world stays strictly hidden (zero overlapping bamboo/trees/buildings!)
    for (const [mode, world] of this.cache.entries()) {
      if (mode !== showingMode && world.root.visible) {
        world.update({
          dt,
          elapsed: this.elapsed,
          blend: 0,
          audioEnergy: 0,
          qualityScale,
          customMedia,
        });
      }
    }
  }

  public dispose(): void {
    for (const world of this.cache.values()) {
      world.dispose();
    }
    this.cache.clear();
  }
}
