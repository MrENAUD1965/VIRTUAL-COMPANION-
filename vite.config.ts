import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { handleAICompanionRequest } = require('./aiCompanionHandler.cjs');

function aiCompanionDevPlugin() {
  return {
    name: 'ai-companion-dev-api',
    configureServer(server: { middlewares: { use: (path: string, fn: (req: any, res: any, next: () => void) => void) => void } }) {
      const env = loadEnv(process.env.NODE_ENV || 'development', process.cwd(), '');
      server.middlewares.use('/api/ai-companion', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let aborted = false;
        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > 4 * 1024 * 1024) {
            aborted = true;
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Payload too large' }));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', async () => {
          if (aborted) return;
          try {
            const raw = Buffer.concat(chunks).toString('utf8');
            const parsed = raw ? JSON.parse(raw) : {};
            const key = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY || '';
            const result = await handleAICompanionRequest(parsed, key);
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(result.body));
          } catch (err) {
            console.error('Vite AI companion error:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'AI_REQUEST_FAILED', message: 'Could not generate AI response right now.' }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), aiCompanionDevPlugin()],
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        grass: resolve(__dirname, 'grass.html'),
      },
    },
  },
});
