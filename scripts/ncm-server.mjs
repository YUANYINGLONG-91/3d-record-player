import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const api = require('@neteasecloudmusicapienhanced/api');

const PORT = Number(process.env.PORT || 3000);

const ROUTE_MAP = {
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

async function readBody(req) {
  if (req.method !== 'POST' && req.method !== 'PUT') return {};
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const txt = Buffer.concat(chunks).toString('utf8').trim();
  if (!txt) return {};
  try {
    return JSON.parse(txt);
  } catch {
    return {};
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-NCM-Cookie');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const cleanPath = reqUrl.pathname.replace(/^\/ncm/, '') || '/';

  if (cleanPath === '/health' || cleanPath === '/') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: true, mode: 'standalone-ncm-bridge', port: PORT }));
    return;
  }

  if (cleanPath === '/image-proxy') {
    const target = reqUrl.searchParams.get('url') || '';
    try {
      const parsed = new URL(target);
      if (!parsed.hostname.endsWith('126.net') && !parsed.hostname.endsWith('mzstatic.com')) {
        res.statusCode = 403;
        res.end('Host not allowed');
        return;
      }
      const r = await fetch(parsed.toString());
      const buf = Buffer.from(await r.arrayBuffer());
      res.statusCode = r.status;
      res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(buf);
      return;
    } catch {
      res.statusCode = 502;
      res.end('Image proxy failed');
      return;
    }
  }

  const fnName = ROUTE_MAP[cleanPath];
  if (!fnName || typeof api[fnName] !== 'function') {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ code: 404, error: `Unsupported route: ${cleanPath}` }));
    return;
  }

  try {
    const params = {};
    for (const [k, v] of reqUrl.searchParams.entries()) params[k] = v;
    Object.assign(params, await readBody(req));
    const hdrCookie = req.headers['x-ncm-cookie'];
    if (typeof hdrCookie === 'string' && hdrCookie.trim() && !params.cookie) {
      params.cookie = hdrCookie.trim();
    }
    let result;
    if (fnName === 'song_url_v1') {
      try {
        result = await api.song_url_v1({ ...params, crypto: 'eapi' });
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
      result = await api[fnName](params);
    }
    res.statusCode = result.status || 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(result.body));
  } catch (err) {
    res.statusCode = err?.status || 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(err?.body ?? { code: res.statusCode, error: String(err?.message || err) }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`AURALIS NetEase Cloud Music Bridge listening on http://127.0.0.1:${PORT}`);
});
