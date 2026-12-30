import { outputBanks } from './outputs';
import { monPeer } from './cabling';
import type { DX012, MonDerived, MonWorld, OutGroupMode } from './types';

function outModeOf(dx: DX012, outNum: number): OutGroupMode {
  if (outNum >= 5 && outNum <= 8) return dx.out5_8;
  if (outNum >= 9 && outNum <= 12) return dx.out9_12;
  return 'ANALOG';
}

// Red didáctica de control. Cada switch une sus bocas sin transportar las mezclas.
function controlPaths(w: MonWorld, surfaceLinked: boolean) {
  const graph = new Map<string, Set<string>>();
  function connect(a: string, b: string) {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      if (!graph.has(from)) graph.set(from, new Set());
      graph.get(from)!.add(to);
    }
  }
  const nodes: Record<string, string> = {
    'LAPTOP:ctrl': 'laptop',
    'DANTE:ctrl': 'dante',
    'DM0:net1': 'rack',
    'DM0:net2': 'rack',
    'S5000:net': 'surface',
    'NETSW:p1': 'switch',
    'NETSW:p2': 'switch',
    'NETSW:p3': 'switch',
  };
  for (const { a, b } of w.cables) if (nodes[a] && nodes[b]) connect(nodes[a], nodes[b]);
  if (surfaceLinked) connect('rack', 'surface');
  if (w.dm0.dante.netBridge) connect('rack', 'dante');
  const reached = new Set(['laptop']);
  for (const node of reached) for (const peer of graph.get(node) ?? []) reached.add(peer);
  return reached;
}
export function computeMonDerived(w: MonWorld): MonDerived {
  const problems: MonDerived['problems'] = [];
  const dm0On = w.dm0.powerA || w.dm0.powerB;
  const ready = dm0On && w.now >= w.dm0.readyAt;
  const surfOn = w.surface.powerA || w.surface.powerB;

  if (!dm0On) problems.push({ who: 'DM0', text: 'MixRack apagado (sin energía en PSU A ni B).', severity: 'bad' });
  else if (!w.dm0.powerA || !w.dm0.powerB)
    problems.push({
      who: 'DM0',
      text: `Falta redundancia de energía (PSU ${!w.dm0.powerA ? 'A' : 'B'} apagada).`,
      severity: 'warn',
    });

  if (!surfOn) problems.push({ who: 'S5000', text: 'Superficie apagada (PSU A y B en off).', severity: 'bad' });
  else if (!w.surface.powerA || !w.surface.powerB)
    problems.push({
      who: 'S5000',
      text: `Superficie sin redundancia eléctrica (PSU ${!w.surface.powerA ? 'A' : 'B'} off).`,
      severity: 'warn',
    });

  if (dm0On && !ready)
    problems.push({ who: 'DM0', text: 'Iniciando el motor de mezcla. Esperá a que se encienda Ready.', severity: 'warn' });

  // Link S5000 <-> DM0 (gigaACE)
  const linkA = dm0On && surfOn && monPeer(w, 'S5000:gaceA') === 'DM0:gaceA';
  const linkB = dm0On && surfOn && monPeer(w, 'S5000:gaceB') === 'DM0:gaceB';
  const surfaceStatus: MonDerived['surfaceStatus'] = linkA && linkB ? 'redundant' : linkA || linkB ? 'single' : 'down';

  if (dm0On && surfOn) {
    if (surfaceStatus === 'down')
      problems.push({ who: 'S5000 ↔ DM0', text: 'Sin enlace gigaACE entre consola y MixRack.', severity: 'bad' });
    else if (surfaceStatus === 'single')
      problems.push({
        who: 'S5000 ↔ DM0',
        text: `Enlace gigaACE sin redundancia (solo línea ${linkA ? 'A' : 'B'}).`,
        severity: 'warn',
      });
  }

  // Placa Dante 128x128 (Port 1)
  const dantePrimary = dm0On && monPeer(w, 'DANTE:pri') === 'DSWITCH:p1';
  const danteSecondary = dm0On && monPeer(w, 'DANTE:sec') === 'DSWITCH:p2';
  const paths = controlPaths(w, surfaceStatus !== 'down');
  const danteControl = dm0On && paths.has('dante');
  const rackControl = dm0On && paths.has('rack');

  if (dm0On && !dantePrimary && !danteSecondary) {
    problems.push({
      who: 'Dante 128×128',
      text: 'Sin Primary ni Secondary. Se pierden las entradas y salidas Dante.',
      severity: 'bad',
    });
  } else if (dm0On && (!dantePrimary || !danteSecondary)) {
    problems.push({
      who: 'Dante 128×128',
      text: `Red Dante sin redundancia (${!dantePrimary ? 'Primary' : 'Secondary'} desconectado).`,
      severity: 'warn',
    });
  }
  if (dm0On && !danteControl) {
    problems.push({
      who: 'Dante Ctrl',
      text: 'La laptop no llega a Dante. Usá Control Network o entrá por la red del DM0 con Bridge activo.',
      severity: 'warn',
    });
  }

  // Placa gigaACE split FOH <-> MON (Port 2)
  const gacePortA = dm0On && monPeer(w, 'GACE:a') === 'FOH:gaceA';
  const gacePortB = dm0On && monPeer(w, 'GACE:b') === 'FOH:gaceB';
  const gaceOnline = gacePortA || gacePortB;

  if (dm0On && !gaceOnline) {
    problems.push({
      who: 'Placa gigaACE',
      text:
        w.template === 'v11'
          ? 'Sin split gigaACE. Se pierden Item, MC 3 y MC 4.'
          : 'Sin enlace con FOH (se pierden entradas de voces/headset/MC).',
      severity: 'bad',
    });
  } else if (dm0On && (!gacePortA || !gacePortB)) {
    problems.push({
      who: 'Placa gigaACE',
      text: `Split digital sin redundancia (${!gacePortA ? 'Port A' : 'Port B'} desconectado).`,
      severity: 'warn',
    });
  }

  const fohControl = rackControl && w.dm0.gace.netBridge && gaceOnline;
  const source = w.dm0.clockSource;
  const bnc = monPeer(w, 'DM0:wcIn') === 'CLOCK:wcOut';
  const clockLocked =
    dm0On &&
    (source === 'INTERNAL' ||
      (source === 'WORDCLOCK' && bnc && w.env.wordClockRate === 96) ||
      (source === 'DANTE' && (dantePrimary || danteSecondary) && w.dm0.dante.sampleRate === 96) ||
      (source === 'GIGAACE' && gaceOnline));
  if (dm0On && !clockLocked) {
    const hint =
      source === 'WORDCLOCK'
        ? bnc
          ? 'Seleccioná 96 kHz en el generador.'
          : 'Conectá el generador de 96 kHz al Word Clock IN del DM0.'
        : source === 'DANTE'
          ? 'Revisá la red Dante del puerto 1.'
          : 'Revisá el enlace con FOH del puerto 2.';
    problems.push({
      who: 'Audio Sync',
      text: 'Sin sincronía. ' + hint + ' En esta práctica las salidas quedan en silencio hasta recuperar el reloj.',
      severity: 'bad',
    });
  }
  // DX012 en cascada
  const dxDerived: MonDerived['dx'] = {};
  const patchMismatch =
    monPeer(w, 'DX1:dxA') === 'DM0:dx3' || (w.dx[0]?.mode === 'REDUNDANT' && monPeer(w, 'DX1:dxB') === 'DM0:dx4');
  const dx1 = w.dx.find((x) => x.order === 1);
  if (dx1) {
    const pA = monPeer(w, 'DX1:dxA');
    const pB = monPeer(w, 'DX1:dxB');
    const redundant = dx1.mode === 'REDUNDANT';
    const aOk = dm0On && (pA === 'DM0:dx1' || pA === 'DM0:dx3');
    const bOk = dm0On && redundant && (pB === 'DM0:dx2' || pB === 'DM0:dx4');
    const crossPair = aOk && bOk && (pA === 'DM0:dx1') !== (pB === 'DM0:dx2');
    const upstreamOk = (aOk || bOk) && !crossPair;
    const modeError = crossPair || (redundant && pB === 'DX2:dxA');
    const linked = dx1.power && upstreamOk;
    let reason = 'OK';
    if (!dx1.power) reason = 'Apagado';
    else if (!dm0On) reason = 'DM0 apagado';
    else if (crossPair) reason = 'Usá el mismo par DX del DM0 para A y B.';
    else if (!upstreamOk) reason = 'Conectá DM0 DX1 → DX012 #1 DX-A';
    else if (modeError) reason = 'Para encadenar el segundo DX012, elegí Cascade.';
    else if (redundant && (!aOk || !bOk))
      reason = 'Redundant · solo línea ' + (aOk ? 'A' : 'B') + '. Revisá el cable ' + (aOk ? 'B' : 'A') + '.';
    else if (redundant) reason = 'Redundant · A + B';
    const linkA = dx1.power && aOk;
    const linkB = dx1.power && bOk;
    const aesWarning = dx1.out5_8 === 'AES3' || dx1.out9_12 === 'AES3';
    dxDerived[dx1.id] = { powered: dx1.power, linkA, linkB, linked, upstreamOk, modeError, aesWarning, reason };

    if (!linked) problems.push({ who: dx1.label, text: `Sin enlace DX: ${reason}.`, severity: 'bad' });
    else if (modeError) problems.push({ who: dx1.label, text: reason, severity: 'bad' });
    else if (redundant && (!linkA || !linkB)) problems.push({ who: dx1.label, text: reason, severity: 'warn' });
    if (linked && patchMismatch)
      problems.push({
        who: dx1.label,
        text: 'Hay enlace en DX3/4, pero esta práctica usa el patch DX 1/2. Mové el cable a DX1 del DM0.',
        severity: 'bad',
      });
  }

  const dx2 = w.dx.find((x) => x.order === 2);
  if (dx2 && dx1) {
    const dx1Ok = dxDerived[dx1.id]?.linked && dx1.mode === 'CASCADE';
    const pA = monPeer(w, 'DX2:dxA');
    const cascaded = pA === 'DX1:dxB';
    const upstreamOk = dx1Ok && cascaded;
    const modeError = dx2.mode !== 'CASCADE';
    const linked = dx2.power && upstreamOk && !modeError;
    let reason = 'OK';
    if (!dx2.power) reason = 'Apagado';
    else if (!dxDerived[dx1.id]?.linked) reason = 'DX012 #1 sin enlace (corta la cascada)';
    else if (dx1.mode !== 'CASCADE') reason = 'DX012 #1 está en modo Redundant (no deja pasar cascada)';
    else if (!cascaded) reason = 'Conectá DX012 #1 DX-B → DX012 #2 DX-A';
    else if (modeError) reason = 'DX012 #2 en Redundant: pasalo a Cascade';

    const aesWarning = dx2.out5_8 === 'AES3' || dx2.out9_12 === 'AES3';
    dxDerived[dx2.id] = {
      powered: dx2.power,
      linkA: linked,
      linkB: false,
      linked,
      upstreamOk,
      modeError,
      aesWarning,
      reason,
    };

    if (dx1.mode === 'CASCADE') dxDerived[dx1.id].linkB = linked;
    if (!linked) problems.push({ who: dx2.label, text: `Sin enlace DX (cascada): ${reason}.`, severity: 'bad' });
  }

  // Señal de salida por cada conector XLR usado en la práctica
  const outSignal: MonDerived['outSignal'] = {};
  for (const dx of outputBanks(w)) {
    const linked = dx.dx ? dxDerived[dx.id]?.linked : dantePrimary || danteSecondary;
    for (let i = 1; i <= dx.labels.length; i++) {
      const key = `${dx.id}:out${i}`;
      const bus = w.patch[key] ?? '';
      const mode = dx.dx ? outModeOf(dx.dx, i) : 'ANALOG';
      const [mixId] = bus.split(':');
      const mix = w.mixes.find((m) => m.id === mixId);
      let issue: string | undefined;
      if (!bus && linked && i <= (dx.dx?.assignedOutputs ?? dx.labels.length)) {
        issue = 'Sin asignar';
        problems.push({
          who: dx.label,
          text: 'Out ' + i + ' · ' + dx.labels[i - 1] + ' sin asignar en I/O Patch.',
          severity: 'warn',
        });
      }
      if (bus && !linked) issue = dx.network + ' sin link';
      else if (bus && dx.dx && patchMismatch) issue = 'Patch de DX 1/2 conectado a DX3';
      else if (bus && mode === 'AES3') {
        issue = `Salida ${i} en AES3 (digital): el destino espera audio analógico.`;
        problems.push({ who: `${dx.label} · Out ${i}`, text: issue, severity: 'warn' });
      }
      if (bus && !issue && !ready) issue = 'DM0 en arranque';
      if (bus && !issue && !clockLocked) issue = 'Sin sincronía';
      const active = !!mix && !issue && !mix.mute;
      const level = active && mix ? (bus.endsWith(':R') ? mix.right : mix.left) : 0;
      outSignal[key] = { bus, active, level, mode, issue };
    }
  }

  return {
    ready,
    clockLocked,
    rackControl,
    fohControl,
    surfaceLinkA: linkA,
    surfaceLinkB: linkB,
    surfaceStatus,
    dx: dxDerived,
    dantePrimary,
    danteSecondary,
    danteControl,
    gacePortA,
    gacePortB,
    gaceOnline,
    outSignal,
    problems,
  };
}
