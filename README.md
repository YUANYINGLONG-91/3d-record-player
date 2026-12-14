<div align="center">

# AURALIS — 3D Record Player & Hi-Fi Listening Room

**English** | [简体中文](./README.zh-CN.md)

[![Live Web Showcase](https://img.shields.io/badge/Live%20Web%20Showcase-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/3d-record-player/)
[![Download Windows Desktop](https://img.shields.io/badge/Download%20Desktop%20App-Windows%20.exe-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest)
[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*A high-precision Three.js 3D vinyl listening room and multi-platform music player — available as both an interactive **Web Showcase** and a standalone **Windows Desktop App** with direct in-app QR login (zero API setup).*

### Quick Links
- **Live Web App (GitHub Pages)**: https://yuanyinglong-91.github.io/3d-record-player/
- **Windows Desktop App (`.exe`)**: https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest

</div>

---

## Highlights

### 1. High-Precision 3D Listening Room & Record Shelf
- **Architectural Walnut Credenza**: Splayed tapered hardwood legs with brushed-brass ferrules, brass L-corner brackets, 6 engraved bay index plaques (`01 · CLASSICS` – `06 · CUSTOM`), recessed aluminum LED diffuser channels, and an 84-slat acoustic wood wall.
- **Vintage Hi-Fi Tube Amplifier**: Warm glowing vacuum tubes, rear transformers, rotary aluminum controls, and **dual audio-reactive backlit analog VU meters** whose 3D needles swing live to the music.
- **Flanking Studio Monitors & Headphone Stand**: Spiked stands with 2-way monitors featuring copper woofers that pulse subtly with bass energy, silk-dome tweeters, plus an elevated wall gallery ledge with articulated brass spotlights and tabletop open-back headphones.
- **Physical 180g Vinyl & Hollow Jacket Geometry**: 192-segment `LatheGeometry` LPs with custom GPU-procedural GLSL micro-grooves, radial bowtie anisotropic reflections, 1024px curved-text center labels, hollow 5-panel jackets with thumb-cut inner sleeves, and neighbor-parting hover physics.
- **Direct-Drive Turntable**: Brass stabilizer puck, 72-dot `InstancedMesh` stroboscope platter, pitch fader, cueing lever, S-shaped tonearm tracking live playback progress, and authentic vinyl crackle synthesis.
- **3 Material Themes & 3 Spatial Layouts**: Switch between **Walnut & Brass**, **Obsidian & Brushed Steel**, and **Nordic Birch & Silver**, across **Collector Rack**, **Gallery Wall**, and **Turntable Stage** modes.

### 2. Multi-Platform Music Accounts (Direct In-App QR Login)
- **NetEase Cloud Music (网易云音乐)**: Scan the QR code directly inside the Desktop App to sync personal playlists, saved albums, and recommendations — stream full tracks (up to Lossless FLAC / Hi-Res) with synced floating LRC lyrics.
- **QQ Music (QQ音乐)**: Scan QR directly (plus native QQ/WeChat login window fallback in Desktop) to import personal playlists, search songs, stream tracks, and view synced lyrics.
- **Spotify**: Connect via official OAuth 2.0 PKCE (loopback callback in Desktop, redirect flow in Web) to browse saved albums, playlists, and catalog search.
- **Zero Manual API Setup**: The Electron Desktop App embeds a private `127.0.0.1` music bridge automatically.

### 3. Prominent Online-First Search & 14 Iconic Real Albums
- **Online Song Search First**: Click the glowing top search bar (or press `/`) to immediately search millions of songs & albums across **Global (iTunes)**, **NetEase**, **QQ Music**, and **Spotify** — spin any track directly onto the 3D turntable or press it onto your shelf.
- **14 Iconic Default Records**: Pre-stocked with real classic albums (Daft Punk *Random Access Memories*, Pink Floyd *The Wall*, The Beatles *Abbey Road*, Miles Davis *Kind of Blue*, The Weeknd *After Hours*, Fleetwood Mac *Rumours*, Radiohead *In Rainbows*, Billie Eilish *HIT ME HARD AND SOFT*, Lana Del Rey *Born To Die*, Eason Chan *U 87*, Nirvana, Taylor Swift *Midnights*, David Tao *Black Tangerine*, Michael Jackson *Thriller*) with official high-res covers and playable audio previews.
- **Custom Upload & Drag-and-Drop**: Drop any album cover or upload local MP3/FLAC/WAV tracks to press your own custom vinyl editions (stored locally in IndexedDB).
- **Instant Bilingual UI (`EN / 中文`)**: Toggle seamlessly between English and Chinese from the top HUD.

---

## Web Showcase vs. Desktop App

| Capability | Web Showcase (GitHub Pages) | Windows Desktop App (`.exe`) |
| --- | :---: | :---: |
| High-Precision 3D Shelf, Tube Amp, VU Meters, Speakers & Turntable | ✅ | ✅ |
| 14 Iconic Real Albums + Playable Previews + Custom Upload | ✅ | ✅ |
| Online Song & Album Search (Global iTunes) | ✅ | ✅ |
| Spotify OAuth PKCE Login & Library Sync | ✅ | ✅ |
| **NetEase Cloud Music Direct QR Login & Full Streaming + Lyrics** | — | ✅ |
| **QQ Music Direct QR / WeChat Login & Streaming + Lyrics** | — | ✅ |

> **Download Desktop App**: Grab the portable `AURALIS-3D-Record-Player-2.0.0-win-x64.exe` from [GitHub Releases](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest) — double-click to launch, no installation required.

---

## Local Development

```bash
# Install dependencies
npm install

# Run Web Dev Server (includes embedded NetEase + QQ Music + iTunes middleware)
npm run dev

# Build Web Production Bundle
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

---

## Tech Stack

- **3D Engine**: Three.js (`0.176`), WebGL PBR + custom GLSL micro-groove shader, PMREM procedural studio HDRI, `InstancedMesh`
- **Frontend**: React 19, TypeScript 5.8, Vite 6, Lucide Icons, IndexedDB persistence
- **Audio**: Hybrid HTML5 Audio + Web Audio API (biquad warmth EQ, real-time `AnalyserNode` driving 3D VU meters & speaker woofer motion, procedural vinyl crackle)
- **Desktop**: Electron + `electron-builder` + embedded local bridge (`electron/services/musicServer.mjs`)
