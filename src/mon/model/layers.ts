import type { MonWorld } from './types';

export const layers = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
// Las capas comparten canales por ID, también cuando hay un Mix activo.
const range = (prefix: string, first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => prefix + (first + i));
const inputs = (first: number, last: number) => range('IN', first, last);
const aux = (first: number, last: number) => range('MIX', first, last);
export const churchLayers: [string, string[]][][] = [
  [
    ['Kick · Snare · Tom 1/2', inputs(1, 12)],
    ['Tom 3 · OH · Hats · Pad', inputs(13, 20)],
    ['Bajo · Keys · Guitarras', [...inputs(21, 26), ...inputs(36, 40)]],
    ['Tracks', inputs(27, 35)],
    ['Vox · Item · HS · MC', inputs(41, 51)],
    ['Toms · OH · Shot', [...inputs(9, 17), 'IN52', 'IN53']],
  ],
  [
    ['Aux 1–8', aux(1, 8)],
    ['Aux 9–14', aux(9, 14)],
    ['Vox · HS · Shot', [...inputs(41, 45), 'IN47', 'IN52', 'IN53']],
    ['Bajo · Guitarras', [...inputs(21, 22), ...inputs(36, 40)]],
    ['Keys · Click · Cue', [...inputs(23, 26), 'IN18', 'IN34', 'IN35']],
    ['DCA', range('DCA', 1, 4)],
  ],
  [
    ['Vox · HS · Shot', [...inputs(41, 45), 'IN47', 'IN52', 'IN53']],
    ['Item · HS · MC · Shot', inputs(46, 53)],
    ['DCA · Click · Cue · Listen', [...range('DCA', 1, 4), 'IN18', 'IN34', 'IN35', 'MIX12']],
    ['Guitarras · Bajo', [...inputs(36, 40), 'IN21', 'IN22']],
    ['Aux 1–8', aux(1, 8)],
    ['Aux 9–14', aux(9, 14)],
  ],
];

export function locateInput(id: string) {
  for (const bank of [2, 0] as const) {
    const index = churchLayers[bank].findIndex(([, ids]) => ids.includes(id));
    if (index !== -1) return { bank, layer: layers[index] };
  }
}

export function quickMixes(w: MonWorld) {
  const offset = w.template === 'v11' && w.surface.bankLayers[1] === 'B' ? 8 : 0;
  return w.mixes.slice(offset, offset + 8);
}
