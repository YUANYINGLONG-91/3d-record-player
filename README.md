<div align="center">

<img src="./build/icon.png" alt="AURALIS 3D Record Player Icon" width="96" height="96" />

# AURALIS v3.2 — Cinematic 3D Record Player & Hi-Fi Listening Room

**English** | [简体中文](./README.zh-CN.md)

[![Live Web Showcase](https://img.shields.io/badge/Live%20Web%20Showcase-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/3d-record-player/)
[![Download Desktop](https://img.shields.io/badge/Download%20Desktop-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-Rain%20Glass%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*A cinematic Three.js + GLSL 3D vinyl listening room & multi-platform music player — featuring a panoramic architectural window with **5 animated photorealistic vistas**, **custom user photo / live looping MP4 & WebM video background import**, **optical GLSL Rain-on-Glass refraction**, **HDR Selective Cinema Bloom**, a **4-track procedural ambient sound mixer**, hinged smoked-acrylic dust cover, real-time Nixie tube clock, live audio-reactive tube amp VU meters, one-click shelf poster export, and direct in-app QR login.*

### Quick Links
- **Live Web App (GitHub Pages)**: https://yuanyinglong-91.github.io/3d-record-player/
- **Desktop App Releases (Windows `.exe` / macOS `.dmg` / Linux `.AppImage`)**: https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest

<br />

<img src="./docs/assets/demo-showcase.gif" alt="AURALIS v3.0 3D Record Player Interactive Showcase" width="100%" />

</div>

---

## 5 Animated Photorealistic Window Worlds & Custom Video Import (v3.2)

| 🌃 Rainy Tokyo Jazz Loft (GLSL Rain-on-Glass & Bokeh) | 🌅 Malibu Golden Sunset (Shimmering Ocean & Sunbeams) |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="Rainy Tokyo Jazz Loft" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="Malibu Golden Sunset" width="100%" /> |

| ❄️ Nordic Snow Cabin (Aurora Borealis, 3D Snow & Hearth) | 🌿 Kyoto Sunny Courtyard (Daylight Bamboo & Arashiyama Hills) |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="Nordic Snow Cabin" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="Kyoto Sunny Courtyard" width="100%" /> |

| 🌆 Cyber Vinyl Bar (HDR Neon Frame & Megacity) | 🎛️ Scene Studio & 4-Track Ambient Sound Mixer |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="Cyber Vinyl Bar" width="100%" /> | <img src="./docs/assets/scene-studio-ui.png" alt="Scene Studio & 4-Track Ambient Sound Mixer" width="100%" /> |

| 💿 Turntable Dust Cover, Tube Amp, Nixie Clock & Pour-Over Coffee | 🖼️ One-Click Editorial 3D Shelf Poster (`1600×1260`) |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="Turntable, Tube Amp & Nixie Clock Closeup" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="Share 3D Vinyl Shelf Poster" width="100%" /> |

---

## Key Features

### 1. Panoramic Window Diorama & 5 Photorealistic Ray-Parallax Worlds
- **Architectural Mullioned Window & Pleated Curtains**: A full panoramic black-steel mullioned window carved cleanly into the slatted walnut back wall, framed by draped woven-linen curtains and twin brass suspension rods holding the 3-hero gallery ledge.
- **Exact Ray-Parallax Living Photography + Optical GLSL Rain-on-Glass**: Five high-resolution photographic exterior vistas animated in real time (rolling Pacific ocean waves & gliding seabirds, drifting Tokyo rain clouds & wet street traffic streaks, flowing Nordic aurora & dual-depth wind-blown snow, ground-anchored wind-swaying Kyoto bamboo & sunlit motes, rising neon canyon steam) projected via exact 3D camera ray-plane intersection.
- **Custom Background Import (Photos + Live Looping MP4 / WebM Videos)**: Import your own favorite photo or live looping `.mp4` / `.webm` video (e.g. Wallpaper Engine loops) right inside the Scene Studio panel — auto-adapts room lighting & curtain tint, supports toggling optical **Glass Rain FX** on top of any custom background, and persists locally via IndexedDB.
- **HDR Multisampled Selective Cinema Bloom**: True `HalfFloatType` MSAA `EffectComposer` + `UnrealBloomPass` + `OutputPass` tuned with a high luminance threshold so glowing vacuum tube filaments, Nixie clock digits, neon frame tubes, and the setting sun emit silky cinematic bloom while every album sleeve stays razor-sharp.

### 2. High-Detail Audiophile Hardware & Organic Living Room Props
- **Direct-Drive Turntable with Hinged Smoked-Acrylic Dust Cover**: Smoothly animates open/closed (`Scene Studio` toggle), paired with a crimson Moving-Coil cartridge, 72-dot `InstancedMesh` stroboscope platter, machined brass clamp, 45 RPM adapter puck, and live-tracking S-shaped tonearm.
- **AURALIS MODEL-88 Tube Amplifier**: Four clearcoated glass vacuum tubes with internal copper anode cages, brass guard rail, glowing tungsten filaments, braided speaker cables, and **dual audio-reactive analog VU meters**.
- **Living Room Craftsmanship**: Real-time glowing **Nixie Tube Clock** displaying your actual local time (`HH:MM`), **artisan stoneware pour-over coffee mug** with rising animated steam wisps, **mid-century satin-brass arc floor lamp**, and a **veined botanical indoor plant** swaying gently in the breeze.

### 3. 4-Track Procedural Web Audio Ambient Sound Mixer
- **Zero External Audio Files Required**: Independently blend **Vinyl Crackle**, **Window Rain**, **Crackling Fireplace Hearth**, and **LFO-Modulated Ocean Waves** (`0%–100%`) directly inside the Scene Studio popover — automatically preset per scene or freely mixed to craft your own study/coding/late-night soundscape.

### 4. Multi-Platform Streaming Accounts, Local FLAC/MP3 Drop & Share Poster
- **Auto-Sync Account Library**: Sign in via direct in-app QR code (**NetEase Cloud Music** / **QQ Music**) or OAuth 2.0 PKCE (**Spotify**) — your shelf automatically syncs your personal library, showcasing **Liked Music / Favorites** on the top spotlight rail.
- **Drag & Drop Local Music Folders**: Drop any local album folder (`.mp3`, `.flac`, `.wav`, `.m4a`) directly onto the 3D room — built-in zero-dependency ID3v2 & FLAC cover extraction presses your local album onto a 3D vinyl record automatically.
- **One-Click Editorial 3D Shelf Poster**: Export a `1600×1260` magazine-grade PNG poster of your live 3D listening room + Top 6 records (in **Obsidian Brass** or **Gallery Print** editions) with custom curator signature.
- **Desktop Daily-Driver UX**: System tray background playback, OS-level global hardware media keys (`Play/Pause`, `Next`, `Prev`), synced floating LRC lyrics, and instant `EN / 中文` bilingual switching.

---

## Web Showcase vs. Desktop App

| Capability | Web Showcase (GitHub Pages) | Desktop App (Win / macOS / Linux) |
| --- | :---: | :---: |
| 5 Living Panoramic Window Worlds + GLSL Rain-on-Glass + HDR Cinema Bloom | ✅ | ✅ |
| 4-Track Ambient Sound Mixer + Dust Cover + Nixie Clock + Tube Amp VU Meters | ✅ | ✅ |
| 14 Iconic Real Albums + Playable Previews + Local Folder Drag & Drop | ✅ | ✅ |
| Online Song & Album Search (Global iTunes) + Spotify OAuth PKCE + Share Poster | ✅ | ✅ |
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

## Disclaimer & License

- **Disclaimer**: This project is an open-source 3D WebGL/Three.js visualization and personal music listening interface built for educational and personal use. It does not host, crack, or redistribute any copyrighted audio files; all streams originate directly from your own local files or officially authorized accounts.
- **License**: Released under the [MIT License](./LICENSE). Contributions, issues, and feature ideas are warmly welcome!
