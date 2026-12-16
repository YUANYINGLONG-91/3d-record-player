<div align="center">

<img src="./build/icon.png" alt="VinylFM 图标" width="96" height="96" />

# VinylFM v4.0 — 3D 黑胶唱片机 & 沉浸式全景窗景听音室

[English](./README.md) | **简体中文**

[![在线网页展示](https://img.shields.io/badge/在线网页展示-GitHub%20Pages-e09f3e?style=for-the-badge)](https://yuanyinglong-91.github.io/VinylFM/)
[![下载桌面客户端](https://img.shields.io/badge/下载桌面端-Win%20%7C%20macOS%20%7C%20Linux-1f8b4c?style=for-the-badge)](https://github.com/YUANYINGLONG-91/VinylFM/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8a249?style=for-the-badge)](./LICENSE)

[![Three.js](https://img.shields.io/badge/Three.js-0.176-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![GLSL Shaders](https://img.shields.io/badge/GLSL-玻璃雨滴%20%2B%20Bloom-e09f3e?style=flat-square)](https://threejs.org/)
[![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

*基于 Three.js + GLSL + Electron 打造的私人 3D 黑胶听音室与多平台音乐播放器 — 内置 **5 大原生 1.0× 实拍无缝循环动态窗景**、**自定义图片/动态视频导入**、**三态同步歌词系统（电影流光字幕条 / MineRadio 景深沉浸黑胶舞台 / Electron 透明置顶桌面歌词）**、**歌单单曲真实封面全链路联动**、**无限扩容多页 3D 唱片架与全曲库管理抽屉**、**GLSL 光学折射玻璃雨滴**、**真 HDR 选择性电影泛光**、**4 轨白噪音混音台**，以及桌面端免配置直接扫码登录网易云音乐与 QQ 音乐。*

### 快速访问
- **在线网页版（GitHub Pages）**：https://yuanyinglong-91.github.io/VinylFM/
- **全平台桌面客户端下载（Windows `.exe` / macOS `.dmg` / Linux `.AppImage`）**：https://github.com/YUANYINGLONG-91/VinylFM/releases/latest

<br />

<img src="./docs/assets/demo-showcase.gif" alt="VinylFM 3D 唱片播放器实机动态演示" width="100%" />

</div>

---

## VinylFM v4.0 核心亮点

- **全新品牌重塑（VinylFM）**：更简洁好记、更具独立产品辨识度的品牌体系，同步覆盖网页端、Windows 桌面 `.exe`、3D 真空管胆机黄铜铭牌（`VINYLFM MODEL-88`）、分享海报水印与系统托盘。
- **三态同步歌词系统 + 全曲库通用歌词源**：
  - **模式 1 · 电影流光字幕条（默认）**：紧凑贴合在底部播放栏上方，支持暖金进度流光与双语译文，0% 遮挡 3D 唱片封面与全景窗景。
  - **模式 2 · 黑胶沉浸歌词舞台（对标 MineRadio / Apple Music）**：保留窗外流动实拍视频作为液态玻璃柔焦背景，左侧展示**当前播放单曲的真实专辑封面** + 旋转黑胶盘片 + 动态声波，右侧为景深模糊大字号滚动歌词，支持点击任意一句歌词立即跳转播放、译文与字号切换。
  - **模式 3 · Electron 透明置顶桌面歌词（桌面端专属）**：独立透明无边框悬浮歌词窗，悬停呼出迷你控制条，支持一键锁定鼠标穿透（系统托盘随时解锁）。
  - **4 级通用歌词源**：网易云/QQ 官方歌词 + 双语翻译、本地拖入专辑文件夹同名 `.lrc` 解析，以及免费开放 **LRCLIB** 毫秒级同步歌词自动兜底。
- **歌单内单曲真实封面全链路联动**：播放网易云、QQ 音乐或 Spotify 歌单中的任意歌曲时，**唱机旁独立黄铜展示架**、**3D 旋转黑胶盘心厂牌**、**底部播放条**、**沉浸歌词舞台**与**曲目列表缩略图**全部实时切换为**正在播放单曲自己的真实专辑封面**，而架子原槽位上的歌单实体封套稳稳保留原封面不动。
- **无限扩容多页 3D 唱片架 + 全曲库管理抽屉**：解除 15 张同步限制，支持同步上百张歌单与收藏专辑（首屏秒加载 + 后台懒加载曲目，IndexedDB 轻量化防卡顿）；每页固定 15 张黄金无遮挡陈列，底部胶囊 `‹ 第 1 / N 页 ›` 与 `[` / `]` 快捷键丝滑翻页；左侧「全部曲库」抽屉支持筛选、搜索、**星标置顶到顶部 3 个英雄展台**、自定义排序与一键定位跳页。
- **固定槽位不乱序 + 播放直达唱机专属展示架**：彻底根治播放/检视或添加新歌单时整架唱片错位洗牌、穿模横飞等显示 Bug；选中歌单/专辑点击播放后直接丝滑飞落到唱机旁独立展示架上，抽出检视时轻点右键即可放回架上且不打断当前音乐。
- **原生 `1.0×` 实拍窗景 + Electron HTTP 206 流式解码**：恢复 5 大实拍窗景原生自然倍速，修复桌面客户端本地 `.mp4` 缺少 MIME 与 `Accept-Ranges` 导致的画面静态卡顿，日落海浪等 5 段实拍窗景开箱即流畅动态循环。

---

## 5 大真实动态视频全景窗景 & 核心界面

| 🌃 东京雨夜爵士公寓（GLSL 玻璃雨滴 + 夜景散景） | 🌅 马里布海滨日落（真实动态海浪 + 暖金光柱） |
| :---: | :---: |
| <img src="./docs/assets/tokyo-rain.png" alt="东京雨夜爵士公寓" width="100%" /> | <img src="./docs/assets/hero-overview.png" alt="马里布海滨日落" width="100%" /> |

| ❄️ 北欧雪夜极光木屋（动态极光 + 飘雪 + 壁炉火光） | 🌿 京都晴日庭院（蓝天晴云 + 摇曳翠竹） |
| :---: | :---: |
| <img src="./docs/assets/nordic-cabin.png" alt="北欧雪夜极光木屋" width="100%" /> | <img src="./docs/assets/kyoto-sunny.png" alt="京都晴日庭院" width="100%" /> |

| 🌆 赛博霓虹黑胶酒馆（HDR 霓虹管 + 未来高楼） | 🎤 黑胶沉浸歌词舞台（MineRadio 液态玻璃风） |
| :---: | :---: |
| <img src="./docs/assets/neon-bar.png" alt="赛博霓虹黑胶酒馆" width="100%" /> | <img src="./docs/assets/lyric-stage.png" alt="黑胶沉浸歌词舞台" width="100%" /> |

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
| 三态同步歌词（流光字幕条 + 景深沉浸舞台 + LRCLIB + 本地 `.lrc`） | ✅ | ✅ |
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
