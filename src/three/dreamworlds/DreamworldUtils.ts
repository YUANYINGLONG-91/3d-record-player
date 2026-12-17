import * as THREE from 'three';

/**
 * Deterministic PRNG so every Dreamworld has repeatable, art-directed spatial composition
 * across refreshes and visual regression checks.
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth cubic ease helper for spatial morph transitions.
 */
export function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Soft glowing radial particle sprite (spores, fireflies, embers, snowflakes, dust).
 */
export function createSoftGlowSpriteTexture(
  innerRgba = 'rgba(255, 252, 238, 1.0)',
  midRgba = 'rgba(255, 232, 175, 0.55)',
  outerRgba = 'rgba(255, 220, 145, 0.0)'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.32, midRgba);
  g.addColorStop(1.0, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft painterly cloud / mist puff texture for volumetric ground mist ribbons & alley steam.
 */
export function createMistCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const blobs: Array<[number, number, number, number]> = [
    [128, 128, 112, 0.34],
    [94, 118, 76, 0.25],
    [164, 124, 82, 0.25],
    [122, 152, 74, 0.22],
    [142, 98, 68, 0.2],
  ];
  for (const [bx, by, r, alpha] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(255, 255, 255, ${alpha * 0.42})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-detail bamboo culm diffuse + bump texture featuring realistic internode rings,
 * powdery white sheath bands, longitudinal cellulose striations, and subtle lichen patina.
 */
export function createBambooCulmTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const diffC = document.createElement('canvas');
  diffC.width = w;
  diffC.height = h;
  const dCtx = diffC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = w;
  bumpC.height = h;
  const bCtx = bumpC.getContext('2d')!;

  // Base vertical bamboo stalk gradient (slightly richer olive-gold near base, fresh jade upward)
  const baseGrad = dCtx.createLinearGradient(0, h, 0, 0);
  baseGrad.addColorStop(0, '#5a7335');
  baseGrad.addColorStop(0.5, '#6d8e41');
  baseGrad.addColorStop(1, '#7ea34d');
  dCtx.fillStyle = baseGrad;
  dCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const rnd = createSeededRandom(1031);

  // Fine longitudinal fibrous striations along bamboo skin
  for (let x = 0; x < w; x += 2) {
    const v = rnd();
    dCtx.fillStyle = v > 0.5 ? `rgba(225, 244, 175, ${0.04 + v * 0.05})` : `rgba(28, 45, 16, ${0.05 + v * 0.06})`;
    dCtx.fillRect(x, 0, 1.5, h);
    bCtx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    bCtx.fillRect(x, 0, 1.5, h);
  }

  // Subtle pale mossy speckles
  for (let i = 0; i < 160; i++) {
    const sx = rnd() * w;
    const sy = rnd() * h;
    const sr = 2 + rnd() * 7;
    dCtx.fillStyle = rnd() > 0.45 ? 'rgba(204, 224, 170, 0.08)' : 'rgba(42, 58, 25, 0.1)';
    dCtx.beginPath();
    dCtx.ellipse(sx, sy, sr, sr * 0.45, 0, 0, Math.PI * 2);
    dCtx.fill();
  }

  // 7 Realistic internode rings matching LatheGeometry node positions!
  const segments = 7;
  for (let s = 1; s < segments; s++) {
    const ny = Math.round((s / segments) * h);
    // Dark recessed crease
    dCtx.fillStyle = 'rgba(26, 36, 14, 0.72)';
    dCtx.fillRect(0, ny - 3, w, 5);
    // Powdery pale ivory bamboo node collar directly below the ridge
    const ringGrad = dCtx.createLinearGradient(0, ny + 2, 0, ny + 22);
    ringGrad.addColorStop(0, 'rgba(232, 238, 206, 0.65)');
    ringGrad.addColorStop(0.45, 'rgba(200, 218, 168, 0.22)');
    ringGrad.addColorStop(1, 'rgba(200, 218, 168, 0.0)');
    dCtx.fillStyle = ringGrad;
    dCtx.fillRect(0, ny + 2, w, 20);
    // Warm sunlit upper collar highlight
    dCtx.fillStyle = 'rgba(210, 226, 152, 0.38)';
    dCtx.fillRect(0, ny - 8, w, 5);

    // Bump ridge & groove
    bCtx.fillStyle = '#242424';
    bCtx.fillRect(0, ny - 2, w, 4);
    bCtx.fillStyle = '#e5e5e5';
    bCtx.fillRect(0, ny - 6, w, 4);
    bCtx.fillStyle = '#cfcfcf';
    bCtx.fillRect(0, ny + 2, w, 4);
  }

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap };
}

/**
 * Ultra-Fine 1024x1024 Alpha-Tested Botanical Japanese Bamboo Leaf Spray Texture:
 * Delicate arching bamboo twigs fanning 95+ razor-slender feathery lanceolate leaflets
 * with deep emerald undersides, crisp midribs, and sunlit chartreuse-gold tips!
 */
