import { defineConfig, loadEnv, type Plugin, type ViteDevServer, type PreviewServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';

// La sesión de desarrollo queda fuera de la carpeta estática y del build.
function localSession(folder: string, cli?: string): Plugin {
  const pending = new Map<string, Promise<void>>();
  async function restore(filename: string, target: string) {
    if (!cli || existsSync(target)) return;
    if (pending.has(target)) return pending.get(target);
    const task = (async () => {
      await mkdir(folder, { recursive: true });
      const temp = target + '.' + process.pid + '.partial';
      try {
        await promisify(execFile)(
          process.execPath,
          [cli, 'r2', 'object', 'get', 'audio-lab-multitrack/v1/' + filename, '--remote', '--file', temp],
          { timeout: 60000, windowsHide: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' } },
        );
        await rename(temp, target);
      } finally {
        await rm(temp, { force: true });
      }
    })();
    pending.set(target, task);
    try {
      await task;
    } finally {
      pending.delete(target);
    }
  }
  function serve(server: ViteDevServer | PreviewServer) {
    server.middlewares.use('/multitrack', async (req, res) => {
      const filename = req.url?.slice(1) ?? '';
      const host = req.headers.host;
      const ip = req.socket.remoteAddress;
      if (
        !host ||
        !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip ?? '') ||
        req.headers['sec-fetch-site'] !== 'same-origin' ||
        req.headers['sec-fetch-dest'] !== 'empty' ||
        req.headers['x-audio-lab'] !== 'playback' ||
        req.headers.range !== undefined ||
        (req.headers.origin && !['http://' + host, 'https://' + host].includes(req.headers.origin)) ||
        req.method !== 'GET' ||
        !/^(manifest\.json|(?:0|[1-9]\d{0,2})\.bin)$/.test(filename)
      ) {
        res.writeHead(403).end();
        return;
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Content-Type', filename === 'manifest.json' ? 'application/json' : 'application/octet-stream');
      const target = join(folder, filename);
      try {
        await restore(filename, target);
      } catch {
        res.writeHead(503).end();
        return;
      }
      if (res.destroyed) return;
      const stream = createReadStream(target);
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(404);
        res.end();
      });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    });
  }
  return { name: 'audio-lab-session', configureServer: serve, configurePreviewServer: serve };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'AUDIO_LAB_');
  const folder = command === 'serve' ? env.AUDIO_LAB_SESSION : '';
  return {
    plugins: [react(), folder && localSession(folder, env.AUDIO_LAB_R2_CLI)],
    base: './',
    define: { 'import.meta.env.TEAM_SESSION': JSON.stringify(!!folder || env.AUDIO_LAB_TEAM === '1') },
  };
});
