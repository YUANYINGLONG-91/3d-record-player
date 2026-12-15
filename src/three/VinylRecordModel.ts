import * as THREE from 'three';
import type { AlbumRecord, VinylFinish } from '../types/album';
import {
  buildAlbumTextures,
  getCardboardPaperMaps,
  type AlbumTexturesBundle,
} from './ProceduralTextures';

const VINYL_OUTER_RADIUS = 0.485;
const SPINDLE_HOLE_RADIUS = 0.0115;
const LABEL_RADIUS = 0.156;

let sharedVinylDiscGeo: THREE.BufferGeometry | null = null;
let sharedLabelGeo: THREE.BufferGeometry | null = null;
let sharedInnerSleeveGeo: THREE.BufferGeometry | null = null;
let sharedFrontBackGeo: THREE.BufferGeometry | null = null;
let sharedSpineGeo: THREE.BufferGeometry | null = null;
let sharedLipGeo: THREE.BufferGeometry | null = null;

// Reusable scratch objects to keep the 60fps animation loop allocation-free
const _scratchQuat = new THREE.Quaternion();

/**
 * High-precision 192-segment LatheGeometry of a real 180g 12-inch audiophile LP.
 * Doubles sharp shoulder vertices to preserve crisp rim & label step normals.
 */
function createVinylDiscGeometry(): THREE.BufferGeometry {
  if (sharedVinylDiscGeo) return sharedVinylDiscGeo;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, 0.0),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, 0.0039),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS + 0.001, 0.0039),
    new THREE.Vector2(0.1565, 0.0039),
    new THREE.Vector2(0.1585, 0.0037),
    new THREE.Vector2(0.165, 0.00255),
    new THREE.Vector2(0.198, 0.00255),
    new THREE.Vector2(0.464, 0.0025),
    new THREE.Vector2(0.4715, 0.00355),
    new THREE.Vector2(0.4815, 0.00345),
    new THREE.Vector2(0.4846, 0.0016),
    new THREE.Vector2(0.485, 0.0),
    new THREE.Vector2(0.4846, -0.0016),
    new THREE.Vector2(0.4815, -0.00345),
    new THREE.Vector2(0.4715, -0.00355),
    new THREE.Vector2(0.464, -0.0025),
    new THREE.Vector2(0.198, -0.00255),
    new THREE.Vector2(0.165, -0.00255),
    new THREE.Vector2(0.1585, -0.0037),
    new THREE.Vector2(0.1565, -0.0039),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS + 0.001, -0.0039),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, -0.0039),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, 0.0),
  ];

  const geo = new THREE.LatheGeometry(pts, 192);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + x / (VINYL_OUTER_RADIUS * 2), 0.5 + z / (VINYL_OUTER_RADIUS * 2));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  sharedVinylDiscGeo = geo;
  return geo;
}

function createLabelRingGeometry(): THREE.BufferGeometry {
  if (sharedLabelGeo) return sharedLabelGeo;
  const geo = new THREE.RingGeometry(SPINDLE_HOLE_RADIUS, LABEL_RADIUS, 128);
  sharedLabelGeo = geo;
  return geo;
}

function createInnerSleeveGeometry(): THREE.BufferGeometry {
  if (sharedInnerSleeveGeo) return sharedInnerSleeveGeo;
  const w = 0.952;
  const h = 0.956;
  const hw = w / 2;
  const hh = h / 2;
  const notchR = 0.095;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, -notchR);
  shape.absarc(hw, 0, notchR, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0092,
    bevelEnabled: true,
    bevelThickness: 0.0009,
    bevelSize: 0.0009,
    bevelSegments: 2,
    curveSegments: 32,
  });
  geo.translate(0, 0, -0.0046);
  sharedInnerSleeveGeo = geo;
  return geo;
}

