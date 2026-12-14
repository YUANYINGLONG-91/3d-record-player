# AURALIS — 3D Vinyl Record Shelf & Listening Room

An interactive, high-precision 3D vinyl record showcase and direct-drive turntable listening room built with **Three.js**, **React**, and **TypeScript**.

**Live Demo:** [https://yuanyinglong-91.github.io/vinyl-3d-shelf/](https://yuanyinglong-91.github.io/vinyl-3d-shelf/)

## Highlights

- **High-Precision 3D Vinyl & Sleeve Modeling**
  - **192-segment `LatheGeometry` 12" 180g LP profile** featuring outer beaded guard rim, lead-in bevel, playing grooves, dead-wax run-out area, raised label shoulder, and true center spindle hole.
  - **GPU-procedural anti-aliased micro-grooves & radial anisotropy shader** (`MeshPhysicalMaterial` + custom GLSL `onBeforeCompile`) rendering realistic concentric spiral tracks, glossy inter-track spacer bands, and physically accurate rotating figure-8 ("bowtie") specular highlights with zero moiré aliasing.
  - **Hollow 5-panel LP jacket** with open right pocket, die-cut archival paper inner sleeve (thumb cutout), subtle front ring-wear, auto-typeset readable spines, back cover tracklists & barcodes, and 1024px curved-typography center labels.
  - **6 Vinyl Pressing Finishes & 3 Jacket Paper Stocks**: 180g Classic Black, Translucent Ruby Red, Deep Cobalt Blue, Amber Gold, Mint Cream, and Frosted Clear; Matte Linen, Semi-Gloss Laminated, and Kraft Board.
- **Direct-Drive Audiophile Turntable**
  - Precision-milled aluminum platter with dual-row 72-dot `InstancedMesh` stroboscope rim, machined brass record stabilizer clamp, illuminated amber strobe prism, 33/45 RPM selectors, pitch fader, S-shaped chrome tonearm, calibrated brass counterweight, anti-skate dial, and moving-coil cartridge tracking live playback progress at `33⅓ RPM`.
  - Click directly on the 3D turntable to play or pause, or click the exposed disc in Inspect Mode to slide it in and out.
- **Dual-Mode In-App Search**
  - **Shelf Search**: Instant filtering across title, artist, genre, year, label, catalog number, and tracks with live 3D shelf highlighting and genre chips.
  - **Online Catalog Search**: Search millions of real albums directly from the web app (Apple Music / iTunes Search API with MusicBrainz + Cover Art Archive fallback), pick a custom vinyl pressing color, and press albums onto your 3D shelf with automatic tracklists and color palette extraction.
- **Custom Album & Cover Upload**
  - Drag and drop cover images anywhere onto the 3D viewport or use the Upload Studio to add custom front/back cover artwork and optional local audio files (`MP3 / WAV / FLAC / OGG`). All custom collections and preferences persist locally via **IndexedDB**.
- **Multiple Layouts & Finishes**
  - Switch between **Collector Rack**, **Front Gallery**, and **Turntable Stage** views with 3-axis physical shelf-clearance pathing and record-store neighbor-parting hover physics.
  - Choose from **American Walnut & Brass**, **Obsidian Wood & Steel**, and **Nordic Birch & Silver** credenza themes, plus an **Ultra / Balanced** render quality toggle.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Open Shelf & Online Search |
| `Esc` | Close modal or return inspected album to shelf |
| `Space` | Play / Pause turntable |
| `←` / `→` | Step through albums while inspecting |

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```
