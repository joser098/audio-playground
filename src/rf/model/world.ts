import { PSM_G10, ULXD_G57, gchOf, tvRange } from './bands';
import { defaultCables } from './cabling';
import { coordinate } from './coord';
import type {
  Derived, Id, IrPresets, LogEntry, P10R, P10T, P10TChannel, P9HW, RxChannel, ULXD4Q, UlxdTx, World,
} from './types';

/* ------------------------------ helpers de actualización ------------------------------ */
type ListKey = 'rx' | 'utx' | 'iem' | 'p10r' | 'p9' | 'ua';
type ItemOf<K extends ListKey> = World[K][number];

export function upd<K extends ListKey>(w: World, key: K, id: Id, f: (x: ItemOf<K>) => ItemOf<K>): World {
  const list = w[key] as ItemOf<K>[];
  return { ...w, [key]: list.map((x) => (x.id === id ? f(x) : x)) } as World;
}
export const find = <K extends ListKey>(w: World, key: K, id: Id) => (w[key] as ItemOf<K>[]).find((x) => x.id === id);

export const mark = (w: World, evt: string): World => ({ ...w, events: { ...w.events, [evt]: w.now } });
export const msg = (w: World, text: string, ms = 1800) => ({ text, until: w.now + ms });
export function log(w: World, text: string, level: LogEntry['level'] = 'info'): World {
  const last = w.log[w.log.length - 1];
  if (last && last.text === text && w.now - last.t < 3000) return w;
  return { ...w, log: [...w.log.slice(-60), { t: w.now, text, level }] };
}

export function deviceKind(w: World, id: Id): string | null {
  if (w.rx.some((x) => x.id === id)) return 'ULXD4Q';
  if (w.iem.some((x) => x.id === id)) return 'P10T';
  const t = w.utx.find((x) => x.id === id);
  if (t) return t.kind;
  if (w.p10r.some((x) => x.id === id)) return 'P10R+';
  if (w.p9.some((x) => x.id === id)) return 'P9HW';
  return null;
}

/* ------------------------------------ fábrica ------------------------------------ */
export const DEFAULT_PRESETS: IrPresets = { bpPad: 0, lock: 0, rfPower: 0, batt: 0, bpOffset: 0, hhOffset: 0, muteMode: 0 };

const rxChannel = (name: string, f: number): RxChannel => ({
  name,
  ...gchOf(ULXD_G57, f),
  freq: f,
  gain: 0,
  mute: false,
  lineOut: false,
  presets: { ...DEFAULT_PRESETS },
  encKey: null,
  flash: null,
});

function makeRx(id: string, label: string, names: string[], freqs: number[], ip: string): ULXD4Q {
  return {
    kind: 'ULXD4Q',
    id,
    label,
    band: ULXD_G57.name,
    power: false,
    ch: names.map((n, i) => rxChannel(n, freqs[i])),
    ui: { screen: 'home', sel: null, menu: null, message: null, scan: null, irUntil: 0, syncCh: null },
    util: {
      encryption: false,
      bias: true,
      highDensity: false,
      tvFormat: 0,
      lock: { menu: false, gain: false, power: false, scan: false, sync: false },
      homeInfo: 0,
      brightness: 2,
      contrast: 5,
      deviceId: label,
      ipMode: 0,
      ip,
      netConfig: 0,
      freqDiversity: 0,
      audioSumming: 0,
    },
  };
}

function makeTx(kind: 'ULXD1' | 'ULXD2', id: string, label: string, capsule: UlxdTx['capsule']): UlxdTx {
  return {
    kind,
    id,
    label,
    capsule,
    power: false,
    freq: ULXD_G57.groups[0][0],
    group: 1,
    channel: 1,
    name: '',
    rfPower: 'Nm',
    pad: 0,
    offset: 0,
    menuLock: false,
    powerLock: false,
    muteMode: false,
    muted: false,
    aaType: 'Alkaline',
    battKind: 'SB900',
    battery: 1,
    encKey: null,
    homeView: 0,
    menu: null,
    message: null,
    unlockPresses: 0,
  };
}

