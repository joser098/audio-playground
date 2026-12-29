/**
 * Bodypacks de in-ear: P10R+ (inalámbrico, PSM1000) y P9HW (cableado).
 * Menús según manuales PSM1000 y P9HW (Shure).
 * P10R+: scan (presionar = channel scan, mantener 2 s = group scan) → "SYNC NOW..." → sync en el P10T.
 * En la pantalla de inicio ▼▲ ajustan el balance (BAL ST / BAL MIX).
 */
import { p10tSync } from './p10t';
import { menuBack, menuEnter, menuRotate, openMenu, type MenuNode } from '../../../core/menu';
import { PSM_G10, fmtF, freqOf, gchOf } from '../bands';
import { iemNoiseAt } from '../physics';
import type { Eq4, P10R, P9HW, World } from '../types';
import { find, log, makeWorld, mark, msg, upd } from '../world';

type W = World;
export const SQUELCH_OPTS = ['HIGH (NORMAL)', 'MID', 'LOW', 'PILOT ONLY', 'NO SQUELCH'];
const ONOFF = ['OFF', 'ON'];
const sgn = (v: number) => `${v > 0 ? '+' : ''}${v}`;

function eqMenu<T extends { eq: Eq4 }>(get: (w: W) => T, set: (w: W, p: Partial<T>) => W): MenuNode<W> {
  const band = (k: keyof Omit<Eq4, 'on'>, label: string): MenuNode<W> => ({
    kind: 'number',
    label,
    min: -6,
    max: 6,
    step: 2,
    live: true,
    get: (w) => get(w).eq[k],
    set: (w, v) => set(w, { eq: { ...get(w).eq, [k]: v } } as Partial<T>),
    format: (v) => `${sgn(v)} dB`,
  });
  return {
    kind: 'submenu',
    label: 'EQ',
    children: [
      { kind: 'enum', label: 'EQ', options: ONOFF, get: (w) => Number(get(w).eq.on), set: (w, v) => set(w, { eq: { ...get(w).eq, on: v === 1 } } as Partial<T>) },
      band('low', 'LOW 100Hz'),
      band('lowMid', 'LOW MID'),
      band('highMid', 'HIGH MID'),
      band('high', 'HIGH 10kHz'),
    ],
  };
}

/* ------------------------------------ P10R+ ------------------------------------ */
const PR = (w: W, id: string) => find(w, 'p10r', id)!;
const setPR = (w: W, id: string, p: Partial<P10R>, evt?: string) => {
  const n = upd(w, 'p10r', id, (r) => ({ ...r, ...p }));
  return evt ? mark(n, evt) : n;
};

