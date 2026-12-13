import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /v1 is proxied to the Auth gateway so the browser sees one origin.
// In production set VITE_API_BASE_URL (e.g. https://api.findmypg.in).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react()],
    server: {
      port: 5174,
      proxy: {
        '/v1': {
          target: env.API_PROXY_TARGET || 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },
  };
});
