import * as THREE from 'three';
import type { AlbumRecord, VinylFinish } from '../types/album';
import { getCardboardPaperMaps } from './ProceduralTextures';
import { createVinylDiscMaterial } from './VinylRecordModel';
import { SHELF_METRICS } from './ShelfBuilder';

const _targetQuat = new THREE.Quaternion();

/**
 * Standalone 3D "Now Playing" Jacket resting on the Brass Easel Stand beside the Turntable.
 * Decoupled from shelf record slots so:
 * 1) Shelf records NEVER shift or jump slots when you play or inspect music!
 * 2) Playing a track inside a playlist dynamically showcases THAT SONG'S real album artwork
 *    on the easel stand while the playlist sleeve stays untouched in its home shelf slot!
 * 3) Supports smooth flight-in directly from the foreground inspector pose onto the easel stand.
 */
export class NowPlayingEaselModel {
  public readonly root = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private frontMat: THREE.MeshPhysicalMaterial;
  private backMat: THREE.MeshStandardMaterial;
  private edgeMat: THREE.MeshStandardMaterial;
  private discMat: THREE.MeshPhysicalMaterial;
  private discMesh: THREE.Mesh;
  private labelMat: THREE.MeshStandardMaterial;
  private discGroup = new THREE.Group();

  private currentFinish: VinylFinish = 'black-180g';
  private active = false;
  private hovered = false;
  private pulseOffset = 0;

  private targetPos = SHELF_METRICS.easelPos.clone();
  private targetRot = new THREE.Euler(-0.14, 0, 0);
  private targetScale = 0.94;

