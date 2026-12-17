import * as THREE from 'three';
import {
  DREAMWORLD_MOODS,
  type DreamworldMood,
  type DreamworldUpdateContext,
  type IDreamworldScene,
} from './DreamworldTypes';
import {
  createCyberSignTexture,
  createMistCloudTexture,
  createSeededRandom,
  disposeSubtree,
  smoothstep01,
} from './DreamworldUtils';

const CYBER_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CYBER_SKY_FRAG = /* glsl */ `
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

  void main() {
    if (uBlend <= 0.002) discard;
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.15, 1.0);

    // Misty violet-cyan Blade Runner canyon smog gradient
    vec3 smogHorizon = vec3(0.11, 0.06, 0.19);
    vec3 midIndigo = vec3(0.045, 0.032, 0.11);
    vec3 deepZenith = vec3(0.015, 0.012, 0.042);

    vec3 col = mix(smogHorizon, midIndigo, smoothstep(-0.02, 0.34, h));
    col = mix(col, deepZenith, smoothstep(0.28, 0.88, h));

    float mist = noise(vec2(atan(dir.x, -dir.z) * 3.0 + uTime * 0.025, h * 5.0));
    float canyonGlow = exp(-pow(dir.x * 2.4, 2.0)) * smoothstep(0.55, 0.0, h) * step(dir.z, 0.1);
    vec3 neonHaze = mix(vec3(0.75, 0.18, 0.88), vec3(0.10, 0.78, 0.94), 0.5 + 0.5 * sin(uTime * 0.35 + dir.x * 3.0));
    col += neonHaze * canyonGlow * (0.26 + mist * 0.16 + uAudioEnergy * 0.14);

    gl_FragColor = vec4(col, uBlend);
  }
`;

const NEON_STREET_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const NEON_STREET_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;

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

  float rainRipples(vec2 uv, float t) {
    vec2 cell = floor(uv);
    vec2 gv = fract(uv) - 0.5;
    float acc = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 id = cell + o;
        float h1 = hash(id);
        float h2 = hash(id + 23.7);
        float life = fract(t * (0.6 + h1 * 0.4) + h2);
        vec2 c = o + (vec2(h1, h2) - 0.5) * 0.6;
        float d = length(gv - c);
        acc += exp(-pow((d - life * 0.45) / 0.032, 2.0)) * (1.0 - life) * smoothstep(0.0, 0.1, life);
      }
    }
    return clamp(acc, 0.0, 1.0);
  }

  void main() {
    if (uBlend <= 0.002) discard;

    vec2 p = vWorldPos.xz;
    float dist = length(p);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Rain-slicked dark basalt avenue with glowing cyberpunk neon reflections!
    float wet = smoothstep(0.28, 0.65, noise(p * 0.45) * 0.6 + noise(p * 1.4) * 0.4);
    float rip = rainRipples(p * 1.25, uTime) * wet;

    vec3 N = normalize(vec3(
      (noise(p * 5.0 + uTime * 0.25) - 0.5) * 0.09 + rip * 0.18,
      1.0,
      (noise(p * 5.0 - uTime * 0.25 + 6.0) - 0.5) * 0.09 + rip * 0.18
    ));
    float fresnel = mix(0.18, 0.88, wet) * pow(1.0 - max(0.0, dot(N, V)), 2.4) + wet * 0.28;

    vec3 asphalt = vec3(0.022, 0.02, 0.038);
    // Subtle street lane & architectural pavement grid
    vec2 tile = abs(fract(p * 0.65) - 0.5) / 0.02;
    float seam = 1.0 - clamp(min(tile.x, tile.y), 0.0, 1.0);
    asphalt *= 1.0 - seam * 0.4;

    // Stretched vertical magenta, cyan & amber neon sign reflections shimmering down the wet avenue
    float leftMagenta = exp(-pow((p.x + 4.4) / 2.6, 2.0));
    float rightCyan = exp(-pow((p.x - 4.4) / 2.6, 2.0));
    float centerAmber = exp(-pow(p.x / 2.2, 2.0)) * smoothstep(2.0, -18.0, p.y);
    float streakNoise = 0.6 + 0.4 * sin(p.y * 0.9 + noise(p * 2.2) * 4.5);

    vec3 refl = vec3(0.05, 0.03, 0.11);
    refl += vec3(0.96, 0.18, 0.86) * leftMagenta * streakNoise * (0.68 + uAudioEnergy * 0.25);
    refl += vec3(0.10, 0.86, 0.98) * rightCyan * streakNoise * (0.68 + uAudioEnergy * 0.25);
    refl += vec3(1.0, 0.55, 0.25) * centerAmber * 0.26;

    vec3 col = mix(asphalt, refl, clamp(fresnel, 0.0, 0.94));
    // Glowing recessed neon curb guide rails flanking the listening island
    float curbLine = exp(-pow((abs(p.x) - 5.1) / 0.08, 2.0)) * smoothstep(8.0, -28.0, p.y);
    col += mix(vec3(0.95, 0.22, 0.88), vec3(0.12, 0.88, 0.98), step(0.0, p.x)) * curbLine * 0.92;

    // Ripple specular sparkle
    col += mix(vec3(0.95, 0.35, 0.95), vec3(0.25, 0.92, 1.0), step(0.0, p.x)) * rip * 0.38;

    // Soft grounding shadow under walnut credenza
    vec2 sd = abs(p - vec2(0.0, 0.05));
    float underShelf = smoothstep(3.2, 2.3, sd.x) * smoothstep(1.05, 0.45, sd.y);
    col *= mix(1.0, 0.42, underShelf);

    float fogFactor = smoothstep(12.0, 44.0, dist);
    col = mix(col, uFogColor, fogFactor);

    float edgeAlpha = smoothstep(48.0, 36.0, dist) * uBlend;
    gl_FragColor = vec4(col, edgeAlpha);
  }
