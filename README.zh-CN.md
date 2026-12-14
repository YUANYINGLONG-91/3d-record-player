<div align="center">

# AURALIS — 3D 唱片播放器 & Hi-Fi 听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/3d-record-player/)
[![下载 Windows 桌面端](https://img.shields.io/badge/下载桌面端-Windows%20.exe-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest)
[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js 打造的高精度 3D 黑胶唱片架与多平台音乐播放器 — 同时提供 **GitHub Pages 网页展示版** 与 **Windows 独立桌面客户端**，桌面端内置服务支持直接扫码登录，零 API 配置。*

### 快速访问
- **在线网页版地址（GitHub Pages）**：https://yuanyinglong-91.github.io/3d-record-player/
- **Windows 桌面客户端下载（`.exe`）**：https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest

</div>

---

## 核心特性

### 1. 高精度 3D Hi-Fi 听音室与唱片架
- **精雕黑胶边柜**：斜撑实木桌腿配黄铜脚套、黄铜 L 型护角、6 枚拉丝黄铜分格铭牌（`01 · CLASSICS` – `06 · CUSTOM`）、嵌入式铝合金灯槽，以及 84 根实木格栅声学背景墙。
- **复古电子管功放（胆机）**：4 枚暖光发光电子管、后置牛罩变压器、铝合金旋钮，以及**双声道背光机械 VU 表**——表针随播放音频实时摆动。
- **双监听音箱与耳机架**：落地脚钉支架与铜盆低音单元（随低频能量微幅共振）、丝膜高音单元、顶部壁挂展架配可调黄铜射灯，以及桌面开放式头戴耳机。
- **高模 180g 黑胶唱片与中空封套**：192 段 `LatheGeometry` 唱片几何体、GPU 着色器程序化微纹沟槽与径向领结状各向异性反光、1024px 弧形唱片中心标、五面中空硬纸板封套与半圆缺口内袋，支持悬停邻碟自动避让物理交互。
- **直驱黑胶唱机**：黄铜唱片镇、72 点 `InstancedMesh` 频闪测速转盘、变调推子、S 型唱臂随播放进度实时循迹，并内置可选的黑胶温暖底噪。
- **三种材质与三种布局**：支持 **胡桃木黄铜 / 黑曜石拉丝钢 / 北欧白桦银**，以及 **收藏立架 / 封面画廊 / 唱机舞台** 自由切换。

### 2. 多平台音乐账号接入（软件内直接扫码）
- **网易云音乐**：在桌面客户端内直接扫码登录，同步个人歌单、收藏专辑与推荐歌单，支持无损 FLAC / Hi-Res 播放及逐句同步浮动歌词。
- **QQ 音乐**：支持软件内直接扫码（桌面端同时提供官方 QQ / 微信登录窗口兜底），导入个人歌单、搜索歌曲与播放及同步歌词。
- **Spotify**：支持官方 OAuth 2.0 PKCE 授权登录（桌面端自动回环回调，网页端支持跳转回调），同步收藏专辑、歌单与目录搜索。
- **零门槛免配置**：Electron 桌面客户端自动在本地 `127.0.0.1` 启动内置音乐桥接服务，用户无需手动部署或填写 API 地址。

### 3. 醒目网络优先搜索 & 14 张经典真实热门专辑
- **默认网络搜歌**：点击顶部居中高亮搜索栏（或按 `/` 键）即直接进入**网络搜索（默认歌曲标签）**，一键切换 **全球曲库 (iTunes) / 网易云音乐 / QQ 音乐 / Spotify**，搜到歌曲可直接点击「直接播放」上转盘或「放入架子」压制实体黑胶。
- **14 张经典真实默认专辑**：内置真实存在的全球与华语高口碑经典专辑（Daft Punk *Random Access Memories*、Pink Floyd *The Wall*、The Beatles *Abbey Road*、Miles Davis *Kind of Blue*、The Weeknd *After Hours*、Fleetwood Mac *Rumours*、Radiohead *In Rainbows*、Billie Eilish *HIT ME HARD AND SOFT*、Lana Del Rey *Born To Die*、陈奕迅 *U 87*、Nirvana、Taylor Swift *Midnights*、陶喆 *黑色柳丁*、Michael Jackson *Thriller*），全部配有官方高清封面与真实试听音轨。
- **自定义上传与拖拽**：支持拖拽封面图或上传本地 MP3/FLAC/WAV 音轨压制个人专属彩胶唱片（持久化保存于浏览器/客户端 IndexedDB）。
- **界面一键中英切换**：顶部 HUD 右上角一键实时切换 `EN / 中文`。

---

## 网页展示版 vs Windows 桌面端

| 功能特性 | 网页展示版 (GitHub Pages) | Windows 桌面客户端 (`.exe`) |
| --- | :---: | :---: |
| 高精度 3D 唱片架、电子管功放、VU 表、音箱与唱机 | ✅ | ✅ |
| 14 张真实热门专辑 + 真实试听 + 自定义上传 | ✅ | ✅ |
| 网络搜索歌曲与专辑（全球 iTunes 曲库） | ✅ | ✅ |
| Spotify OAuth PKCE 登录与歌单/专辑同步 | ✅ | ✅ |
| **网易云音乐软件内直接扫码登录 & 全曲播放 + 歌词** | — | ✅ |
| **QQ 音乐软件内直接扫码 / 微信登录 & 播放 + 歌词** | — | ✅ |

> **下载桌面客户端**：前往 [GitHub Releases](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest) 下载单文件便携版 `AURALIS-3D-Record-Player-2.0.0-win-x64.exe`，双击即可运行，无需安装。

---

## 本地开发与打包

```bash
# 安装依赖
npm install

# 启动网页开发服务器（已内置网易云 / QQ 音乐 / iTunes 桥接中间件）
npm run dev

# 构建网页生产包
npm run build

# 本地运行 Electron 桌面端
npm run desktop

# 打包 Windows 便携版 .exe（输出到 release/ 目录）
npm run desktop:build
```

---

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `/` | 打开网络搜索（歌曲 / 专辑 / 唱片架） |
| `Space` | 播放 / 暂停唱机 |
| `Esc` | 关闭弹窗或将手中唱片放回唱片架 |
| `←` / `→` | 鉴赏模式下切换上一张 / 下一张唱片 |
| `拖拽 / 滚轮` | 旋转与缩放 3D 听音室视角 |
| `双击唱片` | 直接将唱片放到黑胶唱机上播放 |