export function p10rMenu(id: string): MenuNode<W>[] {
  const r = (w: W) => PR(w, id);
  const s = (w: W, p: Partial<P10R>) => setPR(w, id, p, 'p10rSetting');
  return [
    {
      kind: 'submenu',
      label: 'RADIO',
      children: [
        {
          kind: 'number',
          label: 'G',
          min: 1,
          max: PSM_G10.groups.length,
          step: 1,
          get: (w) => Math.max(1, r(w).group),
          set: (w, g) => s(w, { group: g, channel: Math.max(1, r(w).channel), freq: freqOf(PSM_G10, g, Math.max(1, r(w).channel)) ?? r(w).freq }),
          format: (v) => String(v).padStart(2, '0'),
        },
        {
          kind: 'number',
          label: 'CH',
          min: 1,
          max: 10,
          step: 1,
          get: (w) => Math.max(1, r(w).channel),
          set: (w, c) => {
            const f = freqOf(PSM_G10, Math.max(1, r(w).group), c);
            return f ? s(w, { channel: c, freq: f }) : w;
          },
          format: (v) => String(v).padStart(2, '0'),
        },
        {
          kind: 'number',
          label: 'MHz',
          min: PSM_G10.min,
          max: PSM_G10.max,
          step: PSM_G10.step,
          get: (w) => r(w).freq,
          set: (w, f) => s(w, { freq: f, ...gchOf(PSM_G10, f) }),
          format: fmtF,
        },
        { kind: 'enum', label: 'SQUELCH', options: SQUELCH_OPTS, get: (w) => r(w).squelch, set: (w, v) => setPR(w, id, { squelch: v }, 'squelchChanged') },
        {
          kind: 'action',
          label: 'FULL SCAN',
          closeAfter: true,
          run: (w) => setPR(w, id, { message: msg(w, 'SPECTRUM SCAN', 2500) }, 'p10rFullScan'),
        },
        {
          kind: 'number',
          label: 'RF PAD',
          min: -30,
          max: 0,
          step: 3,
          get: (w) => r(w).rfPad,
          set: (w, v) => setPR(w, id, { rfPad: v }, 'rfPadChanged'),
          format: (v) => `${v} dB`,
        },
        { kind: 'enum', label: 'ANTENNA', options: ['DIVERSITY', 'A ONLY', 'B ONLY'], get: (w) => r(w).antenna, set: (w, v) => s(w, { antenna: v }) },
      ],
    },
    {
      kind: 'submenu',
      label: 'AUDIO',
      children: [
        {
          kind: 'enum',
          label: 'MODE',
          options: ['STEREO', 'MIXMODE'],
          get: (w) => (r(w).mode === 'STEREO' ? 0 : 1),
          set: (w, v) => setPR(w, id, { mode: v ? 'MIXMODE' : 'STEREO' }, 'p10rModeChanged'),
        },
        eqMenu<P10R>(r, s),
        {
          kind: 'number',
          label: 'V LIM',
          min: -48,
          max: 0,
          step: 3,
          get: (w) => r(w).vlim,
          set: (w, v) => setPR(w, id, { vlim: v }, 'vlimChanged'),
          format: (v) => (v === 0 ? 'OFF' : `${v} dB`),
        },
        { kind: 'enum', label: 'EQPre', options: ['Match', 'Flat', 'Off'], get: (w) => r(w).eqPre, set: (w, v) => s(w, { eqPre: v }) },
        {
          kind: 'number',
          label: 'BAL',
          min: -10,
          max: 10,
          step: 1,
          live: true,
          get: (w) => r(w).bal,
          set: (w, v) => s(w, { bal: v }),
          format: (v) => (v === 0 ? 'C' : v < 0 ? `L${-v}` : `R${v}`),
        },
      ],
    },
    {
      kind: 'submenu',
      label: 'UTILITIES',
      children: [
        { kind: 'info', label: 'CUEMODE', lines: () => ['Lista de mezclas', 'para auditar', '(próximamente)'] },
        { kind: 'enum', label: 'CONTRAST', options: ['LOW', 'MEDIUM', 'HIGH'], get: (w) => r(w).contrast, set: (w, v) => s(w, { contrast: v }), live: true },
        { kind: 'enum', label: 'LOCK PANEL', options: ONOFF, get: (w) => Number(r(w).lockPanel), set: (w, v) => setPR(w, id, { lockPanel: v === 1 }, 'p10rLock') },
        {
          kind: 'info',
          label: 'BATTERY',
          lines: (w) => (r(w).battKind === 'SB900' ? [`${hm(r(w).battery * 7.75)} Left`, 'TEMP 30°C', 'HEALTH 97%'] : ['AA', `${Math.round(r(w).battery * 100)}%`]),
        },
        { kind: 'enum', label: 'AUTO OFF', options: ['OFF', '5 MIN', '30 MIN', '60 MIN'], get: (w) => r(w).autoOff, set: (w, v) => s(w, { autoOff: v }) },
        {
          kind: 'action',
          label: 'RESTORE',
          closeAfter: true,
          run: (w) => {
            const base = makeWorld().p10r.find((x) => x.id === id)!;
            return setPR(w, id, { ...base, power: true, battery: r(w).battery, message: msg(w, 'RESTORED', 1500) }, 'p10rRestore');
          },
        },
      ],
    },
  ];
}

