<div align="center">

# AURALIS — 高精度 3D 黑胶唱片架与试听室

[English](./README.md) | **简体中文**

基于 **Three.js**、**React** 与 **TypeScript** 构建的高精度 3D 黑胶唱片架、网易云音乐播放器与直驱唱机试听室。

**在线体验：** [https://yuanyinglong-91.github.io/vinyl-3d-shelf/](https://yuanyinglong-91.github.io/vinyl-3d-shelf/)

</div>

---

## 核心特性

- **接入网易云音乐账号（类 MineRadio 沉浸式真音乐播放器）**
  - 支持**网易云音乐 App 扫码登录**与 **Cookie（`MUSIC_U`）登录**。
  - **一键同步到 3D 唱片架**：将你的「我喜欢的音乐」、自建与收藏歌单、收藏专辑、每日推荐以及网易云全曲库搜索结果，直接压制成实体 3D 黑胶唱片上架。
  - **完整音轨播放与实时同步歌词**：支持 `标准 / 较高 / 极高 320k / 无损 FLAC / Hi-Res` 音质选择，点开专辑或歌单即可连续播放，并配备类 MineRadio 风格的**3D 悬浮实时滚动歌词舞台**（含翻译歌词）。
  - **完整播放队列与音频律动灯效**：支持 `顺序播放 / 整碟循环 / 单曲循环 / 随机播放`，播放时唱片架内置暖色 LED 灯带随音乐节奏律动呼吸。
- **高精度 3D 黑胶模型与直驱唱机**
  - **192 细分 `LatheGeometry` 12 寸 180g 黑胶盘片** + GPU 程序化 GLSL 抗锯齿微纹与径向各向异性着色器，呈现真实同心音轨、曲间亮环、死区滑道与“蝴蝶结”旋转反光。
  - **中空五面开口封套**，内嵌带半圆拇指切口的纸质防尘内衬、自动生成可阅读脊背、封底曲目表与条形码，以及 1024px 弧形排版盘芯标签。
  - **机械直驱黑胶唱机**：铝合金转盘、双排 72 点 `InstancedMesh` 频闪环、黄铜唱片镇、频闪棱镜灯、33/45 RPM 指示灯、Pitch 推子、S 型镀铬唱臂与动圈唱头，以真实 `33⅓ RPM` 随进度寻迹播放。
- **多曲目本地专辑上传、全球曲库检索与中英文实时切换**
  - 支持一次性上传封面、封底与**多首本地音频文件（`MP3 / FLAC / WAV / M4A / OGG`）**压制成完整本地黑胶专辑。
  - 内置 Apple Music / iTunes 与 MusicBrainz 全球专辑搜索，纯静态页面亦可直接使用。
  - 顶部导航栏内置一键 **`EN / 中文`** 中英文界面切换开关。

---

## 本地运行（内置免配置网易云桥接服务）

本地运行 `npm run dev` 时，Vite 会自动挂载内置的 `/ncm` 网易云 API 桥接服务——打开页面点击顶部 **网易云音乐 / NetEase Music** 扫码即可登录听歌：

```bash
npm install
npm run dev
```

## 在 GitHub Pages 线上站点使用网易云音乐

由于 GitHub Pages 为纯静态托管，无法在浏览器直接完成网易云 EAPI 加密签名，可通过以下任一方式接入：

1. **在本地启动项目自带的网易云桥接服务**，同时访问 [https://yuanyinglong-91.github.io/vinyl-3d-shelf/](https://yuanyinglong-91.github.io/vinyl-3d-shelf/)：
   ```bash
   npm run ncm-server
   ```
   然后在网页中点击 **网易云音乐 → 连接**（默认 `http://127.0.0.1:3000`）。
2. **或填入你部署在 Vercel / Zeabur / Render 的 HTTPS `NeteaseCloudMusicApi` 地址**，点击连接即可在任意设备扫码听歌。

## 快捷键

| 按键 | 功能 |
| --- | --- |
| `/` | 打开架上检索与在线搜索 |
| `Esc` | 关闭弹窗或将检视中的唱片放回架上 |
| `Space` | 播放 / 暂停黑胶唱机 |
| `←` / `→` | 检视模式下切换上一张 / 下一张专辑 |
