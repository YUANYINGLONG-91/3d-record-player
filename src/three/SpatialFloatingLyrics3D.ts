import * as THREE from 'three';
import type { AlbumPalette, LyricLine } from '../types/album';
import { findActiveLyricIndex } from '../audio/lyricsParser';

export type SpatialLyricDensity = 'triple' | 'single' | 'cinema' | 'off';

interface LyricRowMask {
  texture: THREE.CanvasTexture;
  textMin: number;
  textMax: number;
  hasTrans: boolean;
}

const SPATIAL_LYRIC_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Inspired by XxHuberrr/Mineradio 11-lyrics-shaders.js:
 * - Pure crisp white glyph core + restrained neutral outer shadow (R channel = glyph core, G channel = outer readability shadow)
 * - Smooth left-to-right luminous progress sweep strictly clamped to actual glyph bounds [uTextMin..uTextMax]
 * - Glowing frontier highlight + audio-beat solar bloom lift
 */
const SPATIAL_LYRIC_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uProgress;
  uniform float uTextMin;
  uniform float uTextMax;
  uniform float uOpacity;
  uniform float uFeather;
  uniform float uSolar;
  uniform float uActiveMix;
  uniform vec3 uBaseColor;
  uniform vec3 uHiColor;
  uniform vec3 uGlowColor;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.004) discard;
    vec4 tex = texture2D(uMap, vUv);
    float coreMask = tex.r;
    float shadowMask = tex.g;
    float alpha = max(coreMask, shadowMask * 0.68);
    if (alpha < 0.01) discard;

    float activeMix = clamp(uActiveMix, 0.0, 1.0);
    float denom = max(0.001, uTextMax - uTextMin);
    float p = clamp((vUv.x - uTextMin) / denom, 0.0, 1.0);

    float filled = (1.0 - smoothstep(uProgress - uFeather * 0.4, uProgress + uFeather, p)) * activeMix;
    float frontier = exp(-pow((p - uProgress) / max(0.025, uFeather * 1.15), 2.0)) * activeMix * step(0.01, uProgress) * step(uProgress, 0.995);

    // Unsung base stays clean translucent white; sung glyphs glow warm gold/accent with a bright frontier spark
    vec3 unsungCol = mix(uBaseColor * 0.78, uBaseColor, activeMix);
    vec3 sungCol = mix(uHiColor, vec3(1.0, 0.985, 0.94), 0.36);
    vec3 glyphCol = mix(unsungCol, sungCol, filled);
    glyphCol += uGlowColor * frontier * (0.55 + uSolar * 0.45);
    glyphCol += uHiColor * uSolar * 0.14 * filled;

    // Neutral dark outer shadow only where glyph core is transparent (never muddies white glyph core!)
    vec3 shadowCol = vec3(0.02, 0.02, 0.03);
    vec3 finalCol = mix(shadowCol, glyphCol, smoothstep(0.08, 0.55, coreMask));

    // Gentle vertical emphasis: primary top line bright, optional lower translation subtly softer
    float outAlpha = alpha * uOpacity;
    gl_FragColor = vec4(finalCol, outAlpha);
  }
