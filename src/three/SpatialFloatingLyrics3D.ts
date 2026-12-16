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

/**
 * Curved IMAX-arc + live karaoke-frontier 3D kinetic vertex lift shader:
 * - Subtle concave cinema arc curving around the viewer
 * - Every word gently lifts forward & floats upward in 3D space right as the singing frontier glides through it!
 */
const SPATIAL_LYRIC_VERT = /* glsl */ `
  uniform float uProgress;
  uniform float uTextMin;
  uniform float uTextMax;
  uniform float uActiveMix;
  uniform float uSolar;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Subtle concave cinema screen curve for grand 3D spatial presence
    pos.z -= (pos.x * pos.x) * 0.015;

    // Living 3D kinetic ripple lifting the exact syllable being sung right off the plane!
    if (uActiveMix > 0.01) {
      float denom = max(0.001, uTextMax - uTextMin);
      float p = clamp((uv.x - uTextMin) / denom, 0.0, 1.0);
      float frontierGate = step(0.01, uProgress) * step(uProgress, 0.995);
      float wave = exp(-pow((p - uProgress) / 0.11, 2.0)) * frontierGate * uActiveMix;
      pos.y += wave * (0.042 + uSolar * 0.036);
      pos.z += wave * (0.095 + uSolar * 0.075);
      // Ultra-gentle breathing micro-undulation across the lyric ribbon
      pos.y += sin(uv.x * 5.2 - uTime * 1.4) * 0.012 * uActiveMix;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

/**
 * Upgraded MineRadio-inspired Cinema Optical Fragment Shader:
 * - Pure luminous pearlescent glyph core + dynamic warm-to-starlight sung gradient
 * - Prismatic RGB micro-dispersion glint strictly along the live singing frontier & audio beats
 * - Dual silky diagonal sunlight sweeps + fine crystalline diamond shimmer inside strokes
 * - Audio-beat solar radiance lift + luminance floor so lyrics always read as pure suspended light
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

    float activeMix = clamp(uActiveMix, 0.0, 1.0);
    float denom = max(0.001, uTextMax - uTextMin);
    float p = clamp((vUv.x - uTextMin) / denom, 0.0, 1.0);

    // Smooth karaoke fill & luminous moving singing frontier
    float filled = (1.0 - smoothstep(uProgress - uFeather * 0.25, uProgress + uFeather, p)) * activeMix;
    float edge = (1.0 - smoothstep(0.0, uFeather * 3.0, abs(p - uProgress))) * activeMix
                 * step(0.01, uProgress) * step(uProgress, 0.995);

    // Optical prismatic RGB edge dispersion strictly along the live singing frontier & beat crests!
    float prismAmt = (edge * 0.0022 + uSolar * 0.0011 * filled) * activeMix;
    float maskR = prismAmt > 0.0001 ? texture2D(uMap, vUv + vec2(prismAmt, 0.0)).a : mask;
    float maskB = prismAmt > 0.0001 ? texture2D(uMap, vUv - vec2(prismAmt, 0.0)).a : mask;
    float outMask = max(mask, max(maskR, maskB) * 0.45);
    if (outMask < 0.01) discard;

    // Dual silky diagonal sunlight beams gliding across active lyrics (MineRadio signature upgraded!)
    float sweepPhaseA = fract(uTime * 0.29);
    float sweepLineA = (1.0 - smoothstep(0.0, 0.088, abs((vUv.x + vUv.y * 0.42) - (sweepPhaseA * 1.48 - 0.20)))) * activeMix;
    float sweepPhaseB = fract(uTime * 0.17 + 0.5);
    float sweepLineB = (1.0 - smoothstep(0.0, 0.065, abs((vUv.x - vUv.y * 0.30) - (sweepPhaseB * 1.44 - 0.18)))) * activeMix * 0.55;

    // Fine crystalline sparkle shimmer traveling subtly through active strokes
    float fineLine = pow(max(0.0, sin((vUv.x - vUv.y * 0.18 + uTime * 0.88) * 44.0)), 22.0) * uShimmer * activeMix;

    // Luminous ivory-mist unsung -> rich champagne-to-pure-starlight sung gradient
    vec3 sungGrad = mix(uHiColor, vec3(1.0, 0.992, 0.96), smoothstep(0.15, 0.95, p) * 0.42);
    vec3 color = mix(uBaseColor, sungGrad, filled * 0.94);

    // Prismatic crystal edge glint (warm rose-gold on leading edge, cool ice-cyan trail!)
    vec3 prismSpark = vec3(maskR * 1.0, mask * 0.92, maskB * 1.08) * (edge * 0.34 + uSolar * 0.12 * filled);
    color += prismSpark * 0.42;

    // Specular sweeps & diamond shimmer
    color += uGlowColor * edge * 0.30;
    color += uSolarColor * (sweepLineA + sweepLineB) * uSweep * (0.16 + filled * 0.38);
    color += uGlowColor * fineLine * (0.12 + filled * 0.26);

    // Beat-reactive solar radiance lift
    color = mix(color, color + uSolarColor * 0.34, uSolar * activeMix * (0.28 + filled * 0.46));
    color += uSolarColor * edge * uSolar * 0.28;

    // Optical luminance floor so glyphs always read as pure suspended light
    float lum = dot(color, vec3(0.299, 0.587, 0.114));
    color += vec3(max(0.0, 0.36 - lum));

    gl_FragColor = vec4(color, outMask * uOpacity);
  }
`;

