import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AlbumRecord, ShelfMaterialTheme } from '../types/album';
import { getBrushedMetalTextures, getWoodTextures } from './ProceduralTextures';
import { createTurntableDiscMesh } from './VinylRecordModel';

export class TurntableModel {
  public readonly root = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private plinthMesh: THREE.Mesh;
  private platterGroup = new THREE.Group();
  private clampGroup = new THREE.Group();
  private dustCoverPivot = new THREE.Group();
  private dustCoverOpen = true;
  private dustCoverAngle = -0.68;
  private tonearmPivot = new THREE.Group();
  private tonearmLiftGroup = new THREE.Group();
  private cueLedMat: THREE.MeshStandardMaterial;
  private rpm33LedMat: THREE.MeshStandardMaterial;
  private strobeLight: THREE.PointLight;
  private activeDiscGroup: THREE.Group | null = null;
  private activeAlbumId: string | null = null;
  private activeFinish: AlbumRecord['vinylFinish'] | null = null;
  private activeLabelTex: THREE.Texture | null = null;

  private armAngle = 0; // 0 = parked on rest, ~0.27..0.56 = playing groove
  private armLift = 0.055; // 0 = lowered onto vinyl, 0.055 = lifted above rest
  private platterSpinRate = 0;

  private woodMat: THREE.MeshStandardMaterial;
  private metalMat: THREE.MeshStandardMaterial;
  private darkAnodizedMat: THREE.MeshStandardMaterial;
  private brassMat: THREE.MeshStandardMaterial;

