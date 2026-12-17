import * as THREE from 'three';
import {
  DREAMWORLD_MOODS,
  type DreamworldMood,
  type DreamworldUpdateContext,
  type IDreamworldScene,
} from './DreamworldTypes';
import {
  createSeededRandom,
  createSnowPineBoughTexture,
  createSoftGlowSpriteTexture,
  disposeSubtree,
  smoothstep01,
} from './DreamworldUtils';

const AURORA_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_SKY_FRAG = /* glsl */ `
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

  // Flowing Aurora Borealis vertical silk curtain band
  float auroraCurtain(vec2 p, float t, float offset) {
    float wave = sin(p.x * 1.4 + t * 0.24 + offset) * 0.45
               + sin(p.x * 2.9 - t * 0.19 + offset * 2.1) * 0.22
               + noise(vec2(p.x * 2.0 + t * 0.12, offset)) * 0.35;
    float dist = abs(p.y - wave);
    float band = exp(-dist * 3.8);
    float rays = 0.55 + 0.45 * sin(p.x * 18.0 + t * 0.75 + noise(vec2(p.x * 5.0, t * 0.2)) * 4.0);
    return band * rays;
  }

  void main() {
    if (uBlend <= 0.002) discard;
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.1, 1.0);

    // Crisp Arctic midnight sky dome
    vec3 horizon = vec3(0.04, 0.11, 0.17);
    vec3 midSky = vec3(0.025, 0.055, 0.12);
    vec3 zenith = vec3(0.012, 0.022, 0.058);

    vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.32, h));
    col = mix(col, zenith, smoothstep(0.28, 0.9, h));

    // Crisp multi-magnitude twinkling Arctic starfield
    if (dir.y > 0.02) {
      vec2 sUv = dir.xz / (dir.y + 0.22);
      vec2 grid1 = floor(sUv * 120.0);
      vec2 gv1 = fract(sUv * 120.0) - 0.5;
      float r1 = hash(grid1);
      if (r1 > 0.986) {
        float tw = 0.65 + 0.35 * sin(uTime * (2.2 + r1 * 4.0) + r1 * 80.0);
        float star = smoothstep(0.24, 0.02, length(gv1)) * tw * smoothstep(0.02, 0.22, dir.y);
        col += mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.96, 0.86), fract(r1 * 37.0)) * star * 1.1;
      }

      // Multi-layer undulating luminous Aurora Borealis silk curtains!
      vec2 aUv = vec2(atan(dir.x, -dir.z) * 1.45, dir.y * 3.85 - 0.95);
      float cur1 = auroraCurtain(aUv, uTime, 0.0);
      float cur2 = auroraCurtain(aUv * vec2(1.25, 1.05) + vec2(0.8, -0.35), uTime * 0.82, 2.7);
      float cur3 = auroraCurtain(aUv * vec2(0.92, 1.2) + vec2(-0.6, 0.45), uTime * 0.65, 5.1);

      float heightMask = smoothstep(0.05, 0.20, dir.y) * smoothstep(0.86, 0.28, dir.y);
      vec3 emerald = vec3(0.14, 0.98, 0.62);
      vec3 cyan = vec3(0.12, 0.78, 0.95);
      vec3 violet = vec3(0.60, 0.28, 0.94);

      vec3 aCol1 = mix(emerald, cyan, smoothstep(0.16, 0.44, dir.y));
      aCol1 = mix(aCol1, violet, smoothstep(0.40, 0.70, dir.y) * 0.78);
      vec3 aCol2 = mix(cyan, emerald, 0.6);

      float energyLift = 0.96 + uAudioEnergy * 0.34;
      col += aCol1 * cur1 * heightMask * 0.82 * energyLift;
      col += aCol2 * cur2 * heightMask * 0.48 * energyLift;
      col += violet * cur3 * heightMask * 0.26 * energyLift;
    }

    gl_FragColor = vec4(col, uBlend);
  }
`;

