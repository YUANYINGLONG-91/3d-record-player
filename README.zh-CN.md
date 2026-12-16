<div align="center">

<img src="./build/icon.png" alt="VinylFM 图标" width="96" height="96" />

# VinylFM — 3D 黑胶唱片机 & 空间听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![下载桌面客户端](https://img.shields.io/badge/下载桌面端-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-空间歌词%20%2B%20玻璃雨滴-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js + GLSL + Electron 打造的私人 3D 黑胶唱片机与沉浸式 Hi-Fi 听音室。把你的歌单与专辑陈列在精致的胡桃木 3D 唱片架上，落针播放即升起居中巨幅旋转黑胶大舞台与光感 3D 悬浮歌词，浏览时可眺望五大实拍全景动态窗景，支持桌面端直接扫码登录网易云音乐、QQ 音乐，以及 Spotify 与本地无损曲库。*

### 快速访问
- **在线网页版（GitHub Pages）**：https://yuanyinglong-91.github.io/VinylFM/
- **桌面客户端下载（Windows `.exe` / macOS `.dmg` / Linux `.AppImage`）**：https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/vinyl-stage-v5.png" alt="VinylFM 3D 旋转黑胶舞台与空间悬浮歌词" width="100%" />

</div>

---

## 产品核心体验

### 1. 高精度 3D 黑胶唱片架 & 私人 Hi-Fi 听音室
- **匠心实体建模**：整座中世纪胡桃木黄铜唱片柜、直驱黑胶唱机、可开合烟熏防尘罩、带实时摆动 VU 表与发光电子管的真空管胆机、实时辉光管时钟、铜盆监听音箱与暖调落地灯全部在 WebGL 3D 空间内实时渲染。
- **无限扩容多页曲库**：支持同步上百张歌单与收藏专辑，每页 15 张无遮挡实体陈列，支持底部翻页与 `[` / `]` 快捷键丝滑翻页；可将最多 3 张挚爱歌单/专辑星标置顶到顶部英雄展台，并通过左侧「全部曲库」抽屉快速筛选、搜索与跳转定位。
- **实体黑胶把玩手感**：点击任意唱片即可抽出端详封面、滑动抽出内袋中的 180g 黑胶/彩胶盘片，或翻转查看背面曲目单；检视时轻点右键即可放回原槽位且不打断当前播放。
- **歌单单曲真实封面联动**：播放任意歌单内的歌曲时，旋转黑胶盘面、唱机旁展示架与底部播放栏都会实时呈现当前播放单曲自己的真实专辑封面，而架子上的歌单实体封套稳稳保留原封面不动。

### 2. 播放态 3D 旋转黑胶大舞台 & 光感空间悬浮歌词
- **丝滑升镜黑胶舞台**：开始播放后，镜头平滑拉高拉远至开阔星尘视野，后墙与窗景柔和过渡为随封面主色调呼吸的深曜石夜空；画面中央升起 192 段高精度 3D 旋转黑胶唱盘（中央嵌入 64% 直径高清单曲圆封面，搭配黄铜细边、频闪测速点阵、节奏微光共振环与铬银 S 形唱臂），同时下方整座胡桃木唱片架始终明亮清晰，随时可直接点选换碟。
- **5 层光学 3D 空间悬浮歌词**：弧形宽银幕 3D 歌词直接悬浮在旋转黑胶封面正前方，集成贴合字形的羽化暗影防遮挡层、4 阶高斯与 8 向径向光学辉光、演唱锋面逐字 3D 波浪浮起与棱镜色散微光、双道斜向日光扫光、逐字追踪的电影级水平镜头光斑、前后行真实高斯光学景深虚化，以及 420 颗流动 3D 星河微粒与柔焦大气光斑。
- **全能歌词工坊（自由定制）**：从底部播放栏即可呼出 4 分区毛玻璃「歌词工坊」，内置 **5 套一键大师预设**（星河悬浮 / 璀璨流光 / 液态玻璃 / 赛博故障 / 影院诗意）与 **6 大动效风格**（含水平切片撕裂与 RGB 色差分离的赛博故障特效），自由调节显示行数（`1–7 行`）、4 种双语译文策略、3D 位置/缩放/弧度/景深虚化、主色/高亮色/溢光色三路独立配色、**8 套精选字体或本地 `.ttf/.otf/.woff2` 字体导入**、单曲毫秒级时间轴校准（`±5.0s` 自动记忆）与自定义 `.lrc` 歌词导入。
- **全曲库歌词与透明桌面悬浮歌词**：支持网易云/QQ 官方双语歌词、本地拖入目录同名 `.lrc` 与 LRCLIB 同步歌词；Electron 桌面端提供始终置顶的透明悬浮桌面歌词窗，实时同步工坊字体与配色，支持微粒星尘电影动效、3D 立体切行、长句自动平滑滚屏、字号/透明度/单双行/对齐调节、窗口位置记忆，以及全局快捷键 `Ctrl+Alt+L` 一键锁定/解锁鼠标穿透。