function getSharedJacketGeometries() {
  if (!sharedFrontBackGeo) {
    sharedFrontBackGeo = new THREE.BoxGeometry(0.996, 1.0, 0.0042);
  }
  if (!sharedSpineGeo) {
    // Slightly chamfered spine profile extruded vertically along Y for realistic folded edge speculars
    sharedSpineGeo = new THREE.BoxGeometry(0.0085, 1.0, 0.0268);
  }
  if (!sharedLipGeo) {
    sharedLipGeo = new THREE.BoxGeometry(0.988, 0.0045, 0.0184);
  }
  return {
    frontBackGeo: sharedFrontBackGeo,
    spineGeo: sharedSpineGeo,
    lipGeo: sharedLipGeo,
  };
}

/**
 * Injects GPU-procedural anti-aliased concentric micro-grooves, realistic track spacer rings,
 * dead-wax run-out bands, and exact radial/tangential anisotropy ("bowtie" reflection) into
 * Three.js MeshPhysicalMaterial.
 */
function applyProceduralVinylShader(mat: THREE.MeshPhysicalMaterial, finishKey: string): void {
  mat.customProgramCacheKey = () => `auralis-vinyl-grooves-v2-${finishKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vVinylDiscXZ;
varying float vVinylTopMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vVinylDiscXZ = position.xz;
vVinylTopMask = abs(normal.y);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vVinylDiscXZ;
varying float vVinylTopMask;

float vinylTrackGap(float r) {
  float g1 = smoothstep(0.0085, 0.002, abs(r - 0.515));
  float g2 = smoothstep(0.0085, 0.002, abs(r - 0.628));
  float g3 = smoothstep(0.0085, 0.002, abs(r - 0.746));
  float g4 = smoothstep(0.0085, 0.002, abs(r - 0.858));
  return clamp(g1 + g2 + g3 + g4, 0.0, 1.0);
}`
      )
      // Modulate roughness per concentric band + anti-aliased micro-grooves
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float vDiscR = length(vVinylDiscXZ) / ${VINYL_OUTER_RADIUS.toFixed(4)};
float vDiscAng = atan(vVinylDiscXZ.y, vVinylDiscXZ.x);
float vGrooveBand = smoothstep(0.398, 0.415, vDiscR) * (1.0 - smoothstep(0.952, 0.968, vDiscR)) * smoothstep(0.3, 0.8, vVinylTopMask);
float vDeadWax = smoothstep(0.326, 0.338, vDiscR) * (1.0 - smoothstep(0.396, 0.412, vDiscR)) * smoothstep(0.3, 0.8, vVinylTopMask);
float vGap = vinylTrackGap(vDiscR);

// Anti-aliased high-frequency concentric spiral grooves
float vDr = max(fwidth(vDiscR), 0.00015);
float vSpiralFreq = 540.0;
float vPhase = (vDiscR * vSpiralFreq + vDiscAng / 6.2831853) * 6.2831853;
float vFade = smoothstep(0.011, 0.0006, vDr);
float vMusicMod = 0.62 + 0.28 * sin(vDiscR * 84.0 + sin(vDiscAng * 5.0) * 0.35) + 0.14 * cos(vDiscR * 190.0 + vDiscAng * 17.0);
float vGrooveWave = sin(vPhase) * vFade * vMusicMod * (1.0 - vGap * 0.78);

// Glossy dead-wax & track spacer bands vs matte-textured modulated music bands
float vBandRough = mix(0.28, 0.11, vGap);
vBandRough += abs(vGrooveWave) * 0.095;
roughnessFactor = mix(roughnessFactor, vBandRough, vGrooveBand);
roughnessFactor = mix(roughnessFactor, 0.10, vDeadWax);`
      )
      // Subtle radial normal perturbation for macro micro-groove depth
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (vGrooveBand > 0.01 && vFade > 0.01) {
  vec2 vRad2 = length(vVinylDiscXZ) > 1e-4 ? normalize(vVinylDiscXZ) : vec2(1.0, 0.0);
  float vSlope = cos(vPhase) * 0.16 * vFade * vMusicMod * (1.0 - vGap * 0.82) * vGrooveBand;
  normal = normalize(normal + (tbn[0] * vRad2.x + tbn[1] * vRad2.y) * vSlope);
}`
      )
      // Exact tangential circumferential anisotropy for authentic vinyl figure-8 / bowtie reflection
      .replace(
        'vec2 anisotropyV = anisotropyVector;',
        `vec2 vDiscRad = length(vVinylDiscXZ) > 1e-4 ? normalize(vVinylDiscXZ) : vec2(1.0, 0.0);
vec2 vDiscTan = vec2(-vDiscRad.y, vDiscRad.x);
float vAnisoStrength = mix(0.14, mix(0.88, 0.32, vGap), vGrooveBand);
vec2 anisotropyV = vDiscTan * vAnisoStrength;`
      );
  };
}