const SNOW_FJORD_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SNOW_FJORD_FRAG = /* glsl */ `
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

  void main() {
    if (uBlend <= 0.002) discard;

    vec2 p = vWorldPos.xz;
    float dist = length(p);
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Frozen mirror fjord stretching behind the shelf corridor (|x| < 5.6, z < -6.0)
    float lakeMask = smoothstep(-5.0, -9.2, p.y) * smoothstep(7.2, 3.6, abs(p.x + sin(p.y * 0.14) * 1.4));

    // Moonlit powder snow surface + micro-crystal ice sparkle!
    float drift = noise(p * 0.45);
    vec3 snowShadow = vec3(0.11, 0.19, 0.30);
    vec3 snowLit = vec3(0.52, 0.66, 0.78);
    float ndl = max(0.2, dot(N, normalize(vec3(0.3, 0.85, 0.4))));
    vec3 snowCol = mix(snowShadow, snowLit, clamp(ndl * 0.85 + drift * 0.2, 0.0, 1.0));
    // Subtle emerald aurora sky bounce onto snowdrifts
    snowCol += vec3(0.08, 0.28, 0.22) * (0.45 + 0.55 * sin(uTime * 0.4 + p.x * 0.15) * 0.5 + 0.25);

    // Tiny view-dependent crystalline ice glints across foreground snow!
    vec2 glintCell = floor(p * 14.0);
    float gRnd = hash(glintCell);
    float glint = step(0.975, gRnd) * pow(max(0.0, sin(gRnd * 40.0 + dot(V.xz, vec2(18.0, 14.0)) + uTime * 1.1)), 10.0);
    snowCol += vec3(0.88, 0.96, 1.0) * glint * smoothstep(22.0, 3.0, dist) * 0.95;

    // Warm golden glow on snow around the flanking Nordic trail lanterns at (±4.95, -2.5)
    float l1 = exp(-dot(p - vec2(-4.95, -2.5), p - vec2(-4.95, -2.5)) * 0.14);
    float l2 = exp(-dot(p - vec2(4.95, -2.5), p - vec2(4.95, -2.5)) * 0.14);
    snowCol += vec3(1.0, 0.54, 0.20) * (l1 + l2) * 0.48;

    // Dark mirror ice fjord reflecting the dancing emerald Aurora Borealis!
    float iceRip = noise(p * 1.8 + vec2(uTime * 0.08, 0.0));
    float auroraWave = 0.5 + 0.5 * sin(p.x * 0.45 + uTime * 0.35 + iceRip * 2.2);
    float fresnel = 0.25 + 0.75 * pow(1.0 - max(0.0, dot(vec3(0.0, 1.0, 0.0), V)), 3.2);
    vec3 iceCol = vec3(0.025, 0.055, 0.095)
                + mix(vec3(0.10, 0.65, 0.48), vec3(0.12, 0.42, 0.72), auroraWave) * fresnel * (0.58 + uAudioEnergy * 0.2);

    vec3 col = mix(snowCol, iceCol, lakeMask);

    // Grounding shadow directly under walnut credenza
    vec2 sd = abs(p - vec2(0.0, 0.05));
    float underShelf = smoothstep(3.2, 2.3, sd.x) * smoothstep(1.05, 0.45, sd.y);
    col *= mix(1.0, 0.46, underShelf);

    float fogFactor = smoothstep(16.0, 48.0, dist);
    col = mix(col, uFogColor, fogFactor);

    float edgeAlpha = smoothstep(50.0, 40.0, dist) * uBlend;
    gl_FragColor = vec4(col, edgeAlpha);
  }
`;

/**
 * Organic Feathery 3D Snow-Laden Nordic Spruce Bough Canopy Geometry:
 * 7 tiered drooping umbrella-curved bough whorls textured with delicate snow-dusted pine needles
 * (zero low-poly paper cones!).
 */
