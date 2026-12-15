import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CustomWindowBackground, RoomAmbianceMode } from '../types/album';

const SCENE_MODE_INDEX: Record<RoomAmbianceMode, number> = {
  'tokyo-rain': 0,
  'malibu-sunset': 1,
  'nordic-cabin': 2,
  'kyoto-sunny': 3,
  'neon-bar': 4,
  custom: 5,
};

const BUILTIN_IMAGE_FILES: Record<Exclude<RoomAmbianceMode, 'custom'>, string> = {
  'tokyo-rain': 'scenes/tokyo-rain.jpg',
  'malibu-sunset': 'scenes/malibu-sunset.jpg',
  'nordic-cabin': 'scenes/nordic-cabin.jpg',
  'kyoto-sunny': 'scenes/kyoto-sunny.jpg',
  'neon-bar': 'scenes/neon-bar.jpg',
};

/**
 * Ray-Projected Living Window Shader (Supports 5 Animated Photorealistic Worlds + Custom User Photo/Video):
 * - Exact 3D camera ray-plane intersection delivers true parallax behind the recessed architectural window frame.
 * - Multi-zone real-time motion makes every built-in vista visibly alive:
 *   0 = Tokyo Rain: rolling rain clouds, flowing wet avenue traffic streaks, pulsing Tokyo Tower beacon, optical glass raindrops
 *   1 = Malibu Sunset: rolling Pacific ocean wave displacement + sparkling gold crests, drifting sunset clouds, gliding seabirds
 *   2 = Nordic Cabin: flowing undulating emerald/violet Aurora Borealis ribbons, twinkling stars, wind-blown dual-depth snow
 *   3 = Kyoto Courtyard: ground-anchored multi-gust bamboo wind waves, rustling leaf flutter, drifting afternoon sunbeams
 *   4 = Cyber Bar: rising glowing cyan/magenta canyon steam plumes, sweeping sky searchlights, flickering neon haze
 *   5 = Custom Background: plays live looping MP4/WebM VideoTexture OR gently breathing high-res photo + optional optical glass rain!
 */
