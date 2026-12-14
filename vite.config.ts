import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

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
];

function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_IMAGE_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

async function handleApiMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> {
  if (!req.url) {
    next();
    return;
  }

  const reqUrl = new URL(req.url, 'http://localhost');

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

    if (parsed.protocol !== 'https:' || !isAllowedImageHost(parsed.hostname)) {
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
