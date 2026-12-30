import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig } from 'vitest/config';

/** Runs api/room.ts while developing, the way Vercel does once it's live. */
const frontDesk = {
  name: 'front-desk',
  configureServer(server: { middlewares: { use: (path: string, handler: (q: IncomingMessage, r: ServerResponse) => void) => void }; ssrLoadModule: (path: string) => Promise<Record<string, unknown>> }) {
    server.middlewares.use('/api/room', (q, r) => {
      void (async () => {
        const parts: Buffer[] = [];
        for await (const part of q) parts.push(part as Buffer);
        const { POST } = (await server.ssrLoadModule('/api/room.ts')) as { POST: (request: Request) => Promise<Response> };
        const reply = q.method === 'POST' ? await POST(new Request(`http://${q.headers.host}/api/room`, { method: 'POST', headers: q.headers as Record<string, string>, body: Buffer.concat(parts) })) : new Response(null, { status: 405 });
        r.writeHead(reply.status, Object.fromEntries(reply.headers));
        r.end(Buffer.from(await reply.arrayBuffer()));
      })();
    });
  },
};

export default defineConfig({
  // GitHub Pages 프로젝트 사이트(https://sigco3111.github.io/nine-lives-fm/) 기준 경로
  base: '/nine-lives-fm/',
  plugins: [frontDesk],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1700,
    rollupOptions: {
      output: {
        // Phaser rarely changes, so keep it in its own long-lived cache entry.
        manualChunks: (id) => (id.includes('node_modules/phaser') ? 'phaser' : undefined),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
