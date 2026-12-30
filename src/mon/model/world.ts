import { computeMonDerived } from './physics';
import { defaultMonCables } from './cabling';
import type { DLiveRole, DX012, MonDerived, MonInputChannel, MonMixBus, MonWorld, OutputPatch } from './types';

const EMPTY_DERIVED: MonDerived = {
  ready: false,
  clockLocked: false,
  rackControl: false,
  fohControl: false,
  surfaceLinkA: false,
  surfaceLinkB: false,
  surfaceStatus: 'down',
  dx: {},
  dantePrimary: false,
  danteSecondary: false,
  danteControl: false,
  gacePortA: false,
  gacePortB: false,
  gaceOnline: false,
  outSignal: {},
  problems: [],
};

function makeMixes(): MonMixBus[] {
  const defs: [string, string, string, string, boolean][] = [
    ['MIX1', 'IEM Líder', '#4da3ff', 'P10T 1A · Líder', true],
    ['MIX2', 'IEM Voz 2', '#38bdf8', 'P10T 1B · Voz 2', true],
    ['MIX3', 'IEM Bajo', '#a78bfa', 'P10T 2A · Bajo', true],
    ['MIX4', 'IEM Guit', '#f472b6', 'P10T 2B · Guitarra', true],
    ['MIX5', 'P9HW Voz 3', '#34d399', 'P9HW-1 · Voz 3', true],
    ['MIX6', 'P9HW Voz 4', '#2dd4bf', 'P9HW-2 · Voz 4', true],
    ['MIX7', 'P9HW Bat', '#fbbf24', 'P9HW-3 · Batería', true],
    ['MIX8', 'P9HW Tecl', '#fb923c', 'P9HW-4 · Teclado', true],
  ];
  return defs.map(([id, name, color, target, stereo], i) => ({
    id,
    num: i + 1,
    name,
    color,
    stereo,
    master: 75,
    mute: false,
    pafl: false,
    target,
    left: 0,
    right: 0,
    meter: 0,
  }));
}

function makeInputs(mixes: MonMixBus[]): MonInputChannel[] {
  const defs: [string, string, MonInputChannel['source'], number, number][] = [
    ['VOX 1', '#4da3ff', 'GIGAACE', 1, 74],
    ['VOX 2', '#4da3ff', 'GIGAACE', 2, 68],
    ['VOX 3', '#4da3ff', 'GIGAACE', 3, 66],
    ['VOX 4', '#4da3ff', 'GIGAACE', 4, 65],
    ['VOX 5', '#4da3ff', 'GIGAACE', 5, 62],
    ['HS Pastor', '#60a5fa', 'GIGAACE', 6, 72],
    ['MC 1', '#93c5fd', 'GIGAACE', 7, 55],
    ['MC 2', '#93c5fd', 'GIGAACE', 8, 55],
    ['Bajo DI', '#a78bfa', 'DANTE', 1, 70],
    ['Guit L', '#f472b6', 'DANTE', 2, 66],
    ['Tecl L', '#fb923c', 'DANTE', 3, 64],
    ['Tecl R', '#fb923c', 'DANTE', 4, 64],
    ['Bombo', '#fbbf24', 'DANTE', 5, 76],
    ['Caja', '#fbbf24', 'DANTE', 6, 72],
    ['Click/Seq', '#34d399', 'DANTE', 7, 58],
    ['Talkback', '#f87171', 'LOCAL', 1, 50],
  ];
  return defs.map(([name, color, source, sourceCh, fader], idx) => {
    const sends: Record<string, number> = {};
    const sendMute: Record<string, boolean> = {};
    mixes.forEach((m, mi) => {
      // base musical realista para que los envíos no estén todos iguales ni en cero
      const isSelf =
        (idx === 0 && mi === 0) ||
        (idx === 1 && mi === 1) ||
        (idx === 8 && mi === 2) ||
        (idx === 9 && mi === 3) ||
        (idx === 2 && mi === 4) ||
        (idx === 3 && mi === 5) ||
        (idx === 12 && mi === 6) ||
        (idx === 10 && mi === 7);
      sends[m.id] = isSelf ? 78 : idx === 14 ? 62 : idx < 2 ? 52 : 34;
      sendMute[m.id] = idx === 15; // Talkback muteado por defecto
    });
    return {
      ...inputDefaults(),
      compOn: idx < 6 || idx === 12,
      mute: idx === 15,
      fader,
      sends,
      sendMute,
      id: `IN${idx + 1}`,
      num: idx + 1,
      name,
      color,
      source,
      sourceCh,
      gain: idx < 8 ? 28 : idx < 14 ? 22 : 18,
      pad: idx === 12 || idx === 13,
      phantom: idx === 8,
      hpfOn: idx < 8 || idx === 13,
      hpfFreq: idx < 8 ? 110 : 80,
    };
  });
}

export function inputDefaults() {
  return {
    lpfOn: false,
    lpfFreq: 16000,
    eqFreq: [100, 450, 2400, 9000],
    eqWidth: [1.5, 1.5, 1.5, 1.5],
    gateDepth: 60,
    compRatio: 4,
    compMakeup: 0,
    eqOn: true,
    eqLow: 0,
    eqMid: 0,
    eqHiMid: 0,
    gateOn: false,
    gateThresh: -40,
    eqHigh: 0,
    compOn: false,
    compThresh: -18,
    fader: 55,
    pan: 0,
    mute: false,
    pafl: false,
    sends: {},
    sendMute: {},
    post: {},
    sendPan: {},
    meter: 0,
    gateReduction: 0,
    gr: 0,
  };
}