`;

function createSunBloomTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const cx = c.width * 0.5;
  const cy = c.height * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(2.4, 0.9);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, c.height * 0.48);
  g.addColorStop(0.0, 'rgba(255, 236, 178, 0.42)');
  g.addColorStop(0.32, 'rgba(232, 178, 92, 0.18)');
  g.addColorStop(0.68, 'rgba(180, 120, 56, 0.05)');
  g.addColorStop(1.0, 'rgba(180, 120, 56, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-c.width, -c.height, c.width * 2, c.height * 2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

const MAX_MASK_CACHE = 24;

function buildLyricRowMask(text: string, trans?: string): LyricRowMask {
  const W = 2048;
  const H = 280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const cleanText = text.trim();
  const cleanTrans = (trans || '').trim();
  const hasTrans = cleanTrans.length > 0;

  const fontFamily =
    '"Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", system-ui, sans-serif';
  let px = hasTrans ? 86 : 96;
  const maxWidth = W - 160;
  ctx.font = `700 ${px}px ${fontFamily}`;
  while (px > 42 && ctx.measureText(cleanText).width > maxWidth) {
    px -= 3;
    ctx.font = `700 ${px}px ${fontFamily}`;
  }

  const measuredW = Math.min(maxWidth, ctx.measureText(cleanText).width);
  const textMin = Math.max(0.04, (W - measuredW) / 2 / W);
  const textMax = Math.min(0.96, (W + measuredW) / 2 / W);

  const mainY = hasTrans ? 108 : 142;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Pass 1: Soft outer readability shadow encoded in GREEN channel only (R=0, G=255, B=0)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 255, 0, 0.95)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = 'rgba(0, 255, 0, 0.85)';
  ctx.fillText(cleanText, W / 2, mainY, maxWidth);
  if (hasTrans) {
    let tpx = 46;
    ctx.font = `600 ${tpx}px ${fontFamily}`;
    while (tpx > 26 && ctx.measureText(cleanTrans).width > maxWidth) {
      tpx -= 2;
      ctx.font = `600 ${tpx}px ${fontFamily}`;
    }
    ctx.fillText(cleanTrans, W / 2, 206, maxWidth);
  }
  ctx.restore();

  // Pass 2: Razor-sharp glyph core encoded in RED channel (plus keep green intact via lighter)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.font = `700 ${px}px ${fontFamily}`;
  ctx.fillStyle = 'rgba(255, 0, 0, 1.0)';
  ctx.fillText(cleanText, W / 2, mainY, maxWidth);
  if (hasTrans) {
    let tpx = 46;
    ctx.font = `600 ${tpx}px ${fontFamily}`;
    while (tpx > 26 && ctx.measureText(cleanTrans).width > maxWidth) {
      tpx -= 2;
      ctx.font = `600 ${tpx}px ${fontFamily}`;
    }
    ctx.fillStyle = 'rgba(210, 0, 0, 0.88)';
    ctx.fillText(cleanTrans, W / 2, 206, maxWidth);
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return { texture, textMin, textMax, hasTrans };
}

interface RowSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  offset: number; // -2, -1, 0, +1, +2
  currentKey: string;
  targetY: number;
  targetZ: number;
  targetScale: number;
  targetOpacity: number;
  liveOpacity: number;
}

const _camDir = new THREE.Vector3();
const _targetQuat = new THREE.Quaternion();
const _lookMat = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * MineRadio-inspired 3D Spatial Floating Lyrics Engine rendered directly inside Three.js.
 * Floats cleanly in 3D space above the vinyl credenza and in front of the Hero Vinyl Backdrop,
 * with zero blocking boxes, GLSL sweep progress fill, audio-beat solar bloom, and smooth depth drift.
 */
export class SpatialFloatingLyrics3D {
  public readonly root = new THREE.Group();

  private lyrics: LyricLine[] = [];
  private density: SpatialLyricDensity = 'triple';
  private showTranslation = true;
  private maskCache = new Map<string, LyricRowMask>();
  private emptyTex: THREE.DataTexture;

  private rows: RowSlot[] = [];
  private bloomMesh: THREE.Mesh;
  private bloomMat: THREE.MeshBasicMaterial;

  private targetHiColor = new THREE.Color('#ffe5a3');
  private targetGlowColor = new THREE.Color('#f4b95a');
  private liveHiColor = new THREE.Color('#ffe5a3');
  private liveGlowColor = new THREE.Color('#f4b95a');

  private lastActiveIdx = -999;
  private transitionPulse = 0;
  private elapsed = 0;

  constructor() {
    this.root.name = 'spatial-floating-lyrics-3d';
    this.root.position.set(0, 3.84, -0.45);

    this.emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    this.emptyTex.needsUpdate = true;

    // Soft audio-reactive sun-bloom halo behind active floating lyric line
    this.bloomMat = new THREE.MeshBasicMaterial({
      map: createSunBloomTexture(),
      color: new THREE.Color('#f4b95a'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bloomMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.55), this.bloomMat);
    this.bloomMesh.position.set(0, 0, -0.08);
    this.root.add(this.bloomMesh);

    const offsets = [-2, -1, 0, 1, 2];
    const rowGeo = new THREE.PlaneGeometry(6.35, 0.87);

    for (const offset of offsets) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: this.emptyTex },
          uProgress: { value: 0 },
          uTextMin: { value: 0.1 },
          uTextMax: { value: 0.9 },
          uOpacity: { value: 0 },
          uFeather: { value: 0.055 },
          uSolar: { value: 0 },
          uActiveMix: { value: offset === 0 ? 1 : 0 },
          uBaseColor: { value: new THREE.Color('#edf2f7') },
          uHiColor: { value: this.liveHiColor.clone() },
          uGlowColor: { value: this.liveGlowColor.clone() },
        },
        vertexShader: SPATIAL_LYRIC_VERT,
        fragmentShader: SPATIAL_LYRIC_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });

      const mesh = new THREE.Mesh(rowGeo, mat);
      mesh.renderOrder = offset === 0 ? 12 : 11;
      mesh.visible = false;
      this.root.add(mesh);

      this.rows.push({
        mesh,
        mat,
        offset,
        currentKey: '',
        targetY: -offset * 0.64,
        targetZ: offset === 0 ? 0.14 : -Math.abs(offset) * 0.12,
        targetScale: offset === 0 ? 1.0 : 0.78,
        targetOpacity: 0,
        liveOpacity: 0,
      });
    }
  }

  public setLyrics(lines: LyricLine[]): void {
    this.lyrics = lines;
    this.lastActiveIdx = -999;
    this.clearUnusedRowTextures();
  }

  public setDensity(density: SpatialLyricDensity): void {
    this.density = density;
  }

  public setShowTranslation(show: boolean): void {
    if (this.showTranslation === show) return;
    this.showTranslation = show;
    for (const row of this.rows) row.currentKey = '';
  }

  public setPalette(palette: AlbumPalette): void {
    const accent = new THREE.Color(palette.accent || '#e09f3e');
    // Blend song accent gently toward luminous warm ivory so lyrics NEVER turn dark or unreadable!
    this.targetHiColor.copy(accent).lerp(new THREE.Color('#fff1cc'), 0.58);
    this.targetGlowColor.copy(accent).lerp(new THREE.Color('#ffd37a'), 0.35);
  }

  private clearUnusedRowTextures(): void {
    for (const row of this.rows) {
      row.currentKey = '';
      row.mat.uniforms.uMap.value = this.emptyTex;
      row.targetOpacity = 0;
    }
  }

  private getOrBuildMask(text: string, trans?: string): LyricRowMask {
    const key = `${text}||${this.showTranslation ? trans || '' : ''}`;
    const cached = this.maskCache.get(key);
    if (cached) {
      this.maskCache.delete(key);
      this.maskCache.set(key, cached);
      return cached;
    }
    const mask = buildLyricRowMask(text, this.showTranslation ? trans : undefined);
    if (this.maskCache.size >= MAX_MASK_CACHE) {
      const oldest = this.maskCache.keys().next().value;
      if (oldest) {
        const old = this.maskCache.get(oldest);
        this.maskCache.delete(oldest);
        old?.texture.dispose();
      }
    }
    this.maskCache.set(key, mask);
    return mask;
  }

  public update(
    dt: number,
    camera: THREE.Camera,
    currentTime: number,
    duration: number,
    isPlaying: boolean,
    stageBlend: number,
    inspectorActive: boolean,
    audioEnergy: number,
    fallbackTitle?: string,
    fallbackArtist?: string
  ): void {
    this.elapsed += dt;
    const e = Math.max(0, Math.min(1, audioEnergy));

    // Smooth color transitions
    const ck = 1 - Math.exp(-4.5 * dt);
    this.liveHiColor.lerp(this.targetHiColor, ck);
    this.liveGlowColor.lerp(this.targetGlowColor, ck);
    this.bloomMat.color.copy(this.liveGlowColor);

    const visibleNow =
      isPlaying &&
      this.density !== 'off' &&
      !inspectorActive &&
      (this.lyrics.length > 0 || (stageBlend > 0.15 && Boolean(fallbackTitle)));

    // Golden-ratio floating lyric band: sits cleanly in open obsidian space BELOW Hero Vinyl/Cover & ABOVE Credenza!
    const stageEase = stageBlend * stageBlend * (3 - 2 * stageBlend);
    const baseY = THREE.MathUtils.lerp(4.48, 3.84, stageEase);
    const baseZ = THREE.MathUtils.lerp(-0.18, -0.45, stageEase);
    const masterScale = THREE.MathUtils.lerp(0.68, 0.82, stageEase);

    this.root.position.y = baseY + Math.sin(this.elapsed * 0.95) * 0.026;
    this.root.position.z = baseZ;
    this.root.scale.setScalar(masterScale);

    // Gentle camera-facing orientation so orbiting keeps 3D depth while staying crystal readable
    _camDir.copy(camera.position).sub(this.root.position);
    _camDir.y *= 0.35; // keep mostly upright
    if (_camDir.lengthSq() > 0.001) {
      _lookMat.lookAt(
        this.root.position.clone().add(_camDir),
        this.root.position,
        _up
      );
      _targetQuat.setFromRotationMatrix(_lookMat);
      this.root.quaternion.slerp(_targetQuat, 1 - Math.exp(-6.0 * dt));
    }

    if (!visibleNow) {
      this.bloomMat.opacity = THREE.MathUtils.lerp(this.bloomMat.opacity, 0, 1 - Math.exp(-10 * dt));
      for (const row of this.rows) {
        row.liveOpacity = THREE.MathUtils.lerp(row.liveOpacity, 0, 1 - Math.exp(-10 * dt));
        row.mat.uniforms.uOpacity.value = row.liveOpacity;
        row.mesh.visible = row.liveOpacity > 0.006;
      }
      this.root.visible = this.rows.some((r) => r.mesh.visible);
      return;
    }

    this.root.visible = true;

    const hasSynced = this.lyrics.length > 0;
    const activeIdx = hasSynced ? findActiveLyricIndex(this.lyrics, currentTime) : 0;
    const effectiveIdx = activeIdx >= 0 ? activeIdx : 0;

    if (effectiveIdx !== this.lastActiveIdx) {
      this.lastActiveIdx = effectiveIdx;
      this.transitionPulse = 1.0;
    }
    this.transitionPulse *= Math.exp(-7.5 * dt);

    // Compute smooth left-to-right progress within active line
    let progressInLine = 1.0;
    if (hasSynced && this.lyrics[effectiveIdx]) {
      const curr = this.lyrics[effectiveIdx];
      const next = this.lyrics[effectiveIdx + 1];
      const start = curr.time;
      const end = next ? next.time : Math.max(duration, start + 4.5);
      progressInLine = Math.max(0, Math.min(1, (currentTime - start) / Math.max(0.35, end - start)));
    }

    const allowedOffsets =
      this.density === 'single'
        ? [0]
        : this.density === 'triple'
          ? [-1, 0, 1]
          : [-2, -1, 0, 1, 2];

    const masterAlpha = isPlaying ? 1.0 : stageBlend > 0.1 ? stageBlend : 0.72;
    const rowStep = 0.56;

    for (const row of this.rows) {
      const inMode = allowedOffsets.includes(row.offset);
      let lineText = '';
      let lineTrans = '';

      if (inMode) {
        if (hasSynced) {
          const lineIdx = effectiveIdx + row.offset;
          const item = lineIdx >= 0 && lineIdx < this.lyrics.length ? this.lyrics[lineIdx] : null;
          if (item) {
            lineText = item.text;
            lineTrans = row.offset === 0 ? item.trans || '' : '';
          }
        } else if (row.offset === 0 && fallbackTitle) {
          lineText = fallbackTitle;
          lineTrans = fallbackArtist || '';
        }
      }

      if (lineText) {
        const key = `${lineText}||${this.showTranslation ? lineTrans : ''}`;
        if (row.currentKey !== key) {
          row.currentKey = key;
          const mask = this.getOrBuildMask(lineText, lineTrans);
          row.mat.uniforms.uMap.value = mask.texture;
          row.mat.uniforms.uTextMin.value = mask.textMin;
          row.mat.uniforms.uTextMax.value = mask.textMax;
        }
        const absOff = Math.abs(row.offset);
        row.targetOpacity =
          row.offset === 0
            ? 1.0 * masterAlpha
            : absOff === 1
              ? 0.42 * masterAlpha
              : 0.2 * masterAlpha;
        row.targetY = -row.offset * rowStep + (row.offset === 0 ? 0.04 : 0) - this.transitionPulse * 0.14;
        row.targetZ = row.offset === 0 ? 0.18 : -absOff * 0.14;
        row.targetScale = row.offset === 0 ? 1.06 : absOff === 1 ? 0.76 : 0.62;
      } else {
        row.targetOpacity = 0;
      }

      const rk = 1 - Math.exp(-9.5 * dt);
      row.liveOpacity += (row.targetOpacity - row.liveOpacity) * rk;

      const driftX = Math.sin(this.elapsed * 0.7 + row.offset * 1.3) * 0.024;
      const driftY = Math.cos(this.elapsed * 1.05 + row.offset * 0.9) * 0.018;
      row.mesh.position.x = THREE.MathUtils.lerp(row.mesh.position.x, driftX, rk);
      row.mesh.position.y = THREE.MathUtils.lerp(row.mesh.position.y, row.targetY + driftY, rk);
      row.mesh.position.z = THREE.MathUtils.lerp(row.mesh.position.z, row.targetZ, rk);
      const s = THREE.MathUtils.lerp(row.mesh.scale.x, row.targetScale, rk);
      row.mesh.scale.setScalar(s);

      row.mat.uniforms.uOpacity.value = row.liveOpacity;
      row.mat.uniforms.uProgress.value = row.offset === 0 ? (hasSynced ? progressInLine : 1.0) : 0.0;
      row.mat.uniforms.uSolar.value = row.offset === 0 ? e : 0.0;
      (row.mat.uniforms.uHiColor.value as THREE.Color).copy(this.liveHiColor);
      (row.mat.uniforms.uGlowColor.value as THREE.Color).copy(this.liveGlowColor);
      row.mesh.visible = row.liveOpacity > 0.008;
    }

    // Active line solar halo breathing with music energy
    const targetBloomOp = (0.24 + e * 0.24) * masterAlpha * (0.45 + 0.55 * stageEase);
    this.bloomMat.opacity += (targetBloomOp - this.bloomMat.opacity) * (1 - Math.exp(-8 * dt));
    const bScale = 1.0 + e * 0.12;
    this.bloomMesh.scale.set(bScale, bScale, 1);
  }

  public dispose(): void {
    for (const m of this.maskCache.values()) {
      m.texture.dispose();
    }
    this.maskCache.clear();
    this.emptyTex.dispose();
    this.bloomMat.map?.dispose();
    this.bloomMat.dispose();
    this.bloomMesh.geometry.dispose();
    for (const row of this.rows) {
      row.mat.dispose();
    }
    this.rows[0]?.mesh.geometry.dispose();
  }
}
