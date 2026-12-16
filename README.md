<div align="center">

<img src="./build/icon.png" alt="VinylFM Icon" width="96" height="96" />

# VinylFM v4.0 — 3D Vinyl Record Player & Hi-Fi Listening Room

**English** | [简体中文](./README.zh-CN.md)

[![Live Web Showcase](https://img.shields.io/badge/Live%20Web%20Showcase-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![Download Desktop](https://img.shields.io/badge/Download%20Desktop-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-Rain%20Glass%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*Your personal Three.js + GLSL 3D vinyl listening room & multi-platform music player — featuring **5 seamless-looping live video panoramic window worlds**, **custom photo / MP4 & WebM background import**, **3-mode synced lyrics** (Cinema Subtitle Ribbon, Liquid-Glass Vinyl Lyric Stage & Electron Transparent Floating Desktop Lyrics), **real per-song cover art inside playlists**, **unlimited multi-page 3D shelf + full Library Manager**, **optical GLSL Rain-on-Glass refraction**, **HDR Selective Cinema Bloom**, a **4-track ambient sound mixer**, and direct in-app QR login for NetEase Cloud Music & QQ Music.*

### Quick Links
- **Live Web App (GitHub Pages)**: https://yuanyinglong-91.github.io/VinylFM/
- **Desktop App Releases (Windows `.exe` / macOS `.dmg` / Linux `.AppImage`)**: https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/demo-showcase.gif" alt="VinylFM 3D Vinyl Listening Room Interactive Showcase" width="100%" />

</div>

---

## What's New in VinylFM v4.0

- **Brand Evolution (`VinylFM`)**: Memorable, indie-first identity across Web, Desktop `.exe`, 3D tube amp nameplate (`VINYLFM MODEL-88`), editorial posters, and System Tray.
- **3-Mode Synced Lyrics + Universal Lyric Sources**:
  - **Mode 1 — Cinema Subtitle Ribbon** (default): compact luminous progress subtitle bar nestled cleanly above the bottom player — zero obstruction of 3D covers or window view.
  - **Mode 2 — Liquid-Glass Vinyl Lyric Stage**: full-screen MineRadio / Apple Music style stage over the moving window video with spinning LP disc, real track cover art, distance-blurred scrolling lyrics, click-to-seek, translation & font-size toggles.
  - **Mode 3 — Floating Transparent Desktop Lyrics** (Electron Desktop): always-on-top frameless desktop lyrics window with hover transport toolbar and click-through lock (unlockable from System Tray).
  - **4-Tier Universal Lyrics**: NetEase & QQ official lyrics + bilingual translations, local `.lrc` sibling files in dropped folders, and free **LRCLIB** synced LRC fallback for Spotify, iTunes, and local audio.
- **Real Per-Song Album Artwork Inside Playlists**: Playing any track from a NetEase, QQ Music, or Spotify playlist dynamically swaps the **standalone 3D Turntable Easel Stand**, **spinning LP center label**, **bottom player thumbnail**, **Lyric Stage**, and **tracklist thumbnails** to THAT SONG'S actual album artwork while keeping the playlist sleeve untouched in its shelf slot.
- **Unlimited Multi-Page 3D Shelf & Full Library Manager**: Removed the 15-record sync cap — sync up to 150+ playlists & saved albums with instant lazy track hydration, smooth **15-per-page 3D shelf paging** (`‹ Page 1 / N ›` + `[` / `]` hotkeys), **Pin up to 3 favorites** to the Top Wall Hero Ledge, and a **Library Drawer** to filter, search, pin, reorder, and jump straight to any shelf page.
- **Fixed-Slot 3D Layout + Direct Play-to-Easel Docking**: Playing or inspecting a record no longer shifts neighboring albums across bays; clicking Play immediately flies the sleeve smoothly onto the standalone brass easel stand next to the turntable, and right-clicking while inspecting puts the record straight back on the shelf without interrupting music.
- **Native `1.0×` Live Window Video & Local Range Streaming**: Restored natural `1.0×` playback speed across all 5 real `.mp4` window worlds and added HTTP `206 Partial Content` streaming in the Electron server so local videos play smoothly from frame one.

---

## 5 Real Live-Video Panoramic Window Worlds

| 🌃 Rainy Tokyo Jazz Loft (GLSL Rain-on-Glass & Bokeh) | 🌅 Malibu Golden Sunset (Live Ocean Waves & Sunbeams) |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="Rainy Tokyo Jazz Loft" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="Malibu Golden Sunset" width="100%" /> |

| ❄️ Nordic Snow Cabin (Aurora Borealis, Snowfall & Hearth) | 🌿 Kyoto Sunny Courtyard (Daylight Bamboo Grove) |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="Nordic Snow Cabin" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="Kyoto Sunny Courtyard" width="100%" /> |

| 🌆 Cyber Vinyl Bar (HDR Neon Frame & Megacity) | 🎤 Liquid-Glass Vinyl Lyric Stage (Mode 2) |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="Cyber Vinyl Bar" width="100%" /> | <img src="./docs/assets/lyric-stage.png" alt="Vinyl Lyric Stage" width="100%" /> |

| 💿 Turntable Dust Cover, Tube Amp, Nixie Clock & Coffee | 🖼️ Editorial 3D Shelf Poster (`1600×1260`) |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="Turntable, Tube Amp & Nixie Clock Closeup" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="Share 3D Vinyl Shelf Poster" width="100%" /> |

---

## Web Showcase vs. Desktop App

| Capability | Web Showcase (GitHub Pages) | Desktop App (Win / macOS / Linux) |
| --- | :---: | :---: |
| 5 Living Panoramic Window Worlds + Custom Video Import + GLSL Rain + HDR Bloom | ✅ | ✅ |
| 4-Track Ambient Sound Mixer + Dust Cover + Nixie Clock + Tube Amp VU Meters | ✅ | ✅ |
| Multi-Page 3D Shelf + Library Manager + Pin Top 3 + Real Per-Song Covers | ✅ | ✅ |
| 3-Mode Synced Lyrics (Subtitle Ribbon + Vinyl Lyric Stage + LRCLIB + `.lrc`) | ✅ | ✅ |
| Online Search (Global iTunes) + Spotify OAuth PKCE + Local Folder Drop + Poster | ✅ | ✅ |
| **NetEase Cloud Music Direct QR Login + Full Lossless Streaming + Official Lyrics** | — | ✅ |
| **QQ Music Direct QR / WeChat Login + Streaming + Official Lyrics** | — | ✅ |
| **Transparent Always-On-Top Floating Desktop Lyrics + Click-Through Lock** | — | ✅ |
| **System Tray Background Playback & Global Hardware Media Keys** | — | ✅ |

---

## Local Development

```bash
# Install dependencies
npm install

# Run Web Dev Server (includes embedded NetEase + QQ Music + iTunes middleware)
npm run dev

# Build Code-Split Web Production Bundle
npm run build

# Launch Electron Desktop Client locally
npm run desktop

# Package portable Windows .exe into release/
npm run desktop:build
```

---

## Keyboard & Mouse Controls

| Input | Action |
| --- | --- |
| `/` | Open Online Song & Album Search |
| `[` / `]` | Flip 3D Shelf to Previous / Next Page |
| `Space` | Play / Pause Turntable |
| `Esc` | Exit Lyric Stage / close drawers / return inspected record |
| `←` / `→` | Step through records while inspecting |
| `Right-Click` while inspecting | Return inspected record to shelf without interrupting playback |
| `Drag / Scroll` | Orbit & zoom the 3D listening room |

---

## License

MIT © [YUANYINGLONG-91](https://github.com/YUANYINGLONG-91)
