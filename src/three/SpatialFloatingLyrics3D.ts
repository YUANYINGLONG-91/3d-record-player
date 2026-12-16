import * as THREE from 'three';
import type { AlbumPalette, LyricLine } from '../types/album';
import { findActiveLyricIndex } from '../audio/lyricsParser';

export type SpatialLyricDensity = 'triple' | 'single' | 'cinema' | 'off';

interface LyricRowBundle {
  coreTexture: THREE.CanvasTexture;
  glowTexture: THREE.CanvasTexture | null;
  shadowTexture: THREE.CanvasTexture;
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
 * Directly inspired by XxHuberrr/Mineradio (11-lyrics-shaders.js):
 * - Pure luminous glyph core with zero muddying dark edges inside glyphs
 * - Smooth left-to-right karaoke progress sweep strictly bounded to [uTextMin..uTextMax]
 * - Glowing progress frontier edge + silky diagonal sunlight sweep + crystalline micro-shimmer
 * - Audio-beat solar bloom lift + minimum luminance floor for ethereal optical clarity
 */
const SPATIAL_LYRIC_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uProgress;
  uniform float uTextMin;
  uniform float uTextMax;
  uniform float uOpacity;
  uniform float uFeather;
  uniform float uSolar;
  uniform float uSweep;
  uniform float uShimmer;
  uniform float uActiveMix;
  uniform vec3 uBaseColor;
  uniform vec3 uHiColor;
  uniform vec3 uGlowColor;
  uniform vec3 uSolarColor;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.003) discard;
    float mask = texture2D(uMap, vUv).a;
    if (mask < 0.01) discard;

    float activeMix = clamp(uActiveMix, 0.0, 1.0);
    float denom = max(0.001, uTextMax - uTextMin);
    float p = clamp((vUv.x - uTextMin) / denom, 0.0, 1.0);

    // Smooth karaoke fill & luminous moving frontier
    float filled = (1.0 - smoothstep(uProgress - uFeather * 0.25, uProgress + uFeather, p)) * activeMix;
    float edge = (1.0 - smoothstep(0.0, uFeather * 2.8, abs(p - uProgress))) * activeMix
                 * step(0.01, uProgress) * step(uProgress, 0.995);

    // Silky continuous diagonal sunlight sweep gliding across the active lyrics (MineRadio signature!)
    float sweepPhase = fract(uTime * 0.30);
    float sweepLine = (1.0 - smoothstep(0.0, 0.085, abs((vUv.x + vUv.y * 0.42) - (sweepPhase * 1.44 - 0.18)))) * activeMix;

    // Fine crystalline sparkle shimmer traveling subtly through active strokes
    float fineLine = pow(max(0.0, sin((vUv.x - vUv.y * 0.18 + uTime * 0.82) * 42.0)), 24.0) * uShimmer * activeMix;

    // Luminous ivory-mist unsung -> radiant pearl/gold sung core
    vec3 color = mix(uBaseColor, uHiColor, filled * 0.92);
    color += uGlowColor * edge * 0.24;
    color += uSolarColor * sweepLine * uSweep * (0.14 + filled * 0.34);
    color += uGlowColor * fineLine * (0.10 + filled * 0.22);

    // Beat-reactive solar radiance lift
    color = mix(color, color + uSolarColor * 0.32, uSolar * activeMix * (0.25 + filled * 0.45));
    color += uSolarColor * edge * uSolar * 0.26;

    // Optical luminance floor so glyphs always read as pure suspended light
    float lum = dot(color, vec3(0.299, 0.587, 0.114));
    color += vec3(max(0.0, 0.34 - lum));

    gl_FragColor = vec4(color, mask * uOpacity);
  }