`;

const CYBER_TOWER_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vSeed;
  void main() {
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    #else
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vNormalW = normalize(mat3(modelMatrix) * normal);
      vSeed = 0.5;
    #endif
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CYBER_TOWER_FRAG = /* glsl */ `
  precision highp float;
  uniform float uBlend;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vSeed;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    if (uBlend <= 0.002) discard;
    vec3 n = normalize(vNormalW);
    float isRoof = step(0.65, n.y);
    vec3 col = vec3(0.025, 0.022, 0.046);

    // Subtle magenta/cyan rim bounce on concrete canyon walls
    col += mix(vec3(0.14, 0.03, 0.16), vec3(0.02, 0.12, 0.16), step(0.0, vWorldPos.x)) * (0.35 + 0.65 * abs(n.x));

    if (isRoof < 0.5) {
      float wallCoord = abs(n.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
      vec2 grid = vec2(wallCoord * 3.55, vWorldPos.y * 2.45);
      vec2 cell = floor(grid);
      vec2 f = fract(grid);
      float pane = step(0.11, f.x) * step(f.x, 0.89) * step(0.26, f.y) * step(f.y, 0.78);
      float suite = hash(vec2(floor(cell.x * 0.35), cell.y) + floor(vSeed * 110.0));
      float r = hash(cell + floor(vSeed * 90.0));
      float lit = step(0.72, suite * 0.6 + r * 0.55) * pane;

      vec3 wCol = mix(vec3(0.25, 0.88, 1.0), vec3(1.0, 0.72, 0.42), step(0.45, hash(cell + 19.0)));
      wCol = mix(wCol, vec3(0.96, 0.32, 0.92), step(0.80, hash(cell + 41.0)));
      col += wCol * lit * (0.45 + 0.55 * r) * 0.74;
    }

    float dist = length(vWorldPos.xz);
    col = mix(col, uFogColor, smoothstep(13.0, 48.0, dist));
    gl_FragColor = vec4(col, uBlend);
  }