export function createVinylDiscMaterial(finish: VinylFinish): THREE.MeshPhysicalMaterial {
  const base: THREE.MeshPhysicalMaterialParameters = {
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    anisotropy: 0.86,
    reflectivity: 0.95,
    envMapIntensity: 1.55,
  };

  let mat: THREE.MeshPhysicalMaterial;
  switch (finish) {
    case 'ruby-red':
      mat = new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#8a0d20'),
        emissive: new THREE.Color('#2c0309'),
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.06,
        transparent: true,
        opacity: 0.9,
        iridescence: 0.18,
        iridescenceIOR: 1.42,
      });
      break;
    case 'cobalt-blue':
      mat = new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#13449c'),
        emissive: new THREE.Color('#051436'),
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.07,
        transparent: true,
        opacity: 0.91,
        iridescence: 0.22,
        iridescenceIOR: 1.45,
      });
      break;
    case 'amber-gold':
      mat = new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#c2741b'),
        emissive: new THREE.Color('#3a1d03'),
        emissiveIntensity: 0.24,
        roughness: 0.22,
        metalness: 0.18,
        transparent: true,
        opacity: 0.92,
        iridescence: 0.16,
      });
      break;
    case 'mint-cream':
      mat = new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#bcd7c8'),
        roughness: 0.26,
        metalness: 0.04,
      });
      break;
    case 'frosted-clear':
      mat = new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#e1ebef'),
        roughness: 0.34,
        metalness: 0.05,
        transparent: true,
        opacity: 0.72,
        iridescence: 0.32,
        iridescenceIOR: 1.5,
      });
      break;
    case 'black-180g':
    default:
      mat = new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#0d0d10'),
        roughness: 0.23,
        metalness: 0.12,
        iridescence: 0.14,
        iridescenceIOR: 1.46,
      });
      break;
  }

  applyProceduralVinylShader(mat, finish);
  return mat;
}

export class VinylRecordAssembly {
  public readonly album: AlbumRecord;
  public readonly root: THREE.Group;
  public readonly jacketGroup: THREE.Group;
  public readonly innerSleeveMesh: THREE.Mesh;
  public readonly discGroup: THREE.Group;
  public readonly discMesh: THREE.Mesh;
  public readonly hitMesh: THREE.Mesh;

  // Animation state
  public targetPosition = new THREE.Vector3();
  public targetRotation = new THREE.Euler();
  public targetScale = 1;
  public hoverAmount = 0;
  public targetHover = 0;
  public pullOutAmount = 0;
  public targetPullOut = 0;
  public dimAmount = 0;
  public targetDim = 0;
  public highlightAmount = 0;
  public targetHighlight = 0;

  private textures: AlbumTexturesBundle | null = null;
  private frontMat: THREE.MeshPhysicalMaterial;
  private backMat: THREE.MeshPhysicalMaterial;
  private spineMat: THREE.MeshStandardMaterial;
  private labelFrontMat: THREE.MeshStandardMaterial;
  private labelBackMat: THREE.MeshStandardMaterial;
  private discMat: THREE.MeshPhysicalMaterial;
  private edgeMat: THREE.MeshStandardMaterial;
  private innerPocketMat: THREE.MeshStandardMaterial;
  private sleeveMat: THREE.MeshStandardMaterial;
  private glowOutlineMesh: THREE.Mesh;
  private glowMat: THREE.MeshBasicMaterial;
  private disposed = false;

