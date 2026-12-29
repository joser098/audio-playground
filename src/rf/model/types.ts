import type { MenuState } from '../../core/menu';

export type Id = string;
export interface Msg {
  text: string;
  until: number;
}

/* ============================ ULXD4Q (receptor 4 canales) ============================ */
export interface IrPresets {
  bpPad: number; // índice en IR_OPTS.bpPad
  lock: number;
  rfPower: number;
  batt: number;
  bpOffset: number;
  hhOffset: number;
  muteMode: number;
}

export interface RxChannel {
  name: string;
  group: number;
  channel: number;
  freq: number;
  gain: number; // -18..+42
  mute: boolean;
  lineOut: boolean; // switch trasero MIC/LINE (false = MIC, pad de 30 dB)
  presets: IrPresets;
  encKey: number | null;
  /** mensaje temporal sobre el bloque del canal (p.ej. al tocar ganancia) */
  flash: Msg | null;
}

export interface RxScan {
  phase: 'choose' | 'running' | 'result';
  mode: 0 | 1; // 0 = CHANNEL SCAN, 1 = GROUP SCAN
  ch: number;
  until: number;
  results: { group: number; count: number; freqs: number[] }[];
  cursor: number;
}

export interface ULXD4Q {
  kind: 'ULXD4Q';
  id: Id;
  label: string;
  band: string;
  power: boolean;
  ch: RxChannel[];
  ui: {
    screen: 'home' | 'chan' | 'dev';
    sel: number | null;
    menu: MenuState | null;
    message: Msg | null;
    scan: RxScan | null;
    irUntil: number;
    syncCh: number | null;
  };
  util: {
    encryption: boolean;
    bias: boolean;
    highDensity: boolean;
    tvFormat: number;
    lock: { menu: boolean; gain: boolean; power: boolean; scan: boolean; sync: boolean };
    homeInfo: number;
    brightness: number;
    contrast: number;
    deviceId: string;
    ipMode: number;
    ip: string;
    netConfig: number;
    freqDiversity: number;
    audioSumming: number;
  };
}

/* ======================== ULXD1 / ULXD2 (transmisores de mic) ======================== */
export type UlxdRfPower = 'Lo' | 'Nm' | 'Hi';
export interface UlxdTx {
  kind: 'ULXD1' | 'ULXD2';
  id: Id;
  label: string;
  /** cápsula (ULXD2) o micrófono conectado (ULXD1) */
  capsule: 'Beta 58A' | 'KSM9' | 'Beta 87A' | 'Headset';
  power: boolean;
  freq: number;
  group: number;
  channel: number;
  name: string;
  rfPower: UlxdRfPower;
  pad: 0 | -12;
  offset: number;
  menuLock: boolean;
  powerLock: boolean;
  muteMode: boolean;
  muted: boolean;
  aaType: 'Alkaline' | 'NiMH' | 'Lithium';
  battKind: 'SB900' | 'AA';
  battery: number;
  encKey: number | null;
  homeView: number;
  menu: MenuState | null;
  message: Msg | null;
  unlockPresses: number;
}

/* ============================ P10T (transmisor in-ear doble) ============================ */
export type P10TMenuKey = 'RADIO' | 'AUDIO' | 'SYNC' | 'UTIL';
export interface P10TChannel {
  name: string;
  group: number;
  channel: number;
  freq: number;
  rfOn: boolean;
  rfPower: 10 | 50 | 100;
  mode: 'STEREO' | 'MONO';
  input: '+4 dBu' | '-10 dBV';
  level: number; // dB
  menuKey: P10TMenuKey | null;
  menu: MenuState | null;
  message: Msg | null;
  rxSetup: { lock: number; mode: number };
}
export interface P10T {
  kind: 'P10T';
  id: Id;
  label: string;
  band: string;
  power: boolean;
  powerLock: boolean;
  ch: [P10TChannel, P10TChannel];
  monitor: { ch: 0 | 1; level: number };
  irUntil: number;
}

/* ============================ P10R+ (bodypack in-ear) ============================ */
export interface Eq4 {
  on: boolean;
  low: number;
  lowMid: number;
  highMid: number;
  high: number;
}
export interface P10R {
  kind: 'P10R+';
  id: Id;
  label: string;
  power: boolean;
  volume: number; // 0..10 (posiciones de la perilla)
  freq: number;
  group: number;
  channel: number;
  name: string;
  squelch: number; // índice SQUELCH_OPTS
  rfPad: number; // dB 0..-?
  antenna: number;
  mode: 'STEREO' | 'MIXMODE';
  bal: number; // -10..+10
  vlim: number; // 0 = OFF, -3..-48
  eq: Eq4;
  eqPre: number;
  contrast: number;
  lockPanel: boolean;
  battery: number;
  battKind: 'SB900' | 'AA';
  autoOff: number;
  menu: MenuState | null;
  message: Msg | null;
  /** después de un scan muestra SYNC NOW... hasta este instante */
  syncNowUntil: number;
  scanUntil: number;
  scanMode: 'channel' | 'group' | null;
  lastScanGroup: number;
}

/* ============================ P9HW (bodypack in-ear cableado) ============================ */
export interface P9HW {
  kind: 'P9HW';
  id: Id;
  label: string;
  power: boolean;
  volume: number;
  mode: 'STEREO' | 'MIXMODE';
  bal: number;
  vlim: number; // 0 = OFF, -3..-21
  input: 'Line' | 'AUX';
  eq: Eq4;
  contrast: number;
  lockPanel: boolean;
  battery: number;
  battKind: 'SB900' | 'AA';
  autoOff: number;
  cable: boolean; // cable LEMO conectado al stage box
  menu: MenuState | null;
  message: Msg | null;
}