`;

const CYBER_RAIN_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aOffset;
  attribute float aSpeed;
  attribute float aHue;
  varying float vAlpha;
  varying float vHue;
  void main() {
    vec3 pos = position;
    float fallY = mod(aOffset.y - uTime * aSpeed, 16.0) - 1.0;
    vec3 wc = vec3(aOffset.x, fallY, aOffset.z);
    vec4 mv = viewMatrix * modelMatrix * vec4(wc, 1.0);
    mv.xy += pos.xy;
    vAlpha = smoothstep(-0.5, 1.4, fallY) * smoothstep(14.5, 11.0, fallY);
    vHue = aHue;
    gl_Position = projectionMatrix * mv;
  }
`;

const CYBER_RAIN_FRAG = /* glsl */ `
  precision highp float;
  uniform float uBlend;
  varying float vAlpha;
  varying float vHue;
  void main() {
    if (uBlend <= 0.002) discard;
    vec3 c = mix(vec3(0.32, 0.92, 1.0), vec3(0.98, 0.42, 0.96), vHue);
    gl_FragColor = vec4(c, vAlpha * 0.16 * uBlend);
  }
`;

export class CyberNeonAlleyWorld implements IDreamworldScene {
  public readonly id = 'neon-bar' as const;
  public readonly root = new THREE.Group();

