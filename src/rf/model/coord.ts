/**
 * Coordinación de frecuencias (lo que hace Wireless Workbench, simplificado):
 *  - evita canales de TV marcados y picos del scan
 *  - respeta separación mínima entre portadoras
 *  - evita que productos de intermodulación (2a−b) caigan sobre otra portadora
 */
import { PSM_G10, ULXD_G57, imd3, tvChannel } from './bands';

export interface CoordInput {
  mics: string[]; // claves "RX1:0"
  iems: string[]; // claves "IEM1:0"
  excludeTv: number[];
  scan?: number[] | null; // dBm por bin de SCAN_STEP desde SCAN_MIN
  /** frecuencias bloqueadas: se respetan tal cual */
  fixed?: { key: string; freq: number }[];
  /** separación mínima (MHz) mic–mic, iem–iem, mic–iem */
  spacing?: Spacing;
  /** desde qué frecuencia empezar a ubicar los micrófonos (MHz) */
  micStart?: number;
}

export interface Spacing { mm: number; ii: number; mi: number }
export const COMPAT: Record<'Standard' | 'Robust' | 'More channels', Spacing> = {
  Standard: { mm: 0.35, ii: 0.4, mi: 1.0 },
  Robust: { mm: 0.5, ii: 0.6, mi: 1.5 },
  'More channels': { mm: 0.275, ii: 0.35, mi: 0.8 },
};

export const SCAN_MIN = 470;
export const SCAN_MAX = 616;
export const SCAN_STEP = 0.1;
export const scanBins = Math.round((SCAN_MAX - SCAN_MIN) / SCAN_STEP);

const r3 = (f: number) => Math.round(f * 1000) / 1000;

function scanAt(scan: number[] | null | undefined, f: number) {
  if (!scan) return -110;
  const i = Math.round((f - SCAN_MIN) / SCAN_STEP);
  let m = -120;
  for (let k = i - 2; k <= i + 2; k++) if (scan[k] !== undefined) m = Math.max(m, scan[k]);
  return m;
}

export function coordinate(inp: CoordInput): { key: string; freq: number }[] {
  const sp = inp.spacing ?? COMPAT.Standard;
  const chosen: { key: string; freq: number; kind: 'mic' | 'iem' }[] = (inp.fixed ?? []).map((x) => ({ ...x, kind: x.key.startsWith('IEM') ? 'iem' : 'mic' }));
  const isFixed = (k: string) => chosen.some((c) => c.key === k);
  const freqs = () => chosen.map((c) => c.freq);

  const ok = (f: number, kind: 'mic' | 'iem') => {
    // margen de guarda de 0,25 MHz respecto de los bordes de un canal de TV excluido
    if ([f - 0.25, f, f + 0.25].some((x) => inp.excludeTv.includes(tvChannel(x)))) return false;
    if (tvChannel(f) === 37) return false; // canal 37 reservado (radioastronomía)
    if (scanAt(inp.scan, f) > -85) return false;
    for (const c of chosen) {
      const sep = c.kind === kind ? (kind === 'mic' ? sp.mm : sp.ii) : sp.mi;
      if (Math.abs(c.freq - f) < sep) return false;
    }
    const all = [...freqs(), f];
    for (const p of imd3(all)) for (const c of all) if (Math.abs(p - c) < 0.1) return false;
    return true;
  };

  // in-ears en la parte baja de su banda (G10), micrófonos arriba (G57): bandas separadas
  const pick = (keys: string[], kind: 'mic' | 'iem', lo: number, hi: number) => {
    let f = lo;
    for (const key of keys) {
      if (isFixed(key)) continue;
      while (f <= hi && !ok(f, kind)) f = r3(f + 0.025);
      if (f > hi) break;
      chosen.push({ key, freq: f, kind });
      f = r3(f + (kind === 'mic' ? sp.mm + 0.05 : sp.ii + 0.1));
    }
  };
  pick(inp.iems, 'iem', PSM_G10.min + 0.4, PSM_G10.max);
  pick(inp.mics, 'mic', inp.micStart ?? 545, ULXD_G57.max);
  if (chosen.filter((c) => c.kind === 'mic').length < inp.mics.length) {
    // si no alcanzó arriba, completar desde abajo de la banda
    const missing = inp.mics.filter((k) => !chosen.some((c) => c.key === k));
    pick(missing, 'mic', ULXD_G57.min, ULXD_G57.max);
  }
  return chosen.map(({ key, freq }) => ({ key, freq }));
}

/** métricas de un plan: separación mínima, margen a la IMD más cercana y peor nivel del scan */
export function planStats(plan: { key: string; freq: number }[], scan?: number[] | null) {
  const fs = plan.map((p) => p.freq);
  let minSep = Infinity;
  for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) minSep = Math.min(minSep, Math.abs(fs[i] - fs[j]));
  let imdMargin = Infinity;
  for (const p of imd3(fs)) for (const f of fs) imdMargin = Math.min(imdMargin, Math.abs(p - f));
  const worstScan = scan ? Math.max(...fs.map((f) => scanAt(scan, f))) : null;
  return { minSep: Number.isFinite(minSep) ? minSep : 0, imdMargin: Number.isFinite(imdMargin) ? imdMargin : 0, worstScan };
}
