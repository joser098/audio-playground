/**
 * Bandas, canales de TV y tablas de grupos/canales.
 * Rangos de banda: manuales Shure (ULXD G57 = 470–616 MHz, P10T G10 = 470–542 MHz).
 * ⚠️ Las tablas grupo/canal reales son de Shure; acá se GENERAN tablas compatibles
 * (sin intermodulación de 3er orden) para poder enseñar el concepto.
 */
export interface Band {
  name: string;
  min: number;
  max: number;
  step: number;
  groups: number[][];
}

const r3 = (f: number) => Math.round(f * 1000) / 1000;
export const fmtF = (f: number) => f.toFixed(3);
const pad2 = (n: number) => String(n).padStart(2, '0');
export const fmtG = (g: number) => (g > 0 ? pad2(g) : '--');
export const fmtGch = (g: number, c: number) => `G:${fmtG(g)} CH:${fmtG(c)}`;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** productos de intermodulación de 3er orden (2a−b) de un conjunto */
export function imd3(set: number[]): number[] {
  const out: number[] = [];
  for (const a of set) for (const b of set) if (a !== b) out.push(2 * a - b);
  return out;
}

export function compatible(f: number, set: number[], spacing: number, imGuard: number): boolean {
  if (set.some((a) => Math.abs(a - f) < spacing)) return false;
  const all = [...set, f];
  // ningún producto 2a−b puede caer encima de un canal del conjunto
  for (const p of imd3(all)) for (const c of all) if (Math.abs(p - c) < imGuard) return false;
  return true;
}

function buildGroups(min: number, max: number, step: number, seed: number, count: number, per: number, spacing: number) {
  const steps = Math.floor((max - min) / step);
  const groups: number[][] = [];
  for (let g = 0; g < count; g++) {
    const rnd = rng(seed + g * 131);
    const set: number[] = [];
    for (let t = 0; set.length < per && t < 8000; t++) {
      const f = r3(min + Math.floor(rnd() * steps) * step);
      if (compatible(f, set, spacing, 0.1)) set.push(f);
    }
    groups.push(set.sort((a, b) => a - b));
  }
  return groups;
}

export const ULXD_G57: Band = {
  name: 'G57',
  min: 470.125,
  max: 615.875,
  step: 0.025,
  groups: buildGroups(470.125, 615.875, 0.025, 5701, 14, 16, 0.35),
};

export const PSM_G10: Band = {
  name: 'G10',
  min: 470.1,
  max: 541.9,
  step: 0.025,
  groups: buildGroups(470.1, 541.9, 0.025, 1001, 12, 10, 0.4),
};

export function gchOf(band: Band, freq: number): { group: number; channel: number } {
  for (let g = 0; g < band.groups.length; g++) {
    const c = band.groups[g].findIndex((f) => Math.abs(f - freq) < 0.001);
    if (c >= 0) return { group: g + 1, channel: c + 1 };
  }
  return { group: 0, channel: 0 };
}

export function freqOf(band: Band, group: number, channel: number): number | null {
  return band.groups[group - 1]?.[channel - 1] ?? null;
}

/* ---------------------------- TV (6 MHz) ---------------------------- */
export const tvChannel = (f: number) => (f >= 470 && f < 614 ? 14 + Math.floor((f - 470) / 6) : 0);
export const tvRange = (ch: number) => ({ lo: 470 + (ch - 14) * 6, hi: 476 + (ch - 14) * 6 });