function defaultPatch(dxCount: 1 | 2): OutputPatch {
  const p: OutputPatch = {};
  // DX1 salidas 1..12 = MIX 1..6 (L/R)
  for (let i = 0; i < 6; i++) {
    p[`DX1:out${i * 2 + 1}`] = `MIX${i + 1}:L`;
    p[`DX1:out${i * 2 + 2}`] = `MIX${i + 1}:R`;
  }
  if (dxCount === 2) {
    // DX2 salidas 1..4 = MIX 7..8 (L/R), 5..12 disponibles
    p['DX2:out1'] = 'MIX7:L';
    p['DX2:out2'] = 'MIX7:R';
    p['DX2:out3'] = 'MIX8:L';
    p['DX2:out4'] = 'MIX8:R';
  }
  return p;
}

function makeDx(order: 1 | 2): DX012 {
  const labels =
    order === 1
      ? [
          'IEM1 L',
          'IEM1 R',
          'IEM2 L',
          'IEM2 R',
          'IEM3 L',
          'IEM3 R',
          'IEM4 L',
          'IEM4 R',
          'P9HW1 L',
          'P9HW1 R',
          'P9HW2 L',
          'P9HW2 R',
        ]
      : [
          'P9HW3 L',
          'P9HW3 R',
          'P9HW4 L',
          'P9HW4 R',
          'Wedge 1',
          'Wedge 2',
          'Side L',
          'Side R',
          'Spare 1',
          'Spare 2',
          'Spare 3',
          'Spare 4',
        ];
  return {
    id: `DX${order}`,
    label: order === 1 ? 'DX012 #1' : 'DX012 #2',
    order,
    power: true,
    mode: 'CASCADE',
    out5_8: 'ANALOG',
    out9_12: 'ANALOG',
    aesRate: 96,
    labels,
    assignedOutputs: order === 1 ? 12 : 4,
  };
}

/** Fábrica reutilizable para Monitores (2× DX012 en cascada) y futuro FOH (1× DX012) */
export function makeMonWorld(opts?: { role?: DLiveRole; dxCount?: 1 | 2; ready?: boolean }): MonWorld {
  const role = opts?.role ?? 'MON';
  const dxCount = opts?.dxCount ?? (role === 'MON' ? 2 : 1);
  const ready = opts?.ready ?? true;
  const mixes = makeMixes();
  const dx = Array.from({ length: dxCount }, (_, i) => ({
    ...makeDx((i + 1) as 1 | 2),
    power: ready,
  }));

  const world: MonWorld = {
    now: 0,
    role,
    surface: {
      powerA: ready,
      powerB: ready,
      bankLayers: ['A', 'A', 'A'],
      rotaryMode: 'GAIN',
      procBlock: 'OVERVIEW',
      selectedCh: 'IN1',
      selectedMix: 'MIX1',
      mixModeId: null,
      mixSelected: false,
      dcaSelected: null,
      rightScreen: 'system',
    },
    dm0: {
      readyAt: 0,
      phonesLevel: 0,
      phonesConnected: false,
      powerA: ready,
      powerB: ready,
      clockSource: 'INTERNAL',
      dante: {
        slot: 1,
        model: 'M-DL-DANT128',
        netBridge: true,
        sampleRate: 96,
        clockLeader: true,
      },
      gace: {
        slot: 2,
        model: 'M-DL-GACE',
        netBridge: true,
      },
    },
    dx,
    inputs: makeInputs(mixes),
    mixes,
    dcas: [
      { id: 'DCA1', name: 'Voces', members: ['IN1', 'IN2', 'IN3', 'IN4', 'IN5'], fader: 75, mute: false },
      { id: 'DCA2', name: 'Banda', members: ['IN9', 'IN10', 'IN11', 'IN12'], fader: 75, mute: false },
      { id: 'DCA3', name: 'Bat', members: ['IN13', 'IN14'], fader: 75, mute: false },
      { id: 'DCA4', name: 'Click', members: ['IN15'], fader: 75, mute: false },
    ],
    scene: null,
    patch: defaultPatch(dxCount),
    cables: ready ? defaultMonCables(dxCount) : [],
    env: {
      bandPlaying: ready,
      wordClockRate: 96,
    },
    log: [
      {
        t: 0,
        text: ready
          ? 'Sistema dLive S5000 + DM0 (Dante 128×128 + gigaACE) + 2× DX012 en cascada listo.'
          : 'Rack de monitores apagado y sin cablear: empezá conectando S5000 ↔ DM0 por gigaACE.',
        level: ready ? 'ok' : 'info',
      },
    ],
    events: {},
    d: EMPTY_DERIVED,
  };
  return { ...world, d: computeMonDerived(world) };
}

export const makeReadyMonWorld = () => makeMonWorld({ role: 'MON', dxCount: 2, ready: true });
export const makeBlankMonWorld = () => makeMonWorld({ role: 'MON', dxCount: 2, ready: false });