export const hm = (h: number) => `${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

export type BpBtn = 'power' | 'volUp' | 'volDown' | 'scan' | 'scanHold' | 'enter' | 'exit' | 'up' | 'down' | 'sync';

function scanPick(w: W, r: P10R, from: number | null): { group: number; channel: number; freq: number } | null {
  const pos = w.performers.find((p) => p.iem === r.id);
  const clear = (f: number) => iemNoiseAt(w, f, pos?.id ?? null) < -85;
  const g = r.group > 0 ? r.group : 1;
  const list = PSM_G10.groups[g - 1];
  const start = from === null ? 0 : list.findIndex((f) => f > from + 0.001);
  for (let i = Math.max(0, start); i < list.length; i++) if (clear(list[i])) return { group: g, channel: i + 1, freq: list[i] };
  return null;
}

export function p10rPress(w: W, id: string, btn: BpBtn): W {
  const r = PR(w, id);
  if (btn === 'power') {
    if (!r.power && r.battery <= 0) return log(w, `${r.label}: sin batería.`, 'warn');
    return log(mark(setPR(w, id, { power: !r.power, menu: null, message: r.power ? null : msg(w, r.name || 'P10R+', 1300) }), r.power ? 'p10rOff' : 'p10rOn'), `${r.label} ${r.power ? 'apagado' : 'encendido'}.`);
  }
  if (btn === 'volUp' || btn === 'volDown') return setPR(w, id, { volume: Math.max(0, Math.min(10, r.volume + (btn === 'volUp' ? 1 : -1))) }, 'p10rVolume');
  if (!r.power) return w;

  if (r.lockPanel && !(r.menu && btn !== 'scan')) {
    if (btn === 'exit') return setPR(w, id, { menu: { stack: [2], cursor: 2, edit: { value: 1, orig: 1, pos: 0 } } });
    return setPR(w, id, { message: msg(w, 'LOCKED', 1200) });
  }

  if (btn === 'sync') {
    // la tecla sync del P10R+ también dispara el IR sync si está alineado con un P10T
    if (w.ir && w.held === id && w.ir.unit.startsWith('IEM')) return p10tSync(w, w.ir.unit, w.ir.ch);
    return setPR(w, id, { message: msg(w, 'ALIGN IR', 1400) });
  }

  if (btn === 'scan' || btn === 'scanHold') {
    if (btn === 'scanHold') {
      const best = PSM_G10.groups
        .map((fs, i) => ({ g: i + 1, fs: fs.filter((f) => iemNoiseAt(w, f, null) < -85) }))
        .sort((a, b) => b.fs.length - a.fs.length)[0];
      const f = best.fs[0];
      return log(
        setPR(w, id, { ...gchOf(PSM_G10, f), freq: f, scanUntil: w.now + 2000, syncNowUntil: w.now + 32000, lastScanGroup: best.g, menu: null, message: msg(w, `G${best.g} ${best.fs.length} CH`, 2000) }, 'p10rGroupScan'),
        `${r.label}: GROUP SCAN → grupo ${best.g} con ${best.fs.length} canales libres. Ahora: alineá con el P10T y presioná SYNC (en el P10T).`,
        'ok',
      );
    }
    const pick = scanPick(w, r, r.syncNowUntil > w.now ? r.freq : null);
    if (!pick) return setPR(w, id, { message: msg(w, 'NO FREQ', 1800) });
    return log(
      setPR(w, id, { ...pick, scanUntil: w.now + 1200, syncNowUntil: w.now + 32000, menu: null }, 'p10rScan'),
      `${r.label}: CHANNEL SCAN encontró ${fmtF(pick.freq)} MHz. Parpadea SYNC NOW... → sincronizá con el P10T.`,
      'ok',
    );
  }

  const root = p10rMenu(id);
  const apply = (res: { sim: W; menu: P10R['menu'] }) => upd(res.sim, 'p10r', id, (x) => ({ ...x, menu: res.menu }));
  if (!r.menu) {
    if (btn === 'enter') return setPR(w, id, { menu: openMenu(), syncNowUntil: 0 }, 'p10rMenuOpen');
    if (btn === 'up' || btn === 'down') {
      const bal = Math.max(-10, Math.min(10, r.bal + (btn === 'up' ? 1 : -1)));
      return setPR(w, id, { bal, message: msg(w, `${r.mode === 'MIXMODE' ? 'BAL MIX' : 'BAL ST'} ${bal === 0 ? 'C' : bal < 0 ? 'L' + -bal : 'R' + bal}`, 1000) }, 'p10rBal');
    }
    if (btn === 'exit') return setPR(w, id, { syncNowUntil: 0 });
    return w;
  }
  switch (btn) {
    case 'up':
      return apply(menuRotate(w, root, r.menu, r.menu.edit ? 1 : -1));
    case 'down':
      return apply(menuRotate(w, root, r.menu, r.menu.edit ? -1 : 1));
    case 'enter':
      return apply(menuEnter(w, root, r.menu, 'push'));
    case 'exit':
      return apply(menuBack(w, root, r.menu));
  }
  return w;
}

/* ------------------------------------ P9HW ------------------------------------ */
const P9 = (w: W, id: string) => find(w, 'p9', id)!;
const setP9 = (w: W, id: string, p: Partial<P9HW>, evt?: string) => {
  const n = upd(w, 'p9', id, (r) => ({ ...r, ...p }));
  return evt ? mark(n, evt) : n;
};

export function p9Menu(id: string): MenuNode<W>[] {
  const r = (w: W) => P9(w, id);
  const s = (w: W, p: Partial<P9HW>) => setP9(w, id, p, 'p9Setting');
  return [
    {
      kind: 'submenu',
      label: 'AUDIO',
      children: [
        { kind: 'enum', label: 'MODE', options: ['STEREO', 'MIXMODE'], get: (w) => (r(w).mode === 'STEREO' ? 0 : 1), set: (w, v) => s(w, { mode: v ? 'MIXMODE' : 'STEREO' }) },
        eqMenu<P9HW>(r, s),
        {
          kind: 'number',
          label: 'VLIMIT',
          min: -21,
          max: 0,
          step: 3,
          get: (w) => r(w).vlim,
          set: (w, v) => s(w, { vlim: v }),
          format: (v) => (v === 0 ? 'OFF' : `${v} dB`),
        },
        {
          kind: 'number',
          label: 'BAL',
          min: -10,
          max: 10,
          step: 1,
          live: true,
          get: (w) => r(w).bal,
          set: (w, v) => s(w, { bal: v }),
          format: (v) => (v === 0 ? 'C' : v < 0 ? `L${-v}` : `R${v}`),
        },
        {
          kind: 'enum',
          label: 'INPUT',
          options: ['Line (+4 dBu)', 'AUX (-10 dBV)'],
          get: (w) => (r(w).input === 'Line' ? 0 : 1),
          set: (w, v) => setP9(w, id, { input: v ? 'AUX' : 'Line' }, 'p9InputChanged'),
        },
      ],
    },
    {
      kind: 'submenu',
      label: 'UTILITIES',
      children: [
        { kind: 'enum', label: 'CONTRAST', options: ['LOW', 'MEDIUM', 'HIGH'], get: (w) => r(w).contrast, set: (w, v) => s(w, { contrast: v }), live: true },
        { kind: 'enum', label: 'LOCK PANEL', options: ONOFF, get: (w) => Number(r(w).lockPanel), set: (w, v) => s(w, { lockPanel: v === 1 }) },
        { kind: 'info', label: 'BATTERY', lines: (w) => (r(w).battKind === 'SB900' ? [`${hm(r(w).battery * 11.75)} Left`, 'TEMP 29°C', 'HEALTH 99%'] : ['AA', `${Math.round(r(w).battery * 100)}%`]) },
        {
          kind: 'action',
          label: 'RESTORE',
          closeAfter: true,
          run: (w) => {
            const base = makeWorld().p9.find((x) => x.id === id)!;
            return setP9(w, id, { ...base, power: true, battery: r(w).battery, message: msg(w, 'RESTORED', 1500) });
          },
        },
        { kind: 'enum', label: 'AUTO OFF', options: ['OFF', '5 MIN', '30 MIN', '60 MIN'], get: (w) => r(w).autoOff, set: (w, v) => s(w, { autoOff: v }) },
      ],
    },
  ];
}

export function p9Press(w: W, id: string, btn: BpBtn): W {
  const r = P9(w, id);
  if (btn === 'power') return log(mark(setP9(w, id, { power: !r.power, menu: null }), r.power ? 'p9Off' : 'p9On'), `${r.label} ${r.power ? 'apagado' : 'encendido'}.`);
  if (btn === 'volUp' || btn === 'volDown') return setP9(w, id, { volume: Math.max(0, Math.min(10, r.volume + (btn === 'volUp' ? 1 : -1))) }, 'p9Volume');
  if (!r.power) return w;
  if (r.lockPanel && !r.menu) {
    if (btn === 'exit') return setP9(w, id, { menu: { stack: [1], cursor: 1, edit: { value: 1, orig: 1, pos: 0 } } });
    return setP9(w, id, { message: msg(w, 'LOCKED', 1200) });
  }
  const root = p9Menu(id);
  const apply = (res: { sim: W; menu: P9HW['menu'] }) => upd(res.sim, 'p9', id, (x) => ({ ...x, menu: res.menu }));
  if (!r.menu) {
    if (btn === 'enter') return setP9(w, id, { menu: openMenu() }, 'p9MenuOpen');
    if (btn === 'up' || btn === 'down') {
      const bal = Math.max(-10, Math.min(10, r.bal + (btn === 'up' ? 1 : -1)));
      return setP9(w, id, { bal, message: msg(w, `${r.mode === 'MIXMODE' ? 'BAL MX' : 'BAL ST'} ${bal === 0 ? 'C' : bal < 0 ? 'L' + -bal : 'R' + bal}`, 1000) });
    }
    return w;
  }
  switch (btn) {
    case 'up':
      return apply(menuRotate(w, root, r.menu, r.menu.edit ? 1 : -1));
    case 'down':
      return apply(menuRotate(w, root, r.menu, r.menu.edit ? -1 : 1));
    case 'enter':
      return apply(menuEnter(w, root, r.menu, 'push'));
    case 'exit':
      return apply(menuBack(w, root, r.menu));
  }
  return w;
}
