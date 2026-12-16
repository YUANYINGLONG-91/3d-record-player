import * as THREE from 'three';
import type { AlbumPalette, LyricLine } from '../types/album';
import {
  DEFAULT_LYRICS_STUDIO_CONFIG,
  resolveLyricFontStack,
  type LyricMotionStyle,
  type LyricsStudioConfig,
  type SpatialDisplayMode,
} from '../types/lyricsStudio';
import { findActiveLyricIndex } from '../audio/lyricsParser';

export type SpatialLyricDensity = SpatialDisplayMode;

interface LyricRowBundle {
  coreTexture: THREE.CanvasTexture;
  glowTexture: THREE.CanvasTexture | null;
  shadowTexture: THREE.CanvasTexture;
  textMin: number;
  textMax: number;
  hasTrans: boolean;
}

interface MotionProfile {
  slideSpeed: number;
  edgeBoost: number;
  sweep: number;
  shimmer: number;
  glowLift: number;
  floatAmp: number;
  pitchSwoop: number;
  glitch: number;
  glitchSlice: number;
  glitchChroma: number;
  glitchRate: number;
}

function resolveMotionProfile(cfg: LyricsStudioConfig): MotionProfile {
  const style: LyricMotionStyle = cfg.motionStyle;
  const soft = Math.max(0.3, Math.min(1.4, cfg.motionSoftness));
  const p: MotionProfile = {
    slideSpeed: 9.0,
    edgeBoost: 1.0,
    sweep: 0.72,
    shimmer: 0.55,
    glowLift: 1.0,
    floatAmp: 1.0,
    pitchSwoop: 0.14,
    glitch: 0,
    glitchSlice: 0,
    glitchChroma: 0,
    glitchRate: 1.0,
  };

  if (style === 'smooth') {
    p.slideSpeed = 6.8;
    p.edgeBoost = 0.25;
    p.sweep = 0.0;
    p.shimmer = 0.0;
    p.glowLift = 0.78;
    p.floatAmp = 0.42;
    p.pitchSwoop = 0.04;
  } else if (style === 'float') {
    // Classic MineRadio calm gradual luminous progress — zero flashing, zero strobe sparkles!
    p.slideSpeed = 8.0;
    p.edgeBoost = 0.32;
    p.sweep = 0.0;
    p.shimmer = 0.0;
    p.glowLift = 1.0;
    p.floatAmp = 0.85;
    p.pitchSwoop = 0.08;
  } else if (style === 'shine') {
    p.slideSpeed = 10.0;
    p.edgeBoost = 1.1;
    p.sweep = 0.95;
    p.shimmer = 0.65;
    p.glowLift = 1.24;
    p.floatAmp = 0.8;
    p.pitchSwoop = 0.1;
  } else if (style === 'glass') {
    p.slideSpeed = 7.4;
    p.edgeBoost = 0.45;
    p.sweep = 0.22;
    p.shimmer = 0.0;
    p.glowLift = 0.92;
    p.floatAmp = 0.72;
    p.pitchSwoop = 0.08;
  } else if (style === 'quick') {
    p.slideSpeed = 15.0;
    p.edgeBoost = 0.35;
    p.sweep = 0.0;
    p.shimmer = 0.0;
    p.glowLift = 0.86;
    p.floatAmp = 0.45;
    p.pitchSwoop = 0.06;
  } else if (style === 'glitch') {
    p.slideSpeed = 14.0;
    p.edgeBoost = 1.15;
    p.sweep = 0.45;
    p.shimmer = 0.45;
    p.glowLift = 1.1;
    p.floatAmp = 0.6;
    p.pitchSwoop = 0.08;
    p.glitch = Math.max(0, Math.min(1.5, cfg.glitchIntensity));
    p.glitchSlice = Math.max(0, Math.min(1.4, cfg.glitchSlice));
    p.glitchChroma = Math.max(0, Math.min(1.6, cfg.glitchChroma));
    p.glitchRate = Math.max(0.45, Math.min(2.2, cfg.glitchRate));
  }

  p.slideSpeed = p.slideSpeed / Math.max(0.45, soft * 1.1);
  return p;
}

/**
 * Curved IMAX-arc + live karaoke-frontier 3D kinetic vertex lift shader.
 */
