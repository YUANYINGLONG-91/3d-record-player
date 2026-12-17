import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  AlbumRecord,
  CustomWindowBackground,
  LyricLine,
  RoomAmbianceMode,
  ShelfLayoutMode,
  ShelfMaterialTheme,
  StageEnvironmentMode,
  TrackItem,
} from '../types/album';
import { getActiveTrackCoverUrl } from '../utils/albumHelpers';
import { buildNowPlayingTrackTextures } from './ProceduralTextures';
import { SHELF_METRICS, ShelfEnvironmentBuilder } from './ShelfBuilder';
import { TurntableModel } from './TurntableModel';
import { NowPlayingEaselModel } from './NowPlayingEaselModel';
import { HeroVinylBackdrop3D } from './HeroVinylBackdrop3D';
import { SpatialFloatingLyrics3D, type SpatialLyricDensity } from './SpatialFloatingLyrics3D';
import { DreamworldManager } from './dreamworlds/DreamworldManager';
import type { DreamworldMood } from './dreamworlds/DreamworldTypes';
import type { LyricsStudioConfig } from '../types/lyricsStudio';
import { VinylRecordAssembly } from './VinylRecordModel';

export type RenderQualityMode = 'ultra' | 'balanced';

export interface EngineCallbacks {
  onHoverAlbum?: (album: AlbumRecord | null, screenPos: { x: number; y: number } | null) => void;
  onSelectAlbum?: (album: AlbumRecord | null) => void;
  onPlayAlbum?: (album: AlbumRecord) => void;
  onInspectPlaying?: () => void;
  onToggleTurntable?: () => void;
  onInspectPullChange?: (amount: number) => void;
}

const _offsetVec = new THREE.Vector3();

const CREDENZA_BAYS = [
  { y: 1.9, centerX: -1.84 },
  { y: 1.9, centerX: 0.0 },
  { y: 1.9, centerX: 1.84 },
  { y: 0.78, centerX: -1.84 },
  { y: 0.78, centerX: 0.0 },
  { y: 0.78, centerX: 1.84 },
];

