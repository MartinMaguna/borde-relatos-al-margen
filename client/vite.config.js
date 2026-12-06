import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Versión de p5 instalada: la obra la usa para que p5 no pida traducciones a la red (ver src/obra/motor.js).
const p5Entry = createRequire(import.meta.url).resolve('p5'); // …/p5/dist/app.js
const P5_VERSION = JSON.parse(readFileSync(join(dirname(dirname(p5Entry)), 'package.json'), 'utf8')).version;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    define: { __P5_VERSION__: JSON.stringify(P5_VERSION) },
    server: {
      port: 5173,
      // El proxy replica en local lo que hará el rewrite de Vercel en producción:
      // el navegador solo habla con un origen, así las cookies httpOnly funcionan igual.
      proxy: {
        '/api': {
          target: env.API_PROXY_TARGET || 'http://localhost:4000',
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      // Los tests de e2e/ son de Playwright y corren aparte (npm run test:e2e).
      include: ['src/**/*.test.{js,jsx}'],
      setupFiles: ['./src/test/setup.js'],
      // Algunos tests recorren formularios grandes con axe (accesibilidad): 5 s puede quedar corto.
      testTimeout: 15_000,
      css: false,
    },
  };
});
