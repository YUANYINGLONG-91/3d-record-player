import * as THREE from 'three';
import type { AlbumRecord, VinylFinish } from '../types/album';
import {
  buildAlbumTextures,
  getCardboardPaperMaps,
  getVinylGrooveMaps,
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

function createVinylDiscGeometry(): THREE.BufferGeometry {
  if (sharedVinylDiscGeo) return sharedVinylDiscGeo;

  // High-precision 12-inch 180g LP cross-section (revolved around Y axis)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, 0.0),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, 0.0038),
    new THREE.Vector2(0.157, 0.0038),
    new THREE.Vector2(0.158, 0.0037),
    new THREE.Vector2(0.165, 0.0026),
    new THREE.Vector2(0.198, 0.0026),
    new THREE.Vector2(0.464, 0.0025),
    new THREE.Vector2(0.472, 0.0035),
    new THREE.Vector2(0.482, 0.0034),
    new THREE.Vector2(0.485, 0.0014),
    new THREE.Vector2(0.485, -0.0014),
    new THREE.Vector2(0.482, -0.0034),
    new THREE.Vector2(0.472, -0.0035),
    new THREE.Vector2(0.464, -0.0025),
    new THREE.Vector2(0.198, -0.0026),
    new THREE.Vector2(0.165, -0.0026),
    new THREE.Vector2(0.158, -0.0037),
    new THREE.Vector2(0.157, -0.0038),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, -0.0038),
    new THREE.Vector2(SPINDLE_HOLE_RADIUS, 0.0),
  ];

  const geo = new THREE.LatheGeometry(pts, 128);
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
  const geo = new THREE.RingGeometry(SPINDLE_HOLE_RADIUS, LABEL_RADIUS, 96);
  sharedLabelGeo = geo;
  return geo;
}

function createInnerSleeveGeometry(): THREE.BufferGeometry {
  if (sharedInnerSleeveGeo) return sharedInnerSleeveGeo;
  const w = 0.95;
  const h = 0.955;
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
    depth: 0.0095,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -0.00475);
  sharedInnerSleeveGeo = geo;
  return geo;
}

function getSharedJacketGeometries() {
  if (!sharedFrontBackGeo) {
    sharedFrontBackGeo = new THREE.BoxGeometry(0.996, 1.0, 0.0042);
  }
  if (!sharedSpineGeo) {
    sharedSpineGeo = new THREE.BoxGeometry(0.008, 1.0, 0.0266);
  }
  if (!sharedLipGeo) {
    sharedLipGeo = new THREE.BoxGeometry(0.988, 0.0045, 0.0182);
  }
  return {
    frontBackGeo: sharedFrontBackGeo,
    spineGeo: sharedSpineGeo,
    lipGeo: sharedLipGeo,
  };
}

