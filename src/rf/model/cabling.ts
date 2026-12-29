/** Conectores traseros de cada equipo y reglas de conexión */
import type { Cable, Port, PortKind, World } from './types';

const P = (dev: string, name: string, label: string, kind: PortKind): Port => ({ id: `${dev}:${name}`, dev, name, label, kind });

export function portsOf(w: World): Port[] {
  const out: Port[] = [];
  for (const r of w.rx) {
    out.push(P(r.id, 'antA', 'A · RF in', 'BNC'), P(r.id, 'antB', 'B · RF in', 'BNC'));
    out.push(P(r.id, 'cascA', 'A · cascade', 'BNC'), P(r.id, 'cascB', 'B · cascade', 'BNC'));
    for (let i = 0; i < 4; i++) out.push(P(r.id, `xlr${i}`, `output ${i + 1}`, 'XLR-OUT'));
    out.push(P(r.id, 'net', 'Primary', 'RJ45'), P(r.id, 'net2', 'Secondary', 'RJ45'));
  }
  for (const t of w.iem) {
    out.push(P(t.id, 'rf0', 'antenna 1 out', 'BNC'), P(t.id, 'rf1', 'antenna 2 out', 'BNC'));
    out.push(P(t.id, 'in0', 'L/CH1 input', 'XLR-IN'), P(t.id, 'in0R', 'R/CH2 input', 'XLR-IN'));
    out.push(P(t.id, 'in1', 'L/CH1 input', 'XLR-IN'), P(t.id, 'in1R', 'R/CH2 input', 'XLR-IN'));
    out.push(P(t.id, 'net', 'network', 'RJ45'), P(t.id, 'net2', 'network', 'RJ45'));
  }
  for (let i = 0; i < 8; i++) out.push(P('COMB', `in${i}`, `RF INPUT ${i + 1}`, 'BNC'));
  out.push(P('COMB', 'main', 'main out (frente)', 'BNC'));
  for (const a of w.ua) out.push(P(a.id, 'out', 'RF OUT', 'BNC'));
  out.push(P('PA805', 'in', 'BNC', 'BNC'));
  for (let i = 0; i < 12; i++) out.push(P('CONSOLE', `in${i}`, `IN ${i + 1}`, 'XLR-IN'));
  for (let i = 0; i < 8; i++) out.push(P('CONSOLE', `aux${i}`, `AUX ${i + 1}`, 'XLR-OUT'));
  for (let i = 0; i < 8; i++) out.push(P('SWITCH', `p${i}`, `${i + 1}`, 'RJ45'));
  out.push(P('LAPTOP', 'net', 'LAN', 'RJ45'));
  return out;
}

export function canConnect(a: Port, b: Port): string | null {
  if (a.dev === b.dev && a.dev !== 'SWITCH') return 'No se conecta un equipo consigo mismo.';
  if (a.kind === 'BNC' && b.kind === 'BNC') return null;
  if (a.kind === 'RJ45' && b.kind === 'RJ45') return null;
  if ((a.kind === 'XLR-OUT' && b.kind === 'XLR-IN') || (a.kind === 'XLR-IN' && b.kind === 'XLR-OUT')) return null;
  if (a.kind.startsWith('XLR') && b.kind.startsWith('XLR')) return 'Una salida XLR va a una entrada XLR (salida → entrada).';
  return `No son compatibles: ${a.kind} con ${b.kind}.`;
}

export const peer = (w: World, port: string): string | null => {
  const c = w.cables.find((k) => k.a === port || k.b === port);
  return c ? (c.a === port ? c.b : c.a) : null;
};

export const isUsed = (w: World, port: string) => w.cables.some((c) => c.a === port || c.b === port);

/** cableado "de manual" del sistema completo */
export function defaultCables(): Cable[] {
  const c: Cable[] = [
    // antenas activas de micrófonos → RX1, y cascada RX1 → RX2
    { a: 'UA874-A:out', b: 'RX1:antA' },
    { a: 'UA874-B:out', b: 'RX1:antB' },
    { a: 'RX1:cascA', b: 'RX2:antA' },
    { a: 'RX1:cascB', b: 'RX2:antB' },
    // in-ears → combinador → antena pasiva
    { a: 'IEM1:rf0', b: 'COMB:in0' },
    { a: 'IEM1:rf1', b: 'COMB:in1' },
    { a: 'IEM2:rf0', b: 'COMB:in2' },
    { a: 'IEM2:rf1', b: 'COMB:in3' },
    { a: 'IEM3:rf0', b: 'COMB:in4' },
    { a: 'IEM3:rf1', b: 'COMB:in5' },
    { a: 'IEM4:rf0', b: 'COMB:in6' },
    { a: 'IEM4:rf1', b: 'COMB:in7' },
    { a: 'COMB:main', b: 'PA805:in' },
    // auxiliares de la consola → entradas de los P10T (mezclas mono)
    { a: 'CONSOLE:aux0', b: 'IEM1:in0' },
    { a: 'CONSOLE:aux1', b: 'IEM1:in1' },
    { a: 'CONSOLE:aux2', b: 'IEM2:in0' },
    { a: 'CONSOLE:aux3', b: 'IEM2:in1' },
    { a: 'CONSOLE:aux4', b: 'IEM3:in0' },
    { a: 'CONSOLE:aux5', b: 'IEM3:in1' },
    { a: 'CONSOLE:aux6', b: 'IEM4:in0' },
    { a: 'CONSOLE:aux7', b: 'IEM4:in1' },
    // red para Wireless Workbench
    { a: 'RX1:net', b: 'SWITCH:p0' },
    { a: 'RX2:net', b: 'SWITCH:p1' },
    { a: 'IEM1:net', b: 'SWITCH:p2' },
    { a: 'IEM2:net', b: 'SWITCH:p3' },
    { a: 'IEM3:net', b: 'SWITCH:p4' },
    { a: 'IEM4:net', b: 'SWITCH:p5' },
    { a: 'LAPTOP:net', b: 'SWITCH:p7' },
  ];
  for (let i = 0; i < 4; i++) {
    c.push({ a: `RX1:xlr${i}`, b: `CONSOLE:in${i}` });
    c.push({ a: `RX2:xlr${i}`, b: `CONSOLE:in${i + 4}` });
  }
  return c;
}
