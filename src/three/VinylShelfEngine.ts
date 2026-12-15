import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AlbumRecord, RoomAmbianceMode, ShelfLayoutMode, ShelfMaterialTheme } from '../types/album';
import { SHELF_METRICS, ShelfEnvironmentBuilder } from './ShelfBuilder';
import { TurntableModel } from './TurntableModel';
import { VinylRecordAssembly } from './VinylRecordModel';

export type RenderQualityMode = 'ultra' | 'balanced';

export interface EngineCallbacks {
  onHoverAlbum?: (album: AlbumRecord | null, screenPos: { x: number; y: number } | null) => void;
  onSelectAlbum?: (album: AlbumRecord | null) => void;
  onPlayAlbum?: (album: AlbumRecord) => void;
  onToggleTurntable?: () => void;
  onInspectPullChange?: (amount: number) => void;
}

const _offsetVec = new THREE.Vector3();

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
  private hitTargetsCache: THREE.Object3D[] = [];

  private layoutMode: ShelfLayoutMode = 'collector-rack';
  private theme: ShelfMaterialTheme = 'walnut-brass';
  private ambiance: RoomAmbianceMode = 'golden-studio';
  private qualityMode: RenderQualityMode = 'ultra';
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private stageLight!: THREE.SpotLight;

  private hoveredId: string | null = null;
  private hoveredTurntable = false;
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
  private camTargetPos = new THREE.Vector3(0.0, 2.94, 7.82);
  private camTargetLook = new THREE.Vector3(0, 2.08, -0.08);

  // Pointer & raycaster
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private pointerDownPos = { x: 0, y: 0 };

  private rafId = 0;
  private lastTime = performance.now();
  private disposed = false;
  private initialPlacementDone = false;
  private energyProvider: (() => number) | null = null;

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
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e0c0a');
    this.scene.fog = new THREE.Fog('#0e0c0a', 11, 24);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.08, 60);
    this.camera.position.copy(this.camTargetPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.camTargetLook);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 1.15;
    this.controls.maxDistance = 10.5;
    this.controls.maxPolarAngle = Math.PI * 0.51;
    this.controls.minPolarAngle = 0.24;
    this.controls.minAzimuthAngle = -Math.PI * 0.48;
    this.controls.maxAzimuthAngle = Math.PI * 0.48;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    // Studio softbox reflection environment for crisp vinyl anisotropic sheen & brass highlights
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    const warmBox = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 3),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2dc').multiplyScalar(2.4), side: THREE.DoubleSide })
    );
    warmBox.position.set(2.5, 6.5, 4.5);
    warmBox.lookAt(0, 1.5, 0);
    envScene.add(warmBox);

    const coolRim = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 2.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#b6d6ff').multiplyScalar(1.8), side: THREE.DoubleSide })
    );
    coolRim.position.set(-5.5, 4.5, 2.0);
    coolRim.lookAt(0, 1.5, 0);
    envScene.add(coolRim);

    this.envRT = this.pmremGenerator.fromScene(envScene, 0.04);
    envScene.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.92;

    this.setupLighting();

    this.shelfBuilder = new ShelfEnvironmentBuilder(this.theme);
    this.scene.add(this.shelfBuilder.root);

    this.turntable = new TurntableModel(this.theme);
    this.turntable.root.position.copy(SHELF_METRICS.turntablePos);
    this.scene.add(this.turntable.root);

    this.rebuildHitTargets();
    this.bindEvents();
    this.exposeDebugHook();
    this.startLoop();
  }

  private exposeDebugHook(): void {
    (window as unknown as Record<string, unknown>).__AURALIS_DEBUG__ = () => ({
      albumCount: this.orderedIds.length,
      layoutMode: this.layoutMode,
      theme: this.theme,
      ambiance: this.ambiance,
      qualityMode: this.qualityMode,
      selectedId: this.selectedId,
      playingId: this.playingId,
      isPlaying: this.isPlaying,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
    });
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight('#fff2df', '#1e1b18', 0.44);
    this.scene.add(this.hemiLight);

    // Key studio directional light casting crisp soft shadows
    this.keyLight = new THREE.DirectionalLight('#fff4e4', 2.15);
    this.keyLight.position.set(3.8, 6.2, 5.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 18;
    this.keyLight.shadow.camera.left = -5.6;
    this.keyLight.shadow.camera.right = 5.6;
    this.keyLight.shadow.camera.top = 5.8;
    this.keyLight.shadow.camera.bottom = -1.5;
    this.keyLight.shadow.bias = -0.0004;
    this.scene.add(this.keyLight);

    // Cool fill/rim light for vinyl specular edges & turntable brushed metal
    this.rimLight = new THREE.DirectionalLight('#9bc4ff', 0.92);
    this.rimLight.position.set(-4.6, 4.2, 2.4);
    this.scene.add(this.rimLight);

    // Warm foreground accent spotlight for inspection / turntable clarity
    this.stageLight = new THREE.SpotLight('#ffdfb8', 1.75, 13, Math.PI * 0.28, 0.55, 1.15);
    this.stageLight.position.set(-0.6, 4.9, 3.9);
    this.stageLight.target.position.set(0, 1.9, 0.3);
    this.scene.add(this.stageLight);
    this.scene.add(this.stageLight.target);
  }

  public setAmbiance(mode: RoomAmbianceMode): void {
    this.ambiance = mode;
    this.shelfBuilder.setAmbiance(mode);

    if (mode === 'rainy-midnight') {
      this.scene.background = new THREE.Color('#050914');
      this.scene.fog = new THREE.Fog('#050914', 9.5, 20);
      this.hemiLight.color.set('#5e8ef7');
      this.hemiLight.groundColor.set('#0c111e');
      this.hemiLight.intensity = 0.48;
      this.keyLight.color.set('#6da2ff');
      this.keyLight.intensity = 1.25;
      this.rimLight.color.set('#2563eb');
      this.rimLight.intensity = 2.35;
      this.stageLight.color.set('#ffae52');
      this.stageLight.intensity = 2.35;
    } else if (mode === 'neon-vinyl-bar') {
      this.scene.background = new THREE.Color('#0b0416');
      this.scene.fog = new THREE.Fog('#0b0416', 9.5, 20);
      this.hemiLight.color.set('#c084fc');
      this.hemiLight.groundColor.set('#091326');
      this.hemiLight.intensity = 0.52;
      this.keyLight.color.set('#f0abfc');
      this.keyLight.intensity = 1.75;
      this.rimLight.color.set('#06b6d4');
      this.rimLight.intensity = 2.65;
      this.stageLight.color.set('#e879f9');
      this.stageLight.intensity = 2.15;
    } else {
      this.scene.background = new THREE.Color('#0e0c0a');
      this.scene.fog = new THREE.Fog('#0e0c0a', 11, 24);
      this.hemiLight.color.set('#fff2df');
      this.hemiLight.groundColor.set('#1e1b18');
      this.hemiLight.intensity = 0.44;
      this.keyLight.color.set('#fff4e4');
      this.keyLight.intensity = 2.15;
      this.rimLight.color.set('#9bc4ff');
      this.rimLight.intensity = 0.92;
      this.stageLight.color.set('#ffdfb8');
      this.stageLight.intensity = 1.75;
    }
  }

  public captureSnapshotDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private rebuildHitTargets(): void {
    this.hitTargetsCache = [this.turntable.hitMesh];
    for (const asm of this.assemblies.values()) {
      this.hitTargetsCache.push(asm.hitMesh, asm.discMesh);
    }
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

  private pickScene(e: PointerEvent | MouseEvent): {
    albumId?: string;
    part?: string;
    turntable?: boolean;
    clientX: number;
    clientY: number;
  } | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargetsCache, false);
    if (hits.length === 0) return null;

    for (const hit of hits) {
      const ud = hit.object.userData;
      if (ud.albumId) {
        return { albumId: ud.albumId as string, part: ud.part as string | undefined, clientX: e.clientX, clientY: e.clientY };
      }
      if (ud.turntableAction) {
        return { turntable: true, clientX: e.clientX, clientY: e.clientY };
      }
    }
    return null;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const picked = this.pickScene(e);
    const nextHoverId = picked?.albumId ?? null;
    const nextTurntable = Boolean(picked?.turntable);

    if (nextHoverId !== this.hoveredId || nextTurntable !== this.hoveredTurntable) {
      this.hoveredId = nextHoverId;
      this.hoveredTurntable = nextTurntable;
      this.renderer.domElement.style.cursor = nextHoverId || nextTurntable ? 'pointer' : 'grab';
      this.refreshTargets();
    }

    if (picked?.albumId) {
      const asm = this.assemblies.get(picked.albumId);
      this.callbacks.onHoverAlbum?.(asm?.album ?? null, { x: picked.clientX, y: picked.clientY });
    } else {
      this.callbacks.onHoverAlbum?.(null, null);
    }
  };

  private handlePointerLeave = (): void => {
    if (this.hoveredId !== null || this.hoveredTurntable) {
      this.hoveredId = null;
      this.hoveredTurntable = false;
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

    const picked = this.pickScene(e);
    if (picked?.turntable) {
      this.callbacks.onToggleTurntable?.();
      return;
    }

    if (picked?.albumId) {
      // Clicking the exposed vinyl disc of the currently inspected album toggles slide-out!
      if (picked.albumId === this.selectedId && picked.part === 'disc') {
        const nextPull = this.inspectVinylPull > 0.72 ? 0.28 : 0.96;
        this.setInspectVinylPull(nextPull);
        this.callbacks.onInspectPullChange?.(nextPull);
        return;
      }
      this.selectAlbum(picked.albumId);
    } else if (this.selectedId && e.button === 0) {
      this.selectAlbum(null);
    }
  };

  private handleDoubleClick = (e: MouseEvent): void => {
    const picked = this.pickScene(e);
    if (!picked?.albumId) return;
    const asm = this.assemblies.get(picked.albumId);
    if (asm) {
      this.selectAlbum(picked.albumId);
      this.callbacks.onPlayAlbum?.(asm.album);
    }
  };

  public setEnergyProvider(fn: (() => number) | null): void {
    this.energyProvider = fn;
  }

  public setQualityMode(mode: RenderQualityMode): void {
    this.qualityMode = mode;
    const maxDpr = mode === 'ultra' ? 2 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
    this.handleResize();
  }

  public setAlbums(albums: AlbumRecord[]): void {
    const incomingIds = new Set(albums.map((a) => a.id));

    for (const [id, asm] of this.assemblies.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(asm.root);
        asm.dispose();
        this.assemblies.delete(id);
      }
    }

    this.orderedIds = [];
    for (const album of albums) {
      this.orderedIds.push(album.id);
      const existing = this.assemblies.get(album.id);
      if (!existing) {
        const asm = new VinylRecordAssembly(album);
        asm.root.position.set(0, 1.93, 0.85);
        this.scene.add(asm.root);
        this.assemblies.set(album.id, asm);
      } else if (
        existing.album.coverUrl !== album.coverUrl ||
        existing.album.backCoverUrl !== album.backCoverUrl ||
        existing.album.vinylFinish !== album.vinylFinish ||
        existing.album.jacketFinish !== album.jacketFinish ||
        existing.album.title !== album.title ||
        existing.album.artist !== album.artist
      ) {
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
    this.rebuildHitTargets();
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
        this.camTargetPos.set(-0.34, 3.42, 3.85);
        this.camTargetLook.set(-0.3, 2.74, -0.05);
        break;
      case 'gallery':
        this.camTargetPos.set(0, 2.26, 7.1);
        this.camTargetLook.set(0, 2.12, 0.8);
        break;
      case 'inspect':
        this.camTargetPos.set(-0.22, 2.32, 4.78);
        this.camTargetLook.set(-0.22, 2.14, 1.85);
        break;
      case 'lower-shelf':
        this.camTargetPos.set(0.0, 1.12, 5.15);
        this.camTargetLook.set(0, 0.88, 0.15);
        break;
      case 'overview':
      default:
        this.camTargetPos.set(0.0, 2.94, 7.82);
        this.camTargetLook.set(0, 2.08, -0.08);
        break;
    }
  }

  private refreshTargets(): void {
    const total = this.orderedIds.length;
    if (total === 0) return;

    this.shelfBuilder.bookends.forEach((b) => {
      b.visible = false;
    });

    if (this.layoutMode === 'front-gallery') {
      const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(total * 1.55))));
      const spacingX = 1.15;
      const spacingY = 1.12;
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
        const y = 2.14 + ((rows - 1) / 2 - row) * spacingY;
        const z = 1.42 + (isHovered ? 0.26 : 0);

        asm.targetPosition.set(x, y, z);
        asm.targetRotation.set(-0.04, isHovered ? -0.14 : 0, 0);
        asm.targetScale = isHovered ? 1.0 : 0.91;
        asm.targetPullOut = isHovered ? 0.3 : 0;
        asm.targetHover = isHovered ? 1 : 0;
        asm.targetDim = isMatched ? 0 : 1;
        asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
      });
      return;
    }

    // Collector Rack & Turntable Stage
    const featuredIds: string[] = [];
    const rackIds: string[] = [];
    const heroLimit = SHELF_METRICS.displayRailSlots.length; // 3 prominent hero wall slots

    for (const id of this.orderedIds) {
      if (id === this.selectedId || id === this.playingId) {
        continue;
      }
      if (featuredIds.length < heroLimit) {
        featuredIds.push(id);
      } else {
        rackIds.push(id);
      }
    }

    // 1. Place currently playing album on the Brass Easel next to Turntable
    if (this.playingId && this.playingId !== this.selectedId) {
      const playingAsm = this.assemblies.get(this.playingId);
      if (playingAsm) {
        const isHovered = this.playingId === this.hoveredId;
        _offsetVec.set(0, 0, isHovered ? 0.09 : 0);
        playingAsm.targetPosition.copy(SHELF_METRICS.easelPos).add(_offsetVec);
        playingAsm.targetRotation.set(-0.14, 0, 0);
        playingAsm.targetScale = 0.94;
        playingAsm.targetPullOut = 0.22;
        playingAsm.targetHover = isHovered ? 1 : 0;
        playingAsm.targetDim = 0;
        playingAsm.targetHighlight = 0;
      }
    }

    // 2. Place top 3 featured albums (Liked Music + Favorites) on the full-width Top Wall Gallery Ledge
    featuredIds.forEach((id, slotIdx) => {
      const asm = this.assemblies.get(id);
      if (!asm) return;
      const slotPos = SHELF_METRICS.displayRailSlots[slotIdx];
      const isHovered = id === this.hoveredId;
      const isMatched = !this.searchMatchedIds || this.searchMatchedIds.has(id);

      _offsetVec.set(0, isHovered ? 0.06 : 0, isHovered ? 0.22 : 0);
      asm.targetPosition.copy(slotPos).add(_offsetVec);
      asm.targetRotation.set(-0.08, isHovered ? -0.06 : 0, 0);
      asm.targetScale = isHovered ? 1.08 : 1.02;
      asm.targetPullOut = isHovered ? 0.34 : 0;
      asm.targetHover = isHovered ? 1 : 0;
      asm.targetDim = isMatched ? 0 : 1;
      asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
    });

    // 3. Distribute remaining albums evenly across ALL 6 credenza bays in high-visibility face-forward boutique display!
    const bays = [
      { y: 1.9, centerX: -1.84 },
      { y: 1.9, centerX: 0.0 },
      { y: 1.9, centerX: 1.84 },
      { y: 0.78, centerX: -1.84 },
      { y: 0.78, centerX: 0.0 },
      { y: 0.78, centerX: 1.84 },
    ];

    const bayStacks: string[][] = Array.from({ length: bays.length }, () => []);
    if (rackIds.length <= 12) {
      // Round-robin fill across all 6 bays so BOTH upper & lower shelves stay balanced even with 6-12 records
      rackIds.forEach((id, i) => {
        const bayIdx = i % bays.length;
        bayStacks[bayIdx].push(id);
      });
    } else {
      const perBayTarget = Math.ceil(rackIds.length / bays.length);
      rackIds.forEach((id, i) => {
        const bayIdx = Math.min(bays.length - 1, Math.floor(i / perBayTarget));
        bayStacks[bayIdx].push(id);
      });
    }

    bayStacks.forEach((stack, bayIdx) => {
      const bay = bays[bayIdx];
      const count = stack.length;
      const hoveredIdx = this.hoveredId ? stack.indexOf(this.hoveredId) : -1;

      stack.forEach((id, posIdx) => {
        const asm = this.assemblies.get(id);
        if (!asm) return;

        const isHovered = id === this.hoveredId;
        const isMatched = !this.searchMatchedIds || this.searchMatchedIds.has(id);

        let x = bay.centerX;
        let y = bay.y;
        let z = 0.22;
        let rotX = -0.08;
        let rotY = 0;
        let scale = 0.87;

        if (count === 1) {
          // Single hero album in this bay: straight face-forward
          x = bay.centerX;
          z = 0.26;
          rotY = 0;
          scale = 0.89;
        } else if (count === 2) {
          // Boutique twin showcase: BOTH covers >94% unobstructed & facing straight toward the viewer!
          const side = posIdx === 0 ? -1 : 1;
          const hoverPush = hoveredIdx >= 0 && !isHovered ? side * 0.08 : 0;
          x = bay.centerX + side * 0.42 + hoverPush;
          z = posIdx === 0 ? 0.1 : 0.28;
          rotY = posIdx === 0 ? -0.1 : 0.08;
          scale = 0.86;
        } else if (count <= 5) {
          // Angled gallery fan: staggered left-to-right so a wide strip of every cover stays recognizable
          const t = count > 1 ? posIdx / (count - 1) : 0.5;
          let partX = 0;
          if (hoveredIdx >= 0 && !isHovered) {
            partX = posIdx < hoveredIdx ? -0.07 : 0.09;
          }
          x = bay.centerX + (t - 0.5) * 1.12 + partX;
          z = -0.08 + t * 0.36;
          rotY = -0.32;
          scale = 0.85;
        } else {
          // High-capacity collector fan: angled clearly so artwork remains readable while fitting deep stacks
          const t = posIdx / (count - 1);
          let partX = 0;
          if (hoveredIdx >= 0 && !isHovered) {
            partX = posIdx < hoveredIdx ? -0.05 : 0.07;
          }
          x = bay.centerX + (t - 0.5) * 1.24 + partX;
          z = -0.1 + t * 0.28;
          rotY = -0.62;
          scale = 0.85;
        }

        if (isHovered) {
          z += 0.36;
          y += 0.03;
          rotX = -0.04;
          rotY = 0;
          scale = 0.92;
        } else if (this.searchMatchedIds && isMatched) {
          z += 0.18;
          rotY *= 0.4;
        }

        asm.targetPosition.set(x, y, z);
        asm.targetRotation.set(rotX, rotY, 0);
        asm.targetScale = scale;
        asm.targetPullOut = isHovered ? 0.26 : 0;
        asm.targetHover = isHovered ? 1 : 0;
        asm.targetDim = isMatched ? 0 : 1;
        asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
      });

      // Only show sliding brass bookends when a bay switches to deep collector stack (>5 records)
      if (count > 5 && this.shelfBuilder.bookends[bayIdx]) {
        const be = this.shelfBuilder.bookends[bayIdx];
        be.visible = true;
        be.position.set(bay.centerX + 0.72, bay.y - 0.16, 0.1);
      }
    });

    // 4. Inspecting Selected Album (Foreground Showcase clear of right drawer)
    if (this.selectedId) {
      const sel = this.assemblies.get(this.selectedId);
      if (sel) {
        if (this.layoutMode === 'turntable-stage') {
          sel.targetPosition.set(-0.28, 3.04, 0.56);
          sel.targetRotation.set(-0.08, this.inspectFlipped ? Math.PI : -0.14, 0);
          sel.targetScale = 0.95;
        } else {
          sel.targetPosition.set(-0.84, 2.18, 2.34);
          sel.targetRotation.set(-0.04, this.inspectFlipped ? Math.PI : 0, 0);
          sel.targetScale = 1.05;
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
        const ck = 1 - Math.exp(-6.5 * dt);
        this.camera.position.lerp(this.camTargetPos, ck);
        this.controls.target.lerp(this.camTargetLook, ck);
        if (
          this.camera.position.distanceTo(this.camTargetPos) < 0.008 &&
          this.controls.target.distanceTo(this.camTargetLook) < 0.008
        ) {
          this.cameraAnimating = false;
        }
      }

      this.controls.update();
      this.turntable.update(dt, this.isPlaying, this.trackProgress);
      this.shelfBuilder.setAudioEnergy(this.isPlaying && this.energyProvider ? this.energyProvider() : 0);

      if (this.playingId) {
        const playingAsm = this.assemblies.get(this.playingId);
        if (playingAsm) {
          this.turntable.mountDisc(playingAsm.album, playingAsm.getLabelTexture());
        }
      }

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
    this.hitTargetsCache = [];
    this.controls.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
