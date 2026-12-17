import * as THREE from 'three';
import type { RoomAmbianceMode } from '../../types/album';

export type StageEnvironmentMode = 'dreamworld' | 'obsidian';

export interface DreamworldMood {
  fogColor: string;
  fogNear: number;
  fogFar: number;
  exposure: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  stageColor: string;
  stageIntensity: number;
  bloomStrength: number;
  backdropVeilTint: string;
  backdropVeilStrength: number;
}

export interface CustomMediaFeed {
  texA: THREE.Texture;
  texB: THREE.Texture;
  deckBlend: number;
  isVideo: boolean;
  tintHex: string;
  rainOverlay: boolean;
}

export interface DreamworldUpdateContext {
  dt: number;
  elapsed: number;
  blend: number; // 0..1 smooth visibility & morph factor
  audioEnergy: number; // 0..1 live audio energy
  qualityScale: number; // 1.0 = ultra, 0.55 = balanced
  customMedia?: CustomMediaFeed | null;
}

export interface IDreamworldScene {
  readonly id: RoomAmbianceMode;
  readonly root: THREE.Group;
  getMood(customTintHex?: string): DreamworldMood;
  update(ctx: DreamworldUpdateContext): void;
  dispose(): void;
}

export const DREAMWORLD_MOODS: Record<Exclude<RoomAmbianceMode, 'custom'>, DreamworldMood> = {
  'kyoto-sunny': {
    fogColor: '#13271c',
    fogNear: 13,
    fogFar: 52,
    exposure: 1.0,
    hemiSky: '#c7edd0',
    hemiGround: '#1a2c1d',
    hemiIntensity: 0.64,
    keyColor: '#ffebb8',
    keyIntensity: 2.05,
    rimColor: '#76dca6',
    rimIntensity: 1.05,
    stageColor: '#ffe4b5',
    stageIntensity: 1.38,
    bloomStrength: 0.25,
    backdropVeilTint: '#0d1d14',
    backdropVeilStrength: 0.44,
  },
  'malibu-sunset': {
    fogColor: '#2c1927',
    fogNear: 20,
    fogFar: 78,
    exposure: 0.98,
    hemiSky: '#ffb98c',
    hemiGround: '#241522',
    hemiIntensity: 0.58,
    keyColor: '#ffc27a',
    keyIntensity: 1.88,
    rimColor: '#dc84ba',
    rimIntensity: 1.12,
    stageColor: '#ffd7a6',
    stageIntensity: 1.34,
    bloomStrength: 0.29,
    backdropVeilTint: '#1f1020',
    backdropVeilStrength: 0.38,
  },
  'tokyo-rain': {
    fogColor: '#081221',
    fogNear: 15,
    fogFar: 62,
    exposure: 0.98,
    hemiSky: '#6088ca',
    hemiGround: '#0d131f',
    hemiIntensity: 0.44,
    keyColor: '#90b8fa',
    keyIntensity: 1.28,
    rimColor: '#ff7d3c',
    rimIntensity: 1.36,
    stageColor: '#ffca88',
    stageIntensity: 1.5,
    bloomStrength: 0.34,
    backdropVeilTint: '#070e1b',
    backdropVeilStrength: 0.34,
  },
  'nordic-cabin': {
    fogColor: '#071423',
    fogNear: 18,
    fogFar: 70,
    exposure: 0.99,
    hemiSky: '#68e6be',
    hemiGround: '#121c2d',
    hemiIntensity: 0.5,
    keyColor: '#beddff',
    keyIntensity: 1.38,
    rimColor: '#3ee8ae',
    rimIntensity: 1.28,
    stageColor: '#ffbc78',
    stageIntensity: 1.56,
    bloomStrength: 0.31,
    backdropVeilTint: '#06111e',
    backdropVeilStrength: 0.32,
  },
  'neon-bar': {
    fogColor: '#0e061d',
    fogNear: 14,
    fogFar: 58,
    exposure: 0.97,
    hemiSky: '#c486fc',
    hemiGround: '#091224',
    hemiIntensity: 0.45,
    keyColor: '#f2b2fc',
    keyIntensity: 1.35,
    rimColor: '#22d3ee',
    rimIntensity: 1.88,
    stageColor: '#f3beff',
    stageIntensity: 1.46,
    bloomStrength: 0.37,
    backdropVeilTint: '#0a0518',
    backdropVeilStrength: 0.3,
  },
};

export function buildCustomDreamworldMood(tintHex = '#d4a373'): DreamworldMood {
  const tint = new THREE.Color(tintHex || '#d4a373');
  const darkFog = tint.clone().multiplyScalar(0.14).add(new THREE.Color('#09080c'));
  const veil = darkFog.clone().multiplyScalar(0.75);
  const sky = tint.clone().lerp(new THREE.Color('#fff1dc'), 0.45);
  const rim = tint.clone().lerp(new THREE.Color('#9ec5ff'), 0.3);

  return {
    fogColor: `#${darkFog.getHexString()}`,
    fogNear: 18,
    fogFar: 66,
    exposure: 0.98,
    hemiSky: `#${sky.getHexString()}`,
    hemiGround: '#141115',
    hemiIntensity: 0.5,
    keyColor: '#ffebd4',
    keyIntensity: 1.55,
    rimColor: `#${rim.getHexString()}`,
    rimIntensity: 1.15,
    stageColor: '#ffe2be',
    stageIntensity: 1.42,
    bloomStrength: 0.28,
    backdropVeilTint: `#${veil.getHexString()}`,
    backdropVeilStrength: 0.36,
  };
}
