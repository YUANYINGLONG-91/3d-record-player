import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AlbumRecord, ShelfMaterialTheme } from '../types/album';
import { getBrushedMetalTextures, getWoodTextures } from './ProceduralTextures';
import { createTurntableDiscMesh } from './VinylRecordModel';

export class TurntableModel {
  public readonly root = new THREE.Group();
  private plinthMesh: THREE.Mesh;
  private platterGroup = new THREE.Group();
  private tonearmPivot = new THREE.Group();
  private tonearmLiftGroup = new THREE.Group();
  private cueLedMat: THREE.MeshStandardMaterial;
  private activeDiscGroup: THREE.Group | null = null;
  private activeAlbumId: string | null = null;

  private armAngle = 0; // 0 = parked on rest, ~0.46 = inner track
  private armLift = 0; // 0 = lowered onto vinyl, 1 = lifted above platter
  private platterSpinRate = 0;

  private woodMat: THREE.MeshStandardMaterial;
  private metalMat: THREE.MeshStandardMaterial;
  private brassMat: THREE.MeshStandardMaterial;

  constructor(theme: ShelfMaterialTheme) {
    this.root.name = 'turntable-deck';
    const metalMaps = getBrushedMetalTextures();
    const woodMaps = getWoodTextures(theme === 'birch-silver' ? 'birch' : theme === 'obsidian-steel' ? 'ebony' : 'walnut');

    this.woodMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      roughnessMap: woodMaps.roughnessMap,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.003,
      roughness: 0.55,
      metalness: 0.05,
    });

    this.metalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cfd5dc'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.001,
      metalness: 0.88,
      roughness: 0.28,
    });

    this.brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cfa355'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.9,
      roughness: 0.25,
    });

    // Multi-layer isolated plinth
    const plinthGeo = new RoundedBoxGeometry(1.38, 0.092, 1.08, 4, 0.014);
    this.plinthMesh = new THREE.Mesh(plinthGeo, this.woodMat);
    this.plinthMesh.position.y = 0.068;
    this.plinthMesh.castShadow = true;
    this.plinthMesh.receiveShadow = true;
    this.root.add(this.plinthMesh);

    // Top dark brushed aluminum sub-plate
    const topPlate = new THREE.Mesh(
      new RoundedBoxGeometry(1.32, 0.012, 1.02, 3, 0.006),
      new THREE.MeshStandardMaterial({ color: '#18191c', metalness: 0.72, roughness: 0.34 })
    );
    topPlate.position.y = 0.116;
    topPlate.receiveShadow = true;
    this.root.add(topPlate);

    // 4 machined brass isolation feet
    const footGeo = new THREE.CylinderGeometry(0.048, 0.058, 0.024, 28);
    const footPositions: Array<[number, number]> = [
      [-0.56, -0.42],
      [0.56, -0.42],
      [-0.56, 0.42],
      [0.56, 0.42],
    ];
    for (const [fx, fz] of footPositions) {
      const foot = new THREE.Mesh(footGeo, this.brassMat);
      foot.position.set(fx, 0.012, fz);
      foot.castShadow = true;
      this.root.add(foot);
    }

    // Machined Direct-Drive Platter (LatheGeometry with strobe bevel)
    this.platterGroup.position.set(-0.14, 0.125, 0.01);
    const platterPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.495, 0),
      new THREE.Vector2(0.498, 0.006),
      new THREE.Vector2(0.484, 0.028),
      new THREE.Vector2(0.474, 0.032),
      new THREE.Vector2(0, 0.032),
    ];
    const platterGeo = new THREE.LatheGeometry(platterPts, 96);
    const platterMesh = new THREE.Mesh(platterGeo, this.metalMat);
    platterMesh.castShadow = true;
    platterMesh.receiveShadow = true;
    this.platterGroup.add(platterMesh);

    // Anti-static rubber mat
    const matMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.468, 0.468, 0.006, 72),
      new THREE.MeshStandardMaterial({ color: '#151517', roughness: 0.88, metalness: 0.04 })
    );
    matMesh.position.y = 0.034;
    matMesh.receiveShadow = true;
    this.platterGroup.add(matMesh);

    // Chrome center spindle
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0095, 0.0105, 0.036, 20),
      this.metalMat
    );
    spindle.position.y = 0.048;
    this.platterGroup.add(spindle);

    // Brass record weight stabilizer option ring around center
    const strobeDotGeo = new THREE.BoxGeometry(0.007, 0.005, 0.007);
    const strobeDotMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', metalness: 0.95, roughness: 0.15 });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const dot = new THREE.Mesh(strobeDotGeo, strobeDotMat);
      dot.position.set(Math.cos(a) * 0.49, 0.016, Math.sin(a) * 0.49);
      dot.rotation.y = -a;
      this.platterGroup.add(dot);
    }

    this.root.add(this.platterGroup);

    // Tonearm Assembly
    const armBasePos = new THREE.Vector3(0.46, 0.125, -0.31);
    const baseCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.098, 0.022, 36),
      new THREE.MeshStandardMaterial({ color: '#1b1d22', metalness: 0.7, roughness: 0.3 })
    );
    baseCollar.position.copy(armBasePos).add(new THREE.Vector3(0, 0.011, 0));
    this.root.add(baseCollar);

    // Pitch / Start button & Cue LED
    const startBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.034, 0.012, 24),
      this.metalMat
    );
    startBtn.position.set(-0.56, 0.124, 0.39);
    this.root.add(startBtn);

    this.cueLedMat = new THREE.MeshStandardMaterial({
      color: '#ff9e2c',
      emissive: '#ff8a00',
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const cueLed = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 12), this.cueLedMat);
    cueLed.position.set(-0.49, 0.126, 0.41);
    this.root.add(cueLed);

    // Tonearm rest post
    const restPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.012, 0.056, 16),
      new THREE.MeshStandardMaterial({ color: '#24262b', metalness: 0.6, roughness: 0.4 })
    );
    restPost.position.set(0.46, 0.15, 0.08);
    this.root.add(restPost);

    // Articulated Tonearm Pivot
    this.tonearmPivot.position.copy(armBasePos).add(new THREE.Vector3(0, 0.052, 0));
    const gimbal = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.044, 24), this.metalMat);
    this.tonearmPivot.add(gimbal);

    // S-shaped chrome tonearm tube
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, -0.14), // counterweight tail
      new THREE.Vector3(0, 0.012, 0), // gimbal center
      new THREE.Vector3(0.01, 0.012, 0.24),
      new THREE.Vector3(-0.045, 0.011, 0.41),
      new THREE.Vector3(-0.095, 0.008, 0.54), // headshell mount
    ]);
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.0075, 14, false), this.metalMat);
    armTube.castShadow = true;
    this.tonearmLiftGroup.add(armTube);

    // Brass counterweight
    const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.046, 28), this.brassMat);
    counterweight.rotation.x = Math.PI / 2;
    counterweight.position.set(0, 0.012, -0.115);
    counterweight.castShadow = true;
    this.tonearmLiftGroup.add(counterweight);

    // Headshell + Moving-coil cartridge
    const headshell = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.012, 0.068),
      new THREE.MeshStandardMaterial({ color: '#1b1c20', metalness: 0.78, roughness: 0.26 })
    );
    headshell.position.set(-0.105, 0.008, 0.57);
    headshell.rotation.y = -0.34;
    headshell.castShadow = true;
    this.tonearmLiftGroup.add(headshell);

    const cartridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.018, 0.032),
      this.brassMat
    );
    cartridge.position.set(-0.108, -0.004, 0.578);
    cartridge.rotation.y = -0.34;
    this.tonearmLiftGroup.add(cartridge);

    this.tonearmPivot.add(this.tonearmLiftGroup);
    this.root.add(this.tonearmPivot);

    this.applyTheme(theme);
  }

  public applyTheme(theme: ShelfMaterialTheme): void {
    const woodKey = theme === 'birch-silver' ? 'birch' : theme === 'obsidian-steel' ? 'ebony' : 'walnut';
    const woodMaps = getWoodTextures(woodKey);
    this.woodMat.map = woodMaps.map;
    this.woodMat.roughnessMap = woodMaps.roughnessMap;
    this.woodMat.bumpMap = woodMaps.bumpMap;
    this.woodMat.needsUpdate = true;

    if (theme === 'obsidian-steel') {
      this.brassMat.color.set('#a8b2bd');
    } else if (theme === 'birch-silver') {
      this.brassMat.color.set('#d2d6dc');
    } else {
      this.brassMat.color.set('#cfa355');
    }
  }

  public mountDisc(album: AlbumRecord | null, labelTexture: THREE.Texture | null): void {
    if (!album) {
      if (this.activeDiscGroup) {
        this.platterGroup.remove(this.activeDiscGroup);
        (this.activeDiscGroup.userData.dispose as (() => void) | undefined)?.();
        this.activeDiscGroup = null;
        this.activeAlbumId = null;
      }
      return;
    }

    if (this.activeAlbumId === album.id && this.activeDiscGroup) {
      // Refresh label texture if it just loaded asynchronously
      const labelMesh = this.activeDiscGroup.children[1] as THREE.Mesh | undefined;
      if (labelMesh && labelTexture) {
        const mat = labelMesh.material as THREE.MeshStandardMaterial;
        if (!mat.map) {
          mat.map = labelTexture;
          mat.color.set('#ffffff');
          mat.needsUpdate = true;
        }
      }
      return;
    }

    if (this.activeDiscGroup) {
      this.platterGroup.remove(this.activeDiscGroup);
      (this.activeDiscGroup.userData.dispose as (() => void) | undefined)?.();
    }

    this.activeDiscGroup = createTurntableDiscMesh(album, labelTexture);
    this.activeDiscGroup.position.y = 0.041;
    this.platterGroup.add(this.activeDiscGroup);
    this.activeAlbumId = album.id;
  }

  public update(dt: number, isPlaying: boolean, trackProgress: number): void {
    const k = 1 - Math.exp(-6.5 * dt);

    const targetSpin = isPlaying ? 3.49 : 0; // 33 1/3 RPM = 3.49 rad/s
    this.platterSpinRate += (targetSpin - this.platterSpinRate) * k;
    this.platterGroup.rotation.y -= this.platterSpinRate * dt;

    // Tonearm tracks smoothly from outer groove (0.28 rad) to inner groove (0.56 rad)
    const targetArmAngle = isPlaying ? 0.27 + trackProgress * 0.29 : 0.0;
    const targetArmLift = isPlaying ? 0.0 : 0.055;

    this.armAngle += (targetArmAngle - this.armAngle) * k;
    this.armLift += (targetArmLift - this.armLift) * (1 - Math.exp(-9 * dt));

    this.tonearmPivot.rotation.y = -this.armAngle;
    this.tonearmLiftGroup.rotation.x = -this.armLift;

    this.cueLedMat.emissiveIntensity = isPlaying ? 2.4 : 0.22;
  }
}
