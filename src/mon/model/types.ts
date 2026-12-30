export type Id = string;

export type DLiveRole = 'MON' | 'FOH';
export type AesSampleRate = 44.1 | 48 | 88.2 | 96;
export type DxMode = 'CASCADE' | 'REDUNDANT';
export type OutGroupMode = 'ANALOG' | 'AES3';
export type MonTab = 'surface' | 'rack' | 'patch';
export type MonCableKind = 'GIGAACE' | 'DX' | 'DANTE' | 'NET' | 'BNC' | 'XLR';

export interface MonInputChannel {
  id: Id;
  num: number;
  shortName?: string;
  name: string;
  color: string;
  source: 'GIGAACE' | 'DANTE' | 'LOCAL';
  sourceCh: number;
  gain: number; // dB (-10..+60)
  pad: boolean;
  phantom: boolean;
  hpfOn: boolean;
  hpfFreq: number; // 20..400 Hz
  lpfOn: boolean;
  lpfFreq: number;
  eqFreq: number[];
  eqWidth: number[]; // octavas
  gateDepth: number;
  compRatio: number;
  compMakeup: number;
  eqOn: boolean;
  eqLow: number; // -15..+15 dB
  eqMid: number;
  eqHiMid: number;
  gateOn: boolean;
  gateThresh: number;
  eqHigh: number;
  compOn: boolean;
  compThresh: number; // -40..0 dB
  fader: number; // 0..100 (75 = 0 dB aprox.)
  pan: number; // -100..+100
  mute: boolean;
  pafl: boolean;
  /** envíos hacia cada mezcla de monitor (mixId -> 0..100) */
  sends: Record<Id, number>;
  /** si el envío a una mezcla está muted */
  post: Record<Id, boolean>;
  sendPan: Record<Id, number>;
  sendMute: Record<Id, boolean>;
  /** nivel de entrada simulado (0..1) */
  meter: number;
  gateReduction: number;
  gr: number; // gain reduction (0..1)
}

export interface MonMixBus {
  shortName?: string;
  id: Id;
  num: number;
  name: string;
  color: string;
  stereo: boolean;
  master: number; // 0..100
  mute: boolean;
  pafl: boolean;
  left: number;
  right: number;
  target: string; // ej. "IEM 1 (Líder)"
  meter: number;
}

export interface DX012 {
  id: Id;
  label: string;
  order: 1 | 2;
  power: boolean;
  mode: DxMode;
  out5_8: OutGroupMode;
  out9_12: OutGroupMode;
  aesRate: AesSampleRate;
  /** nombres de destino sugeridos para outputs 1..12 */
  labels: string[];
  assignedOutputs: number;
}

export interface DanteCard {
  slot: 1 | 2 | 3;
  model: 'M-DL-DANT128';
  netBridge: boolean;
  sampleRate: 48 | 96;
  clockLeader: boolean;
}

export interface GaceCard {
  slot: 1 | 2 | 3;
  model: 'M-DL-GACE';
  netBridge: boolean;
}

export interface S5000Surface {
  powerA: boolean;
  powerB: boolean;
  /** capa independiente por cada uno de los 3 bancos físicos del S5000 (12 + 8 + 8) */
  bankLayers: ['A' | 'B' | 'C' | 'D' | 'E' | 'F', 'A' | 'B' | 'C' | 'D' | 'E' | 'F', 'A' | 'B' | 'C' | 'D' | 'E' | 'F'];
  /** qué controla el encoder rotativo superior de cada fader strip */
  rotaryMode: 'GAIN' | 'PAN' | 'HPF' | 'SEND';
  /** bloque de procesamiento enfocado en la pantalla Harmony UI izquierda */
  procBlock: 'BANK' | 'OVERVIEW' | 'PRE' | 'HPF' | 'GATE' | 'PEQ' | 'COMP';
  selectedCh: Id | null;
  selectedMix: Id;
  mixSelected: boolean;
  dcaSelected: Id | null;
  /** Un MIX muestra sus entradas. Un IN muestra sus envíos a los auxiliares. */
  mixModeId: Id | null;
  rightScreen: 'system' | 'meters' | 'io' | 'routing' | 'scenes';
}

export interface DM0MixRack {
  readyAt: number;
  phonesLevel: number;
  phonesConnected: boolean;
  powerA: boolean;
  powerB: boolean;
  clockSource: 'INTERNAL' | 'WORDCLOCK' | 'DANTE' | 'GIGAACE';
  dante: DanteCard;
  gace: GaceCard;
}

export interface MonCable {
  a: string;
  b: string;
}

export interface MonPort {
  id: string;
  dev: string;
  name: string;
  label: string;
  kind: MonCableKind;
}

/** asignación de patch de salida: key = "DX1:out1" -> value = "MIX1:L" | "MIX1:R" | "" */
export type OutputPatch = Record<string, string>;

export interface MonLogEntry {
  t: number;
  text: string;
  level: 'info' | 'ok' | 'warn' | 'bad';
}

export interface DxDerived {
  linkA: boolean;
  linkB: boolean;
  powered: boolean;
  linked: boolean;
  upstreamOk: boolean;
  modeError: boolean;
  aesWarning: boolean;
  reason: string;
}

export interface MonDerived {
  ready: boolean;
  clockLocked: boolean;
  rackControl: boolean;
  fohControl: boolean;
  surfaceLinkA: boolean;
  surfaceLinkB: boolean;
  surfaceStatus: 'redundant' | 'single' | 'down';
  dx: Record<Id, DxDerived>;
  dantePrimary: boolean;
  danteSecondary: boolean;
  danteControl: boolean;
  gacePortA: boolean;
  gacePortB: boolean;
  gaceOnline: boolean;
  outSignal: Record<string, { bus: string; active: boolean; level: number; mode: OutGroupMode; issue?: string }>;
  problems: { who: string; text: string; severity: 'bad' | 'warn' }[];
}

export interface DcaGroup {
  id: Id;
  name: string;
  members: Id[];
  fader: number;
  mute: boolean;
}

export interface MonWorld {
  template?: 'v11';
  now: number;
  role: DLiveRole;
  surface: S5000Surface;
  dm0: DM0MixRack;
  dx: DX012[];
  danteOutputs?: { id: string; label: string; offset: number; labels: string[] }[];
  inputs: MonInputChannel[];
  mixes: MonMixBus[];
  dcas: DcaGroup[];
  scene: Pick<MonWorld, 'dcas' | 'inputs' | 'mixes' | 'patch'> | null;
  patch: OutputPatch;
  cables: MonCable[];
  env: {
    bandPlaying: boolean;
    wordClockRate: 48 | 96;
  };
  log: MonLogEntry[];
  events: Record<string, number>;
  d: MonDerived;
}
