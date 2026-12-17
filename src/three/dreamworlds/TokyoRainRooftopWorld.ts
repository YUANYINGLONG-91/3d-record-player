import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  DREAMWORLD_MOODS,
  type DreamworldMood,
  type DreamworldUpdateContext,
  type IDreamworldScene,
} from './DreamworldTypes';
import {
  createMistCloudTexture,
  createSeededRandom,
  createSoftGlowSpriteTexture,
  disposeSubtree,
  smoothstep01,
} from './DreamworldUtils';

const TOKYO_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TOKYO_SKY_FRAG = /* glsl */ `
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
    float h = clamp(dir.y, -0.2, 1.0);

    // Rainy midnight Tokyo steel-slate overcast cloud deck
    vec3 cityHorizon = vec3(0.065, 0.095, 0.155);
    vec3 rainCloud = vec3(0.035, 0.055, 0.098);
    vec3 nightZenith = vec3(0.015, 0.025, 0.052);

    vec3 col = mix(cityHorizon, rainCloud, smoothstep(-0.04, 0.28, h));
    col = mix(col, nightZenith, smoothstep(0.24, 0.85, h));

    // Rolling overcast storm clouds lit from underneath by Tokyo city glow
    vec2 cUv = dir.xz / (abs(dir.y) + 0.25) * 1.1;
    float clouds = fbm(cUv + vec2(uTime * 0.018, -uTime * 0.01));
    col += vec3(0.075, 0.11, 0.18) * clouds * smoothstep(-0.02, 0.35, h) * smoothstep(0.85, 0.15, h);

    // Iconic warm amber-orange atmospheric halo rising behind Tokyo Tower on the right skyline!
    vec3 towerDir = normalize(vec3(0.36, 0.15, -0.92));
    float tDot = max(0.0, dot(dir, towerDir));
    float towerGlow = pow(tDot, 7.0) * 0.42 + pow(tDot, 22.0) * 0.36;
    col += vec3(1.0, 0.48, 0.18) * towerGlow * (0.72 + clouds * 0.45 + uAudioEnergy * 0.12);

    // Subtle cool blue-cyan metropolitan bounce on left skyline
    vec3 leftCityDir = normalize(vec3(-0.45, 0.08, -0.88));
    float lDot = max(0.0, dot(dir, leftCityDir));
    col += vec3(0.22, 0.45, 0.82) * pow(lDot, 6.0) * 0.18;

    gl_FragColor = vec4(col, uBlend);
  }
`;