  constructor(theme: ShelfMaterialTheme) {
    this.root.name = 'turntable-deck';
    const metalMaps = getBrushedMetalTextures();
    const woodMaps = getWoodTextures(theme === 'birch-silver' ? 'birch' : theme === 'obsidian-steel' ? 'ebony' : 'walnut');

    this.woodMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      roughnessMap: woodMaps.roughnessMap,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.0032,
      roughness: 0.54,
      metalness: 0.05,
    });

    this.metalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d2d8df'),
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.0012,
      metalness: 0.9,
      roughness: 0.24,
    });

    this.darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#17181c'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.72,
      roughness: 0.34,
    });

    this.brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d3a654'),
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.92,
      roughness: 0.22,
    });

    // Multi-layer isolated hardwood plinth with chamfered edges
    const plinthGeo = new RoundedBoxGeometry(1.42, 0.094, 1.1, 4, 0.015);
    this.plinthMesh = new THREE.Mesh(plinthGeo, this.woodMat);
    this.plinthMesh.position.y = 0.07;
    this.plinthMesh.castShadow = true;
    this.plinthMesh.receiveShadow = true;
    this.root.add(this.plinthMesh);

    // Milled dark anodized aluminum top sub-chassis
    const topPlate = new THREE.Mesh(
      new RoundedBoxGeometry(1.35, 0.014, 1.03, 3, 0.006),
      this.darkAnodizedMat
    );
    topPlate.position.y = 0.119;
    topPlate.receiveShadow = true;
    this.root.add(topPlate);

    // Recessed brass perimeter trim bezel on plinth
    const trimBezel = new THREE.Mesh(
      new RoundedBoxGeometry(1.37, 0.006, 1.05, 2, 0.003),
      this.brassMat
    );
    trimBezel.position.y = 0.115;
    this.root.add(trimBezel);

    // 4 machined brass & elastomer isolation feet
    const footBrassGeo = new THREE.CylinderGeometry(0.052, 0.06, 0.018, 32);
    const footRubberGeo = new THREE.CylinderGeometry(0.056, 0.058, 0.008, 32);
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.92, metalness: 0.02 });
    const footPositions: Array<[number, number]> = [
      [-0.58, -0.43],
      [0.58, -0.43],
      [-0.58, 0.43],
      [0.58, 0.43],
    ];
    for (const [fx, fz] of footPositions) {
      const foot = new THREE.Mesh(footBrassGeo, this.brassMat);
      foot.position.set(fx, 0.017, fz);
      foot.castShadow = true;
      this.root.add(foot);
      const pad = new THREE.Mesh(footRubberGeo, rubberMat);
      pad.position.set(fx, 0.004, fz);
      this.root.add(pad);
    }

    // ---------- Machined Direct-Drive Platter ----------
    this.platterGroup.position.set(-0.14, 0.128, 0.0);
    const platterPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.498, 0),
      new THREE.Vector2(0.502, 0.005),
      new THREE.Vector2(0.492, 0.024),
      new THREE.Vector2(0.482, 0.032),
      new THREE.Vector2(0.474, 0.034),
      new THREE.Vector2(0, 0.034),
    ];
    const platterGeo = new THREE.LatheGeometry(platterPts, 128);
    const platterMesh = new THREE.Mesh(platterGeo, this.metalMat);
    platterMesh.castShadow = true;
    platterMesh.receiveShadow = true;
    this.platterGroup.add(platterMesh);

    // Anti-static ribbed rubber platter mat
    const matMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.469, 0.471, 0.006, 96),
      new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.88, metalness: 0.04 })
    );
    matMesh.position.y = 0.036;
    matMesh.receiveShadow = true;
    this.platterGroup.add(matMesh);

    // Brushed stainless steel center spindle
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0102, 0.042, 24),
      this.metalMat
    );
    spindle.position.y = 0.052;
    this.platterGroup.add(spindle);

    // Dual-row 72-dot InstancedMesh stroboscope ring around platter bevel (1 draw call!)
    const strobeDotGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 0.0025, 8);
    strobeDotGeo.rotateZ(Math.PI / 2);
    const strobeDotMat = new THREE.MeshStandardMaterial({
      color: '#f2f6fa',
      metalness: 0.96,
      roughness: 0.12,
    });
    const dotCount = 72;
    const strobeInst = new THREE.InstancedMesh(strobeDotGeo, strobeDotMat, dotCount * 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dotCount; i++) {
      const a = (i / dotCount) * Math.PI * 2;
      // Lower row
      dummy.position.set(Math.cos(a) * 0.495, 0.011, Math.sin(a) * 0.495);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      strobeInst.setMatrixAt(i, dummy.matrix);
      // Upper finer row
      dummy.position.set(Math.cos(a + 0.043) * 0.49, 0.019, Math.sin(a + 0.043) * 0.49);
      dummy.scale.setScalar(0.75);
      dummy.updateMatrix();
      strobeInst.setMatrixAt(dotCount + i, dummy.matrix);
    }
    strobeInst.instanceMatrix.needsUpdate = true;
    this.platterGroup.add(strobeInst);

    // Machined brass record stabilizer clamp puck (visible when an album is mounted)
    const clampPts = [
      new THREE.Vector2(0.011, 0),
      new THREE.Vector2(0.068, 0),
      new THREE.Vector2(0.072, 0.006),
      new THREE.Vector2(0.072, 0.022),
      new THREE.Vector2(0.062, 0.032),
      new THREE.Vector2(0.024, 0.032),
      new THREE.Vector2(0.011, 0.026),
    ];
    const clampMesh = new THREE.Mesh(new THREE.LatheGeometry(clampPts, 48), this.brassMat);
    clampMesh.castShadow = true;
    this.clampGroup.add(clampMesh);
    this.clampGroup.position.y = 0.045;
    this.clampGroup.visible = false;
    this.platterGroup.add(this.clampGroup);

    this.root.add(this.platterGroup);

    // ---------- Deck Controls (Start/Stop, 33/45 RPM, Strobe Prism, Pitch Fader) ----------
    // Start / Stop tactile brushed button (front-left)
    const startHousing = new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.012, 0.085, 2, 0.004), this.metalMat);
    startHousing.position.set(-0.56, 0.128, 0.4);
    this.root.add(startHousing);

    // Strobe illuminator prism tower angled at platter edge
    const strobeTower = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.038, 16), this.darkAnodizedMat);
    strobeTower.position.set(-0.56, 0.144, 0.28);
    this.root.add(strobeTower);

    this.cueLedMat = new THREE.MeshStandardMaterial({
      color: '#ffaa38',
      emissive: '#ff8a00',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const strobeBulb = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 14), this.cueLedMat);
    strobeBulb.position.set(-0.548, 0.15, 0.27);
    this.root.add(strobeBulb);

    this.strobeLight = new THREE.PointLight('#ff9824', 0.18, 0.45, 2);
    this.strobeLight.position.set(-0.52, 0.155, 0.25);
    this.root.add(this.strobeLight);

    // 33 / 45 RPM speed buttons
    this.rpm33LedMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#22c55e',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const btn33 = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.01, 0.028, 2, 0.003), this.metalMat);
    btn33.position.set(-0.44, 0.128, 0.42);
    this.root.add(btn33);
    const led33 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.004), this.rpm33LedMat);
    led33.position.set(-0.44, 0.134, 0.42);
    this.root.add(led33);

    const btn45 = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.01, 0.028, 2, 0.003), this.metalMat);
    btn45.position.set(-0.385, 0.128, 0.42);
    this.root.add(btn45);

    // Machined brass 45 RPM spindle adapter puck resting neatly in rear-left plinth pocket
    const adapterRing = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.016, 32), this.brassMat);
    adapterRing.position.set(-0.56, 0.132, -0.39);
    adapterRing.castShadow = true;
    this.root.add(adapterRing);
    const adapterHole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.017, 20),
      this.darkAnodizedMat
    );
    adapterHole.position.set(-0.56, 0.1325, -0.39);
    this.root.add(adapterHole);

    // Twin brushed-brass rear dust-cover hinge mounts + hinged smoked-acrylic dust cover!
    const hingeGeo = new RoundedBoxGeometry(0.068, 0.028, 0.036, 2, 0.004);
    for (const hx of [-0.46, 0.46]) {
      const hinge = new THREE.Mesh(hingeGeo, this.brassMat);
      hinge.position.set(hx, 0.134, -0.5);
      hinge.castShadow = true;
      this.root.add(hinge);
    }

    // Translucent dark smoked-acrylic turntable dust cover (rotates cleanly open/closed on rear hinges)
    this.dustCoverPivot.position.set(0, 0.142, -0.52);
    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: '#1f1b18',
      roughness: 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const edgeRimMat = new THREE.MeshStandardMaterial({
      color: '#a68d68',
      roughness: 0.26,
      metalness: 0.65,
      transparent: true,
      opacity: 0.52,
    });
    const dcW = 1.38;
    const dcD = 1.06;
    const dcH = 0.148;
    const dcTop = new THREE.Mesh(new THREE.BoxGeometry(dcW, 0.01, dcD), acrylicMat);
    dcTop.position.set(0, dcH, dcD / 2);
    const dcFront = new THREE.Mesh(new THREE.BoxGeometry(dcW, dcH, 0.01), acrylicMat);
    dcFront.position.set(0, dcH / 2, dcD);
    const dcLeft = new THREE.Mesh(new THREE.BoxGeometry(0.01, dcH, dcD), acrylicMat);
    dcLeft.position.set(-dcW / 2, dcH / 2, dcD / 2);
    const dcRight = new THREE.Mesh(new THREE.BoxGeometry(0.01, dcH, dcD), acrylicMat);
    dcRight.position.set(dcW / 2, dcH / 2, dcD / 2);
    const dcFrontLip = new THREE.Mesh(new THREE.BoxGeometry(dcW, 0.008, 0.014), edgeRimMat);
    dcFrontLip.position.set(0, dcH, dcD);
    this.dustCoverPivot.add(dcTop, dcFront, dcLeft, dcRight, dcFrontLip);
    this.dustCoverPivot.rotation.x = this.dustCoverAngle;
    this.root.add(this.dustCoverPivot);

    // Precision Pitch Control Fader (front-right deck)
    const pitchPlate = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.006, 0.27, 2, 0.002), this.metalMat);
    pitchPlate.position.set(0.565, 0.128, 0.27);
    this.root.add(pitchPlate);
    const pitchSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.007, 0.21),
      new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.9 })
    );
    pitchSlot.position.set(0.565, 0.129, 0.27);
    this.root.add(pitchSlot);
    const pitchKnob = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.018, 0.026, 2, 0.003), this.darkAnodizedMat);
    pitchKnob.position.set(0.565, 0.139, 0.27);
    pitchKnob.castShadow = true;
    this.root.add(pitchKnob);
    const pitchLine = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.003, 0.003), this.cueLedMat);
    pitchLine.position.set(0.565, 0.149, 0.27);
    this.root.add(pitchLine);

    // ---------- Precision S-Shaped Tonearm Assembly ----------
    const armBasePos = new THREE.Vector3(0.46, 0.128, -0.31);
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.112, 0.018, 48), this.darkAnodizedMat);
    baseCollar.position.copy(armBasePos).add(new THREE.Vector3(0, 0.009, 0));
    this.root.add(baseCollar);

    const vtaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.012, 48), this.metalMat);
    vtaRing.position.copy(armBasePos).add(new THREE.Vector3(0, 0.022, 0));
    this.root.add(vtaRing);

    // Anti-skate calibration dial beside gimbal
    const antiSkate = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.018, 24), this.brassMat);
    antiSkate.position.set(0.545, 0.145, -0.23);
    this.root.add(antiSkate);

    // Cueing lift lever
    const cueLever = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.055, 10), this.metalMat);
    cueLever.rotation.z = -Math.PI / 2.4;
    cueLever.position.set(0.52, 0.155, -0.14);
    this.root.add(cueLever);

    // Tonearm rest post + cradle fork
    const restPost = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.058, 16), this.darkAnodizedMat);
    restPost.position.set(0.455, 0.154, 0.075);
    this.root.add(restPost);

    // Articulated Tonearm Gimbal Pivot
    this.tonearmPivot.position.copy(armBasePos).add(new THREE.Vector3(0, 0.056, 0));

    // Outer gimbal yoke ring
    const gimbalBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.044, 32), this.metalMat);
    this.tonearmPivot.add(gimbalBase);
    const gimbalBearingCap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.052, 20), this.brassMat);
    gimbalBearingCap.rotation.z = Math.PI / 2;
    gimbalBearingCap.position.y = 0.012;
    this.tonearmPivot.add(gimbalBearingCap);

    // S-shaped brushed chrome tonearm tube
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, -0.145),
      new THREE.Vector3(0, 0.012, 0),
      new THREE.Vector3(0.012, 0.012, 0.24),
      new THREE.Vector3(-0.046, 0.011, 0.415),
      new THREE.Vector3(-0.098, 0.008, 0.545),
    ]);
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0072, 16, false), this.metalMat);
    armTube.castShadow = true;
    this.tonearmLiftGroup.add(armTube);

    // Calibrated Brass Counterweight with black tracking force scale ring
    const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.046, 36), this.brassMat);
    counterweight.rotation.x = Math.PI / 2;
    counterweight.position.set(0, 0.012, -0.115);
    counterweight.castShadow = true;
    this.tonearmLiftGroup.add(counterweight);

    const scaleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0305, 0.0305, 0.01, 36), this.darkAnodizedMat);
    scaleRing.rotation.x = Math.PI / 2;
    scaleRing.position.set(0, 0.012, -0.09);
    this.tonearmLiftGroup.add(scaleRing);

    // Headshell collar, angled headshell, finger-lift & moving-coil brass cartridge
    const headshellGroup = new THREE.Group();
    headshellGroup.position.set(-0.104, 0.008, 0.562);
    headshellGroup.rotation.y = -0.35;

    const headshell = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.011, 0.072, 2, 0.003), this.darkAnodizedMat);
    headshell.castShadow = true;
    headshellGroup.add(headshell);

    const fingerLift = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0022, 8, 18, Math.PI * 0.75), this.metalMat);
    fingerLift.position.set(0.022, 0.004, 0.01);
    fingerLift.rotation.x = Math.PI / 2;
    headshellGroup.add(fingerLift);

    const cartridge = new THREE.Mesh(
      new RoundedBoxGeometry(0.024, 0.019, 0.034, 2, 0.003),
      new THREE.MeshStandardMaterial({ color: '#9e2620', metalness: 0.48, roughness: 0.28 })
    );
    cartridge.position.set(0, -0.012, 0.008);
    headshellGroup.add(cartridge);

    const cantilever = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0008, 0.014, 8), this.metalMat);
    cantilever.rotation.x = 0.55;
    cantilever.position.set(0, -0.023, 0.02);
    headshellGroup.add(cantilever);

    this.tonearmLiftGroup.add(headshellGroup);
    this.tonearmPivot.add(this.tonearmLiftGroup);
    this.root.add(this.tonearmPivot);

    // Invisible click hitbox for direct Play/Pause interaction on the 3D turntable
    this.hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.24, 1.1),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.position.y = 0.13;
    this.hitMesh.userData.turntableAction = 'toggle-play';
    this.root.add(this.hitMesh);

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
      this.brassMat.color.set('#adb6c2');
    } else if (theme === 'birch-silver') {
      this.brassMat.color.set('#d5dae0');
    } else {
      this.brassMat.color.set('#d3a654');
    }
  }

  public mountDisc(album: AlbumRecord | null, labelTexture: THREE.Texture | null): void {
    if (!album) {
      this.clampGroup.visible = false;
      if (this.activeDiscGroup) {
        this.platterGroup.remove(this.activeDiscGroup);
        (this.activeDiscGroup.userData.dispose as (() => void) | undefined)?.();
        this.activeDiscGroup = null;
        this.activeAlbumId = null;
        this.activeFinish = null;
        this.activeLabelTex = null;
      }
      return;
    }

    this.clampGroup.visible = true;

    if (
      this.activeAlbumId === album.id &&
      this.activeFinish === album.vinylFinish &&
      this.activeDiscGroup
    ) {
      const labelMesh = this.activeDiscGroup.children[1] as THREE.Mesh | undefined;
      if (labelMesh && labelTexture && this.activeLabelTex !== labelTexture) {
        const mat = labelMesh.material as THREE.MeshStandardMaterial;
        mat.map = labelTexture;
        mat.color.set('#ffffff');
        mat.needsUpdate = true;
        this.activeLabelTex = labelTexture;
      }
      return;
    }

    if (this.activeDiscGroup) {
      this.platterGroup.remove(this.activeDiscGroup);
      (this.activeDiscGroup.userData.dispose as (() => void) | undefined)?.();
    }

    this.activeDiscGroup = createTurntableDiscMesh(album, labelTexture);
    this.activeDiscGroup.position.y = 0.043;
    this.platterGroup.add(this.activeDiscGroup);
    this.activeAlbumId = album.id;
    this.activeFinish = album.vinylFinish;
    this.activeLabelTex = labelTexture;
  }

  public setDustCoverOpen(open: boolean): void {
    this.dustCoverOpen = open;
  }

  public update(dt: number, isPlaying: boolean, trackProgress: number): void {
    const k = 1 - Math.exp(-6.5 * dt);

    const targetSpin = isPlaying ? 3.49 : 0; // Authentic 33 1/3 RPM = 3.49 rad/s
    this.platterSpinRate += (targetSpin - this.platterSpinRate) * k;
    this.platterGroup.rotation.y -= this.platterSpinRate * dt;

    const targetArmAngle = isPlaying ? 0.275 + trackProgress * 0.285 : 0.0;
    const targetArmLift = isPlaying ? 0.0 : 0.055;

    this.armAngle += (targetArmAngle - this.armAngle) * k;
    this.armLift += (targetArmLift - this.armLift) * (1 - Math.exp(-9.5 * dt));

    this.tonearmPivot.rotation.y = -this.armAngle;
    this.tonearmLiftGroup.rotation.x = -this.armLift;

    const targetCoverAngle = this.dustCoverOpen ? -0.68 : 0.0;
    this.dustCoverAngle += (targetCoverAngle - this.dustCoverAngle) * (1 - Math.exp(-7.0 * dt));
    this.dustCoverPivot.rotation.x = this.dustCoverAngle;

    this.cueLedMat.emissiveIntensity = isPlaying ? 2.6 : 0.25;
    this.strobeLight.intensity = isPlaying ? 0.55 : 0.08;
    this.rpm33LedMat.emissiveIntensity = isPlaying ? 1.8 : 0.45;
  }
}
