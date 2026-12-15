import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { RoomAmbianceMode } from '../types/album';

const SCENE_MODE_INDEX: Record<RoomAmbianceMode, number> = {
  'tokyo-rain': 0,
  'malibu-sunset': 1,
  'nordic-cabin': 2,
  'kyoto-sunny': 3,
  'neon-bar': 4,
};

const SCENE_IMAGE_FILES: Record<RoomAmbianceMode, string> = {
  'tokyo-rain': 'scenes/tokyo-rain.jpg',
  'malibu-sunset': 'scenes/malibu-sunset.jpg',
  'nordic-cabin': 'scenes/nordic-cabin.jpg',
  'kyoto-sunny': 'scenes/kyoto-sunny.jpg',
  'neon-bar': 'scenes/neon-bar.jpg',
};

/**
 * Ray-Projected Photorealistic Window & Physical Rain-on-Glass Refraction Shader:
 * - Intersects the real 3D camera view ray with a virtual exterior vista plane 1.25m behind the glass
 *   for 100% genuine 3D parallax as the user orbits the room!
 * - Decodes real photographic sRGB textures cleanly into linear HDR space for ACES Filmic + Selective Bloom.
 * - In rainy scenes (Tokyo Rain / misty Cyber Bar), applies authentic physical Rain-on-Glass:
 *   softly fogged wet glass cleared by sliding gravity-driven droplets that optically REFRACT the real city
 *   lights behind them, leaving crystal-clear wiped trails and realistic micro-condensation beads!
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
  uniform float uBackdropZ;
  uniform vec2 uBackdropCenter;
  uniform vec2 uBackdropSize;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  vec3 srgbToLinear(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Computes one layer of realistic gravity-driven sliding rain droplets + wiped moisture trail
  // Returns vec4(grad.x, grad.y, dropMask, trailClearMask)
  vec4 rainDropLayer(vec2 uv, float t, vec2 grid, float seed) {
    vec2 aspect = vec2(2.35, 1.0);
    vec2 st = uv * grid * aspect;
    float colId = floor(st.x);
    vec2 colRnd = hash22(vec2(colId, seed));

    // Per-column staggered vertical drift & speed so raindrops look 100% organic
    float fallRate = 0.17 + colRnd.x * 0.18;
    st.y += t * fallRate + colRnd.y * 11.7;

    vec2 id = floor(st);
    vec2 gv = fract(st) - 0.5;
    vec2 rnd = hash22(id + seed * 17.3);

    // Stick-slip gravity slide curve
    float dt = t * (0.55 + rnd.y * 0.55) + rnd.x * 6.2831;
    float wiggle = (rnd.x - 0.5) * 0.56 + sin(dt * 1.4 + sin(dt * 0.7)) * 0.12;
    float y = -sin(dt + sin(dt + sin(dt) * 0.48)) * 0.42;

    // Tear-shaped main droplet (slightly elongated vertically by gravity)
    vec2 dPos = (gv - vec2(wiggle, y)) / aspect;
    dPos.y *= 0.82;
    float r = 0.026 + rnd.y * 0.018;
    float dist = length(dPos);
    float drop = smoothstep(r, r * 0.18, dist);

    // Fine satellite micro-beads clinging to the path above the main drop
    vec2 tPos = (gv - vec2(wiggle, 0.0)) / aspect;
    tPos.y = (fract(tPos.y * 11.0 + rnd.x * 3.0) - 0.5) / 11.0;
    float aboveDrop = smoothstep(-0.01, 0.035, gv.y - y) * smoothstep(0.49, y, gv.y);
    float trailBead = smoothstep(0.013, 0.003, length(tPos)) * aboveDrop * (0.55 + 0.45 * rnd.y);

    // Cleared condensation track wiped cleanly by the falling drop
    float trailClear = smoothstep(r * 0.95, r * 0.15, abs(gv.x - wiggle) / aspect.x) * aboveDrop;

    // Optical refraction gradient (acts like a tiny convex water lens on glass!)
    vec2 grad = (dPos * drop * 28.0) + (tPos * trailBead * 16.0);
    return vec4(grad, clamp(drop + trailBead * 0.8, 0.0, 1.0), clamp(drop + trailClear * 0.88, 0.0, 1.0));
  }

  vec3 sampleVista(vec2 uv) {
    vec2 clamped = clamp(uv, vec2(0.004), vec2(0.996));
    // Note: texture2D() already returns linear-light values in WebGL2 because tex.colorSpace = THREE.SRGBColorSpace!
    vec3 cNow = texture2D(uTex, clamped).rgb;
    if (uBlend < 0.999) {
      vec3 cPrev = texture2D(uPrevTex, clamped).rgb;
      return mix(cPrev, cNow, uBlend);
    }
    return cNow;
  }

  // Soft 9-tap circular bokeh blur simulating moisture condensation on cold rainy window glass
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

  void main() {
    // 1. Exact 3D Camera Ray-Plane Intersection for True Architectural Depth Parallax!
    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    float denom = min(rayDir.z, -0.05);
    float tHit = (uBackdropZ - vWorldPos.z) / denom;
    vec2 hitXY = vWorldPos.xy + rayDir.xy * clamp(tHit, 0.0, 4.5);
    vec2 bgUv = (hitXY - uBackdropCenter) / uBackdropSize + 0.5;

    // Gentle living atmospheric breeze sway for Kyoto bamboo & Malibu ocean shimmer
    if (uScene == 3) {
      float breeze = sin(uTime * 0.95 + bgUv.y * 5.0 + bgUv.x * 3.0) * 0.0018 * smoothstep(0.2, 0.95, bgUv.y);
      bgUv.x += breeze;
    }

    vec3 color;

    if (uRainStrength > 0.01) {
      // Two organic sliding droplet layers + fine static condensation micro-beads
      vec4 r1 = rainDropLayer(vUv, uTime * 0.92, vec2(11.0, 3.6), 1.0);
      vec4 r2 = rainDropLayer(vUv + vec2(0.39, 0.17), uTime * 0.66, vec2(18.0, 5.8), 7.0);

      // Fine static condensation micro-beads across damp glass
      vec2 mUv = vUv * vec2(104.0, 46.0);
      vec2 mId = floor(mUv);
      vec2 mGv = fract(mUv) - 0.5;
      vec2 mRnd = hash22(mId + 53.0);
      vec2 mPos = mGv - (mRnd - 0.5) * 0.54;
      float mDrop = smoothstep(0.20, 0.04, length(mPos)) * step(0.58, mRnd.x);

      vec2 refrOffset = (r1.xy * 0.036 + r2.xy * 0.024 + mPos * mDrop * 0.008) * uRainStrength;
      float clearTrack = clamp(max(r1.w, r2.w * 0.85), 0.0, 1.0);
      float dropMask = clamp(r1.z + r2.z * 0.72 + mDrop * 0.28, 0.0, 1.0);

      // Real optical refraction: sharp refracted Tokyo photography inside droplets & wiped tracks,
      // softly mist-blurred Tokyo photography on damp unwiped glass!
      vec3 sharpRefracted = sampleVista(bgUv - refrOffset);
      vec3 mistedGlass = sampleMistedVista(bgUv - refrOffset * 0.35, 0.0052 * uRainStrength);
      float mistFactor = (1.0 - clearTrack * 0.85) * 0.68 * uRainStrength;
      color = mix(sharpRefracted, mistedGlass, mistFactor);

      // Subtle authentic Fresnel rim catchlight & dark optical lens shadow on each real droplet (NOT white stickers!)
      vec3 nrm = normalize(vec3((r1.xy + r2.xy * 0.7) * 1.4, 0.55));
      float rimTop = pow(clamp(dot(nrm, normalize(vec3(0.25, 0.88, 0.38))), 0.0, 1.0), 5.0);
      float rimBot = pow(clamp(dot(nrm, normalize(vec3(-0.22, -0.82, 0.45))), 0.0, 1.0), 6.0);
      color *= 1.0 - dropMask * 0.09 * uRainStrength; // subtle physical edge absorption
      color += (sharpRefracted * 0.55 + vec3(0.22, 0.32, 0.48)) * rimTop * dropMask * 0.42 * uRainStrength;
      color += (sharpRefracted * 0.85 + vec3(0.45, 0.25, 0.10)) * rimBot * dropMask * 0.36 * uRainStrength;
    } else {
      color = sampleVista(bgUv);
    }

    // 2. Subtle Living Atmospheric Enhancements (100% faithful to the real photograph!)
    if (uScene == 0) {
      // Occasional distant soft lightning illuminating upper rainy Tokyo clouds
      color *= 0.94;
      color += vec3(0.24, 0.38, 0.72) * uLightning * smoothstep(0.42, 0.98, bgUv.y) * 0.55;
      // Subtle HDR lift on glowing Tokyo Tower & warm street lights for optical bloom
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color += color * smoothstep(0.68, 1.0, luma) * 0.45;
    } else if (uScene == 1) {
      // Gentle living golden ocean glitter modulation + optical HDR bloom on low setting sun
      color *= 0.92;
      float waterBand = smoothstep(0.40, 0.28, bgUv.y);
      float shimmer = 0.95 + 0.10 * sin(uTime * 2.2 + bgUv.x * 48.0 + bgUv.y * 90.0);
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color *= mix(1.0, shimmer, waterBand * smoothstep(0.25, 0.75, luma));
      color += vec3(0.9, 0.52, 0.18) * smoothstep(0.86, 1.0, luma) * 0.48;
    } else if (uScene == 2) {
      // Gentle breathing northern-lights shimmer across upper arctic sky
      color *= 0.94;
      float skyBand = smoothstep(0.42, 0.85, bgUv.y);
      float auroraPulse = 1.0 + 0.12 * sin(uTime * 0.65 + bgUv.x * 4.5);
      color *= mix(1.0, auroraPulse, skyBand);
    } else if (uScene == 3) {
      // Warm gentle afternoon sunlight breathing across Kyoto bamboo garden
      color *= 0.88 + 0.035 * sin(uTime * 0.7 + bgUv.x * 2.5);
    } else {
      // Subtle audio-reactive neon haze shimmer in Cyber Bar canyon
      color *= 0.92;
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color += color * smoothstep(0.62, 0.96, luma) * (0.42 + uAudioEnergy * 0.28);
    }

    // 3. Subtle Architectural Window Glass Reflection & Depth Recess Vignette
    float diagGlass = smoothstep(0.36, 0.0, abs((vUv.x * 0.85 - vUv.y * 0.65) - 0.12)) * 0.024;
    color += vec3(0.75, 0.82, 0.92) * diagGlass;

    // Gentle shadow falloff right next to the window jambs & header for real recessed architectural depth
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

  private glassUniforms: {
    uTex: { value: THREE.Texture };
    uPrevTex: { value: THREE.Texture };
    uBlend: { value: number };
    uTime: { value: number };
    uScene: { value: number };
    uRainStrength: { value: number };
    uLightning: { value: number };
    uAudioEnergy: { value: number };
    uBackdropZ: { value: number };
    uBackdropCenter: { value: THREE.Vector2 };
    uBackdropSize: { value: THREE.Vector2 };
  };

  private outerRainLines: THREE.LineSegments;
  private outerRainSpeeds: Float32Array;
  private snowPoints: THREE.Points;
  private snowVel: Float32Array;
  private sunbeamsGroup = new THREE.Group();
  private neonSignGroup = new THREE.Group();
  private neonLight: THREE.PointLight;
  private fireplaceLight: THREE.PointLight;
  private windowKeyLight: THREE.PointLight;
  private curtainMat: THREE.MeshStandardMaterial;

  private mode: RoomAmbianceMode = 'malibu-sunset';
  private blendStartMs = 0;
  private nextLightningAt = 7.0;
  private lightningIntensity = 0;

  constructor(woodMat: THREE.Material, darkSteelMat: THREE.Material, brassMat: THREE.Material) {
    this.root.name = 'panoramic-window-diorama';

    // Tiny neutral fallback texture while JPGs load (instant local load <10ms)
    this.fallbackTex = new THREE.DataTexture(new Uint8Array([14, 16, 22, 255]), 1, 1);
    this.fallbackTex.colorSpace = THREE.SRGBColorSpace;
    this.fallbackTex.needsUpdate = true;

    const loader = new THREE.TextureLoader();
    const baseUrl =
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
    (Object.keys(SCENE_IMAGE_FILES) as RoomAmbianceMode[]).forEach((sceneId) => {
      const url = `${baseUrl}${SCENE_IMAGE_FILES[sceneId]}`;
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

    // Architectural Black-Steel Mullioned Panoramic Window & Deep Walnut Sill
    const frameW = 7.44;
    const frameH = 3.16;
    const frameY = 4.12;
    const frameZ = -1.36;

    const sill = new THREE.Mesh(new RoundedBoxGeometry(frameW + 0.36, 0.08, 0.34, 2, 0.01), woodMat);
    sill.position.set(0, 2.54, frameZ + 0.06);
    sill.receiveShadow = true;
    this.root.add(sill);

    const headerBeam = new THREE.Mesh(new RoundedBoxGeometry(frameW + 0.36, 0.14, 0.34, 2, 0.01), darkSteelMat);
    headerBeam.position.set(0, frameY + frameH / 2 + 0.04, frameZ + 0.04);
    this.root.add(headerBeam);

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

    // Unified Ray-Projected Photorealistic Vista & Physical Refractive Rain-on-Glass Window Pane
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

    // Delicate Fine Rain Streaks right across window depth (subtle atmospheric depth in Tokyo Rain)
    const rainCount = 130;
    const rainPos = new Float32Array(rainCount * 2 * 3);
    const rainSpeeds = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 7.2;
      const y = 2.6 + Math.random() * 3.0;
      const z = frameZ - 0.015;
      const len = 0.14 + Math.random() * 0.18;
      rainPos[i * 6] = x;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.032;
      rainPos[i * 6 + 4] = y - len;
      rainPos[i * 6 + 5] = z;
      rainSpeeds[i] = 5.6 + Math.random() * 3.0;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.outerRainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: '#b8d0f2', transparent: true, opacity: 0.18, depthWrite: false })
    );
    this.outerRainLines.visible = false;
    this.outerRainSpeeds = rainSpeeds;
    this.root.add(this.outerRainLines);

    // Delicate Soft-Focus Drifting Snowflakes in Nordic Snow Cabin
    const snowTex = this.createSoftCircleTexture('#eef6ff');
    const snowCount = 190;
    const snowPos = new Float32Array(snowCount * 3);
    const snowVel = new Float32Array(snowCount * 2);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 7.2;
      snowPos[i * 3 + 1] = 2.6 + Math.random() * 3.0;
      snowPos[i * 3 + 2] = frameZ - 0.015;
      snowVel[i * 2] = 0.42 + Math.random() * 0.52;
      snowVel[i * 2 + 1] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    this.snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({
        map: snowTex,
        size: 0.058,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.snowPoints.visible = false;
    this.snowVel = snowVel;
    this.root.add(this.snowPoints);

    // Ultra-subtle Golden Volumetric Sunbeams (Malibu Sunset / Kyoto Courtyard)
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

    // Refined Architectural Neon Edge Accents for Cyber Vinyl Bar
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

    // Dynamic Fireplace Flicker Light (Nordic Cabin cozy warm orange hearth glow from left-front)
    this.fireplaceLight = new THREE.PointLight('#ff641c', 0, 9.5, 1.35);
    this.fireplaceLight.position.set(-4.1, 1.25, 1.4);
    this.root.add(this.fireplaceLight);

    // Window Spill Light casting matched outdoor atmospheric color onto credenza & records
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

  public setMode(mode: RoomAmbianceMode): void {
    const prevTex = this.glassUniforms.uTex.value;
    const nextTex = this.textures.get(mode) ?? this.fallbackTex;
    this.mode = mode;

    if (prevTex !== nextTex) {
      this.glassUniforms.uPrevTex.value = prevTex;
      this.glassUniforms.uTex.value = nextTex;
      this.glassUniforms.uBlend.value = 0.0;
      this.blendStartMs = performance.now();
    }

    this.glassUniforms.uScene.value = SCENE_MODE_INDEX[mode];
    this.glassUniforms.uRainStrength.value = mode === 'tokyo-rain' ? 1.0 : mode === 'neon-bar' ? 0.42 : 0.0;
    this.outerRainLines.visible = mode === 'tokyo-rain';
    this.snowPoints.visible = mode === 'nordic-cabin';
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
    } else {
      this.windowKeyLight.color.set('#d946ef');
      this.windowKeyLight.intensity = 1.3;
      this.curtainMat.color.set('#30233c');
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

    if (this.mode === 'tokyo-rain') {
      const posAttr = this.outerRainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.outerRainSpeeds.length; i++) {
        const dy = this.outerRainSpeeds[i] * dt;
        const dx = dy * 0.14;
        let x0 = posAttr.getX(i * 2) - dx;
        let y0 = posAttr.getY(i * 2) - dy;
        let x1 = posAttr.getX(i * 2 + 1) - dx;
        let y1 = posAttr.getY(i * 2 + 1) - dy;
        if (y0 < 2.55) {
          const len = Math.max(0.14, y0 - y1);
          x0 = (Math.random() - 0.5) * 7.2;
          y0 = 5.65 + Math.random() * 0.35;
          x1 = x0 - 0.032;
          y1 = y0 - len;
        }
        posAttr.setXYZ(i * 2, x0, y0, posAttr.getZ(i * 2));
        posAttr.setXYZ(i * 2 + 1, x1, y1, posAttr.getZ(i * 2 + 1));
      }
      posAttr.needsUpdate = true;

      if (t >= this.nextLightningAt) {
        this.lightningIntensity = 0.78;
        this.nextLightningAt = t + 9.0 + Math.random() * 10.0;
      }
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 2.5);
      this.glassUniforms.uLightning.value = this.lightningIntensity;
    } else {
      this.glassUniforms.uLightning.value = 0;
    }

    if (this.mode === 'nordic-cabin') {
      const posAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.snowVel.length / 2; i++) {
        const fall = this.snowVel[i * 2] * dt;
        const phase = this.snowVel[i * 2 + 1];
        let x = posAttr.getX(i) + Math.sin(t * 0.8 + phase) * 0.16 * dt;
        let y = posAttr.getY(i) - fall;
        if (y < 2.56) {
          y = 5.65 + Math.random() * 0.3;
          x = (Math.random() - 0.5) * 7.2;
        }
        posAttr.setXYZ(i, x, y, posAttr.getZ(i));
      }
      posAttr.needsUpdate = true;

      const flicker =
        2.1 + Math.sin(t * 9.3) * 0.34 + Math.sin(t * 17.7) * 0.18 + Math.cos(t * 4.2) * 0.24;
      this.fireplaceLight.intensity = flicker;
    }

    if (this.mode === 'neon-bar') {
      this.neonLight.intensity = 1.65 + audioEnergy * 1.25;
    }
  }
}