const iemCh = (name: string, f: number): P10TChannel => ({
  name,
  ...gchOf(PSM_G10, f),
  freq: f,
  rfOn: false,
  rfPower: 10,
  mode: 'MONO',
  input: '+4 dBu',
  level: -9,
  menuKey: null,
  menu: null,
  message: null,
  rxSetup: { lock: 0, mode: 0 },
});

function makeIem(id: string, label: string, names: [string, string], f: [number, number]): P10T {
  return {
    kind: 'P10T',
    id,
    label,
    band: PSM_G10.name,
    power: false,
    powerLock: false,
    ch: [iemCh(names[0], f[0]), iemCh(names[1], f[1])],
    monitor: { ch: 0, level: 3 },
    irUntil: 0,
  };
}

const flatEq = () => ({ on: false, low: 0, lowMid: 0, highMid: 0, high: 0 });

function makeP10R(id: string, label: string): P10R {
  return {
    kind: 'P10R+',
    id,
    label,
    power: false,
    volume: 3,
    freq: PSM_G10.groups[0][0],
    ...gchOf(PSM_G10, PSM_G10.groups[0][0]),
    name: '',
    squelch: 0,
    rfPad: 0,
    antenna: 0,
    mode: 'STEREO',
    bal: 0,
    vlim: 0,
    eq: flatEq(),
    eqPre: 0,
    contrast: 1,
    lockPanel: false,
    battery: 1,
    battKind: 'SB900',
    autoOff: 0,
    menu: null,
    message: null,
    syncNowUntil: 0,
    scanUntil: 0,
    scanMode: null,
    lastScanGroup: 0,
  };
}

function makeP9(id: string, label: string): P9HW {
  return {
    kind: 'P9HW',
    id,
    label,
    power: false,
    volume: 3,
    mode: 'MIXMODE',
    bal: 0,
    vlim: 0,
    input: 'Line',
    eq: flatEq(),
    contrast: 1,
    lockPanel: false,
    battery: 1,
    battKind: 'SB900',
    autoOff: 0,
    cable: true,
    menu: null,
    message: null,
  };
}

export const EMPTY_DERIVED: Derived = { rx: {}, iemTx: {}, iemRx: {}, p9: {}, ua: {}, comb: { rf: [], dc: [] }, online: {} };

export const TV_DEFAULT = [
  { ch: 21, dbm: -52, on: true, name: 'Canal digital local' },
  { ch: 27, dbm: -60, on: true, name: 'Canal digital regional' },
  { ch: 33, dbm: -58, on: true, name: 'Canal digital' },
].map((t) => ({ ...t, ...tvRange(t.ch) }));

export const MIC_KEYS = ['RX1:0', 'RX1:1', 'RX1:2', 'RX1:3', 'RX2:0', 'RX2:1', 'RX2:2', 'RX2:3'];
export const IEM_KEYS = ['IEM1:0', 'IEM1:1', 'IEM2:0', 'IEM2:1', 'IEM3:0', 'IEM3:1', 'IEM4:0', 'IEM4:1'];

