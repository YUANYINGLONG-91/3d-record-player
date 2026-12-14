import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ShelfMaterialTheme } from '../types/album';
import { getBrushedMetalTextures, getWoodTextures } from './ProceduralTextures';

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
  totalWidth: 4.8,
  credenzaTopY: 2.34,
  turntablePos: new THREE.Vector3(-1.35, 2.34, 0.04),
  easelPos: new THREE.Vector3(-0.08, 2.86, -0.14),
  tierCentersY: [1.74, 0.62],
  tierStartX: -2.14,
  tierEndX: 2.14,
  tierZ: 0.02,
  displayRailSlots: [
    new THREE.Vector3(0.95, 2.86, -0.14),
    new THREE.Vector3(1.92, 2.86, -0.14),
  ],
};

export class ShelfEnvironmentBuilder {
  public readonly root = new THREE.Group();
  public readonly shelfGroup = new THREE.Group();
  public readonly bookends: THREE.Mesh[] = [];

  private woodMat: THREE.MeshStandardMaterial;
  private backMat: THREE.MeshStandardMaterial;
  private feltMat: THREE.MeshStandardMaterial;
  private metalAccentMat: THREE.MeshStandardMaterial;
  private ledStripMat: THREE.MeshStandardMaterial;
  private floorMat: THREE.MeshStandardMaterial;
  private wallSlatMat: THREE.MeshStandardMaterial;
  private shelfLights: THREE.PointLight[] = [];

