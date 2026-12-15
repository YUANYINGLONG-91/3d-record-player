import type { AlbumRecord } from '../types/album';
import { loadSafeImage } from '../three/ProceduralTextures';

export type PosterStyle = 'dark-espresso' | 'gallery-cream';

export interface PosterOptions {
  snapshotDataUrl: string;
  albums: AlbumRecord[];
  curatorName: string;
  headline: string;
  style: PosterStyle;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

/**
 * Composes a 1600x1260 museum-grade shareable poster featuring the user's live 3D vinyl listening room
 * and their top 6 curated/synced records (including Liked Music & Favorites).
 */
export async function generateShelfPoster(opts: PosterOptions): Promise<string> {
  const W = 1600;
  const H = 1260;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const isDark = opts.style === 'dark-espresso';
  const bg = isDark ? '#110e0c' : '#f4ede1';
  const cardBg = isDark ? '#191411' : '#fbf7ef';
  const fg = isDark ? '#f5efe6' : '#1b1510';
  const muted = isDark ? '#a89c8e' : '#6f6356';
  const accent = isDark ? '#e4a744' : '#a86919';
  const border = isDark ? 'rgba(228, 167, 68, 0.34)' : 'rgba(130, 86, 28, 0.28)';

  // 1. Editorial Background + Subtle Paper / Grain Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  if (isDark) {
    bgGrad.addColorStop(0, '#18130f');
    bgGrad.addColorStop(0.55, '#100d0b');
    bgGrad.addColorStop(1, '#090706');
  } else {
    bgGrad.addColorStop(0, '#faf4e8');
    bgGrad.addColorStop(1, '#ece2d0');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Double archival print framing lines
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(27,21,16,0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  // 2. Top Magazine Masthead
  const now = new Date();
  const issueDate = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Mini gold vinyl mark on top-left
  ctx.save();
  ctx.translate(88, 92);
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? '#1c1713' : '#1b1510';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = accent;
  ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('AURALIS  ·  3D HI-FI LISTENING ROOM', 124, 83);

  ctx.fillStyle = fg;
  ctx.font = '700 30px Georgia, "Times New Roman", serif';
  ctx.fillText(truncateText(ctx, opts.headline || 'My 3D Vinyl Sanctuary', 880), 124, 118);

  // Right metadata stamp
  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  const curatorLabel = opts.curatorName.trim()
    ? `CURATED BY ${opts.curatorName.trim().toUpperCase()}`
    : 'COLLECTOR ARCHIVE EDITION';
  ctx.fillText(truncateText(ctx, curatorLabel, 460), W - 66, 86);

  ctx.fillStyle = muted;
  ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${opts.albums.length} VINYL RECORDS  ·  ISSUE ${issueDate}`, W - 66, 114);
  ctx.textAlign = 'left';

  // 3. Framed 3D Listening Room Hero Capture
  const heroX = 66;
  const heroY = 146;
  const heroW = W - 132; // 1468
  const heroH = 708;

  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(28, 18, 10, 0.22)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 18);
  ctx.fillStyle = '#0d0b09';
  ctx.fill();
  ctx.restore();

  const heroImg = await loadSafeImage(opts.snapshotDataUrl);
  ctx.save();
  drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 18);
  ctx.clip();
  if (heroImg) {
    // Cover-fit preserving aspect ratio cleanly
    const imgRatio = heroImg.width / Math.max(1, heroImg.height);
    const boxRatio = heroW / heroH;
    let dw = heroW;
    let dh = heroH;
    let dx = heroX;
    let dy = heroY;
    if (imgRatio > boxRatio) {
      dw = heroH * imgRatio;
      dx = heroX - (dw - heroW) / 2;
    } else {
      dh = heroW / imgRatio;
      dy = heroY - (dh - heroH) / 2;
    }
    ctx.drawImage(heroImg, dx, dy, dw, dh);
  }
  ctx.restore();

  // Subtle brass inner border around 3D frame
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 18);
  ctx.stroke();

  // 4. Bottom "ON THE SHELF" Featured Top 6 Album Sleeves
  const stripY = heroY + heroH + 30;
  ctx.fillStyle = accent;
  ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('★  FEATURED ROTATION  ·  TOP 6 ON THE SHELF', heroX, stripY);

  const topSix = opts.albums.slice(0, 6);
  const coverImages = await Promise.all(topSix.map((a) => loadSafeImage(a.coverUrl)));

  const gap = 22;
  const cols = 6;
  const itemW = Math.floor((heroW - gap * (cols - 1)) / cols); // ~226px
  const thumbSize = itemW - 20;
  const cardTop = stripY + 18;
  const cardH = thumbSize + 66;

  topSix.forEach((alb, i) => {
    const x = heroX + i * (itemW + gap);
    drawRoundedRect(ctx, x, cardTop, itemW, cardH, 12);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.strokeStyle = i === 0 ? accent : border;
    ctx.lineWidth = i === 0 ? 1.8 : 1;
    ctx.stroke();

    const imgX = x + 10;
    const imgY = cardTop + 10;
    ctx.save();
    drawRoundedRect(ctx, imgX, imgY, thumbSize, thumbSize, 7);
    ctx.clip();
    const img = coverImages[i];
    if (img) {
      ctx.drawImage(img, imgX, imgY, thumbSize, thumbSize);
    } else {
      ctx.fillStyle = alb.palette.primary || '#2a221c';
      ctx.fillRect(imgX, imgY, thumbSize, thumbSize);
    }
    ctx.restore();

    // Small index badge in top-left of cover
    drawRoundedRect(ctx, imgX + 6, imgY + 6, i === 0 ? 54 : 30, 20, 6);
    ctx.fillStyle = i === 0 ? 'rgba(228, 167, 68, 0.94)' : 'rgba(14, 11, 9, 0.8)';
    ctx.fill();
    ctx.fillStyle = i === 0 ? '#16100a' : '#f4efe6';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(i === 0 ? '★ #01' : `0${i + 1}`, imgX + 12, imgY + 20);

    // Title & Artist
    ctx.fillStyle = fg;
    ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(truncateText(ctx, alb.title, itemW - 20), imgX, imgY + thumbSize + 24);

    ctx.fillStyle = muted;
    ctx.font = '500 13px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(truncateText(ctx, alb.artist, itemW - 20), imgX, imgY + thumbSize + 44);
  });

  // 5. Minimal Open-Source Attribution Footer
  const footerY = H - 48;
  ctx.fillStyle = muted;
  ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('AURALIS 3D RECORD PLAYER  ·  THREE.JS HI-FI VINYL LISTENING ROOM', heroX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.fillText('github.com/YUANYINGLONG-91/3d-record-player', W - 66, footerY);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