  constructor(album: AlbumRecord) {
    this.album = album;
    this.root = new THREE.Group();
    this.root.name = `album-${album.id}`;
    this.root.userData.albumId = album.id;

    const paperMaps = getCardboardPaperMaps();
    const { frontBackGeo, spineGeo, lipGeo } = getSharedJacketGeometries();

    this.edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.8,
      metalness: 0.02,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0022,
    });

    this.innerPocketMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#171310'),
      roughness: 0.94,
      metalness: 0,
    });

    this.frontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.76,
      roughnessMap: paperMaps.roughnessMap,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0024,
      metalness: 0.01,
      envMapIntensity: 0.14,
      clearcoat: 0,
      clearcoatRoughness: 0.8,
    });

    this.backMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(album.palette.secondary),
      roughness: 0.78,
      roughnessMap: paperMaps.roughnessMap,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0024,
      metalness: 0.01,
      envMapIntensity: 0.14,
      clearcoat: 0,
      clearcoatRoughness: 0.8,
    });

    this.spineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.66,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0022,
      metalness: 0.03,
    });

    // Hollow 5-panel LP Jacket (Front +Z, Back -Z, Spine -X, Open pocket +X)
    this.jacketGroup = new THREE.Group();

    const frontPanel = new THREE.Mesh(frontBackGeo, [
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      this.frontMat,
      this.innerPocketMat,
    ]);
    frontPanel.position.set(0.002, 0, 0.0112);
    frontPanel.castShadow = true;
    frontPanel.receiveShadow = true;
    frontPanel.userData.albumId = album.id;

    const backPanel = new THREE.Mesh(frontBackGeo, [
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      this.innerPocketMat,
      this.backMat,
    ]);
    backPanel.position.set(0.002, 0, -0.0112);
    backPanel.castShadow = true;
    backPanel.receiveShadow = true;
    backPanel.userData.albumId = album.id;

    const spinePanel = new THREE.Mesh(spineGeo, [
      this.innerPocketMat,
      this.spineMat,
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
    ]);
    spinePanel.position.set(-0.4958, 0, 0);
    spinePanel.castShadow = true;
    spinePanel.receiveShadow = true;
    spinePanel.userData.albumId = album.id;

    const topLip = new THREE.Mesh(lipGeo, this.edgeMat);
    topLip.position.set(0.004, 0.4978, 0);
    topLip.castShadow = true;
    topLip.userData.albumId = album.id;

    const bottomLip = new THREE.Mesh(lipGeo, this.edgeMat);
    bottomLip.position.set(0.004, -0.4978, 0);
    bottomLip.castShadow = true;
    bottomLip.userData.albumId = album.id;

    this.jacketGroup.add(frontPanel, backPanel, spinePanel, topLip, bottomLip);
    this.root.add(this.jacketGroup);

    // Archival paper inner sleeve with thumb cutout
    this.sleeveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f0eadc'),
      roughness: 0.9,
      metalness: 0.0,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.002,
    });
    this.innerSleeveMesh = new THREE.Mesh(createInnerSleeveGeometry(), this.sleeveMat);
    this.innerSleeveMesh.position.set(-0.006, 0, 0);
    this.innerSleeveMesh.castShadow = true;
    this.innerSleeveMesh.userData.albumId = album.id;
    this.root.add(this.innerSleeveMesh);

    // High-precision 12-inch Vinyl LP Disc with GPU procedural grooves
    this.discGroup = new THREE.Group();
    this.discMat = createVinylDiscMaterial(album.vinylFinish);
    this.discMesh = new THREE.Mesh(createVinylDiscGeometry(), this.discMat);
    this.discMesh.rotation.x = Math.PI / 2;
    this.discMesh.castShadow = true;
    this.discMesh.receiveShadow = true;
    this.discMesh.userData.albumId = album.id;
    this.discMesh.userData.part = 'disc';

    this.labelFrontMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.accent),
      roughness: 0.74,
      metalness: 0.02,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0012,
    });
    this.labelBackMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.74,
      metalness: 0.02,
    });

    const labelGeo = createLabelRingGeometry();
    const frontLabel = new THREE.Mesh(labelGeo, this.labelFrontMat);
    frontLabel.position.z = 0.0042;
    frontLabel.userData.albumId = album.id;
    frontLabel.userData.part = 'disc';

    const backLabel = new THREE.Mesh(labelGeo, this.labelBackMat);
    backLabel.rotation.y = Math.PI;
    backLabel.position.z = -0.0042;
    backLabel.userData.albumId = album.id;
    backLabel.userData.part = 'disc';

    this.discGroup.add(this.discMesh, frontLabel, backLabel);
    this.discGroup.position.set(-0.004, 0, 0);
    this.root.add(this.discGroup);

    // Search/Selection warm rim highlight halo
    this.glowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f59e0b'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.glowOutlineMesh = new THREE.Mesh(new THREE.BoxGeometry(1.018, 1.018, 0.036), this.glowMat);
    this.glowOutlineMesh.visible = false;
    this.root.add(this.glowOutlineMesh);

    // Slightly padded hit-box for effortless pointer selection on tightly stacked spines
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitMesh = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.03, 0.038), hitMat);
    this.hitMesh.userData.albumId = album.id;
    this.root.add(this.hitMesh);

    void this.loadTextures();
  }

  public async loadTextures(): Promise<void> {
    const bundle = await buildAlbumTextures(this.album);
    if (this.disposed) {
      bundle.frontTexture.dispose();
      bundle.backTexture.dispose();
      bundle.spineTexture.dispose();
      bundle.labelTexture.dispose();
      return;
    }

    this.textures = bundle;
    this.frontMat.map = bundle.frontTexture;
    this.frontMat.color.set('#ffffff');
    this.frontMat.roughness = Math.max(0.72, bundle.jacketRoughness);
    this.frontMat.clearcoat = 0;
    this.frontMat.envMapIntensity = 0.14;
    this.frontMat.needsUpdate = true;

    this.backMat.map = bundle.backTexture;
    this.backMat.color.set('#ffffff');
    this.backMat.roughness = Math.max(0.74, bundle.jacketRoughness);
    this.backMat.clearcoat = 0;
    this.backMat.envMapIntensity = 0.14;
    this.backMat.needsUpdate = true;

    this.spineMat.map = bundle.spineTexture;
    this.spineMat.color.set('#ffffff');
    this.spineMat.roughness = bundle.jacketRoughness;
    this.spineMat.needsUpdate = true;

    this.labelFrontMat.map = bundle.labelTexture;
    this.labelFrontMat.color.set('#ffffff');
    this.labelFrontMat.needsUpdate = true;

    this.labelBackMat.map = bundle.labelTexture;
    this.labelBackMat.color.set('#ffffff');
    this.labelBackMat.needsUpdate = true;
  }

  public getLabelTexture(): THREE.Texture | null {
    return this.textures?.labelTexture ?? null;
  }

  public update(dt: number, dampFactor: number, spinSpeed: number): boolean {
    const k = 1 - Math.exp(-dampFactor * dt);

    this.hoverAmount += (this.targetHover - this.hoverAmount) * k;
    this.pullOutAmount += (this.targetPullOut - this.pullOutAmount) * k;
    this.dimAmount += (this.targetDim - this.dimAmount) * k;
    this.highlightAmount += (this.targetHighlight - this.highlightAmount) * k;

    // Position & rotation damping with 3-axis shelf-clearance pathing
    const enteringCubbyFromAbove =
      this.root.position.y > this.targetPosition.y + 0.14 &&
      this.targetPosition.y < 2.45 &&
      Math.abs(this.targetPosition.z) < 0.58;
    const exitingCubbyUpward =
      this.root.position.y < 2.45 &&
      this.targetPosition.y > 2.45 &&
      Math.abs(this.root.position.z) < 0.78;

    if (exitingCubbyUpward) {
      // Pull forward out of cubby before lifting above top plank
      this.root.position.x = THREE.MathUtils.lerp(this.root.position.x, this.targetPosition.x, k);
      this.root.position.z = THREE.MathUtils.lerp(this.root.position.z, Math.max(this.targetPosition.z, 0.92), k);
    } else if (enteringCubbyFromAbove) {
      // Drop vertically in front of the credenza until aligned with cubby floor, then slide in
      this.root.position.x = THREE.MathUtils.lerp(this.root.position.x, this.targetPosition.x, k);
      this.root.position.y = THREE.MathUtils.lerp(this.root.position.y, this.targetPosition.y, k);
      this.root.position.z = THREE.MathUtils.lerp(this.root.position.z, Math.max(this.root.position.z, 0.92), k);
    } else {
      this.root.position.lerp(this.targetPosition, k);
    }

    _scratchQuat.setFromEuler(this.targetRotation);
    this.root.quaternion.slerp(_scratchQuat, k);

    const s = THREE.MathUtils.lerp(this.root.scale.x, this.targetScale, k);
    this.root.scale.setScalar(s);

    const sleeveSlide = Math.min(0.18, this.pullOutAmount * 0.24);
    const discSlide = this.pullOutAmount * 0.56;
    this.innerSleeveMesh.position.x = -0.006 + sleeveSlide;
    this.discGroup.position.x = -0.004 + discSlide;

    if (spinSpeed > 0.001 && this.pullOutAmount > 0.2) {
      this.discGroup.rotation.z -= spinSpeed * dt;
    }

    if (this.highlightAmount > 0.02) {
      this.glowOutlineMesh.visible = true;
      this.glowMat.opacity = this.highlightAmount * 0.26;
    } else {
      this.glowOutlineMesh.visible = false;
    }

    const brightness = 1 - this.dimAmount * 0.62;
    if (this.frontMat.map) {
      this.frontMat.color.setRGB(brightness, brightness, brightness);
    }
    if (this.spineMat.map) {
      this.spineMat.color.setRGB(brightness, brightness, brightness);
    }

    return (
      this.root.position.distanceToSquared(this.targetPosition) > 1e-6 ||
      Math.abs(this.pullOutAmount - this.targetPullOut) > 1e-4 ||
      spinSpeed > 0.001
    );
  }

  public dispose(): void {
    this.disposed = true;
    this.textures?.frontTexture.dispose();
    this.textures?.backTexture.dispose();
    this.textures?.spineTexture.dispose();
    this.textures?.labelTexture.dispose();

    this.frontMat.dispose();
    this.backMat.dispose();
    this.spineMat.dispose();
    this.labelFrontMat.dispose();
    this.labelBackMat.dispose();
    this.discMat.dispose();
    this.edgeMat.dispose();
    this.innerPocketMat.dispose();
    this.sleeveMat.dispose();
    this.glowMat.dispose();
    this.glowOutlineMesh.geometry.dispose();
    this.hitMesh.geometry.dispose();
    (this.hitMesh.material as THREE.Material).dispose();
  }
}

export function createTurntableDiscMesh(album: AlbumRecord, labelTexture: THREE.Texture | null): THREE.Group {
  const group = new THREE.Group();
  const discMat = createVinylDiscMaterial(album.vinylFinish);
  const disc = new THREE.Mesh(createVinylDiscGeometry(), discMat);
  disc.castShadow = true;
  disc.receiveShadow = true;
  group.add(disc);

  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTexture,
    color: labelTexture ? new THREE.Color('#ffffff') : new THREE.Color(album.palette.accent),
    roughness: 0.74,
    metalness: 0.02,
  });

  const label = new THREE.Mesh(createLabelRingGeometry(), labelMat);
  label.rotation.x = -Math.PI / 2;
  label.position.y = 0.0042;
  group.add(label);

  group.userData.dispose = () => {
    discMat.dispose();
    labelMat.dispose();
  };

  return group;
}