  constructor(theme: ShelfMaterialTheme) {
    this.root.name = 'listening-room-environment';
    const woodMaps = getWoodTextures('walnut');
    const metalMaps = getBrushedMetalTextures();

    this.woodMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      roughnessMap: woodMaps.roughnessMap,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.0038,
      roughness: 0.54,
      metalness: 0.04,
    });

    this.backMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#181411'),
      roughness: 0.9,
      metalness: 0.03,
    });

    this.feltMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1c1917'),
      roughness: 0.95,
      metalness: 0.0,
    });

    this.metalAccentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d3a654'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.91,
      roughness: 0.23,
    });

    this.ledStripMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffe0b0'),
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });

    this.floorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#151210'),
      roughness: 0.56,
      metalness: 0.1,
    });

    this.wallSlatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#231d19'),
      roughness: 0.72,
      metalness: 0.04,
    });

    this.buildArchitectureRoom();
    this.buildRecordCredenza();
    this.root.add(this.shelfGroup);
    this.applyTheme(theme);
  }

  private buildArchitectureRoom(): void {
    // Matte studio floor receiving crisp soft contact shadows
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 28), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Subtle dark architectural acoustic wall backdrop behind credenza
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 16),
      new THREE.MeshStandardMaterial({ color: '#100e0d', roughness: 0.94, metalness: 0.02 })
    );
    backWall.position.set(0, 7.5, -1.36);
    backWall.receiveShadow = true;
    this.root.add(backWall);

    // Architectural vertical acoustic slats using 1 InstancedMesh draw call (65 slats)
    const slatGeo = new RoundedBoxGeometry(0.056, 5.4, 0.046, 2, 0.008);
    const xs: number[] = [];
    for (let x = -4.64; x <= 4.65; x += 0.145) xs.push(x);
    const slatInst = new THREE.InstancedMesh(slatGeo, this.wallSlatMat, xs.length);
    slatInst.receiveShadow = true;
    slatInst.castShadow = true;
    const dummy = new THREE.Object3D();
    xs.forEach((x, i) => {
      dummy.position.set(x, 2.7, -1.28);
      dummy.updateMatrix();
      slatInst.setMatrixAt(i, dummy.matrix);
    });
    slatInst.instanceMatrix.needsUpdate = true;
    this.root.add(slatInst);
  }

  private buildRecordCredenza(): void {
    const W = 4.94;
    const D = 1.18;
    const boardThick = 0.068;

    // Chamfered horizontal shelf planks
    const plankGeo = new RoundedBoxGeometry(W, boardThick, D, 3, 0.012);
    const plankHeights = [0.085, 1.205, 2.306];
    for (const py of plankHeights) {
      const plank = new THREE.Mesh(plankGeo, this.woodMat);
      plank.position.set(0, py, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.shelfGroup.add(plank);
    }

    // Subtle acoustic felt lining mats on both cubby floors so vinyls rest gently
    const feltGeo = new THREE.BoxGeometry(W - 0.16, 0.004, D - 0.16);
    for (const fy of [0.12, 1.24]) {
      const felt = new THREE.Mesh(feltGeo, this.feltMat);
      felt.position.set(0, fy, 0.02);
      felt.receiveShadow = true;
      this.shelfGroup.add(felt);
    }

    // Precision outer side cheeks
    const sideGeo = new RoundedBoxGeometry(0.072, 2.28, D, 3, 0.012);
    for (const sx of [-W / 2 + 0.036, W / 2 - 0.036]) {
      const side = new THREE.Mesh(sideGeo, this.woodMat);
      side.position.set(sx, 1.195, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      this.shelfGroup.add(side);
    }

    // Subtle machined brass horizontal inlay along the front edge of the top console deck
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.008, 0.008), this.metalAccentMat);
    frontTrim.position.set(0, 2.306, D / 2 + 0.001);
    this.shelfGroup.add(frontTrim);

    // Recessed acoustic back panel inside credenza
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 2.2, 0.03), this.backMat);
    backPanel.position.set(0, 1.195, -D / 2 + 0.045);
    backPanel.receiveShadow = true;
    this.shelfGroup.add(backPanel);

    // Internal structural bay dividers with brushed brass edge inlays
    const postGeo = new RoundedBoxGeometry(0.034, 1.055, 0.96, 2, 0.006);
    const inlayGeo = new THREE.BoxGeometry(0.014, 1.045, 0.014);
    for (const ty of [0.645, 1.755]) {
      for (const px of [-0.78, 0.78]) {
        const post = new THREE.Mesh(postGeo, this.woodMat);
        post.position.set(px, ty, -0.05);
        post.castShadow = true;
        post.receiveShadow = true;
        this.shelfGroup.add(post);

        const inlay = new THREE.Mesh(inlayGeo, this.metalAccentMat);
        inlay.position.set(px, ty, 0.432);
        this.shelfGroup.add(inlay);
      }
    }

    // 6 tapered architectural metal plinth legs
    const legGeo = new THREE.CylinderGeometry(0.032, 0.022, 0.056, 24);
    for (const lx of [-2.3, 0, 2.3]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(legGeo, this.metalAccentMat);
        leg.position.set(lx, 0.028, lz);
        leg.castShadow = true;
        this.shelfGroup.add(leg);
      }
    }

    // Recessed warm LED strips + soft cabinet fill lights under upper & middle planks
    const ledGeo = new THREE.BoxGeometry(W - 0.24, 0.012, 0.022);
    for (const ly of [2.266, 1.166]) {
      const strip = new THREE.Mesh(ledGeo, this.ledStripMat);
      strip.position.set(0, ly, 0.44);
      this.shelfGroup.add(strip);

      const light = new THREE.PointLight('#ffbe78', 0.9, 3.8, 1.6);
      light.position.set(0, ly - 0.14, 0.35);
      this.shelfGroup.add(light);
      this.shelfLights.push(light);
    }

    // Brass "Now Playing" easel stand on top deck
    this.buildEaselStand(SHELF_METRICS.easelPos.x, 2.34, SHELF_METRICS.easelPos.z);

    // Milled wood & brass display rail for featured covers on top-right
    const railBase = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.028, 0.14, 2, 0.006), this.woodMat);
    railBase.position.set(1.42, 2.354, -0.14);
    railBase.castShadow = true;
    railBase.receiveShadow = true;
    this.shelfGroup.add(railBase);

    const railLip = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.044, 0.018, 2, 0.005), this.metalAccentMat);
    railLip.position.set(1.42, 2.37, -0.066);
    this.shelfGroup.add(railLip);

    // 6 sliding machined metal bookends (1 per cubby bay)
    const bookendGeo = new RoundedBoxGeometry(0.02, 0.6, 0.56, 2, 0.005);
    for (let i = 0; i < 6; i++) {
      const bookend = new THREE.Mesh(bookendGeo, this.metalAccentMat);
      bookend.castShadow = true;
      bookend.visible = false;
      this.shelfGroup.add(bookend);
      this.bookends.push(bookend);
    }
  }

  private buildEaselStand(x: number, baseY: number, z: number): void {
    const group = new THREE.Group();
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

    this.shelfGroup.add(group);
  }

  public setAudioEnergy(energy: number): void {
    const e = Math.max(0, Math.min(1, energy));
    this.ledStripMat.emissiveIntensity = 1.85 + e * 1.15;
    for (const light of this.shelfLights) {
      light.intensity = 0.88 + e * 0.62;
    }
  }

  public applyTheme(theme: ShelfMaterialTheme): void {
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
      this.floorMat.color.set('#101115');
      this.wallSlatMat.color.set('#1a1c22');
      this.ledStripMat.emissive.set('#9fd2ff');
      this.ledStripMat.color.set('#dcefff');
      this.shelfLights.forEach((l) => l.color.set('#b9dcff'));
    } else if (theme === 'birch-silver') {
      this.metalAccentMat.color.set('#d5dae0');
      this.metalAccentMat.roughness = 0.22;
      this.backMat.color.set('#c7beb0');
      this.floorMat.color.set('#272420');
      this.wallSlatMat.color.set('#40382e');
      this.ledStripMat.emissive.set('#ffe4b8');
      this.ledStripMat.color.set('#fff3db');
      this.shelfLights.forEach((l) => l.color.set('#ffe7c2'));
    } else {
      this.metalAccentMat.color.set('#d3a654');
      this.metalAccentMat.roughness = 0.23;
      this.backMat.color.set('#181411');
      this.floorMat.color.set('#151210');
      this.wallSlatMat.color.set('#231d19');
      this.ledStripMat.emissive.set('#ffaa44');
      this.ledStripMat.color.set('#ffe0b0');
      this.shelfLights.forEach((l) => l.color.set('#ffbe78'));
    }
  }
}