export function createBambooLeafSprayTexture(): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const rnd = createSeededRandom(8842);

  // Delicate woody main twig & fine cascading sub-branchlets
  ctx.strokeStyle = '#33481d';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(512, 950);
  ctx.quadraticCurveTo(500, 620, 488, 220);
  ctx.stroke();

  const drawSlenderLeaflet = (
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    sunlight: number
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(0, 0, length, 0);
    const r0 = Math.round(34 + sunlight * 34);
    const g0 = Math.round(74 + sunlight * 48);
    const b0 = Math.round(24 + sunlight * 16);
    const r1 = Math.round(118 + sunlight * 62);
    const g1 = Math.round(162 + sunlight * 46);
    const b1 = Math.round(52 + sunlight * 24);
    grad.addColorStop(0.0, `rgb(${r0}, ${g0}, ${b0})`);
    grad.addColorStop(0.55, `rgb(${Math.round((r0 + r1) * 0.5)}, ${Math.round((g0 + g1) * 0.56)}, ${Math.round((b0 + b1) * 0.48)})`);
    grad.addColorStop(1.0, `rgb(${r1}, ${g1}, ${b1})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(length * 0.18, -width, length * 0.58, -width * 0.65, length, 0);
    ctx.bezierCurveTo(length * 0.58, width * 0.65, length * 0.18, width, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Whisper-fine sunlit midrib
    ctx.strokeStyle = `rgba(225, 248, 168, ${0.24 + sunlight * 0.25})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(length * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  };

  // Paint 14 delicate sub-twigs, each bearing a feathery fan of 6-8 slender bamboo leaflets
  const nodes: Array<[number, number, number, number]> = [
    [506, 820, -2.45, 210],
    [508, 800, -0.68, 215],
    [502, 710, -2.55, 250],
    [504, 685, -0.58, 255],
    [498, 595, -2.62, 285],
    [500, 575, -0.52, 290],
    [495, 485, -2.52, 275],
    [497, 465, -0.62, 278],
    [493, 385, -2.38, 240],
    [495, 368, -0.76, 242],
    [490, 290, -2.18, 200],
    [492, 278, -0.96, 205],
    [488, 225, -1.78, 165],
    [490, 220, -1.32, 168],
  ];

  for (const [nx, ny, dirAng, twigLen] of nodes) {
    const tipX = nx + Math.cos(dirAng) * twigLen;
    const tipY = ny + Math.sin(dirAng) * twigLen;
    const ctrlX = (nx + tipX) * 0.5;
    const ctrlY = Math.min(ny, tipY) - 24;

    ctx.strokeStyle = '#3b5222';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    // Cluster of 7 ultra-slender bamboo blades fanning along the graceful twig
    for (let k = 0; k < 7; k++) {
      const t = 0.28 + (k / 6) * 0.72;
      const omt = 1 - t;
      const bx = omt * omt * nx + 2 * omt * t * ctrlX + t * t * tipX;
      const by = omt * omt * ny + 2 * omt * t * ctrlY + t * t * tipY;
      const fanSpread = (k - 3) * 0.22 + (rnd() - 0.5) * 0.24;
      const leafAng = dirAng + fanSpread + (dirAng < -1.57 ? -0.18 : 0.18);
      const len = 95 + rnd() * 98;
      const wid = 6.2 + rnd() * 4.4; // Razor-slender realistic Japanese bamboo leaves!
      const sun = Math.max(0, Math.min(1, 0.25 + (1 - by / size) * 0.65 + (rnd() - 0.5) * 0.35));
      drawSlenderLeaflet(bx, by, leafAng, len, wid, sun);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * High-Detail Alpha-Tested Snow-Laden Nordic Spruce Bough Texture (512x512):
 * Intricate dark evergreen pine needle clusters dusted with thick organic moonlight snow pillows!
 */
export function createSnowPineBoughTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);

  const rnd = createSeededRandom(61904);
  const cx = s * 0.5;
  const cy = s * 0.5;

  // 1. Radiating dark Nordic spruce branches & fine layered pine needles
  const mainBranches = 14;
  for (let b = 0; b < mainBranches; b++) {
    const baseA = (b / mainBranches) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
    const bLen = 145 + rnd() * 88;

    // Woody dark stem
    ctx.strokeStyle = '#1b1d1b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(baseA) * bLen, cy + Math.sin(baseA) * bLen);
    ctx.stroke();

    // Dense bristling evergreen pine needles radiating off both sides of the branch
    for (let t = 0.14; t <= 1.0; t += 0.055) {
      const px = cx + Math.cos(baseA) * bLen * t;
      const py = cy + Math.sin(baseA) * bLen * t;
      const nLen = (1.08 - t * 0.58) * (32 + rnd() * 24);
      for (const side of [-1, 1]) {
        const na = baseA + side * (0.52 + rnd() * 0.42);
        const shade = Math.floor(24 + rnd() * 30);
        ctx.strokeStyle = `rgb(${Math.floor(shade * 0.65)}, ${shade + 22}, ${shade + 14})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(na) * nLen, py + Math.sin(na) * nLen);
        ctx.stroke();
      }
    }

    // 2. Organic powdery moonlit snow pillows resting atop the spruce needles!
    const snowBlobs = 5;
    for (let k = 0; k < snowBlobs; k++) {
      const t = 0.22 + (k / (snowBlobs - 1)) * 0.68;
      const sx = cx + Math.cos(baseA) * bLen * t + (rnd() - 0.5) * 14;
      const sy = cy + Math.sin(baseA) * bLen * t + (rnd() - 0.5) * 14;
      const sr = (1.05 - t * 0.48) * (16 + rnd() * 16);
      const sg = ctx.createRadialGradient(sx - 2, sy - 2, 2, sx, sy, sr);
      sg.addColorStop(0.0, 'rgba(222, 238, 250, 0.94)');
      sg.addColorStop(0.58, 'rgba(182, 210, 232, 0.78)');
      sg.addColorStop(1.0, 'rgba(130, 168, 198, 0.0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft snow center crown binding the bough whorl
  const centerG = ctx.createRadialGradient(cx, cy, 4, cx, cy, 68);
  centerG.addColorStop(0, 'rgba(218, 235, 248, 0.95)');
  centerG.addColorStop(0.6, 'rgba(34, 58, 48, 0.85)');
  centerG.addColorStop(1, 'rgba(24, 46, 38, 0)');
  ctx.fillStyle = centerG;
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Weathered mossy Japanese granite texture for Tōrō stone lantern & garden boulders.
 */
export function createMossyGraniteTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = s;
  bc.height = s;
  const bCtx = bc.getContext('2d')!;

  ctx.fillStyle = '#6c6a62';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, s, s);

  const rnd = createSeededRandom(4409);

  // Fine mineral granite salt-and-pepper grain
  for (let i = 0; i < 4200; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const sz = 1 + rnd() * 2.5;
    const shade = Math.floor(68 + rnd() * 92);
    ctx.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 8}, 0.42)`;
    ctx.fillRect(x, y, sz, sz);
    const bv = Math.floor(70 + rnd() * 120);
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.5)`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Organic damp Kyoto moss patches clinging to stone crevices
  for (let i = 0; i < 38; i++) {
    const mx = rnd() * s;
    const my = rnd() * s;
    const mr = 8 + rnd() * 26;
    const g = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    g.addColorStop(0, 'rgba(62, 92, 42, 0.65)');
    g.addColorStop(0.6, 'rgba(76, 108, 48, 0.32)');
    g.addColorStop(1, 'rgba(76, 108, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Creates a crisp glowing vertical cyberpunk neon signboard texture (Kanji / Katakana / Vinyl Hi-Fi).
 */
export function createCyberSignTexture(
  lines: string[],
  primaryHex: string,
  accentHex: string,
  vertical = true
): THREE.CanvasTexture {
  const w = vertical ? 192 : 384;
  const h = vertical ? 512 : 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Dark translucent acrylic housing with inner neon wash
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0b0816');
  bg.addColorStop(0.5, '#130d24');
  bg.addColorStop(1, '#080b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  // Outer glowing neon tube frame
  ctx.save();
  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 8;
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 22;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.restore();

  // Inner accent corner brackets
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Luminous typography
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    const chars = lines.join('').split('');
    const step = (h - 92) / Math.max(1, chars.length);
    const fontSize = Math.min(72, Math.floor(step * 0.78));
    ctx.font = `900 ${fontSize}px "Noto Sans SC", "Yu Gothic", system-ui, sans-serif`;
    chars.forEach((ch, idx) => {
      const cy = 54 + step * (idx + 0.5);
      ctx.shadowColor = primaryHex;
      ctx.shadowBlur = 26;
      ctx.fillStyle = primaryHex;
      ctx.fillText(ch, w / 2, cy);
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#fff9ff';
      ctx.fillText(ch, w / 2, cy);
    });
  } else {
    const step = (h - 48) / Math.max(1, lines.length);
    lines.forEach((ln, idx) => {
      const fontSize = idx === 0 ? 48 : 26;
      const col = idx === 0 ? primaryHex : accentHex;
      ctx.font = `900 ${fontSize}px "Inter", "Noto Sans SC", system-ui, sans-serif`;
      const cy = 28 + step * (idx + 0.5);
      ctx.shadowColor = col;
      ctx.shadowBlur = 22;
      ctx.fillStyle = col;
      ctx.fillText(ln, w / 2, cy);
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ln, w / 2, cy);
    });
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Dispose all geometries, materials, and owned textures inside a Three.js Object3D subtree cleanly.
 */
export function disposeSubtree(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeo.has(mesh.geometry)) {
      seenGeo.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (seenMat.has(m)) continue;
      seenMat.add(m);
      const rec = m as unknown as Record<string, unknown>;
      for (const k of ['map', 'bumpMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'normalMap']) {
        const val = rec[k];
        if (val instanceof THREE.Texture && !seenTex.has(val)) {
          seenTex.add(val);
          val.dispose();
        }
      }
      m.dispose();
    }
  });
}