/**
 * Upgraded MineRadio 3D Flowing Star River (420 twinkling stardust motes in 5 harmonic sinusoidal lanes!)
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
    float speed = 0.025 + hash(seed * 1.71) * 0.050 + laneBand * 0.004;
    float flow = fract(hash(seed * 2.13) + uTime * speed);
    float x = (flow - 0.5) * uWidth * (1.06 + hash(seed * 5.1) * 0.16);
    float curve = sin(flow * 6.2831853 * (0.92 + hash(seed * 4.0) * 0.44) + seed * 0.071 + uTime * 0.34);
    float breath = sin(uTime * (0.42 + hash(seed * 6.9) * 0.42) + seed * 0.093);
    float y = (laneBand - 2.0) * uHeight * 0.145
            + curve * uHeight * (0.19 + hash(seed * 9.0) * 0.16)
            + (laneLocal - 0.5) * uHeight * 0.15
            + breath * uHeight * 0.09;
    float z = -0.06 + (depthSeed - 0.5) * 0.62 + sin(uTime * (0.18 + hash(seed) * 0.24) + seed) * 0.08;

    vec3 pos = vec3(x, y, z);
    float edge = smoothstep(0.0, 0.16, flow) * (1.0 - smoothstep(0.84, 1.0, flow));
    vSeed = seed;
    vLane = lane;
    vGlow = edge * (0.60 + 0.40 * sin(uTime * (0.95 + hash(seed * 8.0) * 0.72) + seed));

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(0.5, -mv.z);
    float size = (0.042 + hash(seed * 12.0) * 0.056 + vGlow * 0.032) * (1.0 + uBass * 0.30);
    gl_PointSize = clamp(size * uPixel * 175.0 / dist, 1.6, 10.5);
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
    float tw = pow(0.5 + 0.5 * sin(uTime * (0.62 + fract(vSeed) * 0.38) + vSeed), 3.6);
    vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.92, vLane) * 0.45 + tw * 0.42 + vGlow * 0.26);
    float alpha = tex.a * uOpacity * (0.22 + vGlow * 0.78 + tw * 0.38 + uBass * 0.16);
    gl_FragColor = vec4(col * (0.90 + vGlow * 0.78 + tw * 0.38), alpha);
  }
`;

/**
 * Dreamy Cinema Bokeh Light-Orbs drifting gently around the floating lyric plane!
 */
const BOKEH_ORB_VERT = /* glsl */ `
  precision highp float;
  attribute float seed;
  uniform float uTime;
  uniform float uPixel;
  uniform float uBass;
  varying float vSeed;
  varying float vFade;

  float hash(float n) { return fract(sin(n) * 43758.5453123); }

  void main() {
    float phase = fract(hash(seed * 3.17) + uTime * (0.012 + hash(seed * 1.9) * 0.018));
    float x = (hash(seed * 7.1) - 0.5) * 9.2 + sin(uTime * 0.28 + seed) * 0.45;
    float y = (phase - 0.5) * 3.2;
    float z = -0.35 + (hash(seed * 11.3) - 0.5) * 0.9;
    vSeed = seed;
    vFade = smoothstep(0.0, 0.22, phase) * (1.0 - smoothstep(0.78, 1.0, phase));

    vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
    float dist = max(0.8, -mv.z);
    float sz = (0.14 + hash(seed * 19.3) * 0.22) * (1.0 + uBass * 0.18);
    gl_PointSize = clamp(sz * uPixel * 195.0 / dist, 6.0, 34.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const BOKEH_ORB_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  uniform float uTime;
  varying float vSeed;
  varying float vFade;

  void main() {
    if (uOpacity <= 0.003) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    if (tex.a < 0.01) discard;
    float pulse = 0.65 + 0.35 * sin(uTime * 0.8 + vSeed * 2.1);
    vec3 col = mix(uColorA, uColorB, fract(vSeed * 0.37));
    gl_FragColor = vec4(col, tex.a * uOpacity * vFade * pulse * 0.22);
  }
`;

function createSoftDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.26, 'rgba(255, 252, 236, 0.78)');
  g.addColorStop(0.60, 'rgba(255, 234, 188, 0.20)');
  g.addColorStop(1.0, 'rgba(255, 234, 188, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function createBokehOrbTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(255, 248, 224, 0.45)');
  g.addColorStop(0.55, 'rgba(255, 232, 186, 0.28)');
  g.addColorStop(0.82, 'rgba(255, 224, 166, 0.34)');
  g.addColorStop(1.0, 'rgba(255, 224, 166, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Anamorphic horizontal lens-flare streak tracking the exact live karaoke frontier!
 */
function createAnamorphicFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const cx = 256;
  const cy = 64;

  // Ultra-fine razor horizontal streak
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(3.6, 0.34);
  const g1 = ctx.createRadialGradient(0, 0, 0, 0, 0, 68);
  g1.addColorStop(0.0, 'rgba(255, 252, 235, 0.92)');
  g1.addColorStop(0.25, 'rgba(255, 228, 162, 0.42)');
  g1.addColorStop(0.65, 'rgba(220, 198, 255, 0.10)');
  g1.addColorStop(1.0, 'rgba(220, 198, 255, 0.0)');
  ctx.fillStyle = g1;
  ctx.fillRect(-100, -100, 200, 200);
  ctx.restore();

  // Warm central star glint
  const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46);
  g2.addColorStop(0.0, 'rgba(255, 255, 245, 0.85)');
  g2.addColorStop(0.35, 'rgba(255, 232, 168, 0.28)');
  g2.addColorStop(1.0, 'rgba(255, 232, 168, 0.0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, 512, 128);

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
  ctx.scale(2.15, 1);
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
  xMask.addColorStop(0.05, 'rgba(255,255,255,1)');
  xMask.addColorStop(0.95, 'rgba(255,255,255,1)');
  xMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = xMask;
  ctx.fillRect(0, 0, W, H);

  const yMask = ctx.createLinearGradient(0, 0, 0, H);
  yMask.addColorStop(0, 'rgba(255,255,255,0)');
  yMask.addColorStop(0.08, 'rgba(255,255,255,1)');
  yMask.addColorStop(0.92, 'rgba(255,255,255,1)');
  yMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = yMask;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function buildMineRadioRowBundle(
  text: string,
  trans: string,
  blurTier: 0 | 1 | 2
): LyricRowBundle {
  const W = 2048;
  const H = 360;
  const cleanText = text.trim();
  const cleanTrans = blurTier === 0 ? (trans || '').trim() : '';
  const hasTrans = cleanTrans.length > 0;
  const isActive = blurTier === 0;

  const coreCanvas = document.createElement('canvas');
  coreCanvas.width = W;
  coreCanvas.height = H;
  const ctx = coreCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const weight = isActive ? 600 : 500;
  // Grand theater-scale typography (up from 98px -> 114px!)
  let px = hasTrans ? 100 : 114;
  const maxWidth = W - 180;
  const spacing = isActive ? 3.8 : 2.5;
  applyLetterSpacing(ctx, spacing);
  ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
  while (px > 48 && ctx.measureText(cleanText).width > maxWidth) {
    px -= 3;
    ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
  }

  const measuredW = Math.min(maxWidth, ctx.measureText(cleanText).width);
  const textMin = Math.max(0.04, (W - measuredW) / 2 / W);
  const textMax = Math.min(0.96, (W + measuredW) / 2 / W);

  let tpx = 46;
  if (hasTrans) {
    applyLetterSpacing(ctx, 2.0);
    ctx.font = `400 ${tpx}px ${FONT_FAMILY}`;
    while (tpx > 28 && ctx.measureText(cleanTrans).width > maxWidth) {
      tpx -= 2;
      ctx.font = `400 ${tpx}px ${FONT_FAMILY}`;
    }
  }

  const mainY = hasTrans ? 134 : 180;
  const transY = 252;

  // 1. Core Glyph Texture with TRUE Optical Depth-of-Field Gaussian Blur on context lines
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (blurTier === 1) ctx.filter = 'blur(2.6px)';
  else if (blurTier === 2) ctx.filter = 'blur(5.6px)';

  applyLetterSpacing(ctx, spacing);
  ctx.font = `${weight} ${px}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cleanText, W / 2, mainY, maxWidth);

  if (hasTrans) {
    applyLetterSpacing(ctx, 2.0);
    ctx.font = `400 ${tpx}px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillText(cleanTrans, W / 2, transY, maxWidth);
  }
  ctx.restore();

  const coreTexture = new THREE.CanvasTexture(coreCanvas);
  coreTexture.magFilter = THREE.LinearFilter;
  coreTexture.minFilter = THREE.LinearMipmapLinearFilter;
  coreTexture.generateMipmaps = true;
  coreTexture.anisotropy = 16;
  coreTexture.needsUpdate = true;

  // 2. Feathered Dark-Obsidian Readability Silhouette
  const SW = 1024;
  const SH = 180;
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
    sctx.fillStyle = '#040307';
    sctx.strokeStyle = '#040307';
    sctx.lineWidth = strokeW;
    sctx.lineJoin = 'round';
    applyLetterSpacing(sctx, spacing * 0.5);
    sctx.font = `${weight} ${px * 0.5}px ${FONT_FAMILY}`;
    sctx.strokeText(cleanText, SW / 2, mainY * 0.5, maxWidth * 0.5);
    sctx.fillText(cleanText, SW / 2, mainY * 0.5, maxWidth * 0.5);
    if (hasTrans) {
      applyLetterSpacing(sctx, 1.0);
      sctx.font = `400 ${tpx * 0.5}px ${FONT_FAMILY}`;
      sctx.lineWidth = strokeW * 0.55;
      sctx.strokeText(cleanTrans, SW / 2, transY * 0.5, maxWidth * 0.5);
      sctx.fillText(cleanTrans, SW / 2, transY * 0.5, maxWidth * 0.5);
    }
    sctx.restore();
  };
  drawShadowPass(isActive ? 11 : 14, isActive ? 15 : 9, isActive ? 0.80 : 0.45);
  drawShadowPass(isActive ? 25 : 26, isActive ? 26 : 16, isActive ? 0.50 : 0.25);
  featherCanvasEdges(sctx, SW, SH);

  const shadowTexture = new THREE.CanvasTexture(sc);
  shadowTexture.minFilter = THREE.LinearFilter;
  shadowTexture.magFilter = THREE.LinearFilter;
  shadowTexture.generateMipmaps = false;
  shadowTexture.needsUpdate = true;

  // 3. Sculpted MineRadio 4-Tier Optical Halation Glow Texture (Active Line Only)
  let glowTexture: THREE.CanvasTexture | null = null;
  if (isActive) {
    const GW = 1024;
    const GH = 180;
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
        applyLetterSpacing(gctx, 1.0);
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

    drawGlowPass(5, 0.42, Math.max(4, px * 0.044));
    drawGlowPass(14, 0.28, Math.max(8, px * 0.075));
    drawGlowPass(30, 0.17, Math.max(13, px * 0.11));
    drawGlowPass(48, 0.10, Math.max(18, px * 0.15));

    gctx.save();
    gctx.globalCompositeOperation = 'lighter';
    gctx.filter = 'blur(3.8px)';
    gctx.globalAlpha = 0.17;
    gctx.fillStyle = '#ffffff';
    for (let ri = 0; ri < 8; ri++) {
      const ang = (ri / 8) * Math.PI * 2;
      drawGlowText(Math.cos(ang) * 4.0, Math.sin(ang) * 2.2, 0);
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

const ROW_WORLD_W = 8.2;
const ROW_WORLD_H = 1.44;

/**
 * Cinema-Scale MineRadio 5-Layer Optical 3D Spatial Floating Lyrics Engine:
 * 1. Feathered dark-obsidian readability silhouette (zero box, crisp even over bright covers)
 * 2. Sculpted 4-tier Gaussian + 8-angle radial optical halation glow (AdditiveBlending)
 * 3. Curved IMAX-arc + live kinetic frontier-lift + prismatic RGB glint GLSL core shader (with true DOF bokeh on context lines)
 * 4. Anamorphic horizontal lens-flare streak gliding word-by-word with the singing frontier!
 * 5. 420-particle 5-lane Flowing 3D Star River + 36 dreamy cinema bokeh light-orbs + warm sun bloom!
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

  private frontierFlareMesh: THREE.Mesh;
  private frontierFlareMat: THREE.MeshBasicMaterial;

  private starRiverPoints: THREE.Points;
  private starRiverMat: THREE.ShaderMaterial;
  private starRiverDotTex: THREE.CanvasTexture;

  private bokehPoints: THREE.Points;
  private bokehMat: THREE.ShaderMaterial;
  private bokehTex: THREE.CanvasTexture;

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
  private activeTextMin = 0.15;
  private activeTextMax = 0.85;

  constructor() {
    this.root.name = 'spatial-floating-lyrics-3d';
    this.root.position.set(0, 5.42, -0.15);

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
    this.bloomMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.9), this.bloomMat);
    this.bloomMesh.position.set(0, 0.04, -0.10);
    this.bloomMesh.renderOrder = 18;
    this.root.add(this.bloomMesh);

    // 2. Anamorphic Horizontal Lens-Flare Streak Tracking the Exact Live Singing Frontier!
    this.frontierFlareMat = new THREE.MeshBasicMaterial({
      map: createAnamorphicFlareTexture(),
      color: new THREE.Color('#ffe8b6'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.frontierFlareMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 0.72), this.frontierFlareMat);
    this.frontierFlareMesh.position.set(0, 0.04, 0.24);
    this.frontierFlareMesh.renderOrder = 25;
    this.root.add(this.frontierFlareMesh);

    // 3. Upgraded 420-Particle 5-Lane MineRadio 3D Flowing Star River
    const riverCount = 420;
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
        uWidth: { value: 8.6 },
        uHeight: { value: 1.95 },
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
    this.starRiverPoints.position.set(0, 0.04, 0.14);
    this.root.add(this.starRiverPoints);

    // 4. Dreamy Floating Cinema Bokeh Light-Orbs (36 large soft atmospheric orbs!)
    const bokehCount = 36;
    const bokehGeo = new THREE.BufferGeometry();
    const bokehPos = new Float32Array(bokehCount * 3);
    const bokehSeeds = new Float32Array(bokehCount);
    for (let i = 0; i < bokehCount; i++) {
      bokehSeeds[i] = ((i + 1) * 19.371) % 100;
    }
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
    bokehGeo.setAttribute('seed', new THREE.BufferAttribute(bokehSeeds, 1));

    this.bokehTex = createBokehOrbTexture();
    this.bokehMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.bokehTex },
        uTime: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uBass: { value: 0 },
        uOpacity: { value: 0 },
        uColorA: { value: new THREE.Color('#ffdca2') },
        uColorB: { value: new THREE.Color('#cfe6ff') },
      },
      vertexShader: BOKEH_ORB_VERT,
      fragmentShader: BOKEH_ORB_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.bokehPoints = new THREE.Points(bokehGeo, this.bokehMat);
    this.bokehPoints.frustumCulled = false;
    this.bokehPoints.renderOrder = 17;
    this.root.add(this.bokehPoints);

    // 5. 5 Reusable Curved Subdivided Multi-Layer Optical Lyric Rows (-2, -1, 0, +1, +2)
    const offsets = [-2, -1, 0, 1, 2];
    const rowGeo = new THREE.PlaneGeometry(ROW_WORLD_W, ROW_WORLD_H, 48, 4);
    const flatGeo = new THREE.PlaneGeometry(ROW_WORLD_W, ROW_WORLD_H, 16, 2);

    for (const offset of offsets) {
      const isActive = offset === 0;
      const group = new THREE.Group();
      group.visible = false;

      // Layer A: Feathered Dark-Obsidian Readability Silhouette
      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.emptyTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      });
      const shadowMesh = new THREE.Mesh(flatGeo, shadowMat);
      shadowMesh.position.z = -0.05;
      shadowMesh.renderOrder = isActive ? 20 : 19;
      group.add(shadowMesh);

      // Layer B (Active Only): Sculpted 4-Tier Optical Halation Glow Layer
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
        glowMesh = new THREE.Mesh(flatGeo, glowMat);
        glowMesh.position.z = -0.022;
        glowMesh.renderOrder = 21;
        group.add(glowMesh);
      }

      // Layer C: Curved IMAX-arc + Kinetic Frontier-Lift + Prismatic Glint GLSL Core Layer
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
          uShimmer: { value: isActive ? 0.92 : 0.0 },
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

      const coreMesh = new THREE.Mesh(isActive ? rowGeo : flatGeo, coreMat);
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
        targetY: -offset * 0.84,
        targetZ: isActive ? 0.20 : -Math.abs(offset) * 0.26,
        targetScale: isActive ? 1.10 : 0.78,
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
    this.frontierFlareMat.color.copy(this.liveSolarColor).lerp(new THREE.Color('#ffffff'), 0.35);
    (this.starRiverMat.uniforms.uColorA.value as THREE.Color).copy(this.liveBaseColor);
    (this.starRiverMat.uniforms.uColorB.value as THREE.Color).copy(this.liveSolarColor);
    (this.bokehMat.uniforms.uColorA.value as THREE.Color).copy(this.liveGlowColor);
    (this.bokehMat.uniforms.uColorB.value as THREE.Color).copy(this.liveBaseColor);

    const visibleNow =
      isPlaying &&
      this.density !== 'off' &&
      !inspectorActive &&
      (this.lyrics.length > 0 || (stageBlend > 0.15 && Boolean(fallbackTitle)));

    const targetFade = visibleNow ? 1.0 : 0.0;
    this.masterFade += (targetFade - this.masterFade) * (1 - Math.exp(-8.5 * dt));

    // Positioned grandly & cleanly RIGHT IN FRONT OF the giant 3.38x centered spinning vinyl cover!
    const stageEase = stageBlend * stageBlend * (3 - 2 * stageBlend);
    const baseY = THREE.MathUtils.lerp(4.62, 5.42, stageEase);
    const baseZ = THREE.MathUtils.lerp(-0.18, -0.15, stageEase);
    const masterScale = THREE.MathUtils.lerp(0.66, 1.08, stageEase);

    this.root.position.y = baseY + Math.sin(this.elapsed * 0.90) * 0.032;
    this.root.position.z = baseZ;
    this.root.scale.setScalar(masterScale);

    // Gentle camera-facing orientation preserving deep 3D parallax over the spinning vinyl
    _camDir.copy(camera.position).sub(this.root.position);
    _camDir.y *= 0.28;
    if (_camDir.lengthSq() > 0.001) {
      _lookMat.lookAt(
        this.root.position.clone().add(_camDir),
        this.root.position,
        _up
      );
      _targetQuat.setFromRotationMatrix(_lookMat);
      this.root.quaternion.slerp(_targetQuat, 1 - Math.exp(-6.0 * dt));
    }

    // Update Star River & Dreamy Cinema Bokeh Orbs
    this.starRiverMat.uniforms.uTime.value = this.elapsed;
    this.starRiverMat.uniforms.uBass.value = e;
    this.starRiverMat.uniforms.uOpacity.value = this.masterFade * (0.42 + 0.58 * stageEase);
    this.starRiverPoints.visible = this.starRiverMat.uniforms.uOpacity.value > 0.01;

    this.bokehMat.uniforms.uTime.value = this.elapsed;
    this.bokehMat.uniforms.uBass.value = e;
    this.bokehMat.uniforms.uOpacity.value = this.masterFade * stageEase * 0.95;
    this.bokehPoints.visible = this.bokehMat.uniforms.uOpacity.value > 0.01;

    if (this.masterFade <= 0.005 && !visibleNow) {
      this.bloomMat.opacity = 0;
      this.frontierFlareMat.opacity = 0;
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
    this.transitionPulse *= Math.exp(-6.8 * dt);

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

    const rowStep = 0.84;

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
          if (row.offset === 0) {
            this.activeTextMin = bundle.textMin;
            this.activeTextMax = bundle.textMax;
          }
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
        row.targetY = -row.offset * rowStep + (row.offset === 0 ? 0.04 : 0) - this.transitionPulse * 0.20;
        row.targetZ = row.offset === 0 ? 0.20 : -Math.pow(absOff, 1.1) * 0.26;
        row.targetScale = row.offset === 0 ? 1.10 + e * 0.03 : absOff === 1 ? 0.78 : 0.64;
      } else {
        row.targetOpacity = 0;
      }

      const rk = 1 - Math.exp(-9.0 * dt);
      row.liveOpacity += (row.targetOpacity - row.liveOpacity) * rk;

      const driftX = Math.sin(this.elapsed * 0.62 + row.offset * 1.3) * 0.025;
      const driftY = Math.cos(this.elapsed * 0.95 + row.offset * 0.9) * 0.018;
      row.group.position.x = THREE.MathUtils.lerp(row.group.position.x, driftX, rk);
      row.group.position.y = THREE.MathUtils.lerp(row.group.position.y, row.targetY + driftY, rk);
      row.group.position.z = THREE.MathUtils.lerp(row.group.position.z, row.targetZ, rk);
      // Silky 3D kinetic pitch swoop as new active line glides into focus!
      const targetPitch = row.offset === 0 ? this.transitionPulse * 0.16 : row.offset * 0.035;
      row.group.rotation.x = THREE.MathUtils.lerp(row.group.rotation.x, targetPitch, rk);
      const s = THREE.MathUtils.lerp(row.group.scale.x, row.targetScale, rk);
      row.group.scale.setScalar(s);

      // Update Curved Kinetic + Prismatic GLSL Core
      row.coreMat.uniforms.uTime.value = this.elapsed;
      row.coreMat.uniforms.uOpacity.value = row.liveOpacity;
      row.coreMat.uniforms.uProgress.value = row.offset === 0 ? (hasSynced ? progressInLine : 1.0) : 0.0;
      row.coreMat.uniforms.uSolar.value = row.offset === 0 ? e : 0.0;
      (row.coreMat.uniforms.uBaseColor.value as THREE.Color).copy(this.liveBaseColor);
      (row.coreMat.uniforms.uHiColor.value as THREE.Color).copy(this.liveHiColor);
      (row.coreMat.uniforms.uGlowColor.value as THREE.Color).copy(this.liveGlowColor);
      (row.coreMat.uniforms.uSolarColor.value as THREE.Color).copy(this.liveSolarColor);

      // Update Soft Readability Silhouette
      row.shadowMat.opacity = row.liveOpacity * (row.offset === 0 ? 0.88 : 0.48);

      // Update Sculpted 4-Tier Optical Halation Glow on Active Row
      if (row.glowMat) {
        row.glowMat.color.copy(this.liveGlowColor);
        row.glowMat.opacity = row.liveOpacity * (0.38 + e * 0.24);
      }

      row.group.visible = row.liveOpacity > 0.008;
    }

    // Track the exact singing frontier with a sleek anamorphic horizontal lens-flare glint!
    const showFlare = hasSynced && progressInLine > 0.02 && progressInLine < 0.98 && visibleNow;
    const frontierU = THREE.MathUtils.lerp(this.activeTextMin, this.activeTextMax, progressInLine);
    const frontierLocalX = (frontierU - 0.5) * ROW_WORLD_W * 1.10;
    this.frontierFlareMesh.position.x = THREE.MathUtils.lerp(
      this.frontierFlareMesh.position.x,
      frontierLocalX,
      1 - Math.exp(-14 * dt)
    );
    const targetFlareOp = showFlare ? (0.34 + e * 0.36) * this.masterFade * (0.4 + 0.6 * stageEase) : 0;
    this.frontierFlareMat.opacity += (targetFlareOp - this.frontierFlareMat.opacity) * (1 - Math.exp(-10 * dt));
    this.frontierFlareMesh.visible = this.frontierFlareMat.opacity > 0.01;
    this.frontierFlareMesh.scale.set(1.0 + e * 0.32, 0.85 + e * 0.25, 1);

    // Active-line warm multi-ellipse sun-bloom halo
    const targetBloomOp = (0.16 + e * 0.16) * this.masterFade * (0.45 + 0.55 * stageEase);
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
    this.frontierFlareMat.map?.dispose();
    this.frontierFlareMat.dispose();
    this.frontierFlareMesh.geometry.dispose();
    this.starRiverDotTex.dispose();
    this.starRiverMat.dispose();
    this.starRiverPoints.geometry.dispose();
    this.bokehTex.dispose();
    this.bokehMat.dispose();
    this.bokehPoints.geometry.dispose();
    for (const row of this.rows) {
      row.coreMat.dispose();
      row.shadowMat.dispose();
      row.glowMat?.dispose();
    }
    this.rows[0]?.shadowMesh.geometry.dispose();
    this.rows[2]?.coreMesh.geometry.dispose();
  }
}