const SPATIAL_LYRIC_VERT = /* glsl */ `
  uniform float uProgress;
  uniform float uTextMin;
  uniform float uTextMax;
  uniform float uActiveMix;
  uniform float uSolar;
  uniform float uTime;
  uniform float uCurve;
  uniform float uKinetic;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Configurable concave cinema screen curve
    pos.z -= (pos.x * pos.x) * 0.015 * uCurve;

    // Living 3D kinetic ripple lifting the exact syllable being sung right off the plane
    if (uActiveMix > 0.01 && uKinetic > 0.01) {
      float denom = max(0.001, uTextMax - uTextMin);
      float p = clamp((uv.x - uTextMin) / denom, 0.0, 1.0);
      float frontierGate = step(0.01, uProgress) * step(uProgress, 0.995);
      float wave = exp(-pow((p - uProgress) / 0.11, 2.0)) * frontierGate * uActiveMix * uKinetic;
      pos.y += wave * (0.045 + uSolar * 0.038);
      pos.z += wave * (0.098 + uSolar * 0.075);
      pos.y += sin(uv.x * 5.2 - uTime * 1.4) * 0.012 * uActiveMix * uKinetic;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

/**
 * Complete MineRadio-inspired Cinema + Cyber Glitch Optical Fragment Shader (11-lyrics-shaders.js):
 * - Smooth karaoke sweep + luminous frontier + prismatic RGB dispersion glint
 * - Dual silky diagonal sunlight sweeps + fine crystalline shimmer
 * - Authentic MineRadio horizontal slice Glitch + RGB chromatic split + beat burst when Glitch mode is active
 * - Beat-reactive solar radiance + optical luminance floor
 */
/**
 * Progressive-Glow Halation Fragment Shader (MineRadio Luminous Progress Sweep):
 * - Keeps the outer optical halo calm behind unsung words and blooms radiantly left-to-right
 *   strictly as the singing progress sweeps through each letter!
 */
const PROGRESS_GLOW_VERT = /* glsl */ `
  uniform float uCurve;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z -= (pos.x * pos.x) * 0.015 * uCurve;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PROGRESS_GLOW_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uProgress;
  uniform float uTextMin;
  uniform float uTextMax;
  uniform float uOpacity;
  uniform float uFeather;
  uniform vec3 uColor;
  uniform vec3 uFrontierColor;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.003) discard;
    float g = texture2D(uMap, vUv).a;
    if (g < 0.004) discard;

    float denom = max(0.001, uTextMax - uTextMin);
    float p = clamp((vUv.x - uTextMin) / denom, 0.0, 1.0);

    // Silky, serene gradual left-to-right outer glow — zero sharp hotspot flash!
    float lit = 1.0 - smoothstep(uProgress - uFeather * 0.95, uProgress + uFeather * 1.35, p);
    float softLead = exp(-pow((p - uProgress) / max(0.075, uFeather * 1.9), 2.0))
                     * step(0.01, uProgress) * step(uProgress, 0.995);

    float intensity = mix(0.10, 0.96, lit) + softLead * 0.16;
    vec3 col = mix(uColor, uFrontierColor, lit * 0.35 + softLead * 0.25);
    gl_FragColor = vec4(col * intensity, g * uOpacity * intensity);
  }
`;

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
  uniform float uEdgeBoost;
  uniform float uActiveMix;
  uniform float uGlitch;
  uniform float uGlitchSlice;
  uniform float uGlitchChroma;
  uniform float uGlitchRate;
  uniform float uGlitchSeed;
  uniform vec3 uBaseColor;
  uniform vec3 uHiColor;
  uniform vec3 uGlowColor;
  uniform vec3 uSolarColor;
  varying vec2 vUv;

  float hash1(float n) { return fract(sin(n) * 43758.5453123); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

  void main() {
    if (uOpacity <= 0.003) discard;

    float activeMix = clamp(uActiveMix, 0.0, 1.0);
    vec2 sampleUv = vUv;
    float glitchGate = 0.0;
    float glitchDir = 1.0;
    float phaseRnd = 0.5;

    // MineRadio Cyber Glitch horizontal slice displacement & beat burst
    if (uGlitch > 0.005 && activeMix > 0.05) {
      float sliceRows = mix(16.0, 38.0, clamp(uGlitchSlice / 1.4, 0.0, 1.0));
      float row = floor((vUv.y + hash1(uGlitchSeed) * 0.035) * sliceRows);
      float timeSlot = floor(uTime * mix(6.5, 22.0, clamp(uGlitchRate / 2.2, 0.0, 1.0)) + hash1(uGlitchSeed * 1.37) * 5.0);
      float rowRnd = hash2(vec2(row + uGlitchSeed, timeSlot));
      phaseRnd = hash2(vec2(timeSlot + uGlitchSeed * 0.71, row * 3.17));
      glitchGate = smoothstep(0.68, 0.98, rowRnd + uSolar * 0.28) * step(0.005, uGlitch);
      glitchDir = hash2(vec2(row * 5.11, timeSlot + uGlitchSeed)) < 0.5 ? -1.0 : 1.0;
      float micro = hash2(vec2(floor(vUv.x * 19.0) + row, timeSlot * 1.31 + uGlitchSeed));
      float glitchWave = (phaseRnd * 2.0 - 1.0) * (0.55 + micro * 0.95);
      float glitchWidth = (0.0022 + rowRnd * rowRnd * 0.0095) * (0.55 + uSolar * 1.65);
      sampleUv.x += glitchGate * glitchDir * glitchWave * uGlitch * uGlitchSlice * glitchWidth;
    }

    float mask = texture2D(uMap, sampleUv).a;
    float denom = max(0.001, uTextMax - uTextMin);
    float p = clamp((vUv.x - uTextMin) / denom, 0.0, 1.0);

    // Silky gradual karaoke progress sweep (generous soft feather, zero harsh edge or flicker!)
    float filled = (1.0 - smoothstep(uProgress - uFeather * 0.65, uProgress + uFeather * 1.15, p)) * activeMix;
    float edge = exp(-pow((p - uProgress) / max(0.055, uFeather * 1.35), 2.0)) * activeMix
                 * step(0.01, uProgress) * step(uProgress, 0.995);

    // Subtle prism only when edgeBoost > 0.6 or Cyber Glitch is active (zero flickering on default gradual glow!)
    float prismAmt = (edge * 0.0014 * smoothstep(0.45, 1.2, uEdgeBoost)) * activeMix;
    float glitchChromaAmt = glitchGate * (0.0032 + phaseRnd * 0.0052 + uSolar * 0.0040) * uGlitch * uGlitchChroma * activeMix;
    float totalChroma = prismAmt + glitchChromaAmt;

    float maskR = totalChroma > 0.0001 ? texture2D(uMap, sampleUv + vec2(totalChroma * glitchDir, 0.0)).a : mask;
    float maskB = totalChroma > 0.0001 ? texture2D(uMap, sampleUv - vec2(totalChroma * glitchDir, 0.0)).a : mask;
    float outMask = max(mask, max(maskR, maskB) * (0.45 + glitchGate * 0.35));
    if (outMask < 0.01) discard;

    // Optional specular sweeps & shimmer (0 in default Gradual Glow; active in Shine / Glass modes)
    float sweepPhaseA = fract(uTime * 0.24);
    float sweepLineA = uSweep > 0.01
      ? (1.0 - smoothstep(0.0, 0.11, abs((vUv.x + vUv.y * 0.42) - (sweepPhaseA * 1.48 - 0.20)))) * activeMix
      : 0.0;
    float fineLine = uShimmer > 0.01
      ? pow(max(0.0, sin((vUv.x - vUv.y * 0.18 + uTime * 0.72) * 40.0)), 22.0) * uShimmer * activeMix
      : 0.0;

    // Calm translucent unsung mist -> serene luminous glowing sung highlight!
    vec3 unsungCol = mix(uBaseColor, uBaseColor * 0.62, activeMix);
    vec3 sungGrad = mix(uHiColor * 1.06, vec3(1.0, 0.994, 0.96), smoothstep(0.10, 0.95, p) * 0.28);
    vec3 color = mix(unsungCol, sungGrad, filled);

    // Optional Cyber Glitch RGB split
    color += vec3(maskR * 1.08, mask * 0.18, maskB * 1.15) * glitchGate * uGlitch * uGlitchChroma * activeMix * (0.28 + uSolar * 0.24);

    // Subtle soft glowing transition edge (restrained, never blinking!)
    color += mix(uGlowColor, vec3(1.0, 0.99, 0.95), 0.5) * edge * 0.22 * uEdgeBoost;
    color += uSolarColor * sweepLineA * uSweep * (0.08 + filled * 0.26);
    color += uGlowColor * fineLine * (0.06 + filled * 0.18);

    // Gentle damped beat warmth only when beat-reactive is explicitly enabled (uSolar = 0 by default)
    color = mix(color, color + uSolarColor * 0.24, uSolar * activeMix * (0.12 + filled * 0.38));

    // Smooth gradual alpha emphasis: calm translucent unsung -> 100% solid glowing sung
    float activeAlphaLift = mix(1.0, mix(0.70, 1.0, filled + edge * 0.18), activeMix);

    // Optical luminance floor so glyphs always read as pure suspended light
    float lum = dot(color, vec3(0.299, 0.587, 0.114));
    color += vec3(max(0.0, 0.32 - lum));

    gl_FragColor = vec4(color, outMask * uOpacity * activeAlphaLift);
  }
`;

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
  g.addColorStop(0.6, 'rgba(255, 234, 188, 0.20)');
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

function createAnamorphicFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const cx = 256;
  const cy = 64;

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

const MAX_BUNDLE_CACHE = 40;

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
  blurPx: number,
  isActive: boolean,
  fontStack: string,
  fontWeight: number,
  letterSpacing: number,
  transScale: number,
  transOpacity: number
): LyricRowBundle {
  const W = 2048;
  const H = 360;
  const cleanText = text.trim();
  const cleanTrans = (trans || '').trim();
  const hasTrans = cleanTrans.length > 0;

  const coreCanvas = document.createElement('canvas');
  coreCanvas.width = W;
  coreCanvas.height = H;
  const ctx = coreCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const weight = isActive ? fontWeight : Math.max(400, fontWeight - 100);
  let px = hasTrans ? 100 : 114;
  const maxWidth = W - 180;
  const spacing = isActive ? letterSpacing : Math.max(0, letterSpacing * 0.7);
  applyLetterSpacing(ctx, spacing);
  ctx.font = `${weight} ${px}px ${fontStack}`;
  while (px > 46 && ctx.measureText(cleanText).width > maxWidth) {
    px -= 3;
    ctx.font = `${weight} ${px}px ${fontStack}`;
  }

  const measuredW = Math.min(maxWidth, ctx.measureText(cleanText).width);
  const textMin = Math.max(0.04, (W - measuredW) / 2 / W);
  const textMax = Math.min(0.96, (W + measuredW) / 2 / W);

  let tpx = Math.round(62 * Math.max(0.5, Math.min(1.0, transScale)));
  if (hasTrans) {
    applyLetterSpacing(ctx, Math.max(0, spacing * 0.55));
    ctx.font = `400 ${tpx}px ${fontStack}`;
    while (tpx > 24 && ctx.measureText(cleanTrans).width > maxWidth) {
      tpx -= 2;
      ctx.font = `400 ${tpx}px ${fontStack}`;
    }
  }

  const mainY = hasTrans ? 132 : 180;
  const transY = 252;

  // 1. Core Glyph Texture with configurable Optical DOF Gaussian Blur on context lines
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (blurPx > 0.2) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;

  applyLetterSpacing(ctx, spacing);
  ctx.font = `${weight} ${px}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cleanText, W / 2, mainY, maxWidth);

  if (hasTrans) {
    applyLetterSpacing(ctx, Math.max(0, spacing * 0.55));
    ctx.font = `400 ${tpx}px ${fontStack}`;
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0.25, Math.min(1, transOpacity)).toFixed(2)})`;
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
    sctx.font = `${weight} ${px * 0.5}px ${fontStack}`;
    sctx.strokeText(cleanText, SW / 2, mainY * 0.5, maxWidth * 0.5);
    sctx.fillText(cleanText, SW / 2, mainY * 0.5, maxWidth * 0.5);
    if (hasTrans) {
      applyLetterSpacing(sctx, Math.max(0, spacing * 0.28));
      sctx.font = `400 ${tpx * 0.5}px ${fontStack}`;
      sctx.lineWidth = strokeW * 0.55;
      sctx.strokeText(cleanTrans, SW / 2, transY * 0.5, maxWidth * 0.5);
      sctx.fillText(cleanTrans, SW / 2, transY * 0.5, maxWidth * 0.5);
    }
    sctx.restore();
  };
  drawShadowPass(isActive ? 11 : 14, isActive ? 15 : 9, isActive ? 0.8 : 0.45);
  drawShadowPass(isActive ? 25 : 26, isActive ? 26 : 16, isActive ? 0.5 : 0.25);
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
      gctx.font = `${weight} ${px * 0.5}px ${fontStack}`;
      if (strokeW > 0) {
        gctx.lineWidth = strokeW;
        gctx.strokeText(cleanText, GW / 2 + dx, mainY * 0.5 + dy, maxWidth * 0.5);
      }
      gctx.fillText(cleanText, GW / 2 + dx, mainY * 0.5 + dy, maxWidth * 0.5);
      if (hasTrans) {
        const prevA = gctx.globalAlpha;
        gctx.globalAlpha = prevA * 0.36;
        applyLetterSpacing(gctx, Math.max(0, spacing * 0.28));
        gctx.font = `400 ${tpx * 0.5}px ${fontStack}`;
        if (strokeW > 0) {
          gctx.lineWidth = Math.max(1.5, strokeW * 0.45);
          gctx.strokeText(cleanTrans, GW / 2 + dx, transY * 0.5 + dy, maxWidth * 0.5);
        }
        gctx.fillText(cleanTrans, GW / 2 + dx, transY * 0.5 + dy, maxWidth * 0.5);
        gctx.globalAlpha = prevA;
      }
    };

    const drawGlowPass = (bPx: number, alpha: number, strokeW: number) => {
      gctx.save();
      gctx.filter = `blur(${bPx}px)`;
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
    drawGlowPass(48, 0.1, Math.max(18, px * 0.15));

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

function getAllowedOffsets(mode: SpatialDisplayMode, customCount: number): number[] {
  if (mode === 'off') return [];
  if (mode === 'single') return [0];
  if (mode === 'dual') return [0, 1];
  if (mode === 'triple') return [-1, 0, 1];
  if (mode === 'cinema') return [-2, -1, 0, 1, 2];
  const n = Math.max(1, Math.min(7, Math.round(customCount)));
  const activeSlot = Math.floor(n / 2);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(i - activeSlot);
  return out;
}

interface RowSlot {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.ShaderMaterial;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  glowMesh: THREE.Mesh | null;
  glowMat: THREE.ShaderMaterial | null;
  offset: number; // -3..+3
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

export class SpatialFloatingLyrics3D {
  public readonly root = new THREE.Group();

  private lyrics: LyricLine[] = [];
  private config: LyricsStudioConfig = { ...DEFAULT_LYRICS_STUDIO_CONFIG };
  private hasCustomFont = false;
  private timingOffsetSec = 0;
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

  private coverPalette: AlbumPalette = {
    primary: '#3b4a64',
    secondary: '#1d2432',
    accent: '#e09f3e',
    textOnPrimary: '#f6f2eb',
  };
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
  // 60 FPS continuous playback clock & damped progress/energy for liquid-smooth gradual sweep (zero 4Hz stepping or flashing!)
  private smoothClockSec = 0;
  private lastPropTimeSec = -1;
  private liveProgress = 0;
  private smoothEnergy = 0;

  constructor() {
    this.root.name = 'spatial-floating-lyrics-3d';
    this.root.position.set(0, 5.42, -0.15);

    this.emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    this.emptyTex.needsUpdate = true;

    // 1. Warm Sun-Bloom Halo behind active floating line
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
    this.bloomMesh.position.set(0, 0.04, -0.1);
    this.bloomMesh.renderOrder = 18;
    this.root.add(this.bloomMesh);

    // 2. Anamorphic Horizontal Lens-Flare Streak Tracking Live Singing Frontier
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

    // 3. 420-Particle 5-Lane MineRadio 3D Flowing Star River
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

    // 4. Dreamy Floating Cinema Bokeh Light-Orbs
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

    // 5. 7 Reusable Curved Subdivided Multi-Layer Optical Lyric Rows (-3..+3)
    const offsets = [-3, -2, -1, 0, 1, 2, 3];
    const activeGeo = new THREE.PlaneGeometry(ROW_WORLD_W, ROW_WORLD_H, 48, 4);
    const flatGeo = new THREE.PlaneGeometry(ROW_WORLD_W, ROW_WORLD_H, 16, 2);

    for (const offset of offsets) {
      const isActive = offset === 0;
      const group = new THREE.Group();
      group.visible = false;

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

      let glowMat: THREE.ShaderMaterial | null = null;
      let glowMesh: THREE.Mesh | null = null;
      if (isActive) {
        glowMat = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: this.emptyTex },
            uProgress: { value: 0 },
            uTextMin: { value: 0.1 },
            uTextMax: { value: 0.9 },
            uOpacity: { value: 0 },
            uFeather: { value: 0.105 },
            uCurve: { value: 0 },
            uColor: { value: this.liveGlowColor.clone() },
            uFrontierColor: { value: this.liveSolarColor.clone() },
          },
          vertexShader: PROGRESS_GLOW_VERT,
          fragmentShader: PROGRESS_GLOW_FRAG,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        });
        glowMesh = new THREE.Mesh(flatGeo, glowMat);
        glowMesh.position.z = -0.022;
        glowMesh.renderOrder = 21;
        group.add(glowMesh);
      }

      const coreMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: this.emptyTex },
          uTime: { value: 0 },
          uProgress: { value: 0 },
          uTextMin: { value: 0.1 },
          uTextMax: { value: 0.9 },
          uOpacity: { value: 0 },
          uFeather: { value: 0.085 },
          uSolar: { value: 0 },
          uSweep: { value: isActive ? 0.72 : 0.0 },
          uShimmer: { value: isActive ? 0.55 : 0.0 },
          uEdgeBoost: { value: 1.0 },
          uActiveMix: { value: isActive ? 1 : 0 },
          uCurve: { value: 1.0 },
          uKinetic: { value: isActive ? 1.0 : 0.0 },
          uGlitch: { value: 0.0 },
          uGlitchSlice: { value: 0.8 },
          uGlitchChroma: { value: 0.95 },
          uGlitchRate: { value: 1.0 },
          uGlitchSeed: { value: 137.42 + offset * 17.3 },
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

      const coreMesh = new THREE.Mesh(isActive ? activeGeo : flatGeo, coreMat);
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
        targetZ: isActive ? 0.2 : -Math.abs(offset) * 0.24,
        targetScale: isActive ? 1.1 : 0.78,
        targetOpacity: 0,
        liveOpacity: 0,
      });
    }

    this.recomputeTargetColors();
  }

  public setConfig(next: LyricsStudioConfig, hasCustomFont = this.hasCustomFont): void {
    const prev = this.config;
    const typoChanged =
      prev.fontKey !== next.fontKey ||
      prev.customFontName !== next.customFontName ||
      this.hasCustomFont !== hasCustomFont ||
      prev.fontWeight !== next.fontWeight ||
      Math.abs(prev.letterSpacing - next.letterSpacing) > 0.05 ||
      Math.abs(prev.contextBlur - next.contextBlur) > 0.05 ||
      prev.translationMode !== next.translationMode ||
      Math.abs(prev.translationScale - next.translationScale) > 0.02 ||
      Math.abs(prev.translationOpacity - next.translationOpacity) > 0.02;

    this.config = { ...next };
    this.hasCustomFont = hasCustomFont;
    this.recomputeTargetColors();

    if (typoChanged) {
      this.flushBundleCache();
    }
  }

  public setTimingOffset(offsetSec: number): void {
    this.timingOffsetSec = Math.max(-5, Math.min(5, offsetSec));
  }

  public setLyrics(lines: LyricLine[]): void {
    this.lyrics = lines;
    this.lastActiveIdx = -999;
    this.liveProgress = 0;
    this.lastPropTimeSec = -1;
    this.clearUnusedRowTextures();
  }

  public setDensity(density: SpatialDisplayMode): void {
    this.config = { ...this.config, displayMode: density };
  }

  public setShowTranslation(show: boolean): void {
    const nextMode = show ? 'current' : 'off';
    if (this.config.translationMode === nextMode) return;
    this.config = { ...this.config, translationMode: nextMode };
    for (const row of this.rows) row.currentKey = '';
  }

  public setPalette(palette: AlbumPalette): void {
    this.coverPalette = palette;
    this.recomputeTargetColors();
  }

  public getResolvedColorsHex(): { primary: string; highlight: string; glow: string } {
    return {
      primary: `#${this.targetBaseColor.getHexString()}`,
      highlight: `#${this.targetHiColor.getHexString()}`,
      glow: `#${this.targetGlowColor.getHexString()}`,
    };
  }

  private recomputeTargetColors(): void {
    const accent = new THREE.Color(this.coverPalette.accent || '#e09f3e');
    const primary = new THREE.Color(this.coverPalette.primary || '#3b4a64');

    if (this.config.colorMode === 'custom') {
      this.targetBaseColor.set(this.config.customColor || '#e8f1fb');
    } else {
      this.targetBaseColor.copy(primary).lerp(new THREE.Color('#e2eef8'), 0.78);
    }

    if (this.config.highlightMode === 'custom') {
      this.targetHiColor.set(this.config.customHighlightColor || '#fff1c2');
    } else if (this.config.colorMode === 'custom') {
      this.targetHiColor.copy(this.targetBaseColor).lerp(new THREE.Color('#fff9eb'), 0.52);
    } else {
      this.targetHiColor.copy(accent).lerp(new THREE.Color('#fff9eb'), 0.68);
    }

    if (!this.config.glowLinked) {
      this.targetGlowColor.set(this.config.customGlowColor || '#f4b95a');
      this.targetSolarColor.copy(this.targetGlowColor).lerp(new THREE.Color('#fff6dc'), 0.36);
    } else if (this.config.highlightMode === 'custom') {
      this.targetGlowColor.copy(this.targetHiColor);
      this.targetSolarColor.copy(this.targetHiColor).lerp(new THREE.Color('#ffffff'), 0.25);
    } else {
      this.targetGlowColor.copy(accent).lerp(new THREE.Color('#ffdca2'), 0.44);
      this.targetSolarColor.copy(accent).lerp(new THREE.Color('#fff1c4'), 0.56);
    }
  }

  private flushBundleCache(): void {
    for (const b of this.bundleCache.values()) {
      b.coreTexture.dispose();
      b.glowTexture?.dispose();
      b.shadowTexture.dispose();
    }
    this.bundleCache.clear();
    for (const row of this.rows) row.currentKey = '';
  }

  private clearUnusedRowTextures(): void {
    for (const row of this.rows) {
      row.currentKey = '';
      row.coreMat.uniforms.uMap.value = this.emptyTex;
      row.shadowMat.map = this.emptyTex;
      if (row.glowMat) row.glowMat.uniforms.uMap.value = this.emptyTex;
      row.targetOpacity = 0;
    }
  }

  private shouldShowTransForOffset(offset: number): boolean {
    const mode = this.config.translationMode;
    if (mode === 'off') return false;
    if (mode === 'current') return offset === 0;
    if (mode === 'dual') return offset === 0 || offset === 1;
    return true; // 'multi'
  }

  private getOrBuildBundle(text: string, trans: string, offset: number): LyricRowBundle {
    const absOff = Math.abs(offset);
    const isActive = offset === 0;
    const rawBlur = absOff === 0 ? 0 : absOff === 1 ? 2.5 : absOff === 2 ? 5.2 : 7.0;
    const blurPx = Math.round(rawBlur * Math.max(0, Math.min(1.5, this.config.contextBlur)) * 10) / 10;
    const effTrans = this.shouldShowTransForOffset(offset) ? trans : '';
    const fontStack = resolveLyricFontStack(this.config.fontKey, this.hasCustomFont);

    const key = [
      isActive ? 1 : 0,
      blurPx,
      this.config.fontKey,
      this.hasCustomFont ? this.config.customFontName : '',
      this.config.fontWeight,
      this.config.letterSpacing.toFixed(1),
      this.config.translationScale.toFixed(2),
      this.config.translationOpacity.toFixed(2),
      text,
      effTrans,
    ].join('|');

    const cached = this.bundleCache.get(key);
    if (cached) {
      this.bundleCache.delete(key);
      this.bundleCache.set(key, cached);
      return cached;
    }

    const bundle = buildMineRadioRowBundle(
      text,
      effTrans,
      blurPx,
      isActive,
      fontStack,
      this.config.fontWeight,
      this.config.letterSpacing,
      this.config.translationScale,
      this.config.translationOpacity
    );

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
    const rawE = Math.max(0, Math.min(1, audioEnergy));
    // Smoothly damp energy so optional beat warmth breathes gently rather than strobing/flashing!
    this.smoothEnergy += (rawE - this.smoothEnergy) * (1 - Math.exp(-3.2 * dt));
    const e = this.smoothEnergy;
    const cfg = this.config;
    const profile = resolveMotionProfile(cfg);

    // 60 FPS continuous sub-frame clock interpolation (eliminates 4Hz HTMLAudio timeupdate stair-steps!)
    if (this.lastPropTimeSec < 0 || Math.abs(currentTime - this.lastPropTimeSec) > 0.001) {
      const drift = currentTime - this.smoothClockSec;
      if (!isPlaying || this.lastPropTimeSec < 0 || Math.abs(drift) > 0.42) {
        this.smoothClockSec = currentTime;
      } else {
        this.smoothClockSec += drift * 0.35;
      }
      this.lastPropTimeSec = currentTime;
    } else if (isPlaying) {
      this.smoothClockSec = Math.min(Math.max(duration, currentTime + 1), this.smoothClockSec + dt);
    }

    // Smooth color interpolation
    const ck = 1 - Math.exp(-5.0 * dt);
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

    const activePlaybackGate = isPlaying || (cfg.pauseHold && Boolean(fallbackTitle));
    const visibleNow =
      activePlaybackGate &&
      cfg.displayMode !== 'off' &&
      !inspectorActive &&
      (this.lyrics.length > 0 || (stageBlend > 0.15 && Boolean(fallbackTitle)));

    const targetFade = visibleNow ? 1.0 : 0.0;
    this.masterFade += (targetFade - this.masterFade) * (1 - Math.exp(-8.5 * dt));

    // User-tunable 3D spatial position + scale!
    const stageEase = stageBlend * stageBlend * (3 - 2 * stageBlend);
    const baseY = THREE.MathUtils.lerp(4.62, 5.42, stageEase) + cfg.offsetY;
    const baseZ = THREE.MathUtils.lerp(-0.18, -0.15, stageEase) + cfg.offsetZ;
    const masterScale = THREE.MathUtils.lerp(0.66, 1.08, stageEase) * cfg.scale;

    this.root.position.y = baseY + Math.sin(this.elapsed * 0.9) * 0.032 * profile.floatAmp;
    this.root.position.z = baseZ;
    this.root.scale.setScalar(masterScale);

    // Gentle camera-facing orientation preserving deep 3D parallax
    _camDir.copy(camera.position).sub(this.root.position);
    _camDir.y *= 0.28;
    if (_camDir.lengthSq() > 0.001) {
      _lookMat.lookAt(this.root.position.clone().add(_camDir), this.root.position, _up);
      _targetQuat.setFromRotationMatrix(_lookMat);
      this.root.quaternion.slerp(_targetQuat, 1 - Math.exp(-6.0 * dt));
    }

    // Update Star River & Cinema Bokeh Orbs
    this.starRiverMat.uniforms.uTime.value = this.elapsed;
    this.starRiverMat.uniforms.uBass.value = e;
    const riverAlpha = cfg.starRiverEnabled ? this.masterFade * (0.42 + 0.58 * stageEase) : 0;
    this.starRiverMat.uniforms.uOpacity.value = riverAlpha;
    this.starRiverPoints.visible = riverAlpha > 0.01;

    this.bokehMat.uniforms.uTime.value = this.elapsed;
    this.bokehMat.uniforms.uBass.value = e;
    const bokehAlpha = cfg.bokehOrbsEnabled ? this.masterFade * stageEase * 0.95 : 0;
    this.bokehMat.uniforms.uOpacity.value = bokehAlpha;
    this.bokehPoints.visible = bokehAlpha > 0.01;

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

    const effectiveTime = Math.max(0, this.smoothClockSec + this.timingOffsetSec);
    const hasSynced = this.lyrics.length > 0;
    const activeIdx = hasSynced ? findActiveLyricIndex(this.lyrics, effectiveTime) : 0;
    const effectiveIdx = activeIdx >= 0 ? activeIdx : 0;

    if (effectiveIdx !== this.lastActiveIdx) {
      this.lastActiveIdx = effectiveIdx;
      this.transitionPulse = 1.0;
      this.liveProgress = 0;
    }
    this.transitionPulse *= Math.exp(-Math.max(3.5, profile.slideSpeed * 0.78) * dt);

    let targetProgress = 1.0;
    if (hasSynced && this.lyrics[effectiveIdx]) {
      const curr = this.lyrics[effectiveIdx];
      const next = this.lyrics[effectiveIdx + 1];
      const start = curr.time;
      const end = next ? next.time : Math.max(duration, start + 4.5);
      targetProgress = Math.max(0, Math.min(1, (effectiveTime - start) / Math.max(0.35, end - start)));
    }
    if (Math.abs(targetProgress - this.liveProgress) > 0.35) {
      this.liveProgress = targetProgress;
    } else {
      this.liveProgress += (targetProgress - this.liveProgress) * (1 - Math.exp(-12.0 * dt));
    }
    const progressInLine = hasSynced ? this.liveProgress : 1.0;

    const allowedOffsets = getAllowedOffsets(cfg.displayMode, cfg.customLineCount);
    const rowStep = 0.84 * Math.max(0.65, Math.min(1.6, cfg.contextSpread));
    const beatEnergy = cfg.glowBeatReactive ? e : 0;

    for (const row of this.rows) {
      const inMode = visibleNow && allowedOffsets.includes(row.offset);
      const absOff = Math.abs(row.offset);
      const isActive = row.offset === 0;

      let lineText = '';
      let lineTrans = '';

      if (inMode) {
        if (hasSynced) {
          const lineIdx = effectiveIdx + row.offset;
          const item = lineIdx >= 0 && lineIdx < this.lyrics.length ? this.lyrics[lineIdx] : null;
          if (item) {
            lineText = item.text;
            lineTrans = item.trans || '';
          }
        } else if (isActive && fallbackTitle) {
          lineText = fallbackTitle;
          lineTrans = fallbackArtist || '';
        }
      }

      if (lineText) {
        const effTrans = this.shouldShowTransForOffset(row.offset) ? lineTrans : '';
        const key = `${row.offset}||${lineText}||${effTrans}||${cfg.fontKey}||${cfg.fontWeight}||${cfg.letterSpacing.toFixed(1)}||${cfg.contextBlur.toFixed(2)}||${cfg.translationScale.toFixed(2)}||${cfg.translationOpacity.toFixed(2)}`;
        if (row.currentKey !== key) {
          row.currentKey = key;
          const bundle = this.getOrBuildBundle(lineText, lineTrans, row.offset);
          row.coreMat.uniforms.uMap.value = bundle.coreTexture;
          row.coreMat.uniforms.uTextMin.value = bundle.textMin;
          row.coreMat.uniforms.uTextMax.value = bundle.textMax;
          if (isActive) {
            this.activeTextMin = bundle.textMin;
            this.activeTextMax = bundle.textMax;
          }
          row.shadowMat.map = bundle.shadowTexture;
          row.shadowMat.needsUpdate = true;
          if (row.glowMat && bundle.glowTexture) {
            row.glowMat.uniforms.uMap.value = bundle.glowTexture;
            row.glowMat.uniforms.uTextMin.value = bundle.textMin;
            row.glowMat.uniforms.uTextMax.value = bundle.textMax;
          }
        }
        const ctxAlpha = Math.max(0.12, Math.min(0.88, cfg.contextOpacity));
        row.targetOpacity = isActive
          ? 1.0 * this.masterFade
          : absOff === 1
            ? ctxAlpha * this.masterFade
            : absOff === 2
              ? ctxAlpha * 0.48 * this.masterFade
              : ctxAlpha * 0.24 * this.masterFade;

        row.targetY = -row.offset * rowStep + (isActive ? 0.04 : 0) - this.transitionPulse * 0.2;
        row.targetZ = isActive ? 0.2 : -Math.pow(absOff, 1.1) * 0.25;
        row.targetScale = isActive
          ? 1.1 + beatEnergy * 0.014
          : absOff === 1
            ? 0.78
            : absOff === 2
              ? 0.65
              : 0.56;
      } else {
        row.targetOpacity = 0;
      }

      const rk = 1 - Math.exp(-profile.slideSpeed * dt);
      row.liveOpacity += (row.targetOpacity - row.liveOpacity) * rk;

      // Subtle organic float + Glitch horizontal jitter when Cyber Glitch mode is active
      const glitchJitterX =
        isActive && profile.glitch > 0.05 && Math.sin(this.elapsed * 37.0 * profile.glitchRate) > 0.82
          ? (Math.sin(this.elapsed * 193.0) * 0.065) * profile.glitch * (0.5 + e)
          : 0;
      const driftX = Math.sin(this.elapsed * 0.62 + row.offset * 1.3) * 0.024 * profile.floatAmp + glitchJitterX;
      const driftY = Math.cos(this.elapsed * 0.95 + row.offset * 0.9) * 0.018 * profile.floatAmp;

      row.group.position.x = THREE.MathUtils.lerp(row.group.position.x, driftX, rk);
      row.group.position.y = THREE.MathUtils.lerp(row.group.position.y, row.targetY + driftY, rk);
      row.group.position.z = THREE.MathUtils.lerp(row.group.position.z, row.targetZ, rk);

      const targetPitch = isActive ? this.transitionPulse * profile.pitchSwoop : row.offset * 0.035;
      row.group.rotation.x = THREE.MathUtils.lerp(row.group.rotation.x, targetPitch, rk);
      const s = THREE.MathUtils.lerp(row.group.scale.x, row.targetScale, rk);
      row.group.scale.setScalar(s);

      // Update Curved Kinetic + Prismatic + Cyber Glitch GLSL Core
      const u = row.coreMat.uniforms;
      u.uTime.value = this.elapsed;
      u.uOpacity.value = row.liveOpacity;
      u.uProgress.value = isActive ? (hasSynced ? progressInLine : 1.0) : 0.0;
      u.uSolar.value = isActive ? beatEnergy : 0.0;
      u.uSweep.value = isActive ? profile.sweep : 0;
      u.uShimmer.value = isActive ? profile.shimmer : 0;
      u.uEdgeBoost.value = profile.edgeBoost;
      u.uCurve.value = cfg.curveAmount;
      u.uKinetic.value = isActive && cfg.kineticWaveEnabled ? 1.0 : 0.0;
      u.uGlitch.value = isActive ? profile.glitch : 0.0;
      u.uGlitchSlice.value = profile.glitchSlice;
      u.uGlitchChroma.value = profile.glitchChroma;
      u.uGlitchRate.value = profile.glitchRate;
      (u.uBaseColor.value as THREE.Color).copy(this.liveBaseColor);
      (u.uHiColor.value as THREE.Color).copy(this.liveHiColor);
      (u.uGlowColor.value as THREE.Color).copy(this.liveGlowColor);
      (u.uSolarColor.value as THREE.Color).copy(this.liveSolarColor);

      // Readability Silhouette
      row.shadowMat.opacity = row.liveOpacity * (isActive ? 0.88 : 0.48);

      // Progressive Left-to-Right Optical Halation Glow on Active Row (silky steady gradual fill!)
      if (row.glowMat && row.glowMesh) {
        const gu = row.glowMat.uniforms;
        (gu.uColor.value as THREE.Color).copy(this.liveGlowColor);
        (gu.uFrontierColor.value as THREE.Color).copy(this.liveSolarColor).lerp(new THREE.Color('#ffffff'), 0.3);
        gu.uProgress.value = hasSynced ? progressInLine : 1.0;
        gu.uCurve.value = cfg.curveAmount;
        const glowGain = cfg.glowEnabled ? cfg.glowStrength * profile.glowLift : 0;
        const glowOp = row.liveOpacity * Math.min(0.92, glowGain * (0.76 + beatEnergy * 0.2));
        gu.uOpacity.value = glowOp;
        row.glowMesh.visible = glowOp > 0.008;
      }

      row.group.visible = row.liveOpacity > 0.008;
    }

    // Frontier Anamorphic Horizontal Lens-Flare Streak
    const showFlare =
      cfg.frontierFlareEnabled && hasSynced && progressInLine > 0.02 && progressInLine < 0.98 && visibleNow;
    const frontierU = THREE.MathUtils.lerp(this.activeTextMin, this.activeTextMax, progressInLine);
    const frontierLocalX = (frontierU - 0.5) * ROW_WORLD_W * 1.1;
    this.frontierFlareMesh.position.x = THREE.MathUtils.lerp(
      this.frontierFlareMesh.position.x,
      frontierLocalX,
      1 - Math.exp(-14 * dt)
    );
    const targetFlareOp = showFlare
      ? (0.34 + beatEnergy * 0.36) * profile.edgeBoost * 0.85 * this.masterFade * (0.4 + 0.6 * stageEase)
      : 0;
    this.frontierFlareMat.opacity += (targetFlareOp - this.frontierFlareMat.opacity) * (1 - Math.exp(-10 * dt));
    this.frontierFlareMesh.visible = this.frontierFlareMat.opacity > 0.01;
    this.frontierFlareMesh.scale.set(1.0 + beatEnergy * 0.32, 0.85 + beatEnergy * 0.25, 1);

    // Calm warm ambient sun-bloom behind active line (smooth, zero strobe!)
    const targetBloomOp = cfg.glowEnabled
      ? (0.14 + beatEnergy * 0.08) * cfg.glowStrength * profile.glowLift * this.masterFade * (0.45 + 0.55 * stageEase)
      : 0;
    this.bloomMat.opacity += (targetBloomOp - this.bloomMat.opacity) * (1 - Math.exp(-5 * dt));
    this.bloomMesh.visible = this.bloomMat.opacity > 0.006;
    const bScale = 1.0 + beatEnergy * 0.05;
    this.bloomMesh.scale.set(bScale, bScale, 1);
  }

  public dispose(): void {
    this.flushBundleCache();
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
    this.rows[3]?.coreMesh.geometry.dispose();
  }
}
