import * as THREE from 'three';
import type { AlbumPalette, AlbumRecord, JacketFinish } from '../types/album';

export interface MaterialMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const woodCache = new Map<string, MaterialMapSet>();
let cachedBrushedMetal: MaterialMapSet | null = null;
let cachedPaperMaps: MaterialMapSet | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

/** Deterministic value noise helpers (fast, allocation free). */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Seamless-ish procedural plank wood with growth rings, flowing figure and pores.
 * 1024x512, grain runs along U (the long axis of shelf boards).
 */
export function getWoodTextures(variant: 'walnut' | 'birch' | 'ebony'): MaterialMapSet {
  const cached = woodCache.get(variant);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const [colCanvas, cCtx] = makeCanvas(W, H);
  const [rghCanvas, rCtx] = makeCanvas(W, H);
  const [bmpCanvas, bCtx] = makeCanvas(W, H);

  const tone =
    variant === 'walnut'
      ? { a: [92, 58, 37], b: [52, 31, 19], rough: 0.5 }
      : variant === 'birch'
        ? { a: [222, 200, 168], b: [184, 156, 120], rough: 0.58 }
        : { a: [38, 37, 42], b: [18, 18, 21], rough: 0.62 };

  const cImg = cCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const bImg = bCtx.createImageData(W, H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const flow = valueNoise(u * 3.0, v * 6.0) * 1.6 + valueNoise(u * 9.0, v * 14.0) * 0.35;
      const rings = Math.sin((v * 34 + flow * 2.4) * Math.PI * 2) * 0.5 + 0.5;
      const ringSharp = Math.pow(rings, 2.6);
      const fine = valueNoise(u * 220, v * 7) * 0.5 + valueNoise(u * 40, v * 180) * 0.5;
      const pore = valueNoise(u * 900, v * 60) > 0.86 ? 1 : 0;
      const figure = ringSharp * 0.62 + fine * 0.28 + pore * 0.1;

      const idx = (y * W + x) * 4;
      cImg.data[idx] = tone.a[0] + (tone.b[0] - tone.a[0]) * figure;
      cImg.data[idx + 1] = tone.a[1] + (tone.b[1] - tone.a[1]) * figure;
      cImg.data[idx + 2] = tone.a[2] + (tone.b[2] - tone.a[2]) * figure;
      cImg.data[idx + 3] = 255;

      const rv = Math.min(255, Math.max(30, (tone.rough + figure * 0.22 + pore * 0.15) * 255));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      const bv = 128 + (ringSharp - 0.5) * 50 - pore * 60 + (fine - 0.5) * 30;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const set = {
    map: toTexture(colCanvas, true, true),
    roughnessMap: toTexture(rghCanvas, false, true),
    bumpMap: toTexture(bmpCanvas, false, true),
  };
  woodCache.set(variant, set);
  return set;
}

/** Fine circular/linear brushed metal used by brass trims, platter and tonearm. */
export function getBrushedMetalTextures(): MaterialMapSet {
  if (cachedBrushedMetal) return cachedBrushedMetal;
  const S = 512;
  const [col, cCtx] = makeCanvas(S, S);
  const [rgh, rCtx] = makeCanvas(S, S);
  const [bmp, bCtx] = makeCanvas(S, S);

  const cImg = cCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);
  const bImg = bCtx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const streak = valueNoise(x * 0.02, y * 1.7) * 0.7 + valueNoise(x * 0.004, y * 6.0) * 0.3;
      const idx = (y * S + x) * 4;
      const c = 205 + streak * 40;
      cImg.data[idx] = cImg.data[idx + 1] = cImg.data[idx + 2] = c;
      cImg.data[idx + 3] = 255;
      const r = 60 + streak * 55;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = r;
      rImg.data[idx + 3] = 255;
      const b = 128 + (streak - 0.5) * 70;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  cachedBrushedMetal = {
    map: toTexture(col, true, true),
    roughnessMap: toTexture(rgh, false, true),
    bumpMap: toTexture(bmp, false, true),
  };
  return cachedBrushedMetal;
}