### 3. 五大实拍动态全景窗景 & 氛围混音台
- **五大动态窗景世界**：内置 *东京雨夜爵士公寓*、*马里布海滨日落*、*北欧雪夜极光木屋*、*京都晴日庭院* 与 *赛博霓虹黑胶酒馆* 五套原生 1.0× 实拍无缝循环窗景，配合 GLSL 玻璃雨滴光学折射与真 HDR 选择性电影泛光。
- **自定义窗景导入**：支持导入自己的本地图片、`.mp4` 或 `.webm` 动态视频作为窗外风景，并可自由调节氛围色调与雨滴玻璃叠加。
- **4 轨环境白噪音混音台**：独立混合黑胶底噪、窗外雨声、壁炉柴火与咖啡馆低语，打造专属听歌氛围。

### 4. 多平台音乐接入 & 本地无损曲库
- **桌面端免配置直接扫码登录**：内置网易云音乐与 QQ 音乐扫码登录通道，无需手动部署第三方接口，扫码即自动同步「我喜欢的音乐」与全部歌单。
- **全网搜索、Spotify 与本地曲库**：支持 Spotify OAuth 登录、全网搜歌搜专辑（`/`）、直接拖拽本地音乐文件夹（`.mp3` / `.flac` / `.wav` + `.lrc`）成碟上架，或自定义上传封面与黑胶材质。
- **一键杂志海报导出**：随时生成 `1600×1260` 高清 3D 唱片架视觉海报用于分享。

---

## 实机画面展示

| 🌃 东京雨夜爵士公寓（GLSL 玻璃雨滴） | 🌅 马里布海滨日落（实时海浪与暖金光柱） |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="东京雨夜爵士公寓" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="马里布海滨日落" width="100%" /> |

| ❄️ 北欧雪夜极光木屋（极光与飘雪） | 🌿 京都晴日庭院（蓝天晴云与翠竹） |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="北欧雪夜极光木屋" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="京都晴日庭院" width="100%" /> |

| 🌆 赛博霓虹黑胶酒馆（HDR 霓虹夜色） | ✨ 播放态 3D 旋转黑胶舞台 & 空间悬浮歌词 |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="赛博霓虹黑胶酒馆" width="100%" /> | <img src="./docs/assets/vinyl-stage-v5.png" alt="播放态 3D 旋转黑胶舞台与空间悬浮歌词" width="100%" /> |

| 💿 唱机防尘罩 · 胆机 VU 表 · 辉光管时钟 · 手冲咖啡 | 🖼️ 3D 唱片架杂志分享海报（`1600×1260`） |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="唱机、胆机与辉光管时钟特写" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="分享唱片架海报" width="100%" /> |

---

## 网页版 vs 桌面客户端

| 功能特性 | 在线网页展示 (GitHub Pages) | 桌面客户端 (Win / macOS / Linux) |
| --- | :---: | :---: |
| 3D 黑胶听音室、播放态巨幅旋转黑胶舞台与 5 层光学空间歌词 | ✅ | ✅ |
| 5 大实拍动态窗景 + 自定义视频导入 + GLSL 玻璃雨滴 + HDR Bloom | ✅ | ✅ |
| 4 轨白噪音混音台 + 防尘罩开合 + 辉光管时钟 + 胆机 VU 表 | ✅ | ✅ |
| 多页 3D 唱片架 + 全曲库抽屉 + 顶部 3 置顶位 + 单曲真实封面 | ✅ | ✅ |
| 全网搜索 + Spotify OAuth + 本地文件夹直拖 + 高清杂志海报 | ✅ | ✅ |
| **网易云音乐软件内直接扫码 + 无损播放 + 官方双语歌词** | — | ✅ |
| **QQ 音乐软件内直接扫码 / 微信登录 + 播放 + 官方歌词** | — | ✅ |
| **系统级透明置顶桌面悬浮歌词（支持锁定鼠标穿透）** | — | ✅ |
| **系统托盘后台常驻 + 全局多媒体快捷键切歌** | — | ✅ |

---

## 本地开发与打包

```bash
# 安装依赖
npm install

# 启动网页开发服务器（已内置网易云 / QQ 音乐 / iTunes 代理中间件）
npm run dev

# 构建网页生产版本
npm run build

# 本地运行 Electron 桌面端
npm run desktop

# 打包 Windows 便携版 .exe（输出到 release/ 目录）
npm run desktop:build
```

---

## 快捷键与鼠标操作

| 操作 | 功能 |
| --- | --- |
| `/` | 打开全网搜索（单曲 / 专辑 / 架上藏品） |
| `[` / `]` | 3D 唱片架翻到上一页 / 下一页 |
| `Space` | 播放 / 暂停黑胶唱机 |
| `Esc` | 关闭抽屉或放回正在检视的唱片 |
| `←` / `→` | 检视模式下切换上一张 / 下一张唱片 |
| `检视时点击右键` | 将抽出的唱片放回原位（不打断当前播放） |
| `Ctrl+Alt+L`（桌面端） | 全局一键锁定 / 解锁桌面悬浮歌词鼠标穿透 |
| `左键拖拽 / 滚轮` | 360° 自由旋转与缩放 3D 听音室 |

---

## 开源协议

MIT © [YUANYINGLONG-91](https://github.com/YUANYINGLONG-91)
