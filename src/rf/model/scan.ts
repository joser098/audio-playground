/**
 * Scan de Wireless Workbench animado.
 * El receptor barre la banda varias veces; WWB guarda el "peak hold" (el máximo visto en cada frecuencia),
 * por eso la curva va creciendo de a poco y las señales intermitentes aparecen recién en algunas pasadas.
 */
import { tvRange } from './bands';
import { SCAN_MIN, SCAN_STEP, scanBins } from './coord';
import { ledWallAt, micNoiseAt, NEIGHBOR } from './physics';
import type { World } from './types';
import { TV_DEFAULT } from './world';

export type ScanScenario = 'normal' | 'tv' | 'led' | 'evento';

export const SCAN_SCENARIOS: { id: ScanScenario; name: string; desc: string }[] = [
  { id: 'normal', name: 'Domingo normal', desc: 'Sólo los 3 canales de TV de siempre (21, 27 y 33). Bloques anchos y parejos de 6 MHz.' },
  { id: 'tv', name: 'Canal de TV nuevo', desc: 'Empezó a transmitir un canal digital en el 26 (542–548 MHz), justo donde están varios mics.' },
  { id: 'led', name: 'Pantalla LED encendida', desc: 'La pantalla LED mete ruido entre ~535 y ~575 MHz: una "joroba" con ondas que sube y baja entre pasadas.' },
  { id: 'evento', name: 'Evento vecino con inalámbricos', desc: 'Al lado hay un evento con mics e in-ears. Son portadoras finitas que aparecen y desaparecen: sólo se ven en algunas pasadas.' },
];

/** frecuencias extra del evento vecino (sólo aparecen en el scan, de a ratos) */
const EVENT_EXTRA = [478.2, 481.525, 503.9, 512.35, 563.4, 571.8, 584.15, 598.05, 606.7];

/** cambia el entorno de RF según la situación elegida */
export function applyScenario(w: World, id: ScanScenario): World {
  const tvNew = { ch: 26, ...tvRange(26), dbm: -50, on: true, name: 'Canal digital nuevo' };
  const env = {
    normal: { tv: TV_DEFAULT, ledWall: false, neighbor: false },
    tv: { tv: [...TV_DEFAULT, tvNew], ledWall: false, neighbor: false },
    led: { tv: TV_DEFAULT, ledWall: true, neighbor: false },
    evento: { tv: TV_DEFAULT, ledWall: false, neighbor: true },
  }[id];
  return { ...w, env: { ...w.env, ...env }, wwb: { ...w.wwb, scenario: id } };
}

export const SCAN_PASSES = 6;
export const PASS_MS = 1200;

/** parte estable del espectro (TV, portadoras propias, etc.), sin lo intermitente */
export function scanBase(w: World): number[] {
  const quiet = { ...w, env: { ...w.env, ledWall: false, neighbor: false } };
  return Array.from({ length: scanBins }, (_, i) => micNoiseAt(quiet, SCAN_MIN + i * SCAN_STEP));
}

const sum = (a: number, b: number) => 10 * Math.log10(10 ** (a / 10) + 10 ** (b / 10));

/** fuentes intermitentes que están "activas" en una pasada */
export function passSources(w: World): { f: number; dbm: number }[] {
  if (!w.env.neighbor) return [];
  const out: { f: number; dbm: number }[] = [];
  for (const f of NEIGHBOR) if (Math.random() < 0.6) out.push({ f, dbm: -62 - Math.random() * 14 });
  for (const f of EVENT_EXTRA) if (Math.random() < 0.35) out.push({ f, dbm: -64 - Math.random() * 18 });
  return out;
}

/** una muestra (dBm) del bin i durante una pasada */
export function sampleBin(w: World, base: number[], i: number, sources: { f: number; dbm: number }[], ledGain: number): number {
  const f = SCAN_MIN + i * SCAN_STEP;
  let v = base[i] + (Math.random() * 5 - 3.5);
  if (w.env.ledWall) v = sum(v, ledWallAt(f) + ledGain + (Math.random() * 4 - 2));
  for (const s of sources) {
    const d = Math.abs(s.f - f);
    if (d < 0.35) v = sum(v, s.dbm - (d / 0.1) ** 2 * 3);
  }
  return v;
}

/** detecta canales de TV con señal fuerte en el scan (para excluirlos solos) */
export function tvFromScan(data: number[]): number[] {
  const out: number[] = [];
  for (let ch = 14; ch <= 37; ch++) {
    const { lo, hi } = tvRange(ch);
    const bins = data.filter((_, i) => {
      const f = SCAN_MIN + i * SCAN_STEP;
      return f >= lo && f < hi;
    });
    if (!bins.length) continue;
    const avg = bins.reduce((s, x) => s + x, 0) / bins.length;
    const sd = Math.sqrt(bins.reduce((s, x) => s + (x - avg) ** 2, 0) / bins.length);
    // la TV digital es una "meseta" pareja; el ruido de una pantalla LED es irregular
    if (avg > -75 && sd < 3.5) out.push(ch);
  }
  return out;
}
