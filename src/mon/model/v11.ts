import type { MonWorld, MonInputChannel } from './types';
import { inputDefaults, makeMonWorld } from './world';
import { computeMonDerived } from './physics';

export const drumBlue = '#193d89';
const blue = '#509bff',
  green = '#48d78b',
  keys = '#ffb84a',
  tracks = '#bc95ff',
  white = '#ffffff',
  shot = '#4ad8cd';

// El orden es el IP de la S5000. La tercera columna es el puerto de origen,
// independiente del número que el grabador antepone al nombre del WAV.
type Input = [
  name: string,
  strip: string,
  port: number,
  color: string,
  ownAux?: number,
  pan?: number,
  source?: MonInputChannel['source'],
];
const channels: Input[] = [
  ['KICK IN', 'KickIn', 1, drumBlue, 1],
  ['KICK OUT', 'KickOut', 2, drumBlue, 1],
  ['KICK SAMPLE', 'KickSm', 3, drumBlue, 1],
  ['KICK TRIGGER', 'KickTr', 4, drumBlue, 1],
  ['SNARE TOP', 'SnTop', 5, drumBlue, 1],
  ['SNARE BOTTOM', 'SnBot', 6, drumBlue, 1],
  ['SNARE SAMPLE', 'SnSmp', 7, drumBlue, 1],
  ['SNARE TRIGGER', 'SnTrig', 8, drumBlue, 1],
  ['TOM 1', 'Tom 1', 9, drumBlue, 1],
  ['TOM 1 TRIGGER', 'Tom1Tr', 10, drumBlue, 1],
  ['TOM 2', 'Tom 2', 11, drumBlue, 1],
  ['TOM 2 TRIGGER', 'Tom2Tr', 12, drumBlue, 1],
  ['TOM 3', 'Tom 3', 13, drumBlue, 1],
  ['TOM 3 TRIGGER', 'Tom3Tr', 14, drumBlue, 1],
  ['OH L', 'OH L', 15, drumBlue, 1, -100],
  ['OH R', 'OH R', 16, drumBlue, 1, 100],
  ['HATS', 'Hats', 17, drumBlue, 1],
  ['CLICK', 'Click', 18, drumBlue, 1],
  ['DRUM PAD L', 'Pad L', 19, drumBlue, 1, -100],
  ['DRUM PAD R', 'Pad R', 20, drumBlue, 1, 100],
  ['BASS CLEAN', 'BsCln', 21, green, 2],
  ['BASS PEDALS', 'BsPed', 22, green, 2],
  ['KEYS 1L', 'Key1 L', 33, keys, 3, -100],
  ['KEYS 1R', 'Key1 R', 34, keys, 3, 100],
  ['KEYS 2L', 'Key2 L', 35, keys, 4, -100],
  ['KEYS 2R', 'Key2 R', 36, keys, 4, 100],
  ['TRACKS-SYNTHS L', 'Syn L', 49, tracks, 0, -100],
  ['TRACKS-SYNTHS R', 'Syn R', 50, tracks, 0, 100],
  ['TRACKS-PERC L', 'Perc L', 51, tracks, 0, -100],
  ['TRACKS-PERC R', 'Perc R', 52, tracks, 0, 100],
  ['TRACKS-VOX L', 'TrVx L', 53, tracks, 0, -100],
  ['TRACKS-VOX R', 'TrVx R', 54, tracks, 0, 100],
  ['TRACKS-BASS', 'TrBass', 55, tracks],
  ['TRACKS CLICK', 'TrClick', 56, tracks],
  ['TRACKS CUE', 'TrCue', 57, tracks],
  ['EL. GTR 1A', 'Gt 1A', 23, green, 5],
  ['EL. GTR 1B', 'Gt 1B', 24, green, 5],
  ['EL. GTR 2A', 'Gt 2A', 37, green, 6],
  ['EL. GTR 2B', 'Gt 2B', 38, green, 6],
  ['AC. GTR', 'Ac Gtr', 39, green, 13],
  ['VOX 1', 'Vox 1', 59, blue, 7],
  ['VOX 2', 'Vox 2', 60, blue, 8],
  ['VOX 3', 'Vox 3', 61, blue, 9],
  ['VOX 4', 'Vox 4', 62, blue, 10],
  ['VOX 5', 'Vox 5', 63, blue, 11],
  ['ITEM', 'Item', 46, white, 14, 0, 'GIGAACE'],
  ['HS', 'HS', 64, white],
  ['MC 1', 'MC 1', 65, white],
  ['MC 2', 'MC 2', 66, white],
  ['MC 3', 'MC 3', 50, white, 0, 0, 'GIGAACE'],
  ['MC 4', 'MC 4', 51, white, 0, 0, 'GIGAACE'],
  ['SHOT L', 'Shot L', 31, shot, 0, -100],
  ['SHOT R', 'Shot R', 47, shot, 0, 100],
];