const WET_ROOFTOP_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WET_ROOFTOP_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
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

  // Animated raindrop circular ripples expanding across wet rooftop puddles
  float rainRipples(vec2 uv, float t) {
    vec2 cell = floor(uv);
    vec2 gv = fract(uv) - 0.5;
    float acc = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 id = cell + o;
        float h1 = hash(id);
        float h2 = hash(id + 19.3);
        float life = fract(t * (0.55 + h1 * 0.45) + h2);
        vec2 center = o + (vec2(h1, h2) - 0.5) * 0.65;
        float d = length(gv - center);
        float radius = life * 0.48;
        float ring = exp(-pow((d - radius) / 0.032, 2.0)) * (1.0 - life) * smoothstep(0.0, 0.12, life);
        acc += ring;
      }
    }
    return clamp(acc, 0.0, 1.0);
  }

  void main() {
    if (uBlend <= 0.002) discard;

    vec2 p = vWorldPos.xz;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Architectural dark slate rooftop paving slabs (1.2m grid)
    vec2 tileUv = p * 0.85;
    vec2 grid = abs(fract(tileUv - 0.5) - 0.5) / 0.025;
    float grout = 1.0 - clamp(min(grid.x, grid.y), 0.0, 1.0);

    float puddleNoise = noise(p * 0.42 + 2.1) * 0.65 + noise(p * 1.15) * 0.35;
    float wetness = smoothstep(0.34, 0.66, puddleNoise);

    float ripples = rainRipples(p * 1.35, uTime) * wetness;
    vec3 N = normalize(vec3(
      (noise(p * 4.5 + uTime * 0.2) - 0.5) * 0.08 + ripples * 0.16,
      1.0,
      (noise(p * 4.5 - uTime * 0.2 + 9.0) - 0.5) * 0.08 + ripples * 0.16
    ));

    float ndv = max(0.0, dot(N, V));
    float fresnel = mix(0.12, 0.78, wetness) * pow(1.0 - ndv, 2.6) + wetness * 0.22;

    // Dark wet slate base
    vec3 slate = vec3(0.032, 0.038, 0.052) * (1.0 - grout * 0.45);

    // Reflected Tokyo rainy skyline glow (warm amber Tokyo Tower shimmer on right, cool rain-blue on left!)
    float towerRefl = exp(-pow((p.x - 2.9) / 3.8, 2.0)) * smoothstep(5.0, -4.5, p.y);
    float blueRefl = exp(-pow((p.x + 2.6) / 4.2, 2.0)) * smoothstep(5.0, -4.5, p.y);
    vec3 skyRefl = vec3(0.06, 0.11, 0.21)
                 + vec3(0.95, 0.44, 0.14) * towerRefl * (0.48 + uAudioEnergy * 0.14)
                 + vec3(0.24, 0.50, 0.92) * blueRefl * 0.34;

    vec3 col = mix(slate, skyRefl, clamp(fresnel, 0.0, 0.92));
    // Specular silver-amber glint along expanding raindrop ripple crests
    col += mix(vec3(0.55, 0.72, 1.0), vec3(1.0, 0.64, 0.34), towerRefl) * ripples * 0.34;

    // Warm grounding shadow under credenza
    vec2 sd = abs(p - vec2(0.0, 0.05));
    float underShelf = smoothstep(3.2, 2.3, sd.x) * smoothstep(1.05, 0.45, sd.y);
    col *= mix(1.0, 0.42, underShelf);

    gl_FragColor = vec4(col, uBlend);
  }
`;

const SKYSCRAPER_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vNormalW;
  varying float vSeed;
  void main() {
    vLocalPos = position;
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

const SKYSCRAPER_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vNormalW;
  varying float vSeed;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    if (uBlend <= 0.002) discard;

    // Architectural dark reflective midnight glass & steel curtain wall
    vec3 n = normalize(vNormalW);
    float isRoof = step(0.65, n.y);
    vec3 shell = mix(vec3(0.014, 0.022, 0.042), vec3(0.012, 0.016, 0.028), isRoof);

    // Subtle rainy glass skylight reflection & tower horizon spill on facades
    float rim = max(0.0, dot(n, normalize(vec3(0.45, 0.55, 0.65))));
    shell += vec3(0.024, 0.040, 0.075) * rim;
    float towerSpill = exp(-length(vWorldPos.xz - vec2(7.6, -20.5)) * 0.06);
    shell += vec3(0.14, 0.06, 0.02) * towerSpill * 0.45;

    // Fine modern Tokyo high-rise panoramic ribbon window grids (sleek glass mullions!)
    if (isRoof < 0.5) {
      float wallCoord = abs(n.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
      vec2 gridUv = vec2(wallCoord * 3.85, vWorldPos.y * 2.65);
      vec2 cell = floor(gridUv);
      vec2 f = fract(gridUv);

      // Sleek architectural horizontal ribbon windows with fine vertical mullions
      float mullionX = step(0.10, f.x) * step(f.x, 0.90);
      float spandrelY = step(0.28, f.y) * step(f.y, 0.78);
      float pane = mullionX * spandrelY;

      float floorBand = hash(vec2(cell.y, floor(vSeed * 90.0)));
      float suiteGroup = floor(cell.x * 0.35);
      float suiteLit = hash(vec2(suiteGroup, cell.y) + floor(vSeed * 140.0));
      float paneVar = hash(cell + floor(vSeed * 70.0));

      // Realistic Shinjuku/Minato office bands: clusters of glowing office suites + occasional late-night desks
      float isLit = step(0.68, suiteLit * 0.65 + floorBand * 0.45) * step(0.22, paneVar) * pane;
      // Subtle vertical blinds & interior brightness gradient inside each pane
      float interiorShade = (0.55 + 0.45 * paneVar) * (0.72 + 0.28 * smoothstep(0.28, 0.78, f.y));

      vec3 warmOffice = vec3(1.0, 0.84, 0.58);
      vec3 coolOffice = vec3(0.68, 0.88, 1.0);
      vec3 amberAccent = vec3(1.0, 0.60, 0.28);
      vec3 wCol = mix(coolOffice, warmOffice, step(0.42, hash(vec2(suiteGroup, cell.y) + 13.7)));
      wCol = mix(wCol, amberAccent, step(0.86, hash(cell + 51.2)));

      shell += wCol * isLit * interiorShade * 0.72;
    }

    // Rainy atmospheric height mist + distance fog
    float dist = length(vWorldPos.xz);
    float distFog = smoothstep(13.0, 52.0, dist);
    float lowMist = smoothstep(-2.0, -14.0, vWorldPos.y) * 0.72;
    vec3 col = mix(shell, uFogColor, clamp(distFog + lowMist, 0.0, 0.95));

    gl_FragColor = vec4(col, uBlend);
  }
`;

