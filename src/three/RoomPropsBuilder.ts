import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * High-Detail Organic & Architectural Listening Room Props:
 *  1. Mid-Century Satin-Brass Arc Floor Lamp with marble plinth & warm dome diffuser
 *  2. Sculpted Indoor Botanical Plant (Matte stoneware planter, walnut tripod stand, veined dark emerald leaves swaying gently)
 *  3. Floor Collector Wooden Vinyl Crate with authentic procedural mid-century jazz/rock vinyl sleeve artwork
 *  4. Real-Time Glowing Nixie Tube Clock displaying actual local time (HH:MM) with dark obsidian cathode backing
 *  5. Artisan Stoneware Pour-Over Coffee Mug on walnut coaster with animated rising steam wisps
 */
export class RoomPropsBuilder {
  public readonly root = new THREE.Group();

  private plantFoliageGroup = new THREE.Group();
  private lampLight: THREE.PointLight | null = null;
  private lampBulbMat: THREE.MeshStandardMaterial | null = null;
  private nixieCanvas: HTMLCanvasElement;
  private nixieCtx: CanvasRenderingContext2D;
  private nixieTexture: THREE.CanvasTexture;
  private lastClockStr = '';
  private steamPoints: THREE.Points | null = null;
  private steamSeeds: Float32Array | null = null;

  constructor(
    woodMat: THREE.Material,
    brassMat: THREE.Material,
    darkSteelMat: THREE.Material,
    credenzaTopY: number
  ) {
    this.root.name = 'luxury-room-props';

    this.nixieCanvas = document.createElement('canvas');
    this.nixieCanvas.width = 512;
    this.nixieCanvas.height = 160;
    this.nixieCtx = this.nixieCanvas.getContext('2d')!;
    this.nixieTexture = new THREE.CanvasTexture(this.nixieCanvas);
    this.nixieTexture.colorSpace = THREE.SRGBColorSpace;
    this.refreshClockTexture();

    this.buildArcFloorLamp(-4.38, 0.016, -0.35, brassMat);
    this.buildIndoorPlant(4.36, 0.016, -0.26, woodMat);
    this.buildFloorVinylCrate(-4.02, 0.016, 0.78, woodMat, brassMat);
    this.buildNixieClock(1.52, credenzaTopY, 0.28, woodMat, brassMat, darkSteelMat);
    this.buildCoffeeMug(-1.02, credenzaTopY, 0.44, woodMat);
  }