/** Mundo base: todo apagado, cableado de manual, frecuencias sin coordinar */
export function makeWorld(): World {
  const g = ULXD_G57.groups;
  const p = PSM_G10.groups;
  const w: World = {
    now: 0,
    rx: [
      makeRx('RX1', 'RX1', ['VOX 1', 'VOX 2', 'VOX 3', 'VOX 4'], [g[0][0], g[0][1], g[0][2], g[0][3]], '192.168.1.101'),
      makeRx('RX2', 'RX2', ['VOX 5', 'HS', 'MC 1', 'MC 2'], [g[0][4], g[0][5], g[0][6], g[0][7]], '192.168.1.102'),
    ],
    utx: [
      makeTx('ULXD2', 'VOX1', 'VOX 1', 'Beta 58A'),
      makeTx('ULXD2', 'VOX2', 'VOX 2', 'Beta 58A'),
      makeTx('ULXD2', 'VOX3', 'VOX 3', 'Beta 58A'),
      makeTx('ULXD2', 'VOX4', 'VOX 4', 'Beta 58A'),
      makeTx('ULXD2', 'VOX5', 'VOX 5', 'Beta 58A'),
      makeTx('ULXD1', 'HS', 'HS', 'Headset'),
      makeTx('ULXD2', 'MC1', 'MC 1', 'KSM9'),
      makeTx('ULXD2', 'MC2', 'MC 2', 'Beta 87A'),
    ],
    iem: [
      makeIem('IEM1', 'IEM 1', ['LIDER', 'VOX 2'], [p[0][0], p[0][1]]),
      makeIem('IEM2', 'IEM 2', ['BAJO', 'GUITARRA'], [p[0][2], p[0][3]]),
      makeIem('IEM3', 'IEM 3', ['MIX 5', 'MIX 6'], [p[0][4], p[0][5]]),
      makeIem('IEM4', 'IEM 4', ['MIX 7', 'MIX 8'], [p[0][6], p[0][7]]),
    ],
    p10r: [makeP10R('PR1', 'P10R-1'), makeP10R('PR2', 'P10R-2'), makeP10R('PR3', 'P10R-3'), makeP10R('PR4', 'P10R-4')],
    p9: [makeP9('P91', 'P9HW-1'), makeP9('P92', 'P9HW-2'), makeP9('P93', 'P9HW-3'), makeP9('P94', 'P9HW-4')],
    ua: [
      { id: 'UA874-A', label: 'UA874 A', gain: 0 },
      { id: 'UA874-B', label: 'UA874 B', gain: 0 },
    ],
    comb: { power: false },
    laptop: { power: true },
    cables: defaultCables(),
    performers: [
      { id: 'pastor', name: 'Pastor', role: 'Predicación (headset)', mic: 'HS' },
      { id: 'mc1', name: 'Anfitrión 1', role: 'Anuncios', mic: 'MC1' },
      { id: 'mc2', name: 'Anfitrión 2', role: 'Anuncios', mic: 'MC2' },
      { id: 'lider', name: 'Líder', role: 'Voz principal', mic: 'VOX1', iem: 'PR1' },
      { id: 'voz2', name: 'Voz 2', role: 'Coro', mic: 'VOX2', iem: 'PR2' },
      { id: 'voz3', name: 'Voz 3', role: 'Coro', mic: 'VOX3', iem: 'P91' },
      { id: 'voz4', name: 'Voz 4', role: 'Coro', mic: 'VOX4', iem: 'P92' },
      { id: 'voz5', name: 'Voz 5', role: 'Coro', mic: 'VOX5' },
      { id: 'bajo', name: 'Bajo', role: 'Banda', iem: 'PR3' },
      { id: 'guit', name: 'Guitarra', role: 'Banda', iem: 'PR4' },
      { id: 'bat', name: 'Batería', role: 'Banda', iem: 'P93' },
      { id: 'teclas', name: 'Teclado', role: 'Banda', iem: 'P94' },
    ],
    pos: {
      pastor: { x: 15, y: 8 },
      mc1: { x: 8, y: 9 },
      mc2: { x: 22, y: 9 },
      lider: { x: 15, y: 4 },
      voz2: { x: 12, y: 4.5 },
      voz3: { x: 18, y: 4.5 },
      voz4: { x: 10, y: 5 },
      voz5: { x: 20.5, y: 5 },
      bajo: { x: 9, y: 2.5 },
      guit: { x: 21, y: 2.5 },
      bat: { x: 15, y: 1.8 },
      teclas: { x: 6, y: 3 },
      'UA874-A': { x: 3, y: 6.5 },
      'UA874-B': { x: 27, y: 6.5 },
      PA805: { x: 26, y: 1 },
      RACK: { x: 28, y: 3 },
    },
    env: {
      tv: TV_DEFAULT,
      ledWall: false,
      neighbor: false,
      music: false,
      speaking: {},
      voice: {},
      timeScale: 1,
    },
    held: null,
    ir: null,
    wwb: { tab: 'inventory', scan: null, excludeTv: {}, plan: null, deployedAt: 0, selected: null, workspace: false, wsKeys: [], locks: {}, compat: 'Standard', useScan: true, identify: null, scenario: null, scanning: null, analyzed: null, options: null },
    log: [],
    events: {},
    d: EMPTY_DERIVED,
  };
  return w;
}

