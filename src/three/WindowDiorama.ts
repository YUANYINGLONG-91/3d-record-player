import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CustomWindowBackground, RoomAmbianceMode } from '../types/album';
import type { CustomMediaFeed } from './dreamworlds/DreamworldTypes';

const SCENE_MODE_INDEX: Record<RoomAmbianceMode, number> = {
  'tokyo-rain': 0,
  'malibu-sunset': 1,
  'nordic-cabin': 2,
  'kyoto-sunny': 3,
  'neon-bar': 4,
  custom: 5,
};

type BuiltinSceneId = Exclude<RoomAmbianceMode, 'custom'>;

const BUILTIN_POSTER_FILES: Record<BuiltinSceneId, string> = {
  'tokyo-rain': 'scenes/tokyo-rain.jpg',
  'malibu-sunset': 'scenes/malibu-sunset.jpg',
  'nordic-cabin': 'scenes/nordic-cabin.jpg',
  'kyoto-sunny': 'scenes/kyoto-sunny.jpg',
  'neon-bar': 'scenes/neon-bar.jpg',
};

const BUILTIN_VIDEO_FILES: Record<BuiltinSceneId, string> = {
  'tokyo-rain': 'scenes/tokyo-rain.mp4',
  'malibu-sunset': 'scenes/malibu-sunset.mp4',
  'nordic-cabin': 'scenes/nordic-cabin.mp4',
  'kyoto-sunny': 'scenes/kyoto-sunny.mp4',
  'neon-bar': 'scenes/neon-bar.mp4',
};

/**
 * Dual-Deck Seamless Crossfade Video Looper (Native 1.0x Speed):
 * Uses two synchronized muted HTML5 <video> elements (A & B) playing at native 1.0x speed.
 * 1.0s before the active deck hits the end of the clip, the standby deck starts smoothly from 0.0s
 * and the window shader crossfades A -> B -> A seamlessly with ZERO jump cut!
 */
class SeamlessVideoDeck {
  private url: string;
  private videoA: HTMLVideoElement;
  private videoB: HTMLVideoElement;
  public readonly texA: THREE.VideoTexture;
  public readonly texB: THREE.VideoTexture;

  private activeSlot: 'A' | 'B' = 'A';
  private crossfadeDurationSec = 1.0;
  private running = false;
  private ready = false;
  private disposed = false;
  private lastPlayAttemptMs = 0;

  public blendB = 0; // 0 = show texA, 1 = show texB

  constructor(url: string) {
    this.url = url;
    this.videoA = this.createVideoElement(url);
    this.videoB = this.createVideoElement(url);

    this.texA = this.createVideoTexture(this.videoA);
    this.texB = this.createVideoTexture(this.videoB);

    const markReady = () => {
      if (this.disposed) return;
      if (this.videoA.readyState >= 2 || this.videoB.readyState >= 2) {
        this.ready = true;
      }
      if (this.running) {
        const active = this.activeSlot === 'A' ? this.videoA : this.videoB;
        if (active.paused && !active.ended) {
          active.playbackRate = 1.0;
          void active.play().catch(() => {});
        }
      }
    };
    for (const v of [this.videoA, this.videoB]) {
      v.addEventListener('loadeddata', markReady);
      v.addEventListener('canplay', markReady);
      v.addEventListener('playing', markReady);
    }
  }

  private createVideoElement(url: string): HTMLVideoElement {
    const v = document.createElement('video');
    v.src = url;
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.loop = false;
    v.playbackRate = 1.0;
    v.defaultPlaybackRate = 1.0;
    return v;
  }

