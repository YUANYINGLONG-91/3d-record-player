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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-vendor';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'react-vendor';
          if (id.includes('node_modules/lucide-react')) return 'icons-vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
  },
});
