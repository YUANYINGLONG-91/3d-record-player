import http from 'node:http';
import { handleMusicBridgeRequest } from '../electron/services/musicServer.mjs';

const PORT = Number(process.env.NCM_PORT || 43821);

const server = http.createServer(async (req, res) => {
  const handled = await handleMusicBridgeRequest(req, res, undefined, { desktop: false });
  if (!handled) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Not found' }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[AURALIS Music Bridge] Listening on http://127.0.0.1:${PORT} (NetEase + QQ Music + iTunes proxy)`);
});
