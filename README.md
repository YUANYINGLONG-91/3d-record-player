<div align="center">

<img src="./build/icon.png" alt="VinylFM Icon" width="96" height="96" />

# VinylFM — 3D Vinyl Record Player & Spatial Listening Room

**English** | [简体中文](./README.zh-CN.md)

[![Live Web Showcase](https://img.shields.io/badge/Live%20Web%20Showcase-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![Download Desktop](https://img.shields.io/badge/Download%20Desktop-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-Spatial%20Lyrics%20%2B%20Rain%20Glass-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*A tactile Three.js + GLSL 3D vinyl record player and personal Hi-Fi listening room. Browse your music library on a crafted walnut record credenza, drop the needle to unveil a monumental spinning 3D vinyl stage with spatial floating lyrics, look out over five living panoramic window worlds, and connect directly to NetEase Cloud Music, QQ Music, Spotify, or your local audio collection.*

### Quick Links
- **Live Web App (GitHub Pages)**: https://yuanyinglong-91.github.io/VinylFM/
- **Desktop Client Downloads (Windows `.exe` / macOS `.dmg` / Linux `.AppImage`)**: https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/vinyl-stage-v5.png" alt="VinylFM 3D Spinning Vinyl Stage & Spatial Floating Lyrics" width="100%" />

</div>

---

## Core Experience

### 1. Tactile 3D Vinyl Shelf & Hi-Fi Listening Room
- **Crafted Mid-Century Credenza**: Store and browse your albums and playlists across a high-precision 3D walnut & brushed-brass listening room complete with a direct-drive turntable, openable smoked dust cover, glowing vacuum-tube amplifier with live VU meters, real-time Nixie tube clock, studio monitors, and warm ambient lighting.
- **Unlimited Multi-Page Collection**: Sync hundreds of playlists and saved albums with smooth 15-per-page 3D shelf paging (`[` / `]`), pin up to 3 favorites to the Top Wall Hero Ledge, and manage, search, or jump to any record from the Library Drawer.
- **Natural Record Handling**: Click any record to pull it out and inspect the sleeve, slide the 180g colored/black LP out of its inner paper sleeve, or flip to the back tracklist. Right-clicking immediately returns the inspected record to its slot without interrupting playback.
- **Per-Song Real Artwork**: Playing tracks inside any playlist dynamically displays each individual song's real album artwork on the spinning vinyl disc, tabletop easel stand, and player bar while keeping the playlist cover intact on the shelf.

### 2. Playing Vinyl Stage & 3D Spatial Floating Lyrics
- **Seamless Stage Elevation**: Starting playback glides the camera smoothly upward into a wide starry vista — dissolving the back wall into a deep cover-tinted cosmos where a monumental 192-segment 3D spinning vinyl record rises with the song's large circular HD cover art, stroboscope rim, breathing resonance ring, and articulated chrome S-tonearm, while keeping the entire lower walnut shelf bright and directly clickable.
- **5-Layer Optical 3D Spatial Lyrics**: Curved widescreen 3D lyrics float directly in front of the spinning vinyl with feathered readability shadows, multi-tier Gaussian optical halation, live 3D syllable wave-lift, prismatic frontier glint, anamorphic progress flare, optical depth-of-field bokeh on surrounding lines, and a flowing 3D Star River.
- **Lyrics Studio (Full Customization)**: Open the 4-tab Lyrics Studio right from the player bar to pick from **5 one-click presets** (*Starlight Float*, *Radiant Shine*, *Liquid Glass*, *Cyber Glitch*, *Cinema Poetry*), switch among **6 motion styles** (including horizontal slice-tear & RGB-split **Cyber Glitch**), configure display lines (`1–7`), bilingual translation strategies, 3D position/scale/curve/DOF blur, tri-channel colors, **8 built-in fonts or local `.ttf/.otf/.woff2` uploads**, per-song timing calibration (`±5.0s`), and custom `.lrc` import.
- **Universal Lyrics & Transparent Desktop Overlay**: Supports NetEase & QQ official bilingual lyrics, local `.lrc` files in dropped folders, and automatic LRCLIB synced fallback. The Electron desktop client adds an always-on-top transparent floating lyrics window with live style & custom font sync, particle cinema FX, 3D line transitions, smooth auto-marquee scrolling, remembered window position, and global `Ctrl+Alt+L` click-through lock.

### 3. Living Panoramic Window Worlds & Ambient Mixer
- **5 Real-Video Window Scenes**: Switch between *Rainy Tokyo Jazz Loft*, *Malibu Golden Sunset*, *Nordic Snow Cabin*, *Kyoto Sunny Courtyard*, and *Cyber Vinyl Bar* — featuring live looping window footage, optical GLSL rain-on-glass refraction, and HDR selective cinema bloom.
- **Custom Window Backgrounds**: Import your own photos, `.mp4`, or `.webm` videos as the window view, with adjustable tint and optional rain glass overlay.
- **4-Track Ambient Sound Mixer**: Layer gentle vinyl crackle, rain, fireplace warmth, and cafe murmur independently alongside your music.

### 4. Multi-Platform Music & Local Library
- **Direct In-App QR Login (Desktop)**: Sign in directly inside the desktop app via QR code to **NetEase Cloud Music** and **QQ Music** with zero manual API setup, syncing your Liked Songs and playlists automatically.
- **Spotify, Online Search & Local Audio**: Connect Spotify (OAuth PKCE), search global songs and albums directly online (`/`), drag-and-drop local audio folders (`.mp3` / `.flac` / `.wav` + `.lrc`), or upload custom album artwork and vinyl finishes.
- **Editorial Shelf Poster**: Export a high-resolution `1600×1260` editorial poster of your 3D vinyl shelf in one click.

---

## Visual Showcase

| 🌃 Rainy Tokyo Jazz Loft (GLSL Rain-on-Glass) | 🌅 Malibu Golden Sunset (Live Ocean & Sunbeams) |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="Rainy Tokyo Jazz Loft" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="Malibu Golden Sunset" width="100%" /> |

| ❄️ Nordic Snow Cabin (Aurora & Snowfall) | 🌿 Kyoto Sunny Courtyard (Bamboo Grove) |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="Nordic Snow Cabin" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="Kyoto Sunny Courtyard" width="100%" /> |

| 🌆 Cyber Vinyl Bar (HDR Neon Megacity) | ✨ Playing 3D Vinyl Stage & Spatial Lyrics |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="Cyber Vinyl Bar" width="100%" /> | <img src="./docs/assets/vinyl-stage-v5.png" alt="Playing 3D Vinyl Stage & Spatial Floating Lyrics" width="100%" /> |

| 💿 Turntable, Tube Amp, Nixie Clock & Coffee | 🖼️ Editorial 3D Shelf Poster (`1600×1260`) |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="Turntable, Tube Amp & Nixie Clock Closeup" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="Share 3D Vinyl Shelf Poster" width="100%" /> |

---

## Web Showcase vs. Desktop App

| Capability | Web Showcase (GitHub Pages) | Desktop App (Win / macOS / Linux) |
| --- | :---: | :---: |
| 3D Vinyl Listening Room, Playing Vinyl Stage & 5-Layer Spatial Lyrics | ✅ | ✅ |
| 5 Living Panoramic Window Worlds + Custom Video Import + GLSL Rain + HDR Bloom | ✅ | ✅ |
| 4-Track Ambient Sound Mixer + Dust Cover + Nixie Clock + Tube Amp VU Meters | ✅ | ✅ |
| Multi-Page 3D Shelf + Library Manager + Pin Top 3 + Real Per-Song Covers | ✅ | ✅ |
| Global Online Search + Spotify OAuth + Local Folder Drop + Shareable Poster | ✅ | ✅ |
| **NetEase Cloud Music Direct QR Login + Lossless Streaming + Official Lyrics** | — | ✅ |
| **QQ Music Direct QR / WeChat Login + Streaming + Official Lyrics** | — | ✅ |
| **Transparent Always-On-Top Floating Desktop Lyrics + Click-Through Lock** | — | ✅ |
| **System Tray Background Playback & Global Hardware Media Keys** | — | ✅ |

---

## Local Development

```bash
# Install dependencies
npm install

# Run Web Dev Server (with embedded NetEase, QQ Music & iTunes proxy middleware)
npm run dev

# Build Web Production Bundle
npm run build

# Launch Electron Desktop App locally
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
| `Esc` | Close drawers or return inspected record |
| `←` / `→` | Step through records while inspecting |
| `Right-Click` while inspecting | Return inspected record to shelf without interrupting playback |
| `Ctrl+Alt+L` (Desktop) | Lock / unlock transparent desktop lyrics click-through globally |
| `Drag / Scroll` | Orbit & zoom the 3D listening room |

---

## License

MIT © [YUANYINGLONG-91](https://github.com/YUANYINGLONG-91)