const RAIN_STREAK_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aOffset;
  attribute float aSpeed;
  varying float vAlpha;
  void main() {
    vec3 pos = position;
    // Slight wind slant matching Tokyo rainstorm
    pos.x += pos.y * 0.08;
    float fallY = mod(aOffset.y - uTime * aSpeed, 17.0) - 2.0;
    vec3 worldCenter = vec3(aOffset.x + (15.0 - fallY) * 0.04, fallY, aOffset.z);
    vec4 mvPos = viewMatrix * modelMatrix * vec4(worldCenter, 1.0);
    // Billboard streak horizontally toward camera while keeping vertical raindrop length
    mvPos.xy += pos.xy;
    vAlpha = smoothstep(-1.5, 1.2, fallY) * smoothstep(15.0, 11.5, fallY);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RAIN_STREAK_FRAG = /* glsl */ `
  precision highp float;
  uniform float uBlend;
  varying float vAlpha;
  void main() {
    if (uBlend <= 0.002) discard;
    gl_FragColor = vec4(0.72, 0.85, 1.0, vAlpha * 0.16 * uBlend);
  }
`;

export class TokyoRainRooftopWorld implements IDreamworldScene {
  public readonly id = 'tokyo-rain' as const;
  public readonly root = new THREE.Group();

  private cityGroup = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private rooftopMat: THREE.ShaderMaterial;
  private rooftopMesh: THREE.Mesh;
  private skyscraperMat: THREE.ShaderMaterial;
  private rainMat: THREE.ShaderMaterial;
  private rainMesh: THREE.Mesh;
  private rainTotalInstances = 340;
  private towerGlowMat: THREE.MeshStandardMaterial;
  private beaconMat: THREE.MeshBasicMaterial;
  private towerLight: THREE.PointLight;
  private mistPlanes: Array<{ mesh: THREE.Mesh; baseX: number; speed: number; phase: number; baseOpacity: number }> = [];

  constructor() {
    this.root.name = 'dreamworld-tokyo-rain-rooftop';
    this.root.visible = false;

    const rnd = createSeededRandom(1050011);

    // 1. Overcast Rainy Midnight Tokyo Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
      vertexShader: TOKYO_SKY_VERT,
      fragmentShader: TOKYO_SKY_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 32), this.skyMat);
    skyDome.renderOrder = -10;
    this.root.add(skyDome);

    // 2. Rain-Slicked High-Rise Rooftop Sanctuary Deck (y = -0.003)
    const deckGeo = new THREE.PlaneGeometry(14.4, 11.2, 1, 1);
    deckGeo.rotateX(-Math.PI / 2);
    this.rooftopMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
      vertexShader: WET_ROOFTOP_VERT,
      fragmentShader: WET_ROOFTOP_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.rooftopMesh = new THREE.Mesh(deckGeo, this.rooftopMat);
    this.rooftopMesh.position.set(0, -0.003, 0.2);
    this.root.add(this.rooftopMesh);

    this.root.add(this.cityGroup);

    // Architectural Rooftop Curb, Glass Parapet Balustrade & Subtle Warm Perimeter LEDs
    this.buildRooftopParapet();

    // 3. Dense 3D Tokyo Skyscraper Skyline (76 instanced towers with procedural lit windows!)
    this.skyscraperMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uFogColor: { value: new THREE.Color(DREAMWORLD_MOODS['tokyo-rain'].fogColor) },
      },
      vertexShader: SKYSCRAPER_VERT,
      fragmentShader: SKYSCRAPER_FRAG,
      transparent: true,
      depthWrite: true,
    });

    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#ff3838' });
    this.buildSkylineTowers(rnd);

    // 4. Hero Sculpted Tokyo Tower Landmark (right skyline vista matching tokyo-rain.jpg!)
    this.towerGlowMat = new THREE.MeshStandardMaterial({
      color: '#ff9044',
      emissive: '#ff5d14',
      emissiveIntensity: 2.1,
      roughness: 0.35,
      metalness: 0.4,
    });
    this.towerLight = new THREE.PointLight('#ff6a22', 0, 26, 1.3);
    this.buildTokyoTower(7.6, -9.2, -20.5);

    // 5. Drifting Rain-Mist Clouds wrapping mid-skyscrapers
    const mistTex = createMistCloudTexture();
    for (let i = 0; i < 12; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: i % 3 === 0 ? '#6e5248' : '#32486c',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const w = 12.0 + rnd() * 14.0;
      const mPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.45), mMat);
      const mx = (rnd() - 0.5) * 40.0;
      mPlane.position.set(mx, 2.0 + rnd() * 6.5, -11.0 - rnd() * 20.0);
      this.mistPlanes.push({
        mesh: mPlane,
        baseX: mx,
        speed: 0.14 + rnd() * 0.2,
        phase: rnd() * Math.PI * 2,
        baseOpacity: 0.14 + rnd() * 0.12,
      });
      this.root.add(mPlane);
    }

    // 6. GPU-Animated 3D Slanting Delicate Tokyo Drizzle Rain Curtain
    const baseStreak = new THREE.PlaneGeometry(0.0065, 0.68);
    const rainGeo = new THREE.InstancedBufferGeometry();
    rainGeo.index = baseStreak.index;
    rainGeo.attributes.position = baseStreak.attributes.position;
    const offsets = new Float32Array(this.rainTotalInstances * 3);
    const speeds = new Float32Array(this.rainTotalInstances);
    for (let i = 0; i < this.rainTotalInstances; i++) {
      offsets[i * 3] = (rnd() - 0.5) * 26.0;
      offsets[i * 3 + 1] = rnd() * 17.0;
      offsets[i * 3 + 2] = -14.0 + rnd() * 22.0;
      speeds[i] = 11.5 + rnd() * 7.5;
    }
    rainGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    rainGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    rainGeo.instanceCount = this.rainTotalInstances;
    baseStreak.dispose();

    this.rainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
      },
      vertexShader: RAIN_STREAK_VERT,
      fragmentShader: RAIN_STREAK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.rainMesh = new THREE.Mesh(rainGeo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.root.add(this.rainMesh);
  }

  private buildRooftopParapet(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#171b24',
      roughness: 0.72,
      metalness: 0.12,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#252b36',
      roughness: 0.34,
      metalness: 0.82,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#8ab4e8',
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const stripLedMat = new THREE.MeshStandardMaterial({
      color: '#ffd8a8',
      emissive: '#ff9640',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });

    // Architectural concrete rooftop slab thickness edge
    const backCurb = new THREE.Mesh(new RoundedBoxGeometry(14.6, 0.24, 0.28, 2, 0.02), concreteMat);
    backCurb.position.set(0, 0.08, -5.25);
    this.cityGroup.add(backCurb);

    const backLed = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.02, 0.02), stripLedMat);
    backLed.position.set(0, 0.05, -5.09);
    this.cityGroup.add(backLed);

    // Back minimalist tempered glass balustrade + brushed dark steel handrail
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.92, 0.025), glassMat);
    backGlass.position.set(0, 0.65, -5.25);
    this.cityGroup.add(backGlass);

    const backRail = new THREE.Mesh(new RoundedBoxGeometry(14.5, 0.045, 0.06, 2, 0.01), steelMat);
    backRail.position.set(0, 1.13, -5.25);
    this.cityGroup.add(backRail);

    const postGeo = new THREE.BoxGeometry(0.05, 0.96, 0.05);
    for (let x = -7.0; x <= 7.05; x += 2.33) {
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(x, 0.65, -5.25);
      this.cityGroup.add(post);
    }

    // Left & Right side rooftop parapets
    for (const side of [-1, 1]) {
      const sx = side * 7.18;
      const sideCurb = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.24, 11.4, 2, 0.02), concreteMat);
      sideCurb.position.set(sx, 0.08, 0.3);
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.92, 11.0), glassMat);
      sideGlass.position.set(sx, 0.65, 0.3);
      const sideRail = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.045, 11.3, 2, 0.01), steelMat);
      sideRail.position.set(sx, 1.13, 0.3);
      this.cityGroup.add(sideCurb, sideGlass, sideRail);
    }
  }

  private buildSkylineTowers(rnd: () => number): void {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    unitBox.translate(0, 0.5, 0);

    const towers: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; beacon: boolean }> = [];

    // Dramatic foreground left & right skyscrapers framing the rooftop terrace
    const heroFlanks: Array<[number, number, number, number, number]> = [
      [-13.5, -10.5, 5.2, 30.0, 5.0],
      [-17.5, -16.5, 6.4, 34.5, 5.8],
      [-10.2, -16.0, 4.4, 24.5, 4.4],
      [-12.8, -2.5, 4.8, 26.0, 5.2],
      [14.2, -10.0, 5.4, 31.5, 5.2],
      [18.2, -16.2, 6.2, 35.0, 5.8],
      [12.6, -2.8, 4.6, 25.0, 5.0],
      [-5.6, -22.5, 4.6, 26.5, 4.6],
      [2.2, -26.5, 4.8, 25.0, 4.6],
    ];
    for (const [x, z, w, h, d] of heroFlanks) {
      towers.push({ x, y: -15.5, z, w, h, d, beacon: h > 27 });
    }

    // Deep multi-layered metropolitan skyline wrapping behind & around the terrace
    for (let i = 0; i < 68; i++) {
      const angle = -Math.PI * 0.92 + rnd() * Math.PI * 1.84;
      const dist = 16.5 + rnd() * 30.0;
      const x = Math.sin(angle) * dist;
      const z = -Math.cos(angle) * dist - 4.0;
      // Keep rooftop footprint clear
      if (Math.abs(x) < 9.5 && z > -12.0) continue;
      // Keep Tokyo Tower silhouette pocket clear!
      if (Math.hypot(x - 7.6, z + 20.5) < 4.5) continue;
      // Keep central lower-sky sightline behind giant vinyl airy (lower buildings directly dead-center)
      const isCenterCorridor = Math.abs(x) < 4.2 && z < -10.0;
      const w = 2.6 + rnd() * 4.2;
      const d = 2.6 + rnd() * 4.2;
      const h = isCenterCorridor ? 14.0 + rnd() * 9.5 : 16.5 + rnd() * 21.5;
      towers.push({ x, y: -16.5, z, w, h, d, beacon: h > 28 && rnd() > 0.35 });
    }

    const inst = new THREE.InstancedMesh(unitBox, this.skyscraperMat, towers.length);
    const dummy = new THREE.Object3D();
    const beaconPositions: THREE.Vector3[] = [];

    towers.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(t.w, t.h, t.d);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      if (t.beacon) {
        beaconPositions.push(new THREE.Vector3(t.x, t.y + t.h + 0.35, t.z));
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    this.cityGroup.add(inst);

    // Pulsing red rooftop aviation warning beacons
    if (beaconPositions.length > 0) {
      const bGeo = new THREE.SphereGeometry(0.11, 8, 8);
      const bInst = new THREE.InstancedMesh(bGeo, this.beaconMat, beaconPositions.length);
      beaconPositions.forEach((bp, idx) => {
        dummy.position.copy(bp);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);
      });
      bInst.instanceMatrix.needsUpdate = true;
      this.cityGroup.add(bInst);
    }
  }

  private buildTokyoTower(x: number, baseY: number, z: number): void {
    const tower = new THREE.Group();
    tower.name = 'hero-tokyo-tower';
    tower.position.set(x, baseY, z);
    tower.rotation.y = Math.PI * 0.25;

    const orangeLatticeMat = this.towerGlowMat;
    const whiteLatticeMat = new THREE.MeshStandardMaterial({
      color: '#ffebd8',
      emissive: '#ff9644',
      emissiveIntensity: 1.55,
      roughness: 0.32,
      metalness: 0.35,
    });
    const darkDeckSteelMat = new THREE.MeshStandardMaterial({
      color: '#1b161a',
      roughness: 0.42,
      metalness: 0.78,
    });
    const deckWindowMat = new THREE.MeshStandardMaterial({
      color: '#fff4dc',
      emissive: '#ffae4c',
      emissiveIntensity: 2.6,
      roughness: 0.2,
    });

    const totalH = 19.6;
    const radiusAt = (y: number): number => {
      const t = Math.max(0, Math.min(1, y / totalH));
      return 3.15 * Math.pow(1 - t, 1.62) + 0.19;
    };

    // 4 Sleek Sculpted Eiffel-Curved Corner Lattice Ribs
    for (let leg = 0; leg < 4; leg++) {
      const a = (leg / 4) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 12; s++) {
        const y = (s / 12) * totalH;
        const r = radiusAt(y);
        pts.push(new THREE.Vector3(cx * r, y, cz * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.068, 8, false), orangeLatticeMat);
      tower.add(rib);
    }

    // Authentic Horizontal Ring Girders & Delicate Diagonal X-Lattice Cross-Bracing across all 4 faces!
    const strutGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.0, 6);
    const addStrut = (p1: THREE.Vector3, p2: THREE.Vector3, mat: THREE.Material) => {
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const dir = p2.clone().sub(p1);
      const len = dir.length();
      const mesh = new THREE.Mesh(strutGeo, mat);
      mesh.position.copy(mid);
      mesh.scale.set(1, len, 1);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      tower.add(mesh);
    };

    const tiers = [1.8, 3.8, 5.8, 7.8, 9.6, 11.4, 13.0, 14.5, 16.2, 17.8, 19.4];
    for (let ti = 0; ti < tiers.length; ti++) {
      const y0 = tiers[ti];
      const r0 = radiusAt(y0);
      const tierMat = ti % 3 === 1 ? whiteLatticeMat : orangeLatticeMat;

      for (let f = 0; f < 4; f++) {
        const a0 = (f / 4) * Math.PI * 2;
        const a1 = ((f + 1) / 4) * Math.PI * 2;
        const bl = new THREE.Vector3(Math.cos(a0) * r0, y0, Math.sin(a0) * r0);
        const br = new THREE.Vector3(Math.cos(a1) * r0, y0, Math.sin(a1) * r0);
        addStrut(bl, br, tierMat);

        if (ti < tiers.length - 1) {
          const y1 = tiers[ti + 1];
          const r1 = radiusAt(y1);
          const tl = new THREE.Vector3(Math.cos(a0) * r1, y1, Math.sin(a0) * r1);
          const tr = new THREE.Vector3(Math.cos(a1) * r1, y1, Math.sin(a1) * r1);
          // Crisp X-truss diagonal bracing!
          addStrut(bl, tr, tierMat);
          addStrut(br, tl, tierMat);
        }
      }
    }

    // Sleek Double-Tier Main Observatory Deck (y = 10.3): dark steel frame + twin glowing panoramic glass window slits!
    const mainFrame = new THREE.Mesh(new RoundedBoxGeometry(2.02, 0.72, 2.02, 2, 0.05), darkDeckSteelMat);
    mainFrame.position.y = 10.3;
    const mainWinLower = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.16, 2.06), deckWindowMat);
    mainWinLower.position.y = 10.14;
    const mainWinUpper = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.14, 2.06), deckWindowMat);
    mainWinUpper.position.y = 10.46;
    tower.add(mainFrame, mainWinLower, mainWinUpper);

    // Sleek Top Observatory Deck (y = 15.2): dark steel + radiant horizontal glass band
    const topFrame = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.56, 1.06, 2, 0.04), darkDeckSteelMat);
    topFrame.position.y = 15.2;
    const topWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.17, 1.1), deckWindowMat);
    topWin.position.y = 15.2;
    tower.add(topFrame, topWin);

    // Slender Striped Red-and-White Broadcasting Antenna Spire
    const spireLower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 2.2, 10), whiteLatticeMat);
    spireLower.position.y = totalH + 1.0;
    const spireUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.08, 2.6, 10), orangeLatticeMat);
    spireUpper.position.y = totalH + 3.2;
    tower.add(spireLower, spireUpper);

    // Soft atmospheric rain-halo sprite radiating behind Tokyo Tower
    const haloTex = createSoftGlowSpriteTexture(
      'rgba(255, 162, 78, 0.48)',
      'rgba(255, 96, 36, 0.16)',
      'rgba(255, 72, 18, 0.0)'
    );
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 18),
      new THREE.MeshBasicMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(0, 12.2, -1.0);
    halo.rotation.y = -Math.PI * 0.25;
    tower.add(halo);

    this.towerLight.position.set(x, baseY + 12.5, z + 3.0);
    this.cityGroup.add(tower, this.towerLight);
  }

  public getMood(): DreamworldMood {
    return DREAMWORLD_MOODS['tokyo-rain'];
  }

  public update(ctx: DreamworldUpdateContext): void {
    const { elapsed, blend, audioEnergy, qualityScale } = ctx;
    if (blend <= 0.002) {
      this.root.visible = false;
      this.towerLight.intensity = 0;
      return;
    }

    this.root.visible = true;
    const ease = smoothstep01(blend);
    const e = Math.max(0, Math.min(1, audioEnergy));

    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyMat.uniforms.uBlend.value = ease;
    this.skyMat.uniforms.uAudioEnergy.value = e;

    this.rooftopMat.uniforms.uTime.value = elapsed;
    this.rooftopMat.uniforms.uBlend.value = ease;
    this.rooftopMat.uniforms.uAudioEnergy.value = e;
    this.rooftopMesh.position.y = THREE.MathUtils.lerp(-0.04, -0.003, ease);

    this.skyscraperMat.uniforms.uTime.value = elapsed;
    this.skyscraperMat.uniforms.uBlend.value = ease;

    this.cityGroup.position.y = THREE.MathUtils.lerp(-1.2, 0.0, ease);
    this.cityGroup.visible = ease > 0.04;

    // Gentle Tokyo Tower warm landmark glow & aviation beacon pulse
    this.towerGlowMat.emissiveIntensity = (2.0 + e * 0.45) * ease;
    this.towerLight.intensity = (3.8 + e * 1.2) * ease;
    const beaconBlink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2.4), 3.0);
    this.beaconMat.color.setRGB(1.0 * beaconBlink, 0.16 * beaconBlink, 0.16 * beaconBlink);

    // Drifting urban rain-cloud mist
    for (const m of this.mistPlanes) {
      m.mesh.position.x = m.baseX + Math.sin(elapsed * m.speed + m.phase) * 3.0;
      (m.mesh.material as THREE.MeshBasicMaterial).opacity = m.baseOpacity * ease;
    }

    // GPU-driven 3D rain curtain
    this.rainMat.uniforms.uTime.value = elapsed;
    this.rainMat.uniforms.uBlend.value = ease;
    (this.rainMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(
      this.rainTotalInstances * Math.max(0.45, qualityScale)
    );
  }

  public dispose(): void {
    disposeSubtree(this.root);
  }
}
