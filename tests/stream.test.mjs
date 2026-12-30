import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.mjs';

const playback = { 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'empty', 'X-Audio-Lab': 'playback' };
const account = 'audio@example.org';
const context = { access: { getIdentity: async () => ({ email: account }) } };
function setup() {
  const reads = [];
  const env = {
    APP_ORIGIN: 'https://app.example.org',
    ALLOWED_EMAILS: account,
    SESSION: {
      get: async (key) => {
        reads.push(key);
        return { body: 'audio' };
      },
    },
    AUDIO_LIMIT: { limit: async () => ({ success: true }) },
  };
  return {
    env,
    reads,
    request: (path, ctx = context, headers = playback, method = 'GET') =>
      worker.fetch(new Request('https://private.example.org' + path, { headers, method }), env, ctx),
  };
}
test('Se necesita identidad de Access y un correo autorizado antes de consultar R2', async () => {
  const { reads, request, env } = setup();
  const path = '/multitrack/manifest.json';
  assert.equal((await request(path, {})).status, 403);
  assert.equal((await request(path, { access: { getIdentity: async () => ({ email: 'otra@example.org' }) } })).status, 403);
  env.ALLOWED_EMAILS = '';
  assert.equal((await request(path)).status, 403);
  assert.deepEqual(reads, []);
});
test('R2 no ofrece navegación directa, rangos, escritura ni archivos ajenos a la sesión', async () => {
  const { request, reads } = setup();
  const path = '/multitrack/0.bin';
  for (const headers of [
    {},
    { ...playback, Range: 'bytes=0-9' },
    { ...playback, 'Sec-Fetch-Site': 'cross-site' },
    { ...playback, 'Sec-Fetch-Dest': 'document' },
  ]) {
    assert.equal((await request(path, context, headers)).status, 403);
  }
  assert.equal((await request(path, context, playback, 'POST')).status, 403);
  for (const file of ['454.bin', '00.bin', 'mix.wav', 'manifest.json.bak'])
    assert.equal((await request('/multitrack/' + file)).status, 404);
  assert.deepEqual(reads, []);
});
test('La reproducción autorizada entrega el índice y los fragmentos sin caché pública', async () => {
  const { request, reads, env } = setup();
  for (const name of ['manifest.json', '0.bin', '453.bin']) {
    const res = await request('/multitrack/' + name);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(res.headers.get('content-type'), name.endsWith('json') ? 'application/json' : 'application/octet-stream');
  }
  env.AUDIO_LIMIT.limit = async () => ({ success: false });
  assert.equal((await request('/multitrack/1.bin')).status, 429);
  assert.deepEqual(reads, ['v1/manifest.json', 'v1/0.bin', 'v1/453.bin']);
});
test('La app privada pide a Vercel solo los archivos de interfaz y no reenvía cookies', async (t) => {
  const { request } = setup();
  const upstream = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('html', { headers: { 'content-type': 'text/html' } }),
  );
  const entry = await request('/monitores');
  assert.equal(entry.headers.get('location'), 'https://private.example.org/#/mon');
  assert.equal((await request('/anything')).status, 404);
  const res = await request('/?foo=bar', context, { Cookie: 'private' });
  assert.equal(res.status, 200);
  assert.deepEqual(upstream.mock.calls[0].arguments, ['https://app.example.org/', { redirect: 'manual' }]);
  assert.equal(upstream.mock.callCount(), 1);
});