  private createLeafTexture(baseHex: string, veinHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(1, '#316236');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Central midrib & organic lateral veins
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(128, 256);
    ctx.lineTo(128, 12);
    ctx.stroke();

    ctx.lineWidth = 2;
    for (let i = 1; i <= 7; i++) {
      const y = 236 - i * 30;
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(175, y - 10, 232, y - 34);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(81, y - 10, 24, y - 34);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createVintageSleeveTexture(
    bg: string,
    accent: string,
    title: string,
    subtitle: string,
    variant: number
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle vintage cardboard paper grain
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 180; i++) {
      ctx.fillRect((i * 73) % 256, (i * 131) % 256, 3, 2);
    }

    // Classic Blue Note / Impulse mid-century geometric graphic art
    ctx.fillStyle = accent;
    if (variant % 3 === 0) {
      ctx.beginPath();
      ctx.arc(128, 152, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(128, 152, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(248,236,216,0.22)';
      ctx.fillRect(24, 96, 208, 4);
    } else if (variant % 3 === 1) {
      ctx.fillRect(24, 96, 208, 128);
      ctx.fillStyle = bg;
      ctx.fillRect(48, 120, 68, 84);
      ctx.fillStyle = '#e7d8c2';
      ctx.fillRect(132, 120, 76, 84);
    } else {
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = k % 2 === 0 ? accent : 'rgba(244,230,206,0.25)';
        ctx.fillRect(24 + k * 42, 102, 32, 122);
      }
    }

    ctx.fillStyle = '#f2e8d8';
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText(title, 22, 46);
    ctx.fillStyle = 'rgba(242,232,216,0.72)';
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.fillText(subtitle, 22, 72);

    // Classic subtle border edge wear
    ctx.strokeStyle = 'rgba(255,244,225,0.16)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildArcFloorLamp(x: number, y: number, z: number, brassMat: THREE.Material): void {
    const lamp = new THREE.Group();
    lamp.name = 'arc-floor-lamp';
    lamp.position.set(x, y, z);
    lamp.rotation.y = 0.45;

    const marbleMat = new THREE.MeshStandardMaterial({
      color: '#221f1e',
      roughness: 0.28,
      metalness: 0.08,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.34, 32), marbleMat);
    base.position.y = 0.17;
    base.castShadow = true;
    base.receiveShadow = true;
    lamp.add(base);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.045, 24), brassMat);
    collar.position.y = 0.36;
    lamp.add(collar);

    const arcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.36, 0),
      new THREE.Vector3(0, 1.85, 0),
      new THREE.Vector3(0.08, 3.05, 0.05),
      new THREE.Vector3(0.55, 3.55, 0.25),
      new THREE.Vector3(1.1, 3.42, 0.42),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 44, 0.02, 14, false), brassMat);
    stem.castShadow = true;
    lamp.add(stem);

    // Sculpted Mid-Century Satin-Bronze Dome Shade (never blows out to white!) + Warm Inner Glow
    const shadeGroup = new THREE.Group();
    shadeGroup.position.set(1.1, 3.36, 0.42);
    shadeGroup.rotation.z = -0.14;

    const shadePts = [
      new THREE.Vector2(0.045, 0.16),
      new THREE.Vector2(0.14, 0.12),
      new THREE.Vector2(0.26, 0.02),
      new THREE.Vector2(0.32, -0.14),
    ];
    const shadeGeo = new THREE.LatheGeometry(shadePts, 36);
    const outerShadeMat = new THREE.MeshStandardMaterial({
      color: '#8f6c42',
      roughness: 0.34,
      metalness: 0.72,
      side: THREE.FrontSide,
    });
    const innerShadeMat = new THREE.MeshStandardMaterial({
      color: '#ffdfaa',
      emissive: '#ff9c3a',
      emissiveIntensity: 0.95,
      roughness: 0.85,
      side: THREE.BackSide,
    });
    const shadeOuter = new THREE.Mesh(shadeGeo, outerShadeMat);
    shadeOuter.castShadow = true;
    const shadeInner = new THREE.Mesh(shadeGeo, innerShadeMat);
    shadeGroup.add(shadeOuter, shadeInner);

    const shadeRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.009, 10, 40), brassMat);
    shadeRim.rotation.x = Math.PI / 2;
    shadeRim.position.y = -0.14;
    shadeGroup.add(shadeRim);

    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d8',
      emissive: '#ffb652',
      emissiveIntensity: 2.3,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 16), this.lampBulbMat);
    bulb.position.y = -0.02;
    shadeGroup.add(bulb);

    this.lampLight = new THREE.PointLight('#ffb058', 1.45, 7.0, 1.4);
    this.lampLight.position.set(0, -0.18, 0);
    shadeGroup.add(this.lampLight);

    lamp.add(shadeGroup);
    this.root.add(lamp);
  }

  private buildIndoorPlant(x: number, y: number, z: number, woodMat: THREE.Material): void {
    const plant = new THREE.Group();
    plant.name = 'monstera-indoor-plant';
    plant.position.set(x, y, z);

    const legGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.62, 14);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(Math.cos(a) * 0.22, 0.31, Math.sin(a) * 0.22);
      leg.castShadow = true;
      plant.add(leg);
    }
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.028, 0.032), woodMat);
    cross1.position.y = 0.24;
    const cross2 = cross1.clone();
    cross2.rotation.y = Math.PI / 2;
    plant.add(cross1, cross2);

    // Warm matte stoneware ceramic planter (balanced value, zero white blowout)
    const potPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.18, 0.0),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.24, 0.38),
      new THREE.Vector2(0.22, 0.42),
    ];
    const potMat = new THREE.MeshStandardMaterial({
      color: '#b0a28f',
      roughness: 0.78,
      metalness: 0.02,
    });
    const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 32), potMat);
    pot.position.y = 0.25;
    pot.castShadow = true;
    pot.receiveShadow = true;
    plant.add(pot);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.215, 0.02, 24),
      new THREE.MeshStandardMaterial({ color: '#18120e', roughness: 0.98 })
    );
    soil.position.y = 0.63;
    plant.add(soil);

    // Sculpted botanical leaf with natural midrib curvature & organic veined texture
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.bezierCurveTo(0.14, 0.06, 0.21, 0.24, 0.14, 0.46);
    leafShape.bezierCurveTo(0.08, 0.56, 0.03, 0.63, 0, 0.68);
    leafShape.bezierCurveTo(-0.03, 0.63, -0.08, 0.56, -0.14, 0.46);
    leafShape.bezierCurveTo(-0.21, 0.24, -0.14, 0.06, 0, 0);

    const leafGeo = new THREE.ShapeGeometry(leafShape, 14);
    const lPos = leafGeo.attributes.position;
    const lUv = leafGeo.attributes.uv;
    for (let i = 0; i < lPos.count; i++) {
      const ly = lPos.getY(i);
      const lx = lPos.getX(i);
      const bend = -Math.pow(ly / 0.68, 1.75) * 0.16 + Math.abs(lx) * 0.18;
      lPos.setZ(i, bend);
      lUv.setXY(i, (lx + 0.21) / 0.42, ly / 0.68);
    }
    leafGeo.computeVertexNormals();

    const leafTexA = this.createLeafTexture('#173b1d', '#2b5f31');
    const leafTexB = this.createLeafTexture('#1f4b25', '#36703c');
    const stemMat = new THREE.MeshStandardMaterial({ color: '#1d3c20', roughness: 0.72 });
    const leafMatA = new THREE.MeshStandardMaterial({
      map: leafTexA,
      roughness: 0.36,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const leafMatB = new THREE.MeshStandardMaterial({
      map: leafTexB,
      roughness: 0.32,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    this.plantFoliageGroup.position.set(0, 0.64, 0);
    const frondCount = 13;
    for (let i = 0; i < frondCount; i++) {
      const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.24;
      const height = 0.62 + (i % 4) * 0.23;
      const spread = 0.24 + (i % 3) * 0.16;

      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(angle) * spread * 0.45, height * 0.58, Math.sin(angle) * spread * 0.45),
        new THREE.Vector3(Math.cos(angle) * spread, height, Math.sin(angle) * spread),
      ]);
      const stem = new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.008, 8, false), stemMat);
      stem.castShadow = true;
      this.plantFoliageGroup.add(stem);

      const tip = c.getPoint(1);
      const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMatA : leafMatB);
      leaf.position.copy(tip);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = -angle + Math.PI / 2;
      leaf.rotation.x = 0.56 + (i % 3) * 0.16;
      leaf.scale.setScalar(0.64 + (i % 4) * 0.13);
      leaf.castShadow = true;
      this.plantFoliageGroup.add(leaf);
    }

    plant.add(this.plantFoliageGroup);
    this.root.add(plant);
  }

  private buildFloorVinylCrate(
    x: number,
    y: number,
    z: number,
    woodMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    const crate = new THREE.Group();
    crate.name = 'floor-vinyl-crate';
    crate.position.set(x, y, z);
    crate.rotation.y = 0.42;

    const cw = 0.96;
    const ch = 0.54;
    const cd = 0.64;

    const bottom = new THREE.Mesh(new RoundedBoxGeometry(cw, 0.028, cd, 2, 0.005), woodMat);
    bottom.position.y = 0.014;
    bottom.castShadow = true;
    bottom.receiveShadow = true;
    crate.add(bottom);

    const postGeo = new RoundedBoxGeometry(0.036, ch, 0.036, 2, 0.005);
    for (const px of [-cw / 2 + 0.02, cw / 2 - 0.02]) {
      for (const pz of [-cd / 2 + 0.02, cd / 2 - 0.02]) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(px, ch / 2, pz);
        post.castShadow = true;
        crate.add(post);
      }
    }

    const fbSlatGeo = new RoundedBoxGeometry(cw, 0.09, 0.02, 2, 0.004);
    const lrSlatGeo = new RoundedBoxGeometry(0.02, 0.09, cd, 2, 0.004);
    for (const sy of [0.11, 0.27, 0.44]) {
      for (const sz of [-cd / 2 + 0.012, cd / 2 - 0.012]) {
        const s = new THREE.Mesh(fbSlatGeo, woodMat);
        s.position.set(0, sy, sz);
        s.castShadow = true;
        crate.add(s);
      }
      for (const sx of [-cw / 2 + 0.012, cw / 2 - 0.012]) {
        const s = new THREE.Mesh(lrSlatGeo, woodMat);
        s.position.set(sx, sy, 0);
        s.castShadow = true;
        crate.add(s);
      }
    }

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.008), brassMat);
    badge.position.set(0, 0.44, cd / 2 + 0.004);
    crate.add(badge);

    // 7 authentic mid-century vintage collector sleeves peeking out of the floor crate
    const vintageCovers: Array<[string, string, string, string]> = [
      ['#242c38', '#c6893c', 'BLUE TRAIN', 'STEREO LP · 1958'],
      ['#3b241d', '#d45832', 'NIGHT LIGHTS', 'JAZZ QUARTET'],
      ['#1e332c', '#c8a354', 'TOKYO ECHOES', 'MIDNIGHT SESSIONS'],
      ['#2d2522', '#b84232', 'ANALOG SOUL', '180G PRESSING'],
      ['#212b40', '#548eb8', 'BLUE HORIZON', 'HI-FI ARCHIVE'],
      ['#332a1e', '#d69c3e', 'GOLDEN HOUR', 'COLLECTOR EDITION'],
      ['#1b232e', '#d97a38', 'AUTUMN IN NY', 'MONO · 33 RPM'],
    ];
    const sleeveGeo = new THREE.BoxGeometry(0.84, 0.84, 0.018);
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#d8ceb8', roughness: 0.86 });
    vintageCovers.forEach(([bg, acc, title, sub], idx) => {
      const coverTex = this.createVintageSleeveTexture(bg, acc, title, sub, idx);
      const faceMat = new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.72, metalness: 0.02 });
      const rec = new THREE.Mesh(sleeveGeo, [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat]);
      rec.position.set(idx % 2 === 0 ? -0.01 : 0.015, 0.45, -0.22 + idx * 0.072);
      rec.rotation.x = -0.14 - idx * 0.012;
      rec.rotation.z = (idx - 3) * 0.012;
      rec.castShadow = true;
      crate.add(rec);
    });

    this.root.add(crate);
  }

  private refreshClockTexture(): void {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const sep = now.getSeconds() % 2 === 0 ? ':' : ' ';
    const str = `${hh}${sep}${mm}`;
    if (str === this.lastClockStr) return;
    this.lastClockStr = str;

    const ctx = this.nixieCtx;
    ctx.fillStyle = '#090504';
    ctx.fillRect(0, 0, 512, 160);

    // Fine dark cathode grid mesh inside Nixie tube
    ctx.strokeStyle = 'rgba(110, 56, 26, 0.32)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x < 512; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 160);
      ctx.stroke();
    }

    // Crisp glowing neon-orange Nixie filaments
    ctx.font = '700 108px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff4d00';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff7b1a';
    ctx.fillText(str, 256, 86);
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText(str, 256, 86);
    ctx.shadowBlur = 0;

    this.nixieTexture.needsUpdate = true;
  }

  private buildNixieClock(
    x: number,
    y: number,
    z: number,
    woodMat: THREE.Material,
    brassMat: THREE.Material,
    darkSteelMat: THREE.Material
  ): void {
    const clock = new THREE.Group();
    clock.name = 'nixie-tube-clock';
    clock.position.set(x, y, z);
    clock.rotation.y = -0.22;

    const base = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.052, 0.15, 3, 0.008), woodMat);
    base.position.y = 0.026;
    base.castShadow = true;
    base.receiveShadow = true;
    clock.add(base);

    const brassTrim = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.008, 0.132, 2, 0.002), brassMat);
    brassTrim.position.y = 0.055;
    clock.add(brassTrim);

    // Dark obsidian smoked cathode backing inside each tube so digits stay razor-sharp against bright windows!
    const darkCoreMat = new THREE.MeshStandardMaterial({ color: '#0c0706', roughness: 0.75, metalness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#2a1c14',
      roughness: 0.08,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const sockGeo = new THREE.CylinderGeometry(0.036, 0.04, 0.016, 18);
    const tubeGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.115, 20);
    const coreGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.098, 16);
    for (const tx of [-0.155, -0.055, 0.055, 0.155]) {
      const s = new THREE.Mesh(sockGeo, darkSteelMat);
      s.position.set(tx, 0.064, 0);
      clock.add(s);
      const core = new THREE.Mesh(coreGeo, darkCoreMat);
      core.position.set(tx, 0.122, -0.004);
      clock.add(core);
      const g = new THREE.Mesh(tubeGeo, glassMat);
      g.position.set(tx, 0.126, 0);
      clock.add(g);
    }

    // Glowing Nixie readout plane with solid dark backdrop
    const displayMat = new THREE.MeshStandardMaterial({
      map: this.nixieTexture,
      emissive: new THREE.Color('#ff6a14'),
      emissiveMap: this.nixieTexture,
      emissiveIntensity: 1.55,
      roughness: 0.32,
    });
    const display = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.092), displayMat);
    display.position.set(0, 0.122, 0.024);
    clock.add(display);

    const nixieGlow = new THREE.PointLight('#ff6414', 0.26, 0.85, 2);
    nixieGlow.position.set(0, 0.14, 0.09);
    clock.add(nixieGlow);

    this.root.add(clock);
  }

  private buildCoffeeMug(x: number, y: number, z: number, woodMat: THREE.Material): void {
    const group = new THREE.Group();
    group.name = 'pour-over-coffee-mug';
    group.position.set(x, y, z);

    const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 0.012, 28), woodMat);
    coaster.position.y = 0.006;
    coaster.castShadow = true;
    group.add(coaster);

    // Warm artisan matte stoneware mug
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#c4b8a6',
      roughness: 0.62,
      metalness: 0.03,
    });
    const mugPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.062, 0.0),
      new THREE.Vector2(0.072, 0.045),
      new THREE.Vector2(0.068, 0.13),
      new THREE.Vector2(0.062, 0.132),
      new THREE.Vector2(0.06, 0.02),
      new THREE.Vector2(0.0, 0.02),
    ];
    const mug = new THREE.Mesh(new THREE.LatheGeometry(mugPts, 28), ceramicMat);
    mug.position.y = 0.012;
    mug.castShadow = true;
    group.add(mug);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0085, 10, 20, Math.PI * 1.15), ceramicMat);
    handle.position.set(0.068, 0.08, 0);
    handle.rotation.z = -Math.PI / 2;
    group.add(handle);

    const coffee = new THREE.Mesh(
      new THREE.CircleGeometry(0.061, 24),
      new THREE.MeshStandardMaterial({ color: '#1a0e07', roughness: 0.14, metalness: 0.08 })
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 0.125;
    group.add(coffee);

    // Animated rising translucent steam wisps
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 250, 242, 0.42)');
    g.addColorStop(1, 'rgba(255, 250, 242, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const steamTex = new THREE.CanvasTexture(c);

    const count = 14;
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i] = i / count;
      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0.15 + seeds[i] * 0.26;
      pos[i * 3 + 2] = 0;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.steamPoints = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        map: steamTex,
        size: 0.095,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    this.steamSeeds = seeds;
    group.add(this.steamPoints);

    this.root.add(group);
  }

  public setLampMood(intensity: number, colorHex = '#ffb058'): void {
    if (this.lampLight) {
      this.lampLight.intensity = intensity;
      this.lampLight.color.set(colorHex);
    }
    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = Math.max(0.8, intensity * 1.45);
    }
  }

  public update(dt: number, nowSec: number): void {
    this.refreshClockTexture();

    this.plantFoliageGroup.rotation.z = Math.sin(nowSec * 0.75) * 0.018;
    this.plantFoliageGroup.rotation.x = Math.cos(nowSec * 0.55) * 0.012;

    if (this.steamPoints && this.steamSeeds) {
      const posAttr = this.steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.steamSeeds.length; i++) {
        const phase = (this.steamSeeds[i] + dt * 0.24) % 1;
        this.steamSeeds[i] = phase;
        const driftX = Math.sin(nowSec * 1.6 + i * 1.1) * 0.025 * phase;
        const driftZ = Math.cos(nowSec * 1.2 + i * 0.9) * 0.02 * phase;
        posAttr.setXYZ(i, driftX, 0.14 + phase * 0.28, driftZ);
      }
      posAttr.needsUpdate = true;
    }
  }
}
