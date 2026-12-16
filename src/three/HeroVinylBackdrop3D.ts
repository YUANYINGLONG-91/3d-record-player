import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AlbumPalette, AlbumRecord, VinylFinish } from '../types/album';
import { getBrushedMetalTextures, getCardboardPaperMaps } from './ProceduralTextures';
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
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    if (uOpacity <= 0.002) discard;

    vec2 uv = vUv;
    // Deep velvet midnight obsidian backdrop so the cover art, jet-black vinyl & glowing lyrics pop like cinema
    vec3 deepBase = vec3(0.010, 0.010, 0.014);
    vec3 col = mix(deepBase, uPrimary * 0.075, 0.24);

    // Subtle sculpted studio nebula behind the monumental vinyl platter & HD album jacket
    vec2 centerA = vec2(0.55, 0.68);
    float dA = length((uv - centerA) * vec2(1.55, 1.15));
    float haloA = exp(-dA * dA * 5.2) * (0.20 + uAudioEnergy * 0.12);

    vec2 centerB = vec2(0.41, 0.67);
    float dB = length((uv - centerB) * vec2(1.6, 1.15));
    float haloB = exp(-dB * dB * 5.8) * 0.16;

    col += uAccent * haloA * 0.36;
    col += uPrimary * haloB * 0.38;

    // Gentle living velvet light shimmer in upper sky
    float wave = sin(uv.x * 3.8 + uTime * 0.16) * cos(uv.y * 2.8 - uTime * 0.12);
    col += mix(uPrimary, uAccent, 0.5) * max(0.0, wave) * 0.016;

    // Smooth dark bottom transition down behind the walnut credenza (eliminates any horizon seam)
    float botFade = smoothstep(0.08, 0.42, uv.y);
    float sideFade = smoothstep(0.0, 0.16, uv.x) * smoothstep(1.0, 0.84, uv.x);
    col *= mix(0.28, 1.0, botFade * sideFade);

    // Ultra-fine film dither to prevent 8-bit gradient banding
    float grain = (hash21(uv * 1100.0 + fract(uTime * 0.08)) - 0.5) * 0.004;
    col += grain;

    gl_FragColor = vec4(max(col, vec3(0.0)), uOpacity);
  }
