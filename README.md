<div align="center">

<img src="./build/icon.png" alt="AURALIS 3D Record Player Icon" width="96" height="96" />

# AURALIS — 3D Record Player & Hi-Fi Listening Room

**English** | [简体中文](./README.zh-CN.md)

[![Live Web Showcase](https://img.shields.io/badge/Live%20Web%20Showcase-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/3d-record-player/)
[![Download Desktop](https://img.shields.io/badge/Download%20Desktop-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*A high-precision Three.js 3D vinyl listening room & multi-platform music player — featuring GPU-procedural 180g vinyl grooves, live audio-reactive tube amp VU meters, rainy-night ambiance, one-click shelf poster sharing, local FLAC/MP3 folder drop, and direct in-app QR login (zero API setup).*

### Quick Links
- **Live Web App (GitHub Pages)**: https://yuanyinglong-91.github.io/3d-record-player/
- **Desktop App Releases (Windows `.exe` / macOS `.dmg` / Linux `.AppImage`)**: https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest

<br />

<img src="./docs/assets/demo-showcase.gif" alt="AURALIS 3D Record Player Interactive Showcase" width="100%" />

</div>

---

## Visual Showcase

| Direct-Drive Turntable, Tube Amp & Live VU Meters | Rainy Midnight Mode + Procedural Rain Audio |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="Turntable and Tube Amp Closeup" width="100%" /> | <img src="./docs/assets/rainy-midnight.png" alt="Rainy Midnight Ambiance" width="100%" /> |

| Neon Vinyl Bar Lighting Mode | One-Click 3D Shelf Editorial Poster |
| :---: | :---: |
| <img src="./docs/assets/neon-vinyl-bar.png" alt="Neon Vinyl Bar Mode" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="Share 3D Vinyl Shelf Poster" width="100%" /> |

<details>
<summary><strong>View Full-Resolution 3D Listening Room Overview</strong></summary>
<br />
<img src="./docs/assets/hero-overview.png" alt="AURALIS Full Hi-Fi Listening Room" width="100%" />
</details>

---

## Key Features

### 1. High-Precision 3D Hi-Fi Listening Room
- **Full-Width 3-Hero Top Gallery Ledge**: Three spotlight-illuminated hero slots (`★ LIKED MUSIC`, `★ FAVORITES`, `★ FEATURED`) plus 6 spacious face-forward credenza bays where every single album cover is instantly recognizable at a glance.
- **Vintage Hi-Fi Tube Amplifier**: Four clearcoated glass vacuum tubes with internal copper anode cages, getter caps, glowing tungsten filaments, chrome power toggle, braided cloth speaker cables, and **dual audio-reactive analog VU meters** swinging live to the music.
- **Direct-Drive Turntable & Studio Acoustics**: Machined platter with 72-dot `InstancedMesh` stroboscope, brass stabilizer clamp, 45 RPM adapter puck, S-shaped tonearm tracking live playback, velvet vinyl brush, woven herringbone acoustic rug, hardwood floorboards, and flanking 2-way studio monitors with bass-pulsing copper woofers.
- **Physical 180g Vinyl & Satin Jackets**: 192-segment `LatheGeometry` LPs with custom GLSL micro-grooves, radial bowtie anisotropic reflections, 1024px curved center labels, hollow 5-panel jackets, and tactile hover physics.

### 2. Immersive Room Ambiance & Shareable Shelf Poster
- **3 Atmospheric Room Modes**: Switch live between **Warm Golden Studio**, **Rainy Midnight** (falling 3D rain streaks + real-time procedural stereo Web Audio rain synthesizer), and **Neon Vinyl Bar** (glowing neon wall tube & cyan cabinet wash) — ideal as a cozy desk/study companion.
- **One-Click Editorial Shelf Poster**: Capture your live 3D listening room + Top 6 records into a 1600×1260 magazine-grade PNG poster (in **Obsidian Brass** or **Gallery Print** editions) with custom curator signature — ready to download or copy straight to clipboard.

### 3. Multi-Platform Accounts & Instant Local Album Drop
- **Auto-Sync Account Library**: Sign in via direct in-app QR code (**NetEase Cloud Music** / **QQ Music**) or OAuth 2.0 PKCE (**Spotify**) — your shelf automatically updates with your personal library, putting **Liked Music / Favorites** right onto the prominent top spotlight ledge.
- **Drag & Drop Entire Local Music Folders**: Drop any local album folder (`.mp3`, `.flac`, `.wav`, `.m4a`) directly onto the 3D room — built-in zero-dependency ID3v2 & FLAC cover art extraction presses your local album onto a 3D vinyl record and drops the needle automatically.
- **Prominent Online-First Search**: Press `/` or click the glowing center search pill to search songs & albums across **Global (iTunes)**, **NetEase**, **QQ Music**, and **Spotify**.
- **Desktop Daily-Driver UX**: System tray background playback, OS-level global media keys (`Play/Pause`, `Next`, `Prev`), synced floating LRC lyrics, and instant `EN / 中文` bilingual switching.

---

## Web Showcase vs. Desktop App

| Capability | Web Showcase (GitHub Pages) | Desktop App (Win / macOS / Linux) |
| --- | :---: | :---: |
| High-Precision 3D Listening Room, Tube Amp, VU Meters & Turntable | ✅ | ✅ |
| 14 Iconic Real Albums + Playable Previews + Local Folder Drag & Drop | ✅ | ✅ |
| Rainy Midnight + Neon Bar Modes + Procedural Rain Audio + Share Poster | ✅ | ✅ |
| Online Song & Album Search (Global iTunes) & Spotify OAuth PKCE | ✅ | ✅ |
| **NetEase Cloud Music Direct QR Login + Full FLAC Streaming + Lyrics** | — | ✅ |
| **QQ Music Direct QR / WeChat Login + Streaming + Lyrics** | — | ✅ |
| **System Tray Playback & Global Hardware Media Keys** | — | ✅ |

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

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Open Online Song & Album Search |
| `Space` | Play / Pause Turntable |
| `Esc` | Close modal or return inspected record to shelf |
| `←` / `→` | Step through records while inspecting |
| `Drag / Scroll` | Orbit & zoom the 3D listening room |
| `Double-click LP` | Immediately place record onto the turntable |
| `Media Keys` | Play/Pause & Skip tracks globally (Desktop) |

---

## Roadmap

- [x] High-precision 3D Hi-Fi listening room, tube amp VU meters, studio monitors & acoustic rug
- [x] Direct in-app QR login (NetEase / QQ Music) + Spotify PKCE with auto-synced hero shelf
- [x] Rainy Midnight 3D rain + procedural rain audio & Neon Vinyl Bar ambiance
- [x] One-click 1600×1260 Editorial 3D Shelf Poster export
- [x] Local MP3/FLAC folder drag-and-drop with ID3/FLAC cover extraction
- [x] Automated cross-platform CI releases (Windows / macOS / Linux)
- [ ] Optional floating transparent desktop lyrics widget
- [ ] Custom 3D room wall art & interactive tonearm drag-to-seek

---

## Star History

<a href="https://star-history.com/#YUANYINGLONG-91/3d-record-player&Date">
  <img src="https://api.star-history.com/svg?repos=YUANYINGLONG-91/3d-record-player&type=Date&theme=dark" alt="Star History Chart" width="100%" />
</a>

---

## Disclaimer & License

- **Disclaimer**: This project is an open-source 3D WebGL/Three.js visualization and personal music listening interface built for educational and personal use. It does not host, crack, or redistribute any copyrighted audio files; all streams originate directly from your own local files or officially authorized accounts.
- **License**: Released under the [MIT License](./LICENSE). Contributions, issues, and feature ideas are warmly welcome!