function createFeatherySpruceCanopyGeometry(): THREE.BufferGeometry {
  const tierSpecs: Array<[number, number, number, number]> = [
    // [diameter, yPos, droop, rotY]
    [3.15, 1.25, 0.58, 0.0],
    [2.82, 1.85, 0.54, 0.58],
    [2.48, 2.42, 0.48, 1.24],
    [2.12, 2.98, 0.44, 1.92],
    [1.76, 3.50, 0.38, 2.65],
    [1.38, 3.98, 0.32, 3.38],
    [1.02, 4.40, 0.25, 4.12],
    [0.68, 4.76, 0.18, 4.88],
    [0.38, 5.04, 0.11, 5.55],
  ];

  const geos: THREE.BufferGeometry[] = [];
  for (const [diam, yPos, droop, rotY] of tierSpecs) {
    const g = new THREE.PlaneGeometry(diam, diam, 4, 4);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const pz = p.getZ(i);
      const rn = Math.min(1, Math.hypot(px, pz) / (diam * 0.5));
      // Graceful gravity-weighted snow-laden spruce branch droop!
      p.setY(i, yPos - rn * rn * droop);
    }
    g.rotateY(rotY);
    g.computeVertexNormals();
    geos.push(g);
  }

  // Merge all 7 drooping pine bough whorls cleanly into one InstancedMesh-ready BufferGeometry
  let totalVerts = 0;
  const nonIdx = geos.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    totalVerts += ni.attributes.position.count;
    return ni;
  });
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const g of nonIdx) {
    const cnt = g.attributes.position.count;
    positions.set(g.attributes.position.array as Float32Array, off * 3);
    normals.set(g.attributes.normal.array as Float32Array, off * 3);
    uvs.set(g.attributes.uv.array as Float32Array, off * 2);
    off += cnt;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

export class NordicAuroraWorld implements IDreamworldScene {
  public readonly id = 'nordic-cabin' as const;
  public readonly root = new THREE.Group();

  private valleyGroup = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private groundMat: THREE.ShaderMaterial;
  private groundMesh: THREE.Mesh;
  private lanternLights: THREE.PointLight[] = [];
  private snowPoints: THREE.Points;
  private snowMat: THREE.PointsMaterial;
  private snowPos: Float32Array;
  private snowSpeeds: Float32Array;
  private totalSnowCount = 260;

  constructor() {
    this.root.name = 'dreamworld-nordic-aurora';
    this.root.visible = false;

    const rnd = createSeededRandom(69649);

    // 1. Dancing Arctic Aurora Borealis + Starfield Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
      vertexShader: AURORA_SKY_VERT,
      fragmentShader: AURORA_SKY_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(72, 48, 32), this.skyMat);
    skyDome.renderOrder = -10;
    this.root.add(skyDome);

    // 2. Undulating Snowfield + Frozen Mirror Fjord Terrain (strictly flat y=0 under credenza r < 4.9!)
    const groundGeo = new THREE.PlaneGeometry(98, 98, 96, 96);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position;
    const sampleSnowY = (gx: number, gz: number): number => {
      const r = Math.hypot(gx, gz);
      const shelfFlat = smoothstep01((r - 5.2) / 7.5);
      // Keep central fjord valley flat/depressed along z < -5
      const fjordCut = 1.0 - smoothstep01((-gz - 4.5) / 5.0) * smoothstep01((7.5 - Math.abs(gx)) / 3.8);
      const drift =
        (Math.sin(gx * 0.14 + 0.8) * Math.cos(gz * 0.13) * 0.85 +
          Math.sin(gx * 0.31 - gz * 0.25) * 0.32 +
          Math.max(0, (Math.abs(gx) - 10.0) * 0.12)) *
        shelfFlat *
        fjordCut;
      return Math.max(0, drift);
    };
    for (let i = 0; i < gPos.count; i++) {
      gPos.setY(i, sampleSnowY(gPos.getX(i), gPos.getZ(i)));
    }
    groundGeo.computeVertexNormals();

    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
        uFogColor: { value: new THREE.Color(DREAMWORLD_MOODS['nordic-cabin'].fogColor) },
      },
      vertexShader: SNOW_FJORD_VERT,
      fragmentShader: SNOW_FJORD_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    this.groundMesh.position.y = -0.004;
    this.root.add(this.groundMesh);

    this.root.add(this.valleyGroup);

    // 3. Majestic Snow-Capped Alpine Mountain Ring framing the northern fjord (matching nordic-cabin.jpg!)
    this.buildAlpineMountains(rnd);

    // 4. 88 Multi-Tier Snow-Laden Nordic Spruce Trees framing left & right valley flanks
    this.buildSnowSpruceForest(sampleSnowY, rnd);

    // 5. Twin Warm Scandinavian Wooden Snow Trail Lanterns (cozy fireplace contrast!)
    this.buildNordicLantern(-4.95, sampleSnowY(-4.95, -2.5), -2.5);
    this.buildNordicLantern(4.95, sampleSnowY(4.95, -2.5), -2.5);

    // 6. Multi-Depth 3D Swirling Luminous Snowflakes
    this.snowPos = new Float32Array(this.totalSnowCount * 3);
    this.snowSpeeds = new Float32Array(this.totalSnowCount);
    for (let i = 0; i < this.totalSnowCount; i++) {
      this.snowPos[i * 3] = (rnd() - 0.5) * 28.0;
      this.snowPos[i * 3 + 1] = rnd() * 12.0;
      this.snowPos[i * 3 + 2] = -18.0 + rnd() * 26.0;
      this.snowSpeeds[i] = 0.55 + rnd() * 0.95;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      map: createSoftGlowSpriteTexture(
        'rgba(255, 255, 255, 1.0)',
        'rgba(204, 238, 255, 0.7)',
        'rgba(180, 224, 255, 0.0)'
      ),
      size: 0.105,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.snowPoints = new THREE.Points(sGeo, this.snowMat);
    this.root.add(this.snowPoints);
  }

  private buildAlpineMountains(_rnd: () => number): void {
    // Sweeping continuous high-res sculpted ridged-noise Alpine mountain range arching 210° around the fjord!
    const segU = 136;
    const segV = 24;
    const geo = new THREE.PlaneGeometry(1, 1, segU, segV);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);

    const ridge = (x: number, y: number): number => {
      const a = 1.0 - Math.abs(Math.sin(x * 1.15 + Math.cos(y * 1.4) * 0.8));
      const b = 1.0 - Math.abs(Math.sin(x * 2.4 - y * 1.7 + 0.9));
      const c = 1.0 - Math.abs(Math.sin(x * 5.2 + y * 3.8));
      return a * 0.56 + b * 0.29 + c * 0.15;
    };

    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5; // 0..1 along arc
      const v = pos.getY(i) + 0.5; // 0 = foothills near fjord, 1 = deep far ridge
      const angle = (u - 0.5) * Math.PI * 1.32; // sweeps wide left -> center -> right
      const radius = 34.0 + v * 20.0;
      const wx = Math.sin(angle) * radius;
      const wz = -Math.cos(angle) * radius;

      // Iconic Lofoten/Tromsø twin-peak dramatic mountain amphitheater framing the fjord!
      const twinPeak =
        Math.exp(-Math.pow((u - 0.43) / 0.085, 2.0)) * 12.6 +
        Math.exp(-Math.pow((u - 0.57) / 0.085, 2.0)) * 13.2 +
        Math.exp(-Math.pow((u - 0.24) / 0.12, 2.0)) * 10.4 +
        Math.exp(-Math.pow((u - 0.77) / 0.12, 2.0)) * 10.8 +
        5.2;
      const envV = Math.sin(v * Math.PI); // 0 at front foot & back base, peaks along spine
      const nVal = ridge(u * 14.0, v * 5.5);
      const wy = Math.max(-0.5, twinPeak * envV * (0.48 + nVal * 0.72) - 0.4);
      pos.setXYZ(i, wx, wy, wz);
    }
    geo.computeVertexNormals();

    const nrm = geo.attributes.normal;
    const darkSlate = new THREE.Color('#142336');
    const moonSnow = new THREE.Color('#b6d4e8');
    const auroraMint = new THREE.Color('#70d6c2');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const ny = nrm.getY(i);
      // Snow clings naturally to upper alpine slopes & ledges; sheer dark granite shows on steep crags!
      const snowCov = smoothstep01((y - 2.2) / 5.5) * smoothstep01((ny - 0.22) / 0.42);
      const c = darkSlate.clone().lerp(moonSnow, Math.min(1, snowCov + smoothstep01((y - 7.5) / 5.0) * 0.45));
      // Subtle emerald aurora reflection kissing the highest snowy mountain peaks
      c.lerp(auroraMint, smoothstep01((y - 6.8) / 7.0) * 0.24);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const mtnMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    const mountainRange = new THREE.Mesh(geo, mtnMat);
    this.valleyGroup.add(mountainRange);
  }

  private buildSnowSpruceForest(sampleSnowY: (x: number, z: number) => number, rnd: () => number): void {
    const boughTex = createSnowPineBoughTexture();
    const canopyGeo = createFeatherySpruceCanopyGeometry();
    const canopyMat = new THREE.MeshStandardMaterial({
      map: boughTex,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
      emissive: new THREE.Color('#132d33'),
      emissiveIntensity: 0.26,
    });
    const trunkGeo = new THREE.CylinderGeometry(0.015, 0.16, 4.75, 8);
    trunkGeo.translate(0, 2.35, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#231b16',
      roughness: 0.94,
    });

    const placements: Array<{ x: number; y: number; z: number; sx: number; sy: number; ry: number }> = [];
    for (let i = 0; i < 96; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (5.65 + Math.pow(rnd(), 1.15) * 23.0);
      const z = -27.0 + rnd() * 32.0;
      // Wide camera orbit clearance cone across foreground
      if (z > 1.2 && Math.hypot(x, z - 1.2) < 12.8) continue;
      if (Math.hypot(x - side * 4.95, z + 2.5) < 1.9) continue;
      const scale = 0.78 + rnd() * 0.95;
      placements.push({
        x,
        y: sampleSnowY(x, z) - 0.14,
        z,
        sx: scale * (0.9 + rnd() * 0.22),
        sy: scale * (0.96 + rnd() * 0.36),
        ry: rnd() * Math.PI * 2,
      });
    }

    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, placements.length);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, placements.length);
    const dummy = new THREE.Object3D();
    placements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set((rnd() - 0.5) * 0.04, p.ry, (rnd() - 0.5) * 0.04);
      dummy.scale.set(p.sx, p.sy, p.sx);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(idx, dummy.matrix);
      trunkInst.setMatrixAt(idx, dummy.matrix);
      canopyInst.setColorAt(
        idx,
        new THREE.Color('#dbeeff').multiplyScalar(0.84 + rnd() * 0.22)
      );
    });
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.instanceMatrix.needsUpdate = true;
    this.valleyGroup.add(trunkInst, canopyInst);
  }

  private buildNordicLantern(x: number, y: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const timberMat = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.88 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: '#dbeaf6', roughness: 0.82 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: '#fff2d2',
      emissive: '#ff7a22',
      emissiveIntensity: 2.4,
      roughness: 0.25,
    });

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 0.14), timberMat);
    post.position.y = 0.72;
    g.add(post);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.36), timberMat);
    shelf.position.y = 1.48;
    g.add(shelf);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 12), glowMat);
    core.position.y = 1.65;
    g.add(core);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 4), timberMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.9;
    g.add(roof);

    const snowHat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.15, 4), snowCapMat);
    snowHat.rotation.y = Math.PI / 4;
    snowHat.position.y = 1.95;
    g.add(snowHat);

    const light = new THREE.PointLight('#ff8438', 0, 9.5, 1.45);
    light.position.set(0, 1.65, 0);
    g.add(light);
    this.lanternLights.push(light);

    this.valleyGroup.add(g);
  }

  public getMood(): DreamworldMood {
    return DREAMWORLD_MOODS['nordic-cabin'];
  }

  public update(ctx: DreamworldUpdateContext): void {
    const { dt, elapsed, blend, audioEnergy, qualityScale } = ctx;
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
    this.groundMesh.position.y = THREE.MathUtils.lerp(-0.04, -0.004, ease);

    this.valleyGroup.position.y = THREE.MathUtils.lerp(-0.9, 0.0, ease);
    this.valleyGroup.visible = ease > 0.04;

    this.lanternLights.forEach((l, i) => {
      const flicker = 1.0 + Math.sin(elapsed * 7.2 + i * 2.5) * 0.09 + Math.cos(elapsed * 12.1 + i) * 0.05;
      l.intensity = 2.45 * ease * flicker;
    });

    // Gentle swirling 3D Arctic snowfall
    this.snowMat.opacity = 0.72 * ease;
    const activeCount = Math.floor(this.totalSnowCount * Math.max(0.45, qualityScale));
    this.snowPoints.geometry.setDrawRange(0, activeCount);
    const posAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < activeCount; i++) {
      let sy = this.snowPos[i * 3 + 1] - this.snowSpeeds[i] * dt;
      if (sy < 0.05) sy = 11.8;
      this.snowPos[i * 3 + 1] = sy;
      const sx = this.snowPos[i * 3] + Math.sin(elapsed * 0.75 + i * 1.1) * 0.36;
      const sz = this.snowPos[i * 3 + 2] + Math.cos(elapsed * 0.58 + i * 0.85) * 0.28;
      posAttr.setXYZ(i, sx, sy, sz);
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    disposeSubtree(this.root);
  }
}
