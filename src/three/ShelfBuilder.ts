import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CustomWindowBackground, RoomAmbianceMode, ShelfMaterialTheme } from '../types/album';
import type { CustomMediaFeed } from './dreamworlds/DreamworldTypes';
import { getBrushedMetalTextures, getWoodTextures } from './ProceduralTextures';
import { WindowDiorama } from './WindowDiorama';
import { RoomPropsBuilder } from './RoomPropsBuilder';

export interface ShelfLayoutMetrics {
  totalWidth: number;
  credenzaTopY: number;
  turntablePos: THREE.Vector3;
  easelPos: THREE.Vector3;
  tierCentersY: number[];
  tierStartX: number;
  tierEndX: number;
  tierZ: number;
  displayRailSlots: THREE.Vector3[];
}

export const SHELF_METRICS: ShelfLayoutMetrics = {
  totalWidth: 5.68,
  credenzaTopY: 2.53,
  turntablePos: new THREE.Vector3(-1.94, 2.53, 0.06),
  easelPos: new THREE.Vector3(-0.6, 3.04, 0.09),
  tierCentersY: [1.9, 0.78],
  tierStartX: -2.62,
  tierEndX: 2.62,
  tierZ: 0.14,
  displayRailSlots: [
    new THREE.Vector3(-1.44, 3.76, -1.0),
    new THREE.Vector3(0.0, 3.76, -1.0),
    new THREE.Vector3(1.44, 3.76, -1.0),
  ],
};

function createVuMeterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#ffe8b6');
  bg.addColorStop(1, '#f4c570');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle vignette
  const vig = ctx.createRadialGradient(256, 240, 40, 256, 180, 320);
  vig.addColorStop(0, 'rgba(255,255,255,0.2)');
  vig.addColorStop(1, 'rgba(85,48,10,0.35)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 256);

  // Arc scale (-20 to +3 dB)
  const cx = 256;
  const cy = 285;
  const r = 195;
  ctx.strokeStyle = '#1c1510';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.22, Math.PI * 1.62);
  ctx.stroke();

  ctx.strokeStyle = '#c82820';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.62, Math.PI * 1.78);
  ctx.stroke();

  const marks = ['-20', '-10', '-7', '-5', '-3', '0', '+3'];
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.textAlign = 'center';
  marks.forEach((lbl, i) => {
    const a = Math.PI * (1.24 + (i / (marks.length - 1)) * 0.52);
    const x1 = cx + Math.cos(a) * (r - 10);
    const y1 = cy + Math.sin(a) * (r - 10);
    const x2 = cx + Math.cos(a) * (r + 12);
    const y2 = cy + Math.sin(a) * (r + 12);
    ctx.strokeStyle = i >= 5 ? '#c82820' : '#1c1510';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.fillStyle = i >= 5 ? '#c82820' : '#1c1510';
    ctx.fillText(lbl, cx + Math.cos(a) * (r - 30), cy + Math.sin(a) * (r - 30));
  });

  ctx.fillStyle = '#2b1e12';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('VU', 256, 204);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaqueTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfa252';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#6c4d18';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#1b1409';
  ctx.font = 'bold 26px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWovenRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich charcoal-espresso woven wool base
  ctx.fillStyle = '#1e1915';
  ctx.fillRect(0, 0, 512, 512);

  // Fine herringbone bouclé textile weave
  for (let y = 0; y < 512; y += 6) {
    for (let x = 0; x < 512; x += 12) {
      const alt = ((x / 12 + y / 6) % 2 === 0);
      ctx.fillStyle = alt ? 'rgba(255, 232, 200, 0.055)' : 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(x, y, 8, 3);
      ctx.fillStyle = alt ? 'rgba(218, 165, 92, 0.04)' : 'rgba(255, 255, 255, 0.02)';
      ctx.fillRect(x + 4, y + 3, 6, 2);
    }
  }

  // Architectural warm brass & cream double inset border
  ctx.strokeStyle = 'rgba(214, 168, 92, 0.42)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 472);
  ctx.strokeStyle = 'rgba(244, 232, 210, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 448, 448);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createFloorPlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#181411';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const shade = 20 + ((row * 13) % 9);
    ctx.fillStyle = `rgb(${shade + 5}, ${shade}, ${shade - 3})`;
    ctx.fillRect(0, y, 512, plankH - 2);

    // Subtle longitudinal grain
    for (let g = 0; g < 18; g++) {
      ctx.fillStyle = g % 2 === 0 ? 'rgba(255,220,180,0.025)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y + ((g * 3.5) % (plankH - 3)), 512, 1.5);
    }

    // Plank seam
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
    const jointX = ((row * 197 + 90) % 440) + 36;
    ctx.fillRect(jointX, y, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.anisotropy = 8;
  return tex;
}

function createDustMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 228, 175, 0.95)');
  grad.addColorStop(0.45, 'rgba(240, 185, 100, 0.35)');
  grad.addColorStop(1, 'rgba(240, 185, 100, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ShelfEnvironmentBuilder {
  public readonly root = new THREE.Group();
  public readonly shelfGroup = new THREE.Group();
  public readonly bookends: THREE.Mesh[] = [];

  private woodMat: THREE.MeshStandardMaterial;
  private backMat: THREE.MeshStandardMaterial;
  private feltMat: THREE.MeshStandardMaterial;
  private metalAccentMat: THREE.MeshStandardMaterial;
  private darkSteelMat: THREE.MeshStandardMaterial;
  private brushedAlumMat: THREE.MeshStandardMaterial;
  private ledStripMat: THREE.MeshStandardMaterial;
  private tubeGlowMat: THREE.MeshStandardMaterial;
  private floorMat: THREE.MeshStandardMaterial;
  private floorMesh!: THREE.Mesh;
  private rugMat!: THREE.MeshStandardMaterial;
  private rugMesh!: THREE.Mesh;
  private wallSlatMat: THREE.MeshStandardMaterial;
  private shelfLights: THREE.PointLight[] = [];
  private tubeLight: THREE.PointLight | null = null;
  private vuNeedles: THREE.Mesh[] = [];
  private wooferCones: THREE.Mesh[] = [];
  private dustPoints: THREE.Points | null = null;
  private dustBaseY: Float32Array | null = null;
  private roomBackdropGroup = new THREE.Group();
  private wallLedgeGroup = new THREE.Group();
  private easelStandGroup = new THREE.Group();
  private baseFloorColor = new THREE.Color('#151210');
  private stageFloorColor = new THREE.Color('#020203');
  private windowDiorama!: WindowDiorama;
  private roomProps!: RoomPropsBuilder;
  private ambiance: RoomAmbianceMode = 'malibu-sunset';
  private currentTheme: ShelfMaterialTheme = 'walnut-brass';
  private stageBlend = 0;
  private dreamworldActive = true;

  constructor(theme: ShelfMaterialTheme) {
    this.root.name = 'listening-room-environment';
    const woodMaps = getWoodTextures('walnut');
    const metalMaps = getBrushedMetalTextures();

    this.woodMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      roughnessMap: woodMaps.roughnessMap,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.52,
      metalness: 0.04,
    });

    this.backMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#171310'),
      roughness: 0.9,
      metalness: 0.03,
    });

    this.feltMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1b1816'),
      roughness: 0.96,
      metalness: 0.0,
    });

    this.metalAccentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d4a652'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.92,
      roughness: 0.22,
    });

    this.darkSteelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1b1c20'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.78,
      roughness: 0.34,
    });

    this.brushedAlumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8dde3'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.88,
      roughness: 0.24,
    });

    this.ledStripMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffe0b0'),
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });

    this.tubeGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff9d3b'),
      emissive: new THREE.Color('#ff6a00'),
      emissiveIntensity: 2.6,
      roughness: 0.2,
    });

    this.floorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a231e'),
      map: createFloorPlankTexture(),
      roughness: 0.48,
      metalness: 0.1,
    });

    this.wallSlatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#231d19'),
      roughness: 0.72,
      metalness: 0.04,
    });

    this.roomBackdropGroup.name = 'room-back-wall-and-window';
    this.root.add(this.roomBackdropGroup);

    this.buildArchitectureRoom();
    this.windowDiorama = new WindowDiorama(this.woodMat, this.darkSteelMat, this.metalAccentMat);
    this.roomBackdropGroup.add(this.windowDiorama.root);

    this.buildRecordCredenza();
    this.buildWallGalleryLedge();
    this.buildTubeAmplifier(0.58, SHELF_METRICS.credenzaTopY, 0.04);
    this.buildHeadphoneStand(2.26, SHELF_METRICS.credenzaTopY, 0.08);
    this.buildVinylBrush(2.18, SHELF_METRICS.credenzaTopY, 0.44);
    this.buildMonitorSpeaker(-3.52, -0.02, 0.18);
    this.buildMonitorSpeaker(3.52, -0.02, -0.18);
    this.buildSpeakerCables();
    this.buildAmbientDustMotes();

    this.roomProps = new RoomPropsBuilder(
      this.woodMat,
      this.metalAccentMat,
      this.darkSteelMat,
      SHELF_METRICS.credenzaTopY
    );
    this.root.add(this.roomProps.root);

    this.root.add(this.shelfGroup);
    this.applyTheme(theme);
    this.setAmbiance(this.ambiance);
  }

  private buildArchitectureRoom(): void {
    // Architectural dark oak plank studio floor with woven acoustic listening-room rug
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(38, 30), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = 0;
    this.floorMesh.receiveShadow = true;
    this.root.add(this.floorMesh);

    // Woven bouclé acoustic area rug framing credenza & studio monitors
    this.rugMat = new THREE.MeshStandardMaterial({
      map: createWovenRugTexture(),
      roughness: 0.94,
      metalness: 0.0,
    });
    this.rugMesh = new THREE.Mesh(new RoundedBoxGeometry(8.5, 0.016, 3.15, 2, 0.006), this.rugMat);
    this.rugMesh.position.set(0, 0.008, 0.42);
    this.rugMesh.receiveShadow = true;
    this.root.add(this.rugMesh);

    // Architectural perimeter wall panels surrounding the grand panoramic window cutout (x = -3.72..+3.72, y = 2.54..5.58)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#110e0d', roughness: 0.92, metalness: 0.03 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 0.24), wallMat);
    leftWall.position.set(-10.72, 6.5, -1.48);
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 0.24), wallMat);
    rightWall.position.set(10.72, 6.5, -1.48);
    rightWall.receiveShadow = true;
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.56, 0.24), wallMat);
    lowerWall.position.set(0, 1.28, -1.48);
    lowerWall.receiveShadow = true;
    const topWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 8.0, 0.24), wallMat);
    topWall.position.set(0, 9.64, -1.48);
    topWall.receiveShadow = true;
    this.roomBackdropGroup.add(leftWall, rightWall, lowerWall, topWall);

    // Baseboard shadow trim along wall floor junction
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 0.04), this.darkSteelMat);
    baseboard.position.set(0, 0.07, -1.32);
    this.roomBackdropGroup.add(baseboard);

    // Instanced vertical acoustic wood slats framing left/right flanking walls + lower wainscot below panoramic window
    const dummy = new THREE.Object3D();
    const tallSlatGeo = new RoundedBoxGeometry(0.058, 6.4, 0.052, 2, 0.008);
    const tallXs: number[] = [];
    for (let x = -6.2; x <= -3.78; x += 0.14) tallXs.push(x);
    for (let x = 3.78; x <= 6.22; x += 0.14) tallXs.push(x);
    const tallInst = new THREE.InstancedMesh(tallSlatGeo, this.wallSlatMat, tallXs.length);
    tallInst.receiveShadow = true;
    tallInst.castShadow = true;
    tallXs.forEach((x, i) => {
      dummy.position.set(x, 3.2, -1.33);
      dummy.updateMatrix();
      tallInst.setMatrixAt(i, dummy.matrix);
    });
    tallInst.instanceMatrix.needsUpdate = true;
    this.roomBackdropGroup.add(tallInst);

    const lowSlatGeo = new RoundedBoxGeometry(0.058, 2.5, 0.052, 2, 0.008);
    const lowXs: number[] = [];
    for (let x = -3.64; x <= 3.65; x += 0.14) lowXs.push(x);
    const lowInst = new THREE.InstancedMesh(lowSlatGeo, this.wallSlatMat, lowXs.length);
    lowInst.receiveShadow = true;
    lowXs.forEach((x, i) => {
      dummy.position.set(x, 1.26, -1.33);
      dummy.updateMatrix();
      lowInst.setMatrixAt(i, dummy.matrix);
    });
    lowInst.instanceMatrix.needsUpdate = true;
    this.roomBackdropGroup.add(lowInst);
  }

  private buildRecordCredenza(): void {
    const W = 5.68;
    const D = 1.24;
    const boardThick = 0.068;

    // 3 chamfered hardwood shelf planks (base=0.275, middle=1.395, top=2.495)
    const plankGeo = new RoundedBoxGeometry(W, boardThick, D, 3, 0.012);
    for (const py of [0.275, 1.395, 2.495]) {
      const plank = new THREE.Mesh(plankGeo, this.woodMat);
      plank.position.set(0, py, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.shelfGroup.add(plank);
    }

    // Soft acoustic wool felt shelf pads + subtle brass display rail lips for face-forward sleeves
    const feltGeo = new THREE.BoxGeometry(W - 0.18, 0.005, D - 0.18);
    const railLipGeo = new THREE.BoxGeometry(W - 0.24, 0.014, 0.012);
    for (const fy of [0.311, 1.431]) {
      const felt = new THREE.Mesh(feltGeo, this.feltMat);
      felt.position.set(0, fy, 0.02);
      felt.receiveShadow = true;
      this.shelfGroup.add(felt);

      for (const rz of [0.34, 0.14]) {
        const railLip = new THREE.Mesh(railLipGeo, this.metalAccentMat);
        railLip.position.set(0, fy + 0.008, rz);
        this.shelfGroup.add(railLip);
      }
    }

    // Precision outer side cheeks (height = 2.288 centered at 1.385)
    const sideGeo = new RoundedBoxGeometry(0.074, 2.288, D, 3, 0.012);
    for (const sx of [-W / 2 + 0.037, W / 2 - 0.037]) {
      const side = new THREE.Mesh(sideGeo, this.woodMat);
      side.position.set(sx, 1.385, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      this.shelfGroup.add(side);
    }

    // Brushed brass perimeter front edge trim on top & bottom decks
    const frontTrimGeo = new THREE.BoxGeometry(W - 0.12, 0.009, 0.009);
    for (const ty of [2.495, 0.275]) {
      const trim = new THREE.Mesh(frontTrimGeo, this.metalAccentMat);
      trim.position.set(0, ty, D / 2 + 0.002);
      this.shelfGroup.add(trim);
    }

    // 4 Machined brass front corner L-brackets
    const cornerH = new THREE.BoxGeometry(0.16, 0.022, 0.016);
    const cornerV = new THREE.BoxGeometry(0.022, 0.16, 0.016);
    const corners: Array<[number, number, number, number]> = [
      [-W / 2 + 0.08, 2.495, -1, -1],
      [W / 2 - 0.08, 2.495, 1, -1],
      [-W / 2 + 0.08, 0.275, -1, 1],
      [W / 2 - 0.08, 0.275, 1, 1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      const hBar = new THREE.Mesh(cornerH, this.metalAccentMat);
      hBar.position.set(cx, cy, D / 2 + 0.006);
      this.shelfGroup.add(hBar);
      const vBar = new THREE.Mesh(cornerV, this.metalAccentMat);
      vBar.position.set(cx + sx * 0.068, cy + sy * 0.068, D / 2 + 0.006);
      this.shelfGroup.add(vBar);
    }

    // Recessed acoustic back panel inside credenza
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 2.22, 0.032), this.backMat);
    backPanel.position.set(0, 1.385, -D / 2 + 0.046);
    backPanel.receiveShadow = true;
    this.shelfGroup.add(backPanel);

    // Internal bay divider posts + brass inlays (creating 3 spacious 1.81-unit bays per tier)
    const postGeo = new RoundedBoxGeometry(0.036, 1.055, 1.0, 2, 0.006);
    const inlayGeo = new THREE.BoxGeometry(0.015, 1.045, 0.014);
    for (const ty of [0.835, 1.945]) {
      for (const px of [-0.92, 0.92]) {
        const post = new THREE.Mesh(postGeo, this.woodMat);
        post.position.set(px, ty, -0.05);
        post.castShadow = true;
        post.receiveShadow = true;
        this.shelfGroup.add(post);

        const inlay = new THREE.Mesh(inlayGeo, this.metalAccentMat);
        inlay.position.set(px, ty, 0.452);
        this.shelfGroup.add(inlay);
      }
    }

    // Engraved brushed-brass bay index plaques mounted on shelf edges
    const plaqueGeo = new THREE.BoxGeometry(0.36, 0.038, 0.008);
    const plaques: Array<[number, number, string]> = [
      [-1.84, 1.395, '01 · CLASSICS'],
      [0.0, 1.395, '02 · FEATURED'],
      [1.84, 1.395, '03 · MODERN'],
      [-1.84, 0.275, '04 · DEEP CUTS'],
      [0.0, 0.275, '05 · ARCHIVE'],
      [1.84, 0.275, '06 · COLLECTION'],
    ];
    for (const [px, py, label] of plaques) {
      const mat = new THREE.MeshStandardMaterial({
        map: createPlaqueTexture(label),
        metalness: 0.72,
        roughness: 0.3,
      });
      const plaque = new THREE.Mesh(plaqueGeo, mat);
      plaque.position.set(px, py, D / 2 + 0.006);
      this.shelfGroup.add(plaque);
    }

    // Mid-century splayed tapered hardwood legs + polished brass leveling ferrules + stretcher frame
    const legUpperGeo = new THREE.CylinderGeometry(0.038, 0.026, 0.2, 24);
    const ferruleGeo = new THREE.CylinderGeometry(0.026, 0.02, 0.065, 24);
    const legSpecs: Array<[number, number, number, number]> = [
      [-2.58, -0.46, 0.14, 0.1],
      [2.58, -0.46, -0.14, 0.1],
      [-2.58, 0.46, 0.14, -0.1],
      [2.58, 0.46, -0.14, -0.1],
    ];
    for (const [lx, lz, rz, rx] of legSpecs) {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 0.24, lz);
      legGroup.rotation.set(rx, 0, rz);
      const woodLeg = new THREE.Mesh(legUpperGeo, this.woodMat);
      woodLeg.position.y = -0.095;
      woodLeg.castShadow = true;
      legGroup.add(woodLeg);
      const ferrule = new THREE.Mesh(ferruleGeo, this.metalAccentMat);
      ferrule.position.y = -0.218;
      ferrule.castShadow = true;
      legGroup.add(ferrule);
      this.shelfGroup.add(legGroup);
    }

    // Center support legs & horizontal brass stretcher bars
    for (const lz of [-0.42, 0.42]) {
      const centerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.245, 20), this.metalAccentMat);
      centerLeg.position.set(0, 0.122, lz);
      centerLeg.castShadow = true;
      this.shelfGroup.add(centerLeg);

      const stretcher = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 5.12, 12), this.metalAccentMat);
      stretcher.rotation.z = Math.PI / 2;
      stretcher.position.set(0, 0.14, lz);
      this.shelfGroup.add(stretcher);
    }

    // Recessed aluminum LED diffuser channels + twin wide-throw gallery lights per tier (bright front cover wash!)
    const channelGeo = new THREE.BoxGeometry(W - 0.22, 0.018, 0.034);
    const ledGeo = new THREE.BoxGeometry(W - 0.26, 0.01, 0.022);
    for (const ly of [2.456, 1.356]) {
      const housing = new THREE.Mesh(channelGeo, this.darkSteelMat);
      housing.position.set(0, ly + 0.002, 0.5);
      this.shelfGroup.add(housing);

      const strip = new THREE.Mesh(ledGeo, this.ledStripMat);
      strip.position.set(0, ly - 0.004, 0.5);
      this.shelfGroup.add(strip);

      // Pair of diffused gallery wash lights positioned cleanly forward to illuminate covers evenly without specular hotspots
      for (const lx of [-1.52, 1.52]) {
        const light = new THREE.PointLight('#ffd6a6', 1.04, 6.4, 1.15);
        light.position.set(lx, ly - 0.06, 1.24);
        this.shelfGroup.add(light);
        this.shelfLights.push(light);
      }
    }

    // Brass "Now Playing" easel stand beside turntable
    this.buildEaselStand(SHELF_METRICS.easelPos.x, SHELF_METRICS.credenzaTopY, SHELF_METRICS.easelPos.z);

    // 6 sliding machined metal bookends (used when a bay holds >5 deep-stack records)
    const bookendGeo = new RoundedBoxGeometry(0.022, 0.62, 0.56, 2, 0.005);
    for (let i = 0; i < 6; i++) {
      const bookend = new THREE.Mesh(bookendGeo, this.metalAccentMat);
      bookend.castShadow = true;
      bookend.visible = false;
      this.shelfGroup.add(bookend);
      this.bookends.push(bookend);
    }
  }

  private buildWallGalleryLedge(): void {
    // Full-width elevated walnut & brass hero gallery rail featuring Liked Music & top collections
    const ledgeGroup = this.wallLedgeGroup;
    ledgeGroup.position.set(0, 3.22, -1.06);

    const plank = new THREE.Mesh(new RoundedBoxGeometry(4.68, 0.048, 0.28, 3, 0.008), this.woodMat);
    plank.castShadow = true;
    plank.receiveShadow = true;
    ledgeGroup.add(plank);

    const lip = new THREE.Mesh(new RoundedBoxGeometry(4.68, 0.058, 0.02, 2, 0.005), this.metalAccentMat);
    lip.position.set(0, 0.024, 0.132);
    ledgeGroup.add(lip);

    // Engraved brass hero plaques under the 3 featured top-row slots
    const heroPlaqueGeo = new THREE.BoxGeometry(0.42, 0.036, 0.008);
    const heroLabels: Array<[number, string]> = [
      [-1.44, '★ LIKED MUSIC'],
      [0.0, '★ FAVORITES'],
      [1.44, '★ FEATURED'],
    ];
    for (const [hx, lbl] of heroLabels) {
      const mat = new THREE.MeshStandardMaterial({
        map: createPlaqueTexture(lbl),
        metalness: 0.76,
        roughness: 0.26,
      });
      const plaque = new THREE.Mesh(heroPlaqueGeo, mat);
      plaque.position.set(hx, 0.024, 0.145);
      ledgeGroup.add(plaque);
    }

    // Twin slender vertical brass suspension rods anchoring the floating gallery ledge cleanly to the window header
    const suspRodGeo = new THREE.CylinderGeometry(0.011, 0.011, 2.48, 12);
    for (const rx of [-2.12, 2.12]) {
      const rod = new THREE.Mesh(suspRodGeo, this.metalAccentMat);
      rod.position.set(rx, 1.24, -0.06);
      ledgeGroup.add(rod);
    }

    // Three articulated brass picture spotlights suspended cleanly from an overhead track bar
    const trackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 4.3, 12), this.metalAccentMat);
    trackBar.rotation.z = Math.PI / 2;
    trackBar.position.set(0, 1.24, -0.06);
    ledgeGroup.add(trackBar);

    for (const sx of [-1.44, 0.0, 1.44]) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 1.24, -0.06),
        new THREE.Vector3(sx, 1.3, 0.18),
        new THREE.Vector3(sx, 1.2, 0.4),
      ]);
      const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 18, 0.008, 10, false), this.metalAccentMat);
      ledgeGroup.add(arm);

      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.052, 0.11, 24), this.metalAccentMat);
      hood.position.set(sx, 1.15, 0.42);
      hood.rotation.x = 0.45;
      ledgeGroup.add(hood);

      const bulb = new THREE.Mesh(
        new THREE.CircleGeometry(0.042, 18),
        new THREE.MeshBasicMaterial({ color: '#ffebd0' })
      );
      bulb.position.set(sx, 1.105, 0.395);
      bulb.rotation.x = Math.PI / 2 + 0.45;
      ledgeGroup.add(bulb);
    }

    // Balanced gallery wash light illuminating the 3 top-ledge featured covers without blowing out white sleeves
    const galleryWash = new THREE.PointLight('#ffe0b5', 0.68, 6.2, 1.45);
    galleryWash.position.set(0, 1.05, 0.78);
    ledgeGroup.add(galleryWash);

    this.shelfGroup.add(ledgeGroup);
  }

  private buildTubeAmplifier(x: number, baseY: number, z: number): void {
    const amp = new THREE.Group();
    amp.name = 'hi-fi-tube-amplifier';
    amp.position.set(x, baseY, z);

    // Rubber isolation feet
    const footGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.02, 18);
    for (const [fx, fz] of [
      [-0.4, -0.26],
      [0.4, -0.26],
      [-0.4, 0.26],
      [0.4, 0.26],
    ]) {
      const ft = new THREE.Mesh(footGeo, this.metalAccentMat);
      ft.position.set(fx, 0.01, fz);
      amp.add(ft);
    }

    // Chassis lower deck + walnut side cheeks
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.94, 0.2, 0.68, 3, 0.01), this.darkSteelMat);
    chassis.position.y = 0.12;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    amp.add(chassis);

    const cheekGeo = new RoundedBoxGeometry(0.036, 0.21, 0.69, 2, 0.006);
    for (const cx of [-0.478, 0.478]) {
      const cheek = new THREE.Mesh(cheekGeo, this.woodMat);
      cheek.position.set(cx, 0.12, 0);
      cheek.castShadow = true;
      amp.add(cheek);
    }

    // Brushed champagne/aluminum front faceplate
    const faceplate = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.19, 0.018, 3, 0.004), this.brushedAlumMat);
    faceplate.position.set(0, 0.12, 0.34);
    amp.add(faceplate);

    // Dual backlit analog VU meters with live-swinging needles
    const vuTex = createVuMeterTexture();
    const vuScreenMat = new THREE.MeshStandardMaterial({
      map: vuTex,
      emissive: new THREE.Color('#ffbe55'),
      emissiveMap: vuTex,
      emissiveIntensity: 0.72,
      roughness: 0.2,
    });
    const needleMat = new THREE.MeshBasicMaterial({ color: '#1b120a' });

    for (const vx of [-0.14, 0.14]) {
      const bezel = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.115, 0.012, 2, 0.003), this.darkSteelMat);
      bezel.position.set(vx, 0.135, 0.348);
      amp.add(bezel);

      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.216, 0.095), vuScreenMat);
      screen.position.set(vx, 0.135, 0.355);
      amp.add(screen);

      // Pivoting VU needle
      const needlePivot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.08, 0.003), needleMat);
      needlePivot.geometry.translate(0, 0.04, 0);
      needlePivot.position.set(vx, 0.086, 0.357);
      needlePivot.rotation.z = 0.68; // resting left (-20dB)
      amp.add(needlePivot);
      this.vuNeedles.push(needlePivot);
    }

    // Knurled rotary control knobs (Input left, Master Volume right, Tone small knobs)
    const bigKnobGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.032, 32);
    bigKnobGeo.rotateX(Math.PI / 2);
    for (const kx of [-0.36, 0.36]) {
      const knob = new THREE.Mesh(bigKnobGeo, this.metalAccentMat);
      knob.position.set(kx, 0.13, 0.36);
      knob.castShadow = true;
      amp.add(knob);
    }

    const smallKnobGeo = new THREE.CylinderGeometry(0.018, 0.019, 0.024, 24);
    smallKnobGeo.rotateX(Math.PI / 2);
    for (const kx of [-0.26, -0.19, 0.19, 0.26]) {
      const sk = new THREE.Mesh(smallKnobGeo, this.darkSteelMat);
      sk.position.set(kx, 0.056, 0.358);
      amp.add(sk);
    }

    // Power jewel LED + chrome vintage toggle switch
    const pwrLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.008, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 2.2 })
    );
    pwrLed.position.set(-0.41, 0.058, 0.353);
    amp.add(pwrLed);

    const toggleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.012, 14), this.brushedAlumMat);
    toggleBase.rotation.x = Math.PI / 2;
    toggleBase.position.set(-0.355, 0.058, 0.352);
    amp.add(toggleBase);
    const toggleBat = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.028, 10), this.brushedAlumMat);
    toggleBat.rotation.x = Math.PI / 2 - 0.32;
    toggleBat.position.set(-0.355, 0.062, 0.365);
    amp.add(toggleBat);

    // 4 Glowing Vacuum Tubes atop chassis (with internal copper anode cages, getter caps & tungsten heaters)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#fff6e8',
      roughness: 0.08,
      metalness: 0.06,
      transparent: true,
      opacity: 0.32,
      transmission: 0.65,
      clearcoat: 1,
    });
    const anodeMat = new THREE.MeshStandardMaterial({
      color: '#6b4934',
      metalness: 0.78,
      roughness: 0.38,
    });
    const getterMat = new THREE.MeshStandardMaterial({
      color: '#a8b2bd',
      metalness: 0.94,
      roughness: 0.14,
    });
    const socketGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.022, 20);
    const tubeGlassGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.125, 24);
    const anodeGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.068, 12, 1, true);
    const filamentGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.088, 12);

    for (const tx of [-0.27, -0.09, 0.09, 0.27]) {
      const sock = new THREE.Mesh(socketGeo, this.metalAccentMat);
      sock.position.set(tx, 0.23, 0.08);
      amp.add(sock);

      const anode = new THREE.Mesh(anodeGeo, anodeMat);
      anode.position.set(tx, 0.286, 0.08);
      amp.add(anode);

      const fil = new THREE.Mesh(filamentGeo, this.tubeGlowMat);
      fil.position.set(tx, 0.285, 0.08);
      amp.add(fil);

      const glass = new THREE.Mesh(tubeGlassGeo, glassMat);
      glass.position.set(tx, 0.295, 0.08);
      amp.add(glass);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.024, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
      dome.position.set(tx, 0.357, 0.08);
      amp.add(dome);

      const getterCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.023, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.28),
        getterMat
      );
      getterCap.position.set(tx, 0.359, 0.08);
      amp.add(getterCap);
    }

    // Rear power transformer blocks
    const xfmrGeo = new RoundedBoxGeometry(0.24, 0.16, 0.22, 2, 0.01);
    for (const rx of [-0.28, 0, 0.28]) {
      const xfmr = new THREE.Mesh(xfmrGeo, this.darkSteelMat);
      xfmr.position.set(rx, 0.3, -0.17);
      xfmr.castShadow = true;
      amp.add(xfmr);
    }

    // Engraved brushed-brass brand legend on tube amp faceplate
    const ampBadge = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.022, 0.004),
      new THREE.MeshStandardMaterial({
        map: createPlaqueTexture('VINYLFM MODEL-88'),
        metalness: 0.78,
        roughness: 0.24,
      })
    );
    ampBadge.position.set(0, 0.042, 0.352);
    amp.add(ampBadge);

    // Subtle brass protective guard rails flanking vacuum tube bay
    const guardRailGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.74, 10);
    guardRailGeo.rotateZ(Math.PI / 2);
    const frontGuard = new THREE.Mesh(guardRailGeo, this.metalAccentMat);
    frontGuard.position.set(0, 0.275, 0.195);
    amp.add(frontGuard);

    // Subtle warm vacuum-tube point light
    this.tubeLight = new THREE.PointLight('#ff8426', 0.55, 1.8, 2);
    this.tubeLight.position.set(0, 0.36, 0.12);
    amp.add(this.tubeLight);

    this.shelfGroup.add(amp);
  }

  private buildHeadphoneStand(x: number, baseY: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = -0.35;

    // Weighted brass base & arched wooden pillar
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.155, 0.024, 36), this.metalAccentMat);
    base.position.y = 0.012;
    base.castShadow = true;
    group.add(base);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.44, 20), this.woodMat);
    stem.position.y = 0.23;
    stem.castShadow = true;
    group.add(stem);

    const cradle = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.022, 0.075, 2, 0.008), this.metalAccentMat);
    cradle.position.y = 0.455;
    group.add(cradle);

    // Sculpted Open-Back Audiophile Headphones resting on stand
    const hp = new THREE.Group();
    hp.position.set(0, 0.27, 0);

    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.018, 14, 42, Math.PI * 1.12),
      this.darkSteelMat
    );
    headband.rotation.z = -0.19;
    headband.position.y = 0.03;
    headband.castShadow = true;
    hp.add(headband);

    const cupWoodGeo = new THREE.CylinderGeometry(0.088, 0.082, 0.044, 32);
    cupWoodGeo.rotateZ(Math.PI / 2);
    const padGeo = new THREE.TorusGeometry(0.074, 0.022, 14, 32);
    padGeo.rotateY(Math.PI / 2);
    const grilleGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.008, 28);
    grilleGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(cupWoodGeo, this.woodMat);
      cup.position.set(side * 0.155, -0.02, 0);
      cup.castShadow = true;
      hp.add(cup);

      const grille = new THREE.Mesh(grilleGeo, this.metalAccentMat);
      grille.position.set(side * 0.178, -0.02, 0);
      hp.add(grille);

      const pad = new THREE.Mesh(padGeo, this.feltMat);
      pad.position.set(side * 0.125, -0.02, 0);
      hp.add(pad);
    }

    group.add(hp);
    this.shelfGroup.add(group);
  }

  private buildMonitorSpeaker(x: number, z: number, rotY: number): void {
    const spk = new THREE.Group();
    spk.name = 'hifi-monitor-speaker';
    spk.position.set(x, 0, z);
    spk.rotation.y = rotY;

    // Weighted steel stand plinth + 4 brass isolation spikes
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.045, 0.72, 2, 0.006), this.darkSteelMat);
    plinth.position.y = 0.045;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    spk.add(plinth);

    const spikeGeo = new THREE.ConeGeometry(0.018, 0.032, 14);
    spikeGeo.rotateX(Math.PI);
    for (const [sx, sz] of [
      [-0.28, -0.3],
      [0.28, -0.3],
      [-0.28, 0.3],
      [0.28, 0.3],
    ]) {
      const spike = new THREE.Mesh(spikeGeo, this.metalAccentMat);
      spike.position.set(sx, 0.016, sz);
      spk.add(spike);
    }

    // Twin matte steel stand columns
    const colGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.18, 24);
    for (const cz of [-0.14, 0.14]) {
      const col = new THREE.Mesh(colGeo, this.darkSteelMat);
      col.position.set(0, 0.65, cz);
      col.castShadow = true;
      spk.add(col);
    }

    const topPlate = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.028, 0.66, 2, 0.005), this.darkSteelMat);
    topPlate.position.y = 1.25;
    spk.add(topPlate);

    // Hardwood 2-way Studio Monitor Cabinet
    const cab = new THREE.Mesh(new RoundedBoxGeometry(0.68, 1.12, 0.74, 4, 0.022), this.woodMat);
    cab.position.y = 1.825;
    cab.castShadow = true;
    cab.receiveShadow = true;
    spk.add(cab);

    // Matte black acoustic front baffle
    const baffle = new THREE.Mesh(new RoundedBoxGeometry(0.62, 1.05, 0.024, 3, 0.008), this.darkSteelMat);
    baffle.position.set(0, 1.825, 0.365);
    spk.add(baffle);

    // 6.5" Woven Copper-Cone Woofer (LatheGeometry concave cone + surround + phase plug)
    const surround = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.024, 16, 48),
      new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.78 })
    );
    surround.position.set(0, 1.66, 0.378);
    spk.add(surround);

    const wooferRing = new THREE.Mesh(new THREE.TorusGeometry(0.252, 0.01, 12, 48), this.metalAccentMat);
    wooferRing.position.set(0, 1.66, 0.38);
    spk.add(wooferRing);

    const conePts = [
      new THREE.Vector2(0.032, -0.055),
      new THREE.Vector2(0.11, -0.032),
      new THREE.Vector2(0.215, 0.004),
    ];
    const coneGeo = new THREE.LatheGeometry(conePts, 48);
    coneGeo.rotateX(Math.PI / 2);
    const copperConeMat = new THREE.MeshStandardMaterial({
      color: '#c27a3e',
      metalness: 0.68,
      roughness: 0.34,
    });
    const coneMesh = new THREE.Mesh(coneGeo, copperConeMat);
    coneMesh.position.set(0, 1.66, 0.382);
    spk.add(coneMesh);
    this.wooferCones.push(coneMesh);

    const phasePlug = new THREE.Mesh(new THREE.SphereGeometry(0.042, 24, 16), this.metalAccentMat);
    phasePlug.scale.set(1, 1, 1.35);
    phasePlug.position.set(0, 1.66, 0.345);
    spk.add(phasePlug);

    // 1" Silk Dome Tweeter + Brushed Waveguide Horn
    const waveguide = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 16, 36), this.brushedAlumMat);
    waveguide.position.set(0, 2.13, 0.378);
    spk.add(waveguide);

    const tweeterDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 24, 16),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.42, metalness: 0.2 })
    );
    tweeterDome.scale.set(1, 1, 0.55);
    tweeterDome.position.set(0, 2.13, 0.372);
    spk.add(tweeterDome);

    // Flared Bass Reflex Port below woofer
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 10, 28), this.darkSteelMat);
    portRing.position.set(0, 1.375, 0.378);
    spk.add(portRing);

    const portHole = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 24),
      new THREE.MeshBasicMaterial({ color: '#050506' })
    );
    portHole.position.set(0, 1.375, 0.379);
    spk.add(portHole);

    this.root.add(spk);
  }

  private buildEaselStand(x: number, baseY: number, z: number): void {
    const group = this.easelStandGroup;
    group.position.set(x, baseY, z);

    const base = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.024, 0.19, 2, 0.005), this.metalAccentMat);
    base.position.y = 0.012;
    base.castShadow = true;
    group.add(base);

    const feltPad = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.004, 0.12), this.feltMat);
    feltPad.position.set(0, 0.025, 0.01);
    group.add(feltPad);

    const backSupport = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.42, 0.022, 2, 0.004), this.metalAccentMat);
    backSupport.position.set(0, 0.21, -0.062);
    backSupport.rotation.x = -0.16;
    group.add(backSupport);

    const frontLip = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.036, 0.016, 2, 0.004), this.metalAccentMat);
    frontLip.position.set(0, 0.032, 0.076);
    group.add(frontLip);

    const npPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.026, 0.006),
      new THREE.MeshStandardMaterial({
        map: createPlaqueTexture('NOW PLAYING'),
        metalness: 0.78,
        roughness: 0.24,
      })
    );
    npPlaque.position.set(0, 0.032, 0.086);
    group.add(npPlaque);

    this.shelfGroup.add(group);
  }

  private buildVinylBrush(x: number, baseY: number, z: number): void {
    // Tactile walnut & velvet anti-static vinyl cleaning brush beside turntable
    const brush = new THREE.Group();
    brush.position.set(x, baseY, z);
    brush.rotation.y = 0.28;

    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.042, 0.068, 3, 0.012), this.woodMat);
    handle.position.y = 0.032;
    handle.castShadow = true;
    brush.add(handle);

    const brassBand = new THREE.Mesh(new RoundedBoxGeometry(0.224, 0.008, 0.071, 2, 0.002), this.metalAccentMat);
    brassBand.position.y = 0.016;
    brush.add(brassBand);

    const velvetPad = new THREE.Mesh(
      new RoundedBoxGeometry(0.214, 0.016, 0.062, 2, 0.006),
      new THREE.MeshStandardMaterial({ color: '#1b1310', roughness: 0.98 })
    );
    velvetPad.position.y = 0.008;
    brush.add(velvetPad);

    this.shelfGroup.add(brush);
  }

  private buildSpeakerCables(): void {
    // Braided cloth audiophile speaker cables routing cleanly behind credenza to left & right monitors
    const cableMat = new THREE.MeshStandardMaterial({
      color: '#463322',
      roughness: 0.85,
      metalness: 0.12,
    });
    const leftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.55, 2.66, -0.32),
      new THREE.Vector3(0.2, 2.55, -0.78),
      new THREE.Vector3(-1.4, 1.35, -0.84),
      new THREE.Vector3(-2.9, 0.25, -0.64),
      new THREE.Vector3(-3.45, 1.5, -0.36),
    ]);
    const rightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.0, 2.66, -0.32),
      new THREE.Vector3(1.85, 2.52, -0.78),
      new THREE.Vector3(2.85, 1.25, -0.76),
      new THREE.Vector3(3.18, 0.28, -0.58),
      new THREE.Vector3(3.45, 1.5, -0.36),
    ]);

    for (const curve of [leftCurve, rightCurve]) {
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.011, 8, false), cableMat);
      this.root.add(mesh);
    }
  }

  private buildAmbientDustMotes(): void {
    // Subtle slow-drifting golden bokeh motes in the upper spotlight beams
    const count = 56;
    const positions = new Float32Array(count * 3);
    const baseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const seed = (i + 1) * 1.6180339;
      positions[i * 3] = ((Math.sin(seed * 19.3) * 0.5) * 6.8);
      const y = 1.4 + (Math.abs(Math.sin(seed * 7.13)) * 3.15);
      positions[i * 3 + 1] = y;
      baseY[i] = y;
      positions[i * 3 + 2] = -0.8 + (Math.cos(seed * 13.7) * 0.5 + 0.5) * 2.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: createDustMoteTexture(),
      size: 0.042,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.dustBaseY = baseY;
    this.root.add(this.dustPoints);
  }

  public setCustomBackground(bg: CustomWindowBackground | null): void {
    this.windowDiorama?.setCustomBackground(bg);
  }

  public setCustomRainOverlay(enabled: boolean): void {
    this.windowDiorama?.setCustomRainOverlay(enabled);
  }

  public setCustomTint(tintHex: string): void {
    this.windowDiorama?.setCustomTint(tintHex);
  }

  public getWindowVideoDebug() {
    return this.windowDiorama?.getActiveVideoDebug() ?? null;
  }

  public getCustomMediaFeed(): CustomMediaFeed | null {
    return this.windowDiorama?.getCustomMediaFeed() ?? null;
  }

  public resumeActiveVideo(): void {
    this.windowDiorama?.resumeActiveVideo();
  }

  /**
   * Smoothly dissolves/recedes the back wall, panoramic window video, upper wall ledge,
   * tabletop easel stand, and (in Dreamworld Stage mode) the room floor, rug, arc lamp,
   * and indoor monstera plant while keeping the entire walnut credenza, speakers & 12 records crisp!
   */
  public setStageBlend(blend: number, dreamworldActive = true): void {
    this.stageBlend = Math.max(0, Math.min(1, blend));
    this.dreamworldActive = dreamworldActive;
    const ease = this.stageBlend * this.stageBlend * (3 - 2 * this.stageBlend);

    this.roomBackdropGroup.position.z = -ease * 2.8;
    const hideWall = this.stageBlend > 0.56;
    this.roomBackdropGroup.visible = !hideWall;
    this.windowDiorama?.setStageSuspended(hideWall, dreamworldActive);

    this.wallLedgeGroup.position.z = -1.06 - ease * 2.65;
    this.wallLedgeGroup.position.y = 3.22 + ease * 0.45;
    this.wallLedgeGroup.visible = this.stageBlend < 0.56;

    // Tuck away empty tabletop brass easel stand cleanly once the Hero Vinyl Stage rises above it
    this.easelStandGroup.visible = this.stageBlend < 0.34;
    this.easelStandGroup.scale.setScalar(Math.max(0.01, 1 - Math.min(1, this.stageBlend * 2.9)));

    if (dreamworldActive) {
      // Dissolve indoor hardwood floor, woven rug, arc floor lamp & indoor plant cleanly into the 3D Dreamworld!
      const floorAlpha = Math.max(0, 1 - ease * 1.92);
      const floorFade = floorAlpha < 0.995;
      if (this.floorMat.transparent !== floorFade) {
        this.floorMat.transparent = floorFade;
        this.floorMat.needsUpdate = true;
      }
      this.floorMat.opacity = floorAlpha;
      this.floorMat.depthWrite = floorAlpha > 0.65;
      this.floorMat.color.copy(this.baseFloorColor);
      this.floorMat.roughness = 0.48;
      this.floorMat.metalness = 0.1;
      this.floorMesh.visible = floorAlpha > 0.015;

      const rugAlpha = Math.max(0, 1 - ease * 2.15);
      const rugFade = rugAlpha < 0.995;
      if (this.rugMat.transparent !== rugFade) {
        this.rugMat.transparent = rugFade;
        this.rugMat.needsUpdate = true;
      }
      this.rugMat.opacity = rugAlpha;
      this.rugMat.depthWrite = rugAlpha > 0.65;
      this.rugMesh.visible = rugAlpha > 0.015;

      this.roomProps?.setRoomDissolve(ease);
      if (this.dustPoints) {
        this.dustPoints.visible = ease < 0.5;
      }
    } else {
      // Classic v5.3.2 Obsidian Stage behavior (instant hot fallback!)
      if (this.floorMat.transparent) {
        this.floorMat.transparent = false;
        this.floorMat.needsUpdate = true;
      }
      this.floorMat.opacity = 1;
      this.floorMat.depthWrite = true;
      this.floorMesh.visible = true;
      this.floorMat.color.lerpColors(this.baseFloorColor, this.stageFloorColor, ease);
      this.floorMat.roughness = THREE.MathUtils.lerp(0.48, 0.92, ease);
      this.floorMat.metalness = THREE.MathUtils.lerp(0.1, 0.0, ease);

      if (this.rugMat.transparent) {
        this.rugMat.transparent = false;
        this.rugMat.needsUpdate = true;
      }
      this.rugMat.opacity = 1;
      this.rugMat.depthWrite = true;
      this.rugMesh.visible = true;

      this.roomProps?.setRoomDissolve(0);
      if (this.dustPoints) {
        this.dustPoints.visible = true;
      }
    }
  }

  public setAmbiance(mode: RoomAmbianceMode): void {
    this.ambiance = mode;
    this.windowDiorama?.setMode(mode);
    if (mode === 'tokyo-rain') this.roomProps?.setLampMood(2.15, '#ffab52');
    else if (mode === 'malibu-sunset') this.roomProps?.setLampMood(1.55, '#ffb968');
    else if (mode === 'nordic-cabin') this.roomProps?.setLampMood(2.05, '#ff9848');
    else if (mode === 'kyoto-sunny') this.roomProps?.setLampMood(0.7, '#ffe7c4');
    else if (mode === 'neon-bar') this.roomProps?.setLampMood(1.65, '#f0abfc');
    else this.roomProps?.setLampMood(1.5, '#ffbf78');
    this.applyTheme(this.currentTheme);
  }

  public setAudioEnergy(energy: number, dt = 0.016): void {
    const e = Math.max(0, Math.min(1, energy));
    this.ledStripMat.emissiveIntensity = 1.15 + e * 0.48;
    for (const light of this.shelfLights) {
      light.intensity = 0.66 + e * 0.26;
    }

    const now = performance.now() * 0.001;
    if (this.dustPoints && this.dustBaseY) {
      const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.dustBaseY.length; i++) {
        posAttr.setY(i, this.dustBaseY[i] + Math.sin(now * 0.45 + i * 0.85) * 0.06);
      }
      posAttr.needsUpdate = true;
    }

    if (this.stageBlend < 0.92) {
      this.windowDiorama?.update(dt, e);
    } else if (this.dreamworldActive && this.ambiance === 'custom') {
      this.windowDiorama?.updateCustomDeckOnly();
    }
    this.roomProps?.update(dt, now);

    this.vuNeedles.forEach((needle, idx) => {
      const stereoVar = idx === 0 ? Math.sin(now * 7.3) * 0.08 : Math.cos(now * 6.7) * 0.08;
      const targetAngle = 0.68 - Math.min(1.22, (e + (e > 0.02 ? stereoVar : 0)) * 1.18);
      needle.rotation.z += (targetAngle - needle.rotation.z) * 0.22;
    });

    if (this.tubeLight) {
      this.tubeLight.intensity = 0.5 + e * 0.48;
    }
    this.tubeGlowMat.emissiveIntensity = 2.6 + e * 1.1;

    const excursion = e * 0.011 * Math.sin(now * 28.0);
    for (const cone of this.wooferCones) {
      cone.position.z = 0.382 + excursion;
    }
  }

  public applyTheme(theme: ShelfMaterialTheme): void {
    this.currentTheme = theme;
    const woodKey = theme === 'birch-silver' ? 'birch' : theme === 'obsidian-steel' ? 'ebony' : 'walnut';
    const maps = getWoodTextures(woodKey);
    this.woodMat.map = maps.map;
    this.woodMat.roughnessMap = maps.roughnessMap;
    this.woodMat.bumpMap = maps.bumpMap;
    this.woodMat.needsUpdate = true;

    if (theme === 'obsidian-steel') {
      this.metalAccentMat.color.set('#a0aab5');
      this.metalAccentMat.roughness = 0.28;
      this.backMat.color.set('#0e0f12');
      this.baseFloorColor.set('#101115');
      this.wallSlatMat.color.set('#1a1c22');
      this.ledStripMat.emissive.set('#9fd2ff');
      this.ledStripMat.color.set('#dcefff');
      this.shelfLights.forEach((l) => l.color.set('#b9dcff'));
    } else if (theme === 'birch-silver') {
      this.metalAccentMat.color.set('#d5dae0');
      this.metalAccentMat.roughness = 0.22;
      this.backMat.color.set('#c7beb0');
      this.baseFloorColor.set('#272420');
      this.wallSlatMat.color.set('#40382e');
      this.ledStripMat.emissive.set('#ffe4b8');
      this.ledStripMat.color.set('#fff3db');
      this.shelfLights.forEach((l) => l.color.set('#ffe7c2'));
    } else {
      this.metalAccentMat.color.set('#d4a652');
      this.metalAccentMat.roughness = 0.22;
      this.backMat.color.set('#171310');
      this.baseFloorColor.set('#151210');
      this.wallSlatMat.color.set('#231d19');
      this.ledStripMat.emissive.set('#ffaa44');
      this.ledStripMat.color.set('#ffe0b0');
      this.shelfLights.forEach((l) => l.color.set('#ffbe78'));
    }
    if (!this.dreamworldActive) {
      this.floorMat.color.lerpColors(
        this.baseFloorColor,
        this.stageFloorColor,
        this.stageBlend * this.stageBlend * (3 - 2 * this.stageBlend)
      );
    } else {
      this.floorMat.color.copy(this.baseFloorColor);
    }

    // Ambiance color accent overrides on cabinet LEDs
    if (this.ambiance === 'tokyo-rain') {
      this.ledStripMat.emissive.set('#ff9d42');
      this.shelfLights.forEach((l) => l.color.set('#ffbc78'));
    } else if (this.ambiance === 'nordic-cabin') {
      this.ledStripMat.emissive.set('#ff8234');
      this.shelfLights.forEach((l) => l.color.set('#ffb172'));
    } else if (this.ambiance === 'kyoto-sunny') {
      this.ledStripMat.emissive.set('#fff1d4');
      this.shelfLights.forEach((l) => l.color.set('#fff2dc'));
    } else if (this.ambiance === 'neon-bar') {
      this.ledStripMat.emissive.set('#22d3ee');
      this.ledStripMat.color.set('#cffafe');
      this.shelfLights.forEach((l) => l.color.set('#67e8f9'));
    }
  }
}