`;

/**
 * MineRadio-inspired 3D Flowing Star River (03-lyrics-star-river.js):
 * Shimmering additive stardust streaming in 5 harmonic sinusoidal lanes right across the active lyric band!
 */
const STAR_RIVER_VERT = /* glsl */ `
  precision highp float;
  attribute float seed;
  attribute float lane;
  attribute float depthSeed;
  uniform float uTime;
  uniform float uPixel;
  uniform float uBass;
  uniform float uWidth;
  uniform float uHeight;
  varying float vSeed;
  varying float vLane;
  varying float vGlow;

  float hash(float n) { return fract(sin(n) * 43758.5453123); }

  void main() {
    float laneBand = floor(lane * 5.0);
    float laneLocal = fract(lane * 5.0);
    float speed = 0.026 + hash(seed * 1.71) * 0.048 + laneBand * 0.004;
    float flow = fract(hash(seed * 2.13) + uTime * speed);
    float x = (flow - 0.5) * uWidth * (1.06 + hash(seed * 5.1) * 0.16);
    float curve = sin(flow * 6.2831853 * (0.92 + hash(seed * 4.0) * 0.44) + seed * 0.071 + uTime * 0.34);
    float breath = sin(uTime * (0.42 + hash(seed * 6.9) * 0.42) + seed * 0.093);
    float y = (laneBand - 2.0) * uHeight * 0.145
            + curve * uHeight * (0.19 + hash(seed * 9.0) * 0.16)
            + (laneLocal - 0.5) * uHeight * 0.15
            + breath * uHeight * 0.09;
    float z = -0.06 + (depthSeed - 0.5) * 0.46 + sin(uTime * (0.18 + hash(seed) * 0.24) + seed) * 0.07;

    vec3 pos = vec3(x, y, z);
    float edge = smoothstep(0.0, 0.18, flow) * (1.0 - smoothstep(0.82, 1.0, flow));
    vSeed = seed;
    vLane = lane;
    vGlow = edge * (0.60 + 0.40 * sin(uTime * (0.9 + hash(seed * 8.0) * 0.7) + seed));

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(0.5, -mv.z);
    float size = (0.036 + hash(seed * 12.0) * 0.048 + vGlow * 0.028) * (1.0 + uBass * 0.26);
    gl_PointSize = clamp(size * uPixel * 155.0 / dist, 1.5, 9.2);
    gl_Position = projectionMatrix * mv;
  }
`;

const STAR_RIVER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uBass;
  varying float vSeed;
  varying float vLane;
  varying float vGlow;

  void main() {
    if (uOpacity <= 0.003) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    if (tex.a < 0.02) discard;
    float tw = pow(0.5 + 0.5 * sin(uTime * (0.58 + fract(vSeed) * 0.36) + vSeed), 4.0);
    vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.92, vLane) * 0.45 + tw * 0.42 + vGlow * 0.26);
    float alpha = tex.a * uOpacity * (0.18 + vGlow * 0.76 + tw * 0.34 + uBass * 0.14);
    gl_FragColor = vec4(col * (0.85 + vGlow * 0.75 + tw * 0.34), alpha);
  }
`;

function createSoftDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.28, 'rgba(255, 250, 232, 0.72)');
  g.addColorStop(0.62, 'rgba(255, 234, 188, 0.18)');
  g.addColorStop(1.0, 'rgba(255, 234, 188, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Exact MineRadio multi-ellipse warm sun-bloom flare behind active lyric line (11-lyrics-shaders.js).
 */
function createSunBloomTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const cx = c.width * 0.5;
  const cy = c.height * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(2.1, 1);
  const radial = ctx.createRadialGradient(0, 0, 0, 0, 0, c.height * 0.42);
  radial.addColorStop(0.0, 'rgba(255, 246, 196, 0.78)');
  radial.addColorStop(0.2, 'rgba(255, 222, 138, 0.36)');
  radial.addColorStop(0.48, 'rgba(255, 186, 88, 0.12)');
  radial.addColorStop(1.0, 'rgba(255, 186, 88, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(-c.width, -c.height, c.width * 2, c.height * 2);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.filter = 'blur(34px)';
  ctx.fillStyle = 'rgba(255, 238, 178, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, c.width * 0.34, c.height * 0.13, -0.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.filter = 'blur(56px)';
  ctx.fillStyle = 'rgba(255, 214, 130, 0.10)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, c.width * 0.44, c.height * 0.18, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Feather edges cleanly so zero hard quad border ever appears
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const xMask = ctx.createLinearGradient(0, 0, c.width, 0);
  xMask.addColorStop(0, 'rgba(255,255,255,0)');
  xMask.addColorStop(0.12, 'rgba(255,255,255,1)');
  xMask.addColorStop(0.88, 'rgba(255,255,255,1)');
  xMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = xMask;
  ctx.fillRect(0, 0, c.width, c.height);

  const yMask = ctx.createLinearGradient(0, 0, 0, c.height);
  yMask.addColorStop(0, 'rgba(255,255,255,0)');
  yMask.addColorStop(0.18, 'rgba(255,255,255,1)');
  yMask.addColorStop(0.82, 'rgba(255,255,255,1)');
  yMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = yMask;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

const FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Plus Jakarta Sans", "Microsoft YaHei", system-ui, sans-serif';
const MAX_BUNDLE_CACHE = 32;

function applyLetterSpacing(ctx: CanvasRenderingContext2D, px: number): void {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) {
    c.letterSpacing = `${px.toFixed(1)}px`;
  }
}

function featherCanvasEdges(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const xMask = ctx.createLinearGradient(0, 0, W, 0);
  xMask.addColorStop(0, 'rgba(255,255,255,0)');
  xMask.addColorStop(0.06, 'rgba(255,255,255,1)');
  xMask.addColorStop(0.94, 'rgba(255,255,255,1)');
  xMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = xMask;
  ctx.fillRect(0, 0, W, H);

  const yMask = ctx.createLinearGradient(0, 0, 0, H);
  yMask.addColorStop(0, 'rgba(255,255,255,0)');
  yMask.addColorStop(0.1, 'rgba(255,255,255,1)');
  yMask.addColorStop(0.9, 'rgba(255,255,255,1)');
  yMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = yMask;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/**
 * Builds MineRadio-grade optical textures for a single lyric row:
 * - High-DPI mipmapped core alpha mask (with true optical Gaussian DOF blur for context lines!)
 * - Feathered dark-obsidian readability silhouette (zero box, guarantees crisp legibility over white album covers!)
 * - Active-line 4-tier Gaussian + 8-direction radial optical glow texture (AdditiveBlending halation!)
 */
function buildMineRadioRowBundle(
  text: string,
  trans: string,
  blurTier: 0 | 1 | 2
): LyricRowBundle {
  const W = 2048;
  const H = 340;
  const cleanText = text.trim();
  const cleanTrans = blurTier === 0 ? (trans || '').trim() : '';
  const hasTrans = cleanTrans.length > 0;
  const isActive = blurTier === 0;

  // Measure crisp refined typography (sleek medium-semibold 600 on active, airy 500 on context)
  const coreCanvas = document.createElement('canvas');
  coreCanvas.width = W;
  coreCanvas.height = H;
  const ctx = coreCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const weight = isActive ? 600 : 500;
  let px = hasTrans ? 86 : 98;
  const maxWidth = W - 220;
  const spacing = isActive ? 3.2 : 2.2;
  applyLetterSpacing(ctx, spacing);
  ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
  while (px > 42 && ctx.measureText(cleanText).width > maxWidth) {
    px -= 3;
    ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
  }

  const measuredW = Math.min(maxWidth, ctx.measureText(cleanText).width);
  const textMin = Math.max(0.05, (W - measuredW) / 2 / W);
  const textMax = Math.min(0.95, (W + measuredW) / 2 / W);

  let tpx = 42;
  if (hasTrans) {
    applyLetterSpacing(ctx, 1.8);
    ctx.font = `400 ${tpx}px ${FONT_FAMILY}`;
    while (tpx > 26 && ctx.measureText(cleanTrans).width > maxWidth) {
      tpx -= 2;
      ctx.font = `400 ${tpx}px ${FONT_FAMILY}`;
    }
  }

  const mainY = hasTrans ? 128 : 170;
  const transY = 234;

  // 1. Core Glyph Texture (with REAL optical depth-of-field Gaussian blur on surrounding context rows!)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (blurTier === 1) ctx.filter = 'blur(2.5px)';
  else if (blurTier === 2) ctx.filter = 'blur(5.4px)';

  applyLetterSpacing(ctx, spacing);
  ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cleanText, W / 2, mainY, maxWidth);

  if (hasTrans) {
    applyLetterSpacing(ctx, 1.8);
    ctx.font = `400 ${tpx}px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
    ctx.fillText(cleanTrans, W / 2, transY, maxWidth);
  }
  ctx.restore();

  const coreTexture = new THREE.CanvasTexture(coreCanvas);
  coreTexture.magFilter = THREE.LinearFilter;
  coreTexture.minFilter = THREE.LinearMipmapLinearFilter;
  coreTexture.generateMipmaps = true;
  coreTexture.anisotropy = 16;
  coreTexture.needsUpdate = true;

  // 2. Feathered Dark-Obsidian Readability Silhouette (half-res for silky blur & instant speed)
  const SW = 1024;
  const SH = 170;
  const sc = document.createElement('canvas');
  sc.width = SW;
  sc.height = SH;
  const sctx = sc.getContext('2d')!;
  sctx.clearRect(0, 0, SW, SH);
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';

  const drawShadowPass = (blur: number, strokeW: number, alpha: number) => {
    sctx.save();
    sctx.filter = `blur(${blur}px)`;
    sctx.globalAlpha = alpha;
    sctx.fillStyle = '#050408';
    sctx.strokeStyle = '#050408';
    sctx.lineWidth = strokeW;
    sctx.lineJoin = 'round';
    applyLetterSpacing(sctx, spacing * 0.5);
    sctx.font = `${weight} ${px * 0.5}px ${FONT_FAMILY}`;
    sctx.strokeText(cleanText, SW / 2, mainY * 0.5, maxWidth * 0.5);
    sctx.fillText(cleanText, SW / 2, mainY * 0.5, maxWidth * 0.5);
    if (hasTrans) {
      applyLetterSpacing(sctx, 0.9);
      sctx.font = `400 ${tpx * 0.5}px ${FONT_FAMILY}`;
      sctx.lineWidth = strokeW * 0.55;
      sctx.strokeText(cleanTrans, SW / 2, transY * 0.5, maxWidth * 0.5);
      sctx.fillText(cleanTrans, SW / 2, transY * 0.5, maxWidth * 0.5);
    }
    sctx.restore();
  };
  drawShadowPass(isActive ? 11 : 14, isActive ? 14 : 9, isActive ? 0.78 : 0.44);
  drawShadowPass(isActive ? 24 : 26, isActive ? 24 : 16, isActive ? 0.48 : 0.24);
  featherCanvasEdges(sctx, SW, SH);

  const shadowTexture = new THREE.CanvasTexture(sc);
  shadowTexture.minFilter = THREE.LinearFilter;
  shadowTexture.magFilter = THREE.LinearFilter;
  shadowTexture.generateMipmaps = false;
  shadowTexture.needsUpdate = true;

  // 3. MineRadio Multi-Pass Optical Halation Glow Texture (Active Line Only — 4-tier blur + 8-angle radial scatter!)
  let glowTexture: THREE.CanvasTexture | null = null;
  if (isActive) {
    const GW = 1024;
    const GH = 170;
    const gc = document.createElement('canvas');
    gc.width = GW;
    gc.height = GH;
    const gctx = gc.getContext('2d')!;
    gctx.clearRect(0, 0, GW, GH);
    gctx.textAlign = 'center';
    gctx.textBaseline = 'middle';

    const drawGlowText = (dx: number, dy: number, strokeW: number) => {
      applyLetterSpacing(gctx, spacing * 0.5);
      gctx.font = `${weight} ${px * 0.5}px ${FONT_FAMILY}`;
      if (strokeW > 0) {
        gctx.lineWidth = strokeW;
        gctx.strokeText(cleanText, GW / 2 + dx, mainY * 0.5 + dy, maxWidth * 0.5);
      }
      gctx.fillText(cleanText, GW / 2 + dx, mainY * 0.5 + dy, maxWidth * 0.5);
      if (hasTrans) {
        const prevA = gctx.globalAlpha;
        gctx.globalAlpha = prevA * 0.36;
        applyLetterSpacing(gctx, 0.9);
        gctx.font = `400 ${tpx * 0.5}px ${FONT_FAMILY}`;
        if (strokeW > 0) {
          gctx.lineWidth = Math.max(1.5, strokeW * 0.45);
          gctx.strokeText(cleanTrans, GW / 2 + dx, transY * 0.5 + dy, maxWidth * 0.5);
        }
        gctx.fillText(cleanTrans, GW / 2 + dx, transY * 0.5 + dy, maxWidth * 0.5);
        gctx.globalAlpha = prevA;
      }
    };

    const drawGlowPass = (blurPx: number, alpha: number, strokeW: number) => {
      gctx.save();
      gctx.filter = `blur(${blurPx}px)`;
      gctx.globalAlpha = alpha;
      gctx.fillStyle = '#ffffff';
      gctx.strokeStyle = '#ffffff';
      gctx.lineJoin = 'round';
      drawGlowText(0, 0, strokeW);
      gctx.restore();
    };

    // Sculpted MineRadio 4-tier optical halation stack (crisp luminous rim without milky haze!)
    drawGlowPass(5, 0.40, Math.max(4, px * 0.045));
    drawGlowPass(13, 0.26, Math.max(7, px * 0.075));
    drawGlowPass(28, 0.16, Math.max(12, px * 0.11));
    drawGlowPass(44, 0.09, Math.max(16, px * 0.15));

    // 8-direction radial lighter scatter for authentic lens-halation shimmer
    gctx.save();
    gctx.globalCompositeOperation = 'lighter';
    gctx.filter = 'blur(3.8px)';
    gctx.globalAlpha = 0.16;
    gctx.fillStyle = '#ffffff';
    for (let ri = 0; ri < 8; ri++) {
      const ang = (ri / 8) * Math.PI * 2;
      drawGlowText(Math.cos(ang) * 3.8, Math.sin(ang) * 2.2, 0);
    }
    gctx.restore();

    featherCanvasEdges(gctx, GW, GH);

    glowTexture = new THREE.CanvasTexture(gc);
    glowTexture.minFilter = THREE.LinearFilter;
    glowTexture.magFilter = THREE.LinearFilter;
    glowTexture.generateMipmaps = false;
    glowTexture.needsUpdate = true;
  }

  return { coreTexture, glowTexture, shadowTexture, textMin, textMax, hasTrans };
}

interface RowSlot {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.ShaderMaterial;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  glowMesh: THREE.Mesh | null;
  glowMat: THREE.MeshBasicMaterial | null;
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
 * True MineRadio-Grade 4-Layer Optical 3D Spatial Floating Lyrics Engine:
 * 1. Feathered dark-obsidian readability silhouette (zero box, crystal clarity over bright covers)
 * 2. Multi-pass Gaussian + 8-angle radial optical glyph halation glow layer (AdditiveBlending)
 * 3. MineRadio GLSL core glyph shader (karaoke frontier + diagonal sunlight sweep + crystal shimmer + optical DOF blur)
 * 4. MineRadio 3D Flowing Star River (260 twinkling wave-flowing stardust motes) + Multi-ellipse Sun Bloom!
 */
export class SpatialFloatingLyrics3D {
  public readonly root = new THREE.Group();

  private lyrics: LyricLine[] = [];
  private density: SpatialLyricDensity = 'triple';
  private showTranslation = true;
  private bundleCache = new Map<string, LyricRowBundle>();
  private emptyTex: THREE.DataTexture;

  private rows: RowSlot[] = [];
  private bloomMesh: THREE.Mesh;
  private bloomMat: THREE.MeshBasicMaterial;

  private starRiverPoints: THREE.Points;
  private starRiverMat: THREE.ShaderMaterial;
  private starRiverDotTex: THREE.CanvasTexture;

  private targetBaseColor = new THREE.Color('#dfe9f5');
  private targetHiColor = new THREE.Color('#fff5db');
  private targetGlowColor = new THREE.Color('#f6cb78');
  private targetSolarColor = new THREE.Color('#ffeab5');
  private liveBaseColor = new THREE.Color('#dfe9f5');
  private liveHiColor = new THREE.Color('#fff5db');
  private liveGlowColor = new THREE.Color('#f6cb78');
  private liveSolarColor = new THREE.Color('#ffeab5');

  private lastActiveIdx = -999;
  private transitionPulse = 0;
  private elapsed = 0;
  private masterFade = 0;

  constructor() {
    this.root.name = 'spatial-floating-lyrics-3d';
    this.root.position.set(0, 4.98, -0.22);

    this.emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    this.emptyTex.needsUpdate = true;

    // 1. MineRadio Multi-Ellipse Warm Sun-Bloom Halo behind active floating line
    this.bloomMat = new THREE.MeshBasicMaterial({
      map: createSunBloomTexture(),
      color: new THREE.Color('#f6cb78'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.bloomMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.25), this.bloomMat);
    this.bloomMesh.position.set(0, 0.04, -0.09);
    this.bloomMesh.renderOrder = 18;
    this.root.add(this.bloomMesh);

    // 2. MineRadio 3D Flowing Star River (260 twinkling stardust motes streaming across active lyric space!)
    const riverCount = 260;
    const riverGeo = new THREE.BufferGeometry();
    const dummyPos = new Float32Array(riverCount * 3);
    const seeds = new Float32Array(riverCount);
    const lanes = new Float32Array(riverCount);
    const depths = new Float32Array(riverCount);
    for (let i = 0; i < riverCount; i++) {
      const phi = (i + 1) * 1.6180339;
      seeds[i] = (phi * 713.17) % 1000;
      lanes[i] = (phi * 31.73) % 1;
      depths[i] = (phi * 97.41) % 1;
    }
    riverGeo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    riverGeo.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    riverGeo.setAttribute('lane', new THREE.BufferAttribute(lanes, 1));
    riverGeo.setAttribute('depthSeed', new THREE.BufferAttribute(depths, 1));

    this.starRiverDotTex = createSoftDotTexture();
    this.starRiverMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.starRiverDotTex },
        uTime: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uBass: { value: 0 },
        uWidth: { value: 6.6 },
        uHeight: { value: 1.38 },
        uOpacity: { value: 0 },
        uColorA: { value: new THREE.Color('#cbeeff') },
        uColorB: { value: new THREE.Color('#ffeeb8') },
      },
      vertexShader: STAR_RIVER_VERT,
      fragmentShader: STAR_RIVER_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.starRiverPoints = new THREE.Points(riverGeo, this.starRiverMat);
    this.starRiverPoints.frustumCulled = false;
    this.starRiverPoints.renderOrder = 24;
    this.starRiverPoints.position.set(0, 0.04, 0.12);
    this.root.add(this.starRiverPoints);

    // 3. 5 Reusable Multi-Layer Optical Lyric Rows (-2, -1, 0, +1, +2)
    const offsets = [-2, -1, 0, 1, 2];
    const rowGeo = new THREE.PlaneGeometry(6.35, 1.05);

    for (const offset of offsets) {
      const isActive = offset === 0;
      const group = new THREE.Group();
      group.visible = false;

      // Layer A: Soft feathered dark-obsidian readability silhouette (zero box!)
      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.emptyTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      });
      const shadowMesh = new THREE.Mesh(rowGeo, shadowMat);
      shadowMesh.position.z = -0.04;
      shadowMesh.renderOrder = isActive ? 20 : 19;
      group.add(shadowMesh);

      // Layer B (Active Only): MineRadio 4-Tier Optical Halation Glow Layer
      let glowMat: THREE.MeshBasicMaterial | null = null;
      let glowMesh: THREE.Mesh | null = null;
      if (isActive) {
        glowMat = new THREE.MeshBasicMaterial({
          map: this.emptyTex,
          color: this.liveGlowColor.clone(),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        });
        glowMesh = new THREE.Mesh(rowGeo, glowMat);
        glowMesh.position.z = -0.018;
        glowMesh.renderOrder = 21;
        group.add(glowMesh);
      }

      // Layer C: MineRadio GLSL Core Glyph Shader Layer
      const coreMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: this.emptyTex },
          uTime: { value: 0 },
          uProgress: { value: 0 },
          uTextMin: { value: 0.1 },
          uTextMax: { value: 0.9 },
          uOpacity: { value: 0 },
          uFeather: { value: 0.052 },
          uSolar: { value: 0 },
          uSweep: { value: isActive ? 1.0 : 0.0 },
          uShimmer: { value: isActive ? 0.85 : 0.0 },
          uActiveMix: { value: isActive ? 1 : 0 },
          uBaseColor: { value: this.liveBaseColor.clone() },
          uHiColor: { value: this.liveHiColor.clone() },
          uGlowColor: { value: this.liveGlowColor.clone() },
          uSolarColor: { value: this.liveSolarColor.clone() },
        },
        vertexShader: SPATIAL_LYRIC_VERT,
        fragmentShader: SPATIAL_LYRIC_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });

      const coreMesh = new THREE.Mesh(rowGeo, coreMat);
      coreMesh.renderOrder = isActive ? 23 : 22;
      group.add(coreMesh);

      this.root.add(group);

      this.rows.push({
        group,
        coreMesh,
        coreMat,
        shadowMesh,
        shadowMat,
        glowMesh,
        glowMat,
        offset,
        currentKey: '',
        targetY: -offset * 0.62,
        targetZ: isActive ? 0.16 : -Math.abs(offset) * 0.22,
        targetScale: isActive ? 1.08 : 0.78,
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
    const primary = new THREE.Color(palette.primary || '#3b4a64');
    // MineRadio luminous color harmony: keep every layer high-luminance & airy so lyrics look like pure light!
    this.targetBaseColor.copy(primary).lerp(new THREE.Color('#e2eef8'), 0.78);
    this.targetHiColor.copy(accent).lerp(new THREE.Color('#fff9eb'), 0.68);
    this.targetGlowColor.copy(accent).lerp(new THREE.Color('#ffdca2'), 0.44);
    this.targetSolarColor.copy(accent).lerp(new THREE.Color('#fff1c4'), 0.56);
  }

  private clearUnusedRowTextures(): void {
    for (const row of this.rows) {
      row.currentKey = '';
      row.coreMat.uniforms.uMap.value = this.emptyTex;
      row.shadowMat.map = this.emptyTex;
      if (row.glowMat) row.glowMat.map = this.emptyTex;
      row.targetOpacity = 0;
    }
  }

  private getOrBuildBundle(text: string, trans: string, blurTier: 0 | 1 | 2): LyricRowBundle {
    const effTrans = blurTier === 0 && this.showTranslation ? trans : '';
    const key = `${blurTier}||${text}||${effTrans}`;
    const cached = this.bundleCache.get(key);
    if (cached) {
      this.bundleCache.delete(key);
      this.bundleCache.set(key, cached);
      return cached;
    }
    const bundle = buildMineRadioRowBundle(text, effTrans, blurTier);
    if (this.bundleCache.size >= MAX_BUNDLE_CACHE) {
      const oldest = this.bundleCache.keys().next().value;
      if (oldest) {
        const old = this.bundleCache.get(oldest);
        this.bundleCache.delete(oldest);
        old?.coreTexture.dispose();
        old?.glowTexture?.dispose();
        old?.shadowTexture.dispose();
      }
    }
    this.bundleCache.set(key, bundle);
    return bundle;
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

    // Smooth cover-palette luminous color interpolation
    const ck = 1 - Math.exp(-4.2 * dt);
    this.liveBaseColor.lerp(this.targetBaseColor, ck);
    this.liveHiColor.lerp(this.targetHiColor, ck);
    this.liveGlowColor.lerp(this.targetGlowColor, ck);
    this.liveSolarColor.lerp(this.targetSolarColor, ck);
    this.bloomMat.color.copy(this.liveSolarColor);
    (this.starRiverMat.uniforms.uColorA.value as THREE.Color).copy(this.liveBaseColor);
    (this.starRiverMat.uniforms.uColorB.value as THREE.Color).copy(this.liveSolarColor);

    const visibleNow =
      isPlaying &&
      this.density !== 'off' &&
      !inspectorActive &&
      (this.lyrics.length > 0 || (stageBlend > 0.15 && Boolean(fallbackTitle)));

    const targetFade = visibleNow ? 1.0 : 0.0;
    this.masterFade += (targetFade - this.masterFade) * (1 - Math.exp(-8.5 * dt));

    // Position RIGHT IN FRONT OF the centered NetEase-style spinning vinyl cover (real 3D parallax depth!)
    const stageEase = stageBlend * stageBlend * (3 - 2 * stageBlend);
    const baseY = THREE.MathUtils.lerp(4.62, 5.02, stageEase);
    const baseZ = THREE.MathUtils.lerp(-0.18, -0.22, stageEase);
    const masterScale = THREE.MathUtils.lerp(0.70, 0.94, stageEase);

    this.root.position.y = baseY + Math.sin(this.elapsed * 0.92) * 0.028;
    this.root.position.z = baseZ;
    this.root.scale.setScalar(masterScale);

    // Gentle camera-facing orientation so orbiting keeps authentic 3D parallax over the spinning disc
    _camDir.copy(camera.position).sub(this.root.position);
    _camDir.y *= 0.3;
    if (_camDir.lengthSq() > 0.001) {
      _lookMat.lookAt(
        this.root.position.clone().add(_camDir),
        this.root.position,
        _up
      );
      _targetQuat.setFromRotationMatrix(_lookMat);
      this.root.quaternion.slerp(_targetQuat, 1 - Math.exp(-6.0 * dt));
    }

    // Update MineRadio 3D Star River shader
    this.starRiverMat.uniforms.uTime.value = this.elapsed;
    this.starRiverMat.uniforms.uBass.value = e;
    this.starRiverMat.uniforms.uOpacity.value = this.masterFade * (0.38 + 0.56 * stageEase);
    this.starRiverPoints.visible = this.starRiverMat.uniforms.uOpacity.value > 0.01;

    if (this.masterFade <= 0.005 && !visibleNow) {
      this.bloomMat.opacity = 0;
      for (const row of this.rows) {
        row.liveOpacity = 0;
        row.group.visible = false;
      }
      this.root.visible = false;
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
    this.transitionPulse *= Math.exp(-7.2 * dt);

    // Smooth left-to-right progress within active line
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

    const rowStep = 0.64;

    for (const row of this.rows) {
      const inMode = visibleNow && allowedOffsets.includes(row.offset);
      const absOff = Math.abs(row.offset);
      const blurTier: 0 | 1 | 2 = absOff === 0 ? 0 : absOff === 1 ? 1 : 2;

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
        const key = `${blurTier}||${lineText}||${this.showTranslation && blurTier === 0 ? lineTrans : ''}`;
        if (row.currentKey !== key) {
          row.currentKey = key;
          const bundle = this.getOrBuildBundle(lineText, lineTrans, blurTier);
          row.coreMat.uniforms.uMap.value = bundle.coreTexture;
          row.coreMat.uniforms.uTextMin.value = bundle.textMin;
          row.coreMat.uniforms.uTextMax.value = bundle.textMax;
          row.shadowMat.map = bundle.shadowTexture;
          row.shadowMat.needsUpdate = true;
          if (row.glowMat && bundle.glowTexture) {
            row.glowMat.map = bundle.glowTexture;
            row.glowMat.needsUpdate = true;
          }
        }
        row.targetOpacity =
          row.offset === 0
            ? 1.0 * this.masterFade
            : absOff === 1
              ? 0.44 * this.masterFade
              : 0.21 * this.masterFade;
        row.targetY = -row.offset * rowStep + (row.offset === 0 ? 0.04 : 0) - this.transitionPulse * 0.16;
        // True MineRadio 3D spatial depth stratification: active pops forward, context recedes into optical bokeh!
        row.targetZ = row.offset === 0 ? 0.18 : -Math.pow(absOff, 1.1) * 0.22;
        row.targetScale = row.offset === 0 ? 1.08 + e * 0.025 : absOff === 1 ? 0.78 : 0.64;
      } else {
        row.targetOpacity = 0;
      }

      const rk = 1 - Math.exp(-9.2 * dt);
      row.liveOpacity += (row.targetOpacity - row.liveOpacity) * rk;

      const driftX = Math.sin(this.elapsed * 0.65 + row.offset * 1.3) * 0.022;
      const driftY = Math.cos(this.elapsed * 0.98 + row.offset * 0.9) * 0.016;
      row.group.position.x = THREE.MathUtils.lerp(row.group.position.x, driftX, rk);
      row.group.position.y = THREE.MathUtils.lerp(row.group.position.y, row.targetY + driftY, rk);
      row.group.position.z = THREE.MathUtils.lerp(row.group.position.z, row.targetZ, rk);
      const s = THREE.MathUtils.lerp(row.group.scale.x, row.targetScale, rk);
      row.group.scale.setScalar(s);

      // Update GLSL Core
      row.coreMat.uniforms.uTime.value = this.elapsed;
      row.coreMat.uniforms.uOpacity.value = row.liveOpacity;
      row.coreMat.uniforms.uProgress.value = row.offset === 0 ? (hasSynced ? progressInLine : 1.0) : 0.0;
      row.coreMat.uniforms.uSolar.value = row.offset === 0 ? e : 0.0;
      (row.coreMat.uniforms.uBaseColor.value as THREE.Color).copy(this.liveBaseColor);
      (row.coreMat.uniforms.uHiColor.value as THREE.Color).copy(this.liveHiColor);
      (row.coreMat.uniforms.uGlowColor.value as THREE.Color).copy(this.liveGlowColor);
      (row.coreMat.uniforms.uSolarColor.value as THREE.Color).copy(this.liveSolarColor);

      // Update Soft Readability Silhouette (stronger on active line so bright spinning covers never wash out lyrics!)
      row.shadowMat.opacity = row.liveOpacity * (row.offset === 0 ? 0.86 : 0.48);

      // Update MineRadio 4-Tier Optical Halation Glow on Active Row (sculpted & translucent!)
      if (row.glowMat) {
        row.glowMat.color.copy(this.liveGlowColor);
        row.glowMat.opacity = row.liveOpacity * (0.36 + e * 0.22);
      }

      row.group.visible = row.liveOpacity > 0.008;
    }

    // Active-line warm multi-ellipse sun-bloom halo (delicate atmospheric aura, never fogs cover art!)
    const targetBloomOp = (0.15 + e * 0.14) * this.masterFade * (0.45 + 0.55 * stageEase);
    this.bloomMat.opacity += (targetBloomOp - this.bloomMat.opacity) * (1 - Math.exp(-8 * dt));
    const bScale = 1.0 + e * 0.14;
    this.bloomMesh.scale.set(bScale, bScale, 1);
  }

  public dispose(): void {
    for (const b of this.bundleCache.values()) {
      b.coreTexture.dispose();
      b.glowTexture?.dispose();
      b.shadowTexture.dispose();
    }
    this.bundleCache.clear();
    this.emptyTex.dispose();
    this.bloomMat.map?.dispose();
    this.bloomMat.dispose();
    this.bloomMesh.geometry.dispose();
    this.starRiverDotTex.dispose();
    this.starRiverMat.dispose();
    this.starRiverPoints.geometry.dispose();
    for (const row of this.rows) {
      row.coreMat.dispose();
      row.shadowMat.dispose();
      row.glowMat?.dispose();
    }
    this.rows[0]?.coreMesh.geometry.dispose();
  }
}
