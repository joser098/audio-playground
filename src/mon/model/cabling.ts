import type { MonCable, MonCableKind, MonPort, MonWorld } from './types';

const P = (dev: string, name: string, label: string, kind: MonCableKind): MonPort => ({
  id: `${dev}:${name}`,
  dev,
  name,
  label,
  kind,
});

export function monPortsOf(w: MonWorld): MonPort[] {
  const out: MonPort[] = [
    // S5000 Surface
    P('S5000', 'gaceA', 'gigaACE A', 'GIGAACE'),
    P('S5000', 'gaceB', 'gigaACE B', 'GIGAACE'),
    P('S5000', 'net', 'Network', 'NET'),
    P('S5000', 'wcIn', 'WC In', 'BNC'),

    // DM0 MixRack
    P('DM0', 'gaceA', 'gigaACE A (Surf)', 'GIGAACE'),
    P('DM0', 'gaceB', 'gigaACE B (Surf)', 'GIGAACE'),
    P('DM0', 'dx1', 'DX 1', 'DX'),
    P('DM0', 'dx2', 'DX 2', 'DX'),
    P('DM0', 'dx3', 'DX 3', 'DX'),
    P('DM0', 'dx4', 'DX 4', 'DX'),
    P('DM0', 'me', 'ME Port', 'NET'),
    P('DM0', 'net1', 'Net 1', 'NET'),
    P('DM0', 'net2', 'Net 2', 'NET'),
    P('DM0', 'wcOut', 'WC Out', 'BNC'),
    P('DM0', 'wcIn', 'WC In', 'BNC'),

    // Port 1: M-DL-DANT128
    P('DANTE', 'pri', 'Primary', 'DANTE'),
    P('DANTE', 'sec', 'Secondary', 'DANTE'),
    P('DANTE', 'ctrl', 'Control Net', 'NET'),

    // Port 2: M-DL-GACE (Split digital)
    P('GACE', 'a', 'Port A (Split)', 'GIGAACE'),
    P('GACE', 'b', 'Port B (Red.)', 'GIGAACE'),

    // Externos de referencia en rack
    P('FOH', 'gaceA', 'FOH gigaACE A', 'GIGAACE'),
    P('FOH', 'gaceB', 'FOH gigaACE B', 'GIGAACE'),
    P('DSWITCH', 'p1', 'Dante Pri', 'DANTE'),
    P('DSWITCH', 'p2', 'Dante Sec', 'DANTE'),
    P('LAPTOP', 'ctrl', 'Dante Ctrl', 'NET'),
    P('NETSW', 'p1', 'Control SW 1', 'NET'),
    P('NETSW', 'p2', 'Control SW 2', 'NET'),
    P('NETSW', 'p3', 'Control SW 3', 'NET'),
    P('CLOCK', 'wcOut', 'Word Clock Out', 'BNC'),
  ];

  // Expansores DX012 (1 para FOH, 2 en cascada para MON)
  for (const dx of w.dx) {
    out.push(P(dx.id, 'dxA', 'DX A (In)', 'DX'));
    out.push(P(dx.id, 'dxB', 'DX B (Casc/Red)', 'DX'));
  }

  return out;
}

export function canConnectMon(a: MonPort, b: MonPort): string | null {
  if (a.dev === b.dev) return 'No se conecta un equipo consigo mismo.';
  if (a.kind === 'BNC' && b.kind === 'BNC' && a.name === b.name) return 'Word Clock necesita un OUT y un IN.';
  if (a.id === 'DM0:me' || b.id === 'DM0:me')
    return 'El puerto ME necesita un mezclador personal compatible. Usá Network para el control.';
  if (a.kind !== b.kind) {
    const names: Record<MonCableKind, string> = {
      GIGAACE: 'gigaACE (EtherCon)',
      DX: 'DX Link (EtherCon)',
      DANTE: 'Dante (EtherCon)',
      NET: 'Red de control (RJ45)',
      BNC: 'Wordclock (BNC)',
      XLR: 'Audio XLR / AES3',
    };
    return `Protocolo incompatible: ${names[a.kind]} con ${names[b.kind]}.`;
  }
  return null;
}

export const monPeer = (w: MonWorld, port: string): string | null => {
  const c = w.cables.find((k) => k.a === port || k.b === port);
  return c ? (c.a === port ? c.b : c.a) : null;
};

export const isMonUsed = (w: MonWorld, port: string) => w.cables.some((c) => c.a === port || c.b === port);

export function defaultMonCables(dxCount: 1 | 2): MonCable[] {
  const c: MonCable[] = [
    // Enlace redundante S5000 <-> DM0 (gigaACE A y B)
    { a: 'S5000:gaceA', b: 'DM0:gaceA' },
    { a: 'S5000:gaceB', b: 'DM0:gaceB' },

    // Placa Dante 128x128 en Port 1
    { a: 'DANTE:pri', b: 'DSWITCH:p1' },
    { a: 'DANTE:sec', b: 'DSWITCH:p2' },
    { a: 'DANTE:ctrl', b: 'LAPTOP:ctrl' },

    // Placa gigaACE en Port 2 (split digital con FOH)
    { a: 'GACE:a', b: 'FOH:gaceA' },
    { a: 'GACE:b', b: 'FOH:gaceB' },

    // Red de control
    { a: 'DM0:net1', b: 'NETSW:p1' },
    { a: 'S5000:net', b: 'NETSW:p2' },

    // DX Link: DM0 -> DX1
    { a: 'DM0:dx1', b: 'DX1:dxA' },
  ];

  if (dxCount === 2) {
    // Cascada real DX012 #1 DX-B -> DX012 #2 DX-A
    c.push({ a: 'DX1:dxB', b: 'DX2:dxA' });
  }
  return c;
}