// Numeración de auxiliares en el orden de las salidas de monitores de la V11.
const outputs: [name: string, strip: string, device: string, outL: number, target: string][] = [
  ['Drums', 'Drums', 'DTA', 1, 'P9HW'],
  ['Bass', 'Bass', 'DTA', 3, 'P9HW'],
  ['Keys 1', 'Keys 1', 'DTC', 1, 'P9HW'],
  ['Keys 2', 'Keys 2', 'DTC', 3, 'P9HW'],
  ['El. Gtr 1', 'El Gt1', 'DX1', 1, 'PSM1000'],
  ['El. Gtr 2', 'El Gt2', 'DX1', 3, 'PSM1000'],
  ['Vox 1', 'Vox 1', 'DX1', 5, 'PSM1000'],
  ['Vox 2', 'Vox 2', 'DX1', 7, 'PSM1000'],
  ['Vox 3', 'Vox 3', 'DX1', 9, 'PSM1000'],
  ['Vox 4', 'Vox 4', 'DX1', 11, 'PSM1000'],
  ['Vox 5', 'Vox 5', 'DX2', 1, 'PSM1000'],
  ['Listen', 'Listen', 'DX2', 3, 'PSM1000'],
  ['Ac. Gtr', 'Ac Gtr', 'DX2', 5, 'PSM900'],
  ['Item', 'Item', 'DX2', 7, 'PSM900 / Sennheiser G3'],
];

export function makeChurchWorld(ready = true): MonWorld {
  const w = makeMonWorld({ ready });
  w.template = 'v11';
  w.patch = {};
  for (const dx of w.dx) {
    dx.labels.fill('Libre');
    dx.assignedOutputs = 0;
  }
  w.danteOutputs = [
    { id: 'DTA', label: 'DT168 A', offset: 0, labels: [] },
    { id: 'DTC', label: 'DT168 C', offset: 16, labels: [] },
  ];
  const devices = [...w.dx, ...w.danteOutputs];
  w.mixes = outputs.map(([name, shortName, device, outL, target], i) => {
    const id = 'MIX' + (i + 1);
    const dest = devices.find((d) => d.id === device)!;
    if ('assignedOutputs' in dest) dest.assignedOutputs = outL + 1;
    ['L', 'R'].forEach((side, index) => {
      w.patch[device + ':out' + (outL + index)] = id + ':' + side;
      dest.labels[outL + index - 1] = shortName + ' ' + side;
    });
    return {
      id,
      num: i + 1,
      name,
      shortName,
      target: target + ' · ' + name,
      color: blue,
      stereo: true,
      master: 75,
      mute: false,
      pafl: false,
      left: 0,
      right: 0,
      meter: 0,
    };
  });
  w.inputs = channels.map(([name, shortName, sourceCh, color, ownAux, pan = 0, source = 'DANTE'], i) => {
    const num = i + 1;
    const ch: MonInputChannel = {
      ...inputDefaults(),
      id: 'IN' + num,
      num,
      name,
      shortName,
      source,
      sourceCh,
      color,
      pan,
      gain: 28,
      pad: false,
      phantom: false,
      hpfOn: num >= 41 && num <= 51,
      hpfFreq: 90,
      mute: name.endsWith('TRIGGER'),
    };
    for (const m of w.mixes) {
      ch.sends[m.id] = m.num === ownAux ? (ownAux === 1 ? 54 : 68) : 43;
      ch.sendMute[m.id] = false;
    }
    return ch;
  });
  const group = (num: number, name: string, from: number, to: number, extra: string[] = []) => ({
    id: 'DCA' + num,
    name,
    members: [...w.inputs.slice(from - 1, to).map((ch) => ch.id), ...extra],
    fader: 75,
    mute: false,
  });
  w.dcas = [
    group(1, 'Voces', 41, 45),
    group(
      2,
      'Banda',
      21,
      26,
      w.inputs.slice(35, 40).map((ch) => ch.id),
    ),
    group(3, 'Bat', 1, 20),
    group(4, 'Tracks', 27, 35),
  ];
  w.d = computeMonDerived(w);
  return w;
}
