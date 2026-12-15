<div align="center">

<img src="./build/icon.png" alt="AURALIS 3D 唱片播放器图标" width="96" height="96" />

# AURALIS — 3D 唱片播放器 & Hi-Fi 听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/3d-record-player/)
[![下载桌面客户端](https://img.shields.io/badge/下载桌面端-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js + Electron 打造的高精度 3D 黑胶听音室与多平台音乐播放器 — 内置 GPU 程序化 180g 黑胶微纹、随音乐实时跳动的电子管功放模拟 VU 表、深夜雨夜白噪音氛围、一键生成 3D 唱片架分享海报、本地无损专辑文件夹拖入，以及桌面端零配置直接扫码登录。*

### 快速访问
- **在线网页版（GitHub Pages）**：https://yuanyinglong-91.github.io/3d-record-player/
- **全平台桌面客户端下载（Windows `.exe` / macOS `.dmg` / Linux `.AppImage`）**：https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest

<br />

<img src="./docs/assets/demo-showcase.gif" alt="AURALIS 3D 唱片播放器实机动态演示" width="100%" />

</div>

---

## 实机画面预览

| 直驱黑胶唱机 · 电子管功放 · 实时模拟 VU 表 | 深夜雨夜氛围模式 + 窗外白噪音雨声 |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="唱机与胆机特写" width="100%" /> | <img src="./docs/assets/rainy-midnight.png" alt="深夜雨夜模式" width="100%" /> |

| 霓虹黑胶酒馆氛围模式 | 一键生成个人 3D 唱片架品味海报 |
| :---: | :---: |
| <img src="./docs/assets/neon-vinyl-bar.png" alt="霓虹黑胶店模式" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="一键分享唱片架海报" width="100%" /> |

<details>
<summary><strong>点击展开查看 1080P 高清 3D 听音室全景图</strong></summary>
<br />
<img src="./docs/assets/hero-overview.png" alt="AURALIS 3D 听音室全景" width="100%" />
</details>

---

## 核心特性

### 1. 高精度 3D Hi-Fi 听音室与正向大封面唱片架
- **全宽三联射灯英雄展台 + 6 格正向大封面展架**：最上方最显眼的三联射灯位（`★ LIKED MUSIC`、`★ FAVORITES`、`★ FEATURED`）与上下 6 格正向微倾陈列格，让每一张专辑封面都清晰醒目、一眼可辨。
- **复古电子管功放（胆机）**：4 枚玻璃电子管内含铜质阳极屏笼、银色吸气剂顶罩与发光钨丝，搭配镀铬拨动电源开关、编织音箱线以及**随音乐实时摆动的双模拟 VU 表**。
- **直驱黑胶唱机与建筑级软装细节**：72 点 `InstancedMesh` 频闪转盘、黄铜唱片镇、45 RPM 转接盘、S 型循迹唱臂、胡桃木天鹅绒黑胶刷、人字纹编织声学地毯、暗色实木地板，以及两侧低音共振铜盆监听音箱。
- **物理 180g 黑胶与丝绒封套**：192 段 `LatheGeometry` 黑胶几何体 + GLSL 微纹沟槽与径向领结状各向异性反光、1024px 弧形唱片中心标、五面中空封套与防眩光丝绒卡纸质感。

### 2. 沉浸式氛围场景 & 一键分享个人唱片架海报
- **三种沉浸式听音氛围**：支持一键切换 **暖秋晴室**、**深夜雨夜**（带 3D 飘落雨丝 + Web Audio 实时合成窗外立体声雨声白噪音）与 **霓虹黑胶店**，无论是专心听歌还是写代码/学习挂机伴侣都极有氛围感。
- **一键生成 3D 唱片架杂志海报**：一键将你的 3D 听音室实景与 Top 6 收藏唱片合成 `1600×1260` 高清海报（支持 **黑金黑胶风 / 美术馆画册风** 与自定义署名），直接保存 PNG 或复制发朋友圈、小红书、即刻与 X。

### 3. 多平台账号自动同步 & 本地无损文件夹直拖播放
- **登录自动替换唱片架 + 喜欢音乐自动置顶**：桌面端直接扫码登录 **网易云音乐** / **QQ 音乐**（含原生 QQ/微信登录窗口兜底），或通过 OAuth 2.0 PKCE 接入 **Spotify**；登录后自动将默认专辑替换为你的账号内容，把**「我喜欢的音乐」**置顶到最显眼的顶部射灯展台！
- **拖入整个本地专辑文件夹即刻播碟**：直接把电脑里的本地音乐文件夹（`.mp3` / `.flac` / `.wav` / `.m4a`）拖入窗口，内置零依赖 ID3v2 / FLAC 内嵌封面与曲目解析器，自动压制成 3D 黑胶并落针播放。
- **醒目网络优先搜歌**：点击顶部居中高亮搜索栏（或按 `/`），一键跨 **全球曲库 (iTunes) / 网易云 / QQ 音乐 / Spotify** 搜歌播碟。
- **桌面端日常听歌体验**：内置系统托盘后台播放、系统级全局多媒体快捷键（播放/暂停/切歌）、浮动同步歌词与顶部一键 `EN / 中文` 双语切换。

---

## 网页展示版 vs 桌面客户端

| 功能特性 | 在线网页展示 (GitHub Pages) | 桌面客户端 (Win / macOS / Linux) |
| --- | :---: | :---: |
| 高精度 3D 唱片架、电子管功放、VU 表与黑胶唱机 | ✅ | ✅ |
| 14 张经典真实专辑 + 在线试听 + 本地文件夹直拖播放 | ✅ | ✅ |
| 深夜雨夜模式 + 窗外雨声白噪音 + 一键生成分享海报 | ✅ | ✅ |
| 全网搜歌搜专辑（iTunes）& Spotify OAuth 登录 | ✅ | ✅ |
| **网易云音乐软件内直接扫码 + 无损播放 + 同步歌词** | — | ✅ |
| **QQ 音乐软件内直接扫码 / 微信登录 + 播放 + 歌词** | — | ✅ |
| **系统托盘后台常驻 + 全局多媒体快捷键切歌** | — | ✅ |

---

## 本地开发与打包

```bash
# 安装依赖
npm install

# 启动网页开发服务器（已内置网易云 / QQ 音乐 / iTunes 桥接中间件）
npm run dev

# 构建分包优化后的网页生产版本
npm run build

# 本地运行 Electron 桌面端
npm run desktop

# 本地打包 Windows 便携版 .exe（输出到 release/ 目录）
npm run desktop:build
```

---

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `/` | 打开全网搜索（单曲 / 专辑 / 架上藏品） |
| `Space` | 播放 / 暂停黑胶唱机 |
| `Esc` | 关闭弹窗或将检视中的唱片放回唱片架 |
| `←` / `→` | 检视模式下切换上一张 / 下一张唱片 |
| `拖拽 / 滚轮` | 360° 自由旋转与缩放 3D 听音室 |
| `双击唱片` | 直接将唱片放到黑胶唱机上播放 |
| `键盘多媒体键` | 全局后台播放/暂停与切歌（桌面客户端） |

---

## Star 增长曲线

<a href="https://star-history.com/#YUANYINGLONG-91/3d-record-player&Date">
  <img src="https://api.star-history.com/svg?repos=YUANYINGLONG-91/3d-record-player&type=Date&theme=dark" alt="Star History Chart" width="100%" />
</a>

---

## 免责声明与开源协议

- **免责声明**：本项目仅用于 Three.js / WebGL 3D 图形学学习与个人音乐可视化展示，不存储、不破解、不分发任何受版权保护的音频文件；所有播放音频均来自用户本地文件或本人授权登录的音乐平台。
- **开源协议**：基于 [MIT License](./LICENSE) 开源，欢迎 Star、Fork、提 Issue 与 PR！
