import type { DX012, MonWorld } from './types';

interface OutputBank {
  id: string;
  label: string;
  labels: string[];
  network: 'DX' | 'Dante';
  offset: number;
  dx?: DX012;
}

// El número de salida en la red y la numeración local de XLR no siempre coinciden.
export function outputBanks(w: MonWorld): OutputBank[] {
  return [
    ...w.dx.map((dx) => ({
      id: dx.id,
      label: dx.label,
      labels: dx.labels,
      network: 'DX' as const,
      offset: dx.order === 1 ? 0 : 16,
      dx,
    })),
    ...(w.danteOutputs ?? []).map((dest) => ({ ...dest, network: 'Dante' as const })),
  ];
}
