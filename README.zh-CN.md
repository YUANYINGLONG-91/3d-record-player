<div align="center">

<img src="./build/icon.png" alt="AURALIS 3D 唱片播放器图标" width="96" height="96" />

# AURALIS v3.3 — 电影级 3D 唱片播放器 & Hi-Fi 听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/3d-record-player/)
[![下载桌面客户端](https://img.shields.io/badge/下载桌面端-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-玻璃雨滴%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js + GLSL + Electron 打造的电影级 3D 黑胶听音室与多平台音乐播放器 — 全新 v3.3 内置 **5 大真实实拍感 0.5× 慢放无缝循环视频窗景**、**自定义图片 / 动态循环 MP4 & WebM 视频导入**、**真·光学折射 GLSL 玻璃雨滴**、**真 HDR 选择性电影泛光（Bloom）**、**4 轨白噪音自由混音台**、可开合烟熏防尘罩、实时辉光管时钟与桌面端零配置直接扫码登录。*

### 快速访问
- **在线网页版（GitHub Pages）**：https://yuanyinglong-91.github.io/3d-record-player/
- **全平台桌面客户端下载（Windows `.exe` / macOS `.dmg` / Linux `.AppImage`）**：https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest

<br />

<img src="./docs/assets/demo-showcase.gif" alt="AURALIS v3.0 3D 唱片播放器实机动态演示" width="100%" />

</div>

---

## 5 大真实动态视频全景窗景（v3.3 全新升级）

| 🌃 东京雨夜爵士公寓（GLSL 玻璃雨滴 + 夜景散景） | 🌅 马里布海滨日落（波光海面 + 暖金丁达尔光束） |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="东京雨夜爵士公寓" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="马里布海滨日落" width="100%" /> |

| ❄️ 北欧雪夜极光木屋（动态极光 + 3D 飘雪 + 壁炉火光） | 🌿 京都晴日庭院（蓝天晴云 + 随风摇曳翡翠竹林） |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="北欧雪夜极光木屋" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="京都晴日庭院" width="100%" /> |

| 🌆 赛博霓虹黑胶酒馆（HDR 霓虹管 + 未来高楼） | 🎛️ 3D 场景与 4 轨白噪音自由混音面板 |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="赛博霓虹黑胶酒馆" width="100%" /> | <img src="./docs/assets/scene-studio-ui.png" alt="场景与4轨混音面板" width="100%" /> |

| 💿 可开合烟熏防尘罩 · 胆机 VU 表 · 实时辉光管时钟 · 手冲咖啡 | 🖼️ 一键生成个人 3D 唱片架杂志海报（`1600×1260`） |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="唱机、胆机与辉光管时钟特写" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="一键分享唱片架海报" width="100%" /> |

---

## 核心特性

### 1. 全景落地窗造景 & 5 大照片级写实视差窗景
- **建筑级黑钢格栅大窗 & 褶皱亚麻窗帘**：在胡桃木格栅背景墙中开辟全景落地窗，搭配双黄铜吊杆悬吊的顶部三联英雄展台与柔和褶皱窗帘，室内外空间纵深感极强。
- **5 大真实 0.5× 慢放无缝循环视频窗景（A/B 双轨零跳帧叠化）**：彻底告别静态图片假动画，内置 5 段电影级真实动态视频（真实马里布落日海浪、真实东京雨夜车流与东京塔、真实北欧极光旋转飘雪、真实京都风吹竹林光影、真实赛博霓虹蒸汽雨巷），通过 `THREE.VideoTexture` + 精确 3D 射线视差投射播放，默认 `0.5×` 舒缓慢放并支持面板一键切换 `0.5× / 1.0×`，A/B 双轨自动首尾交叉淡入完全无跳帧。
- **支持自定义导入图片 / 动态循环视频背景（MP4 · WebM · GIF）**：在右下角场景面板中一键导入你的本地高清照片或循环动态视频（完美兼容 Wallpaper Engine 等动态壁纸视频），实时作为 3D 窗外背景播放，自动提取画面主色调渲染窗帘与环境光，并支持一键叠加**玻璃雨滴折射**与本地持久保存。
- **真 HDR 多重采样选择性电影泛光（Bloom）**：基于 `HalfFloatType` MSAA `EffectComposer` + `UnrealBloomPass` + `OutputPass` 渲染管线，仅对电子管灯丝、辉光管数字、霓虹灯管、落日太阳等真正自发光体产生柔和光晕，所有白色与彩色唱片封面依然锐利清晰。

### 2. 高精度 Hi-Fi 硬件 & 温馨听音室软装模型
- **可开合烟熏亚克力防尘罩黑胶唱机**：支持在右下角面板一键平滑开合防尘罩，配备酒红色动圈唱头、72 点 `InstancedMesh` 频闪转盘、黄铜唱片镇、45 RPM 转接盘与实时循迹 S 型唱臂。
- **AURALIS MODEL-88 复古胆机**：4 枚玻璃电子管内含铜质阳极屏笼、黄铜防撞护栏与发光钨丝，搭配编织音箱线以及**随音乐实时跳动的双模拟 VU 表**。
- **生活感室内软装与细节道具**：实时显示本机时间的**霓虹橙辉光管时钟（HH:MM）**、带袅袅上升热气粒子的**手冲陶瓷咖啡杯**、**复古拉丝黄铜钓鱼落地灯**，以及随微风轻摆的**叶脉室内绿植**。

### 3. 4 轨程序化 Web Audio 环境白噪音混音台
- **纯代码实时合成，零外部音频依赖**：在「场景与环境音效」面板中可独立调节 **黑胶炒豆声 / 窗外雨声 / 壁炉柴火声 / 海浪涛声**（`0%–100%`），切换场景自动匹配预设，也可自由混搭打造你的专属工作/学习/助眠声景。

### 4. 多平台账号自动同步 & 本地无损文件夹直拖播放
- **登录自动替换唱片架 + 喜欢音乐自动置顶**：桌面端直接扫码登录 **网易云音乐** / **QQ 音乐**（含原生 QQ/微信登录窗口兜底），或通过 OAuth 2.0 PKCE 接入 **Spotify**；登录后自动同步你的个人歌单与收藏，将**「我喜欢的音乐」**置顶到最显眼的顶部射灯展台！
- **拖入整个本地专辑文件夹即刻播碟**：直接将本地音乐文件夹（`.mp3` / `.flac` / `.wav` / `.m4a`）拖入窗口，内置零依赖 ID3v2 / FLAC 内嵌封面解析器，自动压制成 3D 黑胶并落针播放。
- **一键生成 3D 唱片架杂志海报**：一键将你的 3D 听音室实景与 Top 6 收藏唱片合成 `1600×1260` 高清海报（支持黑金 / 画册双风格与自定义署名），随时分享朋友圈、小红书、即刻与 X。
- **桌面端日常听歌体验**：内置系统托盘后台播放、系统级全局多媒体快捷键（播放/暂停/切歌）、浮动同步歌词与顶部一键 `EN / 中文` 双语切换。

---

## 网页展示版 vs 桌面客户端

| 功能特性 | 在线网页展示 (GitHub Pages) | 桌面客户端 (Win / macOS / Linux) |
| --- | :---: | :---: |
| 5 大全景窗外世界 + GLSL 玻璃雨滴 + 真 HDR 选择性 Bloom | ✅ | ✅ |
| 4 轨环境白噪音混音台 + 防尘罩开合 + 辉光管时钟 + 胆机 VU 表 | ✅ | ✅ |
| 14 张经典真实专辑 + 在线试听 + 本地文件夹直拖播放 | ✅ | ✅ |
| 全网搜歌搜专辑（iTunes）+ Spotify OAuth + 一键生成分享海报 | ✅ | ✅ |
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

## 免责声明与开源协议

- **免责声明**：本项目仅用于 Three.js / WebGL 3D 图形学学习与个人音乐可视化展示，不存储、不破解、不分发任何受版权保护的音频文件；所有播放音频均来自用户本地文件或本人授权登录的音乐平台。
- **开源协议**：基于 [MIT License](./LICENSE) 开源，欢迎 Star、Fork、提 Issue 与 PR！