  private alleyGroup = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private streetMat: THREE.ShaderMaterial;
  private streetMesh: THREE.Mesh;
  private towerMat: THREE.ShaderMaterial;
  private rainMat: THREE.ShaderMaterial;
  private rainMesh: THREE.Mesh;
  private rainTotal = 280;
  private signMats: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number; phase: number }> = [];
  private neonLights: THREE.PointLight[] = [];
  private steamPlanes: Array<{ mesh: THREE.Mesh; baseY: number; speed: number; phase: number; baseOpacity: number }> = [];

  constructor() {
    this.root.name = 'dreamworld-cyber-neon-alley';
    this.root.visible = false;

    const rnd = createSeededRandom(2049);

    // 1. Misty Cyberpunk Violet-Cyan Smog Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
      vertexShader: CYBER_SKY_VERT,
      fragmentShader: CYBER_SKY_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(68, 48, 32), this.skyMat);
    skyDome.renderOrder = -10;
    this.root.add(skyDome);

    // 2. Wet Neon-Reflecting Rain Street Plaza (y = -0.003)
    const streetGeo = new THREE.PlaneGeometry(96, 96, 1, 1);
    streetGeo.rotateX(-Math.PI / 2);
    this.streetMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
        uFogColor: { value: new THREE.Color(DREAMWORLD_MOODS['neon-bar'].fogColor) },
      },
      vertexShader: NEON_STREET_VERT,
      fragmentShader: NEON_STREET_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.streetMesh = new THREE.Mesh(streetGeo, this.streetMat);
    this.streetMesh.position.y = -0.003;
    this.root.add(this.streetMesh);

    this.root.add(this.alleyGroup);

    // 3. Towering Brutalist & Glass Cyberpunk Canyon Skyscrapers
    this.towerMat = new THREE.ShaderMaterial({
      uniforms: {
        uBlend: { value: 0 },
        uFogColor: { value: new THREE.Color(DREAMWORLD_MOODS['neon-bar'].fogColor) },
      },
      vertexShader: CYBER_TOWER_VERT,
      fragmentShader: CYBER_TOWER_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.buildCanyonBuildings(rnd);

    // 4. 20 Sculpted Glowing Bilingual / Katakana / Vinyl Hi-Fi Neon Signboards overhanging the rainy canyon
    this.buildNeonSignboards();

    // 5. Rising Alley Steam Plumes & Volumetric Neon Fog Haze
    const mistTex = createMistCloudTexture();
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: side < 0 ? '#d946ef' : '#22d3ee',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const size = 6.5 + rnd() * 7.5;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.72), mMat);
      const baseY = 1.6 + rnd() * 3.8;
      plane.position.set(side * (4.4 + rnd() * 3.5), baseY, -4.5 - rnd() * 24.0);
      this.steamPlanes.push({
        mesh: plane,
        baseY,
        speed: 0.28 + rnd() * 0.25,
        phase: rnd() * Math.PI * 2,
        baseOpacity: 0.08 + rnd() * 0.08,
      });
      this.root.add(plane);
    }

    // 6. Cyber Neon-Lit Falling 3D Rain Streaks (delicate razor-thin neon drizzle)
    const baseStreak = new THREE.PlaneGeometry(0.0065, 0.66);
    const rGeo = new THREE.InstancedBufferGeometry();
    rGeo.index = baseStreak.index;
    rGeo.attributes.position = baseStreak.attributes.position;
    const offsets = new Float32Array(this.rainTotal * 3);
    const speeds = new Float32Array(this.rainTotal);
    const hues = new Float32Array(this.rainTotal);
    for (let i = 0; i < this.rainTotal; i++) {
      offsets[i * 3] = (rnd() - 0.5) * 24.0;
      offsets[i * 3 + 1] = rnd() * 16.0;
      offsets[i * 3 + 2] = -18.0 + rnd() * 24.0;
      speeds[i] = 10.5 + rnd() * 7.0;
      hues[i] = rnd();
    }
    rGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    rGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    rGeo.setAttribute('aHue', new THREE.InstancedBufferAttribute(hues, 1));
    rGeo.instanceCount = this.rainTotal;
    baseStreak.dispose();

    this.rainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
      },
      vertexShader: CYBER_RAIN_VERT,
      fragmentShader: CYBER_RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.rainMesh = new THREE.Mesh(rGeo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.root.add(this.rainMesh);
  }

  private buildCanyonBuildings(rnd: () => number): void {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    unitBox.translate(0, 0.5, 0);

    const blocks: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];

    // Left & Right dramatic urban canyon walls receding deep into neon mist (matching neon-bar.jpg!)
    for (let row = 0; row < 11; row++) {
      const z = 5.5 - row * 4.4;
      for (const side of [-1, 1]) {
        const w = 4.6 + rnd() * 2.8;
        const d = 4.0 + rnd() * 1.4;
        const h = 16.0 + rnd() * 18.0;
        const innerEdge = 7.4 + (row > 5 ? 0.6 : 0) + rnd() * 0.9;
        blocks.push({ x: side * (innerEdge + w * 0.5), z, w, h, d });

        // Second-row taller background megastructures peeking behind canyon walls
        if (row % 2 === 0) {
          blocks.push({
            x: side * (innerEdge + w + 3.2 + rnd() * 3.5),
            z: z - 1.5,
            w: 5.5 + rnd() * 3.5,
            h: 24.0 + rnd() * 18.0,
            d: 5.5 + rnd() * 3.0,
          });
        }
      }
    }

    // Distant foggy downtown skyline spires far down the avenue (z = -38..-50)
    for (let i = 0; i < 8; i++) {
      const bx = -14.0 + i * 4.0 + (rnd() - 0.5) * 1.6;
      const isCenter = Math.abs(bx) < 3.5;
      blocks.push({
        x: bx,
        z: -41.0 - rnd() * 9.0,
        w: 3.4 + rnd() * 2.2,
        h: isCenter ? 14.0 + rnd() * 8.0 : 20.0 + rnd() * 16.0,
        d: 3.6 + rnd() * 2.4,
      });
    }

    const inst = new THREE.InstancedMesh(unitBox, this.towerMat, blocks.length);
    const dummy = new THREE.Object3D();
    blocks.forEach((b, idx) => {
      dummy.position.set(b.x, -0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.alleyGroup.add(inst);

    // Architectural industrial AC condensers mounted flush onto the concrete canyon walls
    const bracketMat = new THREE.MeshStandardMaterial({ color: '#161824', metalness: 0.72, roughness: 0.42 });
    const acGeo = new THREE.BoxGeometry(0.58, 0.42, 0.44);
    const acInst = new THREE.InstancedMesh(acGeo, bracketMat, 22);
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      dummy.position.set(side * 7.65, 1.8 + rnd() * 9.5, -1.5 - rnd() * 26.0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.8 + rnd() * 0.35);
      dummy.updateMatrix();
      acInst.setMatrixAt(i, dummy.matrix);
    }
    acInst.instanceMatrix.needsUpdate = true;
    this.alleyGroup.add(acInst);

    // Distant elevated cyberpunk skybridge & subtle sagging wet cables spanning the high neon canyon!
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.95, 1.8), bracketMat);
    bridgeDeck.position.set(0, 9.6, -24.5);
    const bridgeStripMat = new THREE.MeshStandardMaterial({
      color: '#cffafe',
      emissive: '#22d3ee',
      emissiveIntensity: 2.2,
    });
    const bridgeStrip = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.09, 1.86), bridgeStripMat);
    bridgeStrip.position.set(0, 9.2, -24.5);
    this.alleyGroup.add(bridgeDeck, bridgeStrip);

    const cableMat = new THREE.MeshBasicMaterial({ color: '#0c0b16' });
    const cableHeights: Array<[number, number]> = [
      [8.4, -7.8],
      [9.1, -13.5],
      [8.2, -19.0],
    ];
    for (const [cy, cz] of cableHeights) {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-7.6, cy + 0.55, cz),
        new THREE.Vector3(-2.4, cy - 0.15, cz),
        new THREE.Vector3(2.4, cy - 0.12, cz),
        new THREE.Vector3(7.6, cy + 0.48, cz),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(c, 22, 0.014, 5, false), cableMat);
      this.alleyGroup.add(wire);
    }
  }

  private buildNeonSignboards(): void {
    const bracketMat = new THREE.MeshStandardMaterial({ color: '#161822', metalness: 0.85, roughness: 0.3 });

    const signSpecs: Array<{
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      rotY: number;
      lines: string[];
      primary: string;
      accent: string;
      vertical: boolean;
    }> = [
      // Left Wall Iconic Vertical Neon Signs
      { x: -6.45, y: 4.8, z: -3.2, w: 1.05, h: 3.1, rotY: 0.22, lines: ['深夜音盤'], primary: '#e879f9', accent: '#22d3ee', vertical: true },
      { x: -6.55, y: 6.4, z: -8.6, w: 1.15, h: 3.4, rotY: 0.14, lines: ['黑膠酒吧'], primary: '#22d3ee', accent: '#f472b6', vertical: true },
      { x: -6.4, y: 3.2, z: -13.5, w: 0.95, h: 2.8, rotY: 0.12, lines: ['FM91'], primary: '#fb923c', accent: '#f472b6', vertical: true },
      { x: -6.5, y: 7.4, z: -18.2, w: 1.2, h: 3.6, rotY: 0.1, lines: ['霓虹電台'], primary: '#f43f5e', accent: '#38bdf8', vertical: true },
      { x: -6.7, y: 5.0, z: -24.0, w: 1.1, h: 3.2, rotY: 0.08, lines: ['音樂廳'], primary: '#a855f7', accent: '#22d3ee', vertical: true },
      { x: -6.6, y: 3.4, z: 1.6, w: 2.2, h: 0.95, rotY: 0.42, lines: ['VINYL FM', 'HI-FI LOUNGE'], primary: '#e879f9', accent: '#22d3ee', vertical: false },
      // Right Wall Iconic Vertical Neon Signs
      { x: 6.45, y: 5.1, z: -3.6, w: 1.05, h: 3.1, rotY: -0.22, lines: ['模擬音聲'], primary: '#22d3ee', accent: '#e879f9', vertical: true },
      { x: 6.55, y: 6.8, z: -9.2, w: 1.15, h: 3.5, rotY: -0.14, lines: ['午夜唱片'], primary: '#f472b6', accent: '#38bdf8', vertical: true },
      { x: 6.4, y: 3.4, z: -14.2, w: 0.98, h: 2.8, rotY: -0.12, lines: ['立體聲'], primary: '#38bdf8', accent: '#fb923c', vertical: true },
      { x: 6.55, y: 7.6, z: -19.5, w: 1.2, h: 3.6, rotY: -0.1, lines: ['賽博空間'], primary: '#c084fc', accent: '#22d3ee', vertical: true },
      { x: 6.7, y: 4.9, z: -25.2, w: 1.1, h: 3.2, rotY: -0.08, lines: ['爵士屋'], primary: '#fb923c', accent: '#e879f9', vertical: true },
      { x: 6.6, y: 3.5, z: 1.4, w: 2.2, h: 0.95, rotY: -0.42, lines: ['ANALOG 33', 'TOKYO NIGHT'], primary: '#22d3ee', accent: '#f472b6', vertical: false },
    ];

    signSpecs.forEach((s, idx) => {
      const tex = createCyberSignTexture(s.lines, s.primary, s.accent, s.vertical);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 1.75,
        roughness: 0.25,
        metalness: 0.1,
      });
      this.signMats.push({ mat: faceMat, baseIntensity: 1.65, phase: idx * 0.9 });

      const group = new THREE.Group();
      group.position.set(s.x, s.y, s.z);
      group.rotation.y = s.rotY;

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, s.h, 0.14),
        [bracketMat, bracketMat, bracketMat, bracketMat, faceMat, faceMat]
      );
      group.add(box);

      // Steel wall-mount truss struts anchoring signboard to canyon wall
      const dirToWall = s.x < 0 ? -1 : 1;
      for (const sy of [-s.h * 0.34, s.h * 0.34]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), bracketMat);
        strut.rotation.z = Math.PI / 2;
        strut.position.set(dirToWall * (s.w * 0.5 + 0.65), sy, 0);
        group.add(strut);
      }

      this.alleyGroup.add(group);
    });

    // Twin saturated magenta & cyan canyon bounce lights
    const leftNeon = new THREE.PointLight('#e879f9', 0, 22, 1.35);
    leftNeon.position.set(-5.2, 4.8, -5.0);
    const rightNeon = new THREE.PointLight('#22d3ee', 0, 22, 1.35);
    rightNeon.position.set(5.2, 4.8, -5.0);
    this.neonLights.push(leftNeon, rightNeon);
    this.alleyGroup.add(leftNeon, rightNeon);
  }

  public getMood(): DreamworldMood {
    return DREAMWORLD_MOODS['neon-bar'];
  }

  public update(ctx: DreamworldUpdateContext): void {
    const { elapsed, blend, audioEnergy, qualityScale } = ctx;
    if (blend <= 0.002) {
      this.root.visible = false;
      for (const l of this.neonLights) l.intensity = 0;
      return;
    }

    this.root.visible = true;
    const ease = smoothstep01(blend);
    const e = Math.max(0, Math.min(1, audioEnergy));

    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyMat.uniforms.uBlend.value = ease;
    this.skyMat.uniforms.uAudioEnergy.value = e;

    this.streetMat.uniforms.uTime.value = elapsed;
    this.streetMat.uniforms.uBlend.value = ease;
    this.streetMat.uniforms.uAudioEnergy.value = e;
    this.streetMesh.position.y = THREE.MathUtils.lerp(-0.04, -0.003, ease);

    this.towerMat.uniforms.uBlend.value = ease;
    this.alleyGroup.position.y = THREE.MathUtils.lerp(-1.1, 0.0, ease);
    this.alleyGroup.visible = ease > 0.04;

    // Gentle audio-reactive holographic signboard hum
    for (const s of this.signMats) {
      const hum = 0.94 + 0.06 * Math.sin(elapsed * 3.1 + s.phase);
      s.mat.emissiveIntensity = (s.baseIntensity + e * 0.55) * hum * ease;
    }
    this.neonLights.forEach((l, i) => {
      l.intensity = (2.8 + e * 1.35 + Math.sin(elapsed * 2.2 + i * 2.0) * 0.22) * ease;
    });

    // Rising glowing alley steam plumes
    for (const st of this.steamPlanes) {
      const cycle = (elapsed * st.speed + st.phase) % 1.0;
      st.mesh.position.y = st.baseY + cycle * 2.8;
      const env = Math.sin(cycle * Math.PI);
      (st.mesh.material as THREE.MeshBasicMaterial).opacity = st.baseOpacity * env * ease;
    }

    this.rainMat.uniforms.uTime.value = elapsed;
    this.rainMat.uniforms.uBlend.value = ease;
    (this.rainMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(
      this.rainTotal * Math.max(0.45, qualityScale)
    );
  }

  public dispose(): void {
    disposeSubtree(this.root);
  }
}
