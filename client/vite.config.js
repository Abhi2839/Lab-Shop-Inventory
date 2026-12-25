import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiProxyTarget = process.env.VITE_API_PROXY || 'http://localhost:5000';
const devPort = Number(process.env.CLIENT_PORT) || 5173;

export default defineConfig({
  plugins: [react()],
  server: {
    port: devPort,
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if (res && typeof res.writeHead === 'function' && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  error: {
                    code: 'BACKEND_UNREACHABLE',
                    message: `API server is not reachable on ${apiProxyTarget}. Start both apps with "npm run dev" from the project root, or run "npm run dev:server:memory".`,
                  },
                })
              );
            }
          });
        },
      },
    },
  },
});
