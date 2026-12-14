import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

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
];

function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_IMAGE_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

type NcmApiModule = Record<string, (params: Record<string, unknown>) => Promise<{ status: number; body: unknown; cookie?: string[] }>>;
let ncmApiCache: NcmApiModule | null = null;

function getNcmApi(): NcmApiModule {
  if (!ncmApiCache) {
    ncmApiCache = require('@neteasecloudmusicapienhanced/api') as NcmApiModule;
  }
  return ncmApiCache;
}

const NCM_ROUTE_MAP: Record<string, string> = {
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

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (req.method !== 'POST' && req.method !== 'PUT') return {};
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function handleNcmRequest(req: IncomingMessage, res: ServerResponse, reqUrl: URL): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-NCM-Cookie');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const subPath = reqUrl.pathname.replace(/^\/ncm/, '') || '/';
  if (subPath === '/health') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: true, mode: 'embedded-local' }));
    return;
  }

  const fnName = NCM_ROUTE_MAP[subPath];
  if (!fnName) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ code: 404, error: `Unsupported NetEase route: ${subPath}` }));
    return;
  }

  try {
    const api = getNcmApi();
    const fn = api[fnName];
    if (typeof fn !== 'function') {
      throw new Error(`Endpoint ${fnName} not found`);
    }

    const bodyParams = await readJsonBody(req);
    const params: Record<string, unknown> = {};
    for (const [k, v] of reqUrl.searchParams.entries()) {
      params[k] = v;
    }
    Object.assign(params, bodyParams);

    const headerCookie = req.headers['x-ncm-cookie'];
    if (typeof headerCookie === 'string' && headerCookie.trim() && !params.cookie) {
      params.cookie = headerCookie.trim();
    }

    let result: { status: number; body: unknown };
    if (fnName === 'song_url_v1') {
      try {
        result = await fn({ ...params, crypto: 'eapi' });
      } catch {
        const brMap: Record<string, number> = {
          standard: 128000,
          higher: 192000,
          exhigh: 320000,
          lossless: 999000,
          hires: 999000,
        };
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
    res.statusCode = result.status || 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(result.body));
  } catch (err) {
    const apiErr = err as { status?: number; body?: unknown; message?: string };
    res.statusCode = apiErr.status || 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify(
        apiErr.body ?? {
          code: res.statusCode,
          error: apiErr.message || String(err),
        }
      )
    );
  }
}

async function handleApiMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> {
  if (!req.url) {
    next();
    return;
  }

  const reqUrl = new URL(req.url, 'http://localhost');

  if (reqUrl.pathname.startsWith('/ncm/')) {
    await handleNcmRequest(req, res, reqUrl);
    return;
  }

  if (reqUrl.pathname === '/api/search-albums') {
    const query = (reqUrl.searchParams.get('q') ?? '').trim();
    const limit = Math.min(Math.max(Number(reqUrl.searchParams.get('limit') ?? '16'), 1), 30);
    if (!query) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Missing query parameter q', results: [] }));
      return;
    }

    try {
      const upstream = new URL('https://itunes.apple.com/search');
      upstream.searchParams.set('term', query);
      upstream.searchParams.set('entity', 'album');
      upstream.searchParams.set('limit', String(limit));
      upstream.searchParams.set('lang', 'en_us');

      const response = await fetch(upstream.toString(), {
        headers: { 'User-Agent': 'VinylShelfStudio/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        throw new Error(`iTunes upstream HTTP ${response.status}`);
      }
      const data = await response.json();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.end(JSON.stringify(data));
      return;
    } catch (err) {
      try {
        const mbUrl = new URL('https://musicbrainz.org/ws/2/release-group');
        mbUrl.searchParams.set('query', query);
        mbUrl.searchParams.set('limit', String(limit));
        mbUrl.searchParams.set('fmt', 'json');

        const mbRes = await fetch(mbUrl.toString(), {
          headers: { 'User-Agent': 'VinylShelfStudio/1.0 (https://localhost)' },
          signal: AbortSignal.timeout(8000),
        });
        if (!mbRes.ok) {
          throw new Error(`MusicBrainz HTTP ${mbRes.status}`);
        }
        const mbData = (await mbRes.json()) as {
          'release-groups'?: Array<{
            id: string;
            title?: string;
            'first-release-date'?: string;
            'primary-type'?: string;
            'artist-credit'?: Array<{ name?: string }>;
          }>;
        };

        const mapped = (mbData['release-groups'] ?? []).map((rg) => ({
          collectionId: rg.id,
          collectionName: rg.title ?? 'Untitled Album',
          artistName: (rg['artist-credit'] ?? []).map((c) => c.name).filter(Boolean).join(', ') || 'Unknown Artist',
          releaseDate: rg['first-release-date'] ?? '',
          primaryGenreName: rg['primary-type'] ?? 'Album',
          artworkUrl100: `https://coverartarchive.org/release-group/${rg.id}/front-500`,
          source: 'musicbrainz',
        }));

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ resultCount: mapped.length, results: mapped }));
        return;
      } catch (fallbackErr) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            error: 'Upstream album catalog unreachable',
            detail: String(err instanceof Error ? err.message : fallbackErr),
            results: [],
          })
        );
        return;
      }
    }
  }

  if (reqUrl.pathname === '/api/album-tracks') {
    const id = (reqUrl.searchParams.get('id') ?? '').trim();
    if (!id) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ results: [] }));
      return;
    }

    try {
      const upstream = new URL('https://itunes.apple.com/lookup');
      upstream.searchParams.set('id', id);
      upstream.searchParams.set('entity', 'song');

      const response = await fetch(upstream.toString(), {
        headers: { 'User-Agent': 'VinylShelfStudio/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        throw new Error(`iTunes lookup HTTP ${response.status}`);
      }
      const data = await response.json();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.end(JSON.stringify(data));
      return;
    } catch (err) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: String(err), results: [] }));
      return;
    }
  }

  if (reqUrl.pathname === '/api/image-proxy') {
    const targetRaw = reqUrl.searchParams.get('url') ?? '';
    let parsed: URL;
    try {
      parsed = new URL(targetRaw);
    } catch {
      res.statusCode = 400;
      res.end('Invalid URL');
      return;
    }

    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isAllowedImageHost(parsed.hostname)) {
      res.statusCode = 403;
      res.end('Host not allowed');
      return;
    }

    try {
      const imgRes = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'VinylShelfStudio/1.0' },
        signal: AbortSignal.timeout(10000),
      });
      if (!imgRes.ok) {
        res.statusCode = imgRes.status;
        res.end('Upstream image error');
        return;
      }
      const contentType = imgRes.headers.get('content-type') ?? 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.statusCode = 415;
        res.end('Not an image');
        return;
      }
      const buffer = Buffer.from(await imgRes.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(buffer);
      return;
    } catch {
      res.statusCode = 502;
      res.end('Proxy fetch failed');
      return;
    }
  }

  next();
}

function vinylApiProxyPlugin(): Plugin {
  return {
    name: 'vinyl-api-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleApiMiddleware(req, res, next);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleApiMiddleware(req, res, next);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), vinylApiProxyPlugin()],
  server: {
    port: 5173,
  },
});
