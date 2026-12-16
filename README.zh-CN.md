<div align="center">

<img src="./build/icon.png" alt="VinylFM 图标" width="96" height="96" />

# VinylFM v5.2 — 3D 黑胶唱片舞台 & 空间悬浮歌词听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![下载桌面客户端](https://img.shields.io/badge/下载桌面端-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-玻璃雨滴%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js + GLSL + Electron 打造的私人 3D 黑胶听音室与多平台音乐播放器 — 全新升级 **播放态居中网易云风大圆封面 3D 旋转黑胶舞台**（播放歌曲时镜头丝滑拉高拉远，背景墙与窗景渐隐过渡为深曜石星尘巨幕，中央升起带 **大圆高清单曲封面** 的高精度旋转黑胶唱盘，**MineRadio 级 4 层光学 3D 空间悬浮歌词与星河粒子**直接悬浮覆盖在旋转黑胶封面之上，同时下方整座 3D 唱片架始终清晰可点）、**5 大原生 1.0× 实拍动态窗景**、**歌单单曲真实封面全链路联动**、**无限扩容多页 3D 唱片架与曲库抽屉**、**GLSL 玻璃雨滴折射**、**HDR 选择性电影泛光**、**4 轨白噪音混音台**，以及桌面端直接扫码登录网易云音乐与 QQ 音乐。*

### 快速访问
- **在线网页版（GitHub Pages）**：https://yuanyinglong-91.github.io/VinylFM/
- **全平台桌面客户端下载（Windows `.exe` / macOS `.dmg` / Linux `.AppImage`）**：https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/vinyl-stage-v5.png" alt="VinylFM v5.0 播放态 3D 黑胶大舞台与空间悬浮歌词" width="100%" />

</div>

---

## VinylFM v5.2 核心升级

- **巨幕级居中网易云风大圆封面 3D 旋转黑胶舞台（更宽广升镜视野 · 下方唱片架始终清晰可点）**：
  - 点击播放歌曲后，镜头进一步平滑拉高拉远至开阔剧场视野，后墙格栅与窗景视频优雅退隐并过渡为随当前专辑主色调呼吸的深曜石星尘背景。
  - 画面中央升起 **巨幅 192 段高精度旋转 3D 黑胶唱盘雕塑** — **64% 直径的大圆高清单曲专辑封面直接压印在深黑微沟纹 180g 黑胶中央随盘旋转**，外圈新增随节拍呼吸的微光共振环、拉丝黄铜细边框、双排频闪点阵与贴合外圈沟纹的铬银 S 形唱臂及酒红 MC 唱头；下方整座胡桃木 3D 唱片架与 12 张实体唱片依然明亮清晰，随时直接点选。
  - **随手拉回与一键切换**：播放中点击下方唱片架任意专辑，镜头自动丝滑拉近检视（**不断歌**）；轻点**右键**立即放回唱片并重新升镜回到黑胶舞台；按下暂停则镜头拉回、平滑还原实时窗景听音室。底部播放栏提供一键 **`黑胶舞台 / 窗景室`** 随时切换。
- **剧场级 MineRadio 5 层光学 3D 空间悬浮歌词 + 曲面律动特效**：
  - 更大字号、带微妙弧形银幕弯度的 3D 光感歌词**直接悬浮覆盖在居中巨型旋转黑胶封面正前方**，转动视角可见真实深邃 3D 视差。
  - 升级 **5 层电影级光学渲染管线**：① 贴合字形的羽化暗影防遮挡层（无矩形框，亮白封面之上依然清晰锐利）、② **4 阶高斯 + 8 向径向光学辉光层**、③ **曲面动态 GLSL 核心层**（演唱锋面经过处文字**实时 3D 立体波浪浮起**、锋面**光学棱镜 RGB 色散微光**、双道斜向日光扫光、晶粒微闪，以及前后行**真实高斯光学景深虚化**）、④ **逐字追踪演唱进度的水平电影变形镜头光斑**、⑤ **420 颗 5 轨正弦流动 3D 星河微粒 + 36 颗柔焦大气光斑**。
  - 支持底部一键循环 **`3D 歌词（3 行）/ 单行 / 5 行 / 关`**，暂停自动柔和淡出；Electron 桌面端透明置顶悬浮歌词同步对齐纯白字芯 + 中性投影视觉基线。
