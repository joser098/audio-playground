import { assignTracks, type SharedRecording } from './wav';

async function download(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal,
    mode: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Audio-Lab': 'playback' },
    redirect: 'manual',
  });
  if (response.type === 'opaqueredirect') throw new Error('Tu sesión venció. Recargá esta página para volver a ingresar.');
  if (response.status === 429) throw new Error('Hubo demasiados pedidos de audio. Esperá un minuto y volvé a intentar.');
  if (!response.ok || response.redirected || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(
      [401, 403].includes(response.status) || response.redirected
        ? 'Iniciá sesión para acceder al multitrack del equipo.'
        : 'El multitrack del equipo no está disponible.',
    );
  }
  return response;
}

export async function openShared(manifest: string, names: string[], signal: AbortSignal): Promise<SharedRecording> {
  const response = await download(manifest, signal);
  const base = new URL('.', response.url).href;
  const data = await response.json();
  const { rate, frames, block, pad } = data;
  if (
    data.version !== 1 ||
    rate !== 48000 ||
    block !== 4 * rate ||
    pad !== rate / 10 ||
    !Number.isSafeInteger(frames) ||
    frames < 1 ||
    !Array.isArray(data.names) ||
    !data.names.length ||
    data.names.length > 128 ||
    data.names.some((s: unknown) => typeof s !== 'string' || !s || s.length > 256)
  ) {
    throw new Error('El índice del multitrack es incompatible.');
  }
  const tracks = data.names.map((name: string) => ({ name }));
  return { format: 'opus', tracks, rate, frames, base, block, pad, ...assignTracks(tracks, names) };
}

export function splitBlock(data: ArrayBuffer, channels: number) {
  if (data.byteLength < 4 * channels) throw new Error('Falta la tabla de canales.');
  const lengths = new DataView(data);
  let offset = channels * 4;
  const parts = [];
  for (let i = 0; i < channels; i++) {
    const length = lengths.getUint32(i * 4, true);
    if (length < 4 || offset + length > data.byteLength || lengths.getUint32(offset) !== 0x4f676753)
      throw new Error('Bloque de audio incompleto.');
    parts.push(data.slice(offset, offset + length));
    offset += length;
  }
  if (offset !== data.byteLength) throw new Error('Cantidad de canales incorrecta.');
  return parts;
}

// Se conserva el bloque en uso y el siguiente, con un único reloj de reproducción.
export class StreamReader {
  private cache = new Map<number, Promise<Map<number, AudioBuffer>>>();
  private controller = new AbortController();
  constructor(
    private ctx: AudioContext,
    private session: SharedRecording,
    private indices: number[],
  ) {}
  private async decode(index: number) {
    const { block, frames, rate, pad, base, tracks } = this.session;
    const signal = this.controller.signal;
    const response = await download(base + index + '.bin', signal);
    const parts = splitBlock(await response.arrayBuffer(), tracks.length);
    const expected = Math.min(block, frames - index * block) + 2 * pad;
    const buffers = new Map<number, AudioBuffer>();
    await Promise.all(
      this.indices.map(async (i) => {
        const audio = await this.ctx.decodeAudioData(parts[i]);
        if (audio.numberOfChannels !== 1 || audio.sampleRate !== rate || audio.length !== expected)
          throw new Error('El navegador no pudo sincronizar las pistas.');
        buffers.set(i, audio);
      }),
    );
    return buffers;
  }
  private block(index: number) {
    let pending = this.cache.get(index);
    if (!pending) {
      pending = this.decode(index);
      this.cache.set(index, pending);
    }
    return pending;
  }
  async read(frame: number, end: number, repeat?: number) {
    const { block, pad } = this.session;
    const index = Math.floor(frame / block);
    const nextFrame = (index + 1) * block < end ? (index + 1) * block : repeat;
    const next = nextFrame === undefined ? undefined : Math.floor(nextFrame / block);
    for (const key of this.cache.keys()) if (key !== index && key !== next) this.cache.delete(key);
    const pending = this.block(index);
    if (next !== undefined && next !== index) void this.block(next).catch(() => {}); // se informa al requerir ese bloque
    const buffers = await pending;
    const skip = frame % block;
    return { buffers, offset: pad + skip, count: Math.min(block - skip, end - frame) };
  }
  close() {
    this.controller.abort();
    this.cache.clear();
  }
}