/** Linen / board micro grain for LP jackets and paper sleeves. */
export function getCardboardPaperMaps(): MaterialMapSet {
  if (cachedPaperMaps) return cachedPaperMaps;
  const S = 256;
  const [col, cCtx] = makeCanvas(S, S);
  const [rgh, rCtx] = makeCanvas(S, S);
  const [bmp, bCtx] = makeCanvas(S, S);
  const cImg = cCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);
  const bImg = bCtx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const weave = (Math.sin(x * 0.98) * Math.cos(y * 0.98) + 1) * 0.5;
      const fiber = valueNoise(x * 0.35, y * 0.05) * 0.5 + valueNoise(x * 0.05, y * 0.35) * 0.5;
      const val = weave * 0.35 + fiber * 0.45 + hash2(x, y) * 0.2;
      const idx = (y * S + x) * 4;
      const c = 244 + (val - 0.5) * 16;
      cImg.data[idx] = cImg.data[idx + 1] = cImg.data[idx + 2] = c;
      cImg.data[idx + 3] = 255;
      const r = 170 + val * 50;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = r;
      rImg.data[idx + 3] = 255;
      const b = 128 + (val - 0.5) * 80;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  cachedPaperMaps = {
    map: toTexture(col, true, true),
    roughnessMap: toTexture(rgh, false, true),
    bumpMap: toTexture(bmp, false, true),
  };
  return cachedPaperMaps;
}

function isLocalDevHost(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  );
}

export function resolveImageFetchUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/')) return url;
  if (typeof window !== 'undefined' && window.auralisDesktop?.apiBase && url.startsWith('http')) {
    return `${window.auralisDesktop.apiBase}/api/image-proxy?url=${encodeURIComponent(url)}`;
  }
  if (isLocalDevHost() && url.startsWith('http')) {
    return `/api/image-proxy?url=${encodeURIComponent(url)}`;
  }
  return url;
}

export async function loadSafeImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const tryLoad = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load error'));
      img.src = src;
    });

  const proxied = resolveImageFetchUrl(url);
  try {
    return await tryLoad(proxied);
  } catch {
    if (proxied !== url) {
      try {
        return await tryLoad(url);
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
  const [c, ctx] = makeCanvas(32, 32);
  ctx.drawImage(img, 0, 0, 32, 32);
  try {
    const data = ctx.getImageData(0, 0, 32, 32).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    let best = { r: 212, g: 163, b: 115, score: -1 };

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
      const score = sat * (1 - Math.abs(lum - 0.55) * 1.4);
      if (score > best.score && lum > 0.18 && lum < 0.9) best = { r, g, b, score };
    }
    void c;
    const rAvg = rSum / count;
    const gAvg = gSum / count;
    const bAvg = bSum / count;
    const avgLum = (rAvg * 0.299 + gAvg * 0.587 + bAvg * 0.114) / 255;

    return {
      primary: rgbToHex(rAvg * 0.72, gAvg * 0.72, bAvg * 0.72),
      secondary: rgbToHex(rAvg * 0.46, gAvg * 0.46, bAvg * 0.46),
      accent: rgbToHex(best.r, best.g, best.b),
      textOnPrimary: avgLum * 0.72 > 0.5 ? '#171513' : '#f4efe6',
    };
  } catch {
    return { primary: '#231f1d', secondary: '#141210', accent: '#d9a441', textOnPrimary: '#f4efe6' };
  }
}

export interface AlbumTexturesBundle {
  frontTexture: THREE.CanvasTexture;
  backTexture: THREE.CanvasTexture;
  spineTexture: THREE.CanvasTexture;
  labelTexture: THREE.CanvasTexture;
  jacketRoughness: number;
  jacketClearcoat: number;
}

function getJacketFinishParams(finish: JacketFinish): { roughness: number; clearcoat: number } {
  switch (finish) {
    case 'semi-gloss':
      return { roughness: 0.42, clearcoat: 0.55 };
    case 'kraft-board':
      return { roughness: 0.9, clearcoat: 0 };
    case 'matte-linen':
    default:
      return { roughness: 0.72, clearcoat: 0 };
  }
}

/** Draws text along a circular arc (used for the vinyl centre label rim). */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centerAngle: number,
  inward: boolean
): void {
  ctx.save();
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const totalAngle = total / radius;
  let angle = centerAngle - (inward ? -1 : 1) * (totalAngle / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    const half = widths[i] / 2 / radius;
    angle += (inward ? -1 : 1) * half;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + (inward ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    angle += (inward ? -1 : 1) * half;
  });
  ctx.restore();
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weightFamily: string, startPx: number, maxWidth: number): void {
  let px = startPx;
  ctx.font = `${weightFamily.replace('{px}', String(px))}`;
  while (px > 10 && ctx.measureText(text).width > maxWidth) {
    px -= 1;
    ctx.font = `${weightFamily.replace('{px}', String(px))}`;
  }
}

