import * as THREE from 'three';
import type { AlbumPalette, AlbumRecord, JacketFinish } from '../types/album';

export interface VinylMapSet {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface MaterialMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

let cachedVinylMaps: VinylMapSet | null = null;
const woodCache = new Map<string, MaterialMapSet>();
let cachedBrushedMetal: MaterialMapSet | null = null;
let cachedPaperMaps: MaterialMapSet | null = null;

/**
 * Generates high-precision concentric groove normal + roughness maps (1024x1024)
 * with realistic track-band variations and glossy dead-wax / spacer rings.
 */
export function getVinylGrooveMaps(): VinylMapSet {
  if (cachedVinylMaps) return cachedVinylMaps;

  const size = 1024;
  const half = size / 2;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  // Normalized radii matching LatheGeometry (outer = 0.485 -> 1.0)
  // Label: 0..0.326, dead-wax: 0.326..0.41, grooves: 0.41..0.96, lead-in: 0.96..1.0
  const trackGaps = [0.515, 0.625, 0.745, 0.855];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const idx = (y * size + x) * 4;

      let nx = 0;
      let ny = 0;
      let nz = 1;
      let rough = 38; // ~0.15 glossy base

      if (r >= 0.405 && r <= 0.962) {
        // Check if inside a shiny unmodulated spacer band between tracks
        const nearGap = trackGaps.some((g) => Math.abs(r - g) < 0.0085);

        // Spiral groove modulation + subtle audio waveform shimmer
        const grooveFreq = 460;
        const spiralPhase = r * grooveFreq + angle / (Math.PI * 2);
        const grooveWave = Math.sin(spiralPhase * Math.PI * 2);
        const microMod = nearGap
          ? 0.18
          : 0.58 + 0.32 * Math.sin(r * 97.0 + Math.sin(angle * 7.0) * 0.4) + 0.14 * Math.cos(angle * 23.0 + r * 140.0);

        const slope = grooveWave * (nearGap ? 0.16 : 0.62) * microMod;
        const invR = r > 0.0001 ? 1 / r : 0;
        const rx = dx * invR;
        const ry = dy * invR;

        // Slight radial anisotropic tilt + micro groove tangent perturbation
        nx = rx * slope;
        ny = -ry * slope;
        nz = Math.sqrt(Math.max(0.2, 1 - nx * nx - ny * ny));

        // Track band vs quiet gap roughness
        rough = nearGap ? 32 : Math.round(62 + 28 * Math.abs(grooveWave) * microMod);
      } else if (r > 0.325 && r < 0.405) {
        // Dead-wax glossy inner ring
        rough = 26;
      } else {
        // Rim & label area
        rough = 48;
      }

      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 8;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  cachedVinylMaps = { normalMap, roughnessMap };
  return cachedVinylMaps;
}

/**
 * Generates seamless procedural wood plank grain textures for the 3D shelf.
 */
export function getWoodTextures(variant: 'walnut' | 'birch' | 'ebony'): MaterialMapSet {
  const cached = woodCache.get(variant);
  if (cached) return cached;

  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;

  const rghCanvas = document.createElement('canvas');
  rghCanvas.width = size;
  rghCanvas.height = size;
  const rCtx = rghCanvas.getContext('2d')!;

  const bmpCanvas = document.createElement('canvas');
  bmpCanvas.width = size;
  bmpCanvas.height = size;
  const bCtx = bmpCanvas.getContext('2d')!;

  const baseColors =
    variant === 'walnut'
      ? { r: 78, g: 49, b: 31, dark: 0.42, roughBase: 118 }
      : variant === 'birch'
        ? { r: 214, g: 191, b: 158, dark: 0.18, roughBase: 136 }
        : { r: 28, g: 28, b: 32, dark: 0.28, roughBase: 148 };

  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const warp = Math.sin(u * Math.PI * 2 * 2 + Math.sin(v * Math.PI * 2 * 3) * 0.8) * 0.5;
      const ring = Math.sin((v * 26 + warp * 2.2) * Math.PI * 2) * 0.5 + 0.5;
      const fine = Math.sin((v * 110 + u * 6 + warp * 5) * Math.PI * 2) * 0.5 + 0.5;
      const pore = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;

      const grain = ring * 0.65 + fine * 0.25 + pore * 0.1;
      const shade = 1 - grain * baseColors.dark;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.round(baseColors.r * shade));
      cImg.data[idx + 1] = Math.min(255, Math.round(baseColors.g * shade));
      cImg.data[idx + 2] = Math.min(255, Math.round(baseColors.b * shade));
      cImg.data[idx + 3] = 255;