  constructor() {
    this.root.name = 'now-playing-easel-jacket';
    this.root.visible = false;
    this.root.position.copy(SHELF_METRICS.easelPos);
    this.root.rotation.copy(this.targetRot);
    this.root.scale.setScalar(0.01);

    const paperMaps = getCardboardPaperMaps();

    this.frontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#231f1d'),
      roughness: 0.78,
      metalness: 0.01,
      clearcoat: 0,
      envMapIntensity: 0.14,
      roughnessMap: paperMaps.roughnessMap,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0014,
    });

    this.backMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#181513'),
      roughness: 0.82,
      metalness: 0.02,
      bumpMap: paperMaps.bumpMap,
      bumpScale: 0.0014,
    });

    this.edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d2c5b0'),
      roughness: 0.88,
      metalness: 0.01,
    });

    const panelGeo = new THREE.BoxGeometry(0.996, 1.0, 0.0042);
    const frontPanel = new THREE.Mesh(panelGeo, this.frontMat);
    frontPanel.position.z = 0.0115;
    frontPanel.castShadow = true;
    frontPanel.receiveShadow = true;
    this.root.add(frontPanel);

    const backPanel = new THREE.Mesh(panelGeo, this.backMat);
    backPanel.position.z = -0.0115;
    backPanel.castShadow = true;
    backPanel.receiveShadow = true;
    this.root.add(backPanel);

    const spineMesh = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 1.0, 0.0268), this.backMat);
    spineMesh.position.x = -0.498;
    spineMesh.castShadow = true;
    this.root.add(spineMesh);

    const lipGeo = new THREE.BoxGeometry(0.988, 0.0045, 0.0184);
    const topLip = new THREE.Mesh(lipGeo, this.edgeMat);
    topLip.position.y = 0.4978;
    const botLip = new THREE.Mesh(lipGeo, this.edgeMat);
    botLip.position.y = -0.4978;
    this.root.add(topLip, botLip);

    // Subtle peeking vinyl disc on the right edge of the sleeve
    this.discMat = createVinylDiscMaterial(this.currentFinish);
    this.discMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.007, 64), this.discMat);
    this.discMesh.rotation.x = Math.PI / 2;
    this.discMesh.castShadow = true;

    this.labelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e09f3e'),
      roughness: 0.72,
      metalness: 0.02,
    });
    const labelRing = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.155, 64), this.labelMat);
    labelRing.position.z = 0.0042;
    this.discGroup.add(this.discMesh, labelRing);
    this.discGroup.position.set(0.11, 0, 0);
    this.root.add(this.discGroup);

    this.hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 1.04, 0.05),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.userData.easelAction = 'inspect-playing';
    this.root.add(this.hitMesh);
  }

  public setHovered(hovered: boolean): void {
    this.hovered = hovered;
  }

  public isActive(): boolean {
    return this.active;
  }

  public showForAlbum(
    album: AlbumRecord | null,
    flyFrom?: { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number }
  ): void {
    if (!album) {
      this.active = false;
      this.hovered = false;
      return;
    }

    const wasHidden = !this.active;
    this.active = true;
    this.root.visible = true;

    if (album.vinylFinish !== this.currentFinish) {
      this.currentFinish = album.vinylFinish;
      const oldMat = this.discMat;
      this.discMat = createVinylDiscMaterial(album.vinylFinish);
      this.discMesh.material = this.discMat;
      oldMat.dispose();
    }

    if (flyFrom) {
      this.root.position.copy(flyFrom.position);
      this.root.quaternion.copy(flyFrom.quaternion);
      this.root.scale.setScalar(flyFrom.scale);
    } else if (wasHidden) {
      this.root.position.set(SHELF_METRICS.easelPos.x, SHELF_METRICS.easelPos.y + 0.18, SHELF_METRICS.easelPos.z + 0.35);
      this.root.rotation.set(-0.08, 0, 0);
      this.root.scale.setScalar(0.86);
    }
  }

  public applyTextures(frontTexture: THREE.Texture, labelTexture: THREE.Texture, accentColor?: string): void {
    const changed = this.frontMat.map !== frontTexture;
    this.frontMat.map = frontTexture;
    this.frontMat.color.set('#ffffff');
    this.frontMat.needsUpdate = true;

    this.labelMat.map = labelTexture;
    this.labelMat.color.set('#ffffff');
    this.labelMat.needsUpdate = true;

    if (accentColor) {
      this.backMat.color.set(accentColor).multiplyScalar(0.32);
    }

    if (changed && this.active) {
      // Gentle physical lift pulse when switching to a new track's real cover inside a playlist
      this.pulseOffset = 0.065;
    }
  }

  public update(dt: number, suppressedByHeroStage = false): void {
    const k = 1 - Math.exp(-11.5 * dt);
    this.pulseOffset *= Math.exp(-9.0 * dt);

    if (!this.active || suppressedByHeroStage) {
      const s = THREE.MathUtils.lerp(this.root.scale.x, 0.01, k);
      this.root.scale.setScalar(s);
      if (s < 0.03) {
        this.root.visible = false;
      }
      return;
    }

    this.root.visible = true;
    this.targetPos.copy(SHELF_METRICS.easelPos);
    this.targetPos.y += this.pulseOffset + (this.hovered ? 0.035 : 0);
    this.targetPos.z += this.hovered ? 0.09 : 0;

    this.targetRot.set(this.hovered ? -0.09 : -0.14, 0, 0);
    this.targetScale = this.hovered ? 0.98 : 0.94;

    this.root.position.lerp(this.targetPos, k);
    _targetQuat.setFromEuler(this.targetRot);
    this.root.quaternion.slerp(_targetQuat, k);
    this.root.scale.setScalar(THREE.MathUtils.lerp(this.root.scale.x, this.targetScale, k));

    const targetDiscX = this.hovered ? 0.2 : 0.12;
    this.discGroup.position.x = THREE.MathUtils.lerp(this.discGroup.position.x, targetDiscX, k);
  }

  public dispose(): void {
    this.frontMat.dispose();
    this.backMat.dispose();
    this.edgeMat.dispose();
    this.discMat.dispose();
    this.labelMat.dispose();
    this.hitMesh.geometry.dispose();
    (this.hitMesh.material as THREE.Material).dispose();
  }
}