/**
 * Generates GPU-ready Front, Back, Spine and centre-Label textures for an album.
 * Includes print realism details: ring wear, spine crease, corner scuffs.
 */
export async function buildAlbumTextures(album: AlbumRecord): Promise<AlbumTexturesBundle> {
  const [frontImg, backImg] = await Promise.all([
    loadSafeImage(album.coverUrl),
    album.backCoverUrl ? loadSafeImage(album.backCoverUrl) : Promise.resolve(null),
  ]);
  const P = album.palette;

  // ---------- Front cover (1024²) ----------
  const [fCanvas, f] = makeCanvas(1024, 1024);
  if (frontImg) {
    f.drawImage(frontImg, 0, 0, 1024, 1024);
  } else {
    const grad = f.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, P.primary);
    grad.addColorStop(1, P.secondary);
    f.fillStyle = grad;
    f.fillRect(0, 0, 1024, 1024);
    f.fillStyle = P.textOnPrimary;
    fitFont(f, album.title, 'bold {px}px Georgia, serif', 62, 860);
    f.fillText(album.title, 80, 760);
    f.fillStyle = P.accent;
    f.font = '600 30px system-ui, sans-serif';
    f.fillText(album.artist, 80, 820, 864);
  }

  // Ring wear: subtle circular impression left by the 12-inch vinyl inside the sleeve
  f.save();
  f.globalCompositeOperation = 'soft-light';
  f.strokeStyle = 'rgba(255,255,255,0.13)';
  f.lineWidth = 22;
  f.filter = 'blur(12px)';
  f.beginPath();
  f.arc(512, 512, 486, 0, Math.PI * 2);
  f.stroke();
  f.restore();

  // Edge darkening + spine crease
  const edgeShade = f.createRadialGradient(512, 512, 380, 512, 512, 760);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(1, 'rgba(0,0,0,0.16)');
  f.fillStyle = edgeShade;
  f.fillRect(0, 0, 1024, 1024);
  const crease = f.createLinearGradient(0, 0, 30, 0);
  crease.addColorStop(0, 'rgba(255,255,255,0.14)');
  crease.addColorStop(0.4, 'rgba(0,0,0,0.14)');
  crease.addColorStop(1, 'rgba(0,0,0,0)');
  f.fillStyle = crease;
  f.fillRect(0, 0, 30, 1024);

  // ---------- Spine (256x1024) ----------
  const [sCanvas, s] = makeCanvas(256, 1024);
  s.fillStyle = P.primary;
  s.fillRect(0, 0, 256, 1024);
  const sg = s.createLinearGradient(0, 0, 256, 0);
  sg.addColorStop(0, 'rgba(0,0,0,0.28)');
  sg.addColorStop(0.18, 'rgba(255,255,255,0.1)');
  sg.addColorStop(0.82, 'rgba(255,255,255,0.05)');
  sg.addColorStop(1, 'rgba(0,0,0,0.28)');
  s.fillStyle = sg;
  s.fillRect(0, 0, 256, 1024);
  s.fillStyle = P.accent;
  s.fillRect(0, 30, 256, 12);
  s.fillRect(0, 982, 256, 12);

  s.save();
  s.translate(128, 512);
  s.rotate(Math.PI / 2);
  s.textAlign = 'center';
  s.textBaseline = 'middle';
  s.fillStyle = P.accent;
  s.font = 'bold 30px ui-monospace, monospace';
  s.fillText(album.catalogNo || album.year, -380, 0, 150);
  s.fillStyle = P.textOnPrimary;
  const spineLabel = `${album.artist}  ·  ${album.title}`;
  fitFont(s, spineLabel, '700 {px}px system-ui, -apple-system, "PingFang SC", sans-serif', 64, 560);
  s.fillText(spineLabel, 0, 0);
  s.globalAlpha = 0.72;
  s.font = '600 28px ui-monospace, monospace';
  s.fillText(album.year || 'LP', 384, 0, 110);
  s.restore();

  // ---------- Back cover (1024²) ----------
  const [bCanvas, b] = makeCanvas(1024, 1024);
  if (backImg) {
    b.drawImage(backImg, 0, 0, 1024, 1024);
  } else {
    b.fillStyle = P.secondary;
    b.fillRect(0, 0, 1024, 1024);
    if (frontImg) {
      b.save();
      b.globalAlpha = 0.16;
      b.filter = 'blur(28px)';
      b.drawImage(frontImg, -64, -64, 1152, 1152);
      b.restore();
    }
    b.strokeStyle = P.accent;
    b.globalAlpha = 0.38;
    b.lineWidth = 3;
    b.strokeRect(72, 72, 880, 880);
    b.globalAlpha = 1;

    b.fillStyle = P.textOnPrimary;
    fitFont(b, album.title, '700 {px}px Georgia, serif', 46, 620);
    b.fillText(album.title, 108, 152);
    b.fillStyle = P.accent;
    b.font = '600 24px system-ui, sans-serif';
    b.fillText(`${album.artist.toUpperCase()}  ·  ${album.year}`, 108, 198, 620);

    b.strokeStyle = P.textOnPrimary;
    b.lineWidth = 2;
    b.strokeRect(776, 114, 140, 56);
    b.fillStyle = P.textOnPrimary;
    b.font = 'bold 20px ui-monospace, monospace';
    b.textAlign = 'center';
    b.fillText('33⅓ RPM', 846, 149);
    b.textAlign = 'left';
    b.fillStyle = P.accent;
    b.fillRect(108, 232, 808, 2);

    const tracks = album.tracks.length > 0 ? album.tracks : [{ number: 1, title: album.title, duration: '4:12' }];
    const split = Math.ceil(tracks.length / 2);
    const drawSide = (label: string, list: typeof tracks, startY: number) => {
      b.fillStyle = P.accent;
      b.font = 'bold 22px ui-monospace, monospace';
      b.fillText(label, 108, startY);
      list.slice(0, 6).forEach((t, i) => {
        const y = startY + 46 + i * 44;
        b.fillStyle = P.textOnPrimary;
        b.globalAlpha = 0.6;
        b.font = '22px ui-monospace, monospace';
        b.fillText(String(t.number).padStart(2, '0'), 108, y);
        b.globalAlpha = 0.94;
        b.font = '500 25px system-ui, sans-serif';
        b.fillText(t.title, 162, y, 620);
        b.globalAlpha = 0.65;
        b.textAlign = 'right';
        b.font = '22px ui-monospace, monospace';
        b.fillText(t.duration || '—', 916, y);
        b.textAlign = 'left';
        b.globalAlpha = 1;
      });
    };
    drawSide('SIDE A', tracks.slice(0, split), 292);
    if (tracks.length > split) drawSide('SIDE B', tracks.slice(split), 564);

    b.fillStyle = P.textOnPrimary;
    b.globalAlpha = 0.65;
    b.font = '20px system-ui, sans-serif';
    b.fillText(`${album.label} · ${album.genre} · ${album.catalogNo}`, 108, 886, 560);
    if (album.notes) {
      b.font = '18px system-ui, sans-serif';
      b.fillText(album.notes, 108, 918, 560);
    }
    b.globalAlpha = 1;
    b.fillStyle = '#f6f3ed';
    b.fillRect(726, 842, 190, 82);
    b.fillStyle = '#141414';
    for (let x = 738; x < 904; x += 4) {
      const w = (Math.floor(hash2(x, album.title.length) * 3) % 3) + 1;
      b.fillRect(x, 850, w, 54);
    }
    b.font = '13px ui-monospace, monospace';
    b.textAlign = 'center';
    b.fillText(album.catalogNo || '0 3313 98210', 821, 918);
    b.textAlign = 'left';
  }

  // ---------- Centre label (1024² for crisp close-ups) ----------
  const L = 1024;
  const c = L / 2;
  const [lCanvas, l] = makeCanvas(L, L);
  const lg = l.createRadialGradient(c, c, 20, c, c, c);
  lg.addColorStop(0, P.primary);
  lg.addColorStop(1, P.secondary);
  l.fillStyle = lg;
  l.fillRect(0, 0, L, L);
  if (frontImg) {
    l.save();
    l.globalAlpha = 0.22;
    l.drawImage(frontImg, 0, 0, L, L);
    l.restore();
  }
  // Pressing rings
  l.strokeStyle = 'rgba(255,255,255,0.06)';
  l.lineWidth = 1;
  for (let r = 70; r < 500; r += 9) {
    l.beginPath();
    l.arc(c, c, r, 0, Math.PI * 2);
    l.stroke();
  }
  l.strokeStyle = P.accent;
  l.lineWidth = 10;
  l.beginPath();
  l.arc(c, c, 478, 0, Math.PI * 2);
  l.stroke();
  l.lineWidth = 3;
  l.beginPath();
  l.arc(c, c, 438, 0, Math.PI * 2);
  l.stroke();

  l.fillStyle = P.accent;
  l.fillRect(56, c - 36, L - 112, 72);
  // spindle punch area
  l.fillStyle = 'rgba(0,0,0,0.25)';
  l.beginPath();
  l.arc(c, c, 46, 0, Math.PI * 2);
  l.fill();

  l.textAlign = 'center';
  l.textBaseline = 'alphabetic';
  l.fillStyle = P.textOnPrimary;
  fitFont(l, album.title, 'bold {px}px Georgia, serif', 54, 600);
  l.fillText(album.title, c, 262);
  l.font = '600 34px system-ui, sans-serif';
  l.fillText(album.artist.toUpperCase(), c, 320, 560);

  l.fillStyle = '#141210';
  l.font = 'bold 32px ui-monospace, monospace';
  l.textBaseline = 'middle';
  l.fillText('SIDE A', 250, c + 2);
  l.fillText('33⅓', 774, c + 2);

  l.textBaseline = 'alphabetic';
  l.fillStyle = P.textOnPrimary;
  l.font = '500 28px system-ui, sans-serif';
  album.tracks.slice(0, 4).forEach((t, i) => {
    l.fillText(`${t.number}. ${t.title}`, c, 640 + i * 46, 560);
  });

  l.font = 'bold 22px ui-monospace, monospace';
  l.fillStyle = P.textOnPrimary;
  l.globalAlpha = 0.8;
  drawArcText(l, `${album.label.toUpperCase()}  ·  ${album.catalogNo}  ·  STEREO`, c, c, 456, Math.PI / 2, true);
  drawArcText(l, `℗ ${album.year}  ·  MADE FOR VINYLFM 3D  ·  ALL RIGHTS RESERVED`, c, c, 456, -Math.PI / 2, false);
  l.globalAlpha = 1;

  const finish = getJacketFinishParams(album.jacketFinish);
  return {
    frontTexture: toTexture(fCanvas, true),
    backTexture: toTexture(bCanvas, true),
    spineTexture: toTexture(sCanvas, true),
    labelTexture: toTexture(lCanvas, true),
    jacketRoughness: finish.roughness,
    jacketClearcoat: finish.clearcoat,
  };
}