const WINDOW_GLASS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WINDOW_GLASS_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  uniform sampler2D uPrevTex;
  uniform float uBlend;
  uniform float uTime;
  uniform int uScene;
  uniform float uRainStrength;
  uniform float uLightning;
  uniform float uAudioEnergy;
  uniform float uCustomIsVideo;
  uniform float uBackdropZ;
  uniform vec2 uBackdropCenter;
  uniform vec2 uBackdropSize;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.04 + vec2(11.3, 5.7);
      a *= 0.5;
    }
    return v;
  }

  // Computes one layer of realistic gravity-driven sliding rain droplets + wiped moisture trail
  vec4 rainDropLayer(vec2 uv, float t, vec2 grid, float seed) {
    vec2 aspect = vec2(2.35, 1.0);
    vec2 st = uv * grid * aspect;
    float colId = floor(st.x);
    vec2 colRnd = hash22(vec2(colId, seed));

    float fallRate = 0.21 + colRnd.x * 0.22;
    st.y += t * fallRate + colRnd.y * 11.7;

    vec2 id = floor(st);
    vec2 gv = fract(st) - 0.5;
    vec2 rnd = hash22(id + seed * 17.3);

    float dt = t * (0.62 + rnd.y * 0.58) + rnd.x * 6.2831;
    float wiggle = (rnd.x - 0.5) * 0.56 + sin(dt * 1.4 + sin(dt * 0.7)) * 0.13;
    float y = -sin(dt + sin(dt + sin(dt) * 0.48)) * 0.42;

    vec2 dPos = (gv - vec2(wiggle, y)) / aspect;
    dPos.y *= 0.80;
    float r = 0.027 + rnd.y * 0.019;
    float dist = length(dPos);
    float drop = smoothstep(r, r * 0.18, dist);

    vec2 tPos = (gv - vec2(wiggle, 0.0)) / aspect;
    tPos.y = (fract(tPos.y * 11.0 + rnd.x * 3.0) - 0.5) / 11.0;
    float aboveDrop = smoothstep(-0.01, 0.035, gv.y - y) * smoothstep(0.49, y, gv.y);
    float trailBead = smoothstep(0.013, 0.003, length(tPos)) * aboveDrop * (0.55 + 0.45 * rnd.y);

    float trailClear = smoothstep(r * 0.95, r * 0.15, abs(gv.x - wiggle) / aspect.x) * aboveDrop;
    vec2 grad = (dPos * drop * 28.0) + (tPos * trailBead * 16.0);
    return vec4(grad, clamp(drop + trailBead * 0.8, 0.0, 1.0), clamp(drop + trailClear * 0.88, 0.0, 1.0));
  }

  vec3 sampleVista(vec2 uv) {
    vec2 clamped = clamp(uv, vec2(0.004), vec2(0.996));
    vec3 cNow = texture2D(uTex, clamped).rgb;
    if (uBlend < 0.999) {
      vec3 cPrev = texture2D(uPrevTex, clamped).rgb;
      return mix(cPrev, cNow, uBlend);
    }
    return cNow;
  }

  vec3 sampleMistedVista(vec2 uv, float radius) {
    vec3 acc = sampleVista(uv) * 0.22;
    acc += sampleVista(uv + vec2( radius,  0.0)) * 0.11;
    acc += sampleVista(uv + vec2(-radius,  0.0)) * 0.11;
    acc += sampleVista(uv + vec2( 0.0,  radius * 1.45)) * 0.11;
    acc += sampleVista(uv + vec2( 0.0, -radius * 1.45)) * 0.11;
    acc += sampleVista(uv + vec2( radius * 0.72,  radius * 1.05)) * 0.085;
    acc += sampleVista(uv + vec2(-radius * 0.72,  radius * 1.05)) * 0.085;
    acc += sampleVista(uv + vec2( radius * 0.72, -radius * 1.05)) * 0.085;
    acc += sampleVista(uv + vec2(-radius * 0.72, -radius * 1.05)) * 0.085;
    return acc;
  }

  // Applies physically grounded per-scene UV motion (rolling waves, wind-swaying bamboo, drifting clouds)
  vec2 animateVistaUv(vec2 uv) {
    if (uScene == 1) {
      // Malibu Sunset: Rolling Pacific Ocean wave displacement strictly below horizon (y < 0.345)
      float waterMask = smoothstep(0.365, 0.31, uv.y);
      if (waterMask > 0.001) {
        float depth = clamp((0.36 - uv.y) / 0.36, 0.02, 1.0);
        float persp = 1.0 / (depth + 0.09);
        float w1 = sin(persp * 2.6 - uTime * 2.1 + uv.x * 16.0);
        float w2 = cos(persp * 4.8 - uTime * 3.1 - uv.x * 28.0);
        float swell = (w1 * 0.65 + w2 * 0.35) * waterMask;
        uv.x += swell * (0.0028 + depth * 0.0045);
        uv.y += w1 * waterMask * (0.0014 + depth * 0.0028);
      }
      // Smooth drifting sunset cloud advection in upper sky
      float skyMask = smoothstep(0.39, 0.72, uv.y);
      uv.x += (sin(uTime * 0.28 + uv.y * 4.2) * 0.0095 + cos(uTime * 0.19 - uv.y * 6.5) * 0.0055) * skyMask;
    } else if (uScene == 3) {
      // Kyoto Courtyard: Ground-anchored organic bamboo wind gusts (stones & lantern stay rock-solid!)
      float swayH = pow(clamp((uv.y - 0.16) / 0.84, 0.0, 1.0), 1.35);
      float mainGust = sin(uTime * 1.25 - uv.x * 4.8) * 0.0085 + sin(uTime * 0.55 - uv.x * 2.2) * 0.0045;
      float leafFlutter = sin(uTime * 3.2 + uv.x * 22.0 + uv.y * 14.0) * 0.0018 * smoothstep(0.38, 0.92, uv.y);
      uv.x += (mainGust + leafFlutter) * swayH;
      uv.y += cos(uTime * 1.4 - uv.x * 5.0) * 0.0022 * swayH;
    } else if (uScene == 5 && uCustomIsVideo < 0.5) {
      // Custom static photo: ultra-subtle cinematic slow breathing motion
      vec2 centered = uv - 0.5;
      float zoom = 0.975 - 0.014 * sin(uTime * 0.22);
      uv = centered * zoom + 0.5 + vec2(sin(uTime * 0.18) * 0.006, cos(uTime * 0.15) * 0.004);
    }
    return uv;
  }

  void main() {
    // 1. Exact 3D Camera Ray-Plane Intersection for True Architectural Depth Parallax
    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    float denom = min(rayDir.z, -0.05);
    float tHit = (uBackdropZ - vWorldPos.z) / denom;
    vec2 hitXY = vWorldPos.xy + rayDir.xy * clamp(tHit, 0.0, 4.5);
    vec2 rawBgUv = (hitXY - uBackdropCenter) / uBackdropSize + 0.5;
    vec2 bgUv = animateVistaUv(rawBgUv);

    vec3 color;

    if (uRainStrength > 0.01) {
      vec4 r1 = rainDropLayer(vUv, uTime * 0.95, vec2(11.0, 3.6), 1.0);
      vec4 r2 = rainDropLayer(vUv + vec2(0.39, 0.17), uTime * 0.70, vec2(18.0, 5.8), 7.0);

      vec2 mUv = vUv * vec2(104.0, 46.0);
      vec2 mId = floor(mUv);
      vec2 mGv = fract(mUv) - 0.5;
      vec2 mRnd = hash22(mId + 53.0);
      vec2 mPos = mGv - (mRnd - 0.5) * 0.54;
      float mDrop = smoothstep(0.20, 0.04, length(mPos)) * step(0.58, mRnd.x);

      vec2 refrOffset = (r1.xy * 0.038 + r2.xy * 0.025 + mPos * mDrop * 0.008) * uRainStrength;
      float clearTrack = clamp(max(r1.w, r2.w * 0.85), 0.0, 1.0);
      float dropMask = clamp(r1.z + r2.z * 0.72 + mDrop * 0.28, 0.0, 1.0);

      vec3 sharpRefracted = sampleVista(bgUv - refrOffset);
      vec3 mistedGlass = sampleMistedVista(bgUv - refrOffset * 0.35, 0.0052 * uRainStrength);
      float mistFactor = (1.0 - clearTrack * 0.85) * 0.66 * uRainStrength;
      color = mix(sharpRefracted, mistedGlass, mistFactor);

      vec3 nrm = normalize(vec3((r1.xy + r2.xy * 0.7) * 1.4, 0.55));
      float rimTop = pow(clamp(dot(nrm, normalize(vec3(0.25, 0.88, 0.38))), 0.0, 1.0), 5.0);
      float rimBot = pow(clamp(dot(nrm, normalize(vec3(-0.22, -0.82, 0.45))), 0.0, 1.0), 6.0);
      color *= 1.0 - dropMask * 0.09 * uRainStrength;
      color += (sharpRefracted * 0.55 + vec3(0.22, 0.32, 0.48)) * rimTop * dropMask * 0.42 * uRainStrength;
      color += (sharpRefracted * 0.85 + vec3(0.45, 0.25, 0.10)) * rimBot * dropMask * 0.36 * uRainStrength;
    } else {
      color = sampleVista(bgUv);
    }

    // 2. Real-Time Dynamic Living Atmospheric FX Layered Seamlessly Over Real Photography!
    if (uScene == 0) {
      // Tokyo Rain: rolling wet night clouds + flowing wet street traffic streaks + pulsing Tokyo Tower beacon
      color *= 0.94;
      float cloudDrift = fbm(vec2(rawBgUv.x * 4.5 - uTime * 0.055, rawBgUv.y * 3.8 + uTime * 0.012));
      float skyZone = smoothstep(0.50, 0.92, rawBgUv.y);
      color += vec3(0.05, 0.075, 0.12) * (cloudDrift - 0.35) * skyZone;
      color += vec3(0.28, 0.44, 0.85) * uLightning * skyZone * (0.45 + 0.55 * cloudDrift);

      // Flowing car headlights & brake lights streaming along wet boulevard (x=0.25..0.38, y=0.05..0.44)
      float roadMask = smoothstep(0.10, 0.0, abs(rawBgUv.x - (0.315 - (rawBgUv.y - 0.18) * 0.16))) * smoothstep(0.45, 0.08, rawBgUv.y);
      float carHead = pow(max(0.0, sin(rawBgUv.y * 55.0 + uTime * 3.8 + rawBgUv.x * 12.0)), 14.0);
      float carTail = pow(max(0.0, sin(rawBgUv.y * 48.0 - uTime * 3.2 - rawBgUv.x * 9.0)), 14.0);
      color += (vec3(1.2, 0.78, 0.36) * carHead + vec3(1.15, 0.18, 0.14) * carTail) * roadMask * 0.42;

      // Subtle living pulse on Tokyo Tower aviation beacon (x=0.733, y=0.79)
      float beaconD = length((rawBgUv - vec2(0.733, 0.795)) * vec2(1.8, 1.0));
      color += vec3(1.9, 0.25, 0.12) * exp(-beaconD * 58.0) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 3.4), 2.0));

      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color += color * smoothstep(0.68, 1.0, luma) * 0.44;
    } else if (uScene == 1) {
      // Malibu Sunset: dancing molten-gold sun glitter on rolling waves + drifting twilight clouds + gliding coastal birds
      color *= 0.93;
      float waterBand = smoothstep(0.37, 0.24, rawBgUv.y);
      float sparkleNoise = fbm(vec2(rawBgUv.x * 26.0 - uTime * 0.35, rawBgUv.y * 54.0 + uTime * 0.75));
      float sunCorridor = exp(-pow((rawBgUv.x - 0.64) * 5.8, 2.0));
      float glint = smoothstep(0.58, 0.84, sparkleNoise) * waterBand * sunCorridor;
      color += vec3(1.45, 0.82, 0.32) * glint * 0.58;

      // Living drifting backlit golden mist across upper clouds
      float cFlow = fbm(vec2(rawBgUv.x * 3.6 - uTime * 0.068, rawBgUv.y * 4.5 + uTime * 0.015));
      color += vec3(0.22, 0.10, 0.04) * (cFlow - 0.42) * smoothstep(0.38, 0.88, rawBgUv.y);

      // Two graceful silhouetted seabirds gliding slowly across the sunset sky
      for (int i = 0; i < 2; i++) {
        float fi = float(i);
        float bx = fract(uTime * (0.028 + fi * 0.008) + fi * 0.43);
        float by = 0.62 + fi * 0.09 + sin(uTime * 0.65 + fi * 2.1) * 0.025;
        vec2 bp = (rawBgUv - vec2(bx, by)) * vec2(1.8, 1.0);
        float flap = sin(uTime * (5.2 + fi * 1.1) + fi) * 0.0045;
        float wingY = abs(bp.x) * 0.38 + flap * smoothstep(0.0, 0.015, abs(bp.x));
        float bird = smoothstep(0.0022, 0.0005, abs(bp.y - wingY)) * step(abs(bp.x), 0.016);
        color = mix(color, vec3(0.06, 0.03, 0.03), bird * 0.65);
      }

      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color += vec3(0.9, 0.52, 0.18) * smoothstep(0.86, 1.0, luma) * 0.46;
    } else if (uScene == 2) {
      // Nordic Cabin: live flowing undulating Aurora Borealis curtains + twinkling stars above snowy peaks!
      color *= 0.94;
      float skyMask = smoothstep(0.40, 0.62, rawBgUv.y);
      float waveA = sin(rawBgUv.x * 4.6 + uTime * 0.48) * 0.08 + cos(rawBgUv.x * 9.0 - uTime * 0.32) * 0.032;
      float waveB = sin(rawBgUv.x * 6.2 - uTime * 0.38 + 2.1) * 0.07;
      float dyA = rawBgUv.y - (0.68 + waveA);
      float dyB = rawBgUv.y - (0.76 + waveB);
      float ribbonA = exp(-abs(dyA) * (dyA > 0.0 ? 8.0 : 20.0));
      float ribbonB = exp(-abs(dyB) * (dyB > 0.0 ? 9.0 : 18.0));
      float rayTex = 0.45 + 0.55 * fbm(vec2(rawBgUv.x * 16.0 + uTime * 0.35, rawBgUv.y * 4.5 - uTime * 0.18));
      vec3 aurA = mix(vec3(0.06, 0.85, 0.46), vec3(0.14, 0.48, 0.88), smoothstep(-0.02, 0.16, dyA));
      vec3 aurB = mix(vec3(0.12, 0.72, 0.68), vec3(0.45, 0.18, 0.82), smoothstep(-0.02, 0.16, dyB));
      color += (aurA * ribbonA + aurB * ribbonB * 0.62) * rayTex * skyMask * 0.36;

      // Subtle living star scintillation on bright sky pixels
      float starLuma = dot(color, vec3(0.33));
      float tw = 0.85 + 0.30 * sin(uTime * 4.2 + rawBgUv.x * 180.0 + rawBgUv.y * 120.0);
      color *= mix(1.0, tw, skyMask * smoothstep(0.38, 0.72, starLuma) * 0.55);
    } else if (uScene == 3) {
      // Kyoto Courtyard: drifting warm sunlit dappled light waves sweeping gently across bamboo grove
      float sunWave = fbm(vec2(rawBgUv.x * 3.8 - uTime * 0.18, rawBgUv.y * 3.0 - uTime * 0.08));
      float dapple = smoothstep(0.42, 0.78, sunWave);
      color *= 0.86 + dapple * 0.18;
      color += vec3(0.12, 0.10, 0.04) * dapple * smoothstep(0.25, 0.92, rawBgUv.y) * 0.45;
    } else if (uScene == 4) {
      // Cyber Vinyl Bar: rising illuminated street steam/fog plumes + sweeping sky searchlights + neon pulse
      color *= 0.92;
      float canyonMask = smoothstep(0.22, 0.0, abs(rawBgUv.x - 0.50));
      float steam = fbm(vec2(rawBgUv.x * 7.5 + sin(uTime * 0.3) * 0.4, rawBgUv.y * 5.2 - uTime * 0.24));
      vec3 steamCol = mix(vec3(0.08, 0.58, 0.78), vec3(0.82, 0.14, 0.68), smoothstep(0.35, 0.65, rawBgUv.x + sin(uTime * 0.4) * 0.12));
      color += steamCol * smoothstep(0.44, 0.82, steam) * canyonMask * smoothstep(0.88, 0.12, rawBgUv.y) * 0.24;

      float beam = exp(-abs((rawBgUv.x - 0.48) - (rawBgUv.y - 0.18) * (0.48 * sin(uTime * 0.45))) * 24.0);
      color += vec3(0.18, 0.72, 1.05) * beam * smoothstep(0.25, 0.92, rawBgUv.y) * 0.16;

      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color += color * smoothstep(0.60, 0.95, luma) * (0.40 + uAudioEnergy * 0.34);
    } else {
      // Custom User Background (Live Video or High-Res Photo): crisp faithful exposure!
      color *= 0.96;
    }

    // 3. Subtle Architectural Window Glass Reflection & Recessed Wall Depth Vignette
    float diagGlass = smoothstep(0.36, 0.0, abs((vUv.x * 0.85 - vUv.y * 0.65) - 0.12)) * 0.022;
    color += vec3(0.75, 0.82, 0.92) * diagGlass;

    float edgeX = smoothstep(0.0, 0.075, vUv.x) * smoothstep(1.0, 0.925, vUv.x);
    float edgeY = smoothstep(0.0, 0.085, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
    color *= mix(0.68, 1.0, edgeX * edgeY);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export class WindowDiorama {
  public readonly root = new THREE.Group();

  private textures = new Map<RoomAmbianceMode, THREE.Texture>();
  private fallbackTex: THREE.DataTexture;
  private customVideoEl: HTMLVideoElement | null = null;
  private customTexture: THREE.Texture | null = null;
  private customTintHex = '#d4a373';
  private customRainOverlay = false;

  private glassUniforms: {
    uTex: { value: THREE.Texture };
    uPrevTex: { value: THREE.Texture };
    uBlend: { value: number };
    uTime: { value: number };
    uScene: { value: number };
    uRainStrength: { value: number };
    uLightning: { value: number };
    uAudioEnergy: { value: number };
    uCustomIsVideo: { value: number };
    uBackdropZ: { value: number };
    uBackdropCenter: { value: THREE.Vector2 };
    uBackdropSize: { value: THREE.Vector2 };
  };

  private outerRainLines: THREE.LineSegments;
  private outerRainSpeeds: Float32Array;
  private snowPointsNear: THREE.Points;
  private snowVelNear: Float32Array;
  private snowPointsFar: THREE.Points;
  private snowVelFar: Float32Array;
  private gardenMotes: THREE.Points;
  private gardenMotesVel: Float32Array;
  private sunbeamsGroup = new THREE.Group();
  private neonSignGroup = new THREE.Group();
  private neonLight: THREE.PointLight;
  private fireplaceLight: THREE.PointLight;
  private windowKeyLight: THREE.PointLight;
  private curtainMat: THREE.MeshStandardMaterial;

  private mode: RoomAmbianceMode = 'malibu-sunset';
  private blendStartMs = 0;
  private nextLightningAt = 6.5;
  private lightningIntensity = 0;

  constructor(woodMat: THREE.Material, darkSteelMat: THREE.Material, brassMat: THREE.Material) {
    this.root.name = 'panoramic-window-diorama';

    this.fallbackTex = new THREE.DataTexture(new Uint8Array([14, 16, 22, 255]), 1, 1);
    this.fallbackTex.colorSpace = THREE.SRGBColorSpace;
    this.fallbackTex.needsUpdate = true;

    const loader = new THREE.TextureLoader();
    const baseUrl =
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
    (Object.keys(BUILTIN_IMAGE_FILES) as Array<Exclude<RoomAmbianceMode, 'custom'>>).forEach((sceneId) => {
      const url = `${baseUrl}${BUILTIN_IMAGE_FILES[sceneId]}`;
      const tex = loader.load(url, (loaded) => {
        loaded.needsUpdate = true;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 8;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      this.textures.set(sceneId, tex);
    });

    // Architectural Recessed Black-Steel Mullioned Window & Deep Interior Reveal Box
    const frameW = 7.44;
    const frameH = 3.16;
    const frameY = 4.12;
    const frameZ = -1.36;

    const sill = new THREE.Mesh(new RoundedBoxGeometry(frameW + 0.36, 0.08, 0.36, 2, 0.01), woodMat);
    sill.position.set(0, 2.54, frameZ + 0.08);
    sill.receiveShadow = true;
    this.root.add(sill);

    const headerBeam = new THREE.Mesh(new RoundedBoxGeometry(frameW + 0.36, 0.14, 0.36, 2, 0.01), darkSteelMat);
    headerBeam.position.set(0, frameY + frameH / 2 + 0.04, frameZ + 0.06);
    this.root.add(headerBeam);

    // Deep architectural wall reveal jambs (0.26m deep dark lining around the window opening for realistic orbit depth!)
    const revealMat = new THREE.MeshStandardMaterial({ color: '#1b1714', roughness: 0.85, metalness: 0.05 });
    const sideRevealGeo = new THREE.BoxGeometry(0.04, frameH + 0.06, 0.26);
    for (const sx of [-frameW / 2 - 0.01, frameW / 2 + 0.01]) {
      const rev = new THREE.Mesh(sideRevealGeo, revealMat);
      rev.position.set(sx, frameY, frameZ + 0.06);
      this.root.add(rev);
    }

    // Outer jambs + 2 wide-set slender black-steel architectural mullions framing cleanly outside the 3 hero albums
    const mullionGeo = new RoundedBoxGeometry(0.048, frameH + 0.06, 0.15, 2, 0.008);
    for (const mx of [-frameW / 2, -2.44, 2.44, frameW / 2]) {
      const m = new THREE.Mesh(mullionGeo, darkSteelMat);
      m.position.set(mx, frameY, frameZ);
      m.castShadow = true;
      this.root.add(m);
    }

    const transom = new THREE.Mesh(new THREE.BoxGeometry(frameW, 0.03, 0.09), darkSteelMat);
    transom.position.set(0, 5.24, frameZ);
    this.root.add(transom);

    // Unified Ray-Projected Living Window Glass Mesh
    const initTex = this.textures.get(this.mode) ?? this.fallbackTex;
    this.glassUniforms = {
      uTex: { value: initTex },
      uPrevTex: { value: initTex },
      uBlend: { value: 1.0 },
      uTime: { value: 0 },
      uScene: { value: SCENE_MODE_INDEX[this.mode] },
      uRainStrength: { value: 0 },
      uLightning: { value: 0 },
      uAudioEnergy: { value: 0 },
      uCustomIsVideo: { value: 0 },
      uBackdropZ: { value: -2.55 },
      uBackdropCenter: { value: new THREE.Vector2(0, 4.18) },
      uBackdropSize: { value: new THREE.Vector2(9.2, 5.18) },
    };

    const windowMat = new THREE.ShaderMaterial({
      uniforms: this.glassUniforms,
      vertexShader: WINDOW_GLASS_VERTEX_SHADER,
      fragmentShader: WINDOW_GLASS_FRAGMENT_SHADER,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(frameW - 0.04, frameH - 0.02), windowMat);
    glassPane.position.set(0, frameY, frameZ - 0.04);
    this.root.add(glassPane);

    // Sculpted Pleated Woven Linen Side Curtains + Brass Curtain Rod
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, frameW + 1.15, 16), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 5.56, frameZ + 0.18);
    this.root.add(rod);
    for (const fx of [-(frameW / 2 + 0.58), frameW / 2 + 0.58]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 14), brassMat);
      finial.position.set(fx, 5.56, frameZ + 0.18);
      this.root.add(finial);
    }

    this.curtainMat = new THREE.MeshStandardMaterial({
      color: '#a39585',
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const cGeo = new THREE.PlaneGeometry(0.92, 4.95, 22, 8);
      const pos = cGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const fold = Math.sin(px * 20.0) * 0.06 + Math.cos(py * 1.4) * 0.015;
        pos.setZ(i, fold);
      }
      cGeo.computeVertexNormals();
      const curtain = new THREE.Mesh(cGeo, this.curtainMat);
      curtain.position.set(side * (frameW / 2 + 0.1), 3.06, frameZ + 0.17);
      curtain.castShadow = true;
      curtain.receiveShadow = true;
      this.root.add(curtain);
    }

    // 1. Dual-Depth Wind-Blown Rain Streaks (Tokyo Rain + Custom Rain Overlay)
    const rainCount = 190;
    const rainPos = new Float32Array(rainCount * 2 * 3);
    const rainSpeeds = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 7.2;
      const y = 2.6 + Math.random() * 3.0;
      const z = frameZ - 0.012 - (i % 2) * 0.016;
      const len = 0.14 + Math.random() * 0.22;
      rainPos[i * 6] = x;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.042;
      rainPos[i * 6 + 4] = y - len;
      rainPos[i * 6 + 5] = z;
      rainSpeeds[i] = 5.4 + Math.random() * 3.8;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.outerRainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: '#b8d0f2', transparent: true, opacity: 0.22, depthWrite: false })
    );
    this.outerRainLines.visible = false;
    this.outerRainSpeeds = rainSpeeds;
    this.root.add(this.outerRainLines);

    // 2. Dual-Depth Soft-Focus Wind-Blown Snowfall (Nordic Snow Cabin)
    const snowTex = this.createSoftCircleTexture('#eef6ff');
    const buildSnowLayer = (count: number, size: number, opacity: number, zPos: number, minSpeed: number) => {
      const pos = new Float32Array(count * 3);
      const vel = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 7.2;
        pos[i * 3 + 1] = 2.6 + Math.random() * 3.0;
        pos[i * 3 + 2] = zPos;
        vel[i * 2] = minSpeed + Math.random() * 0.45;
        vel[i * 2 + 1] = Math.random() * Math.PI * 2;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ map: snowTex, size, transparent: true, opacity, depthWrite: false })
      );
      pts.visible = false;
      this.root.add(pts);
      return { pts, vel };
    };
    const snowNear = buildSnowLayer(110, 0.082, 0.72, frameZ - 0.012, 0.55);
    const snowFar = buildSnowLayer(160, 0.044, 0.58, frameZ - 0.024, 0.28);
    this.snowPointsNear = snowNear.pts;
    this.snowVelNear = snowNear.vel;
    this.snowPointsFar = snowFar.pts;
    this.snowVelFar = snowFar.vel;

    // 3. Sunlit Floating Garden Leaves / Golden Dust Motes (Kyoto Courtyard & Malibu Sunset)
    const moteTex = this.createSoftCircleTexture('#fff4c8');
    const moteCount = 64;
    const mPos = new Float32Array(moteCount * 3);
    const mVel = new Float32Array(moteCount * 2);
    for (let i = 0; i < moteCount; i++) {
      mPos[i * 3] = (Math.random() - 0.5) * 7.1;
      mPos[i * 3 + 1] = 2.6 + Math.random() * 3.0;
      mPos[i * 3 + 2] = frameZ - 0.015;
      mVel[i * 2] = 0.14 + Math.random() * 0.24;
      mVel[i * 2 + 1] = Math.random() * Math.PI * 2;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    this.gardenMotes = new THREE.Points(
      mGeo,
      new THREE.PointsMaterial({
        map: moteTex,
        size: 0.052,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.gardenMotesVel = mVel;
    this.root.add(this.gardenMotes);

    // 4. Ultra-Subtle Golden Volumetric Sunbeams
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffba66',
      transparent: true,
      opacity: 0.024,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const bx of [-2.1, -0.25, 1.6]) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 5.0), beamMat);
      shaft.position.set(bx, 2.75, 0.15);
      shaft.rotation.set(0.36, 0.08, -0.25);
      this.sunbeamsGroup.add(shaft);
    }
    this.root.add(this.sunbeamsGroup);

    // 5. Refined Architectural Neon Edge Accents for Cyber Vinyl Bar
    const magentaNeon = new THREE.MeshStandardMaterial({
      color: '#f5d0fe',
      emissive: '#e879f9',
      emissiveIntensity: 2.6,
      roughness: 0.2,
    });
    const cyanNeon = new THREE.MeshStandardMaterial({
      color: '#cffafe',
      emissive: '#22d3ee',
      emissiveIntensity: 2.4,
      roughness: 0.2,
    });
    const topNeonBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 5.2, 14), magentaNeon);
    topNeonBar.rotation.z = Math.PI / 2;
    topNeonBar.position.set(0, 5.42, frameZ + 0.1);
    this.neonSignGroup.add(topNeonBar);

    for (const sx of [-3.66, 3.66]) {
      const sideNeon = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 2.5, 12), cyanNeon);
      sideNeon.position.set(sx, 3.98, frameZ + 0.1);
      this.neonSignGroup.add(sideNeon);
    }
    this.neonLight = new THREE.PointLight('#e879f9', 1.8, 9.2, 1.25);
    this.neonLight.position.set(0, 4.9, -0.4);
    this.neonSignGroup.add(this.neonLight);
    this.neonSignGroup.visible = false;
    this.root.add(this.neonSignGroup);

    // 6. Dynamic Fireplace Flicker Light (Nordic Cabin) + Window Spill Light
    this.fireplaceLight = new THREE.PointLight('#ff641c', 0, 9.5, 1.35);
    this.fireplaceLight.position.set(-4.1, 1.25, 1.4);
    this.root.add(this.fireplaceLight);

    this.windowKeyLight = new THREE.PointLight('#ffaa58', 1.15, 8.2, 1.35);
    this.windowKeyLight.position.set(0, 4.2, -0.72);
    this.root.add(this.windowKeyLight);

    this.setMode(this.mode);
  }

  private createSoftCircleTexture(hex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 28);
    g.addColorStop(0, hex);
    g.addColorStop(0.45, 'rgba(235, 245, 255, 0.52)');
    g.addColorStop(1, 'rgba(235, 245, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private disposeCustomMedia(): void {
    if (this.customVideoEl) {
      this.customVideoEl.pause();
      this.customVideoEl.removeAttribute('src');
      this.customVideoEl.load();
      this.customVideoEl = null;
    }
    if (this.customTexture) {
      this.customTexture.dispose();
      this.customTexture = null;
    }
    this.textures.delete('custom');
  }

  /**
   * Loads a user-imported Image (.jpg/.png/.webp/.gif) OR Live Looping Video (.mp4/.webm/.mov)
   * directly onto the 3D panoramic window with ray-parallax & optional refractive rain overlay!
   */
  public setCustomBackground(bg: CustomWindowBackground | null): void {
    this.disposeCustomMedia();

    if (!bg) {
      this.glassUniforms.uCustomIsVideo.value = 0;
      if (this.mode === 'custom') {
        this.setMode('malibu-sunset');
      }
      return;
    }

    this.customTintHex = bg.tintHex || '#d4a373';
    this.customRainOverlay = Boolean(bg.rainOverlay);

    if (bg.mediaType === 'video') {
      const video = document.createElement('video');
      video.src = bg.url;
      video.crossOrigin = 'anonymous';
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      void video.play().catch(() => {
        // Autoplay fallback retries on next user gesture
      });
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      vTex.wrapS = THREE.ClampToEdgeWrapping;
      vTex.wrapT = THREE.ClampToEdgeWrapping;
      this.customVideoEl = video;
      this.customTexture = vTex;
      this.textures.set('custom', vTex);
      this.glassUniforms.uCustomIsVideo.value = 1.0;
    } else {
      const loader = new THREE.TextureLoader();
      const tex = loader.load(bg.url, (loaded) => {
        loaded.needsUpdate = true;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 8;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      this.customTexture = tex;
      this.textures.set('custom', tex);
      this.glassUniforms.uCustomIsVideo.value = 0.0;
    }

    if (this.mode === 'custom') {
      this.setMode('custom');
    }
  }

  public setCustomRainOverlay(enabled: boolean): void {
    this.customRainOverlay = enabled;
    if (this.mode === 'custom') {
      this.glassUniforms.uRainStrength.value = enabled ? 1.0 : 0.0;
      this.outerRainLines.visible = enabled;
    }
  }

  public setCustomTint(tintHex: string): void {
    this.customTintHex = tintHex || '#d4a373';
    if (this.mode === 'custom') {
      const tint = new THREE.Color(this.customTintHex);
      this.windowKeyLight.color.copy(tint);
      this.curtainMat.color.copy(tint).lerp(new THREE.Color('#6a6258'), 0.45);
    }
  }

  public setMode(mode: RoomAmbianceMode): void {
    const prevTex = this.glassUniforms.uTex.value;
    const nextTex = this.textures.get(mode) ?? this.textures.get('malibu-sunset') ?? this.fallbackTex;
    this.mode = mode;

    if (prevTex !== nextTex) {
      this.glassUniforms.uPrevTex.value = prevTex;
      this.glassUniforms.uTex.value = nextTex;
      this.glassUniforms.uBlend.value = 0.0;
      this.blendStartMs = performance.now();
    }

    // Ensure custom video plays when active and pauses when hidden to save CPU/GPU!
    if (this.customVideoEl) {
      if (mode === 'custom') {
        void this.customVideoEl.play().catch(() => {});
      } else {
        this.customVideoEl.pause();
      }
    }

    this.glassUniforms.uScene.value = SCENE_MODE_INDEX[mode];
    const rainAmt =
      mode === 'tokyo-rain'
        ? 1.0
        : mode === 'neon-bar'
          ? 0.42
          : mode === 'custom' && this.customRainOverlay
            ? 1.0
            : 0.0;
    this.glassUniforms.uRainStrength.value = rainAmt;
    this.outerRainLines.visible = mode === 'tokyo-rain' || (mode === 'custom' && this.customRainOverlay);
    this.snowPointsNear.visible = mode === 'nordic-cabin';
    this.snowPointsFar.visible = mode === 'nordic-cabin';
    this.gardenMotes.visible = mode === 'kyoto-sunny' || mode === 'malibu-sunset';
    this.sunbeamsGroup.visible = mode === 'malibu-sunset' || mode === 'kyoto-sunny';
    this.neonSignGroup.visible = mode === 'neon-bar';

    if (mode === 'tokyo-rain') {
      this.windowKeyLight.color.set('#5589e8');
      this.windowKeyLight.intensity = 1.2;
      this.curtainMat.color.set('#384356');
      this.fireplaceLight.intensity = 0;
    } else if (mode === 'malibu-sunset') {
      this.windowKeyLight.color.set('#ff9e52');
      this.windowKeyLight.intensity = 1.3;
      this.curtainMat.color.set('#9e8772');
      this.fireplaceLight.intensity = 0;
    } else if (mode === 'nordic-cabin') {
      this.windowKeyLight.color.set('#6ca2ea');
      this.windowKeyLight.intensity = 1.1;
      this.curtainMat.color.set('#687488');
      this.fireplaceLight.intensity = 2.35;
    } else if (mode === 'kyoto-sunny') {
      this.windowKeyLight.color.set('#fff2d6');
      this.windowKeyLight.intensity = 1.4;
      this.curtainMat.color.set('#bfb7a8');
      this.fireplaceLight.intensity = 0;
    } else if (mode === 'neon-bar') {
      this.windowKeyLight.color.set('#d946ef');
      this.windowKeyLight.intensity = 1.3;
      this.curtainMat.color.set('#30233c');
      this.fireplaceLight.intensity = 0;
    } else {
      // Custom User Background: harmonize spill light & curtains dynamically to the user's photo/video tint!
      const tint = new THREE.Color(this.customTintHex);
      this.windowKeyLight.color.copy(tint);
      this.windowKeyLight.intensity = 1.25;
      this.curtainMat.color.copy(tint).lerp(new THREE.Color('#6a6258'), 0.45);
      this.fireplaceLight.intensity = 0;
    }
  }

  public update(dt: number, audioEnergy: number): void {
    this.glassUniforms.uTime.value += dt;
    this.glassUniforms.uAudioEnergy.value = audioEnergy;
    if (this.glassUniforms.uBlend.value < 1.0) {
      const elapsed = performance.now() - this.blendStartMs;
      this.glassUniforms.uBlend.value = Math.min(1.0, Math.max(0, elapsed / 260));
    }

    const t = this.glassUniforms.uTime.value;

    if (this.outerRainLines.visible) {
      const posAttr = this.outerRainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.outerRainSpeeds.length; i++) {
        const dy = this.outerRainSpeeds[i] * dt;
        const dx = dy * 0.16;
        let x0 = posAttr.getX(i * 2) - dx;
        let y0 = posAttr.getY(i * 2) - dy;
        let x1 = posAttr.getX(i * 2 + 1) - dx;
        let y1 = posAttr.getY(i * 2 + 1) - dy;
        if (y0 < 2.55) {
          const len = Math.max(0.14, y0 - y1);
          x0 = (Math.random() - 0.5) * 7.2;
          y0 = 5.65 + Math.random() * 0.35;
          x1 = x0 - 0.042;
          y1 = y0 - len;
        }
        posAttr.setXYZ(i * 2, x0, y0, posAttr.getZ(i * 2));
        posAttr.setXYZ(i * 2 + 1, x1, y1, posAttr.getZ(i * 2 + 1));
      }
      posAttr.needsUpdate = true;
    }

    if (this.mode === 'tokyo-rain') {
      if (t >= this.nextLightningAt) {
        this.lightningIntensity = 0.82;
        this.nextLightningAt = t + 8.5 + Math.random() * 9.5;
      }
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 2.4);
      this.glassUniforms.uLightning.value = this.lightningIntensity;
    } else {
      this.glassUniforms.uLightning.value = 0;
    }

    if (this.mode === 'nordic-cabin') {
      const stepSnow = (pts: THREE.Points, vel: Float32Array, windX: number) => {
        const posAttr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < vel.length / 2; i++) {
          const fall = vel[i * 2] * dt;
          const phase = vel[i * 2 + 1];
          let x = posAttr.getX(i) + (windX + Math.sin(t * 0.9 + phase) * 0.22) * dt;
          let y = posAttr.getY(i) - fall;
          if (y < 2.56 || x > 3.7 || x < -3.7) {
            y = 5.65 + Math.random() * 0.3;
            x = (Math.random() - 0.5) * 7.2;
          }
          posAttr.setXYZ(i, x, y, posAttr.getZ(i));
        }
        posAttr.needsUpdate = true;
      };
      stepSnow(this.snowPointsNear, this.snowVelNear, 0.24);
      stepSnow(this.snowPointsFar, this.snowVelFar, 0.14);

      const flicker =
        2.1 + Math.sin(t * 9.3) * 0.34 + Math.sin(t * 17.7) * 0.18 + Math.cos(t * 4.2) * 0.24;
      this.fireplaceLight.intensity = flicker;
    }

    if (this.gardenMotes.visible) {
      const posAttr = this.gardenMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.gardenMotesVel.length / 2; i++) {
        const speed = this.gardenMotesVel[i * 2];
        const phase = this.gardenMotesVel[i * 2 + 1];
        let x = posAttr.getX(i) + (0.18 + Math.sin(t * 0.7 + phase) * 0.12) * dt;
        let y = posAttr.getY(i) + Math.sin(t * 1.1 + phase) * speed * 0.45 * dt - 0.04 * dt;
        if (x > 3.65 || y < 2.58) {
          x = -3.6 + Math.random() * 1.5;
          y = 2.8 + Math.random() * 2.6;
        }
        posAttr.setXYZ(i, x, y, posAttr.getZ(i));
      }
      posAttr.needsUpdate = true;
    }

    if (this.mode === 'neon-bar') {
      this.neonLight.intensity = 1.65 + audioEnergy * 1.25;
    }
  }
}