/** Aplica un plan de frecuencias a receptores/transmisores de rack (como un deploy de WWB) */
export function applyPlan(w: World, plan: { key: string; freq: number }[]): World {
  let n = w;
  for (const { key, freq } of plan) {
    const [id, chs] = key.split(':');
    const c = Number(chs);
    if (id.startsWith('RX'))
      n = upd(n, 'rx', id, (r) => ({ ...r, ch: r.ch.map((x, i) => (i === c ? { ...x, freq, ...gchOf(ULXD_G57, freq) } : x)) }));
    else
      n = upd(n, 'iem', id, (t) => ({
        ...t,
        ch: t.ch.map((x, i) => (i === c ? { ...x, freq, ...gchOf(PSM_G10, freq) } : x)) as [P10TChannel, P10TChannel],
      }));
  }
  return n;
}

/** Escenario "domingo listo": todo encendido, coordinado y sincronizado */
export function makeReadyWorld(): World {
  let w = makeWorld();
  const plan = coordinate({ mics: MIC_KEYS, iems: IEM_KEYS, excludeTv: w.env.tv.filter((t) => t.on).map((t) => t.ch) });
  w = applyPlan(w, plan);
  w = { ...w, comb: { power: true }, rx: w.rx.map((r) => ({ ...r, power: true, ch: r.ch.map((c) => ({ ...c, gain: 14 })) })) };
  // los 4 P10T (8 canales) entran al combinador PA821B
  w = { ...w, iem: w.iem.map((t) => ({ ...t, power: true, ch: t.ch.map((c) => ({ ...c, rfOn: true })) as [P10TChannel, P10TChannel] })) };
  // transmisores de mic sincronizados con su canal
  const map: Record<string, [string, number]> = {
    VOX1: ['RX1', 0], VOX2: ['RX1', 1], VOX3: ['RX1', 2], VOX4: ['RX1', 3],
    VOX5: ['RX2', 0], HS: ['RX2', 1], MC1: ['RX2', 2], MC2: ['RX2', 3],
  };
  w = {
    ...w,
    utx: w.utx.map((t) => {
      const [rid, c] = map[t.id];
      const ch = w.rx.find((r) => r.id === rid)!.ch[c];
      return { ...t, power: true, freq: ch.freq, group: ch.group, channel: ch.channel, name: ch.name };
    }),
  };
  const iemMap: Record<string, [string, number]> = { PR1: ['IEM1', 0], PR2: ['IEM1', 1], PR3: ['IEM2', 0], PR4: ['IEM2', 1] };
  w = {
    ...w,
    p10r: w.p10r.map((r) => {
      const [tid, c] = iemMap[r.id];
      const ch = w.iem.find((t) => t.id === tid)!.ch[c];
      return { ...r, power: true, freq: ch.freq, group: ch.group, channel: ch.channel, name: ch.name };
    }),
    p9: w.p9.map((p) => ({ ...p, power: true })),
    env: { ...w.env, music: true },
    wwb: { ...w.wwb, plan: null, deployedAt: 0 },
  };
  return w;
}