      const rVal = Math.min(255, Math.max(40, Math.round(baseColors.roughBase + grain * 55)));
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;

      const bVal = Math.round(128 + (grain - 0.5) * 90);
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const set = { map, roughnessMap, bumpMap };
  woodCache.set(variant, set);
  return set;
}

/**
 * Generates subtle brushed metal anisotropy textures for brass / aluminum shelf accents & turntable platter.
 */
export function getBrushedMetalTextures(): MaterialMapSet {
  if (cachedBrushedMetal) return cachedBrushedMetal;

  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;

  const rgh = document.createElement('canvas');
  rgh.width = size;
  rgh.height = size;
  const rCtx = rgh.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;

  for (let y = 0; y < size; y++) {
    const streak = 215 + Math.sin(y * 1.7) * 18 + Math.cos(y * 5.3) * 10;
    cCtx.fillStyle = `rgb(${Math.round(streak)},${Math.round(streak)},${Math.round(streak)})`;
    cCtx.fillRect(0, y, size, 1);

    const r = Math.round(74 + Math.sin(y * 3.1) * 20);
    rCtx.fillStyle = `rgb(${r},${r},${r})`;
    rCtx.fillRect(0, y, size, 1);

    const b = Math.round(128 + Math.sin(y * 4.3) * 35);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(0, y, size, 1);
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bmp);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  cachedBrushedMetal = { map, roughnessMap, bumpMap };
  return cachedBrushedMetal;
}

/**
 * Generates fine matte cardboard / linen paper micro-grain bump + roughness map for LP sleeves.
 */
export function getCardboardPaperMaps(): MaterialMapSet {
  if (cachedPaperMaps) return cachedPaperMaps;

  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;

  const rgh = document.createElement('canvas');
  rgh.width = size;
  rgh.height = size;
  const rCtx = rgh.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const weave = (Math.sin(x * 0.9) * Math.cos(y * 0.9) + 1) * 0.5;
      const noise = ((Math.sin(x * 19.19 + y * 47.37) * 28471.33) % 1 + 1) % 1;
      const val = weave * 0.45 + noise * 0.55;
      const idx = (y * size + x) * 4;

      const c = Math.round(244 + (val - 0.5) * 14);
      cImg.data[idx] = c;
      cImg.data[idx + 1] = c;
      cImg.data[idx + 2] = c;
      cImg.data[idx + 3] = 255;

      const r = Math.round(165 + val * 45);
      rImg.data[idx] = r;
      rImg.data[idx + 1] = r;
      rImg.data[idx + 2] = r;
      rImg.data[idx + 3] = 255;

      const b = Math.round(128 + (val - 0.5) * 65);
      bImg.data[idx] = b;
      bImg.data[idx + 1] = b;
      bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bmp);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  cachedPaperMaps = { map, roughnessMap, bumpMap };
  return cachedPaperMaps;
}

export function resolveImageFetchUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/')) {
    return url;
  }
  const isLocalVite =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  if (isLocalVite && url.startsWith('https://')) {
    return `/api/image-proxy?url=${encodeURIComponent(url)}`;
  }
  return url;
}

export async function loadSafeImage(url: string): Promise<HTMLImageElement | null> {
  const tryLoad = (src: string, useCors: boolean) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (useCors) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load error'));
      img.src = src;
    });

  const proxied = resolveImageFetchUrl(url);
  try {
    return await tryLoad(proxied, true);
  } catch {
    if (proxied !== url) {
      try {
        return await tryLoad(url, true);
      } catch {
        return null;
      }
    }
    return null;
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function extractPaletteFromImage(img: HTMLImageElement): AlbumPalette {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, 24, 24);
  try {
    const data = ctx.getImageData(0, 0, 24, 24).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    let bestAccent = { r: 212, g: 163, b: 115, sat: -1 };

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      rSum += r;
      gSum += g;
      bSum += b;
      count++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      if (sat > bestAccent.sat && lum > 0.2 && lum < 0.88) {
        bestAccent = { r, g, b, sat };
      }
    }

    const rAvg = rSum / count;
    const gAvg = gSum / count;
    const bAvg = bSum / count;
    const avgLum = (rAvg * 0.299 + gAvg * 0.587 + bAvg * 0.114) / 255;

    return {
      primary: rgbToHex(rAvg * 0.72, gAvg * 0.72, bAvg * 0.72),
      secondary: rgbToHex(rAvg * 0.48, gAvg * 0.48, bAvg * 0.48),
      accent: rgbToHex(bestAccent.r, bestAccent.g, bestAccent.b),
      textOnPrimary: avgLum > 0.56 ? '#171513' : '#f4efe6',
    };
  } catch {
    return {
      primary: '#231f1d',
      secondary: '#141210',
      accent: '#d9a441',
      textOnPrimary: '#f4efe6',
    };
  }
}

