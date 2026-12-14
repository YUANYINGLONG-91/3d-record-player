import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppLang = 'en' | 'zh';

const LANG_KEY = 'auralis_ui_lang';

const DICT = {
  en: {
    pageTitle: 'AURALIS — High-Precision 3D Vinyl Record Shelf & Listening Room',
    searchPlaceholderShort: 'Search shelf or online catalog...',
    neteaseMusic: 'NetEase Music',
    onlineCatalog: 'Online Catalog',
    uploadAlbum: 'Upload Album',
    collectorRack: 'Collector Rack',
    galleryWall: 'Gallery Wall',
    turntableStage: 'Turntable Stage',
    resetCamera: 'Reset 3D Camera View',
    hoverHint: 'Click to inspect · Double-click to spin',
    lowerShelfView: 'Lower Shelf View',
    ultraPbr: 'Ultra PBR',
    balanced: 'Balanced',
    resetCuratedSet: 'Reset Curated Set',
    dropCoverCue: 'Drop album cover art to press onto a 3D vinyl record',
    themeWalnut: 'American Walnut & Brass',
    themeObsidian: 'Obsidian Wood & Steel',
    themeBirch: 'Nordic Birch & Silver',
    // Inspector
    inspectorEyebrow: '3D INSPECTOR',
    returnToShelf: 'Return (Esc)',
    slideVinylDisc: 'Slide Vinyl Disc',
    showFront: 'Show Front',
    flipBack: 'Flip Back',
    stopSpin: 'Stop Spin',
    spinDisc: 'Spin Disc',
    playingOnTurntable: 'Playing on Turntable — Restart',
    playOnTurntable: 'Play on Direct-Drive Turntable',
    tracklist: 'Tracklist',
    clickToDropNeedle: 'Click any track to drop needle',
    editCoverWax: 'Edit Cover / Wax',
    remove: 'Remove',
    // Turntable Bar
    turntableIdleHint: 'Double-click any record, connect NetEase Music, or click the 3D turntable to play',
    focusTurntable: 'Focus Turntable',
    lyrics: 'Lyrics',
    crackle: 'Crackle',
    srcNetease: 'NetEase Stream',
    srcLocal: 'Local Audio',
    srcPreview: 'iTunes Preview',
    srcSynth: 'Analog Synth',
    modeSequential: 'Play In Order',
    modeRepeatAll: 'Repeat Album',
    modeRepeatOne: 'Repeat Track',
    modeShuffle: 'Shuffle Tracks',
    // Vinyl finishes
    finishBlack: '180g Classic Black',
    finishRuby: 'Translucent Ruby Red',
    finishCobalt: 'Deep Cobalt Blue',
    finishAmber: 'Amber Gold',
    finishMint: 'Mint Cream',
    finishClear: 'Frosted Clear',
    // Search Modal
    myShelf: 'My Shelf',
    onlineSearchTab: 'Online Catalog Search',
    searchShelfInput: 'Search shelf by album title, artist, genre, year, or track...',
    searchOnlineInput: 'Search global catalog (e.g. Abbey Road, Daft Punk, City Pop)...',
    clear: 'Clear',
    search: 'Search',
    allGenres: 'All Genres',
    allRecordsHint: 'All records on your shelf — click any album to pull out and inspect in 3D',
    popular: 'Popular:',
    vinylPressing: 'Vinyl Pressing:',
    addToShelf: 'Add to 3D Shelf',
    pressing: 'Pressing...',
    searchingCatalog: 'Searching global album artwork & tracklists...',
    // Upload Modal
    editAlbumTitle: 'Edit Album & Pressing Finish',
    uploadAlbumTitle: 'Upload Custom Album & Cover Art',
    uploadAlbumSub: 'Drag & drop cover artwork (PNG/JPG/WebP) and optional audio tracks (MP3/WAV/FLAC); palette auto-extracts',
    dropCoverPrompt: 'Click or drop album cover art',
    dropCoverSub: 'Recommended: 1:1 high-res square image',
    backCoverReady: 'Back Cover Ready (Replace)',
    uploadBackCover: 'Optional: Upload Back Cover',
    audioLinked: 'Audio Linked (Replace)',
    uploadAudioMulti: 'Optional: Upload Audio Tracks (Multi)',
    extractedPalette: 'Extracted Sleeve & Label Palette:',
    albumTitle: 'Album Title *',
    artistBand: 'Artist / Band *',
    releaseYear: 'Release Year',
    genre: 'Genre',
    recordLabel: 'Record Label',
    catalogNo: 'Catalog No. (Spine Print)',
    vinylPressingShader: 'Vinyl Pressing Finish (PBR Shader)',
    jacketPaperStock: 'Jacket Paper Stock',
    jacketMatte: 'Matte Linen Stock',
    jacketGloss: 'Semi-Gloss Laminated',
    jacketKraft: 'Vintage Kraft Board',
    tracklistLabel: 'Tracklist (one per line, "Title - Duration")',
    collectorNotes: 'Collector Notes',
    cancel: 'Cancel',
    saveModel: 'Save & Refresh 3D Model',
    pressAndAdd: 'Press & Add to 3D Shelf',
    // NetEase Modal
    ncmTitle: 'NetEase Cloud Music Studio',
    ncmSubtitle: 'Sign in with your NetEase account, sync playlists & albums onto the 3D vinyl shelf, and stream full tracks with synced lyrics',
    apiBridge: 'API Bridge:',
    connect: 'Connect',
    checking: 'Checking...',
    localBridgeActive: 'Local Bridge Active',
    connected: 'Connected',
    bridgeOffline: 'Bridge Offline',
    accountSignIn: 'Account Sign In',
    myPlaylists: 'My Playlists',
    savedAlbums: 'Saved Albums',
    discover: 'Discover',
    neteaseSearch: 'NetEase Search',
    wax: 'Wax:',
    qrScanRec: 'QR Code Scan (Recommended)',
    pasteCookie: 'Paste MUSIC_U Cookie',
    refreshQr: 'Refresh QR Code',
    browseWithoutLogin: 'Browse Public Catalog Without Login',
    syncTop8: 'Sync Top 8 to 3D Shelf',
    pressTop8: 'Press Top 8 to Shelf',
    shelf: 'Shelf',
    spin: 'Spin',
    albumsTab: 'Albums',
    playlistsTab: 'Playlists',
    songsTab: 'Songs',
    ncmSearchInput: 'Search NetEase Cloud Music catalog (artist, album, playlist, or song)...',
    offlineGuideTitle: 'Connect a NetEase Cloud Music API Bridge',
    offlineGuideBody:
      'Static GitHub Pages sites cannot sign NetEase EAPI requests directly from the browser. Start the included local bridge or enter your deployed NeteaseCloudMusicApi HTTPS URL above:',
    offlineGuideHint: 'Starts local bridge at http://127.0.0.1:3000 — then click Connect above.',
    offlineGuideDev: 'Or run npm run dev locally where the embedded /ncm bridge is active automatically.',
    signOut: 'Sign Out',
  },
  zh: {
    pageTitle: 'AURALIS — 高精度 3D 黑胶唱片架与试听室',
    searchPlaceholderShort: '搜索架上唱片或在线曲库...',
    neteaseMusic: '网易云音乐',
    onlineCatalog: '在线曲库',
    uploadAlbum: '上传专辑',
    collectorRack: '立式唱片架',
    galleryWall: '封面陈列墙',
    turntableStage: '唱机舞台',
    resetCamera: '重置 3D 镜头视角',
    hoverHint: '点击抽出检视 · 双击唱机播放',
    lowerShelfView: '下层架视角',
    ultraPbr: '高精画质',
    balanced: '流畅节能',
    resetCuratedSet: '恢复典藏曲库',
    dropCoverCue: '松开鼠标即可将该专辑封面压制成 3D 黑胶唱片',
    themeWalnut: '美国胡桃木 × 黄铜',
    themeObsidian: '曜石黑木 × 钢灰',
    themeBirch: '北欧白桦 × 阳极银',
    // Inspector
    inspectorEyebrow: '3D 实体检视',
    returnToShelf: '放回架上 (Esc)',
    slideVinylDisc: '抽出黑胶唱盘',
    showFront: '看回封面',
    flipBack: '翻看封底',
    stopSpin: '停止盘面旋转',
    spinDisc: '盘面光影旋转',
    playingOnTurntable: '正在唱机播放 — 从头重放',
    playOnTurntable: '放到直驱黑胶唱机上播放',
    tracklist: '曲目表',
    clickToDropNeedle: '点击任意曲目即刻落针试听',
    editCoverWax: '编辑封面 / 材质',
    remove: '下架移除',
    // Turntable Bar
    turntableIdleHint: '双击架上唱片、登录网易云音乐或直接点击 3D 黑胶唱机即可落针播放',
    focusTurntable: '特写唱机',
    lyrics: '歌词',
    crackle: '黑胶底噪',
    srcNetease: '网易云音源',
    srcLocal: '本地音频',
    srcPreview: 'iTunes 试听',
    srcSynth: '模拟氛围音',
    modeSequential: '顺序播放',
    modeRepeatAll: '整碟循环',
    modeRepeatOne: '单曲循环',
    modeShuffle: '随机播放',
    // Vinyl finishes
    finishBlack: '180g 经典黑胶',
    finishRuby: '宝石红透明彩胶',
    finishCobalt: '深海钴蓝彩胶',
    finishAmber: '琥珀金彩胶',
    finishMint: '薄荷奶白彩胶',
    finishClear: '磨砂半透明胶',
    // Search Modal
    myShelf: '架上藏品',
    onlineSearchTab: '全球曲库搜专辑',
    searchShelfInput: '按专辑名、艺人、流派、年份或曲目检索架上唱片...',
    searchOnlineInput: '搜索全球专辑（如：Abbey Road、Daft Punk、City Pop）...',
    clear: '清空',
    search: '搜索',
    allGenres: '全部流派',
    allRecordsHint: '展示全部架上唱片 — 点击直接抽出黑胶并拉近镜头',
    popular: '热门检索：',
    vinylPressing: '胶片材质：',
    addToShelf: '上架到 3D 唱片架',
    pressing: '压制上架中...',
    searchingCatalog: '正在检索全球唱片封面与曲目档案...',
    // Upload Modal
    editAlbumTitle: '编辑专辑与黑胶材质',
    uploadAlbumTitle: '上传自定义专辑与封面',
    uploadAlbumSub: '支持拖入封面图（PNG/JPG/WebP）及批量本地音频文件（MP3/WAV/FLAC），自动提取封面配色',
    dropCoverPrompt: '点击或拖入专辑封面图',
    dropCoverSub: '建议 1:1 高分辨率正方形图片',
    backCoverReady: '已传封底图（点击更换）',
    uploadBackCover: '可选：上传自定义封底图',
    audioLinked: '已绑定音频（点击更换）',
    uploadAudioMulti: '可选：上传专辑音频（支持多选）',
    extractedPalette: '自动提取脊背/盘芯配色：',
    albumTitle: '专辑名称 *',
    artistBand: '艺术家 / 乐队 *',
    releaseYear: '发行年份',
    genre: '音乐流派',
    recordLabel: '唱片厂牌',
    catalogNo: '目录编号（脊背印字）',
    vinylPressingShader: '黑胶盘片压制颜色（PBR 着色器）',
    jacketPaperStock: '封套纸张质感',
    jacketMatte: '哑光亚麻特种纸',
    jacketGloss: '半光覆膜卡纸',
    jacketKraft: '复古牛皮纸板',
    tracklistLabel: '曲目列表（每行一首，支持“歌名 - 时长”）',
    collectorNotes: '收藏备注',
    cancel: '取消',
    saveModel: '保存修改并刷新 3D 模型',
    pressAndAdd: '压制并上架到 3D 唱片架',
    // NetEase Modal
    ncmTitle: '网易云音乐 3D 唱片工作台',
    ncmSubtitle: '扫码接入你的网易云音乐账号，一键同步歌单与收藏专辑到 3D 唱片架，支持完整播放与实时同步歌词',
    apiBridge: 'API 桥接地址：',
    connect: '连接',
    checking: '检测中...',
    localBridgeActive: '本地内置桥接已就绪',
    connected: '已连接',
    bridgeOffline: '桥接未连接',
    accountSignIn: '账号登录',
    myPlaylists: '我的歌单',
    savedAlbums: '收藏专辑',
    discover: '发现推荐',
    neteaseSearch: '网易云搜索',
    wax: '胶片：',
    qrScanRec: '网易云 App 扫码登录（推荐）',
    pasteCookie: '粘贴 MUSIC_U Cookie',
    refreshQr: '刷新二维码',
    browseWithoutLogin: '暂不登录，先浏览公开推荐歌单',
    syncTop8: '一键同步前 8 张到 3D 架',
    pressTop8: '压制前 8 张上架',
    shelf: '上架',
    spin: '播碟',
    albumsTab: '专辑',
    playlistsTab: '歌单',
    songsTab: '单曲',
    ncmSearchInput: '搜索网易云音乐曲库（歌手、专辑、歌单或单曲）...',
    offlineGuideTitle: '连接网易云音乐 API 桥接服务',
    offlineGuideBody:
      'GitHub Pages 纯静态站点无法在浏览器直接完成网易云 EAPI 加密签名。你可以在本地启动内置桥接服务，或在上方填入已部署的 HTTPS NeteaseCloudMusicApi 地址：',
    offlineGuideHint: '在本地 http://127.0.0.1:3000 启动桥接服务，然后点击上方“连接”。',
    offlineGuideDev: '或者直接在本地运行 npm run dev，内置的 /ncm 桥接会自动生效，无需额外配置。',
    signOut: '退出登录',
  },
} as const;

export type TranslationKey = keyof typeof DICT.en;

interface I18nContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (k) => DICT.en[k],
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(LANG_KEY) : null;
    return saved === 'zh' ? 'zh' : 'en';
  });

  const setLang = (next: AppLang) => {
    setLangState(next);
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, next);
  };

  const toggleLang = () => setLang(lang === 'en' ? 'zh' : 'en');

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = DICT[lang].pageTitle;
  }, [lang]);

  const t = (key: TranslationKey): string => DICT[lang][key];

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