export class VinylShelfEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private bloomEnabled = true;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private shelfBuilder: ShelfEnvironmentBuilder;
  private turntable: TurntableModel;
  private easelModel: NowPlayingEaselModel;
  private heroBackdrop: HeroVinylBackdrop3D;
  private spatialLyrics: SpatialFloatingLyrics3D;
  private dreamworlds: DreamworldManager;
  private assemblies = new Map<string, VinylRecordAssembly>();
  private orderedIds: string[] = [];
  private hitTargetsCache: THREE.Object3D[] = [];

  private layoutMode: ShelfLayoutMode = 'collector-rack';
  private theme: ShelfMaterialTheme = 'walnut-brass';
  private ambiance: RoomAmbianceMode = 'malibu-sunset';
  private qualityMode: RenderQualityMode = 'ultra';
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private stageLight!: THREE.SpotLight;

  private hoveredId: string | null = null;
  private hoveredTurntable = false;
  private hoveredEasel = false;
  private selectedId: string | null = null;
  private pendingSelectId: string | null = null;

  private playingAlbum: AlbumRecord | null = null;
  private playingTrack: TrackItem | null = null;
  private playingId: string | null = null;
  private activePlaybackCoverUrl = '';
  private activePlaybackVisualKey: string | null = null;
  private playbackTexSeq = 0;
  private isPlaying = false;
  private isLoadingAudio = false;
  private trackProgress = 0;
  private currentTimeSec = 0;
  private durationSec = 30;

  // v5.0 Playing Vinyl Stage + v6.0 Immersive 3D Dreamworld Stage
  private cinemaStageEnabled = true;
  private stageEnvironmentMode: StageEnvironmentMode = 'dreamworld';
  private stageBlend = 0;
  private atmosSettleSec = 0;
  private lastStageActive = false;
  private customTintHex = '#d4a373';
  private baseHemiIntensity = 0.38;
  private baseKeyIntensity = 1.55;
  private roomMood: DreamworldMood = {
    fogColor: '#100a08',
    fogNear: 18,
    fogFar: 42,
    exposure: 0.96,
    hemiSky: '#ffd9b0',
    hemiGround: '#1c1310',
    hemiIntensity: 0.38,
    keyColor: '#ffd2a0',
    keyIntensity: 1.55,
    rimColor: '#ff8854',
    rimIntensity: 0.92,
    stageColor: '#ffd8a8',
    stageIntensity: 1.38,
    bloomStrength: 0.24,
    backdropVeilTint: '#100a08',
    backdropVeilStrength: 0.36,
  };
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private tmpColorC = new THREE.Color();

  private inspectVinylPull = 0.62;
  private inspectFlipped = false;
  private inspectSpinning = false;
  private searchMatchedIds: Set<string> | null = null;

  // Camera transition state
  private cameraAnimating = false;
  private camTargetPos = new THREE.Vector3(0.0, 2.86, 8.38);
  private camTargetLook = new THREE.Vector3(0, 2.22, -0.1);

  // Pointer & raycaster
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownButton = 0;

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
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c0a08');
    this.scene.fog = new THREE.Fog('#0c0a08', 18, 42);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.08, 160);
    this.camera.position.copy(this.camTargetPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.camTargetLook);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 1.15;
    this.controls.maxDistance = 13.0;
    this.controls.maxPolarAngle = Math.PI * 0.52;
    this.controls.minPolarAngle = 0.22;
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
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2dc').multiplyScalar(1.05), side: THREE.DoubleSide })
    );
    warmBox.position.set(2.5, 6.5, 4.5);
    warmBox.lookAt(0, 1.5, 0);
    envScene.add(warmBox);

    const coolRim = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 2.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#b6d6ff').multiplyScalar(0.95), side: THREE.DoubleSide })
    );
    coolRim.position.set(-5.5, 4.5, 2.0);
    coolRim.lookAt(0, 1.5, 0);
    envScene.add(coolRim);

    this.envRT = this.pmremGenerator.fromScene(envScene, 0.04);
    envScene.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    this.setupLighting();

    this.shelfBuilder = new ShelfEnvironmentBuilder(this.theme);
    this.scene.add(this.shelfBuilder.root);

    this.turntable = new TurntableModel(this.theme);
    this.turntable.root.position.copy(SHELF_METRICS.turntablePos);
    this.scene.add(this.turntable.root);

    this.easelModel = new NowPlayingEaselModel();
    this.scene.add(this.easelModel.root);

    this.heroBackdrop = new HeroVinylBackdrop3D();
    this.scene.add(this.heroBackdrop.root);

    this.dreamworlds = new DreamworldManager();
    this.scene.add(this.dreamworlds.root);

    this.spatialLyrics = new SpatialFloatingLyrics3D();
    this.scene.add(this.spatialLyrics.root);

    // True HDR Multisampled Selective Bloom Pipeline
    const composerRT = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, composerRT);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.42, 1.16);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.setAmbiance(this.ambiance);
    this.rebuildHitTargets();
    this.bindEvents();
    this.exposeDebugHook();
    this.startLoop();
  }

  private exposeDebugHook(): void {
    const fn = () => ({
      albumCount: this.orderedIds.length,
      orderedIds: [...this.orderedIds],
      slotPositions: this.orderedIds.map((id) => {
        const asm = this.assemblies.get(id);
        return {
          id,
          x: Number((asm?.targetPosition.x ?? 0).toFixed(2)),
          y: Number((asm?.targetPosition.y ?? 0).toFixed(2)),
          z: Number((asm?.targetPosition.z ?? 0).toFixed(2)),
        };
      }),
      layoutMode: this.layoutMode,
      theme: this.theme,
      ambiance: this.ambiance,
      qualityMode: this.qualityMode,
      selectedId: this.selectedId,
      playingId: this.playingId,
      easelActive: this.easelModel.isActive(),
      activePlaybackCoverUrl: this.activePlaybackCoverUrl,
      isPlaying: this.isPlaying,
      cinemaStageEnabled: this.cinemaStageEnabled,
      stageEnvironmentMode: this.stageEnvironmentMode,
      dreamworldActive: this.stageEnvironmentMode === 'dreamworld' && this.stageBlend > 0.05,
      dreamworldBuiltCount: this.dreamworlds.getBuiltWorldCount(),
      stageActive: this.lastStageActive,
      stageBlend: Number(this.stageBlend.toFixed(3)),
      heroBackdropVisible: this.heroBackdrop.root.visible,
      spatialLyricsVisible: this.spatialLyrics.root.visible,
      cameraPos: {
        x: Number(this.camera.position.x.toFixed(2)),
        y: Number(this.camera.position.y.toFixed(2)),
        z: Number(this.camera.position.z.toFixed(2)),
      },
      windowVideo: this.shelfBuilder.getWindowVideoDebug(),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
    });
    (window as unknown as Record<string, unknown>).__VINYLFM_DEBUG__ = fn;
    (window as unknown as Record<string, unknown>).__AURALIS_DEBUG__ = fn;
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight('#fff2df', '#1e1b18', 0.44);
    this.scene.add(this.hemiLight);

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

    this.rimLight = new THREE.DirectionalLight('#9bc4ff', 0.92);
    this.rimLight.position.set(-4.6, 4.2, 2.4);
    this.scene.add(this.rimLight);

    this.stageLight = new THREE.SpotLight('#ffdfb8', 1.75, 13, Math.PI * 0.28, 0.55, 1.15);
    this.stageLight.position.set(-0.6, 4.9, 3.9);
    this.stageLight.target.position.set(0, 1.9, 0.3);
    this.scene.add(this.stageLight);
    this.scene.add(this.stageLight.target);
  }

  public setAmbiance(mode: RoomAmbianceMode): void {
    this.ambiance = mode;
    this.shelfBuilder.setAmbiance(mode);
    this.dreamworlds.setAmbiance(
      mode,
      this.stageEnvironmentMode === 'dreamworld' && this.stageBlend > 0.05
    );

    if (mode === 'tokyo-rain') {
      this.roomMood = {
        fogColor: '#050811',
        fogNear: 18,
        fogFar: 42,
        exposure: 0.94,
        hemiSky: '#6288d8',
        hemiGround: '#120e14',
        hemiIntensity: 0.34,
        keyColor: '#8db4ff',
        keyIntensity: 1.05,
        rimColor: '#3b82f6',
        rimIntensity: 1.45,
        stageColor: '#ffba6b',
        stageIntensity: 1.65,
        bloomStrength: 0.28,
        backdropVeilTint: '#050811',
        backdropVeilStrength: 0.34,
      };
    } else if (mode === 'malibu-sunset') {
      this.roomMood = {
        fogColor: '#100a08',
        fogNear: 18,
        fogFar: 42,
        exposure: 0.96,
        hemiSky: '#ffd9b0',
        hemiGround: '#1c1310',
        hemiIntensity: 0.38,
        keyColor: '#ffd2a0',
        keyIntensity: 1.55,
        rimColor: '#ff8854',
        rimIntensity: 0.92,
        stageColor: '#ffd8a8',
        stageIntensity: 1.38,
        bloomStrength: 0.24,
        backdropVeilTint: '#100a08',
        backdropVeilStrength: 0.38,
      };
    } else if (mode === 'nordic-cabin') {
      this.roomMood = {
        fogColor: '#060a14',
        fogNear: 18,
        fogFar: 42,
        exposure: 0.95,
        hemiSky: '#739be0',
        hemiGround: '#22120b',
        hemiIntensity: 0.34,
        keyColor: '#a8c8ff',
        keyIntensity: 1.08,
        rimColor: '#ff7a30',
        rimIntensity: 1.45,
        stageColor: '#ffbe78',
        stageIntensity: 1.5,
        bloomStrength: 0.26,
        backdropVeilTint: '#060a14',
        backdropVeilStrength: 0.32,
      };
    } else if (mode === 'kyoto-sunny') {
      this.roomMood = {
        fogColor: '#161411',
        fogNear: 20,
        fogFar: 44,
        exposure: 0.98,
        hemiSky: '#fff9ec',
        hemiGround: '#241f19',
        hemiIntensity: 0.52,
        keyColor: '#fff4dc',
        keyIntensity: 1.75,
        rimColor: '#a2d9c6',
        rimIntensity: 0.78,
        stageColor: '#ffebd0',
        stageIntensity: 1.2,
        bloomStrength: 0.18,
        backdropVeilTint: '#161411',
        backdropVeilStrength: 0.44,
      };
    } else if (mode === 'neon-bar') {
      this.roomMood = {
        fogColor: '#090412',
        fogNear: 18,
        fogFar: 42,
        exposure: 0.94,
        hemiSky: '#b47cf8',
        hemiGround: '#091120',
        hemiIntensity: 0.36,
        keyColor: '#eab0ff',
        keyIntensity: 1.25,
        rimColor: '#22d3ee',
        rimIntensity: 1.75,
        stageColor: '#e899fa',
        stageIntensity: 1.45,
        bloomStrength: 0.34,
        backdropVeilTint: '#090412',
        backdropVeilStrength: 0.3,
      };
    } else {
      this.roomMood = {
        fogColor: '#0e0b09',
        fogNear: 18,
        fogFar: 42,
        exposure: 0.96,
        hemiSky: '#f6e7d4',
        hemiGround: '#1a1411',
        hemiIntensity: 0.42,
        keyColor: '#ffe7cc',
        keyIntensity: 1.5,
        rimColor: this.customTintHex || '#b5cff5',
        rimIntensity: 0.95,
        stageColor: '#ffe2be',
        stageIntensity: 1.42,
        bloomStrength: 0.24,
        backdropVeilTint: '#0e0b09',
        backdropVeilStrength: 0.36,
      };
    }

    this.baseHemiIntensity = this.roomMood.hemiIntensity;
    this.baseKeyIntensity = this.roomMood.keyIntensity;
    this.atmosSettleSec = 1.1;
    if (this.stageBlend <= 0.002) {
      this.applySceneAtmosphere(1.0);
    }
  }

  public setStageEnvironmentMode(mode: StageEnvironmentMode): void {
    this.stageEnvironmentMode = mode;
    const isDream = mode === 'dreamworld';
    this.shelfBuilder.setStageBlend(this.stageBlend, isDream);
    if (isDream) {
      this.dreamworlds.setAmbiance(this.ambiance, this.stageBlend > 0.05);
    }
    this.atmosSettleSec = 0.85;
    this.applySceneAtmosphere(1.0);
  }

  private applySceneAtmosphere(lerpAlpha: number): void {
    const isDream = this.stageEnvironmentMode === 'dreamworld';
    const ease = this.stageBlend * this.stageBlend * (3 - 2 * this.stageBlend);
    const dreamMood = this.dreamworlds.getMoodForMode(this.ambiance, this.customTintHex);
    const fog = this.scene.fog as THREE.Fog;

    if (isDream) {
      this.heroBackdrop.setDreamworldVeil(true, dreamMood.backdropVeilTint, dreamMood.backdropVeilStrength);

      // Compute exact target atmosphere blended by stageBlend (0 = cozy room, 1 = immersive 3D dreamworld)
      const targetBg = this.tmpColorA
        .set(this.roomMood.fogColor)
        .lerp(this.tmpColorB.set(dreamMood.fogColor), ease);
      const targetHemiSky = this.tmpColorC
        .set(this.roomMood.hemiSky)
        .lerp(this.tmpColorB.set(dreamMood.hemiSky), ease);

      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerp(targetBg, lerpAlpha);
      } else {
        this.scene.background = targetBg.clone();
      }
      fog.color.lerp(targetBg, lerpAlpha);
      fog.near = THREE.MathUtils.lerp(fog.near, THREE.MathUtils.lerp(this.roomMood.fogNear, dreamMood.fogNear, ease), lerpAlpha);
      fog.far = THREE.MathUtils.lerp(fog.far, THREE.MathUtils.lerp(this.roomMood.fogFar, dreamMood.fogFar, ease), lerpAlpha);

      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
        this.renderer.toneMappingExposure,
        THREE.MathUtils.lerp(this.roomMood.exposure, dreamMood.exposure, ease),
        lerpAlpha
      );
      this.hemiLight.color.lerp(targetHemiSky, lerpAlpha);
      this.tmpColorC.set(this.roomMood.hemiGround).lerp(this.tmpColorB.set(dreamMood.hemiGround), ease);
      this.hemiLight.groundColor.lerp(this.tmpColorC, lerpAlpha);
      this.hemiLight.intensity = THREE.MathUtils.lerp(
        this.hemiLight.intensity,
        THREE.MathUtils.lerp(this.roomMood.hemiIntensity, dreamMood.hemiIntensity, ease),
        lerpAlpha
      );

      this.tmpColorC.set(this.roomMood.keyColor).lerp(this.tmpColorB.set(dreamMood.keyColor), ease);
      this.keyLight.color.lerp(this.tmpColorC, lerpAlpha);
      this.keyLight.intensity = THREE.MathUtils.lerp(
        this.keyLight.intensity,
        THREE.MathUtils.lerp(this.roomMood.keyIntensity, dreamMood.keyIntensity, ease),
        lerpAlpha
      );

      this.tmpColorC.set(this.roomMood.rimColor).lerp(this.tmpColorB.set(dreamMood.rimColor), ease);
      this.rimLight.color.lerp(this.tmpColorC, lerpAlpha);
      this.rimLight.intensity = THREE.MathUtils.lerp(
        this.rimLight.intensity,
        THREE.MathUtils.lerp(this.roomMood.rimIntensity, dreamMood.rimIntensity, ease),
        lerpAlpha
      );

      this.tmpColorC.set(this.roomMood.stageColor).lerp(this.tmpColorB.set(dreamMood.stageColor), ease);
      this.stageLight.color.lerp(this.tmpColorC, lerpAlpha);
      this.stageLight.intensity = THREE.MathUtils.lerp(
        this.stageLight.intensity,
        THREE.MathUtils.lerp(this.roomMood.stageIntensity, dreamMood.stageIntensity, ease),
        lerpAlpha
      );

      this.bloomPass.strength = THREE.MathUtils.lerp(
        this.bloomPass.strength,
        THREE.MathUtils.lerp(this.roomMood.bloomStrength, dreamMood.bloomStrength, ease),
        lerpAlpha
      );
    } else {
      // Classic v5.3.2 Obsidian Stage lighting & fog behavior
      this.heroBackdrop.setDreamworldVeil(false);
      this.tmpColorA.set(this.roomMood.fogColor);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerp(this.tmpColorA, lerpAlpha);
      } else {
        this.scene.background = this.tmpColorA.clone();
      }
      fog.color.lerp(this.tmpColorA, lerpAlpha);
      fog.near = THREE.MathUtils.lerp(fog.near, this.roomMood.fogNear, lerpAlpha);
      fog.far = THREE.MathUtils.lerp(fog.far, this.roomMood.fogFar, lerpAlpha);
      this.renderer.toneMappingExposure = this.roomMood.exposure;

      this.hemiLight.color.set(this.roomMood.hemiSky);
      this.hemiLight.groundColor.set(this.roomMood.hemiGround);
      this.hemiLight.intensity = THREE.MathUtils.lerp(
        this.baseHemiIntensity,
        this.baseHemiIntensity * 0.62,
        ease
      );
      this.keyLight.color.set(this.roomMood.keyColor);
      this.keyLight.intensity = THREE.MathUtils.lerp(
        this.baseKeyIntensity,
        this.baseKeyIntensity * 0.72,
        ease
      );
      this.rimLight.color.set(this.roomMood.rimColor);
      this.rimLight.intensity = this.roomMood.rimIntensity;
      this.stageLight.color.set(this.roomMood.stageColor);
      this.stageLight.intensity = this.roomMood.stageIntensity;
      this.bloomPass.strength = this.roomMood.bloomStrength;
    }
  }

  public setCinemaStageEnabled(enabled: boolean): void {
    this.cinemaStageEnabled = enabled;
    this.syncStageCameraTransition();
    this.refreshTargets();
  }

  public setSpatialLyricDensity(density: SpatialLyricDensity): void {
    this.spatialLyrics.setDensity(density);
  }

  public setSpatialLyricTranslation(show: boolean): void {
    this.spatialLyrics.setShowTranslation(show);
  }

  public setLyricsStudioConfig(cfg: LyricsStudioConfig, hasCustomFont = false): void {
    this.spatialLyrics.setConfig(cfg, hasCustomFont);
  }

  public setLyricTimingOffset(offsetSec: number): void {
    this.spatialLyrics.setTimingOffset(offsetSec);
  }

  public getResolvedLyricColorsHex(): { primary: string; highlight: string; glow: string } {
    return this.spatialLyrics.getResolvedColorsHex();
  }

  public setLyricsData(lines: LyricLine[]): void {
    this.spatialLyrics.setLyrics(lines);
  }

  public setCustomBackground(bg: CustomWindowBackground | null): void {
    this.shelfBuilder.setCustomBackground(bg);
    if (bg?.tintHex) {
      this.customTintHex = bg.tintHex;
      if (this.ambiance === 'custom') {
        this.roomMood.rimColor = bg.tintHex;
        this.applySceneAtmosphere(1.0);
      }
    }
  }

  public setCustomRainOverlay(enabled: boolean): void {
    this.shelfBuilder.setCustomRainOverlay(enabled);
  }

  public setCustomTint(tintHex: string): void {
    this.customTintHex = tintHex || '#d4a373';
    this.shelfBuilder.setCustomTint(tintHex);
    if (this.ambiance === 'custom') {
      this.roomMood.rimColor = this.customTintHex;
      this.applySceneAtmosphere(1.0);
    }
  }

  public setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled;
  }

  public setDustCoverOpen(open: boolean): void {
    this.turntable.setDustCoverOpen(open);
  }

  public captureSnapshotDataUrl(): string {
    if (this.bloomEnabled && this.qualityMode === 'ultra') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  private computeWantVinylStage(): boolean {
    return (
      (this.isPlaying || this.isLoadingAudio) &&
      this.cinemaStageEnabled &&
      !this.selectedId &&
      this.layoutMode !== 'front-gallery' &&
      Boolean(this.playingAlbum)
    );
  }

  private syncStageCameraTransition(): void {
    const wantStage = this.computeWantVinylStage();
    if (wantStage === this.lastStageActive) return;
    this.lastStageActive = wantStage;

    if (wantStage) {
      this.flyToPreset('playing-stage');
    } else if (!this.selectedId) {
      this.flyToPreset(
        this.layoutMode === 'turntable-stage'
          ? 'turntable'
          : this.layoutMode === 'front-gallery'
            ? 'gallery'
            : 'overview'
      );
    }
    this.refreshTargets();
  }

  private rebuildHitTargets(): void {
    this.hitTargetsCache = [this.turntable.hitMesh];
    if (this.easelModel.isActive() && this.stageBlend < 0.35) {
      this.hitTargetsCache.push(this.easelModel.hitMesh);
    }
    for (const [id, asm] of this.assemblies.entries()) {
      if (asm.root.visible) {
        this.hitTargetsCache.push(asm.hitMesh, asm.discMesh);
      } else if (id === this.selectedId) {
        this.hitTargetsCache.push(asm.hitMesh, asm.discMesh);
      }
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('dblclick', this.handleDoubleClick);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointerdown', this.handleFirstGestureUnlock, { once: true });
    window.addEventListener('keydown', this.handleFirstGestureUnlock, { once: true });
  }

  private handleFirstGestureUnlock = (): void => {
    this.shelfBuilder.resumeActiveVideo();
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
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
    easel?: boolean;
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
        const asm = this.assemblies.get(ud.albumId as string);
        if (!asm || !asm.root.visible) continue;
        return {
          albumId: ud.albumId as string,
          part: ud.part as string | undefined,
          clientX: e.clientX,
          clientY: e.clientY,
        };
      }
      if (ud.easelAction && this.easelModel.isActive() && this.easelModel.root.visible) {
        return { easel: true, clientX: e.clientX, clientY: e.clientY };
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
    const nextEasel = Boolean(picked?.easel);

    if (
      nextHoverId !== this.hoveredId ||
      nextTurntable !== this.hoveredTurntable ||
      nextEasel !== this.hoveredEasel
    ) {
      this.hoveredId = nextHoverId;
      this.hoveredTurntable = nextTurntable;
      this.hoveredEasel = nextEasel;
      this.easelModel.setHovered(nextEasel);
      this.renderer.domElement.style.cursor =
        nextHoverId || nextTurntable || nextEasel ? 'pointer' : 'grab';
      this.refreshTargets();
    }

    if (picked?.albumId) {
      const asm = this.assemblies.get(picked.albumId);
      this.callbacks.onHoverAlbum?.(asm?.album ?? null, { x: picked.clientX, y: picked.clientY });
    } else if (picked?.easel && this.playingAlbum) {
      this.callbacks.onHoverAlbum?.(this.playingAlbum, { x: picked.clientX, y: picked.clientY });
    } else {
      this.callbacks.onHoverAlbum?.(null, null);
    }
  };

  private handlePointerLeave = (): void => {
    if (this.hoveredId !== null || this.hoveredTurntable || this.hoveredEasel) {
      this.hoveredId = null;
      this.hoveredTurntable = false;
      this.hoveredEasel = false;
      this.easelModel.setHovered(false);
      this.refreshTargets();
    }
    this.callbacks.onHoverAlbum?.(null, null);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.pointerDownButton = e.button;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const picked = this.pickScene(e);

    // Clean Right-Click (drag < 6px): Return inspected album back to shelf WITHOUT interrupting playback!
    if (e.button === 2 && this.pointerDownButton === 2) {
      if (this.selectedId) {
        this.selectAlbum(null);
      }
      return;
    }

    if (e.button !== 0) return;

    if (picked?.turntable) {
      this.callbacks.onToggleTurntable?.();
      return;
    }

    if (picked?.easel) {
      this.callbacks.onInspectPlaying?.();
      return;
    }

    if (picked?.albumId) {
      if (picked.albumId === this.selectedId && picked.part === 'disc') {
        const nextPull = this.inspectVinylPull > 0.72 ? 0.28 : 0.96;
        this.setInspectVinylPull(nextPull);
        this.callbacks.onInspectPullChange?.(nextPull);
        return;
      }
      this.selectAlbum(picked.albumId);
    } else if (this.selectedId) {
      this.selectAlbum(null);
    }
  };

  private handleDoubleClick = (e: MouseEvent): void => {
    const picked = this.pickScene(e);
    if (!picked?.albumId) return;
    const asm = this.assemblies.get(picked.albumId);
    if (asm) {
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

  public setAlbums(albums: AlbumRecord[], pageDirection: -1 | 0 | 1 = 0): void {
    const incomingIds = new Set(albums.map((a) => a.id));

    for (const [id, asm] of this.assemblies.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(asm.root);
        asm.dispose();
        this.assemblies.delete(id);
      }
    }

    this.orderedIds = [];
    const newlyCreated: VinylRecordAssembly[] = [];

    for (const album of albums) {
      this.orderedIds.push(album.id);
      const existing = this.assemblies.get(album.id);
      if (!existing) {
        const asm = new VinylRecordAssembly(album);
        this.scene.add(asm.root);
        this.assemblies.set(album.id, asm);
        newlyCreated.push(asm);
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
      } else {
        existing.album = album;
      }
    }

    if (this.selectedId && !incomingIds.has(this.selectedId)) {
      this.selectedId = null;
    }

    if (this.pendingSelectId && incomingIds.has(this.pendingSelectId)) {
      const targetId = this.pendingSelectId;
      this.pendingSelectId = null;
      this.selectedId = targetId;
      this.inspectFlipped = false;
      const targetAsm = this.assemblies.get(targetId);
      this.callbacks.onSelectAlbum?.(targetAsm?.album ?? null);
      this.lastStageActive = false;
      this.flyToPreset(this.layoutMode === 'turntable-stage' ? 'turntable' : 'inspect');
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
    } else if (newlyCreated.length > 0) {
      for (const asm of newlyCreated) {
        if (pageDirection !== 0) {
          asm.root.position.set(
            asm.targetPosition.x + pageDirection * 2.1,
            asm.targetPosition.y,
            asm.targetPosition.z + 0.28
          );
        } else {
          asm.root.position.set(
            asm.targetPosition.x,
            asm.targetPosition.y + 0.1,
            asm.targetPosition.z + 0.72
          );
        }
        asm.root.quaternion.setFromEuler(asm.targetRotation);
        asm.root.scale.setScalar(Math.max(0.75, asm.targetScale * 0.9));
      }
    }
  }

  public setTheme(theme: ShelfMaterialTheme): void {
    this.theme = theme;
    this.shelfBuilder.applyTheme(theme);
    this.turntable.applyTheme(theme);

    if (theme === 'birch-silver') {
      this.roomMood.fogColor = '#1d1a16';
    } else if (theme === 'obsidian-steel') {
      this.roomMood.fogColor = '#090a0d';
    } else {
      this.roomMood.fogColor = '#0e0c0a';
    }
    this.applySceneAtmosphere(1.0);
  }

  public setLayoutMode(mode: ShelfLayoutMode): void {
    this.layoutMode = mode;
    this.lastStageActive = this.computeWantVinylStage();
    this.refreshTargets();
    if (this.lastStageActive) {
      this.flyToPreset('playing-stage');
    } else {
      this.flyToPreset(
        mode === 'turntable-stage' ? 'turntable' : mode === 'front-gallery' ? 'gallery' : 'overview'
      );
    }
  }

  public setSearchMatches(matchedIds: string[] | null): void {
    this.searchMatchedIds = matchedIds ? new Set(matchedIds) : null;
    this.refreshTargets();
  }

  public selectAlbum(id: string | null): void {
    if (id && !this.assemblies.has(id)) {
      this.pendingSelectId = id;
      return;
    }
    this.pendingSelectId = null;
    this.selectedId = id;
    this.inspectFlipped = false;

    const asm = id ? this.assemblies.get(id) : null;
    if (asm) asm.root.visible = true;
    this.callbacks.onSelectAlbum?.(asm?.album ?? null);

    if (id) {
      // Picking any album on the shelf pulls camera back down to focus on shelf/inspect (music continues!)
      this.lastStageActive = false;
      this.refreshTargets();
      if (this.layoutMode === 'turntable-stage') {
        this.flyToPreset('turntable');
      } else {
        this.flyToPreset('inspect');
      }
    } else {
      // Putting album back: if music is playing & stage enabled, smoothly lift back into Hero Vinyl Stage!
      const wantStage = this.computeWantVinylStage();
      this.lastStageActive = wantStage;
      this.refreshTargets();
      if (wantStage) {
        this.flyToPreset('playing-stage');
      } else {
        this.flyToPreset(this.layoutMode === 'front-gallery' ? 'gallery' : 'overview');
      }
    }
  }

  public dockPlayingToEasel(album: AlbumRecord): void {
    let flyFrom: { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number } | undefined;

    if (this.selectedId) {
      const selAsm = this.assemblies.get(this.selectedId);
      if (selAsm && this.selectedId === album.id) {
        flyFrom = {
          position: selAsm.root.position.clone(),
          quaternion: selAsm.root.quaternion.clone(),
          scale: selAsm.root.scale.x,
        };
      }
      this.selectedId = null;
      this.pendingSelectId = null;
      this.inspectFlipped = false;
      this.callbacks.onSelectAlbum?.(null);
    } else {
      const shelfAsm = this.assemblies.get(album.id);
      if (shelfAsm && shelfAsm.root.visible) {
        flyFrom = {
          position: shelfAsm.root.position.clone(),
          quaternion: shelfAsm.root.quaternion.clone(),
          scale: shelfAsm.root.scale.x,
        };
      }
    }

    this.playingAlbum = album;
    this.playingId = album.id;
    this.easelModel.showForAlbum(album, flyFrom);
    this.rebuildHitTargets();

    const wantStage = this.cinemaStageEnabled && this.layoutMode !== 'front-gallery';
    this.lastStageActive = wantStage;
    this.refreshTargets();
    this.flyToPreset(
      wantStage
        ? 'playing-stage'
        : this.layoutMode === 'turntable-stage'
          ? 'turntable'
          : this.layoutMode === 'front-gallery'
            ? 'gallery'
            : 'overview'
    );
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

  public setPlaybackState(
    album: AlbumRecord | null,
    track: TrackItem | null,
    isPlaying: boolean,
    progress: number,
    currentTime = 0,
    duration = 30,
    isLoading = false
  ): void {
    this.playingAlbum = album;
    this.playingTrack = track;
    this.playingId = album?.id ?? null;
    this.isPlaying = isPlaying;
    this.isLoadingAudio = isLoading;
    this.trackProgress = progress;
    this.currentTimeSec = currentTime;
    this.durationSec = duration;

    this.syncStageCameraTransition();

    if (!album) {
      if (this.activePlaybackVisualKey !== null) {
        this.activePlaybackVisualKey = null;
        this.activePlaybackCoverUrl = '';
        this.playbackTexSeq++;
        this.turntable.mountDisc(null, null);
        this.easelModel.showForAlbum(null);
        this.rebuildHitTargets();
      }
      return;
    }

    const activeCover = getActiveTrackCoverUrl(album, track);
    const trackTitle = track?.title || album.title;
    const trackArtist = track?.artist || album.artist;
    const visualKey = `${album.id}|${activeCover}|${trackTitle}|${album.vinylFinish}`;

    if (visualKey !== this.activePlaybackVisualKey) {
      this.activePlaybackVisualKey = visualKey;
      this.activePlaybackCoverUrl = activeCover;
      const reqSeq = ++this.playbackTexSeq;

      const wasEaselActive = this.easelModel.isActive();
      this.easelModel.showForAlbum(album);
      if (!wasEaselActive) this.rebuildHitTargets();

      const shelfAsm = this.assemblies.get(album.id);
      this.turntable.mountDisc(album, shelfAsm?.getLabelTexture() ?? null);

      void buildNowPlayingTrackTextures(activeCover, trackTitle, trackArtist, album).then((bundle) => {
        if (this.disposed || reqSeq !== this.playbackTexSeq) return;
        this.easelModel.applyTextures(bundle.frontTexture, bundle.labelTexture, bundle.palette.primary);
        this.turntable.mountDisc(album, bundle.labelTexture);
        this.heroBackdrop.applyTrackVisuals(bundle.frontTexture, bundle.labelTexture, bundle.palette, album);
        this.spatialLyrics.setPalette(bundle.palette);
      });
    }
  }

  public flyToPreset(
    preset: 'overview' | 'playing-stage' | 'turntable' | 'gallery' | 'inspect' | 'lower-shelf'
  ): void {
    this.cameraAnimating = true;
    switch (preset) {
      case 'playing-stage':
        // Elevated & pulled-back IMAX vista: monumental centered spinning vinyl + large MineRadio 3D floating lyrics above full clickable credenza!
        this.camTargetPos.set(0.0, 4.65, 11.45);
        this.camTargetLook.set(0.0, 3.68, -0.35);
        break;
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
        this.camTargetPos.set(0.0, 2.86, 8.38);
        this.camTargetLook.set(0, 2.22, -0.1);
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
        asm.root.visible = true;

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

    const heroLimit = SHELF_METRICS.displayRailSlots.length; // 3
    const stageHidesTopLedge = this.lastStageActive;

    this.orderedIds.forEach((id, idx) => {
      const asm = this.assemblies.get(id);
      if (!asm) return;

      const isSelected = id === this.selectedId;
      const isHovered = id === this.hoveredId;
      const isMatched = !this.searchMatchedIds || this.searchMatchedIds.has(id);

      if (isSelected) {
        asm.root.visible = true;
        if (this.layoutMode === 'turntable-stage') {
          asm.targetPosition.set(-0.28, 3.04, 0.56);
          asm.targetRotation.set(-0.08, this.inspectFlipped ? Math.PI : -0.14, 0);
          asm.targetScale = 0.95;
        } else {
          asm.targetPosition.set(-0.84, 2.18, 2.34);
          asm.targetRotation.set(-0.04, this.inspectFlipped ? Math.PI : 0, 0);
          asm.targetScale = 1.05;
        }
        asm.targetPullOut = this.inspectVinylPull;
        asm.targetHover = 0;
        asm.targetDim = 0;
        asm.targetHighlight = 0;
        return;
      }

      // Top Wall Hero Ledge (slots 0, 1, 2): smoothly recedes cleanly behind velvet curtain during Playing Vinyl Stage
      if (idx < heroLimit) {
        const slotPos = SHELF_METRICS.displayRailSlots[idx];
        if (stageHidesTopLedge) {
          asm.targetPosition.set(slotPos.x, slotPos.y + 0.4, slotPos.z - 2.8);
          asm.targetRotation.set(-0.08, 0, 0);
          asm.targetScale = 0.01;
          asm.targetPullOut = 0;
          asm.targetHover = 0;
          asm.targetDim = 1;
          asm.targetHighlight = 0;
          return;
        }
        asm.root.visible = true;
        _offsetVec.set(0, isHovered ? 0.06 : 0, isHovered ? 0.22 : 0);
        asm.targetPosition.copy(slotPos).add(_offsetVec);
        asm.targetRotation.set(-0.08, isHovered ? -0.06 : 0, 0);
        asm.targetScale = isHovered ? 1.08 : 1.02;
        asm.targetPullOut = isHovered ? 0.34 : 0;
        asm.targetHover = isHovered ? 1 : 0;
        asm.targetDim = isMatched ? 0 : 1;
        asm.targetHighlight = this.searchMatchedIds && isMatched ? 1 : 0;
        return;
      }

      // Credenza 6 Bays (slots 3..14): ALWAYS 100% crisp, fixed-slot, & clickable even during Playing Vinyl Stage!
      asm.root.visible = true;
      const rackPos = idx - heroLimit;
      const bayIdx = Math.min(CREDENZA_BAYS.length - 1, Math.floor(rackPos / 2));
      const posInBay = rackPos % 2;
      const bay = CREDENZA_BAYS[bayIdx];

      const bayFirstIdx = heroLimit + bayIdx * 2;
      const bayCount = Math.min(2, Math.max(1, total - bayFirstIdx));
      const siblingIdx = posInBay === 0 ? bayFirstIdx + 1 : bayFirstIdx;
      const siblingId = siblingIdx < total ? this.orderedIds[siblingIdx] : null;
      const siblingHovered = Boolean(siblingId && siblingId === this.hoveredId);

      let x = bay.centerX;
      let y = bay.y;
      let z = 0.22;
      let rotX = -0.08;
      let rotY = 0;
      let scale = 0.87;

      if (bayCount === 1) {
        x = bay.centerX;
        z = 0.26;
        rotY = 0;
        scale = 0.89;
      } else {
        const side = posInBay === 0 ? -1 : 1;
        const hoverPush = siblingHovered && !isHovered ? side * 0.08 : 0;
        x = bay.centerX + side * 0.42 + hoverPush;
        z = posInBay === 0 ? 0.1 : 0.28;
        rotY = posInBay === 0 ? -0.09 : 0.08;
        scale = 0.86;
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
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min((now - this.lastTime) / 1000, 0.065);
      this.lastTime = now;

      if (this.cameraAnimating) {
        const ck = 1 - Math.exp(-6.2 * dt);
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

      const audioEnergy = this.isPlaying && this.energyProvider ? this.energyProvider() : 0;

      // Smooth Cinema Playing Vinyl Stage blend (0 = Cozy Window Room, 1 = Elevated Hero Vinyl + 3D Dreamworld / Obsidian Stage)
      const targetStage = this.computeWantVinylStage() ? 1 : 0;
      const prevBlend = this.stageBlend;
      this.stageBlend += (targetStage - this.stageBlend) * (1 - Math.exp(-5.0 * dt));
      if (Math.abs(this.stageBlend - targetStage) < 0.002) this.stageBlend = targetStage;

      const isDreamworld = this.stageEnvironmentMode === 'dreamworld';
      const blendMoved = Math.abs(this.stageBlend - prevBlend) > 0.0004;
      if (blendMoved) {
        this.atmosSettleSec = 0.9;
      }
      if (blendMoved || this.stageBlend > 0) {
        this.shelfBuilder.setStageBlend(this.stageBlend, isDreamworld);
      }
      if (this.stageBlend === 0 && prevBlend > 0) {
        this.shelfBuilder.setStageBlend(0, isDreamworld);
        this.applySceneAtmosphere(1.0);
        this.atmosSettleSec = 0;
      } else if (this.stageBlend > 0 || this.atmosSettleSec > 0) {
        this.atmosSettleSec = Math.max(0, this.atmosSettleSec - dt);
        const atmosLerp = this.atmosSettleSec <= 0 && this.stageBlend === 0 ? 1.0 : 1 - Math.exp(-6.5 * dt);
        this.applySceneAtmosphere(atmosLerp);
      }

      const qualityScale = this.qualityMode === 'ultra' ? 1.0 : 0.52;
      this.dreamworlds.update(
        dt,
        isDreamworld ? this.stageBlend : 0,
        audioEnergy,
        qualityScale,
        this.ambiance === 'custom' ? this.shelfBuilder.getCustomMediaFeed() : null
      );

      this.turntable.update(dt, this.isPlaying, this.trackProgress);
      this.easelModel.update(dt, this.stageBlend > 0.32);
      this.heroBackdrop.update(dt, this.stageBlend, this.isPlaying, this.trackProgress, audioEnergy);
      this.spatialLyrics.update(
        dt,
        this.camera,
        this.currentTimeSec,
        this.durationSec,
        this.isPlaying,
        this.stageBlend,
        Boolean(this.selectedId),
        audioEnergy,
        this.playingTrack?.title || this.playingAlbum?.title,
        this.playingTrack?.artist || this.playingAlbum?.artist
      );
      this.shelfBuilder.setAudioEnergy(audioEnergy, dt);

      for (const [id, asm] of this.assemblies.entries()) {
        const spin = id === this.selectedId && this.inspectSpinning ? 2.4 : 0;
        asm.update(dt, 12.5, spin);
        if (asm.targetScale < 0.05 && asm.root.scale.x < 0.07) {
          asm.root.visible = false;
        } else if (asm.targetScale > 0.1 && !asm.root.visible) {
          asm.root.visible = true;
        }
      }

      if (this.bloomEnabled && this.qualityMode === 'ultra') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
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
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointerdown', this.handleFirstGestureUnlock);
    window.removeEventListener('keydown', this.handleFirstGestureUnlock);

    for (const asm of this.assemblies.values()) {
      asm.dispose();
    }
    this.assemblies.clear();
    this.easelModel.dispose();
    this.heroBackdrop.dispose();
    this.dreamworlds.dispose();
    this.spatialLyrics.dispose();
    this.hitTargetsCache = [];
    this.controls.dispose();
    this.composer.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