export interface AlbumTexturesBundle {
  frontTexture: THREE.CanvasTexture;
  backTexture: THREE.CanvasTexture;
  spineTexture: THREE.CanvasTexture;
  labelTexture: THREE.CanvasTexture;
  jacketRoughnessOffset: number;
}

function getJacketRoughnessOffset(finish: JacketFinish): number {
  switch (finish) {
    case 'semi-gloss':
      return 0.34;
    case 'kraft-board':
      return 0.88;
    case 'matte-linen':
    default:
      return 0.66;
  }
}

/**
 * Generates crisp, GPU-ready Front, Back, Spine, and Center Label textures for an album.
 */
export async function buildAlbumTextures(album: AlbumRecord): Promise<AlbumTexturesBundle> {
  const frontImg = await loadSafeImage(album.coverUrl);
  const backImg = album.backCoverUrl ? await loadSafeImage(album.backCoverUrl) : null;

  // 1. Front Cover (1024x1024)
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 1024;
  fCanvas.height = 1024;
  const fCtx = fCanvas.getContext('2d')!;
  if (frontImg) {
    fCtx.drawImage(frontImg, 0, 0, 1024, 1024);
  } else {
    const grad = fCtx.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, album.palette.primary);
    grad.addColorStop(1, album.palette.secondary);
    fCtx.fillStyle = grad;
    fCtx.fillRect(0, 0, 1024, 1024);
    fCtx.fillStyle = album.palette.textOnPrimary;
    fCtx.font = 'bold 58px Georgia, serif';
    fCtx.fillText(album.title, 80, 760, 864);
    fCtx.fillStyle = album.palette.accent;
    fCtx.font = '600 30px system-ui, sans-serif';
    fCtx.fillText(album.artist, 80, 820, 864);
  }

  // Subtle jacket seam & record ring-wear micro vignette for tactile realism
  const edgeShade = fCtx.createRadialGradient(512, 512, 340, 512, 512, 740);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(1, 'rgba(0,0,0,0.14)');
  fCtx.fillStyle = edgeShade;
  fCtx.fillRect(0, 0, 1024, 1024);

  // Subtle spine crease line along left edge
  const crease = fCtx.createLinearGradient(0, 0, 26, 0);
  crease.addColorStop(0, 'rgba(255,255,255,0.12)');
  crease.addColorStop(0.35, 'rgba(0,0,0,0.12)');
  crease.addColorStop(1, 'rgba(0,0,0,0)');
  fCtx.fillStyle = crease;
  fCtx.fillRect(0, 0, 26, 1024);

  const frontTexture = new THREE.CanvasTexture(fCanvas);
  frontTexture.colorSpace = THREE.SRGBColorSpace;
  frontTexture.anisotropy = 8;

  // 2. Spine Texture (256x1024) - Readable vertically when stacked on the shelf
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 256;
  sCanvas.height = 1024;
  const sCtx = sCanvas.getContext('2d')!;
  sCtx.fillStyle = album.palette.primary;
  sCtx.fillRect(0, 0, 256, 1024);

  // Subtle folded paper highlight along spine edges
  const spineGrad = sCtx.createLinearGradient(0, 0, 256, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  spineGrad.addColorStop(0.2, 'rgba(255,255,255,0.08)');
  spineGrad.addColorStop(0.8, 'rgba(255,255,255,0.04)');
  spineGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
  sCtx.fillStyle = spineGrad;
  sCtx.fillRect(0, 0, 256, 1024);

  // Accent color bands top & bottom
  sCtx.fillStyle = album.palette.accent;
  sCtx.fillRect(0, 36, 256, 14);
  sCtx.fillRect(0, 966, 256, 14);

  // Rotated crisp spine typography
  sCtx.save();
  sCtx.translate(128, 512);
  sCtx.rotate(Math.PI / 2);
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';

  // Catalog number on left (top of spine)
  sCtx.fillStyle = album.palette.accent;
  sCtx.font = 'bold 26px ui-monospace, monospace';
  sCtx.fillText(album.catalogNo || album.year, -340, 0, 150);

  // Artist & Album Title centered along spine
  sCtx.fillStyle = album.palette.textOnPrimary;
  sCtx.font = '700 38px system-ui, -apple-system, sans-serif';
  const spineLabel = `${album.artist}  —  ${album.title}`;
  sCtx.fillText(spineLabel, 10, 0, 560);

  // Year / Stereo tag on right (bottom of spine)
  sCtx.fillStyle = album.palette.textOnPrimary;
  sCtx.globalAlpha = 0.72;
  sCtx.font = '600 24px ui-monospace, monospace';
  sCtx.fillText(album.year || 'LP', 360, 0, 110);
  sCtx.restore();

  const spineTexture = new THREE.CanvasTexture(sCanvas);
  spineTexture.colorSpace = THREE.SRGBColorSpace;
  spineTexture.anisotropy = 8;

  // 3. Back Cover (1024x1024)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 1024;
  bCanvas.height = 1024;
  const bCtx = bCanvas.getContext('2d')!;
  if (backImg) {
    bCtx.drawImage(backImg, 0, 0, 1024, 1024);
  } else {
    bCtx.fillStyle = album.palette.secondary;
    bCtx.fillRect(0, 0, 1024, 1024);

    if (frontImg) {
      bCtx.save();
      bCtx.globalAlpha = 0.16;
      bCtx.filter = 'blur(26px)';
      bCtx.drawImage(frontImg, -64, -64, 1152, 1152);
      bCtx.restore();
    }

    // Editorial frame
    bCtx.strokeStyle = album.palette.accent;
    bCtx.globalAlpha = 0.38;
    bCtx.lineWidth = 3;
    bCtx.strokeRect(72, 72, 880, 880);
    bCtx.globalAlpha = 1;

    // Header
    bCtx.fillStyle = album.palette.textOnPrimary;
    bCtx.font = '700 44px Georgia, serif';
    bCtx.fillText(album.title, 108, 152, 620);

    bCtx.fillStyle = album.palette.accent;
    bCtx.font = '600 24px system-ui, sans-serif';
    bCtx.fillText(`${album.artist.toUpperCase()}  ·  ${album.year}`, 108, 198, 620);

    // 33 1/3 Stereo badge
    bCtx.strokeStyle = album.palette.textOnPrimary;
    bCtx.lineWidth = 2;
    bCtx.strokeRect(776, 114, 140, 56);
    bCtx.fillStyle = album.palette.textOnPrimary;
    bCtx.font = 'bold 20px ui-monospace, monospace';
    bCtx.textAlign = 'center';
    bCtx.fillText('33⅓ RPM', 846, 149);
    bCtx.textAlign = 'left';

    // Divider line
    bCtx.fillStyle = album.palette.accent;
    bCtx.fillRect(108, 232, 808, 2);

    // Tracklist
    const tracks = album.tracks.length > 0 ? album.tracks : [{ number: 1, title: album.title, duration: '4:12' }];
    const splitIdx = Math.ceil(tracks.length / 2);

    const drawSide = (label: string, list: typeof tracks, startY: number) => {
      bCtx.fillStyle = album.palette.accent;
      bCtx.font = 'bold 22px ui-monospace, monospace';
      bCtx.fillText(label, 108, startY);
      list.slice(0, 6).forEach((t, i) => {
        const y = startY + 46 + i * 44;
        bCtx.fillStyle = album.palette.textOnPrimary;
        bCtx.globalAlpha = 0.6;
        bCtx.font = '22px ui-monospace, monospace';
        bCtx.fillText(String(t.number).padStart(2, '0'), 108, y);

        bCtx.globalAlpha = 0.94;
        bCtx.font = '500 25px system-ui, sans-serif';
        bCtx.fillText(t.title, 162, y, 620);

        bCtx.globalAlpha = 0.65;
        bCtx.textAlign = 'right';
        bCtx.font = '22px ui-monospace, monospace';
        bCtx.fillText(t.duration || '—', 916, y);
        bCtx.textAlign = 'left';
        bCtx.globalAlpha = 1;
      });
    };

    drawSide('SIDE A', tracks.slice(0, splitIdx), 292);
    if (tracks.length > splitIdx) {
      drawSide('SIDE B', tracks.slice(splitIdx), 564);
    }

    // Notes / Label credits & faux crisp barcode
    bCtx.fillStyle = album.palette.textOnPrimary;
    bCtx.globalAlpha = 0.65;
    bCtx.font = '20px system-ui, sans-serif';
    bCtx.fillText(`${album.label} · ${album.genre} · ${album.catalogNo}`, 108, 886, 560);
    if (album.notes) {
      bCtx.font = '18px system-ui, sans-serif';
      bCtx.fillText(album.notes, 108, 918, 560);
    }
    bCtx.globalAlpha = 1;

    // Barcode box
    bCtx.fillStyle = '#f6f3ed';
    bCtx.fillRect(726, 842, 190, 82);
    bCtx.fillStyle = '#141414';
    for (let x = 738; x < 904; x += 5) {
      const w = ((x * 13) % 3) + 1;
      bCtx.fillRect(x, 850, w, 54);
    }
    bCtx.font = '13px ui-monospace, monospace';
    bCtx.textAlign = 'center';
    bCtx.fillText(album.catalogNo || '0 3313 98210', 821, 918);
    bCtx.textAlign = 'left';
  }

  const backTexture = new THREE.CanvasTexture(bCanvas);
  backTexture.colorSpace = THREE.SRGBColorSpace;
  backTexture.anisotropy = 8;

  // 4. Center Vinyl Paper Label (512x512)
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 512;
  lCanvas.height = 512;
  const lCtx = lCanvas.getContext('2d')!;

  lCtx.fillStyle = album.palette.primary;
  lCtx.fillRect(0, 0, 512, 512);

  if (frontImg) {
    lCtx.save();
    lCtx.globalAlpha = 0.24;
    lCtx.drawImage(frontImg, 0, 0, 512, 512);
    lCtx.restore();
  }

  // Concentric label rings
  lCtx.strokeStyle = album.palette.accent;
  lCtx.lineWidth = 6;
  lCtx.beginPath();
  lCtx.arc(256, 256, 232, 0, Math.PI * 2);
  lCtx.stroke();

  lCtx.lineWidth = 2;
  lCtx.beginPath();
  lCtx.arc(256, 256, 212, 0, Math.PI * 2);
  lCtx.stroke();

  // Horizontal accent bar
  lCtx.fillStyle = album.palette.accent;
  lCtx.fillRect(32, 238, 448, 36);

  lCtx.textAlign = 'center';
  lCtx.fillStyle = album.palette.textOnPrimary;
  lCtx.font = 'bold 26px Georgia, serif';
  lCtx.fillText(album.title, 256, 132, 300);

  lCtx.font = '600 18px system-ui, sans-serif';
  lCtx.fillText(album.artist.toUpperCase(), 256, 168, 280);

  // Side A & RPM markers beside spindle hole
  lCtx.fillStyle = '#141210';
  lCtx.font = 'bold 17px ui-monospace, monospace';
  lCtx.fillText('SIDE A', 132, 262);
  lCtx.fillText('33⅓ RPM', 380, 262);

  // Track snippet at bottom of label
  lCtx.fillStyle = album.palette.textOnPrimary;
  lCtx.font = '500 15px system-ui, sans-serif';
  album.tracks.slice(0, 3).forEach((t, i) => {
    lCtx.fillText(`${t.number}. ${t.title}`, 256, 336 + i * 26, 280);
  });

  lCtx.font = '13px ui-monospace, monospace';
  lCtx.globalAlpha = 0.72;
  lCtx.fillText(`${album.label} · ${album.catalogNo}`, 256, 434, 240);
  lCtx.globalAlpha = 1;

  const labelTexture = new THREE.CanvasTexture(lCanvas);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  labelTexture.anisotropy = 8;

  return {
    frontTexture,
    backTexture,
    spineTexture,
    labelTexture,
    jacketRoughnessOffset: getJacketRoughnessOffset(album.jacketFinish),
  };
}