/* ============================ accesorios ============================ */
export interface UA874 {
  id: Id;
  label: string;
  gain: -6 | 0 | 6 | 12;
}

/* ============================ cableado ============================ */
export type PortKind = 'BNC' | 'XLR-OUT' | 'XLR-IN' | 'RJ45';
export interface Port {
  id: string; // "DEV:port"
  dev: Id;
  name: string;
  label: string;
  kind: PortKind;
}
export interface Cable {
  a: string;
  b: string;
}

/* ============================ escenario ============================ */
export interface Performer {
  id: Id;
  name: string;
  role: string;
  mic?: Id; // ULXD1/ULXD2
  iem?: Id; // P10R+ o P9HW
}
export interface Pos {
  x: number;
  y: number;
}

export interface TvStation {
  ch: number;
  lo: number;
  hi: number;
  dbm: number;
  on: boolean;
  name: string;
}

export interface LogEntry {
  t: number;
  text: string;
  level: 'info' | 'ok' | 'warn' | 'bad';
}

/* ============================ derivados (física) ============================ */
export type LedColor = 'off' | 'blue' | 'red' | 'green' | 'amber';
export interface RxChDerived {
  rfA: number;
  rfB: number;
  ledA: LedColor;
  ledB: LedColor;
  bars: number;
  overload: boolean;
  linked: boolean;
  interfered: boolean;
  tx: Id | null;
  audio: number;
  peak: number;
  encMismatch: boolean;
  problems: string[];
}
export interface IemTxDerived {
  radiating: boolean;
  antDbm: number;
  inLevel: number;
  clip: boolean;
  problems: string[];
}
export interface IemRxDerived {
  rssi: number;
  snr: number;
  squelched: boolean;
  rfLed: boolean;
  source: string | null;
  listen: number; // dB SPL estimado
  hiss: boolean;
  problems: string[];
}
export interface Derived {
  rx: Record<string, RxChDerived>; // "RX1:0"
  iemTx: Record<string, IemTxDerived>; // "IEM1:0"
  iemRx: Record<Id, IemRxDerived>;
  p9: Record<Id, { listen: number; clip: boolean; problems: string[] }>;
  ua: Record<Id, { powered: boolean; feeds: Id | null }>;
  comb: { rf: LedColor[]; dc: LedColor[] };
  online: Record<Id, boolean>;
}

export interface CalcOption {
  name: string;
  desc: string;
  plan: { key: string; freq: number }[];
  placed: number;
  total: number;
  /** separación mínima entre dos portadoras (MHz) */
  minSep: number;
  /** distancia mínima de un producto de IMD a una portadora (MHz) */
  imdMargin: number;
  /** peor nivel del scan sobre una portadora (dBm), si hay scan */
  worstScan: number | null;
  recommended: boolean;
}

/* ============================ mundo ============================ */
export interface World {
  now: number;
  rx: ULXD4Q[];
  utx: UlxdTx[];
  iem: P10T[];
  p10r: P10R[];
  p9: P9HW[];
  ua: UA874[];
  comb: { power: boolean };
  laptop: { power: boolean };
  cables: Cable[];
  performers: Performer[];
  pos: Record<Id, Pos>; // performers + antenas + rack
  env: {
    tv: TvStation[];
    ledWall: boolean;
    neighbor: boolean; // otro sistema inalámbrico en la zona (iglesia vecina, etc.)
    music: boolean;
    speaking: Record<Id, boolean>;
    voice: Record<Id, number>;
    timeScale: number;
  };
  /** equipo portátil "en tu mano" y frente a qué ventana IR está */
  held: Id | null;
  ir: { unit: Id; ch: number } | null;
  wwb: {
    tab: 'inventory' | 'coord' | 'monitor';
    scan: { at: number; data: number[]; from: string } | null;
    excludeTv: Record<number, boolean>;
    plan: { key: string; freq: number }[] | null;
    deployedAt: number;
    selected: string | null;
    /** hay frecuencias en el workspace de coordinación (= wsKeys.length > 0) */
    workspace: boolean;
    /** canales copiados del inventario al workspace */
    wsKeys: string[];
    /** frecuencias bloqueadas (no las mueve Calculate) */
    locks: Record<string, number>;
    /** perfil de compatibilidad de la coordinación */
    compat: 'Standard' | 'Robust' | 'More channels';
    /** usar los datos del scan en Analyze / Calculate */
    useScan: boolean;
    /** "Identify": hace titilar la pantalla del equipo */
    identify: { id: string; until: number } | null;
    /** situación de RF elegida para practicar el scan */
    scenario: 'normal' | 'tv' | 'led' | 'evento' | null;
    /** scan en curso (animado): pasada actual, posición del barrido, peak hold y pasada en vivo */
    scanning: { from: string; pass: number; pos: number; base: number[]; peak: number[]; live: number[]; sources: { f: number; dbm: number }[]; led: number } | null;
    /** firma de las frecuencias analizadas por última vez (Analyze) */
    analyzed: string | null;
    /** opciones que devolvió Calculate, para elegir una */
    options: CalcOption[] | null;
  };
  log: LogEntry[];
  events: Record<string, number>;
  d: Derived;
}
