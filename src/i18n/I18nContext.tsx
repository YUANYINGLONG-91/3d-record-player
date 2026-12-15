import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppLang = 'en' | 'zh';

const LANG_KEY = 'auralis_ui_lang';

const DICT = {
  en: {
    pageTitle: 'AURALIS — 3D Record Player & Hi-Fi Listening Room',
    searchPlaceholderShort: 'Search songs & albums online...',
    musicAccounts: 'Accounts',
    uploadAlbum: 'Upload',
    collectorRack: 'Collector Rack',
    galleryWall: 'Gallery Wall',
    turntableStage: 'Turntable Stage',
    resetCamera: 'Reset 3D Camera View',
    hoverHint: 'Click to inspect · Double-click to spin',
    lowerShelfView: 'Lower Shelf',
    ultraPbr: 'Ultra PBR',
    balanced: 'Balanced',
    resetCuratedSet: 'Reset Curated Set',
    dropCoverCue: 'Drop an album cover or local MP3/FLAC album folder to press onto 3D vinyl',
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
    turntableIdleHint: 'Search any song online, double-click a record, or click the 3D turntable to play',
    focusTurntable: 'Focus Turntable',
    lyrics: 'Lyrics',
    crackle: 'Crackle',
    srcNetease: 'NetEase',
    srcQqmusic: 'QQ Music',
    srcSpotify: 'Spotify',
    srcLocal: 'Local Audio',
    srcPreview: 'Preview',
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
    // Search Modal (Online-First)
    onlineSearchTab: 'Online Song & Album Search',
    myShelf: 'My Shelf',
    songsTab: 'Songs',
    albumsTab: 'Albums',
    playlistsTab: 'Playlists',
    searchOnlineInput: 'Search songs, artists, or albums online (e.g. Daft Punk, Jay Chou, Miles Davis)...',
    searchShelfInput: 'Filter records currently on your 3D shelf...',
    clear: 'Clear',
    search: 'Search',
    allGenres: 'All Genres',
    allRecordsHint: 'All records on your 3D shelf — click to pull out & inspect',
    popular: 'Trending:',
    vinylPressing: 'Wax:',
    addToShelf: 'Add to Shelf',
    spinNow: 'Spin',
    pressing: 'Pressing...',
    searchingCatalog: 'Searching music catalog...',
    sourceGlobal: 'Global (iTunes)',
    sourceNetease: 'NetEase',
    sourceQq: 'QQ Music',
    sourceSpotify: 'Spotify',
    // Upload Modal
    editAlbumTitle: 'Edit Album & Pressing Finish',
    uploadAlbumTitle: 'Upload Custom Album & Audio',
    uploadAlbumSub: 'Drag & drop cover artwork (PNG/JPG/WebP) and multiple local audio tracks (MP3/WAV/FLAC)',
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
    // Multi-Platform Accounts Hub
    accountsHubTitle: 'Music Accounts & Library Sync',
    accountsHubSub: 'Direct in-app QR login for NetEase Cloud Music & QQ Music, plus Spotify OAuth — sync your playlists & albums to the 3D shelf',
    neteaseTab: 'NetEase Music',
    qqTab: 'QQ Music',
    spotifyTab: 'Spotify',
    myPlaylists: 'My Playlists',
    savedAlbums: 'Saved Albums',
    discover: 'Discover',
    syncTop8: 'Replace Shelf with Library',
    syncingAccount: 'Syncing your library to 3D shelf...',
    syncedAccountToast: 'Shelf updated — Liked Music & Favorites featured on top rail',
    shelf: 'Shelf',
    spin: 'Spin',
    signOut: 'Sign Out',
    refreshQr: 'Refresh QR Code',
    desktopRequiredTitle: 'Direct QR Login Available in AURALIS Desktop App',
    desktopRequiredDesc:
      'You are viewing the Web Showcase on GitHub Pages. Download the AURALIS Windows Desktop App to scan QR codes directly inside the app for NetEase Cloud Music and QQ Music with zero API setup.',
    downloadDesktopBtn: 'Download Desktop App (.exe)',
    openQqNativeWindow: 'Open In-App QQ / WeChat Scan Window',
    spotifyConnectTitle: 'Connect Your Spotify Account (OAuth 2.0 PKCE)',
    spotifyConnectBtn: 'Sign In with Spotify',
    copyRedirectUri: 'Copy Redirect URI',
    copied: 'Copied!',
    connected: 'Connected',
    // v2.1 Share Poster & Room Ambiance
    sharePoster: 'Share Poster',
    posterTitle: 'Share Your 3D Vinyl Shelf',
    posterSubtitle: 'Generate a high-resolution editorial poster of your 3D listening room & top 6 records',
    posterGenerating: 'Rendering high-resolution poster...',
    posterHeadlineLabel: 'Poster Headline',
    posterCuratorLabel: 'Curator Signature',
    posterStyleDark: 'Obsidian Brass',
    posterStyleCream: 'Gallery Print',
    posterCopyImage: 'Copy Image',
    posterDownloadPng: 'Download PNG',
    ambianceStudio: 'Studio',
    ambianceRain: 'Rainy Night',
    ambianceNeon: 'Neon Bar',
    rainSound: 'Rain Audio',
  },
  zh: {
    pageTitle: 'AURALIS — 高精度 3D 唱片播放器与试听室',
    searchPlaceholderShort: '全网搜索歌曲、专辑或歌手...',
    musicAccounts: '音乐账号',
    uploadAlbum: '上传专辑',
    collectorRack: '立式唱片架',
    galleryWall: '封面陈列墙',
    turntableStage: '唱机舞台',
    resetCamera: '重置 3D 镜头视角',
    hoverHint: '点击抽出检视 · 双击唱机播放',
    lowerShelfView: '下层架视角',
    ultraPbr: '高精画质',
    balanced: '流畅节能',
    resetCuratedSet: '恢复热门专辑',
    dropCoverCue: '松开鼠标即可将封面图或本地 MP3/FLAC 专辑文件夹直接压制成 3D 黑胶',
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
    turntableIdleHint: '点击顶部搜索全网歌曲、双击架上唱片或点击 3D 黑胶唱机即可播放',
    focusTurntable: '特写唱机',
    lyrics: '歌词',
    crackle: '黑胶底噪',
    srcNetease: '网易云',
    srcQqmusic: 'QQ 音乐',
    srcSpotify: 'Spotify',
    srcLocal: '本地音频',
    srcPreview: '在线试听',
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
    // Search Modal (Online-First)
    onlineSearchTab: '全网搜歌 / 搜专辑',
    myShelf: '架上藏品',
    songsTab: '单曲',
    albumsTab: '专辑',
    playlistsTab: '歌单',
    searchOnlineInput: '直接输入歌名、歌手或专辑全网搜索（如：周杰伦、Daft Punk、The Weeknd）...',
    searchShelfInput: '检索当前已摆放在 3D 唱片架上的专辑...',
    clear: '清空',
    search: '搜索',
    allGenres: '全部流派',
    allRecordsHint: '当前 3D 唱片架全部藏品 — 点击直接抽出检视',
    popular: '热门推荐：',
    vinylPressing: '胶片：',
    addToShelf: '上架',
    spinNow: '播碟',
    pressing: '压制中...',
    searchingCatalog: '正在检索曲库...',
    sourceGlobal: '全球曲库 (iTunes)',
    sourceNetease: '网易云音乐',
    sourceQq: 'QQ 音乐',
    sourceSpotify: 'Spotify',
    // Upload Modal
    editAlbumTitle: '编辑专辑与黑胶材质',
    uploadAlbumTitle: '上传自定义专辑与音频',
    uploadAlbumSub: '支持拖入封面图（PNG/JPG/WebP）及批量本地音频文件（MP3/WAV/FLAC）',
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
    // Multi-Platform Accounts Hub
    accountsHubTitle: '多平台音乐账号与歌单同步',
    accountsHubSub: '桌面端内置免配置扫码登录（网易云音乐 / QQ 音乐）及 Spotify OAuth，一键将歌单与专辑压制成 3D 黑胶',
    neteaseTab: '网易云音乐',
    qqTab: 'QQ 音乐',
    spotifyTab: 'Spotify',
    myPlaylists: '我的歌单',
    savedAlbums: '收藏专辑',
    discover: '发现推荐',
    syncTop8: '同步替换整个唱片架',
    syncingAccount: '正在将你的账号喜欢音乐与收藏同步到 3D 唱片架...',
    syncedAccountToast: '已替换为你的专属曲库 — 喜欢的音乐已置顶至最显眼展架',
    shelf: '上架',
    spin: '播碟',
    signOut: '退出登录',
    refreshQr: '刷新二维码',
    desktopRequiredTitle: '桌面客户端内可直接免配置扫码登录',
    desktopRequiredDesc:
      '当前页面为 GitHub Pages 网页展示版。下载 AURALIS Windows 桌面软件端后，打开软件即可直接扫码登录网易云音乐与 QQ 音乐听歌，无需任何 API 配置。',
    downloadDesktopBtn: '下载 Windows 桌面软件端 (.exe)',
    openQqNativeWindow: '打开软件内 QQ / 微信扫码窗口',
    spotifyConnectTitle: '连接你的 Spotify 账号（OAuth 2.0 PKCE）',
    spotifyConnectBtn: '登录 Spotify 账号',
    copyRedirectUri: '复制回调地址',
    copied: '已复制！',
    connected: '已登录',
    // v2.1 Share Poster & Room Ambiance
    sharePoster: '分享唱片架海报',
    posterTitle: '生成你的 3D 黑胶唱片架品味海报',
    posterSubtitle: '一键合成 3D 听音室实景 + Top 6 收藏唱片高清海报，适合分享到朋友圈、小红书与 X',
    posterGenerating: '正在渲染高清杂志风海报...',
    posterHeadlineLabel: '海报主标题',
    posterCuratorLabel: '收藏家署名',
    posterStyleDark: '黑金黑胶风',
    posterStyleCream: '美术馆画册风',
    posterCopyImage: '复制图片',
    posterDownloadPng: '保存高清 PNG',
    ambianceStudio: '暖秋晴室',
    ambianceRain: '深夜雨夜',
    ambianceNeon: '霓虹黑胶店',
    rainSound: '窗外雨声',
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