`;

function createHeroDiscGeometry(): THREE.BufferGeometry {
  const outerR = 0.485;
  const spindleR = 0.0115;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(spindleR, 0.0),
    new THREE.Vector2(spindleR, 0.0042),
    new THREE.Vector2(spindleR + 0.001, 0.0042),
    new THREE.Vector2(0.1565, 0.0042),
    new THREE.Vector2(0.1585, 0.0039),
    new THREE.Vector2(0.165, 0.0026),
    new THREE.Vector2(0.198, 0.0026),
    new THREE.Vector2(0.464, 0.00255),
    new THREE.Vector2(0.4715, 0.0037),
    new THREE.Vector2(0.4815, 0.00355),
    new THREE.Vector2(0.4846, 0.0017),
    new THREE.Vector2(outerR, 0.0),
    new THREE.Vector2(0.4846, -0.0017),
    new THREE.Vector2(0.4815, -0.00355),
    new THREE.Vector2(0.4715, -0.0037),
    new THREE.Vector2(0.464, -0.00255),
    new THREE.Vector2(0.198, -0.0026),
    new THREE.Vector2(0.165, -0.0026),
    new THREE.Vector2(0.1585, -0.0039),
    new THREE.Vector2(0.1565, -0.0042),
    new THREE.Vector2(spindleR + 0.001, -0.0042),
    new THREE.Vector2(spindleR, -0.0042),
    new THREE.Vector2(spindleR, 0.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 192);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + x / (outerR * 2), 0.5 + z / (outerR * 2));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createStarMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 248, 224, 1)');
  g.addColorStop(0.32, 'rgba(248, 210, 140, 0.65)');
  g.addColorStop(1, 'rgba(248, 210, 140, 0)');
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
  const g = ctx.createRadialGradient(128, 128, 56, 128, 128, 126);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  g.addColorStop(0.32, 'rgba(255, 244, 214, 0.52)');
  g.addColorStop(0.55, 'rgba(255, 220, 165, 0.24)');
  g.addColorStop(0.8, 'rgba(255, 200, 130, 0.06)');
  g.addColorStop(1.0, 'rgba(255, 200, 130, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Calibrates the monumental tilted Hero Vinyl LP material so its angled face never reflects
 * the bright studio ceiling as flat white — instead preserving jet-black 180g PVC depth
 * with sharp anisotropic micro-groove bowtie highlights!
 */
function tuneHeroDiscMaterial(mat: THREE.MeshPhysicalMaterial, finish: VinylFinish): THREE.MeshPhysicalMaterial {
  mat.clearcoat = 0.44;
  mat.clearcoatRoughness = 0.16;
  mat.reflectivity = 0.65;
  mat.anisotropy = 0.92;
  if (finish === 'black-180g') {
    mat.color.set('#070709');
    mat.roughness = 0.32;
    mat.metalness = 0.05;
    mat.envMapIntensity = 0.28;
  } else {
    mat.envMapIntensity = 0.46;
  }
  mat.needsUpdate = true;
  return mat;
}

/**
 * Monumental Upper-Stage 3D Spinning Turntable Vinyl + Ultra-HD Album Jacket Sculpture.
 * Emerges smoothly above the credenza shelf during Playing Stage mode while the back wall
 * and video window gracefully dissolve away — keeping the entire lower 3D shelf crisp and clickable!
 */
export class HeroVinylBackdrop3D {
  public readonly root = new THREE.Group();

  private cosmosMat: THREE.ShaderMaterial;
  private cosmosMesh: THREE.Mesh;

  private stageRig = new THREE.Group();
  private jacketGroup = new THREE.Group();
  private deckGroup = new THREE.Group();
  private platterGroup = new THREE.Group();
  private tonearmPivot = new THREE.Group();
  private tonearmLiftGroup = new THREE.Group();

  private jacketFrontMat: THREE.MeshPhysicalMaterial;
  private jacketSideMat: THREE.MeshStandardMaterial;
  private discMat: THREE.MeshPhysicalMaterial;
  private discMesh: THREE.Mesh;
  private labelMat: THREE.MeshStandardMaterial;
  private underGlowMat: THREE.MeshBasicMaterial;
  private strobeLedMat: THREE.MeshStandardMaterial;

  private heroSpotLight: THREE.PointLight;
  private heroRimLight: THREE.PointLight;

  private starPoints: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private starBasePos: Float32Array;

  private currentFinish: VinylFinish = 'black-180g';
  private targetPrimary = new THREE.Color('#281c16');
  private targetAccent = new THREE.Color('#e09f3e');
  private livePrimary = new THREE.Color('#281c16');
  private liveAccent = new THREE.Color('#e09f3e');

  private spinRate = 0;
  private armAngle = 0;
  private armLift = 0.055;
  private coverPulse = 0;
  private elapsed = 0;

  constructor() {
    this.root.name = 'hero-vinyl-stage-backdrop';
    this.root.visible = false;

    const metalMaps = getBrushedMetalTextures();
    const paperMaps = getCardboardPaperMaps();

    // 1. Deep Obsidian-Velvet Cover-Tinted Atmospheric Sky Backdrop (behind hero stage, in front of wall)
    this.cosmosMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uAudioEnergy: { value: 0 },
        uPrimary: { value: this.livePrimary.clone() },
        uAccent: { value: this.liveAccent.clone() },
      },
      vertexShader: COSMOS_VERTEX_SHADER,
      fragmentShader: COSMOS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    this.cosmosMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), this.cosmosMat);
    this.cosmosMesh.position.set(0, 4.2, -3.2);
    this.root.add(this.cosmosMesh);

    // 2. Main Sculptural Rig (framed cleanly in the upper showcase band ABOVE the floating 3D lyrics)
    this.stageRig.position.set(0, 5.56, -2.02);
    this.root.add(this.stageRig);

    // ---------- LEFT: Monumental Ultra-HD Real-Song Album Jacket ----------
    this.jacketFrontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#231f1d'),
      roughness: 0.76,
      metalness: 0.01,
      clearcoat: 0,
      envMapIntensity: 0.16,
      roughnessMap: paperMaps.roughnessMap,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0014,
    });
    this.jacketSideMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#191512'),
      roughness: 0.84,
      metalness: 0.02,
    });

    const jacketSize = 1.88;
    const jacketDepth = 0.044;
    const jacketMaterials = [
      this.jacketSideMat,
      this.jacketSideMat,
      this.jacketSideMat,
      this.jacketSideMat,
      this.jacketFrontMat,
      this.jacketSideMat,
    ];
    const jacketBox = new THREE.Mesh(
      new THREE.BoxGeometry(jacketSize, jacketSize, jacketDepth),
      jacketMaterials
    );
    jacketBox.castShadow = true;
    jacketBox.receiveShadow = true;
    this.jacketGroup.add(jacketBox);

    // Subtle machined hairline brass backing frame accent behind jacket
    const frameRim = new THREE.Mesh(
      new THREE.BoxGeometry(jacketSize + 0.024, jacketSize + 0.024, 0.012),
      new THREE.MeshStandardMaterial({
        color: '#c99b4a',
        metalness: 0.88,
        roughness: 0.28,
      })
    );
    frameRim.position.z = -0.024;
    this.jacketGroup.add(frameRim);

    this.jacketGroup.position.set(-1.52, 0.02, 0.18);
    this.jacketGroup.rotation.set(-0.03, 0.2, 0.0);
    this.stageRig.add(this.jacketGroup);

    // ---------- RIGHT: Monumental Ultra-Detailed Direct-Drive Spinning Vinyl Sculpture ----------
    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9aa3ae'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.0012,
      metalness: 0.9,
      roughness: 0.28,
      envMapIntensity: 0.72,
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#121318'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.76,
      roughness: 0.34,
      envMapIntensity: 0.65,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8a852'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 0.85,
    });

    // Sculpted circular audiophile plinth base underneath the giant platter
    const basePts = [
      new THREE.Vector2(0, -0.048),
      new THREE.Vector2(0.555, -0.048),
      new THREE.Vector2(0.57, -0.036),
      new THREE.Vector2(0.57, -0.006),
      new THREE.Vector2(0.55, 0.002),
      new THREE.Vector2(0, 0.002),
    ];
    const plinthDisc = new THREE.Mesh(new THREE.LatheGeometry(basePts, 128), darkAnodizedMat);
    this.deckGroup.add(plinthDisc);

    // Recessed warm satin-brass chassis ring
    const chassisTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.562, 0.0065, 14, 128),
      brassMat
    );
    chassisTrim.rotation.x = Math.PI / 2;
    chassisTrim.position.y = -0.004;
    this.deckGroup.add(chassisTrim);

    // Soft feathered radial ambient aura halo under the platter plinth (never a hard flat ring!)
    this.underGlowMat = new THREE.MeshBasicMaterial({
      map: createFeatheredHaloTexture(),
      color: new THREE.Color('#e09f3e'),
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloRing = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.78), this.underGlowMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = -0.052;
    this.deckGroup.add(haloRing);

    // Rotating Machined Direct-Drive Platter
    const platterPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.506, 0),
      new THREE.Vector2(0.51, 0.006),
      new THREE.Vector2(0.498, 0.028),
      new THREE.Vector2(0.488, 0.036),
      new THREE.Vector2(0.478, 0.038),
      new THREE.Vector2(0, 0.038),
    ];
    const platterMesh = new THREE.Mesh(new THREE.LatheGeometry(platterPts, 128), brushedMetalMat);
    this.platterGroup.add(platterMesh);

    // Anti-static rubber platter mat
    const matMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.472, 0.474, 0.006, 96),
      new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.9, metalness: 0.04 })
    );
    matMesh.position.y = 0.04;
    this.platterGroup.add(matMesh);

    // Dual-row 72-dot InstancedMesh stroboscope ring
    const strobeDotGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.003, 8);
    strobeDotGeo.rotateZ(Math.PI / 2);
    const strobeDotMat = new THREE.MeshStandardMaterial({
      color: '#f5f8fc',
      metalness: 0.96,
      roughness: 0.1,
    });
    const dotCount = 72;
    const strobeInst = new THREE.InstancedMesh(strobeDotGeo, strobeDotMat, dotCount * 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dotCount; i++) {
      const a = (i / dotCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 0.502, 0.013, Math.sin(a) * 0.502);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      strobeInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a + 0.043) * 0.496, 0.023, Math.sin(a + 0.043) * 0.496);
      dummy.scale.setScalar(0.75);
      dummy.updateMatrix();
      strobeInst.setMatrixAt(dotCount + i, dummy.matrix);
    }
    strobeInst.instanceMatrix.needsUpdate = true;
    this.platterGroup.add(strobeInst);

    // High-Precision 192-Segment 180g Vinyl LP with Procedural Grooves & Deep Glossy Bowtie Anisotropy
    this.discMat = tuneHeroDiscMaterial(createVinylDiscMaterial(this.currentFinish), this.currentFinish);
    this.discMesh = new THREE.Mesh(createHeroDiscGeometry(), this.discMat);
    this.discMesh.position.y = 0.047;
    this.platterGroup.add(this.discMesh);

    // High-Res Dynamic Song Cover Circular Center Label
    this.labelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e09f3e'),
      roughness: 0.72,
      metalness: 0.02,
    });
    const labelRing = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.157, 128), this.labelMat);
    labelRing.rotation.x = -Math.PI / 2;
    labelRing.position.y = 0.052;
    this.platterGroup.add(labelRing);

    // Brushed Stainless Spindle + Machined Brass Stabilizer Clamp Puck
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.0105, 0.048, 24),
      brushedMetalMat
    );
    spindle.position.y = 0.064;
    this.platterGroup.add(spindle);

    const clampPts = [
      new THREE.Vector2(0.011, 0),
      new THREE.Vector2(0.064, 0),
      new THREE.Vector2(0.068, 0.006),
      new THREE.Vector2(0.068, 0.022),
      new THREE.Vector2(0.058, 0.031),
      new THREE.Vector2(0.022, 0.031),
      new THREE.Vector2(0.011, 0.025),
    ];
    const clampMesh = new THREE.Mesh(new THREE.LatheGeometry(clampPts, 48), brassMat);
    clampMesh.position.y = 0.052;
    this.platterGroup.add(clampMesh);

    this.deckGroup.add(this.platterGroup);

    // Strobe Prism Tower LED
    this.strobeLedMat = new THREE.MeshStandardMaterial({
      color: '#ffaa38',
      emissive: '#ff8a00',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const strobeTower = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.042, 16), darkAnodizedMat);
    strobeTower.position.set(-0.46, 0.02, 0.28);
    this.deckGroup.add(strobeTower);
    const strobeBulb = new THREE.Mesh(new THREE.SphereGeometry(0.009, 14, 14), this.strobeLedMat);
    strobeBulb.position.set(-0.448, 0.028, 0.27);
    this.deckGroup.add(strobeBulb);

    // Precision S-Shaped Brushed-Chrome Tonearm Mounted Right Side of Platter
    const armPod = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.046, 48), darkAnodizedMat);
    armPod.position.set(0.56, -0.016, -0.26);
    this.deckGroup.add(armPod);
    const vtaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.014, 48), brushedMetalMat);
    vtaRing.position.set(0.56, 0.012, -0.26);
    this.deckGroup.add(vtaRing);

    this.tonearmPivot.position.set(0.56, 0.052, -0.26);
    const gimbalBase = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.046, 32), brushedMetalMat);
    this.tonearmPivot.add(gimbalBase);
    const gimbalCap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.054, 20), brassMat);
    gimbalCap.rotation.z = Math.PI / 2;
    gimbalCap.position.y = 0.012;
    this.tonearmPivot.add(gimbalCap);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, -0.145),
      new THREE.Vector3(0, 0.012, 0),
      new THREE.Vector3(0.012, 0.012, 0.24),
      new THREE.Vector3(-0.048, 0.011, 0.42),
      new THREE.Vector3(-0.104, 0.008, 0.56),
    ]);
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0078, 16, false), brushedMetalMat);
    this.tonearmLiftGroup.add(armTube);

    const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.048, 36), brassMat);
    counterweight.rotation.x = Math.PI / 2;
    counterweight.position.set(0, 0.012, -0.115);
    this.tonearmLiftGroup.add(counterweight);

    const headshellGroup = new THREE.Group();
    headshellGroup.position.set(-0.11, 0.008, 0.578);
    headshellGroup.rotation.y = -0.36;
    const headshell = new THREE.Mesh(new RoundedBoxGeometry(0.038, 0.012, 0.074, 2, 0.003), darkAnodizedMat);
    headshellGroup.add(headshell);
    const cartridge = new THREE.Mesh(
      new RoundedBoxGeometry(0.025, 0.02, 0.035, 2, 0.003),
      new THREE.MeshStandardMaterial({ color: '#a82822', metalness: 0.52, roughness: 0.26 })
    );
    cartridge.position.set(0, -0.012, 0.008);
    headshellGroup.add(cartridge);
    const cantilever = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0009, 0.015, 8), brushedMetalMat);
    cantilever.rotation.x = 0.55;
    cantilever.position.set(0, -0.024, 0.021);
    headshellGroup.add(cantilever);
    this.tonearmLiftGroup.add(headshellGroup);

    this.tonearmPivot.add(this.tonearmLiftGroup);
    this.deckGroup.add(this.tonearmPivot);

    // Position the monumental spinning platter sculpture dramatically right-center facing viewer!
    this.deckGroup.position.set(0.88, 0.0, -0.06);
    this.deckGroup.rotation.set(0.76, -0.15, 0.05);
    this.deckGroup.scale.setScalar(2.04);
    this.stageRig.add(this.deckGroup);

    // Off-axis grazing Leica studio key & cover-palette rim lights so black vinyl grooves gleam instead of washing out!
    this.heroSpotLight = new THREE.PointLight('#ffebd2', 0, 12, 1.4);
    this.heroSpotLight.position.set(-3.1, 2.7, 1.7);
    this.stageRig.add(this.heroSpotLight);

    this.heroRimLight = new THREE.PointLight('#e09f3e', 0, 10, 1.45);
    this.heroRimLight.position.set(2.9, 1.8, 1.4);
    this.stageRig.add(this.heroRimLight);

    // 3. Drifting Golden Starlight Motes across the Upper Velvet Stage
    const moteCount = 86;
    const positions = new Float32Array(moteCount * 3);
    this.starBasePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const s = (i + 1) * 1.6180339;
      const x = Math.sin(s * 17.3) * 5.8;
      const y = 3.1 + Math.abs(Math.sin(s * 9.7)) * 3.8;
      const z = -2.9 + Math.cos(s * 13.1) * 1.4;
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
      size: 0.055,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.root.add(this.starPoints);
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
    labelTexture: THREE.Texture,
    palette: AlbumPalette,
    album: AlbumRecord
  ): void {
    this.setAlbumFinish(album.vinylFinish);
    const changed = this.jacketFrontMat.map !== frontTexture;
    this.jacketFrontMat.map = frontTexture;
    this.jacketFrontMat.color.set('#ffffff');
    this.jacketFrontMat.needsUpdate = true;

    this.labelMat.map = labelTexture;
    this.labelMat.color.set('#ffffff');
    this.labelMat.needsUpdate = true;

    this.targetPrimary.set(palette.primary || '#241b16');
    this.targetAccent.set(palette.accent || '#e09f3e');
    this.jacketSideMat.color.copy(this.targetPrimary).multiplyScalar(0.36);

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
      return;
    }

    this.root.visible = true;
    const ease = stageBlend * stageBlend * (3 - 2 * stageBlend);

    // Smoothly interpolate velvet sky & rim light colors toward current song's palette
    const ck = 1 - Math.exp(-4.0 * dt);
    this.livePrimary.lerp(this.targetPrimary, ck);
    this.liveAccent.lerp(this.targetAccent, ck);

    this.cosmosMat.uniforms.uOpacity.value = Math.min(1, ease * 1.05);
    this.cosmosMat.uniforms.uTime.value = this.elapsed;
    this.cosmosMat.uniforms.uAudioEnergy.value = e;
    (this.cosmosMat.uniforms.uPrimary.value as THREE.Color).copy(this.livePrimary);
    (this.cosmosMat.uniforms.uAccent.value as THREE.Color).copy(this.liveAccent);

    // Smooth cinematic rise-in & scale-in of the monumental turntable + HD jacket sculpture
    this.coverPulse *= Math.exp(-5.5 * dt);
    const floatBreath = Math.sin(this.elapsed * 1.05) * 0.032;
    this.stageRig.position.y = THREE.MathUtils.lerp(4.45, 5.56, ease) + floatBreath;
    this.stageRig.position.z = THREE.MathUtils.lerp(-3.1, -2.02, ease);
    const rigScale = THREE.MathUtils.lerp(0.78, 1.0, ease);
    this.stageRig.scale.setScalar(rigScale);

    // Subtle living tilt & pulse on HD jacket
    this.jacketGroup.position.y = 0.02 + this.coverPulse * 0.09 + Math.cos(this.elapsed * 0.9) * 0.022;
    this.jacketGroup.rotation.y = 0.2 + Math.sin(this.elapsed * 0.55) * 0.024;

    // Authentic 33 1/3 RPM platter spin & tonearm groove tracking!
    const k = 1 - Math.exp(-6.5 * dt);
    const targetSpin = isPlaying ? 3.49 : 0;
    this.spinRate += (targetSpin - this.spinRate) * k;
    this.platterGroup.rotation.y -= this.spinRate * dt;

    const targetArmAngle = isPlaying ? 0.275 + trackProgress * 0.285 : 0.0;
    const targetArmLift = isPlaying ? 0.0 : 0.055;
    this.armAngle += (targetArmAngle - this.armAngle) * k;
    this.armLift += (targetArmLift - this.armLift) * (1 - Math.exp(-9.0 * dt));
    this.tonearmPivot.rotation.y = -this.armAngle;
    this.tonearmLiftGroup.rotation.x = -this.armLift;

    // Audio-reactive feathered glow & grazing Leica studio lighting (keeps jet-black LP crisp!)
    this.underGlowMat.color.copy(this.liveAccent);
    this.underGlowMat.opacity = (0.24 + e * 0.28) * ease;
    this.strobeLedMat.emissiveIntensity = (isPlaying ? 2.2 : 0.4) * ease;

    this.heroSpotLight.intensity = 2.05 * ease;
    this.heroRimLight.color.copy(this.liveAccent);
    this.heroRimLight.intensity = (1.35 + e * 0.95) * ease;

    // Drifting golden starlight motes across the velvet obsidian sky
    this.starMat.opacity = 0.46 * ease;
    const posAttr = this.starPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = this.starBasePos.length / 3;
    for (let i = 0; i < count; i++) {
      const bx = this.starBasePos[i * 3];
      const by = this.starBasePos[i * 3 + 1];
      posAttr.setX(i, bx + Math.sin(this.elapsed * 0.26 + i * 0.7) * 0.14);
      posAttr.setY(i, by + Math.cos(this.elapsed * 0.34 + i * 0.9) * 0.09);
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.cosmosMat.dispose();
    this.cosmosMesh.geometry.dispose();
    this.jacketFrontMat.dispose();
    this.jacketSideMat.dispose();
    this.discMat.dispose();
    this.discMesh.geometry.dispose();
    this.labelMat.dispose();
    this.underGlowMat.map?.dispose();
    this.underGlowMat.dispose();
    this.strobeLedMat.dispose();
    this.starMat.dispose();
    this.starPoints.geometry.dispose();
  }
}