  private createVideoTexture(video: HTMLVideoElement): THREE.VideoTexture {
    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  public isReady(): boolean {
    const active = this.activeSlot === 'A' ? this.videoA : this.videoB;
    return this.ready && (active.readyState >= 2 || this.videoA.readyState >= 2 || this.videoB.readyState >= 2);
  }

  public getCurrentTime(): number {
    const active = this.activeSlot === 'A' ? this.videoA : this.videoB;
    return Number.isFinite(active.currentTime) ? active.currentTime : 0;
  }

  public play(): void {
    if (this.disposed) return;
    this.running = true;
    const primary = this.activeSlot === 'A' ? this.videoA : this.videoB;
    primary.playbackRate = 1.0;
    this.lastPlayAttemptMs = performance.now();
    void primary.play().catch(() => {
      // Retried cleanly on user gesture or throttled update if autoplay was initially blocked
    });
  }

  public pause(): void {
    this.running = false;
    this.videoA.pause();
    this.videoB.pause();
  }

  public update(): void {
    if (!this.running || this.disposed) return;

    const active = this.activeSlot === 'A' ? this.videoA : this.videoB;
    const standby = this.activeSlot === 'A' ? this.videoB : this.videoA;

    if (active.readyState >= 2) {
      this.ready = true;
    }

    if (active.paused && !active.ended) {
      const now = performance.now();
      if (now - this.lastPlayAttemptMs > 600) {
        this.lastPlayAttemptMs = now;
        active.playbackRate = 1.0;
        void active.play().catch(() => {});
      }
    }

    const dur = active.duration;
    if (!Number.isFinite(dur) || dur <= 0.6) {
      this.blendB = this.activeSlot === 'A' ? 0 : 1;
      return;
    }

    const fadeWin = Math.min(this.crossfadeDurationSec, dur * 0.25);
    const remaining = dur - active.currentTime;

    if (remaining <= fadeWin) {
      // Launch standby deck from 0.0s to crossfade seamlessly into next cycle
      if (standby.paused) {
        try {
          standby.currentTime = 0;
        } catch {
          // ignore seek race
        }
        standby.playbackRate = 1.0;
        void standby.play().catch(() => {});
      }

      const progress = Math.max(0, Math.min(1, 1 - remaining / fadeWin));
      const smooth = progress * progress * (3 - 2 * progress);
      this.blendB = this.activeSlot === 'A' ? smooth : 1 - smooth;

      if (remaining <= 0.08 || active.ended) {
        active.pause();
        try {
          active.currentTime = 0;
        } catch {
          // ignore
        }
        this.activeSlot = this.activeSlot === 'A' ? 'B' : 'A';
        this.blendB = this.activeSlot === 'A' ? 0 : 1;
      }
    } else {
      if (!standby.paused) {
        standby.pause();
        try {
          standby.currentTime = 0;
        } catch {
          // ignore
        }
      }
      this.blendB = this.activeSlot === 'A' ? 0 : 1;
    }
  }

  public getUrl(): string {
    return this.url;
  }

  public dispose(): void {
    this.disposed = true;
    this.pause();
    for (const v of [this.videoA, this.videoB]) {
      v.removeAttribute('src');
      v.load();
    }
    this.texA.dispose();
    this.texB.dispose();
  }
}

/**
 * Ray-Projected Live Video Panoramic Window & Physical Rain-on-Glass Refraction Shader:
 * - Intersects the 3D camera view ray with a recessed virtual plane behind the mullions for true 3D parallax.
 * - Seamlessly crossfades A/B video decks (`uDeckBlend`) for zero-jump eternal slow-motion looping!
 * - Zero fake cartoon wave/aurora overlays on real videos — displays the authentic live video at full clarity,
 *   paired with subtle physical glass reflection & optional optical refracting raindrop beads on glass!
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
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uDeckBlend;
  uniform float uIsVideo;
  uniform sampler2D uPrevTex;
  uniform float uPrevIsVideo;
  uniform float uSceneBlend;
  uniform float uTime;
  uniform int uScene;
  uniform float uRainStrength;
  uniform float uAudioEnergy;
  uniform float uBackdropZ;
  uniform vec2 uBackdropCenter;
  uniform vec2 uBackdropSize;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Realistic gravity-driven sliding raindrop beads on cold window glass (only active in rain modes)
  vec4 rainDropLayer(vec2 uv, float t, vec2 grid, float seed) {
    vec2 aspect = vec2(2.35, 1.0);
    vec2 st = uv * grid * aspect;
    float colId = floor(st.x);
    vec2 colRnd = hash22(vec2(colId, seed));

    float fallRate = 0.16 + colRnd.x * 0.16;
    st.y += t * fallRate + colRnd.y * 11.7;

    vec2 id = floor(st);
    vec2 gv = fract(st) - 0.5;
    vec2 rnd = hash22(id + seed * 17.3);

    float dt = t * (0.48 + rnd.y * 0.44) + rnd.x * 6.2831;
    float wiggle = (rnd.x - 0.5) * 0.56 + sin(dt * 1.4 + sin(dt * 0.7)) * 0.12;
    float y = -sin(dt + sin(dt + sin(dt) * 0.48)) * 0.42;

    vec2 dPos = (gv - vec2(wiggle, y)) / aspect;
    dPos.y *= 0.80;
    float r = 0.025 + rnd.y * 0.016;
    float dist = length(dPos);
    float drop = smoothstep(r, r * 0.18, dist);

    vec2 tPos = (gv - vec2(wiggle, 0.0)) / aspect;
    tPos.y = (fract(tPos.y * 11.0 + rnd.x * 3.0) - 0.5) / 11.0;
    float aboveDrop = smoothstep(-0.01, 0.035, gv.y - y) * smoothstep(0.49, y, gv.y);
    float trailBead = smoothstep(0.012, 0.003, length(tPos)) * aboveDrop * (0.55 + 0.45 * rnd.y);

    float trailClear = smoothstep(r * 0.95, r * 0.15, abs(gv.x - wiggle) / aspect.x) * aboveDrop;
    vec2 grad = (dPos * drop * 26.0) + (tPos * trailBead * 14.0);
    return vec4(grad, clamp(drop + trailBead * 0.78, 0.0, 1.0), clamp(drop + trailClear * 0.86, 0.0, 1.0));
  }

  vec3 toLinearIfVideo(vec3 c, float isVid) {
    return isVid > 0.5 ? pow(max(c, vec3(0.0)), vec3(2.2)) : c;
  }

  vec3 sampleCurrentDeck(vec2 uv) {
    vec2 clamped = clamp(uv, vec2(0.004), vec2(0.996));
    vec3 a = toLinearIfVideo(texture2D(uTexA, clamped).rgb, uIsVideo);
    vec3 current = uDeckBlend > 0.001
      ? mix(a, toLinearIfVideo(texture2D(uTexB, clamped).rgb, uIsVideo), uDeckBlend)
      : a;
    if (uSceneBlend < 0.999) {
      vec3 prev = toLinearIfVideo(texture2D(uPrevTex, clamped).rgb, uPrevIsVideo);
      return mix(prev, current, uSceneBlend);
    }
    return current;
  }

  vec3 sampleMistedDeck(vec2 uv, float radius) {
    vec3 acc = sampleCurrentDeck(uv) * 0.24;
    acc += sampleCurrentDeck(uv + vec2( radius,  0.0)) * 0.12;
    acc += sampleCurrentDeck(uv + vec2(-radius,  0.0)) * 0.12;
    acc += sampleCurrentDeck(uv + vec2( 0.0,  radius * 1.45)) * 0.12;
    acc += sampleCurrentDeck(uv + vec2( 0.0, -radius * 1.45)) * 0.12;
    acc += sampleCurrentDeck(uv + vec2( radius * 0.72,  radius * 1.05)) * 0.07;
    acc += sampleCurrentDeck(uv + vec2(-radius * 0.72,  radius * 1.05)) * 0.07;
    acc += sampleCurrentDeck(uv + vec2( radius * 0.72, -radius * 1.05)) * 0.07;
    acc += sampleCurrentDeck(uv + vec2(-radius * 0.72, -radius * 1.05)) * 0.07;
    return acc;
  }

  void main() {
    // Exact 3D Camera Ray-Plane Intersection for authentic architectural parallax!
    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    float denom = min(rayDir.z, -0.05);
    float tHit = (uBackdropZ - vWorldPos.z) / denom;
    vec2 hitXY = vWorldPos.xy + rayDir.xy * clamp(tHit, 0.0, 4.5);
    vec2 bgUv = (hitXY - uBackdropCenter) / uBackdropSize + 0.5;

    vec3 color;

    if (uRainStrength > 0.01) {
      vec4 r1 = rainDropLayer(vUv, uTime * 0.75, vec2(11.0, 3.6), 1.0);
      vec4 r2 = rainDropLayer(vUv + vec2(0.39, 0.17), uTime * 0.56, vec2(18.0, 5.8), 7.0);

      vec2 mUv = vUv * vec2(104.0, 46.0);
      vec2 mId = floor(mUv);
      vec2 mGv = fract(mUv) - 0.5;
      vec2 mRnd = hash22(mId + 53.0);
      vec2 mPos = mGv - (mRnd - 0.5) * 0.54;
      float mDrop = smoothstep(0.18, 0.04, length(mPos)) * step(0.62, mRnd.x);

      vec2 refrOffset = (r1.xy * 0.032 + r2.xy * 0.022 + mPos * mDrop * 0.007) * uRainStrength;
      float clearTrack = clamp(max(r1.w, r2.w * 0.85), 0.0, 1.0);
      float dropMask = clamp(r1.z + r2.z * 0.7 + mDrop * 0.22, 0.0, 1.0);

      vec3 sharpRefracted = sampleCurrentDeck(bgUv - refrOffset);
      vec3 mistedGlass = sampleMistedDeck(bgUv - refrOffset * 0.3, 0.0038 * uRainStrength);
      float mistFactor = (1.0 - clearTrack * 0.86) * 0.42 * uRainStrength;
      color = mix(sharpRefracted, mistedGlass, mistFactor);

      vec3 nrm = normalize(vec3((r1.xy + r2.xy * 0.7) * 1.35, 0.55));
      float rimTop = pow(clamp(dot(nrm, normalize(vec3(0.25, 0.88, 0.38))), 0.0, 1.0), 5.0);
      float rimBot = pow(clamp(dot(nrm, normalize(vec3(-0.22, -0.82, 0.45))), 0.0, 1.0), 6.0);
      color *= 1.0 - dropMask * 0.07 * uRainStrength;
      color += (sharpRefracted * 0.5 + vec3(0.2, 0.3, 0.46)) * rimTop * dropMask * 0.36 * uRainStrength;
      color += (sharpRefracted * 0.8 + vec3(0.42, 0.24, 0.1)) * rimBot * dropMask * 0.32 * uRainStrength;
    } else {
      color = sampleCurrentDeck(bgUv);
    }

    // Calibrated optical HDR lift ONLY on true bright lights (sun, Tokyo Tower, neon signs)
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    if (uScene == 0) {
      color *= 0.96;
      color += color * smoothstep(0.72, 1.0, luma) * 0.34;
    } else if (uScene == 1) {
      color *= 0.94;
      color += vec3(0.85, 0.48, 0.16) * smoothstep(0.86, 1.0, luma) * 0.38;
    } else if (uScene == 2) {
      color *= 0.96;
      color += color * smoothstep(0.72, 1.0, luma) * 0.22;
    } else if (uScene == 3) {
      color *= 0.92;
    } else if (uScene == 4) {
      color *= 0.95;
      color += color * smoothstep(0.65, 0.96, luma) * (0.34 + uAudioEnergy * 0.26);
    } else {
      color *= 0.96;
    }

    // Subtle architectural glass sheen & recessed window frame shadow vignette
    float diagGlass = smoothstep(0.36, 0.0, abs((vUv.x * 0.85 - vUv.y * 0.65) - 0.12)) * 0.02;
    color += vec3(0.75, 0.82, 0.92) * diagGlass;

    float edgeX = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
    float edgeY = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.91, vUv.y);
    color *= mix(0.72, 1.0, edgeX * edgeY);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export class WindowDiorama {
  public readonly root = new THREE.Group();

  private posterTextures = new Map<BuiltinSceneId, THREE.Texture>();
  private videoDecks = new Map<BuiltinSceneId, SeamlessVideoDeck>();
  private fallbackTex: THREE.DataTexture;

  private customDeck: SeamlessVideoDeck | null = null;
  private customImageTex: THREE.Texture | null = null;
  private customTintHex = '#d4a373';
  private customRainOverlay = false;

  private baseUrl: string;

  private glassUniforms: {
    uTexA: { value: THREE.Texture };
    uTexB: { value: THREE.Texture };
    uDeckBlend: { value: number };
    uIsVideo: { value: number };
    uPrevTex: { value: THREE.Texture };
    uPrevIsVideo: { value: number };
    uSceneBlend: { value: number };
    uTime: { value: number };
    uScene: { value: number };
    uRainStrength: { value: number };
    uAudioEnergy: { value: number };
    uBackdropZ: { value: number };
    uBackdropCenter: { value: THREE.Vector2 };
    uBackdropSize: { value: THREE.Vector2 };
  };

  private sunbeamsGroup = new THREE.Group();
  private neonSignGroup = new THREE.Group();
  private neonLight: THREE.PointLight;
  private fireplaceLight: THREE.PointLight;
  private windowKeyLight: THREE.PointLight;
  private curtainMat: THREE.MeshStandardMaterial;

  private mode: RoomAmbianceMode = 'malibu-sunset';
  private blendStartMs = 0;

  constructor(woodMat: THREE.Material, darkSteelMat: THREE.Material, brassMat: THREE.Material) {
    this.root.name = 'panoramic-window-diorama';
    this.baseUrl =
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';

    this.fallbackTex = new THREE.DataTexture(new Uint8Array([14, 16, 22, 255]), 1, 1);
    this.fallbackTex.colorSpace = THREE.SRGBColorSpace;
    this.fallbackTex.needsUpdate = true;

    // Preload lightweight matching poster JPGs for 0ms instant first frame while MP4 buffers!
    const loader = new THREE.TextureLoader();
    (Object.keys(BUILTIN_POSTER_FILES) as BuiltinSceneId[]).forEach((sceneId) => {
      const url = `${this.baseUrl}${BUILTIN_POSTER_FILES[sceneId]}`;
      const tex = loader.load(url, (loaded) => {
        loaded.needsUpdate = true;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 8;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      this.posterTextures.set(sceneId, tex);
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

    const revealMat = new THREE.MeshStandardMaterial({ color: '#1b1714', roughness: 0.85, metalness: 0.05 });
    const sideRevealGeo = new THREE.BoxGeometry(0.04, frameH + 0.06, 0.26);
    for (const sx of [-frameW / 2 - 0.01, frameW / 2 + 0.01]) {
      const rev = new THREE.Mesh(sideRevealGeo, revealMat);
      rev.position.set(sx, frameY, frameZ + 0.06);
      this.root.add(rev);
    }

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

    const initPoster = this.posterTextures.get('malibu-sunset') ?? this.fallbackTex;
    this.glassUniforms = {
      uTexA: { value: initPoster },
      uTexB: { value: initPoster },
      uDeckBlend: { value: 0 },
      uIsVideo: { value: 0 },
      uPrevTex: { value: initPoster },
      uPrevIsVideo: { value: 0 },
      uSceneBlend: { value: 1.0 },
      uTime: { value: 0 },
      uScene: { value: SCENE_MODE_INDEX[this.mode] },
      uRainStrength: { value: 0 },
      uAudioEnergy: { value: 0 },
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

    // Subtle Golden Volumetric Sunbeams (Malibu Sunset / Kyoto Courtyard)
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffba66',
      transparent: true,
      opacity: 0.022,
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

    // Refined Architectural Neon Edge Accents for Cyber Vinyl Bar
    const magentaNeon = new THREE.MeshStandardMaterial({
      color: '#f5d0fe',
      emissive: '#e879f9',
      emissiveIntensity: 2.5,
      roughness: 0.2,
    });
    const cyanNeon = new THREE.MeshStandardMaterial({
      color: '#cffafe',
      emissive: '#22d3ee',
      emissiveIntensity: 2.3,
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

    // Dynamic Fireplace Flicker Light (Nordic Cabin) + Window Spill Light
    this.fireplaceLight = new THREE.PointLight('#ff641c', 0, 9.5, 1.35);
    this.fireplaceLight.position.set(-4.1, 1.25, 1.4);
    this.root.add(this.fireplaceLight);

    this.windowKeyLight = new THREE.PointLight('#ffaa58', 1.15, 8.2, 1.35);
    this.windowKeyLight.position.set(0, 4.2, -0.72);
    this.root.add(this.windowKeyLight);

    this.setMode(this.mode);
  }

  private getOrCreateBuiltinDeck(sceneId: BuiltinSceneId): SeamlessVideoDeck {
    let deck = this.videoDecks.get(sceneId);
    if (!deck) {
      const url = `${this.baseUrl}${BUILTIN_VIDEO_FILES[sceneId]}`;
      deck = new SeamlessVideoDeck(url);
      this.videoDecks.set(sceneId, deck);
    }
    return deck;
  }

  private disposeCustomMedia(): void {
    if (this.customDeck) {
      this.customDeck.dispose();
      this.customDeck = null;
    }
    if (this.customImageTex) {
      this.customImageTex.dispose();
      this.customImageTex = null;
    }
  }

  public setCustomBackground(bg: CustomWindowBackground | null): void {
    this.disposeCustomMedia();

    if (!bg) {
      if (this.mode === 'custom') {
        this.setMode('malibu-sunset');
      }
      return;
    }

    this.customTintHex = bg.tintHex || '#d4a373';
    this.customRainOverlay = Boolean(bg.rainOverlay);

    if (bg.mediaType === 'video') {
      this.customDeck = new SeamlessVideoDeck(bg.url);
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
      this.customImageTex = tex;
    }

    if (this.mode === 'custom') {
      this.setMode('custom');
    }
  }

  public setCustomRainOverlay(enabled: boolean): void {
    this.customRainOverlay = enabled;
    if (this.mode === 'custom') {
      this.glassUniforms.uRainStrength.value = enabled ? 0.82 : 0.0;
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
    const prevVisibleTex = this.glassUniforms.uTexA.value;
    const prevWasVideo = this.glassUniforms.uIsVideo.value;
    this.mode = mode;

    // Pause inactive decks to keep GPU/CPU decoding feather-light!
    for (const [id, deck] of this.videoDecks.entries()) {
      if (id !== mode) deck.pause();
    }
    if (mode !== 'custom' && this.customDeck) {
      this.customDeck.pause();
    }

    if (mode === 'custom') {
      if (this.customDeck) {
        this.customDeck.play();
        if (this.customDeck.isReady()) {
          this.glassUniforms.uTexA.value = this.customDeck.texA;
          this.glassUniforms.uTexB.value = this.customDeck.texB;
          this.glassUniforms.uDeckBlend.value = this.customDeck.blendB;
          this.glassUniforms.uIsVideo.value = 1.0;
        }
      } else if (this.customImageTex) {
        this.glassUniforms.uTexA.value = this.customImageTex;
        this.glassUniforms.uTexB.value = this.customImageTex;
        this.glassUniforms.uDeckBlend.value = 0;
        this.glassUniforms.uIsVideo.value = 0.0;
      }
    } else {
      // Lazily start the real .mp4 video deck for the chosen scene; display matching poster while first frame buffers
      const deck = this.getOrCreateBuiltinDeck(mode);
      deck.play();
      if (deck.isReady()) {
        this.glassUniforms.uTexA.value = deck.texA;
        this.glassUniforms.uTexB.value = deck.texB;
        this.glassUniforms.uDeckBlend.value = deck.blendB;
        this.glassUniforms.uIsVideo.value = 1.0;
      } else {
        const poster = this.posterTextures.get(mode) ?? this.fallbackTex;
        this.glassUniforms.uTexA.value = poster;
        this.glassUniforms.uTexB.value = poster;
        this.glassUniforms.uDeckBlend.value = 0;
        this.glassUniforms.uIsVideo.value = 0.0;
      }
    }

    if (prevVisibleTex !== this.glassUniforms.uTexA.value) {
      this.glassUniforms.uPrevTex.value = prevVisibleTex;
      this.glassUniforms.uPrevIsVideo.value = prevWasVideo;
      this.glassUniforms.uSceneBlend.value = 0.0;
      this.blendStartMs = performance.now();
    }

    this.glassUniforms.uScene.value = SCENE_MODE_INDEX[mode];

    // Subtle real refracting raindrop beads on wet glass in Tokyo Rain / damp Neon Bar / Custom Rain FX
    const rainAmt =
      mode === 'tokyo-rain'
        ? 0.58
        : mode === 'neon-bar'
          ? 0.34
          : mode === 'custom' && this.customRainOverlay
            ? 0.82
            : 0.0;
    this.glassUniforms.uRainStrength.value = rainAmt;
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
      const tint = new THREE.Color(this.customTintHex);
      this.windowKeyLight.color.copy(tint);
      this.windowKeyLight.intensity = 1.25;
      this.curtainMat.color.copy(tint).lerp(new THREE.Color('#6a6258'), 0.45);
      this.fireplaceLight.intensity = 0;
    }
  }

  public getActiveVideoDebug(): {
    mode: RoomAmbianceMode;
    isVideoReady: boolean;
    playbackRate: number;
    currentTime: number;
    deckBlend: number;
  } {
    const activeDeck =
      this.mode === 'custom' ? this.customDeck : this.videoDecks.get(this.mode) ?? null;
    return {
      mode: this.mode,
      isVideoReady: Boolean(activeDeck?.isReady()),
      playbackRate: 1.0,
      currentTime: Number((activeDeck?.getCurrentTime() ?? 0).toFixed(2)),
      deckBlend: Number((activeDeck?.blendB ?? 0).toFixed(3)),
    };
  }

  public resumeActiveVideo(): void {
    const activeDeck =
      this.mode === 'custom' ? this.customDeck : this.videoDecks.get(this.mode) ?? null;
    activeDeck?.play();
  }

  public pauseActiveVideo(): void {
    for (const deck of this.videoDecks.values()) deck.pause();
    this.customDeck?.pause();
  }

  public setStageSuspended(suspended: boolean, keepCustomVideoAlive = false): void {
    if (suspended) {
      if (keepCustomVideoAlive && this.mode === 'custom') {
        for (const deck of this.videoDecks.values()) deck.pause();
        this.customDeck?.play();
      } else {
        this.pauseActiveVideo();
      }
      this.root.visible = false;
    } else {
      if (!this.root.visible) {
        this.root.visible = true;
        this.resumeActiveVideo();
      }
    }
  }

  public getCustomMediaFeed(): CustomMediaFeed {
    return {
      texA: this.glassUniforms.uTexA.value,
      texB: this.glassUniforms.uTexB.value,
      deckBlend: this.glassUniforms.uDeckBlend.value,
      isVideo: this.glassUniforms.uIsVideo.value > 0.5,
      tintHex: this.customTintHex,
      rainOverlay: this.customRainOverlay,
    };
  }

  public updateCustomDeckOnly(): void {
    if (this.mode !== 'custom' || !this.customDeck) return;
    this.customDeck.update();
    if (this.customDeck.isReady()) {
      if (this.glassUniforms.uTexA.value !== this.customDeck.texA) {
        this.glassUniforms.uTexA.value = this.customDeck.texA;
        this.glassUniforms.uTexB.value = this.customDeck.texB;
      }
      this.glassUniforms.uIsVideo.value = 1.0;
      this.glassUniforms.uDeckBlend.value = this.customDeck.blendB;
    }
  }

  public update(dt: number, audioEnergy: number): void {
    this.glassUniforms.uTime.value += dt;
    this.glassUniforms.uAudioEnergy.value = audioEnergy;

    if (this.glassUniforms.uSceneBlend.value < 1.0) {
      const elapsed = performance.now() - this.blendStartMs;
      this.glassUniforms.uSceneBlend.value = Math.min(1.0, Math.max(0, elapsed / 260));
    }

    // Drive active Dual-Deck Seamless Video Looper!
    const activeDeck =
      this.mode === 'custom' ? this.customDeck : this.videoDecks.get(this.mode) ?? null;
    if (activeDeck) {
      activeDeck.update();
      if (activeDeck.isReady()) {
        if (this.glassUniforms.uTexA.value !== activeDeck.texA) {
          this.glassUniforms.uTexA.value = activeDeck.texA;
          this.glassUniforms.uTexB.value = activeDeck.texB;
        }
        this.glassUniforms.uIsVideo.value = 1.0;
        this.glassUniforms.uDeckBlend.value = activeDeck.blendB;
      }
    }

    const t = this.glassUniforms.uTime.value;
    if (this.mode === 'nordic-cabin') {
      const flicker =
        2.1 + Math.sin(t * 9.3) * 0.34 + Math.sin(t * 17.7) * 0.18 + Math.cos(t * 4.2) * 0.24;
      this.fireplaceLight.intensity = flicker;
    }

    if (this.mode === 'neon-bar') {
      this.neonLight.intensity = 1.65 + audioEnergy * 1.25;
    }
  }
}