export function createVinylDiscMaterial(finish: VinylFinish): THREE.MeshPhysicalMaterial {
  const { normalMap, roughnessMap } = getVinylGrooveMaps();

  const base = {
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    reflectivity: 0.92,
    envMapIntensity: 1.55,
  };

  switch (finish) {
    case 'ruby-red':
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#7a0c1c'),
        emissive: new THREE.Color('#280207'),
        emissiveIntensity: 0.25,
        roughness: 0.22,
        metalness: 0.05,
        transparent: true,
        opacity: 0.92,
        iridescence: 0.14,
      });
    case 'cobalt-blue':
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#103b8a'),
        emissive: new THREE.Color('#04112e'),
        emissiveIntensity: 0.25,
        roughness: 0.22,
        metalness: 0.06,
        transparent: true,
        opacity: 0.92,
        iridescence: 0.18,
      });
    case 'amber-gold':
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#b86d19'),
        emissive: new THREE.Color('#331a02'),
        emissiveIntensity: 0.22,
        roughness: 0.2,
        metalness: 0.18,
        transparent: true,
        opacity: 0.93,
      });
    case 'mint-cream':
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#b8d4c5'),
        roughness: 0.26,
        metalness: 0.03,
      });
    case 'frosted-clear':
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#dce6ea'),
        roughness: 0.34,
        metalness: 0.04,
        transparent: true,
        opacity: 0.72,
        iridescence: 0.26,
      });
    case 'black-180g':
    default:
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color('#0c0c0e'),
        roughness: 0.22,
        metalness: 0.12,
        iridescence: 0.12,
        iridescenceIOR: 1.45,
      });
  }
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
  private frontMat: THREE.MeshStandardMaterial;
  private backMat: THREE.MeshStandardMaterial;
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
      roughness: 0.78,
      metalness: 0.02,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.002,
    });

    this.innerPocketMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#191512'),
      roughness: 0.92,
      metalness: 0,
    });

    this.frontMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.62,
      roughnessMap: paperMaps.roughnessMap,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0022,
      metalness: 0.03,
    });

    this.backMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.secondary),
      roughness: 0.65,
      roughnessMap: paperMaps.roughnessMap,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0022,
      metalness: 0.02,
    });

    this.spineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.65,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.002,
      metalness: 0.03,
    });

    // Jacket assembly (Front +Z, Spine -X, Open pocket +X)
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
    spinePanel.position.set(-0.496, 0, 0);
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

    // Archival paper inner sleeve
    this.sleeveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#efe9dc'),
      roughness: 0.88,
      metalness: 0.0,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0018,
    });
    this.innerSleeveMesh = new THREE.Mesh(createInnerSleeveGeometry(), this.sleeveMat);
    this.innerSleeveMesh.position.set(-0.006, 0, 0);
    this.innerSleeveMesh.castShadow = true;
    this.innerSleeveMesh.userData.albumId = album.id;
    this.root.add(this.innerSleeveMesh);

    // High-precision 12-inch Vinyl LP Disc
    this.discGroup = new THREE.Group();
    this.discMat = createVinylDiscMaterial(album.vinylFinish);
    this.discMesh = new THREE.Mesh(createVinylDiscGeometry(), this.discMat);
    this.discMesh.rotation.x = Math.PI / 2;
    this.discMesh.castShadow = true;
    this.discMesh.receiveShadow = true;
    this.discMesh.userData.albumId = album.id;

    this.labelFrontMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.accent),
      roughness: 0.72,
      metalness: 0.02,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.001,
    });
    this.labelBackMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(album.palette.primary),
      roughness: 0.72,
      metalness: 0.02,
    });

    const labelGeo = createLabelRingGeometry();
    const frontLabel = new THREE.Mesh(labelGeo, this.labelFrontMat);
    frontLabel.position.z = 0.0041;
    frontLabel.userData.albumId = album.id;

    const backLabel = new THREE.Mesh(labelGeo, this.labelBackMat);
    backLabel.rotation.y = Math.PI;
    backLabel.position.z = -0.0041;
    backLabel.userData.albumId = album.id;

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

    // Invisible slightly padded hit-box for effortless pointer selection when shelved tightly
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
    this.frontMat.roughness = bundle.jacketRoughnessOffset;
    this.frontMat.needsUpdate = true;

    this.backMat.map = bundle.backTexture;
    this.backMat.color.set('#ffffff');
    this.backMat.roughness = bundle.jacketRoughnessOffset;
    this.backMat.needsUpdate = true;

    this.spineMat.map = bundle.spineTexture;
    this.spineMat.color.set('#ffffff');
    this.spineMat.roughness = bundle.jacketRoughnessOffset;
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

  public update(dt: number, dampFactor: number, spinSpeed: number): void {
    const k = 1 - Math.exp(-dampFactor * dt);

    this.hoverAmount += (this.targetHover - this.hoverAmount) * k;
    this.pullOutAmount += (this.targetPullOut - this.pullOutAmount) * k;
    this.dimAmount += (this.targetDim - this.dimAmount) * k;
    this.highlightAmount += (this.targetHighlight - this.highlightAmount) * k;

    // Position & rotation damping with 3-axis shelf-clearance pathing
    const crossingUp = this.root.position.y < 2.38 && this.targetPosition.y > 2.38;
    const crossingDown =
      this.root.position.y > 2.38 && this.targetPosition.y < 2.25 && Math.abs(this.targetPosition.z) < 0.55;

    if (crossingUp || crossingDown) {
      this.root.position.x = THREE.MathUtils.lerp(this.root.position.x, this.targetPosition.x, k);
      if (this.root.position.z < 0.72) {
        // Pull forward clear of the shelf planks before changing vertical height
        this.root.position.z = THREE.MathUtils.lerp(this.root.position.z, Math.max(this.targetPosition.z, 0.8), k);
      } else {
        this.root.position.y = THREE.MathUtils.lerp(this.root.position.y, this.targetPosition.y, k);
        this.root.position.z = THREE.MathUtils.lerp(this.root.position.z, Math.max(this.targetPosition.z, 0.8), k);
      }
    } else {
      this.root.position.lerp(this.targetPosition, k);
    }

    const targetQuat = new THREE.Quaternion().setFromEuler(this.targetRotation);
    this.root.quaternion.slerp(targetQuat, k);

    const s = THREE.MathUtils.lerp(this.root.scale.x, this.targetScale, k);
    this.root.scale.setScalar(s);

    // Hover peek shifts the jacket slightly forward along its local -X (spine-out direction) or +Z
    // Since pullOutAmount slides the disc + sleeve out along +X (open pocket edge)
    const sleeveSlide = Math.min(0.18, this.pullOutAmount * 0.24);
    const discSlide = this.pullOutAmount * 0.56;
    this.innerSleeveMesh.position.x = -0.006 + sleeveSlide;
    this.discGroup.position.x = -0.004 + discSlide;

    if (spinSpeed > 0.001 && this.pullOutAmount > 0.25) {
      this.discGroup.rotation.z -= spinSpeed * dt;
    }

    // Search highlight glow
    if (this.highlightAmount > 0.02) {
      this.glowOutlineMesh.visible = true;
      this.glowMat.opacity = this.highlightAmount * 0.24;
    } else {
      this.glowOutlineMesh.visible = false;
    }

    // Subtle dim when filtering search
    const brightness = 1 - this.dimAmount * 0.62;
    this.frontMat.color.setRGB(
      this.frontMat.map ? brightness : this.frontMat.color.r,
      this.frontMat.map ? brightness : this.frontMat.color.g,
      this.frontMat.map ? brightness : this.frontMat.color.b
    );
    if (this.spineMat.map) {
      this.spineMat.color.setRGB(brightness, brightness, brightness);
    }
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
    roughness: 0.72,
    metalness: 0.02,
  });

  const label = new THREE.Mesh(createLabelRingGeometry(), labelMat);
  label.rotation.x = -Math.PI / 2;
  label.position.y = 0.0041;
  group.add(label);

  group.userData.dispose = () => {
    discMat.dispose();
    labelMat.dispose();
  };

  return group;
}
