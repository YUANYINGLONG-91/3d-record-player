import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const ALLOWED_IMAGE_HOSTS = [
  'mzstatic.com',
  'coverartarchive.org',
  'archive.org',
  'musicbrainz.org',
  'deezer.com',
  'dzcdn.net',
  'discogs.com',
  'scdn.co',
  'last.fm',
  'fastly.net',
  'akamaized.net',
  'music.126.net',
  '126.net',
  'y.gtimg.cn',
  'gtimg.cn',
  'y.qq.com',
  'qpic.cn',
  'qlogo.cn',
];

function isAllowedImageHost(hostname) {
  const host = hostname.toLowerCase();
  return ALLOWED_IMAGE_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

let ncmApiCache = null;
function getNcmApi() {
  if (!ncmApiCache) {
    ncmApiCache = require('@neteasecloudmusicapienhanced/api');
  }
  return ncmApiCache;
}

const NCM_ROUTE_MAP = {
  '/login/qr/key': 'login_qr_key',
  '/login/qr/create': 'login_qr_create',
  '/login/qr/check': 'login_qr_check',
  '/login/status': 'login_status',
  '/user/account': 'user_account',
  '/user/playlist': 'user_playlist',
  '/album/sublist': 'album_sublist',
  '/recommend/resource': 'recommend_resource',
  '/recommend/songs': 'recommend_songs',
  '/playlist/detail': 'playlist_detail',
  '/playlist/track/all': 'playlist_track_all',
  '/album': 'album',
  '/cloudsearch': 'cloudsearch',
  '/song/url/v1': 'song_url_v1',
  '/song/url': 'song_url',
  '/lyric': 'lyric',
  '/top/playlist': 'top_playlist',
  '/personalized': 'personalized',
};

// In-memory store for active QQ QR login sessions
const qqQrSessions = new Map();

function calcPtqrToken(qrsig) {
  let e = 0;
  for (let i = 0; i < qrsig.length; i++) {
    e += (e << 5) + qrsig.charCodeAt(i);
  }
  return 2147483647 & e;
}

function calcGtk(key) {
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash += (hash << 5) + key.charCodeAt(i);
  }
  return hash & 0x7fffffff;
}

