import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AlbumPalette, AlbumRecord, VinylFinish } from '../types/album';
import { getBrushedMetalTextures } from './ProceduralTextures';
import { createVinylDiscMaterial } from './VinylRecordModel';

const COSMOS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const COSMOS_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uAudioEnergy;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform float uDreamworld;
  uniform vec3 uVeilTint;
  uniform float uVeilStrength;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    if (uOpacity <= 0.002) discard;

    vec2 uv = vUv;
    vec2 center = vec2(0.50, 0.57);

    // Dreamworld Mode: zero opaque sky blockage! Renders ONLY an ultra-feathered localized
    // atmospheric contrast halo directly behind the spinning vinyl & floating 3D lyrics!
    if (uDreamworld > 0.5) {
      vec2 rel = (uv - center) * vec2(2.65, 2.25);
      float r = length(rel);
      float veilAlpha = exp(-r * r * 2.65) * uVeilStrength * uOpacity;
      float accentGlow = exp(-r * r * 6.2) * (0.14 + uAudioEnergy * 0.12) * uOpacity;
      if (veilAlpha + accentGlow <= 0.003) discard;

      vec3 veilCol = mix(uVeilTint, uPrimary * 0.18 + uAccent * 0.14, exp(-r * r * 5.0) * 0.42);
      gl_FragColor = vec4(max(veilCol, vec3(0.0)), clamp(veilAlpha + accentGlow * 0.45, 0.0, 0.68));
      return;
    }

    // Classic Obsidian Stage Mode (v5.3.2): Deep velvet midnight obsidian sky
    vec3 deepBase = vec3(0.009, 0.009, 0.013);
    vec3 col = mix(deepBase, uPrimary * 0.08, 0.25);

    vec2 cObs = vec2(0.50, 0.64);
    float dMain = length((uv - cObs) * vec2(1.38, 1.04));
    float haloOuter = exp(-dMain * dMain * 3.4) * (0.28 + uAudioEnergy * 0.16);
    float haloInner = exp(-dMain * dMain * 9.5) * (0.16 + uAudioEnergy * 0.12);

    col += uPrimary * haloOuter * 0.44;
    col += uAccent * haloInner * 0.34;

    float wave = sin(uv.x * 3.4 + uTime * 0.14) * cos(uv.y * 2.6 - uTime * 0.11);
    col += mix(uPrimary, uAccent, 0.45) * max(0.0, wave) * 0.015;

    float botFade = smoothstep(0.08, 0.40, uv.y);
    float sideFade = smoothstep(0.0, 0.16, uv.x) * smoothstep(1.0, 0.84, uv.x);
    col *= mix(0.24, 1.0, botFade * sideFade);

    float grain = (hash21(uv * 1100.0 + fract(uTime * 0.08)) - 0.5) * 0.0035;
    col += grain;

    gl_FragColor = vec4(max(col, vec3(0.0)), uOpacity);
  }
