import * as THREE from 'three';
import {
  DREAMWORLD_MOODS,
  type DreamworldMood,
  type DreamworldUpdateContext,
  type IDreamworldScene,
} from './DreamworldTypes';
import {
  createBambooCulmTextures,
  createBambooLeafSprayTexture,
  createMistCloudTexture,
  createMossyGraniteTextures,
  createSeededRandom,
  createSoftGlowSpriteTexture,
  disposeSubtree,
  smoothstep01,
} from './DreamworldUtils';

const KYOTO_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const KYOTO_SKY_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uBlend <= 0.002) discard;
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.15, 1.0);
    float az = atan(dir.x, -dir.z);

    // Serene Arashiyama dawn-mist emerald dreamcore palette
    vec3 deepForest = vec3(0.055, 0.125, 0.085);
    vec3 jadeMist = vec3(0.115, 0.235, 0.165);
    vec3 sunlitCanopy = vec3(0.32, 0.49, 0.34);
    vec3 paleCeladonSky = vec3(0.68, 0.83, 0.72);

    vec3 col = mix(deepForest, jadeMist, smoothstep(-0.05, 0.22, h));
    col = mix(col, sunlitCanopy, smoothstep(0.16, 0.52, h));
    col = mix(col, paleCeladonSky, smoothstep(0.42, 0.92, h));

    // Soft filtered golden sun glow peeking through upper-right bamboo canopy
    vec3 sunDir = normalize(vec3(0.38, 0.58, -0.72));
    float sunDot = max(0.0, dot(dir, sunDir));
    float sunHalo = pow(sunDot, 5.0) * 0.46 + pow(sunDot, 22.0) * 0.55;
    col += vec3(1.0, 0.91, 0.66) * sunHalo * (0.85 + uAudioEnergy * 0.18);

    // Painterly distant misty bamboo silhouette layers wrapped 360° around the grove
    float stalkWave1 = sin(az * 64.0 + sin(az * 13.0) * 1.4) * 0.5 + 0.5;
    float stalkWave2 = sin(az * 108.0 + 1.9 + sin(az * 23.0)) * 0.5 + 0.5;
    float canopyNoise = fbm(vec2(az * 4.5 + uTime * 0.015, h * 5.2));
    float distStalkMask = smoothstep(0.68, 0.88, stalkWave1) * smoothstep(0.62, 0.05, h) * 0.24;
    distStalkMask += smoothstep(0.74, 0.92, stalkWave2) * smoothstep(0.45, 0.02, h) * 0.16;
    col = mix(col, deepForest * 0.65, distStalkMask);

    // Drifting ethereal dreamcore mist veil near horizon
    float mist = fbm(vec2(az * 2.8 - uTime * 0.028, h * 6.5 + 1.2));
    float horizonBand = exp(-pow((h - 0.07) / 0.16, 2.0));
    col += vec3(0.42, 0.64, 0.48) * horizonBand * (0.22 + mist * 0.26);
    col += vec3(0.92, 0.88, 0.68) * canopyNoise * smoothstep(0.28, 0.78, h) * 0.11;

    gl_FragColor = vec4(col, uBlend);
  }
`;

const MOSS_GROUND_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MOSS_GROUND_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uBlend <= 0.002) discard;

    vec2 xz = vWorldPos.xz;
    float dist = length(xz);

    // Organic Kyoto damp moss + rich dark soil + subtle gravel clearing under the Hi-Fi shelf
    float n1 = fbm(xz * 0.36);
    float n2 = fbm(xz * 1.45 + 7.3);
    float micro = noise(xz * 9.5);

    vec3 deepEarth = vec3(0.07, 0.085, 0.052);
    vec3 velvetMoss = vec3(0.14, 0.25, 0.105);
    vec3 sunlitMoss = vec3(0.28, 0.42, 0.16);
    vec3 zenSlate = vec3(0.12, 0.145, 0.115);

    vec3 base = mix(deepEarth, velvetMoss, smoothstep(0.25, 0.72, n1));
    base = mix(base, sunlitMoss, smoothstep(0.55, 0.88, n2) * 0.62);
    base *= 0.88 + micro * 0.24;

    // Subtle serene raked stone-moss court directly beneath the listening credenza (r < 4.5)
    float courtMask = smoothstep(5.4, 2.8, dist);
    float rakeRing = sin(dist * 11.0) * 0.5 + 0.5;
    base = mix(base, zenSlate * (0.9 + rakeRing * 0.12), courtMask * 0.48);

    // Living dappled sunlight ("Komorebi") gently swaying through overhead bamboo leaves
    vec2 sunUv = xz * 0.24 + vec2(sin(uTime * 0.35) * 0.12, cos(uTime * 0.28) * 0.10);
    float dapple = fbm(sunUv * 2.1 + vec2(uTime * 0.04, -uTime * 0.03));
    float sunPatches = smoothstep(0.52, 0.78, dapple) * smoothstep(32.0, 4.0, dist);

    // Simple directional + slope shading + warm stone-lantern bounce near (5.15, -3.8)
    vec3 lightDir = normalize(vec3(0.45, 0.82, -0.35));
    float ndl = max(0.25, dot(normalize(vNormalW), lightDir));
    vec3 col = base * (0.62 + ndl * 0.65);
    col += vec3(0.65, 0.72, 0.34) * sunPatches * (0.36 + uAudioEnergy * 0.08);

    // Warm golden glow cast onto the moss around the hero Japanese stone lantern
    float lanternDist = length(xz - vec2(5.15, -3.8));
    float lanternGlow = exp(-lanternDist * lanternDist * 0.14);
    col += vec3(0.95, 0.58, 0.22) * lanternGlow * 0.38;

    // Subtle soft shadow under the record credenza footprint so it sits grounded naturally
    vec2 shelfDelta = abs(xz - vec2(0.0, 0.05));
    float underShelf = smoothstep(3.3, 2.3, shelfDelta.x) * smoothstep(1.15, 0.45, shelfDelta.y);
    col *= mix(1.0, 0.52, underShelf);

    // Dreamcore low-lying radial mist fade into forest fog
    float fogFactor = smoothstep(11.0, 42.0, dist);
    col = mix(col, uFogColor, fogFactor);

    float edgeAlpha = smoothstep(44.0, 34.0, dist) * uBlend;
    gl_FragColor = vec4(col, edgeAlpha);
  }
`;

const SUNBEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SUNBEAM_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uSeed;
  uniform float uAudioEnergy;
  varying vec2 vUv;

  void main() {
    if (uBlend <= 0.002) discard;
    // Ultra-soft Gaussian beam profile across width + smooth top/bottom feather (zero hard quad edges!)
    float across = sin(vUv.x * 3.14159265);
    across = pow(max(0.0, across), 2.6);
    float vertFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
    float shimmer = 0.78 + 0.22 * sin(uTime * 0.55 + uSeed * 6.2831 + vUv.x * 4.5);
    float alpha = across * vertFade * shimmer * (0.125 + uAudioEnergy * 0.04) * uBlend;
    vec3 col = mix(vec3(0.86, 0.98, 0.76), vec3(1.0, 0.93, 0.64), vUv.y);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * High-Detail Segmented Bamboo Culm Geometry via LatheGeometry:
 * 7 sculpted internode sections with organic taper and pronounced protruding bamboo node collars.
 */
function createSegmentedBambooGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const totalH = 12.6;
  const segments = 8;
  const baseR = 0.068;

  for (let s = 0; s < segments; s++) {
    const y0 = (s / segments) * totalH;
    const y1 = ((s + 1) / segments) * totalH;
    const taper0 = 1.0 - (s / segments) * 0.42;
    const taper1 = 1.0 - ((s + 1) / segments) * 0.42;
    const r0 = baseR * taper0;
    const r1 = baseR * taper1;

    if (s === 0) {
      pts.push(new THREE.Vector2(r0 * 1.12, y0));
    }
    pts.push(new THREE.Vector2(r0 * 0.98, y0 + 0.08));
    pts.push(new THREE.Vector2((r0 + r1) * 0.485, (y0 + y1) * 0.5));
    pts.push(new THREE.Vector2(r1 * 0.99, y1 - 0.08));

    if (s < segments - 1) {
      // Sculpted dual-ridge bamboo internode ring
      pts.push(new THREE.Vector2(r1 * 1.13, y1 - 0.03));
      pts.push(new THREE.Vector2(r1 * 1.02, y1));
      pts.push(new THREE.Vector2(r1 * 1.11, y1 + 0.03));
    } else {
      pts.push(new THREE.Vector2(r1 * 0.72, y1));
    }
  }

  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D Arched Cross-Spray Bamboo Leaf Geometry:
 * Two gently curved intersecting botanical branch sprays so the canopy has authentic 3D depth from every angle.
 */
function createArchedLeafClusterGeometry(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 2; p++) {
    const g = new THREE.PlaneGeometry(1.95, 1.95, 5, 5);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      // Graceful weeping bamboo branch arch
      const droop = -0.26 * (px * px * 0.45 + Math.max(0, py) * 0.35);
      pos.setZ(i, droop);
    }
    if (p === 1) {
      g.rotateY(Math.PI * 0.46);
      g.rotateX(0.18);
    }
    g.computeVertexNormals();
    planes.push(g);
  }

  // Merge both arched planes cleanly into one BufferGeometry
  const merged = new THREE.BufferGeometry();
  const vCount = planes[0].attributes.position.count;
  const positions = new Float32Array(vCount * 2 * 3);
  const normals = new Float32Array(vCount * 2 * 3);
  const uvs = new Float32Array(vCount * 2 * 2);
  const indices: number[] = [];

  planes.forEach((g, idx) => {
    positions.set(g.attributes.position.array as Float32Array, idx * vCount * 3);
    normals.set(g.attributes.normal.array as Float32Array, idx * vCount * 3);
    uvs.set(g.attributes.uv.array as Float32Array, idx * vCount * 2);
    const ind = g.index!;
    for (let k = 0; k < ind.count; k++) {
      indices.push(ind.getX(k) + idx * vCount);
    }
    g.dispose();
  });

  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Arched Japanese Garden Fern Frond Geometry (3D tapered curved botanical blade).
 */
function createFernFrondGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.28, 0.95, 3, 8);
  g.translate(0, 0.475, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = y / 0.95;
    const widthProfile = Math.sin(t * Math.PI) * (1.0 - t * 0.25);
    pos.setX(i, x * widthProfile);
    // Graceful arching droop outward along +Z
    pos.setZ(i, Math.pow(t, 1.85) * 0.56);
    pos.setY(i, Math.sin(t * Math.PI * 0.62) * 0.72);
  }
  g.computeVertexNormals();
  return g;
}

export class KyotoBambooWorld implements IDreamworldScene {
  public readonly id = 'kyoto-sunny' as const;
  public readonly root = new THREE.Group();

  private forestRiseGroup = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private groundMat: THREE.ShaderMaterial;
  private groundMesh: THREE.Mesh;
  private bambooMat: THREE.MeshStandardMaterial;
  private leafMat: THREE.MeshStandardMaterial;
  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private windUniforms: Array<{ value: number }> = [];
  private lanternLights: THREE.PointLight[] = [];
  private lanternCoreMats: THREE.MeshStandardMaterial[] = [];
  private mistPlanes: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; speed: number; phase: number; baseOpacity: number }> = [];
  private sporePoints: THREE.Points;
  private sporeMat: THREE.PointsMaterial;
  private sporeBasePos: Float32Array;
  private totalSporeCount = 220;

  constructor() {
    this.root.name = 'dreamworld-kyoto-bamboo';
    this.root.visible = false;

    const rnd = createSeededRandom(202607);

    // 1. 360° Dreamcore Dawn-Mist Bamboo Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
      vertexShader: KYOTO_SKY_VERT,
      fragmentShader: KYOTO_SKY_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(68, 48, 32), this.skyMat);
    skyDome.renderOrder = -10;
    this.root.add(skyDome);

    // 2. Sculpted Undulating Mossy Zen Garden Ground (strictly flat y=0 beneath shelf r < 4.9!)
    const groundGeo = new THREE.PlaneGeometry(88, 88, 92, 92);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const gx = gPos.getX(i);
      const gz = gPos.getZ(i);
      const r = Math.hypot(gx, gz);
      const hillMask = smoothstep01((r - 5.2) / 9.5);
      const mound =
        (Math.sin(gx * 0.16 + 0.4) * Math.cos(gz * 0.15 - 0.3) * 0.62 +
          Math.sin(gx * 0.34 - gz * 0.28) * 0.26 +
          Math.max(0, (r - 14.0) * 0.045)) *
        hillMask;
      gPos.setY(i, Math.max(0, mound));
    }
    groundGeo.computeVertexNormals();

    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
        uFogColor: { value: new THREE.Color(DREAMWORLD_MOODS['kyoto-sunny'].fogColor) },
      },
      vertexShader: MOSS_GROUND_VERT,
      fragmentShader: MOSS_GROUND_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    this.groundMesh.position.y = -0.004;
    this.root.add(this.groundMesh);

    this.root.add(this.forestRiseGroup);

    // 3. Sculpted Segmented Bamboo Grove (195 high-detail instanced culms with GPU wind sway!)
    const bambooTex = createBambooCulmTextures();
    this.bambooMat = new THREE.MeshStandardMaterial({
      map: bambooTex.map,
      bumpMap: bambooTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.44,
      metalness: 0.04,
    });
    const bambooTimeU = { value: 0 };
    this.windUniforms.push(bambooTimeU);
    this.bambooMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = bambooTimeU;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>\nuniform float uWindTime;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hFrac = clamp(position.y / 12.0, 0.0, 1.2);
        #ifdef USE_INSTANCING
          vec2 seedXZ = instanceMatrix[3].xz;
        #else
          vec2 seedXZ = vec2(0.0);
        #endif
        float swayPhase = uWindTime * 0.85 + seedXZ.x * 0.27 + seedXZ.y * 0.21;
        transformed.x += sin(swayPhase) * 0.28 * hFrac * hFrac;
        transformed.z += cos(swayPhase * 0.78 + 1.3) * 0.16 * hFrac * hFrac;`
      );
    };

    const culmGeo = createSegmentedBambooGeometry();
    const culmPlacements: Array<{ x: number; y: number; z: number; sx: number; sy: number; leanX: number; leanZ: number; rotY: number; color: THREE.Color }> = [];
    const bambooPalette = [
      new THREE.Color('#86ad4c'),
      new THREE.Color('#6f963f'),
      new THREE.Color('#97ba5b'),
      new THREE.Color('#5a8036'),
      new THREE.Color('#7ca34b'),
    ];

    // Helper: sample terrain height smoothly for natural grounding
    const sampleGroundY = (x: number, z: number): number => {
      const r = Math.hypot(x, z);
      const hillMask = smoothstep01((r - 5.2) / 9.5);
      const m =
        (Math.sin(x * 0.16 + 0.4) * Math.cos(z * 0.15 - 0.3) * 0.62 +
          Math.sin(x * 0.34 - z * 0.28) * 0.26 +
          Math.max(0, (r - 14.0) * 0.045)) *
        hillMask;
      return Math.max(0, m) - 0.12;
    };

    // Hero Left & Right Cathedral Framing Groves (strict camera orbit clearing + stone lantern silhouette pocket!)
    for (let i = 0; i < 142; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = rnd();
      const x = side * (4.4 + Math.pow(tier, 1.2) * 19.5 + (rnd() - 0.5) * 1.1);
      const z = -23.0 + rnd() * 29.0;
      // Wide camera orbit clearance cone across the front hemisphere so orbiting never clips a stalk!
      if (z > 0.6 && Math.hypot(x, z - 1.2) < 12.6) continue;
      // Keep hero stone lantern pocket strictly clear for crisp sculptural silhouette!
      if (Math.hypot(x - 4.95, z + 2.95) < 2.05) continue;

      const thickness = 0.72 + rnd() * 0.56;
      const heightScale = 0.92 + rnd() * 0.58;
      culmPlacements.push({
        x,
        y: sampleGroundY(x, z),
        z,
        sx: thickness,
        sy: heightScale,
        leanX: (rnd() - 0.5) * 0.1,
        leanZ: (rnd() - 0.5) * 0.1 - side * 0.025,
        rotY: rnd() * Math.PI * 2,
        color: bambooPalette[Math.floor(rnd() * bambooPalette.length)].clone().offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.08),
      });
    }

    // Deep Misty Background Bamboo Curtain behind the floating vinyl (z = -9.5..-31)
    for (let i = 0; i < 78; i++) {
      const x = (rnd() - 0.5) * 44.0;
      const z = -9.6 - rnd() * 22.0;
      // Keep an ethereal misty clearing directly along central axis x in [-2.6, 2.6] up to z = -14.5
      if (Math.abs(x) < 2.75 && z > -15.5) continue;
      const thickness = 0.68 + rnd() * 0.55;
      const heightScale = 1.0 + rnd() * 0.65;
      culmPlacements.push({
        x,
        y: sampleGroundY(x, z),
        z,
        sx: thickness,
        sy: heightScale,
        leanX: (rnd() - 0.5) * 0.1,
        leanZ: (rnd() - 0.5) * 0.1,
        rotY: rnd() * Math.PI * 2,
        color: bambooPalette[Math.floor(rnd() * bambooPalette.length)].clone().multiplyScalar(0.84 + rnd() * 0.24),
      });
    }

    const bambooInst = new THREE.InstancedMesh(culmGeo, this.bambooMat, culmPlacements.length);
    bambooInst.castShadow = false;
    bambooInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    culmPlacements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.leanX, p.rotY, p.leanZ);
      dummy.scale.set(p.sx, p.sy, p.sx);
      dummy.updateMatrix();
      bambooInst.setMatrixAt(idx, dummy.matrix);
      bambooInst.setColorAt(idx, p.color);
    });
    bambooInst.instanceMatrix.needsUpdate = true;
    if (bambooInst.instanceColor) bambooInst.instanceColor.needsUpdate = true;
    this.forestRiseGroup.add(bambooInst);

    // 4. Layered Arched 3D Bamboo Leaf Canopies (subsurface sunlit translucency + GPU breeze flutter)
    const leafTex = createBambooLeafSprayTexture();
    this.leafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.02,
      emissive: new THREE.Color('#2c4d1c'),
      emissiveIntensity: 0.34,
    });
    const leafTimeU = { value: 0 };
    this.windUniforms.push(leafTimeU);
    this.leafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = leafTimeU;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>\nuniform float uWindTime;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 instPos = instanceMatrix[3].xyz;
        #else
          vec3 instPos = vec3(0.0);
        #endif
        float fl = uWindTime * 1.45 + instPos.x * 0.4 + instPos.z * 0.3;
        transformed.x += sin(fl + position.y * 1.6) * 0.14;
        transformed.y += cos(fl * 0.85 + position.x * 1.4) * 0.09;`
      );
    };

    const leafGeo = createArchedLeafClusterGeometry();
    const leafTransforms: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number; col: THREE.Color }> = [];
    for (const p of culmPlacements) {
      const clusterCount = Math.abs(p.x) < 12 && p.z > -16 ? 3 : 2;
      for (let c = 0; c < clusterCount; c++) {
        const ly = p.y + (5.4 + c * 2.15 + rnd() * 1.6) * p.sy;
        const ox = p.x + (rnd() - 0.5) * 1.45;
        const oz = p.z + (rnd() - 0.5) * 1.45;
        // Keep central lyrics window clear!
        if (Math.abs(ox) < 3.45 && oz > -8.5 && ly < 8.4) continue;
        leafTransforms.push({
          x: ox,
          y: ly,
          z: oz,
          rx: (rnd() - 0.5) * 0.42,
          ry: rnd() * Math.PI * 2,
          rz: (rnd() - 0.5) * 0.36,
          s: 0.92 + rnd() * 0.78,
          col: new THREE.Color('#86b84e').offsetHSL((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.12),
        });
      }
    }

    const leafInst = new THREE.InstancedMesh(leafGeo, this.leafMat, leafTransforms.length);
    leafTransforms.forEach((lt, idx) => {
      dummy.position.set(lt.x, lt.y, lt.z);
      dummy.rotation.set(lt.rx, lt.ry, lt.rz);
      dummy.scale.setScalar(lt.s);
      dummy.updateMatrix();
      leafInst.setMatrixAt(idx, dummy.matrix);
      leafInst.setColorAt(idx, lt.col);
    });
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    this.forestRiseGroup.add(leafInst);

    // 5. Hero Sculpted Mossy Japanese Stone Lanterns (Kasuga Tōrō — right foreground hero silhouette + misty left depth)
    const graniteTex = createMossyGraniteTextures();
    const graniteMat = new THREE.MeshStandardMaterial({
      map: graniteTex.map,
      bumpMap: graniteTex.bumpMap,
      bumpScale: 0.036,
      color: '#9c9e93',
      roughness: 0.92,
      metalness: 0.02,
    });
    this.buildJapaneseStoneLantern(4.95, sampleGroundY(4.95, -2.95) + 0.12, -2.95, 1.12, 0.38, graniteMat);
    this.buildJapaneseStoneLantern(-7.4, sampleGroundY(-7.4, -10.5) + 0.12, -10.5, 0.98, -0.42, graniteMat);

    // 6. Zen Basalt Stepping Stones, Mossy Garden Boulders & 3D Ferns
    this.buildZenStonesAndFerns(graniteMat, sampleGroundY, rnd);

    // 7. Volumetric Golden Tyndall Sunbeams slicing diagonally through bamboo grove
    const beamSpecs: Array<[number, number, number, number, number, number]> = [
      [-6.8, 5.4, -5.2, 2.6, 12.5, -0.34],
      [-4.2, 6.2, -9.8, 3.1, 14.0, -0.32],
      [4.8, 5.8, -5.6, 2.8, 13.0, -0.36],
      [7.4, 6.0, -8.4, 3.2, 13.8, -0.35],
      [1.2, 7.6, -14.2, 3.8, 15.0, -0.33],
      [-2.1, 7.2, -15.5, 3.5, 14.5, -0.34],
    ];
    beamSpecs.forEach(([bx, by, bz, bw, bh, rotZ], idx) => {
      const bMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uBlend: { value: 0 },
          uSeed: { value: idx * 0.23 },
          uAudioEnergy: { value: 0 },
        },
        vertexShader: SUNBEAM_VERT,
        fragmentShader: SUNBEAM_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), bMat);
      beam.position.set(bx, by, bz);
      beam.rotation.set(0.18, 0.12, rotZ);
      this.sunbeamMats.push(bMat);
      this.root.add(beam);
    });

    // 8. Low-Lying Ethereal Dreamcore Mist Ribbons drifting over the moss
    const mistTex = createMistCloudTexture();
    for (let i = 0; i < 14; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: i % 2 === 0 ? '#a8d8b6' : '#d2ecd4',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mScale = 7.5 + rnd() * 8.5;
      const mPlane = new THREE.Mesh(new THREE.PlaneGeometry(mScale, mScale * 0.42), mMat);
      const mx = (rnd() - 0.5) * 32.0;
      const mz = -4.2 - rnd() * 20.0;
      mPlane.position.set(mx, 0.9 + rnd() * 2.2, mz);
      this.mistPlanes.push({
        mesh: mPlane,
        baseX: mx,
        baseZ: mz,
        speed: 0.16 + rnd() * 0.22,
        phase: rnd() * Math.PI * 2,
        baseOpacity: 0.12 + rnd() * 0.11,
      });
      this.root.add(mPlane);
    }

    // 9. Floating Golden-Jade Forest Pollen & Firefly Spores
    const sporePos = new Float32Array(this.totalSporeCount * 3);
    this.sporeBasePos = new Float32Array(this.totalSporeCount * 3);
    for (let i = 0; i < this.totalSporeCount; i++) {
      const sx = (rnd() - 0.5) * 26.0;
      const sy = 0.55 + rnd() * 8.2;
      const sz = -17.0 + rnd() * 23.0;
      sporePos[i * 3] = sx;
      sporePos[i * 3 + 1] = sy;
      sporePos[i * 3 + 2] = sz;
      this.sporeBasePos[i * 3] = sx;
      this.sporeBasePos[i * 3 + 1] = sy;
      this.sporeBasePos[i * 3 + 2] = sz;
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    this.sporeMat = new THREE.PointsMaterial({
      map: createSoftGlowSpriteTexture(
        'rgba(255, 254, 224, 1.0)',
        'rgba(210, 245, 148, 0.62)',
        'rgba(165, 225, 120, 0.0)'
      ),
      size: 0.115,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sporePoints = new THREE.Points(sporeGeo, this.sporeMat);
    this.root.add(this.sporePoints);
  }

  private buildJapaneseStoneLantern(
    x: number,
    y: number,
    z: number,
    scale: number,
    rotY: number,
    stoneMat: THREE.Material
  ): void {
    const toro = new THREE.Group();
    toro.name = 'japanese-stone-lantern';
    toro.position.set(x, y, z);
    toro.rotation.y = rotY;
    toro.scale.setScalar(scale);

    // 1. Stepped Hexagonal Base (Kiso)
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.16, 6), stoneMat);
    base1.position.y = 0.08;
    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.12, 6), stoneMat);
    base2.position.y = 0.22;
    toro.add(base1, base2);

    // 2. Sculpted Waisted Granite Post (Sao) via LatheGeometry
    const postPts = [
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.18, 0.12),
      new THREE.Vector2(0.165, 0.45),
      new THREE.Vector2(0.20, 0.49), // Decorative central stone knot ring (Fushi)
      new THREE.Vector2(0.165, 0.53),
      new THREE.Vector2(0.175, 0.88),
      new THREE.Vector2(0.23, 0.98),
    ];
    const post = new THREE.Mesh(new THREE.LatheGeometry(postPts, 18), stoneMat);
    post.position.y = 0.26;
    toro.add(post);

    // 3. Flared Lotus Platform (Chūdai)
    const chudaiPts = [
      new THREE.Vector2(0.22, 0.0),
      new THREE.Vector2(0.34, 0.08),
      new THREE.Vector2(0.42, 0.18),
      new THREE.Vector2(0.40, 0.24),
      new THREE.Vector2(0.0, 0.24),
    ];
    const chudai = new THREE.Mesh(new THREE.LatheGeometry(chudaiPts, 6), stoneMat);
    chudai.position.y = 1.24;
    toro.add(chudai);

    // 4. Open Carved Firebox (Hibukuro) with 6 corner pillars & warm glowing lantern flame core
    const pillarGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.42, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pil = new THREE.Mesh(pillarGeo, stoneMat);
      pil.position.set(Math.cos(a) * 0.25, 1.68, Math.sin(a) * 0.25);
      toro.add(pil);
    }
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: '#ff962e',
      emissiveIntensity: 2.3,
      roughness: 0.35,
    });
    this.lanternCoreMats.push(coreMat);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.32, 12), coreMat);
    core.position.y = 1.67;
    toro.add(core);

    const flameLight = new THREE.PointLight('#ff9d3b', 0, 8.5, 1.45);
    flameLight.position.set(0, 1.68, 0);
    toro.add(flameLight);
    this.lanternLights.push(flameLight);

    // 5. Curved Upturned Hexagonal Pagoda Roof (Kasa) + Corner Scroll Eaves (Warabite)
    const roofPts = [
      new THREE.Vector2(0.66, 0.0),
      new THREE.Vector2(0.64, 0.07),
      new THREE.Vector2(0.46, 0.19),
      new THREE.Vector2(0.24, 0.34),
      new THREE.Vector2(0.11, 0.41),
      new THREE.Vector2(0.0, 0.42),
    ];
    const roof = new THREE.Mesh(new THREE.LatheGeometry(roofPts, 6), stoneMat);
    roof.position.y = 1.88;
    toro.add(roof);

    const scrollGeo = new THREE.TorusGeometry(0.048, 0.022, 8, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const sc = new THREE.Mesh(scrollGeo, stoneMat);
      sc.position.set(Math.cos(a) * 0.59, 1.96, Math.sin(a) * 0.59);
      sc.rotation.y = -a;
      toro.add(sc);
    }

    // 6. Carved Lotus-Bud Finial (Hōju)
    const finialPts = [
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.12, 0.06),
      new THREE.Vector2(0.135, 0.13),
      new THREE.Vector2(0.085, 0.24),
      new THREE.Vector2(0.015, 0.32),
      new THREE.Vector2(0.0, 0.33),
    ];
    const finial = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 14), stoneMat);
    finial.position.y = 2.28;
    toro.add(finial);

    this.forestRiseGroup.add(toro);
  }

  private buildZenStonesAndFerns(
    graniteMat: THREE.Material,
    sampleGroundY: (x: number, z: number) => number,
    rnd: () => number
  ): void {
    const dummy = new THREE.Object3D();

    // Stepping Stones winding gently from behind the shelf deep into the misty grove
    const stepCoords: Array<[number, number, number, number]> = [
      [0.35, -1.9, 0.62, 0.46],
      [-0.42, -3.1, 0.58, 0.44],
      [0.25, -4.4, 0.66, 0.48],
      [-0.55, -5.8, 0.60, 0.45],
      [0.18, -7.2, 0.64, 0.46],
      [-0.28, -8.7, 0.58, 0.42],
      [0.45, -10.3, 0.62, 0.44],
      [-4.6, 2.2, 0.56, 0.42],
      [4.5, 2.4, 0.58, 0.44],
      [3.9, -2.5, 0.52, 0.38],
    ];
    // Organically sculpted basalt stepping stones winding gracefully into the misty bamboo grove
    const stepGeo = new THREE.CylinderGeometry(0.88, 1.02, 0.14, 14, 2);
    const sPos = stepGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sx = sPos.getX(i);
      const sy = sPos.getY(i);
      const sz = sPos.getZ(i);
      const ang = Math.atan2(sz, sx);
      const rough = 0.90 + 0.13 * Math.sin(ang * 3.0 + 0.7) + 0.06 * Math.cos(ang * 5.0);
      sPos.setXYZ(i, sx * rough, sy + (sy > 0 ? Math.sin(sx * 3.1 + sz * 2.4) * 0.015 : 0), sz * rough);
    }
    stepGeo.computeVertexNormals();
    const stepInst = new THREE.InstancedMesh(stepGeo, graniteMat, stepCoords.length);
    stepCoords.forEach(([sx, sz, rx, rz], idx) => {
      const gy = sampleGroundY(sx, sz) + 0.08;
      dummy.position.set(sx, gy, sz);
      dummy.rotation.set(0, rnd() * Math.PI, 0);
      dummy.scale.set(rx, 1.0, rz);
      dummy.updateMatrix();
      stepInst.setMatrixAt(idx, dummy.matrix);
    });
    stepInst.instanceMatrix.needsUpdate = true;
    this.forestRiseGroup.add(stepInst);

    // Sculpted Damp Kyoto Basalt Boulders with Velvet-Emerald Moss Top Caps (world-up vertex shading!)
    const rockGeo = new THREE.IcosahedronGeometry(0.68, 3);
    const rPos = rockGeo.attributes.position;
    const rColors = new Float32Array(rPos.count * 3);
    for (let i = 0; i < rPos.count; i++) {
      const vx = rPos.getX(i);
      const vy = rPos.getY(i);
      const vz = rPos.getZ(i);
      const disp =
        0.84 +
        0.18 * Math.sin(vx * 3.8 + vy * 2.9) * Math.cos(vz * 3.4) +
        0.09 * Math.sin(vx * 8.1 - vz * 6.5);
      rPos.setXYZ(i, vx * disp * 1.18, vy * disp * 0.68, vz * disp);
    }
    rockGeo.computeVertexNormals();
    const rNrm = rockGeo.attributes.normal;
    const dampBasalt = new THREE.Color('#3e413b');
    const velvetMoss = new THREE.Color('#4d732f');
    for (let i = 0; i < rPos.count; i++) {
      const ny = rNrm.getY(i);
      const mossCap = smoothstep01((ny - 0.25) / 0.55);
      const c = dampBasalt.clone().lerp(velvetMoss, mossCap);
      rColors[i * 3] = c.r;
      rColors[i * 3 + 1] = c.g;
      rColors[i * 3 + 2] = c.b;
    }
    rockGeo.setAttribute('color', new THREE.BufferAttribute(rColors, 3));

    const mossyBoulderMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });

    const boulderCoords: Array<[number, number, number]> = [
      [3.95, -4.4, 0.95],
      [6.35, -3.1, 1.22],
      [5.65, -1.6, 0.82],
      [-4.6, -3.5, 1.15],
      [-6.2, -5.2, 1.35],
      [-5.1, 1.8, 0.85],
      [5.2, 2.8, 0.95],
      [-3.8, -7.8, 1.05],
      [3.4, -8.5, 1.18],
      [-7.8, -1.4, 1.5],
      [7.9, -6.2, 1.55],
      [-2.4, -11.4, 1.2],
      [2.6, -12.6, 1.3],
    ];
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      boulderCoords.push([side * (5.2 + rnd() * 11.0), -1.5 - rnd() * 16.0, 0.65 + rnd() * 1.1]);
    }

    const rockInst = new THREE.InstancedMesh(rockGeo, mossyBoulderMat, boulderCoords.length);
    boulderCoords.forEach(([bx, bz, bs], idx) => {
      const gy = sampleGroundY(bx, bz) + 0.18 * bs;
      dummy.position.set(bx, gy, bz);
      dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
      dummy.scale.set(bs * (0.9 + rnd() * 0.3), bs * (0.72 + rnd() * 0.25), bs * (0.85 + rnd() * 0.3));
      dummy.updateMatrix();
      rockInst.setMatrixAt(idx, dummy.matrix);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    this.forestRiseGroup.add(rockInst);

    // Trimmed Rounded Kyoto Moss-Garden Azalea Shrubs (玉散らし) nestled along the bamboo edges
    const shrubGeo = new THREE.IcosahedronGeometry(0.55, 2);
    const shPos = shrubGeo.attributes.position;
    for (let i = 0; i < shPos.count; i++) {
      const x = shPos.getX(i);
      const y = shPos.getY(i);
      const z = shPos.getZ(i);
      const puff = 0.92 + 0.14 * Math.sin(x * 7.5 + y * 6.2) * Math.cos(z * 6.8);
      shPos.setXYZ(i, x * puff * 1.35, y * puff * 0.78, z * puff * 1.25);
    }
    shrubGeo.computeVertexNormals();
    const shrubMat = new THREE.MeshStandardMaterial({
      color: '#345824',
      roughness: 0.88,
      metalness: 0.02,
    });
    const shrubSpecs: Array<[number, number, number]> = [
      [-6.0, -2.1, 1.15],
      [-7.4, -4.6, 1.35],
      [6.4, -4.5, 1.25],
      [7.1, -1.8, 1.05],
      [-5.2, -6.9, 1.2],
      [4.7, -7.2, 1.18],
      [-8.8, -8.5, 1.45],
      [8.6, -8.9, 1.4],
      [-4.2, -10.8, 1.1],
      [4.5, -11.2, 1.15],
    ];
    const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubSpecs.length);
    shrubSpecs.forEach(([sx, sz, sc], idx) => {
      dummy.position.set(sx, sampleGroundY(sx, sz) + 0.22 * sc, sz);
      dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(idx, dummy.matrix);
      shrubInst.setColorAt(idx, new THREE.Color('#376026').offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08));
    });
    shrubInst.instanceMatrix.needsUpdate = true;
    if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
    this.forestRiseGroup.add(shrubInst);

    // 3D Botanical Ferns clustering naturally around rocks & bamboo bases
    const fernGeo = createFernFrondGeometry();
    const fernMat = new THREE.MeshStandardMaterial({
      color: '#487a2e',
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const fernCenters: Array<[number, number]> = [
      [4.55, -3.1],
      [5.75, -4.4],
      [-4.95, -2.8],
      [-5.6, -4.5],
      [4.8, 1.8],
      [-4.9, 1.6],
      [3.6, -6.4],
      [-3.5, -6.8],
      [6.8, -5.8],
      [-6.9, -6.4],
      [2.9, -9.8],
      [-2.8, -10.2],
    ];
    const frondsPerCluster = 9;
    const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCenters.length * frondsPerCluster);
    let fIdx = 0;
    for (const [fx, fz] of fernCenters) {
      const fy = sampleGroundY(fx, fz) + 0.08;
      for (let k = 0; k < frondsPerCluster; k++) {
        const a = (k / frondsPerCluster) * Math.PI * 2 + rnd() * 0.35;
        dummy.position.set(fx + Math.cos(a) * 0.08, fy, fz + Math.sin(a) * 0.08);
        dummy.rotation.set(0.18 + rnd() * 0.25, a, 0);
        dummy.scale.setScalar(0.75 + rnd() * 0.55);
        dummy.updateMatrix();
        fernInst.setMatrixAt(fIdx, dummy.matrix);
        fernInst.setColorAt(
          fIdx,
          new THREE.Color('#4c8532').offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.1)
        );
        fIdx++;
      }
    }
    fernInst.instanceMatrix.needsUpdate = true;
    if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
    this.forestRiseGroup.add(fernInst);
  }

  public getMood(): DreamworldMood {
    return DREAMWORLD_MOODS['kyoto-sunny'];
  }

  public update(ctx: DreamworldUpdateContext): void {
    const { elapsed, blend, audioEnergy, qualityScale } = ctx;
    if (blend <= 0.002) {
      this.root.visible = false;
      for (const l of this.lanternLights) l.intensity = 0;
      return;
    }

    this.root.visible = true;
    const ease = smoothstep01(blend);
    const e = Math.max(0, Math.min(1, audioEnergy));

    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyMat.uniforms.uBlend.value = ease;
    this.skyMat.uniforms.uAudioEnergy.value = e;

    this.groundMat.uniforms.uTime.value = elapsed;
    this.groundMat.uniforms.uBlend.value = ease;
    this.groundMat.uniforms.uAudioEnergy.value = e;
    this.groundMesh.position.y = THREE.MathUtils.lerp(-0.04, -0.003, ease);

    // Organic gentle rise-in while the room dissolves
    this.forestRiseGroup.position.y = THREE.MathUtils.lerp(-0.65, 0.0, ease);
    this.forestRiseGroup.visible = ease > 0.04;

    for (const u of this.windUniforms) {
      u.value = elapsed;
    }

    for (const bm of this.sunbeamMats) {
      bm.uniforms.uTime.value = elapsed;
      bm.uniforms.uBlend.value = ease;
      bm.uniforms.uAudioEnergy.value = e;
    }

    // Subtle candle flicker inside the mossy stone lanterns
    this.lanternLights.forEach((light, i) => {
      const flicker = 1.0 + Math.sin(elapsed * 6.4 + i * 2.1) * 0.08 + Math.cos(elapsed * 11.3 + i) * 0.05;
      light.intensity = (i === 0 ? 2.35 : 1.55) * ease * flicker;
    });
    this.lanternCoreMats.forEach((mat, i) => {
      mat.emissiveIntensity = (2.15 + Math.sin(elapsed * 5.2 + i) * 0.25) * ease;
    });

    // Drift translucent mist ribbons softly across the moss
    for (const m of this.mistPlanes) {
      m.mesh.position.x = m.baseX + Math.sin(elapsed * m.speed + m.phase) * 2.4;
      (m.mesh.material as THREE.MeshBasicMaterial).opacity = m.baseOpacity * ease;
    }

    // Animate glowing pollen/firefly spores
    this.sporeMat.opacity = (0.58 + e * 0.2) * ease;
    const activeCount = Math.floor(this.totalSporeCount * Math.max(0.45, qualityScale));
    this.sporePoints.geometry.setDrawRange(0, activeCount);
    const posAttr = this.sporePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < activeCount; i++) {
      const bx = this.sporeBasePos[i * 3];
      const by = this.sporeBasePos[i * 3 + 1];
      const bz = this.sporeBasePos[i * 3 + 2];
      posAttr.setXYZ(
        i,
        bx + Math.sin(elapsed * 0.32 + i * 0.91) * 0.55,
        by + Math.cos(elapsed * 0.27 + i * 1.13) * 0.32,
        bz + Math.sin(elapsed * 0.21 + i * 0.67) * 0.42
      );
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    disposeSubtree(this.root);
  }
}