export interface NowPlayingTexturesBundle {
  frontTexture: THREE.CanvasTexture;
  labelTexture: THREE.CanvasTexture;
  palette: AlbumPalette;
}

const nowPlayingTexCache = new Map<string, NowPlayingTexturesBundle>();
const MAX_NOW_PLAYING_CACHE = 24;

/**
 * Builds (and caches) a print-realistic front sleeve texture + circular vinyl center label
 * for the CURRENTLY PLAYING TRACK (so playlists dynamically display each song's own real cover art!).
 */
export async function buildNowPlayingTrackTextures(
  coverUrl: string,
  trackTitle: string,
  trackArtist: string,
  album: AlbumRecord
): Promise<NowPlayingTexturesBundle> {
  const cacheKey = `${coverUrl}|${trackTitle}|${trackArtist}`;
  const cached = nowPlayingTexCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    nowPlayingTexCache.delete(cacheKey);
    nowPlayingTexCache.set(cacheKey, cached);
    return cached;
  }

  const img = coverUrl ? await loadSafeImage(coverUrl) : null;
  const P = img ? extractPaletteFromImage(img) : album.palette;

  // Front sleeve (1024²) with matching vinyl ring wear & spine crease
  const [fCanvas, f] = makeCanvas(1024, 1024);
  if (img) {
    f.drawImage(img, 0, 0, 1024, 1024);
  } else {
    const grad = f.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, P.primary);
    grad.addColorStop(1, P.secondary);
    f.fillStyle = grad;
    f.fillRect(0, 0, 1024, 1024);
    f.fillStyle = P.textOnPrimary;
    fitFont(f, trackTitle || album.title, 'bold {px}px Georgia, serif', 58, 860);
    f.fillText(trackTitle || album.title, 80, 760);
    f.fillStyle = P.accent;
    f.font = '600 30px system-ui, sans-serif';
    f.fillText(trackArtist || album.artist, 80, 820, 864);
  }

  f.save();
  f.globalCompositeOperation = 'soft-light';
  f.strokeStyle = 'rgba(255,255,255,0.12)';
  f.lineWidth = 22;
  f.filter = 'blur(12px)';
  f.beginPath();
  f.arc(512, 512, 486, 0, Math.PI * 2);
  f.stroke();
  f.restore();

  const edgeShade = f.createRadialGradient(512, 512, 380, 512, 512, 760);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(1, 'rgba(0,0,0,0.16)');
  f.fillStyle = edgeShade;
  f.fillRect(0, 0, 1024, 1024);

  const crease = f.createLinearGradient(0, 0, 30, 0);
  crease.addColorStop(0, 'rgba(255,255,255,0.14)');
  crease.addColorStop(0.4, 'rgba(0,0,0,0.14)');
  crease.addColorStop(1, 'rgba(0,0,0,0)');
  f.fillStyle = crease;
  f.fillRect(0, 0, 30, 1024);

  // Circular vinyl centre label (1024²) displaying the song's cover art & title
  const L = 1024;
  const c = L / 2;
  const [lCanvas, l] = makeCanvas(L, L);
  const lg = l.createRadialGradient(c, c, 20, c, c, c);
  lg.addColorStop(0, P.primary);
  lg.addColorStop(1, P.secondary);
  l.fillStyle = lg;
  l.fillRect(0, 0, L, L);

  if (img) {
    l.save();
    l.globalAlpha = 0.42;
    l.drawImage(img, 0, 0, L, L);
    l.restore();
    // Soft radial vignette so center typography pops cleanly over artwork
    const vg = l.createRadialGradient(c, c, 100, c, c, c);
    vg.addColorStop(0, 'rgba(10,10,12,0.34)');
    vg.addColorStop(0.75, 'rgba(10,10,12,0.48)');
    vg.addColorStop(1, 'rgba(10,10,12,0.72)');
    l.fillStyle = vg;
    l.fillRect(0, 0, L, L);
  }

  l.strokeStyle = P.accent;
  l.lineWidth = 10;
  l.beginPath();
  l.arc(c, c, 478, 0, Math.PI * 2);
  l.stroke();
  l.lineWidth = 3;
  l.beginPath();
  l.arc(c, c, 438, 0, Math.PI * 2);
  l.stroke();

  l.fillStyle = P.accent;
  l.fillRect(56, c - 34, L - 112, 68);

  l.fillStyle = 'rgba(0,0,0,0.28)';
  l.beginPath();
  l.arc(c, c, 46, 0, Math.PI * 2);
  l.fill();

  l.textAlign = 'center';
  l.textBaseline = 'alphabetic';
  l.fillStyle = '#ffffff';
  fitFont(l, trackTitle || album.title, 'bold {px}px Georgia, "PingFang SC", serif', 52, 600);
  l.fillText(trackTitle || album.title, c, 274);
  l.font = '600 32px system-ui, "PingFang SC", sans-serif';
  l.fillStyle = 'rgba(255,255,255,0.88)';
  l.fillText((trackArtist || album.artist).toUpperCase(), c, 330, 560);

  l.fillStyle = '#141210';
  l.font = 'bold 30px ui-monospace, monospace';
  l.textBaseline = 'middle';
  l.fillText('SIDE A', 250, c + 2);
  l.fillText('33⅓', 774, c + 2);

  l.textBaseline = 'alphabetic';
  l.fillStyle = 'rgba(255,255,255,0.86)';
  l.font = '600 28px system-ui, "PingFang SC", sans-serif';
  l.fillText(album.title, c, 675, 560);
  l.font = 'bold 22px ui-monospace, monospace';
  l.fillStyle = 'rgba(255,255,255,0.72)';
  drawArcText(l, `${album.label.toUpperCase()}  ·  ${album.catalogNo}  ·  STEREO`, c, c, 456, Math.PI / 2, true);
  drawArcText(l, `℗ ${album.year}  ·  MADE FOR VINYLFM 3D  ·  NOW SPINNING`, c, c, 456, -Math.PI / 2, false);

  const bundle: NowPlayingTexturesBundle = {
    frontTexture: toTexture(fCanvas, true),
    labelTexture: toTexture(lCanvas, true),
    palette: P,
  };

  if (nowPlayingTexCache.size >= MAX_NOW_PLAYING_CACHE) {
    const oldestKey = nowPlayingTexCache.keys().next().value;
    if (oldestKey) {
      const evicted = nowPlayingTexCache.get(oldestKey);
      nowPlayingTexCache.delete(oldestKey);
      evicted?.frontTexture.dispose();
      evicted?.labelTexture.dispose();
    }
  }
  nowPlayingTexCache.set(cacheKey, bundle);
  return bundle;
}
