import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AlbumRecord, ShelfLayoutMode, ShelfMaterialTheme } from '../types/album';
import { SHELF_METRICS, ShelfEnvironmentBuilder } from './ShelfBuilder';
import { TurntableModel } from './TurntableModel';
import { VinylRecordAssembly } from './VinylRecordModel';

export interface EngineCallbacks {
  onHoverAlbum?: (album: AlbumRecord | null, screenPos: { x: number; y: number } | null) => void;
  onSelectAlbum?: (album: AlbumRecord | null) => void;
  onPlayAlbum?: (album: AlbumRecord) => void;
}

export class VinylShelfEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private shelfBuilder: ShelfEnvironmentBuilder;
  private turntable: TurntableModel;
  private assemblies = new Map<string, VinylRecordAssembly>();
  private orderedIds: string[] = [];

  private layoutMode: ShelfLayoutMode = 'collector-rack';
  private theme: ShelfMaterialTheme = 'walnut-brass';

  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private playingId: string | null = null;
  private isPlaying = false;
  private trackProgress = 0;

  private inspectVinylPull = 0.62;
  private inspectFlipped = false;
  private inspectSpinning = false;
  private searchMatchedIds: Set<string> | null = null;

  // Camera transition state
  private cameraAnimating = false;
  private camTargetPos = new THREE.Vector3(0.15, 2.86, 5.95);
  private camTargetLook = new THREE.Vector3(0, 1.58, 0);

  // Pointer & raycaster
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private pointerDownPos = { x: 0, y: 0 };

  private rafId = 0;
  private lastTime = performance.now();
  private disposed = false;
  private initialPlacementDone = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e0c0a');
    this.scene.fog = new THREE.Fog('#0e0c0a', 10, 22);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.08, 60);
    this.camera.position.copy(this.camTargetPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.camTargetLook);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 10.5;
    this.controls.maxPolarAngle = Math.PI * 0.51;
    this.controls.minPolarAngle = 0.28;
    this.controls.minAzimuthAngle = -Math.PI * 0.45;
    this.controls.maxAzimuthAngle = Math.PI * 0.45;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    // Studio reflection environment
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.85;

    this.setupLighting();

    this.shelfBuilder = new ShelfEnvironmentBuilder(this.theme);
    this.scene.add(this.shelfBuilder.root);

    this.turntable = new TurntableModel(this.theme);
    this.turntable.root.position.copy(SHELF_METRICS.turntablePos);
    this.scene.add(this.turntable.root);

    this.bindEvents();
    this.startLoop();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#fff2df', '#1e1b18', 0.42);
    this.scene.add(hemi);

    // Key studio directional light casting crisp soft shadows
    const keyLight = new THREE.DirectionalLight('#fff4e4', 2.05);
    keyLight.position.set(3.8, 6.2, 5.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 5.0;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.0004;
    this.scene.add(keyLight);

    // Cool fill/rim light for vinyl specular edges
    const rimLight = new THREE.DirectionalLight('#9bc4ff', 0.88);
    rimLight.position.set(-4.6, 4.2, 2.2);
    this.scene.add(rimLight);

    // Warm foreground accent spotlight for inspection / turntable clarity
    const stageLight = new THREE.SpotLight('#ffdfb8', 1.6, 12, Math.PI * 0.28, 0.55, 1.2);
    stageLight.position.set(-0.6, 4.8, 3.8);
    stageLight.target.position.set(0, 1.9, 0.3);
    this.scene.add(stageLight);
    this.scene.add(stageLight.target);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('dblclick', this.handleDoubleClick);
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updatePointerNDC(e: PointerEvent | MouseEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickAlbum(e: PointerEvent | MouseEvent): { albumId: string; clientX: number; clientY: number } | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hitTargets: THREE.Object3D[] = [];
    for (const asm of this.assemblies.values()) {
      hitTargets.push(asm.hitMesh);
    }
    const hits = this.raycaster.intersectObjects(hitTargets, false);
    if (hits.length === 0) return null;
    const albumId = hits[0].object.userData.albumId as string | undefined;
    if (!albumId) return null;
    return { albumId, clientX: e.clientX, clientY: e.clientY };
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const picked = this.pickAlbum(e);
    const nextHoverId = picked ? picked.albumId : null;

    if (nextHoverId !== this.hoveredId) {
      this.hoveredId = nextHoverId;
      this.renderer.domElement.style.cursor = nextHoverId ? 'pointer' : 'grab';
      this.refreshTargets();
    }

    if (picked) {
      const asm = this.assemblies.get(picked.albumId);
      this.callbacks.onHoverAlbum?.(asm?.album ?? null, { x: picked.clientX, y: picked.clientY });
    } else {
      this.callbacks.onHoverAlbum?.(null, null);
    }
  };

  private handlePointerLeave = (): void => {
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.refreshTargets();
    }
    this.callbacks.onHoverAlbum?.(null, null);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const picked = this.pickAlbum(e);
    if (picked) {
      this.selectAlbum(picked.albumId);
    } else if (this.selectedId && e.button === 0) {
      this.selectAlbum(null);
    }
  };

  private handleDoubleClick = (e: MouseEvent): void => {
    const picked = this.pickAlbum(e);
    if (!picked) return;
    const asm = this.assemblies.get(picked.albumId);
    if (asm) {
      this.selectAlbum(picked.albumId);
      this.callbacks.onPlayAlbum?.(asm.album);
    }
  };

  public setAlbums(albums: AlbumRecord[]): void {
    const incomingIds = new Set(albums.map((a) => a.id));

    // Remove deleted albums
    for (const [id, asm] of this.assemblies.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(asm.root);
        asm.dispose();
        this.assemblies.delete(id);
      }
    }

    // Add or update albums
    this.orderedIds = [];
    for (const album of albums) {
      this.orderedIds.push(album.id);
      const existing = this.assemblies.get(album.id);
      if (!existing) {
        const asm = new VinylRecordAssembly(album);
        asm.root.position.set(0, 1.74, 0.65);
        this.scene.add(asm.root);
        this.assemblies.set(album.id, asm);
      } else if (
        existing.album.coverUrl !== album.coverUrl ||
        existing.album.vinylFinish !== album.vinylFinish ||
        existing.album.title !== album.title ||
        existing.album.artist !== album.artist
      ) {
        // Recreate if visual properties changed
        this.scene.remove(existing.root);
        existing.dispose();
        const asm = new VinylRecordAssembly(album);
        asm.root.position.copy(existing.root.position);
        asm.root.rotation.copy(existing.root.rotation);
        this.scene.add(asm.root);
        this.assemblies.set(album.id, asm);
      }
    }

    if (this.selectedId && !incomingIds.has(this.selectedId)) {
      this.selectedId = null;
    }
    this.refreshTargets();

    if (!this.initialPlacementDone && this.assemblies.size > 0) {
      this.initialPlacementDone = true;
      for (const asm of this.assemblies.values()) {
        asm.root.position.copy(asm.targetPosition);
        asm.root.quaternion.setFromEuler(asm.targetRotation);
        asm.root.scale.setScalar(asm.targetScale);
      }
    }
  }

  public setTheme(theme: ShelfMaterialTheme): void {
    this.theme = theme;
    this.shelfBuilder.applyTheme(theme);
    this.turntable.applyTheme(theme);

    if (theme === 'birch-silver') {
      this.scene.background = new THREE.Color('#1d1a16');
      (this.scene.fog as THREE.Fog).color.set('#1d1a16');
    } else if (theme === 'obsidian-steel') {
      this.scene.background = new THREE.Color('#090a0d');
      (this.scene.fog as THREE.Fog).color.set('#090a0d');
    } else {
      this.scene.background = new THREE.Color('#0e0c0a');
      (this.scene.fog as THREE.Fog).color.set('#0e0c0a');
    }
  }

  public setLayoutMode(mode: ShelfLayoutMode): void {
    this.layoutMode = mode;
    this.refreshTargets();
    this.flyToPreset(mode === 'turntable-stage' ? 'turntable' : mode === 'front-gallery' ? 'gallery' : 'overview');
  }

  public setSearchMatches(matchedIds: string[] | null): void {
    this.searchMatchedIds = matchedIds ? new Set(matchedIds) : null;
    this.refreshTargets();
  }

  public selectAlbum(id: string | null): void {
    this.selectedId = id;
    this.inspectFlipped = false;
    this.refreshTargets();

    const asm = id ? this.assemblies.get(id) : null;
    this.callbacks.onSelectAlbum?.(asm?.album ?? null);

    if (id) {
      if (this.layoutMode === 'turntable-stage') {
        this.flyToPreset('turntable');
      } else {
        this.flyToPreset('inspect');
      }
    } else {
      this.flyToPreset(this.layoutMode === 'front-gallery' ? 'gallery' : 'overview');
    }
  }

  public setInspectVinylPull(amount: number): void {
    this.inspectVinylPull = THREE.MathUtils.clamp(amount, 0, 1);
    this.refreshTargets();
  }

  public setInspectFlipped(flipped: boolean): void {
    this.inspectFlipped = flipped;
    this.refreshTargets();
  }

  public setInspectSpinning(spinning: boolean): void {
    this.inspectSpinning = spinning;
  }

  public setPlaybackState(album: AlbumRecord | null, isPlaying: boolean, progress: number): void {
    const prevPlaying = this.playingId;
    this.playingId = album?.id ?? null;
    this.isPlaying = isPlaying;
    this.trackProgress = progress;

    if (album) {
      const asm = this.assemblies.get(album.id);
      this.turntable.mountDisc(album, asm?.getLabelTexture() ?? null);
    } else {
      this.turntable.mountDisc(null, null);
    }

    if (prevPlaying !== this.playingId) {
      this.refreshTargets();
    }
  }

  public flyToPreset(preset: 'overview' | 'turntable' | 'gallery' | 'inspect' | 'lower-shelf'): void {
    this.cameraAnimating = true;
    switch (preset) {
      case 'turntable':
        this.camTargetPos.set(-0.72, 3.42, 2.88);
        this.camTargetLook.set(-0.58, 2.48, -0.05);
        break;
      case 'gallery':
        this.camTargetPos.set(0, 2.58, 7.25);
        this.camTargetLook.set(0, 2.16, 0.6);
        break;
      case 'inspect':
        this.camTargetPos.set(-0.22, 2.18, 4.65);
        this.camTargetLook.set(-0.22, 2.02, 1.85);
        break;
      case 'lower-shelf':
        this.camTargetPos.set(0.0, 1.18, 4.35);
        this.camTargetLook.set(0, 1.05, 0);
        break;
      case 'overview':
      default:
        this.camTargetPos.set(0.15, 2.86, 5.95);
        this.camTargetLook.set(0, 1.58, 0);
        break;
    }
  }

  private refreshTargets(): void {
    const total = this.orderedIds.length;
    if (total === 0) return;

    // Reset bookends visibility
    this.shelfBuilder.bookends.forEach((b) => {
      b.visible = false;
    });

    if (this.layoutMode === 'front-gallery') {
      // Arrange all albums in crisp front-facing gallery rows clear of the credenza
      const cols = Math.min(4, Math.max(3, Math.ceil(Math.sqrt(total * 1.2))));
      const spacingX = 1.26;
      const spacingY = 1.18;
      const rows = Math.ceil(total / cols);

      this.orderedIds.forEach((id, idx) => {
        const asm = this.assemblies.get(id);
        if (!asm) return;

        const isSelected = id === this.selectedId;
        const isHovered = id === this.hoveredId;
        const isMatched = !this.searchMatchedIds || this.searchMatchedIds.has(id);

        if (isSelected) {
          asm.targetPosition.set(-0.84, 2.04, 2.35);
          asm.targetRotation.set(-0.04, this.inspectFlipped ? Math.PI : 0, 0);
          asm.targetScale = 1.06;
          asm.targetPullOut = this.inspectVinylPull;
          asm.targetHover = 0;
          asm.targetDim = 0;
          asm.targetHighlight = 0;
          return;
        }

        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const rowItems = row === rows - 1 ? total - row * cols : cols;
        const x = (col - (rowItems - 1) / 2) * spacingX;
        const y = 0.82 + (rows - 1 - row) * spacingY;
        const z = 1.42 + (isHovered ? 0.24 : 0);

        asm.targetPosition.set(x, y, z);
        asm.targetRotation.set(-0.06, isHovered ? -0.14 : 0, 0);
        asm.targetScale = isHovered ? 1.05 : 0.96;
        asm.targetPullOut = isHovered ? 0.28 : 0;
        asm.targetHover = isHovered ? 1 : 0;
        asm.targetDim = isMatched ? 0 : 1;
        asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
      });
      return;
    }

    // Collector Rack & Turntable Stage:
    // Reserve top-right display rail for up to 2 featured albums (not currently playing/selected),
    // and reserve Easel beside Turntable for the currently playing album!
    const featuredIds: string[] = [];
    const rackIds: string[] = [];

    for (const id of this.orderedIds) {
      if (id === this.selectedId || id === this.playingId) {
        continue;
      }
      if (featuredIds.length < 2) {
        featuredIds.push(id);
      } else {
        rackIds.push(id);
      }
    }

    // 1. Place currently playing album on the Brass Easel next to Turntable (unless it's actively being inspected)
    if (this.playingId && this.playingId !== this.selectedId) {
      const playingAsm = this.assemblies.get(this.playingId);
      if (playingAsm) {
        const isHovered = this.playingId === this.hoveredId;
        playingAsm.targetPosition.copy(SHELF_METRICS.easelPos).add(new THREE.Vector3(0, 0, isHovered ? 0.08 : 0));
        playingAsm.targetRotation.set(-0.16, 0, 0);
        playingAsm.targetScale = 0.94;
        playingAsm.targetPullOut = 0.22; // Vinyl is on turntable, sleeve peeks slightly
        playingAsm.targetHover = isHovered ? 1 : 0;
        playingAsm.targetDim = 0;
        playingAsm.targetHighlight = 0;
      }
    }

    // 2. Place up to 2 featured albums on the top-right Display Rail
    featuredIds.forEach((id, slotIdx) => {
      const asm = this.assemblies.get(id);
      if (!asm) return;
      const slotPos = SHELF_METRICS.displayRailSlots[slotIdx];
      const isHovered = id === this.hoveredId;
      const isMatched = !this.searchMatchedIds || this.searchMatchedIds.has(id);

      asm.targetPosition.copy(slotPos).add(new THREE.Vector3(0, isHovered ? 0.06 : 0, isHovered ? 0.16 : 0));
      asm.targetRotation.set(-0.14, isHovered ? -0.1 : 0, 0);
      asm.targetScale = isHovered ? 1.0 : 0.94;
      asm.targetPullOut = isHovered ? 0.34 : 0;
      asm.targetHover = isHovered ? 1 : 0;
      asm.targetDim = isMatched ? 0 : 1;
      asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
    });

    // 3. Distribute remaining albums across the 6 cubbies (Upper: L/C/R, Lower: L/C/R)
    const bays = [
      { y: 1.74, startX: -2.28, maxCount: 28 },
      { y: 1.74, startX: -0.68, maxCount: 28 },
      { y: 1.74, startX: 0.88, maxCount: 28 },
      { y: 0.62, startX: -2.28, maxCount: 28 },
      { y: 0.62, startX: -0.68, maxCount: 28 },
      { y: 0.62, startX: 0.88, maxCount: 28 },
    ];

    // Balance gently across bays (aim ~5-8 per cubby before wrapping)
    const perBayTarget = Math.max(4, Math.ceil(rackIds.length / bays.length));
    const bayStacks: string[][] = Array.from({ length: bays.length }, () => []);
    rackIds.forEach((id, i) => {
      const bayIdx = Math.min(bays.length - 1, Math.floor(i / perBayTarget));
      bayStacks[bayIdx].push(id);
    });

    const spineStep = 0.044;
    bayStacks.forEach((stack, bayIdx) => {
      const bay = bays[bayIdx];
      stack.forEach((id, posIdx) => {
        const asm = this.assemblies.get(id);
        if (!asm) return;

        const isHovered = id === this.hoveredId;
        const isMatched = !this.searchMatchedIds || this.searchMatchedIds.has(id);

        // Organic slight hand-shelved depth variation
        const hash = (id.charCodeAt(0) * 17 + posIdx * 31) % 7;
        const jitterZ = (hash - 3) * 0.006;

        const x = bay.startX + posIdx * spineStep;
        const y = bay.y;
        const z = 0.02 + jitterZ + (isHovered ? 0.38 : 0) + (this.searchMatchedIds && isMatched ? 0.14 : 0);

        asm.targetPosition.set(x, y, z);
        // Spine (+Z) faces camera when rotation.y = +PI/2; on hover, twist slightly so cover peeks out!
        asm.targetRotation.set(0, Math.PI / 2 - (isHovered ? 0.42 : 0), 0);
        asm.targetScale = 1.0;
        asm.targetPullOut = isHovered ? 0.24 : 0;
        asm.targetHover = isHovered ? 1 : 0;
        asm.targetDim = isMatched ? 0 : 1;
        asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
      });

      // Position dynamic bookend on first two occupied bays
      if (bayIdx < 2 && stack.length > 0 && this.shelfBuilder.bookends[bayIdx]) {
        const be = this.shelfBuilder.bookends[bayIdx];
        be.visible = true;
        be.position.set(bay.startX + stack.length * spineStep + 0.018, bay.y - 0.18, 0.02);
      }
    });

    // 4. Inspecting Selected Album (Foreground Studio Showcase positioned clear of right drawer)
    if (this.selectedId) {
      const sel = this.assemblies.get(this.selectedId);
      if (sel) {
        if (this.layoutMode === 'turntable-stage') {
          sel.targetPosition.set(0.12, 2.82, 0.56);
          sel.targetRotation.set(-0.08, this.inspectFlipped ? Math.PI : -0.14, 0);
          sel.targetScale = 0.95;
        } else {
          sel.targetPosition.set(-0.84, 2.04, 2.28);
          sel.targetRotation.set(-0.04, this.inspectFlipped ? Math.PI : 0, 0);
          sel.targetScale = 1.04;
        }
        sel.targetPullOut = this.inspectVinylPull;
        sel.targetHover = 0;
        sel.targetDim = 0;
        sel.targetHighlight = 0;
      }
    }
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      if (this.cameraAnimating) {
        const ck = 1 - Math.exp(-5.5 * dt);
        this.camera.position.lerp(this.camTargetPos, ck);
        this.controls.target.lerp(this.camTargetLook, ck);
        if (
          this.camera.position.distanceTo(this.camTargetPos) < 0.01 &&
          this.controls.target.distanceTo(this.camTargetLook) < 0.01
        ) {
          this.cameraAnimating = false;
        }
      }

      this.controls.update();

      // Update turntable platter & tonearm
      this.turntable.update(dt, this.isPlaying, this.trackProgress);

      // Refresh turntable label if texture just finished async load
      if (this.playingId) {
        const playingAsm = this.assemblies.get(this.playingId);
        if (playingAsm) {
          this.turntable.mountDisc(playingAsm.album, playingAsm.getLabelTexture());
        }
      }

      // Update all articulated vinyl record assemblies
      for (const [id, asm] of this.assemblies.entries()) {
        const spin = id === this.selectedId && this.inspectSpinning ? 2.4 : 0;
        asm.update(dt, 13.0, spin);
      }

      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('dblclick', this.handleDoubleClick);
    window.removeEventListener('resize', this.handleResize);

    for (const asm of this.assemblies.values()) {
      asm.dispose();
    }
    this.assemblies.clear();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