`;

// Generous NetEase Cloud Music style circular album cover right inside the spinning black vinyl!
const HERO_OUTER_R = 0.485;
const HERO_COVER_R = 0.312; // ~64% diameter iconic NetEase Cloud Music circular HD cover art
const HERO_SPINDLE_R = 0.0155;

function createHeroDiscGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(HERO_SPINDLE_R, 0.0),
    new THREE.Vector2(HERO_SPINDLE_R, 0.0042),
    new THREE.Vector2(HERO_COVER_R + 0.002, 0.0042),
    new THREE.Vector2(HERO_COVER_R + 0.006, 0.0028),
    new THREE.Vector2(0.464, 0.0027),
    new THREE.Vector2(0.472, 0.0038),
    new THREE.Vector2(0.4815, 0.0036),
    new THREE.Vector2(0.4846, 0.0017),
    new THREE.Vector2(HERO_OUTER_R, 0.0),
    new THREE.Vector2(0.4846, -0.0017),
    new THREE.Vector2(0.4815, -0.0036),
    new THREE.Vector2(0.472, -0.0038),
    new THREE.Vector2(0.464, -0.0027),
    new THREE.Vector2(HERO_COVER_R + 0.006, -0.0028),
    new THREE.Vector2(HERO_COVER_R + 0.002, -0.0042),
    new THREE.Vector2(HERO_SPINDLE_R, -0.0042),
    new THREE.Vector2(HERO_SPINDLE_R, 0.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 192);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + x / (HERO_OUTER_R * 2), 0.5 + z / (HERO_OUTER_R * 2));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Circular center artwork disc with exact planar UVs mapping the full square HD album cover
 * cleanly into a crisp circle right on top of the spinning 180g vinyl record.
 */
function createCircularCoverGeometry(innerR: number, outerR: number): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, 128, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, 0.5 + x / (outerR * 2), 0.5 + y / (outerR * 2));
  }
  uv.needsUpdate = true;
  return geo;
}

function createStarMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 250, 232, 1)');
  g.addColorStop(0.32, 'rgba(248, 218, 162, 0.62)');
  g.addColorStop(1, 'rgba(248, 218, 162, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFeatheredHaloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 54, 128, 128, 126);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  g.addColorStop(0.34, 'rgba(255, 244, 216, 0.48)');
  g.addColorStop(0.58, 'rgba(255, 222, 170, 0.20)');
  g.addColorStop(0.82, 'rgba(255, 200, 130, 0.05)');
  g.addColorStop(1.0, 'rgba(255, 200, 130, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Calibrates the monumental tilted Hero Vinyl LP material so its angled face preserves
 * rich jet-black 180g PVC depth with sharp anisotropic micro-groove bowtie highlights.
 */
function tuneHeroDiscMaterial(mat: THREE.MeshPhysicalMaterial, finish: VinylFinish): THREE.MeshPhysicalMaterial {
  mat.clearcoat = 0.48;
  mat.clearcoatRoughness = 0.15;
  mat.reflectivity = 0.68;
  mat.anisotropy = 0.94;
  if (finish === 'black-180g') {
    mat.color.set('#060608');
    mat.roughness = 0.3;
    mat.metalness = 0.05;
    mat.envMapIntensity = 0.24;
  } else {
    mat.envMapIntensity = 0.44;
  }
  mat.needsUpdate = true;
  return mat;
}

/**
 * Centered NetEase-Cloud-Music-inspired Monumental 3D Spinning Vinyl Centerpiece.
 * Displays the real playing song's ultra-HD circular album cover directly inside the glossy
 * micro-grooved 180g spinning vinyl record (no separate side jacket!), so MineRadio-style
 * 3D spatial floating lyrics float gracefully right across the rotating record while the
 * lower walnut credenza shelf remains 100% crisp and clickable!
 */
export class HeroVinylBackdrop3D {
  public readonly root = new THREE.Group();

  private cosmosMat: THREE.ShaderMaterial;
  private cosmosMesh: THREE.Mesh;

  private stageRig = new THREE.Group();
  private deckGroup = new THREE.Group();
  private platterGroup = new THREE.Group();
  private tonearmPivot = new THREE.Group();
  private tonearmLiftGroup = new THREE.Group();

  private discMat: THREE.MeshPhysicalMaterial;
  private discMesh: THREE.Mesh;
  private coverArtMat: THREE.MeshPhysicalMaterial;
  private coverArtMesh: THREE.Mesh;
  private underGlowMat: THREE.MeshBasicMaterial;
  private pulseRingMat: THREE.MeshBasicMaterial;
  private pulseRingMesh: THREE.Mesh;
  private strobeLedMat: THREE.MeshStandardMaterial;

  private heroSpotLight: THREE.PointLight;
  private heroRimLight: THREE.PointLight;
  private coverFillLight: THREE.PointLight;

  private starPoints: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private starBasePos: Float32Array;

  private currentFinish: VinylFinish = 'black-180g';
  private targetPrimary = new THREE.Color('#241c17');
  private targetAccent = new THREE.Color('#e09f3e');
  private livePrimary = new THREE.Color('#241c17');
  private liveAccent = new THREE.Color('#e09f3e');

  private spinRate = 0;
  private armAngle = 0;
  private armLift = 0.055;
  private coverPulse = 0;
  private elapsed = 0;
  private dreamworldMode = true;

  constructor() {
    this.root.name = 'hero-vinyl-stage-backdrop';
    this.root.visible = false;

    const metalMaps = getBrushedMetalTextures();

    // 1. Deep Obsidian-Velvet Cover-Tinted Atmospheric Sky Backdrop (or Dreamworld Localized Soft Contrast Veil)
    this.cosmosMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uAudioEnergy: { value: 0 },
        uPrimary: { value: this.livePrimary.clone() },
        uAccent: { value: this.liveAccent.clone() },
        uDreamworld: { value: 1.0 },
        uVeilTint: { value: new THREE.Color('#13211a') },
        uVeilStrength: { value: 0.38 },
      },
      vertexShader: COSMOS_VERTEX_SHADER,
      fragmentShader: COSMOS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    this.cosmosMesh = new THREE.Mesh(new THREE.PlaneGeometry(42, 28), this.cosmosMat);
    this.cosmosMesh.position.set(0, 4.6, -3.45);
    this.root.add(this.cosmosMesh);

    // 2. Centered Monumental Spinning Vinyl Turntable Rig (grand IMAX centerpiece above credenza)
    this.stageRig.position.set(0, 5.46, -1.96);
    this.root.add(this.stageRig);

    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8e97a3'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.0012,
      metalness: 0.9,
      roughness: 0.28,
      envMapIntensity: 0.65,
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#101116'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 0.58,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d6a752'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 0.82,
    });

    // Sculpted circular audiophile chassis base underneath the giant platter
    const basePts = [
      new THREE.Vector2(0, -0.044),
      new THREE.Vector2(0.542, -0.044),
      new THREE.Vector2(0.556, -0.032),
      new THREE.Vector2(0.556, -0.006),
      new THREE.Vector2(0.538, 0.002),
      new THREE.Vector2(0, 0.002),
    ];
    const plinthDisc = new THREE.Mesh(new THREE.LatheGeometry(basePts, 128), darkAnodizedMat);
    this.deckGroup.add(plinthDisc);

    // Precision satin-brass outer chassis hairline ring
    const chassisTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.548, 0.0052, 14, 128),
      brassMat
    );
    chassisTrim.rotation.x = Math.PI / 2;
    chassisTrim.position.y = -0.004;
    this.deckGroup.add(chassisTrim);

    // Feathered cover-palette ambient aura halo behind platter plinth
    this.underGlowMat = new THREE.MeshBasicMaterial({
      map: createFeatheredHaloTexture(),
      color: new THREE.Color('#e09f3e'),
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloRing = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.96), this.underGlowMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = -0.048;
    this.deckGroup.add(haloRing);

    // Delicate audio-reactive luminous outer resonance ring pulsing softly around the turntable rim
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffdca2'),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pulseRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.566, 0.573, 128), this.pulseRingMat);
    this.pulseRingMesh.rotation.x = -Math.PI / 2;
    this.pulseRingMesh.position.y = -0.012;
    this.deckGroup.add(this.pulseRingMesh);

    // Rotating Machined Direct-Drive Platter
    const platterPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.504, 0),
      new THREE.Vector2(0.508, 0.006),
      new THREE.Vector2(0.497, 0.026),
      new THREE.Vector2(0.488, 0.034),
      new THREE.Vector2(0.478, 0.036),
      new THREE.Vector2(0, 0.036),
    ];
    const platterMesh = new THREE.Mesh(new THREE.LatheGeometry(platterPts, 128), brushedMetalMat);
    this.platterGroup.add(platterMesh);

    // Dual-row 72-dot InstancedMesh machined stroboscope rim
    const strobeDotGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 0.003, 8);
    strobeDotGeo.rotateZ(Math.PI / 2);
    const strobeDotMat = new THREE.MeshStandardMaterial({
      color: '#dce4ef',
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 0.75,
    });
    const dotCount = 72;
    const strobeInst = new THREE.InstancedMesh(strobeDotGeo, strobeDotMat, dotCount * 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dotCount; i++) {
      const a = (i / dotCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 0.501, 0.012, Math.sin(a) * 0.501);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      strobeInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a + 0.043) * 0.495, 0.022, Math.sin(a + 0.043) * 0.495);
      dummy.scale.setScalar(0.75);
      dummy.updateMatrix();
      strobeInst.setMatrixAt(dotCount + i, dummy.matrix);
    }
    strobeInst.instanceMatrix.needsUpdate = true;
    this.platterGroup.add(strobeInst);

    // High-Precision 192-Segment Jet-Black 180g Vinyl LP with Procedural Micro-Grooves & Bowtie Anisotropy
    this.discMat = tuneHeroDiscMaterial(createVinylDiscMaterial(this.currentFinish), this.currentFinish);
    this.discMesh = new THREE.Mesh(createHeroDiscGeometry(), this.discMat);
    this.discMesh.position.y = 0.044;
    this.platterGroup.add(this.discMesh);

    // NetEase-Style Large Circular Ultra-HD Real-Song Album Cover RIGHT ON THE SPINNING VINYL!
    // Uses self-calibrated emissiveMap + low specular glare so blacks stay true ink-black & colors pop richly!
    this.coverArtMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#201c1a'),
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.26,
      roughness: 0.64,
      metalness: 0.01,
      clearcoat: 0.08,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.08,
    });
    this.coverArtMesh = new THREE.Mesh(
      createCircularCoverGeometry(HERO_SPINDLE_R + 0.002, HERO_COVER_R),
      this.coverArtMat
    );
    this.coverArtMesh.rotation.x = -Math.PI / 2;
    this.coverArtMesh.position.y = 0.0492;
    this.platterGroup.add(this.coverArtMesh);

    // Razor-thin precision-machined satin-brass bezel framing the circular album cover against black grooves
    const coverBezel = new THREE.Mesh(
      new THREE.TorusGeometry(HERO_COVER_R + 0.001, 0.0034, 12, 128),
      brassMat
    );
    coverBezel.rotation.x = Math.PI / 2;
    coverBezel.position.y = 0.0496;
    this.platterGroup.add(coverBezel);

    // Inner recessed vinyl pressing ring around minimalist spindle (never hides center of faces!)
    const spindleCollar = new THREE.Mesh(
      new THREE.TorusGeometry(HERO_SPINDLE_R + 0.004, 0.0028, 10, 48),
      brassMat
    );
    spindleCollar.rotation.x = Math.PI / 2;
    spindleCollar.position.y = 0.0505;
    this.platterGroup.add(spindleCollar);

    const spindleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.0155, 0.022, 28),
      brushedMetalMat
    );
    spindleCap.position.y = 0.056;
    this.platterGroup.add(spindleCap);

    this.deckGroup.add(this.platterGroup);

    // Subtle Strobe Indicator LED at lower-left rim
    this.strobeLedMat = new THREE.MeshStandardMaterial({
      color: '#ffaa38',
      emissive: '#ff8a00',
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const strobeTower = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.036, 16), darkAnodizedMat);
    strobeTower.position.set(-0.46, 0.018, 0.28);
    this.deckGroup.add(strobeTower);
    const strobeBulb = new THREE.Mesh(new THREE.SphereGeometry(0.008, 14, 14), this.strobeLedMat);
    strobeBulb.position.set(-0.448, 0.026, 0.27);
    this.deckGroup.add(strobeBulb);

    // Precision S-Shaped Brushed-Chrome Tonearm Mounted Upper-Right (tracks outer black grooves, never obscures cover art!)
    const armPod = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.116, 0.044, 48), darkAnodizedMat);
    armPod.position.set(0.52, -0.014, -0.30);
    this.deckGroup.add(armPod);
    const vtaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.013, 48), brushedMetalMat);
    vtaRing.position.set(0.52, 0.012, -0.30);
    this.deckGroup.add(vtaRing);

    this.tonearmPivot.position.set(0.52, 0.05, -0.30);
    const gimbalBase = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.039, 0.044, 32), brushedMetalMat);
    this.tonearmPivot.add(gimbalBase);
    const gimbalCap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 20), brassMat);
    gimbalCap.rotation.z = Math.PI / 2;
    gimbalCap.position.y = 0.012;
    this.tonearmPivot.add(gimbalCap);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, -0.14),
      new THREE.Vector3(0, 0.012, 0),
      new THREE.Vector3(0.012, 0.012, 0.24),
      new THREE.Vector3(-0.046, 0.011, 0.42),
      new THREE.Vector3(-0.10, 0.008, 0.56),
    ]);
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0072, 16, false), brushedMetalMat);
    this.tonearmLiftGroup.add(armTube);

    const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 36), brassMat);
    counterweight.rotation.x = Math.PI / 2;
    counterweight.position.set(0, 0.012, -0.112);
    this.tonearmLiftGroup.add(counterweight);

    const headshellGroup = new THREE.Group();
    headshellGroup.position.set(-0.106, 0.008, 0.576);
    headshellGroup.rotation.y = -0.34;
    const headshell = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.012, 0.072, 2, 0.003), darkAnodizedMat);
    headshellGroup.add(headshell);
    const cartridge = new THREE.Mesh(
      new RoundedBoxGeometry(0.024, 0.019, 0.034, 2, 0.003),
      new THREE.MeshStandardMaterial({ color: '#b42b24', metalness: 0.54, roughness: 0.25 })
    );
    cartridge.position.set(0, -0.011, 0.008);
    headshellGroup.add(cartridge);
    const cantilever = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0009, 0.014, 8), brushedMetalMat);
    cantilever.rotation.x = 0.55;
    cantilever.position.set(0, -0.023, 0.021);
    headshellGroup.add(cantilever);
    this.tonearmLiftGroup.add(headshellGroup);

    this.tonearmPivot.add(this.tonearmLiftGroup);
    this.deckGroup.add(this.tonearmPivot);

    // Centered, grand IMAX-scale upright-tilted spinning vinyl centerpiece!
    this.deckGroup.position.set(0, 0, 0);
    this.deckGroup.rotation.set(1.14, 0.0, 0.0);
    this.deckGroup.scale.setScalar(3.38);
    this.stageRig.add(this.deckGroup);

    // Sculpted 3-Point Leica Studio Lighting calibrated for the grand 3.38x vinyl centerpiece
    this.heroSpotLight = new THREE.PointLight('#ffedd8', 0, 16, 1.3);
    this.heroSpotLight.position.set(-4.0, 2.8, 2.8);
    this.stageRig.add(this.heroSpotLight);

    this.heroRimLight = new THREE.PointLight('#e09f3e', 0, 14, 1.35);
    this.heroRimLight.position.set(4.0, 1.9, 2.2);
    this.stageRig.add(this.heroRimLight);

    this.coverFillLight = new THREE.PointLight('#fff8ee', 0, 11, 1.55);
    this.coverFillLight.position.set(0.0, -0.4, 3.4);
    this.stageRig.add(this.coverFillLight);

    // 3. Subtle Deep-Space Ambient Starlight Motes across the wider elevated obsidian vista
    const moteCount = 96;
    const positions = new Float32Array(moteCount * 3);
    this.starBasePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const s = (i + 1) * 1.6180339;
      const x = Math.sin(s * 17.3) * 8.2;
      const y = 3.1 + Math.abs(Math.sin(s * 9.7)) * 5.2;
      const z = -3.15 + Math.cos(s * 13.1) * 1.2;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.starBasePos[i * 3] = x;
      this.starBasePos[i * 3 + 1] = y;
      this.starBasePos[i * 3 + 2] = z;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMat = new THREE.PointsMaterial({
      map: createStarMoteTexture(),
      size: 0.044,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.root.add(this.starPoints);
  }

  public setDreamworldVeil(enabled: boolean, tintHex = '#101815', strength = 0.36): void {
    this.dreamworldMode = enabled;
    this.cosmosMat.uniforms.uDreamworld.value = enabled ? 1.0 : 0.0;
    (this.cosmosMat.uniforms.uVeilTint.value as THREE.Color).set(tintHex);
    this.cosmosMat.uniforms.uVeilStrength.value = strength;
  }

  public setAlbumFinish(finish: VinylFinish): void {
    if (finish === this.currentFinish) return;
    this.currentFinish = finish;
    const oldMat = this.discMat;
    this.discMat = tuneHeroDiscMaterial(createVinylDiscMaterial(finish), finish);
    this.discMesh.material = this.discMat;
    oldMat.dispose();
  }

  public applyTrackVisuals(
    frontTexture: THREE.Texture,
    _labelTexture: THREE.Texture,
    palette: AlbumPalette,
    album: AlbumRecord
  ): void {
    this.setAlbumFinish(album.vinylFinish);
    const changed = this.coverArtMat.map !== frontTexture;
    // Map the FULL-RES real song album cover directly onto the large circular center of the spinning LP!
    this.coverArtMat.map = frontTexture;
    this.coverArtMat.emissiveMap = frontTexture;
    this.coverArtMat.color.set('#d8d8d8');
    this.coverArtMat.needsUpdate = true;

    this.targetPrimary.set(palette.primary || '#241b16');
    this.targetAccent.set(palette.accent || '#e09f3e');

    if (changed) {
      this.coverPulse = 1.0;
    }
  }

  public update(
    dt: number,
    stageBlend: number,
    isPlaying: boolean,
    trackProgress: number,
    audioEnergy: number
  ): void {
    this.elapsed += dt;
    const e = Math.max(0, Math.min(1, audioEnergy));

    if (stageBlend <= 0.003) {
      this.root.visible = false;
      this.heroSpotLight.intensity = 0;
      this.heroRimLight.intensity = 0;
      this.coverFillLight.intensity = 0;
      return;
    }

    this.root.visible = true;
    const ease = stageBlend * stageBlend * (3 - 2 * stageBlend);

    // Smooth cover-palette ambient color interpolation
    const ck = 1 - Math.exp(-4.0 * dt);
    this.livePrimary.lerp(this.targetPrimary, ck);
    this.liveAccent.lerp(this.targetAccent, ck);

    this.cosmosMat.uniforms.uOpacity.value = Math.min(1, ease * 1.05);
    this.cosmosMat.uniforms.uTime.value = this.elapsed;
    this.cosmosMat.uniforms.uAudioEnergy.value = e;
    (this.cosmosMat.uniforms.uPrimary.value as THREE.Color).copy(this.livePrimary);
    (this.cosmosMat.uniforms.uAccent.value as THREE.Color).copy(this.liveAccent);

    // Smooth cinematic rise-in & gentle organic levitation breath
    this.coverPulse *= Math.exp(-5.5 * dt);
    const floatBreath = Math.sin(this.elapsed * 0.92) * 0.036;
    this.stageRig.position.y = THREE.MathUtils.lerp(4.45, 5.46, ease) + floatBreath;
    this.stageRig.position.z = THREE.MathUtils.lerp(-3.25, -1.96, ease);
    const rigScale = THREE.MathUtils.lerp(0.74, 1.0, ease) + this.coverPulse * 0.025;
    this.stageRig.scale.setScalar(rigScale);

    // Graceful NetEase-style smooth vinyl spin (silky meditative ~18 RPM visual speed so the circular album cover reads beautifully!)
    const k = 1 - Math.exp(-6.0 * dt);
    const targetSpin = isPlaying ? 1.05 : 0;
    this.spinRate += (targetSpin - this.spinRate) * k;
    this.platterGroup.rotation.y -= this.spinRate * dt;

    // Tonearm tracks strictly across the outer black grooved vinyl band (r = 0.40 -> 0.34, never crossing the circular cover!)
    const targetArmAngle = isPlaying ? 0.165 + trackProgress * 0.115 : 0.0;
    const targetArmLift = isPlaying ? 0.0 : 0.055;
    this.armAngle += (targetArmAngle - this.armAngle) * k;
    this.armLift += (targetArmLift - this.armLift) * (1 - Math.exp(-9.0 * dt));
    this.tonearmPivot.rotation.y = -this.armAngle;
    this.tonearmLiftGroup.rotation.x = -this.armLift;

    // Audio-reactive feathered rim aura, breathing resonance ring & calibrated studio lighting
    this.underGlowMat.color.copy(this.liveAccent);
    this.underGlowMat.opacity = (0.24 + e * 0.28) * ease;
    this.pulseRingMat.color.copy(this.liveAccent).lerp(new THREE.Color('#fff1cc'), 0.42);
    this.pulseRingMat.opacity = (0.14 + e * 0.34) * ease;
    const pScale = 1.0 + e * 0.032 + Math.sin(this.elapsed * 2.2) * 0.006;
    this.pulseRingMesh.scale.setScalar(pScale);
    this.strobeLedMat.emissiveIntensity = (isPlaying ? 2.2 : 0.4) * ease;

    this.heroSpotLight.intensity = 2.45 * ease;
    this.heroRimLight.color.copy(this.liveAccent);
    this.heroRimLight.intensity = (1.55 + e * 1.05) * ease;
    this.coverFillLight.intensity = 0.6 * ease;

    // Drifting ambient starlight motes (subtle in Dreamworld so bespoke world particles shine)
    this.starMat.opacity = (this.dreamworldMode ? 0.14 : 0.34) * ease;
    const posAttr = this.starPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = this.starBasePos.length / 3;
    for (let i = 0; i < count; i++) {
      const bx = this.starBasePos[i * 3];
      const by = this.starBasePos[i * 3 + 1];
      posAttr.setX(i, bx + Math.sin(this.elapsed * 0.24 + i * 0.7) * 0.14);
      posAttr.setY(i, by + Math.cos(this.elapsed * 0.31 + i * 0.9) * 0.08);
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.cosmosMat.dispose();
    this.cosmosMesh.geometry.dispose();
    this.discMat.dispose();
    this.discMesh.geometry.dispose();
    this.coverArtMat.dispose();
    this.coverArtMesh.geometry.dispose();
    this.underGlowMat.map?.dispose();
    this.underGlowMat.dispose();
    this.pulseRingMesh.geometry.dispose();
    this.pulseRingMat.dispose();
    this.strobeLedMat.dispose();
    this.starMat.dispose();
    this.starPoints.geometry.dispose();
  }
}
