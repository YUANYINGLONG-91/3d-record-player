import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error Shared ESM runtime module used by both Vite and Electron
import { handleMusicBridgeRequest } from './electron/services/musicServer.mjs';

function vinylApiProxyPlugin(): Plugin {
  return {
    name: 'vinyl-api-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleMusicBridgeRequest(req, res, next, { desktop: false });
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleMusicBridgeRequest(req, res, next, { desktop: false });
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
