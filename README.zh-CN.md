<div align="center">

<img src="./build/icon.png" alt="VinylFM 图标" width="96" height="96" />

# VinylFM v5.0 — 3D 黑胶唱片舞台 & 空间悬浮歌词听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![下载桌面客户端](https://img.shields.io/badge/下载桌面端-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-玻璃雨滴%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js + GLSL + Electron 打造的私人 3D 黑胶听音室与多平台音乐播放器 — 全新升级 **播放态升镜 3D 黑胶大舞台**（播放歌曲时镜头丝滑拉高拉远，背景墙与窗景渐隐过渡为深曜石星尘巨幕、高精度旋转黑胶唱盘与高清单曲封面，同时下方整个 3D 唱片架清晰可点）、**MineRadio 风格 3D GLSL 空间悬浮歌词**、**5 大原生 1.0× 实拍动态窗景**、**歌单单曲真实封面全链路联动**、**无限扩容多页 3D 唱片架与曲库抽屉**、**GLSL 玻璃雨滴折射**、**HDR 选择性电影泛光**、**4 轨白噪音混音台**，以及桌面端直接扫码登录网易云音乐与 QQ 音乐。*

### 快速访问
- **在线网页版（GitHub Pages）**：https://yuanyinglong-91.github.io/VinylFM/
- **全平台桌面客户端下载（Windows `.exe` / macOS `.dmg` / Linux `.AppImage`）**：https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/vinyl-stage-v5.png" alt="VinylFM v5.0 播放态 3D 黑胶大舞台与空间悬浮歌词" width="100%" />

</div>

---

## VinylFM v5.0 核心升级

- **播放态升镜 3D 黑胶舞台（平滑过渡 · 下方唱片架始终清晰可点）**：
  - 点击播放歌曲后，镜头自动平滑拉高拉远，后墙格栅与窗景视频优雅退隐并过渡为随当前专辑主色调呼吸的深曜石星尘背景。
  - 视野上方升起 **192 段高精度旋转 3D 黑胶唱盘雕塑**（频闪测速点阵、黄铜镇压器、铬银 S 形唱臂与酒红动圈唱头、各向异性微沟纹光泽）与 **高清单曲真实专辑封面**，而下方整座胡桃木 3D 唱片架与 12 张实体唱片依然明亮清晰，随时可直接点选切换。
  - **随手拉回与一键切换**：播放中点击下方唱片架任意专辑，镜头自动丝滑拉近检视（**不断歌**）；轻点**右键**立即把唱片放回架上并重新升镜回到黑胶舞台；按下暂停则镜头拉回、平滑还原实时窗景听音室。底部播放栏还提供一键 **`黑胶舞台 / 窗景室`** 随时切换。
- **MineRadio 风格 3D GLSL 空间悬浮歌词**：
  - 彻底告别遮挡画面的 2D 卡片与弹窗，歌词直接作为纯正 Three.js 3D 空间文字悬浮在巨型黑胶唱盘与唱片架之间的黄金留白带中。
  - 定制 GLSL 着色器实现 **纯白锐利字芯 + 克制中性外阴影**、按歌曲时间轴从左到右流畅推进的 **暖金流光填充**、随节拍呼吸的柔光光晕，并支持底部一键循环 **`3D 歌词（3 行）/ 单行 / 5 行 / 关`**。
  - Electron 桌面端透明置顶悬浮歌词同步升级至 MineRadio 纯白字芯 + 中性投影视觉基线（支持锁定鼠标穿透与悬停迷你控制条）。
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
