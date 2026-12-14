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
  tierCentersY: [1.74, 0.62], // Upper and Lower main cubby floors + 0.50 half-LP height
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
      bumpScale: 0.0035,
      roughness: 0.56,
      metalness: 0.04,
    });

    this.backMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#191512'),
      roughness: 0.88,
      metalness: 0.04,
    });

    this.metalAccentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cfa355'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.9,
      roughness: 0.25,
    });

    this.ledStripMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffdca8'),
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    });

    this.floorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#161311'),
      roughness: 0.62,
      metalness: 0.08,
    });

    this.wallSlatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#221c18'),
      roughness: 0.72,
      metalness: 0.04,
    });

    this.buildArchitectureRoom();
    this.buildRecordCredenza();
    this.root.add(this.shelfGroup);
    this.applyTheme(theme);
  }

  private buildArchitectureRoom(): void {
    // Matte studio floor receiving crisp soft shadows
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 26), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Subtle acoustic wall backdrop behind credenza
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 16),
      new THREE.MeshStandardMaterial({ color: '#110f0e', roughness: 0.92, metalness: 0.02 })
    );
    backWall.position.set(0, 7.5, -1.35);
    backWall.receiveShadow = true;
    this.root.add(backWall);

    // Architectural vertical acoustic slats framing the credenza
    const slatGeo = new RoundedBoxGeometry(0.055, 5.2, 0.045, 2, 0.008);
    for (let x = -4.6; x <= 4.6; x += 0.145) {
      const slat = new THREE.Mesh(slatGeo, this.wallSlatMat);
      slat.position.set(x, 2.6, -1.28);
      slat.receiveShadow = true;
      slat.castShadow = true;
      this.root.add(slat);
    }
  }

  private buildRecordCredenza(): void {
    const W = 4.92;
    const D = 1.18;
    const boardThick = 0.068;

    // Chamfered horizontal shelves:
    // y = 0.085 (base deck), y = 1.205 (middle divider shelf), y = 2.306 (top console deck)
    const plankGeo = new RoundedBoxGeometry(W, boardThick, D, 3, 0.012);
    const plankHeights = [0.085, 1.205, 2.306];

    for (const py of plankHeights) {
      const plank = new THREE.Mesh(plankGeo, this.woodMat);
      plank.position.set(0, py, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.shelfGroup.add(plank);
    }

    // Precision outer side cheeks & internal structural bay dividers
    const sideGeo = new RoundedBoxGeometry(0.072, 2.28, D, 3, 0.012);
    for (const sx of [-W / 2 + 0.036, W / 2 - 0.036]) {
      const side = new THREE.Mesh(sideGeo, this.woodMat);
      side.position.set(sx, 1.195, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      this.shelfGroup.add(side);
    }

    // Recessed acoustic back panel inside credenza
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 2.2, 0.03), this.backMat);
    backPanel.position.set(0, 1.195, -D / 2 + 0.045);
    backPanel.receiveShadow = true;
    this.shelfGroup.add(backPanel);

    // Center structural brass/steel vertical divider posts per tier
    const postGeo = new RoundedBoxGeometry(0.034, 1.055, 0.94, 2, 0.006);
    const tierMidYs = [0.645, 1.755];
    for (const ty of tierMidYs) {
      for (const px of [-0.78, 0.78]) {
        const post = new THREE.Mesh(postGeo, this.woodMat);
        post.position.set(px, ty, -0.06);
        post.castShadow = true;
        post.receiveShadow = true;
        this.shelfGroup.add(post);

        // Front brushed brass edge inlay on divider
        const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.014, 1.04, 0.014), this.metalAccentMat);
        inlay.position.set(px, ty, 0.415);
        this.shelfGroup.add(inlay);
      }
    }

    // Tapered architectural metal legs raising the credenza off floor? Wait: bottom plank is at y=0.085, let's put 6 solid brass/steel plinth feet under y=0.051
    const legGeo = new THREE.CylinderGeometry(0.032, 0.024, 0.054, 24);
    for (const lx of [-2.28, 0, 2.28]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(legGeo, this.metalAccentMat);
        leg.position.set(lx, 0.027, lz);
        leg.castShadow = true;
        this.shelfGroup.add(leg);
      }
    }

    // Warm recessed LED strip bars under top deck (y=2.268) and middle shelf (y=1.168)
    const ledGeo = new THREE.BoxGeometry(W - 0.24, 0.012, 0.024);
    for (const ly of [2.266, 1.166]) {
      const strip = new THREE.Mesh(ledGeo, this.ledStripMat);
      strip.position.set(0, ly, 0.42);
      this.shelfGroup.add(strip);

      const light = new THREE.PointLight('#ffbe78', 0.85, 3.6, 1.6);
      light.position.set(0, ly - 0.14, 0.35);
      this.shelfGroup.add(light);
      this.shelfLights.push(light);
    }

    // Brass "Now Playing" easel stand on top deck (x = -0.08, z = -0.14)
    this.buildEaselStand(SHELF_METRICS.easelPos.x, 2.34, SHELF_METRICS.easelPos.z);

    // Brass front-display rail on right side of top deck for featured covers
    const railBase = new THREE.Mesh(new RoundedBoxGeometry(2.12, 0.028, 0.14, 2, 0.006), this.woodMat);
    railBase.position.set(1.42, 2.354, -0.14);
    railBase.castShadow = true;
    railBase.receiveShadow = true;
    this.shelfGroup.add(railBase);

    const railLip = new THREE.Mesh(new RoundedBoxGeometry(2.12, 0.042, 0.018, 2, 0.005), this.metalAccentMat);
    railLip.position.set(1.42, 2.368, -0.065);
    this.shelfGroup.add(railLip);

    // 2 sliding machined metal bookends (dynamically placed at end of shelf stacks)
    const bookendGeo = new RoundedBoxGeometry(0.022, 0.62, 0.56, 2, 0.005);
    for (let i = 0; i < 2; i++) {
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

    const base = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.024, 0.18, 2, 0.005), this.metalAccentMat);
    base.position.y = 0.012;
    base.castShadow = true;
    group.add(base);

    const backSupport = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.42, 0.022, 2, 0.004), this.metalAccentMat);
    backSupport.position.set(0, 0.21, -0.06);
    backSupport.rotation.x = -0.16;
    group.add(backSupport);

    const frontLip = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.036, 0.016, 2, 0.004), this.metalAccentMat);
    frontLip.position.set(0, 0.032, 0.072);
    group.add(frontLip);

    this.shelfGroup.add(group);
  }

  public applyTheme(theme: ShelfMaterialTheme): void {
    const woodKey = theme === 'birch-silver' ? 'birch' : theme === 'obsidian-steel' ? 'ebony' : 'walnut';
    const maps = getWoodTextures(woodKey);
    this.woodMat.map = maps.map;
    this.woodMat.roughnessMap = maps.roughnessMap;
    this.woodMat.bumpMap = maps.bumpMap;
    this.woodMat.needsUpdate = true;

    if (theme === 'obsidian-steel') {
      this.metalAccentMat.color.set('#96a0ab');
      this.metalAccentMat.roughness = 0.3;
      this.backMat.color.set('#0e0f12');
      this.floorMat.color.set('#111216');
      this.wallSlatMat.color.set('#1a1c22');
      this.ledStripMat.emissive.set('#9fd2ff');
      this.ledStripMat.color.set('#dcefff');
      this.shelfLights.forEach((l) => l.color.set('#b9dcff'));
    } else if (theme === 'birch-silver') {
      this.metalAccentMat.color.set('#d5dae0');
      this.metalAccentMat.roughness = 0.24;
      this.backMat.color.set('#c7beb0');
      this.floorMat.color.set('#272420');
      this.wallSlatMat.color.set('#40382e');
      this.ledStripMat.emissive.set('#ffe4b8');
      this.ledStripMat.color.set('#fff3db');
      this.shelfLights.forEach((l) => l.color.set('#ffe7c2'));
    } else {
      // walnut-brass
      this.metalAccentMat.color.set('#cfa355');
      this.metalAccentMat.roughness = 0.25;
      this.backMat.color.set('#191512');
      this.floorMat.color.set('#161311');
      this.wallSlatMat.color.set('#221c18');
      this.ledStripMat.emissive.set('#ffaa44');
      this.ledStripMat.color.set('#ffdca8');
      this.shelfLights.forEach((l) => l.color.set('#ffbe78'));
    }
  }
}