- **直觉右键放回（绝不打断音乐）**：
  - 抽出任意专辑检视时，在 3D 画面或右侧检视抽屉上点击右键，立即将当前抽出的专辑放回架上，**绝不打断或切掉正在播放的音乐**。
- **完整保留 v4.0 核心能力**：
  - **歌单内单曲真实封面全链路联动**、**无限扩容多页 3D 唱片架（每页 15 张）+ 左侧全曲库管理抽屉 + 顶部 3 置顶英雄展台**、**4 级通用歌词源**（网易云/QQ 官方双语歌词、本地 `.lrc`、LRCLIB），以及 **5 大原生 `1.0×` 实拍动态窗景**与 Electron 本地 `HTTP 206` 流式播放。

---

## 5 大真实动态视频全景窗景 & 核心界面

| 🌃 东京雨夜爵士公寓（GLSL 玻璃雨滴 + 夜景散景） | 🌅 马里布海滨日落（真实动态海浪 + 暖金光柱） |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="东京雨夜爵士公寓" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="马里布海滨日落" width="100%" /> |

| ❄️ 北欧雪夜极光木屋（动态极光 + 飘雪 + 壁炉火光） | 🌿 京都晴日庭院（蓝天晴云 + 摇曳翠竹） |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="北欧雪夜极光木屋" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="京都晴日庭院" width="100%" /> |

| 🌆 赛博霓虹黑胶酒馆（HDR 霓虹管 + 未来高楼） | ✨ 播放态 3D 黑胶大舞台 & 空间悬浮歌词 |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="赛博霓虹黑胶酒馆" width="100%" /> | <img src="./docs/assets/vinyl-stage-v5.png" alt="播放态 3D 黑胶大舞台与空间悬浮歌词" width="100%" /> |

| 💿 可开合烟熏防尘罩 · 胆机 VU 表 · 实时辉光管时钟 · 手冲咖啡 | 🖼️ 一键生成个人 3D 唱片架杂志海报（`1600×1260`） |
| :---: | :---: |
| <img src="./docs/assets/turntable-closeup.png" alt="唱机、胆机与辉光管时钟特写" width="100%" /> | <img src="./docs/assets/share-poster.png" alt="一键分享唱片架海报" width="100%" /> |

---

## 网页展示版 vs 桌面客户端

| 功能特性 | 在线网页展示 (GitHub Pages) | 桌面客户端 (Win / macOS / Linux) |
| --- | :---: | :---: |
| 5 大实拍动态窗景 + 自定义视频导入 + GLSL 玻璃雨滴 + 真 HDR Bloom | ✅ | ✅ |
| 4 轨白噪音混音台 + 防尘罩开合 + 辉光管时钟 + 胆机 VU 表 | ✅ | ✅ |
| 多页 3D 唱片架 + 全曲库管理抽屉 + 顶部 3 置顶位 + 歌单单曲真实封面 | ✅ | ✅ |
| 播放态 3D 黑胶大舞台 + MineRadio 3D GLSL 空间悬浮歌词 + LRCLIB + 本地 `.lrc` | ✅ | ✅ |
| 全网搜歌搜专辑（iTunes）+ Spotify OAuth + 本地文件夹直拖 + 杂志海报 | ✅ | ✅ |
| **网易云音乐软件内直接扫码 + 无损播放 + 官方逐行/双语歌词** | — | ✅ |
| **QQ 音乐软件内直接扫码 / 微信登录 + 播放 + 官方歌词** | — | ✅ |
| **系统级透明置顶桌面悬浮歌词（支持锁定鼠标穿透）** | — | ✅ |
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

## 快捷键与手势

| 操作 | 功能 |
| --- | --- |
| `/` | 打开全网搜索（单曲 / 专辑 / 架上藏品） |
| `[` / `]` | 3D 唱片架翻到上一页 / 下一页 |
| `Space` | 播放 / 暂停黑胶唱机 |
| `Esc` | 退出沉浸歌词舞台 / 关闭抽屉 / 放回检视唱片 |
| `←` / `→` | 检视模式下切换上一张 / 下一张唱片 |
| `检视时点击右键` | 将抽出的唱片放回架上（不打断当前播放） |
| `左键拖拽 / 滚轮` | 360° 自由旋转与缩放 3D 听音室 |

---

## 开源协议

MIT © [YUANYINGLONG-91](https://github.com/YUANYINGLONG-91)
