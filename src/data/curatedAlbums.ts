import type { AlbumRecord, VinylFinish, JacketFinish } from '../types/album';

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

interface CoverArtConfig {
  title: string;
  artist: string;
  subtitle: string;
  bgA: string;
  bgB: string;
  accent: string;
  ink: string;
  motif: 'sun' | 'grid' | 'wave' | 'rings' | 'prism' | 'arch' | 'mono' | 'orb';
}

function makeEditorialCover(cfg: CoverArtConfig): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let motifMarkup = '';
  switch (cfg.motif) {
    case 'sun':
      motifMarkup = `
        <circle cx="512" cy="450" r="235" fill="url(#accentGrad)" opacity="0.92"/>
        <path d="M120 555 H904 M120 595 H904 M120 640 H904 M120 690 H904" stroke="${cfg.bgA}" stroke-width="14"/>
        <rect x="92" y="92" width="840" height="840" fill="none" stroke="${cfg.ink}" stroke-opacity="0.22" stroke-width="2"/>
      `;
      break;
    case 'grid':
      motifMarkup = `
        <g stroke="${cfg.accent}" stroke-opacity="0.45" stroke-width="2">
          ${Array.from({ length: 9 }, (_, i) => `<line x1="${152 + i * 90}" y1="180" x2="${152 + i * 90}" y2="740"/>`).join('')}
          ${Array.from({ length: 7 }, (_, i) => `<line x1="152" y1="${180 + i * 93}" x2="872" y2="${180 + i * 93}"/>`).join('')}
        </g>
        <rect x="332" y="330" width="360" height="260" fill="${cfg.accent}" opacity="0.9"/>
        <circle cx="512" cy="460" r="88" fill="${cfg.bgA}"/>
      `;
      break;
    case 'wave':
      motifMarkup = `
        <g fill="none" stroke="${cfg.accent}" stroke-width="6" opacity="0.88">
          ${Array.from({ length: 12 }, (_, i) => {
            const y = 250 + i * 38;
            const amp = 24 + (i % 4) * 14;
            return `<path d="M110 ${y} Q 310 ${y - amp} 512 ${y} T 914 ${y}"/>`;
          }).join('')}
        </g>
        <circle cx="760" cy="245" r="72" fill="${cfg.ink}" opacity="0.14"/>
      `;
      break;
    case 'rings':
      motifMarkup = `
        <g fill="none" stroke="${cfg.accent}">
          ${Array.from({ length: 10 }, (_, i) => `<circle cx="512" cy="445" r="${46 + i * 28}" stroke-width="${i % 2 === 0 ? 5 : 2}" opacity="${0.9 - i * 0.06}"/>`).join('')}
        </g>
        <circle cx="512" cy="445" r="22" fill="${cfg.ink}"/>
      `;
      break;
    case 'prism':
      motifMarkup = `
        <polygon points="512,185 775,650 249,650" fill="none" stroke="${cfg.ink}" stroke-width="10"/>
        <polygon points="512,240 725,615 299,615" fill="${cfg.accent}" fill-opacity="0.22"/>
        <line x1="80" y1="470" x2="388" y2="410" stroke="#ffffff" stroke-width="8" opacity="0.9"/>
        <line x1="636" y1="410" x2="944" y2="350" stroke="#ff5e5b" stroke-width="8"/>
        <line x1="644" y1="422" x2="944" y2="405" stroke="#ffbe0b" stroke-width="8"/>
        <line x1="652" y1="434" x2="944" y2="462" stroke="#3a86ff" stroke-width="8"/>
        <line x1="660" y1="446" x2="944" y2="520" stroke="#8ac926" stroke-width="8"/>
      `;
      break;
    case 'arch':
      motifMarkup = `
        <path d="M270 710 V420 A242 242 0 0 1 754 420 V710 Z" fill="url(#accentGrad)" opacity="0.88"/>
        <path d="M350 710 V440 A162 162 0 0 1 674 440 V710 Z" fill="${cfg.bgA}"/>
        <circle cx="512" cy="420" r="64" fill="${cfg.ink}" opacity="0.92"/>
      `;
      break;
    case 'mono':
      motifMarkup = `
        <rect x="120" y="145" width="784" height="480" fill="${cfg.accent}" opacity="0.16"/>
        <rect x="160" y="185" width="210" height="400" fill="${cfg.accent}"/>
        <rect x="405" y="185" width="210" height="400" fill="${cfg.ink}" opacity="0.85"/>
        <rect x="650" y="185" width="210" height="400" fill="${cfg.accent}" opacity="0.55"/>
      `;
      break;
    case 'orb':
      motifMarkup = `
        <circle cx="512" cy="425" r="230" fill="url(#accentGrad)"/>
        <ellipse cx="512" cy="425" rx="330" ry="90" transform="rotate(-18 512 425)" fill="none" stroke="${cfg.ink}" stroke-width="6" opacity="0.72"/>
        <ellipse cx="512" cy="425" rx="285" ry="68" transform="rotate(14 512 425)" fill="none" stroke="${cfg.ink}" stroke-width="2" opacity="0.45"/>
      `;
      break;
  }

  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
      <defs>
        <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${cfg.bgA}"/>
          <stop offset="100%" stop-color="${cfg.bgB}"/>
        </linearGradient>
        <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${cfg.accent}"/>
          <stop offset="100%" stop-color="${cfg.ink}" stop-opacity="0.75"/>
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" fill="url(#bgGrad)"/>
      ${motifMarkup}
      <text x="96" y="836" font-family="Georgia, 'Times New Roman', serif" font-size="58" font-weight="700" fill="${cfg.ink}" letter-spacing="-1">${esc(cfg.title)}</text>
      <text x="98" y="896" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="600" fill="${cfg.accent}" letter-spacing="4">${esc(cfg.artist.toUpperCase())}</text>
      <text x="926" y="896" text-anchor="end" font-family="ui-monospace, monospace" font-size="22" fill="${cfg.ink}" opacity="0.6">${esc(cfg.subtitle)}</text>
    </svg>
  `);
}

interface RawSeed {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  label: string;
  catalogNo: string;
  vinylFinish: VinylFinish;
  jacketFinish: JacketFinish;
  bgA: string;
  bgB: string;
  accent: string;
  ink: string;
  motif: CoverArtConfig['motif'];
  tracks: Array<[string, string]>;
  notes: string;
}

const SEEDS: RawSeed[] = [
  {
    id: 'curated-midnight-blue',
    title: 'Midnight Blue Note',
    artist: 'Kenny & Quartet',
    year: '1963',
    genre: 'Hard Bop Jazz',
    label: 'Blue Horizon Records',
    catalogNo: 'BH-4123',
    vinylFinish: 'cobalt-blue',
    jacketFinish: 'matte-linen',
    bgA: '#0b192c',
    bgB: '#122c4a',
    accent: '#4ea8de',
    ink: '#f0f5fa',
    motif: 'mono',
    tracks: [
      ['Chitlins con Carne', '5:30'],
      ['Mule', '6:56'],
      ['Soul Lament', '2:45'],
      ['Midnight Blue', '4:02'],
      ['Wavy Gravy', '5:47'],
      ['Saturday Night Blues', '6:16'],
    ],
    notes: '180g cobalt-blue audiophile reissue, direct analog master cut.',
  },
  {
    id: 'curated-pacific-breeze',
    title: 'Pacific Breeze',
    artist: 'Tatsuro & Waves',
    year: '1982',
    genre: 'City Pop',
    label: 'Shonan Stereo',
    catalogNo: 'SS-1982',
    vinylFinish: 'amber-gold',
    jacketFinish: 'semi-gloss',
    bgA: '#1d142b',
    bgB: '#4a1c40',
    accent: '#ff8a5b',
    ink: '#fff2e6',
    motif: 'sun',
    tracks: [
      ['Sparkle Dusk', '4:14'],
      ['Love Talkin’', '4:18'],
      ['Morning Glory', '3:28'],
      ['Silent Screamer', '5:29'],
      ['Your Eyes', '3:14'],
    ],
    notes: '1980s Tokyo coastal dusk groove pressed on translucent amber gold vinyl.',
  },
  {
    id: 'curated-prism-echoes',
    title: 'Spectrum of Echoes',
    artist: 'Lunar Ensemble',
    year: '1973',
    genre: 'Progressive Rock',
    label: 'Harvest Vault',
    catalogNo: 'HV-073',
    vinylFinish: 'black-180g',
    jacketFinish: 'matte-linen',
    bgA: '#0d0d10',
    bgB: '#1b1d24',
    accent: '#d9a441',
    ink: '#f4f4f6',
    motif: 'prism',
    tracks: [
      ['Speak to Breath', '3:58'],
      ['Time Pendulum', '6:53'],
      ['Great Gig Sky', '4:36'],
      ['Us and Them', '7:49'],
      ['Brain Eclipse', '5:51'],
    ],
    notes: 'Iconic prism concept album pressed on heavyweight 180g black vinyl.',
  },
  {
    id: 'curated-kyoto-rain',
    title: 'Kyoto Rain Reflections',
    artist: 'Haruka Nakamura Lab',
    year: '2019',
    genre: 'Ambient Jazz',
    label: 'Kissa Pressing',
    catalogNo: 'KP-019',
    vinylFinish: 'frosted-clear',
    jacketFinish: 'matte-linen',
    bgA: '#1b2621',
    bgB: '#2d3b34',
    accent: '#b7cebf',
    ink: '#f2efe8',
    motif: 'rings',
    tracks: [
      ['First Tram in Kamogawa', '4:52'],
      ['Cedar & Tea Steam', '5:18'],
      ['Paper Lanterns', '3:44'],
      ['Rain on Tatami', '6:12'],
    ],
    notes: 'Frosted clear limited pressing inspired by Kyoto jazz kissa listening bars.',
  },
  {
    id: 'curated-velvet-horizon',
    title: 'Velvet Horizon',
    artist: 'Daft & Analog',
    year: '2013',
    genre: 'Electronic / French House',
    label: 'Columbia Analog',
    catalogNo: 'CA-2013',
    vinylFinish: 'black-180g',
    jacketFinish: 'semi-gloss',
    bgA: '#161314',
    bgB: '#2b2022',
    accent: '#e09f3e',
    ink: '#faf3e8',
    motif: 'orb',
    tracks: [
      ['Give Life Back', '4:34'],
      ['Giorgio Modular', '9:04'],
      ['Instant Crush', '5:37'],
      ['Touch (Analogue)', '8:18'],
      ['Contact', '6:21'],
    ],
    notes: 'All-analog modular synthesizers and live studio drums on 180g audiophile vinyl.',
  },
  {
    id: 'curated-terracotta',
    title: 'Terracotta Courtyard',
    artist: 'Nadia Solis',
    year: '2021',
    genre: 'Neo-Soul / Bossa',
    label: 'Solstice Audio',
    catalogNo: 'SA-088',
    vinylFinish: 'ruby-red',
    jacketFinish: 'kraft-board',
    bgA: '#421814',
    bgB: '#7a2e22',
    accent: '#f4b97c',
    ink: '#fdf3ea',
    motif: 'arch',
    tracks: [
      ['Afternoon Apricot', '3:51'],
      ['Samba de Varanda', '4:22'],
      ['Clay & Jasmine', '4:05'],
      ['Rio Midnight', '5:11'],
    ],
    notes: 'Uncoated kraft board jacket paired with translucent ruby-red vinyl.',
  },
  {
    id: 'curated-nordic-wire',
    title: 'Architecture of Silence',
    artist: 'Ólafur & Strings',
    year: '2018',
    genre: 'Modern Classical',
    label: 'Nordic Grammophon',
    catalogNo: 'NG-304',
    vinylFinish: 'mint-cream',
    jacketFinish: 'matte-linen',
    bgA: '#dad7cd',
    bgB: '#c5c9be',
    accent: '#3a5a40',
    ink: '#1c231e',
    motif: 'grid',
    tracks: [
      ['Re:membering', '6:04'],
      ['Unfold', '3:32'],
      ['Saman', '2:12'],
      ['Ypsilon', '4:50'],
      ['Doria', '4:18'],
    ],
    notes: 'Minimalist Nordic chamber strings on limited mint-cream colored wax.',
  },
  {
    id: 'curated-tidal-pulse',
    title: 'Tidal Pulse',
    artist: 'Floating Currents',
    year: '2020',
    genre: 'IDM / Downtempo',
    label: 'Warp Meridian',
    catalogNo: 'WM-441',
    vinylFinish: 'black-180g',
    jacketFinish: 'matte-linen',
    bgA: '#0b1e22',
    bgB: '#123a42',
    accent: '#4cc9b0',
    ink: '#ebf8f5',
    motif: 'wave',
    tracks: [
      ['LesAlpx', '4:41'],
      ['Bias', '5:08'],
      ['Sea Watch', '3:54'],
      ['Anasickmodular', '3:12'],
    ],
    notes: 'Rich high-frequency detail with wide analog dynamic range.',
  },
  {
    id: 'curated-kind-of-gold',
    title: 'Modal Conversations',
    artist: 'Miles Collective',
    year: '1959',
    genre: 'Modal Jazz',
    label: 'Prestige Stereo',
    catalogNo: 'PS-1355',
    vinylFinish: 'black-180g',
    jacketFinish: 'matte-linen',
    bgA: '#151515',
    bgB: '#26221c',
    accent: '#d4a373',
    ink: '#f7f1e5',
    motif: 'rings',
    tracks: [
      ['So What', '9:22'],
      ['Freddie Freeloader', '9:46'],
      ['Blue in Green', '5:37'],
      ['All Blues', '11:33'],
    ],
    notes: 'Landmark modal jazz session in heavyweight linen-textured archival sleeve.',
  },
  {
    id: 'curated-crimson-velvet',
    title: 'In the Crimson Hall',
    artist: 'King Red Orchestra',
    year: '1969',
    genre: 'Art Rock',
    label: 'Island Archive',
    catalogNo: 'IA-911',
    vinylFinish: 'ruby-red',
    jacketFinish: 'semi-gloss',
    bgA: '#2a080d',
    bgB: '#590d22',
    accent: '#ff758f',
    ink: '#fff0f3',
    motif: 'sun',
    tracks: [
      ['21st Century Mirror', '7:24'],
      ['I Talk to the Wind', '6:04'],
      ['Epitaph', '8:47'],
      ['Moonchild', '12:13'],
    ],
    notes: 'Collector crimson pressing with laminated semi-gloss sleeve finish.',
  },
  {
    id: 'curated-shibuya-night',
    title: 'Neon Shibuya 1986',
    artist: 'Anri & Studio',
    year: '1986',
    genre: 'City Pop / Funk',
    label: 'For Life Records',
    catalogNo: 'FL-8602',
    vinylFinish: 'cobalt-blue',
    jacketFinish: 'semi-gloss',
    bgA: '#130933',
    bgB: '#2b126b',
    accent: '#00f5d4',
    ink: '#f6f3ff',
    motif: 'grid',
    tracks: [
      ['Cat’s Eye Express', '3:28'],
      ['Windy Summer', '4:08'],
      ['Remember Summer Days', '4:55'],
      ['Last Summer Whisper', '5:02'],
    ],
    notes: 'Late-night Shibuya funk grooves pressed on translucent cobalt blue vinyl.',
  },
  {
    id: 'curated-desert-mirage',
    title: 'Sahara Nocturne',
    artist: 'Tinariwen Ensemble',
    year: '2017',
    genre: 'Desert Blues',
    label: 'Wedge Analog',
    catalogNo: 'WA-055',
    vinylFinish: 'amber-gold',
    jacketFinish: 'kraft-board',
    bgA: '#3d2817',
    bgB: '#6b4523',
    accent: '#f4a261',
    ink: '#fbf2e8',
    motif: 'arch',
    tracks: [
      ['Tiwayyen', '3:42'],
      ['Sastanàqqàm', '3:24'],
      ['Ténéré Tàqqàl', '4:19'],
      ['Nànnuflày', '5:06'],
    ],
    notes: 'Textured kraft sleeve paired with desert sunset amber gold vinyl.',
  },
];

export const CURATED_ALBUMS: AlbumRecord[] = SEEDS.map((s, idx) => ({
  id: s.id,
  title: s.title,
  artist: s.artist,
  year: s.year,
  genre: s.genre,
  label: s.label,
  catalogNo: s.catalogNo,
  coverUrl: makeEditorialCover({
    title: s.title,
    artist: s.artist,
    subtitle: `${s.year} · ${s.catalogNo}`,
    bgA: s.bgA,
    bgB: s.bgB,
    accent: s.accent,
    ink: s.ink,
    motif: s.motif,
  }),
  vinylFinish: s.vinylFinish,
  jacketFinish: s.jacketFinish,
  palette: {
    primary: s.bgA,
    secondary: s.bgB,
    accent: s.accent,
    textOnPrimary: s.ink,
  },
  tracks: s.tracks.map(([title, duration], tIdx) => ({
    number: tIdx + 1,
    title,
    duration,
  })),
  source: 'curated',
  notes: s.notes,
  createdAt: Date.now() - (SEEDS.length - idx) * 60000,
}));
