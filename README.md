<div align="center">

<img src="./build/icon.png" alt="VinylFM Icon" width="96" height="96" />

# VinylFM v5.0 — 3D Vinyl Record Player & Spatial Lyrics Stage

**English** | [简体中文](./README.zh-CN.md)

[![Live Web Showcase](https://img.shields.io/badge/Live%20Web%20Showcase-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![Download Desktop](https://img.shields.io/badge/Download%20Desktop-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-Rain%20Glass%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*Your personal Three.js + GLSL 3D vinyl listening room & multi-platform music player — featuring a **cinematic Playing Vinyl Stage** (elevating the camera to unveil a monumental 3D spinning 180g turntable LP & ultra-HD real-song jacket above your clickable walnut credenza), **MineRadio-inspired 3D GLSL Spatial Floating Lyrics**, **5 seamless-looping live video panoramic window worlds**, **custom photo / MP4 & WebM background import**, **real per-song cover art inside playlists**, **unlimited multi-page 3D shelf + full Library Manager**, **optical GLSL Rain-on-Glass refraction**, **HDR Selective Cinema Bloom**, a **4-track ambient sound mixer**, and direct in-app QR login for NetEase Cloud Music & QQ Music.*

### Quick Links
- **Live Web App (GitHub Pages)**: https://yuanyinglong-91.github.io/VinylFM/
- **Desktop App Releases (Windows `.exe` / macOS `.dmg` / Linux `.AppImage`)**: https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/vinyl-stage-v5.png" alt="VinylFM v5.0 Elevated 3D Spinning Vinyl Stage & Spatial Floating Lyrics" width="100%" />

</div>

---

## What's New in VinylFM v5.0

- **Cinematic Playing Vinyl Stage (Auto Camera Elevation + Seamless Room-to-Stage Morph)**:
  - The moment a song starts playing, the camera smoothly elevates and pulls back — keeping the **entire lower 3D walnut credenza and all 12 records crisp, brightly lit, and directly clickable**, while the back wall and live window gracefully dissolve into a deep velvet cover-palette cosmos.
  - A **monumental 192-segment spinning 3D vinyl platter** (machined stroboscope dots, satin-brass stabilizer clamp, articulated chrome S-tonearm + crimson MC cartridge, and anisotropic micro-groove sheen) rises alongside the **ultra-HD real-song album jacket**.
  - **Effortless Return & 1-Click Mode Toggle**: Clicking any shelf record mid-playback smoothly glides the camera back down to inspect (without pausing music!), **right-clicking** returns the record and floats back up into the Vinyl Stage, and pausing seamlessly restores the sunlit/rainy panoramic window room. Prefer the classic window room while playing? Toggle **`Stage` / `Window`** anytime right from the bottom bar.
- **MineRadio-Inspired 3D GLSL Spatial Floating Lyrics**:
  - Zero obstructing panels or frosted overlays: lyrics float directly inside 3D Three.js space in a golden-ratio band cleanly between the spinning vinyl sculpture and the credenza shelf.
  - Custom GLSL shader renders a **crisp pure-white glyph core** with neutral outer readability shadow, smooth left-to-right **luminous warm-gold sweep progress**, audio-reactive solar bloom halo, and cycleable **`3D Lyrics` (3-line) / `1-Line` / `5-Line` / `Off`** density modes.
  - Electron desktop transparent floating lyrics upgraded to match the pure-white-core + neutral-shadow visual baseline (with click-through lock & hover transport toolbar).
- **Intuitive Non-Interrupting Right-Click Return**:
  - Right-clicking anywhere on the 3D scene or right-hand inspector drawer while an album is pulled out immediately returns it to its shelf slot **without ever interrupting or switching the currently playing track**.
- **Built-in v4.0 Core Engine Retained**:
  - **Real per-song album covers** inside NetEase / QQ Music / Spotify playlists, **unlimited multi-page 3D shelf (15/page)** + `Library Drawer` + **Pin Top 3 Hero Ledge**, **4-tier synced lyrics** (NetEase, QQ, local `.lrc`, LRCLIB), and **5 native `1.0×` live-video panoramic window worlds** with HTTP `206` Range streaming.

---

## 5 Real Live-Video Panoramic Window Worlds

| 🌃 Rainy Tokyo Jazz Loft (GLSL Rain-on-Glass & Bokeh) | 🌅 Malibu Golden Sunset (Live Ocean Waves & Sunbeams) |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="Rainy Tokyo Jazz Loft" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="Malibu Golden Sunset" width="100%" /> |

| ❄️ Nordic Snow Cabin (Aurora Borealis, Snowfall & Hearth) | 🌿 Kyoto Sunny Courtyard (Daylight Bamboo Grove) |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="Nordic Snow Cabin" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="Kyoto Sunny Courtyard" width="100%" /> |

| 🌆 Cyber Vinyl Bar (HDR Neon Frame & Megacity) | ✨ Playing 3D Vinyl Stage & Spatial Floating Lyrics |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="Cyber Vinyl Bar" width="100%" /> | <img src="./docs/assets/vinyl-stage-v5.png" alt="Playing 3D Vinyl Stage & Spatial Floating Lyrics" width="100%" /> |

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
| Playing 3D Vinyl Stage + MineRadio 3D GLSL Spatial Floating Lyrics + LRCLIB + `.lrc` | ✅ | ✅ |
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