function parseCookieHeader(cookieStr) {
  const map = {};
  for (const part of (cookieStr || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      map[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
  }
  return map;
}

function extractUin(cookieStr) {
  const m = parseCookieHeader(cookieStr);
  const raw = m.uin || m.p_uin || m.wxuin || '';
  return raw.replace(/^o0*/i, '').replace(/\D/g, '') || '0';
}

function qqAlbumPic(albumMid) {
  if (!albumMid) return '';
  return `https://y.gtimg.cn/music/photo_new/T002R800x800M000${albumMid}.jpg`;
}

async function readJsonBody(req) {
  if (req.method !== 'POST' && req.method !== 'PUT') return {};
  const chunks = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function handleNcm(req, res, reqUrl) {
  const subPath = reqUrl.pathname.replace(/^\/ncm/, '') || '/';
  if (subPath === '/health') {
    sendJson(res, 200, { ok: true, mode: 'embedded-local' });
    return;
  }

  const fnName = NCM_ROUTE_MAP[subPath];
  if (!fnName) {
    sendJson(res, 404, { code: 404, error: `Unsupported NetEase route: ${subPath}` });
    return;
  }

  try {
    const api = getNcmApi();
    const fn = api[fnName];
    if (typeof fn !== 'function') throw new Error(`Endpoint ${fnName} not found`);

    const bodyParams = await readJsonBody(req);
    const params = {};
    for (const [k, v] of reqUrl.searchParams.entries()) params[k] = v;
    Object.assign(params, bodyParams);

    const headerCookie = req.headers['x-ncm-cookie'];
    if (typeof headerCookie === 'string' && headerCookie.trim() && !params.cookie) {
      params.cookie = headerCookie.trim();
    }

    let result;
    if (fnName === 'song_url_v1') {
      try {
        result = await fn({ ...params, crypto: 'eapi' });
      } catch {
        const brMap = { standard: 128000, higher: 192000, exhigh: 320000, lossless: 999000, hires: 999000 };
        const br = brMap[String(params.level || 'exhigh')] ?? 320000;
        try {
          result = await api.song_url({ id: params.id, br, cookie: params.cookie });
        } catch {
          result = { status: 200, body: { code: 200, data: [{ id: Number(params.id), url: null }] } };
        }
      }
    } else {
      result = await fn(params);
    }

    sendJson(res, result.status || 200, result.body);
  } catch (err) {
    sendJson(res, err?.status || 500, err?.body ?? { code: err?.status || 500, error: String(err?.message || err) });
  }
}

async function qqMusicuCall(reqPayload, cookieStr = '') {
  const uin = extractUin(cookieStr);
  const cookies = parseCookieHeader(cookieStr);
  const gtk = calcGtk(cookies.qm_keyst || cookies.p_skey || cookies.skey || '');
  const res = await fetch(`https://u.y.qq.com/cgi-bin/musicu.fcg?g_tk=${gtk}&format=json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://y.qq.com/',
      Origin: 'https://y.qq.com',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      ...(cookieStr ? { Cookie: cookieStr } : {}),
    },
    body: JSON.stringify({
      comm: {
        ct: 24,
        cv: 0,
        uin: Number(uin) || 0,
        ...(cookies.qm_keyst ? { authst: cookies.qm_keyst } : {}),
      },
      req: reqPayload,
    }),
    signal: AbortSignal.timeout(10000),
  });
  return res.json();
}

async function handleQq(req, res, reqUrl) {
  const subPath = reqUrl.pathname.replace(/^\/qq/, '') || '/';
  const cookieStr = (typeof req.headers['x-qq-cookie'] === 'string' ? req.headers['x-qq-cookie'] : '') || '';

  if (subPath === '/health') {
    sendJson(res, 200, { ok: true, provider: 'qqmusic' });
    return;
  }

  try {
    // 1. Generate live QQ Music QR code
    if (subPath === '/qr/create') {
      const qrRes = await fetch(
        `https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=3&d=72&v=4&t=${Math.random()}&daid=383&pt_3rd_aid=100497308`,
        {
          headers: {
            Referer: 'https://xui.ptlogin2.qq.com/',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          signal: AbortSignal.timeout(10000),
        }
      );
      const setCookies = qrRes.headers.getSetCookie ? qrRes.headers.getSetCookie() : [];
      const qrsigCookie = setCookies.find((c) => c.includes('qrsig='));
      const qrsigMatch = qrsigCookie?.match(/qrsig=([^;]+)/);
      if (!qrsigMatch) throw new Error('Failed to receive QQ qrsig token');

      const qrsig = qrsigMatch[1];
      const buf = Buffer.from(await qrRes.arrayBuffer());
      const sessionId = crypto.randomUUID();
      qqQrSessions.set(sessionId, { qrsig, createdAt: Date.now() });
      // Prune stale QR sessions older than 5m
      for (const [k, v] of qqQrSessions.entries()) {
        if (Date.now() - v.createdAt > 300000) qqQrSessions.delete(k);
      }

      sendJson(res, 200, {
        sessionId,
        qrImg: `data:image/png;base64,${buf.toString('base64')}`,
      });
      return;
    }

    // 2. Poll QQ QR scan status
    if (subPath === '/qr/check') {
      const sessionId = reqUrl.searchParams.get('sessionId') || '';
      const session = qqQrSessions.get(sessionId);
      if (!session) {
        sendJson(res, 200, { code: 65, status: 'expired', message: 'QR session expired' });
        return;
      }

      const ptqrtoken = calcPtqrToken(session.qrsig);
      const checkUrl =
        `https://ssl.ptlogin2.qq.com/ptqrlogin?u1=${encodeURIComponent('https://graph.qq.com/oauth2.0/login_jump')}` +
        `&ptqrtoken=${ptqrtoken}&ptredirect=0&h=1&t=1&g=1&from_ui=1&ptlang=2052&action=0-0-${Date.now()}` +
        `&js_ver=20102616&js_type=1&login_sig=&pt_uistyle=40&aid=716027609&daid=383&pt_3rd_aid=100497308&`;

      const checkRes = await fetch(checkUrl, {
        headers: {
          Cookie: `qrsig=${session.qrsig}`,
          Referer: 'https://xui.ptlogin2.qq.com/',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        signal: AbortSignal.timeout(8000),
      });
      const text = await checkRes.text();
      // ptuiCB('66','0','','0','二维码未失效。', '')
      const m = text.match(/ptuiCB\('([^']*)','([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'\)/);
      if (!m) {
        sendJson(res, 200, { code: 66, status: 'waiting', message: 'Waiting for scan...' });
        return;
      }
      const code = Number(m[1]);
      const redirectUrl = m[3];
      const msg = m[5];
      const nickname = m[6];

      if (code === 66) {
        sendJson(res, 200, { code, status: 'waiting', message: 'Waiting for scan in QQ app...' });
        return;
      }
      if (code === 67) {
        sendJson(res, 200, { code, status: 'confirming', message: 'QR scanned — confirm login on your phone' });
        return;
      }
      if (code === 65) {
        qqQrSessions.delete(sessionId);
        sendJson(res, 200, { code, status: 'expired', message: 'QR code expired — click Refresh' });
        return;
      }
      if (code === 0) {
        qqQrSessions.delete(sessionId);
        const setCookies = checkRes.headers.getSetCookie ? checkRes.headers.getSetCookie() : [];
        let combinedCookies = setCookies.map((c) => c.split(';')[0]).filter(Boolean);

        if (redirectUrl) {
          try {
            const follow = await fetch(redirectUrl, {
              redirect: 'manual',
              headers: {
                Cookie: combinedCookies.join('; '),
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              },
            });
            const extra = follow.headers.getSetCookie ? follow.headers.getSetCookie() : [];
            combinedCookies = [...combinedCookies, ...extra.map((c) => c.split(';')[0]).filter(Boolean)];
          } catch {
            // keep initial cookies
          }
        }

        const finalCookie = combinedCookies.join('; ');
        const uin = extractUin(finalCookie);
        sendJson(res, 200, {
          code: 0,
          status: 'authorized',
          cookie: finalCookie,
          profile: {
            uin,
            nickname: nickname || `QQ Listener ${uin.slice(-4)}`,
            avatarUrl: uin && uin !== '0' ? `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100` : '',
          },
        });
        return;
      }

      sendJson(res, 200, { code, status: 'error', message: msg || 'QR login error' });
      return;
    }

    // 3. Verify QQ Music profile from cookie
    if (subPath === '/profile') {
      const uin = extractUin(cookieStr);
      if (!uin || uin === '0') {
        sendJson(res, 200, { profile: null });
        return;
      }
      try {
        const homeRes = await fetch(
          `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?cid=205360838&userid=${uin}&reqfrom=1&format=json`,
          {
            headers: {
              Referer: 'https://y.qq.com/',
              Cookie: cookieStr,
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            },
            signal: AbortSignal.timeout(8000),
          }
        );
        const data = await homeRes.json();
        const creator = data?.data?.creator;
        sendJson(res, 200, {
          profile: {
            uin,
            nickname: creator?.nick || `QQ User ${uin.slice(-4)}`,
            avatarUrl: creator?.headpic || `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100`,
          },
        });
      } catch {
        sendJson(res, 200, {
          profile: {
            uin,
            nickname: `QQ User ${uin.slice(-4)}`,
            avatarUrl: `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100`,
          },
        });
      }
      return;
    }

    // 4. User playlists (Created + Collected)
    if (subPath === '/playlists') {
      const uin = extractUin(cookieStr);
      if (!uin || uin === '0') {
        sendJson(res, 200, { playlists: [] });
        return;
      }
      const homeRes = await fetch(
        `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?cid=205360838&userid=${uin}&reqfrom=1&format=json`,
        {
          headers: {
            Referer: 'https://y.qq.com/',
            Cookie: cookieStr,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          signal: AbortSignal.timeout(9000),
        }
      );
      const data = await homeRes.json();
      const mymusic = data?.data?.mymusic ?? [];
      const created = data?.data?.mydiss?.list ?? [];

      const playlists = [];
      for (const item of mymusic) {
        if (item.id && item.title) {
          playlists.push({
            id: String(item.id),
            name: item.title,
            coverUrl: (item.laypic || item.picurl || '').replace(/^http:\/\//i, 'https://'),
            creator: data?.data?.creator?.nick || 'QQ Music',
            trackCount: Number(item.num0 || 0),
          });
        }
      }
      for (const item of created) {
        if (item.dissid && item.title) {
          playlists.push({
            id: String(item.dissid),
            name: item.title,
            coverUrl: (item.picurl || '').replace(/^http:\/\//i, 'https://'),
            creator: data?.data?.creator?.nick || 'QQ Music',
            trackCount: Number(item.subtitle?.match(/\d+/)?.[0] || 0),
          });
        }
      }
      sendJson(res, 200, { playlists });
      return;
    }

    // 5. Playlist tracks
    if (subPath === '/playlist/tracks') {
      const id = reqUrl.searchParams.get('id') || '';
      const r = await fetch(
        `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${encodeURIComponent(id)}&format=json`,
        {
          headers: {
            Referer: 'https://y.qq.com/',
            ...(cookieStr ? { Cookie: cookieStr } : {}),
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          signal: AbortSignal.timeout(9000),
        }
      );
      const data = await r.json();
      const cd = data?.cdlist?.[0];
      const tracks = (cd?.songlist ?? []).slice(0, 120).map((s, idx) => ({
        number: idx + 1,
        title: s.songname || `Track ${idx + 1}`,
        artist: (s.singer || []).map((x) => x.name).join(', '),
        albumName: s.albumname || undefined,
        coverUrl: qqAlbumPic(s.albummid) || undefined,
        duration: `${Math.floor((s.interval || 210) / 60)}:${String((s.interval || 210) % 60).padStart(2, '0')}`,
        durationMs: (s.interval || 210) * 1000,
        qqSongMid: s.songmid,
        albumMid: s.albummid,
      }));
      sendJson(res, 200, { tracks, logo: cd?.logo });
      return;
    }

    // 6. Album details & tracks
    if (subPath === '/album') {
      const mid = reqUrl.searchParams.get('mid') || '';
      const r = await fetch(
        `https://c.y.qq.com/v8/fcg-bin/fcg_v8_album_info_cp.fcg?albummid=${encodeURIComponent(mid)}&format=json`,
        {
          headers: {
            Referer: 'https://y.qq.com/',
            ...(cookieStr ? { Cookie: cookieStr } : {}),
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      const data = await r.json();
      const list = data?.data?.list ?? [];
      const albumCover = qqAlbumPic(mid) || undefined;
      const tracks = list.map((s, idx) => ({
        number: idx + 1,
        title: s.songname || `Track ${idx + 1}`,
        artist: (s.singer || []).map((x) => x.name).join(', '),
        albumName: data?.data?.name || undefined,
        coverUrl: albumCover,
        duration: `${Math.floor((s.interval || 210) / 60)}:${String((s.interval || 210) % 60).padStart(2, '0')}`,
        durationMs: (s.interval || 210) * 1000,
        qqSongMid: s.songmid,
      }));
      sendJson(res, 200, {
        name: data?.data?.name,
        artist: data?.data?.singername,
        year: (data?.data?.aDate || '').slice(0, 4) || 'LP',
        company: data?.data?.company || 'QQ Music',
        coverUrl: qqAlbumPic(mid),
        tracks,
      });
      return;
    }

    // 7. QQ Music search (Songs / Albums / Playlists — authenticated musicu + public smartbox fallback)
    if (subPath === '/search') {
      const q = (reqUrl.searchParams.get('q') || '').trim();
      const type = reqUrl.searchParams.get('type') || 'song';
      if (!q) {
        sendJson(res, 200, { songs: [], albums: [], playlists: [] });
        return;
      }

      let songs = [];
      let albums = [];
      let playlists = [];

      if (cookieStr) {
        try {
          const st = type === 'album' ? 2 : type === 'playlist' ? 3 : 0;
          const mRes = await qqMusicuCall(
            {
              method: 'DoSearchForQQMusicDesktop',
              module: 'music.search.SearchCgiService',
              param: { grp: 1, num_per_page: 18, page_num: 1, query: q, search_type: st },
            },
            cookieStr
          );
          const body = mRes?.req?.data?.body;
          songs = (body?.song?.list ?? []).map((x) => ({
            mid: x.mid,
            name: x.name,
            artist: (x.singer || []).map((s) => s.name).join(', '),
            albumName: x.album?.name || 'Single',
            albumMid: x.album?.mid || '',
            coverUrl: qqAlbumPic(x.album?.mid),
            duration: `${Math.floor((x.interval || 210) / 60)}:${String((x.interval || 210) % 60).padStart(2, '0')}`,
          }));
          albums = (body?.album?.list ?? []).map((a) => ({
            mid: a.albumMID,
            name: a.albumName,
            artist: a.singerName || 'Various Artists',
            year: (a.publicTime || '').slice(0, 4) || 'LP',
            coverUrl: (a.albumPic || qqAlbumPic(a.albumMID)).replace(/^http:\/\//i, 'https://'),
            songCount: a.song_count || 0,
          }));
          playlists = (body?.songlist?.list ?? []).map((p) => ({
            id: String(p.dissid),
            name: p.dissname,
            creator: p.creator?.name || 'QQ Music',
            coverUrl: (p.imgurl || '').replace(/^http:\/\//i, 'https://'),
            trackCount: Number(p.song_count || 0),
          }));
        } catch {
          // fall back to public smartbox
        }
      }

      if (songs.length === 0 && albums.length === 0 && playlists.length === 0) {
        const sbRes = await fetch(
          `https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?key=${encodeURIComponent(q)}&format=json&inCharset=utf-8&outCharset=utf-8`,
          { headers: { Referer: 'https://y.qq.com/' }, signal: AbortSignal.timeout(8000) }
        );
        const sb = await sbRes.json();
        songs = (sb?.data?.song?.itemlist ?? []).map((x) => ({
          mid: x.mid,
          name: x.name,
          artist: x.singer || 'Unknown Artist',
          albumName: x.name,
          albumMid: '',
          coverUrl: '',
          duration: '3:45',
        }));
        albums = (sb?.data?.album?.itemlist ?? []).map((a) => ({
          mid: a.mid,
          name: a.name,
          artist: a.singer || 'Unknown Artist',
          year: 'LP',
          coverUrl: (a.pic || qqAlbumPic(a.mid)).replace(/^http:\/\//i, 'https://'),
          songCount: 0,
        }));
      }

      sendJson(res, 200, { songs, albums, playlists });
      return;
    }

    // 8. QQ Music playable song URL (vkey)
    if (subPath === '/song/url') {
      const mid = reqUrl.searchParams.get('mid') || '';
      if (!mid) {
        sendJson(res, 200, { url: null });
        return;
      }
      const uin = extractUin(cookieStr);
      const vkeyRes = await qqMusicuCall(
        {
          module: 'vkey.GetVkeyServer',
          method: 'CgiGetVkey',
          param: {
            guid: '10000',
            songmid: [mid],
            songtype: [0],
            uin: String(uin),
            loginflag: 1,
            platform: '20',
          },
        },
        cookieStr
      );
      const info = vkeyRes?.req?.data?.midurlinfo?.[0];
      const sip = vkeyRes?.req?.data?.sip?.[0] || 'https://ws.stream.qqmusic.qq.com/';
      const purl = info?.purl || '';
      sendJson(res, 200, {
        url: purl ? `${sip.replace(/^http:\/\//i, 'https://')}${purl}` : null,
      });
      return;
    }

    // 9. QQ Music synced lyrics
    if (subPath === '/lyric') {
      const mid = reqUrl.searchParams.get('mid') || '';
      if (!mid) {
        sendJson(res, 200, { lrc: '', trans: '' });
        return;
      }
      const r = await fetch(
        `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${encodeURIComponent(mid)}&format=json&nobase64=0`,
        {
          headers: { Referer: 'https://y.qq.com/' },
          signal: AbortSignal.timeout(7000),
        }
      );
      const data = await r.json();
      const lrc = data?.lyric ? Buffer.from(data.lyric, 'base64').toString('utf8') : '';
      const trans = data?.trans ? Buffer.from(data.trans, 'base64').toString('utf8') : '';
      sendJson(res, 200, { lrc, trans });
      return;
    }

    sendJson(res, 404, { error: `Unsupported QQ Music route: ${subPath}` });
  } catch (err) {
    sendJson(res, 500, { error: String(err?.message || err) });
  }
}

/**
 * Shared HTTP middleware handling /health, /ncm/*, /qq/*, and /api/* routes.
 * Used identically by Vite dev/preview server, standalone ncm-server, and Electron Main Process.
 */
export async function handleMusicBridgeRequest(req, res, next, opts = { desktop: false }) {
  if (!req.url) {
    next?.();
    return false;
  }

  const reqUrl = new URL(req.url, 'http://localhost');

  if (
    reqUrl.pathname === '/health' ||
    reqUrl.pathname.startsWith('/ncm/') ||
    reqUrl.pathname.startsWith('/qq/') ||
    reqUrl.pathname.startsWith('/api/')
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-NCM-Cookie, X-QQ-Cookie');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return true;
    }
  }

  if (reqUrl.pathname === '/health') {
    sendJson(res, 200, { ok: true, desktop: Boolean(opts.desktop), ncm: true, qq: true });
    return true;
  }

  if (reqUrl.pathname.startsWith('/ncm/')) {
    await handleNcm(req, res, reqUrl);
    return true;
  }

  if (reqUrl.pathname.startsWith('/qq/')) {
    await handleQq(req, res, reqUrl);
    return true;
  }

  if (reqUrl.pathname === '/api/search-songs') {
    const query = (reqUrl.searchParams.get('q') ?? '').trim();
    const limit = Math.min(Math.max(Number(reqUrl.searchParams.get('limit') ?? '20'), 1), 35);
    if (!query) {
      sendJson(res, 400, { error: 'Missing query parameter q', results: [] });
      return true;
    }
    try {
      const upstream = new URL('https://itunes.apple.com/search');
      upstream.searchParams.set('term', query);
      upstream.searchParams.set('entity', 'song');
      upstream.searchParams.set('limit', String(limit));
      const response = await fetch(upstream.toString(), {
        headers: { 'User-Agent': 'VinylFM/4.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`iTunes HTTP ${response.status}`);
      sendJson(res, 200, await response.json());
    } catch (err) {
      sendJson(res, 502, { error: String(err?.message || err), results: [] });
    }
    return true;
  }

  if (reqUrl.pathname === '/api/search-albums') {
    const query = (reqUrl.searchParams.get('q') ?? '').trim();
    const limit = Math.min(Math.max(Number(reqUrl.searchParams.get('limit') ?? '18'), 1), 30);
    if (!query) {
      sendJson(res, 400, { error: 'Missing query parameter q', results: [] });
      return true;
    }

    try {
      const upstream = new URL('https://itunes.apple.com/search');
      upstream.searchParams.set('term', query);
      upstream.searchParams.set('entity', 'album');
      upstream.searchParams.set('limit', String(limit));
      upstream.searchParams.set('lang', 'en_us');

      const response = await fetch(upstream.toString(), {
        headers: { 'User-Agent': 'VinylFM/4.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`iTunes HTTP ${response.status}`);
      sendJson(res, 200, await response.json());
    } catch (err) {
      try {
        const mbUrl = new URL('https://musicbrainz.org/ws/2/release-group');
        mbUrl.searchParams.set('query', query);
        mbUrl.searchParams.set('limit', String(limit));
        mbUrl.searchParams.set('fmt', 'json');
        const mbRes = await fetch(mbUrl.toString(), {
          headers: { 'User-Agent': 'VinylFM/4.0 (https://github.com/YUANYINGLONG-91/VinylFM)' },
          signal: AbortSignal.timeout(8000),
        });
        if (!mbRes.ok) throw new Error(`MusicBrainz HTTP ${mbRes.status}`);
        const mbData = await mbRes.json();
        const mapped = (mbData['release-groups'] ?? []).map((rg) => ({
          collectionId: rg.id,
          collectionName: rg.title ?? 'Untitled Album',
          artistName: (rg['artist-credit'] ?? []).map((c) => c.name).filter(Boolean).join(', ') || 'Unknown Artist',
          releaseDate: rg['first-release-date'] ?? '',
          primaryGenreName: rg['primary-type'] ?? 'Album',
          artworkUrl100: `https://coverartarchive.org/release-group/${rg.id}/front-500`,
          source: 'musicbrainz',
        }));
        sendJson(res, 200, { resultCount: mapped.length, results: mapped });
      } catch (fallbackErr) {
        sendJson(res, 502, { error: String(err?.message || fallbackErr), results: [] });
      }
    }
    return true;
  }

  if (reqUrl.pathname === '/api/album-tracks') {
    const id = (reqUrl.searchParams.get('id') ?? '').trim();
    if (!id) {
      sendJson(res, 400, { results: [] });
      return true;
    }
    try {
      const upstream = new URL('https://itunes.apple.com/lookup');
      upstream.searchParams.set('id', id);
      upstream.searchParams.set('entity', 'song');
      const response = await fetch(upstream.toString(), {
        headers: { 'User-Agent': 'VinylFM/4.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`iTunes lookup HTTP ${response.status}`);
      sendJson(res, 200, await response.json());
    } catch (err) {
      sendJson(res, 502, { error: String(err), results: [] });
    }
    return true;
  }

  if (reqUrl.pathname === '/api/image-proxy') {
    const targetRaw = reqUrl.searchParams.get('url') ?? '';
    let parsed;
    try {
      parsed = new URL(targetRaw);
    } catch {
      res.statusCode = 400;
      res.end('Invalid URL');
      return true;
    }
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isAllowedImageHost(parsed.hostname)) {
      res.statusCode = 403;
      res.end('Host not allowed');
      return true;
    }
    try {
      const imgRes = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          ...(parsed.hostname.includes('qq.com') || parsed.hostname.includes('gtimg.cn')
            ? { Referer: 'https://y.qq.com/' }
            : {}),
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!imgRes.ok) {
        res.statusCode = imgRes.status;
        res.end('Upstream image error');
        return true;
      }
      const contentType = imgRes.headers.get('content-type') ?? 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.statusCode = 415;
        res.end('Not an image');
        return true;
      }
      const buffer = Buffer.from(await imgRes.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(buffer);
    } catch {
      res.statusCode = 502;
      res.end('Proxy fetch failed');
    }
    return true;
  }

  next?.();
  return false;
}
