// RIFF PCM con bloques opcionales de metadatos (por ejemplo bext de REAPER).
export interface Track {
  file: File;
  name: string;
  offset: number;
  frames: number;
  rate: number;
  bytes: number;
  channels: number;
  side: number;
}
interface Session {
  rate: number;
  frames: number;
  reference: number[];
  mapping: number[];
}
export interface LocalRecording extends Session {
  format: 'wav';
  tracks: Track[];
}
export interface SharedRecording extends Session {
  format: 'opus';
  tracks: { name: string }[];
  base: string;
  block: number;
  pad: number;
}
export type Recording = LocalRecording | SharedRecording;
const fourCC = (v: DataView, i: number) => String.fromCharCode(...[0, 1, 2, 3].map((n) => v.getUint8(i + n)));
async function readTracks(file: File): Promise<Track[]> {
  const fail = (why: string) => new Error(file.name + ' · ' + why);
  const head = new DataView(await file.slice(0, 65536).arrayBuffer());
  if (head.byteLength < 44 || fourCC(head, 0) !== 'RIFF' || fourCC(head, 8) !== 'WAVE')
    throw fail('Se necesita un WAV RIFF.');
  let bytes = 0,
    rate = 0,
    channels = 0;
  for (let p = 12; p + 8 <= file.size;) {
    const chunk =
      p + 32 <= head.byteLength ? new DataView(head.buffer, p) : new DataView(await file.slice(p, p + 32).arrayBuffer());
    const id = fourCC(chunk, 0),
      length = chunk.getUint32(4, true);
    if (p + 8 + length > file.size) throw fail('Archivo incompleto.');
    if (id === 'fmt ') {
      if (length < 16 || chunk.getUint16(8, true) !== 1) throw fail('Usá PCM entero de 16 o 24 bits.');
      channels = chunk.getUint16(10, true);
      rate = chunk.getUint32(12, true);
      bytes = chunk.getUint16(22, true) / 8;
      if (
        ![1, 2].includes(channels) ||
        ![2, 3].includes(bytes) ||
        ![44100, 48000, 96000].includes(rate) ||
        chunk.getUint16(20, true) !== bytes * channels
      )
        throw fail('Formato no compatible. Usá PCM mono o estéreo de 16 o 24 bits a 44.1, 48 o 96 kHz.');
    }
    if (id === 'data') {
      const frames = length / (channels * bytes);
      if (!Number.isInteger(frames) || frames <= 0) throw fail('Bloque de audio inválido.');
      const label = file.name.replace(/(?:-\d{6}_\d{4})?\.wav$/i, '').trim();
      return Array.from({ length: channels }, (_, side) => ({
        file,
        name: label + (channels === 2 ? (side ? ' R' : ' L') : ''),
        offset: p + 8,
        frames,
        rate,
        bytes,
        channels,
        side,
      }));
    }
    p += 8 + length + (length % 2);
  }
  throw fail('No se encontró audio.');
}

export async function openRecording(files: File[], inputNames?: string[]): Promise<LocalRecording> {
  const wav = files
    .filter((f) => /\.wav$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!wav.length) throw new Error('Elegí una carpeta con pistas WAV.');
  const tracks = (await Promise.all(wav.map(readTracks))).flat();
  const { rate, frames } = tracks[0];
  if (tracks.some((t) => t.rate !== rate || t.frames !== frames))
    throw new Error('Las pistas deben tener igual duración y frecuencia. Exportalas desde el mismo inicio.');
  return { format: 'wav', tracks, rate, frames, ...assignTracks(tracks, inputNames) };
}
export function assignTracks(tracks: { name: string }[], inputNames?: string[]) {
  const normalize = (name: string) =>
    name
      .replace(/^\d+[-_ ]+/, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  const names = tracks.map((t) => normalize(t.name));
  const find = (name: string) => {
    const n = normalize(name);
    return n && names.indexOf(n) === names.lastIndexOf(n) ? names.indexOf(n) : -1;
  };
  // El número de archivo de REAPER puede diferir del IP y del puerto Dante.
  const mapping = (
    inputNames ?? [
      'VOX 1',
      'VOX 2',
      'VOX 3',
      'VOX 4',
      'VOX 5',
      'HS PASTOR',
      'MC 1',
      'MC 2',
      'BASS CLEAN',
      'EL. GTR 1A',
      'KEYS 2L',
      'KEYS 2R',
      'KICK IN',
      'SNARE TOP',
      'TRACKS CLICK',
      'TALKBACK',
    ]
  ).map(find);
  const reference = ['MIX L', 'MIX R'].map(find);
  return { mapping, reference: reference.every((i) => i >= 0) ? reference : [] };
}

// Se lee solo el intervalo que se va a reproducir, nunca el WAV completo.
export async function readFrames(t: Track, start: number, count: number) {
  const stride = t.channels * t.bytes;
  const offset = t.offset + start * stride;
  const raw = new DataView(await t.file.slice(offset, offset + count * stride).arrayBuffer());
  if (raw.byteLength !== count * stride) throw new Error('No se pudo leer ' + t.file.name);
  const samples = new Float32Array(count);
  for (let i = 0, p = t.side * t.bytes; i < count; i++, p += stride) {
    samples[i] =
      t.bytes === 2 ? raw.getInt16(p, true) / 32768 : ((raw.getInt8(p + 2) << 16) | raw.getUint16(p, true)) / 8388608;
  }
  return samples;
}
