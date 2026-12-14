<div align="center">

# AURALIS — 3D Vinyl Record Shelf & Listening Room

**English** | [简体中文](./README.zh-CN.md)

An interactive, high-precision 3D vinyl record showcase, NetEase Cloud Music player, and direct-drive turntable listening room built with **Three.js**, **React**, and **TypeScript**.

**Live Site:** [https://yuanyinglong-91.github.io/vinyl-3d-shelf/](https://yuanyinglong-91.github.io/vinyl-3d-shelf/)

</div>

---

## Features

- **NetEase Cloud Music Integration (MineRadio-Inspired Real Music Player)**
  - **QR Code Scan Login** (official NetEase Cloud Music mobile app) & **Cookie (`MUSIC_U`) Login**.
  - **One-Click Shelf Sync**: Turn your NetEase Playlists, Liked Songs, Saved Albums, Daily Recommendations, and NetEase Search results into physical 3D vinyl records on your shelf.
  - **Full-Track Streaming & Synced Lyrics**: Stream full songs with selectable audio quality (`Standard`, `Higher`, `EXHigh 320k`, `Lossless FLAC`, `Hi-Res`) and toggle a MineRadio-style floating synced LRC lyrics stage over the 3D listening room.
  - **Queue & Playback Modes**: Automatic continuous track progression across an album/playlist with `Play In Order`, `Repeat Album`, `Repeat Track`, and `Shuffle` modes, plus subtle **audio-reactive credenza LED lighting**.
- **High-Precision 3D Vinyl & Direct-Drive Turntable**
  - **192-segment `LatheGeometry` 12" 180g LP** with GPU-procedural anti-aliased micro-grooves, glossy inter-track spacer rings, dead-wax run-out area, and physically accurate radial ("bowtie") anisotropy via custom GLSL `onBeforeCompile`.
  - **Hollow 5-panel LP jacket** with open right pocket, die-cut paper inner sleeve, readable spines, auto-generated back cover tracklists & barcodes, and 1024px curved-typography center labels.
  - **Direct-Drive Turntable** with machined aluminum platter, dual-row 72-dot `InstancedMesh` stroboscope rim, brass stabilizer clamp puck, strobe prism light, 33/45 RPM indicators, pitch fader, S-shaped chrome tonearm, and moving-coil cartridge tracking live progress at `33⅓ RPM`.
- **Multi-Track Local Album Upload & Global Catalog Search**
  - Upload custom cover art, optional back cover, and **multiple local audio files (`MP3 / FLAC / WAV / M4A / OGG`)** at once to press a complete local album onto a 3D vinyl record.
  - Built-in **Apple Music / iTunes & MusicBrainz** global album search works even on static GitHub Pages.
  - Instant **English / 中文** UI language toggle right in the top navigation bar.

---

## Running Locally (Zero-Setup NetEase Bridge Included)

When you run locally, Vite mounts an embedded NetEase Cloud Music API bridge at `/ncm` automatically — just open the app, click **NetEase Music**, and scan the QR code:

```bash
npm install
npm run dev
```

## Using NetEase Cloud Music on GitHub Pages

Because GitHub Pages serves static files only, NetEase EAPI signing requires an API bridge. You can either:

1. **Run the included local bridge** on your machine while visiting [https://yuanyinglong-91.github.io/vinyl-3d-shelf/](https://yuanyinglong-91.github.io/vinyl-3d-shelf/):
   ```bash
   npm run ncm-server
   ```
   Then click **NetEase Music → Connect** (`http://127.0.0.1:3000`).
2. **Or connect any self-hosted HTTPS `NeteaseCloudMusicApi`** instance (e.g., deployed to Vercel / Zeabur / Render) in the API Bridge input inside the **NetEase Music** studio modal.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Open Shelf & Online Search |
| `Esc` | Close modal or return inspected album to shelf |
| `Space` | Play / Pause turntable |
| `←` / `→` | Step through albums while inspecting |
