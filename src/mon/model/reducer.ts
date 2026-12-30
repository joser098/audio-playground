import { applyMeters, type InputReading } from './levels';
import { canConnectMon, monPortsOf } from './cabling';
import { computeMonDerived } from './physics';
import type { AesSampleRate, DxMode, Id, MonLogEntry, MonWorld, OutGroupMode } from './types';

export type MonFault =
  | 'gace-drop-b'
  | 'gace-drop-all'
  | 'dx1-redundant'
  | 'dx-cable-break'
  | 'dx1-aes'
  | 'dante-down'
  | 'foh-split-down'
  | 'dm0-psu-b';

export type MonAction =
  | { type: 'load'; world: MonWorld }
  | { type: 'inspect/aes' }
  | { type: 'dca/mute'; id: Id }
  | { type: 'dca/select'; id: Id }
  | { type: 'dca/pafl'; id: Id }
  | { type: 'dca/fader'; id: Id; value: number }
  | { type: 'dca/member'; id: Id; chId: Id }
  | { type: 'tick'; dt: number; readings?: InputReading[] }
  | { type: 'surface/power'; psu: 'A' | 'B' }
  | { type: 'scene/store' | 'scene/recall' }
  | { type: 'surface/bankLayer'; bank: 0 | 1 | 2; layer: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' }
  | { type: 'surface/rotaryMode'; mode: MonWorld['surface']['rotaryMode'] }
  | { type: 'surface/procBlock'; block: MonWorld['surface']['procBlock'] }
  | { type: 'surface/selectCh'; id: Id }
  | { type: 'surface/selectMix'; id: Id }
  | { type: 'surface/mixMode'; id: Id | null }
  | { type: 'ch/post'; chId: Id; mixId: Id }
  | { type: 'ch/sendPan'; chId: Id; mixId: Id; value: number }
  | { type: 'surface/rightScreen'; tab: MonWorld['surface']['rightScreen'] }
  | { type: 'pafl/clear' }
  | { type: 'ch/fader'; id: Id; value: number }
  | { type: 'ch/mute'; id: Id }
  | { type: 'ch/pafl'; id: Id }
  | { type: 'ch/send'; chId: Id; mixId: Id; value: number }
  | { type: 'ch/sendMute'; chId: Id; mixId: Id }
  | {
      type: 'ch/proc';
      id: Id;
      patch: Partial<{
        pan: number;
        gateOn: boolean;
        gateThresh: number;
        eqHiMid: number;
        gain: number;
        pad: boolean;
        phantom: boolean;
        hpfOn: boolean;
        hpfFreq: number;
        lpfOn: boolean;
        lpfFreq: number;
        eqFreq: number[];
        eqWidth: number[];
        gateDepth: number;
        compRatio: number;
        compMakeup: number;
        eqOn: boolean;
        eqLow: number;
        eqMid: number;
        eqHigh: number;
        compOn: boolean;
        compThresh: number;
      }>;
    }
  | { type: 'mix/master'; id: Id; value: number }
  | { type: 'mix/mute'; id: Id }
  | { type: 'mix/pafl'; id: Id }
  | { type: 'dm0/power'; psu: 'A' | 'B' }
  | { type: 'dm0/phones'; value: number }
  | { type: 'dm0/plug' | 'dm0/skipBoot' }
  | { type: 'clock/rate'; rate: 48 | 96 }
  | { type: 'dm0/clock'; src: MonWorld['dm0']['clockSource'] }
  | { type: 'card/danteBridge' }
  | { type: 'card/gaceBridge' }
  | { type: 'dx/power'; id: Id }
  | { type: 'dx/mode'; id: Id; mode: DxMode }
  | { type: 'dx/outGroup'; id: Id; group: 'out5_8' | 'out9_12'; mode: OutGroupMode }
  | { type: 'dx/aesRate'; id: Id; rate: AesSampleRate }
  | { type: 'cable/add'; a: string; b: string }
  | { type: 'cable/remove'; port: string }
  | { type: 'cable/clearAll' }
  | { type: 'patch/set'; outKey: string; bus: string }
  | { type: 'env/toggle'; key: keyof MonWorld['env'] }
  | { type: 'break'; fault: MonFault };

function pushLog(w: MonWorld, text: string, level: MonLogEntry['level'] = 'info'): MonWorld {
  const last = w.log[w.log.length - 1];
  if (last && last.text === text && w.now - last.t < 2500) return w;
  return { ...w, log: [...w.log.slice(-50), { t: w.now, text, level }] };
}

const mark = (w: MonWorld, evt: string): MonWorld => ({ ...w, events: { ...w.events, [evt]: w.now } });
const finalize = (w: MonWorld): MonWorld => ({ ...w, d: computeMonDerived(w) });

export function monReducer(state: MonWorld, a: MonAction): MonWorld {
  let w = state;
  // Una pérdida de control no corta el audio que procesa el MixRack.
  if (
    w.d.surfaceStatus === 'down' &&
    a.type !== 'surface/power' &&
    /^(pafl|dca|ch|mix|scene|patch|surface)\//.test(a.type)
  ) {
    return pushLog(w, 'Sin control. Revisá la alimentación y el enlace S5000 ↔ DM0.', 'warn');
  }
  switch (a.type) {
    case 'inspect/aes':
      return mark(w, 'aesInspected');
    case 'load':
      return finalize(a.world);
    case 'tick': {
      w = { ...w, now: w.now + a.dt * 1000 };
      w = applyMeters(w, a.dt, a.readings);
      const updated = finalize(w);
      return !state.d.ready && updated.d.ready ? pushLog(updated, 'DM0 · Ready. Arranque completo.', 'ok') : updated;
    }
    case 'surface/power': {
      const k = a.psu === 'A' ? 'powerA' : 'powerB';
      const next = !w.surface[k];
      w = { ...w, surface: { ...w.surface, [k]: next } };
      return finalize(pushLog(w, `S5000 PSU ${a.psu}: ${next ? 'ON' : 'OFF'}.`, next ? 'ok' : 'warn'));
    }
    case 'scene/store':
      return pushLog(
        { ...w, scene: { dcas: w.dcas, inputs: w.inputs, mixes: w.mixes, patch: w.patch } },
        'Escena guardada en esta práctica.',
        'ok',
      );
    case 'scene/recall':
      return w.scene
        ? finalize(
            pushLog(
              {
                ...w,
                ...w.scene,
                inputs: w.scene.inputs.map((c) => ({ ...c, pafl: false, meter: 0, gateReduction: 0, gr: 0 })),
                mixes: w.scene.mixes.map((m) => ({ ...m, pafl: false, meter: 0, left: 0, right: 0 })),
              },
              'Escena recuperada.',
              'ok',
            ),
          )
        : w;
    case 'surface/bankLayer': {
      const next: MonWorld['surface']['bankLayers'] = [...w.surface.bankLayers];
      next[a.bank] = a.layer;
      return finalize({ ...w, surface: { ...w.surface, bankLayers: next } });
    }
    case 'surface/rotaryMode':
      return finalize({ ...w, surface: { ...w.surface, rotaryMode: a.mode } });
    case 'surface/procBlock':
      return finalize({
        ...w,
        surface: {
          ...w.surface,
          procBlock: a.block,
        },
      });
    case 'surface/selectCh':
      return finalize({ ...w, surface: { ...w.surface, selectedCh: a.id, dcaSelected: null, mixSelected: false } });
    case 'surface/selectMix':
      return finalize({ ...w, surface: { ...w.surface, selectedMix: a.id, dcaSelected: null, mixSelected: true } });
    case 'surface/mixMode': {
      const next = w.surface.mixModeId === a.id ? null : a.id;
      const mix = w.mixes.find((m) => m.id === next);
      const input = w.inputs.find((c) => c.id === next);
      w = { ...w, surface: { ...w.surface, mixModeId: next, selectedMix: mix?.id ?? w.surface.selectedMix } };

      return finalize(
        pushLog(
          w,
          mix
            ? 'Ajustá los envíos hacia ' + mix.name + '.'
            : input
              ? 'Ajustá ' + input.name + ' en los masters de cada mezcla.'
              : 'Mezcla principal activa.',
        ),
      );
    }
    case 'surface/rightScreen':
      return finalize({ ...w, surface: { ...w.surface, rightScreen: a.tab } });

    case 'dca/select':
      return { ...w, surface: { ...w.surface, dcaSelected: a.id, rightScreen: 'routing' } };
    case 'dca/member':
    case 'dca/mute':
    case 'dca/fader':
      return {
        ...w,
        dcas: w.dcas.map((g) => {
          if (g.id !== a.id) return g;
          if (a.type === 'dca/mute') return { ...g, mute: !g.mute };
          if (a.type === 'dca/fader') return { ...g, fader: a.value };
          return {
            ...g,
            members: g.members.includes(a.chId) ? g.members.filter((id) => id !== a.chId) : [...g.members, a.chId],
          };
        }),
      };
    case 'dca/pafl': {
      const group = w.dcas.find((g) => g.id === a.id)!;
      const enable = w.inputs.some((ch) => group.members.includes(ch.id) && !ch.pafl);
      return {
        ...w,
        inputs: w.inputs.map((c) => ({ ...c, pafl: enable && group.members.includes(c.id) })),
        mixes: w.mixes.map((m) => ({ ...m, pafl: false })),
      };
    }
    case 'pafl/clear':
      return {
        ...w,
        inputs: w.inputs.map((c) => ({ ...c, pafl: false })),
        mixes: w.mixes.map((m) => ({ ...m, pafl: false })),
      };
    case 'ch/fader':
      return finalize({ ...w, inputs: w.inputs.map((c) => (c.id === a.id ? { ...c, fader: a.value } : c)) });
    case 'ch/mute':
      return finalize({ ...w, inputs: w.inputs.map((c) => (c.id === a.id ? { ...c, mute: !c.mute } : c)) });
    case 'ch/pafl':
    case 'mix/pafl':
      return finalize({
        ...w,
        inputs: w.inputs.map((c) => ({ ...c, pafl: c.id === a.id && !c.pafl })),
        mixes: w.mixes.map((m) => ({ ...m, pafl: m.id === a.id && !m.pafl })),
      });
    case 'ch/post':
      return finalize({
        ...w,
        inputs: w.inputs.map((c) => (c.id === a.chId ? { ...c, post: { ...c.post, [a.mixId]: !c.post[a.mixId] } } : c)),
      });
    case 'ch/sendPan':
      return finalize({
        ...w,
        inputs: w.inputs.map((c) => (c.id === a.chId ? { ...c, sendPan: { ...c.sendPan, [a.mixId]: a.value } } : c)),
      });
    case 'ch/send':
      return finalize({
        ...w,
        inputs: w.inputs.map((c) => (c.id === a.chId ? { ...c, sends: { ...c.sends, [a.mixId]: a.value } } : c)),
      });
    case 'ch/sendMute':
      return finalize({
        ...w,
        inputs: w.inputs.map((c) =>
          c.id === a.chId ? { ...c, sendMute: { ...c.sendMute, [a.mixId]: !c.sendMute[a.mixId] } } : c,
        ),
      });
    case 'ch/proc':
      return finalize({ ...w, inputs: w.inputs.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) });

    case 'mix/master':
      return finalize({ ...w, mixes: w.mixes.map((m) => (m.id === a.id ? { ...m, master: a.value } : m)) });
    case 'mix/mute':
      return finalize({ ...w, mixes: w.mixes.map((m) => (m.id === a.id ? { ...m, mute: !m.mute } : m)) });

    case 'dm0/phones':
      return { ...w, dm0: { ...w.dm0, phonesLevel: Math.min(100, Math.max(0, a.value)) } };
    case 'dm0/plug':
      return { ...w, dm0: { ...w.dm0, phonesConnected: !w.dm0.phonesConnected } };
    case 'clock/rate':
      return finalize({ ...w, env: { ...w.env, wordClockRate: a.rate } });
    case 'dm0/skipBoot':
      if (w.d.ready || !(w.dm0.powerA || w.dm0.powerB)) return w;
      return finalize(pushLog({ ...w, dm0: { ...w.dm0, readyAt: w.now } }, 'DM0 · Arranque adelantado. Ready.', 'ok'));
    case 'dm0/power': {
      const k = a.psu === 'A' ? 'powerA' : 'powerB';
      const next = !w.dm0[k];
      const start = next && !w.dm0.powerA && !w.dm0.powerB;
      w = { ...w, dm0: { ...w.dm0, [k]: next, readyAt: start ? w.now + 15000 : w.dm0.readyAt } };
      return finalize(pushLog(w, `DM0 PSU ${a.psu}: ${next ? 'ON' : 'OFF'}.`, next ? 'ok' : 'warn'));
    }
    case 'dm0/clock':
      return finalize(pushLog({ ...w, dm0: { ...w.dm0, clockSource: a.src } }, `DM0 Clock Source → ${a.src}.`));
    case 'card/danteBridge': {
      const next = !w.dm0.dante.netBridge;
      return finalize(
        pushLog(
          { ...w, dm0: { ...w.dm0, dante: { ...w.dm0.dante, netBridge: next } } },
          `M-DL-DANT128 Network Bridge: ${next ? 'ON' : 'OFF'}.`,
        ),
      );
    }
    case 'card/gaceBridge': {
      const next = !w.dm0.gace.netBridge;
      return finalize(
        pushLog(
          { ...w, dm0: { ...w.dm0, gace: { ...w.dm0.gace, netBridge: next } } },
          `M-DL-GACE Control Bridge: ${next ? 'ON' : 'OFF'}.`,
        ),
      );
    }

    case 'dx/power': {
      const dx = w.dx.map((x) => (x.id === a.id ? { ...x, power: !x.power } : x));
      const cur = dx.find((x) => x.id === a.id)!;
      return finalize(
        pushLog({ ...w, dx }, `${cur.label} ${cur.power ? 'encendido' : 'apagado'}.`, cur.power ? 'ok' : 'warn'),
      );
    }
    case 'dx/mode': {
      const dx = w.dx.map((x) => (x.id === a.id ? { ...x, mode: a.mode } : x));
      return finalize(
        pushLog(
          mark({ ...w, dx }, 'dxModeChanged'),
          `${a.id}: modo DX → ${a.mode}.`,
          a.mode === 'CASCADE' ? 'info' : 'warn',
        ),
      );
    }
    case 'dx/outGroup': {
      const dx = w.dx.map((x) => (x.id === a.id ? { ...x, [a.group]: a.mode } : x));
      const lbl = a.group === 'out5_8' ? 'Outputs 5–8' : 'Outputs 9–12';
      return finalize(pushLog({ ...w, dx }, `${a.id} ${lbl} → ${a.mode}.`, a.mode === 'AES3' ? 'warn' : 'info'));
    }
    case 'dx/aesRate': {
      const dx = w.dx.map((x) => (x.id === a.id ? { ...x, aesRate: a.rate } : x));
      return finalize(pushLog({ ...w, dx }, `${a.id} AES Sample Rate → ${a.rate} kHz.`));
    }

    case 'cable/add': {
      const ports = monPortsOf(w);
      const pa = ports.find((p) => p.id === a.a);
      const pb = ports.find((p) => p.id === a.b);
      if (!pa || !pb) return w;
      const err = canConnectMon(pa, pb);
      if (err) return finalize(pushLog(w, err, 'warn'));
      const cables = w.cables.filter((c) => ![a.a, a.b].includes(c.a) && ![a.a, a.b].includes(c.b));
      return finalize(
        pushLog(
          mark({ ...w, cables: [...cables, { a: a.a, b: a.b }] }, 'monCableAdded'),
          `Conectado: ${pa.dev} ${pa.label} ↔ ${pb.dev} ${pb.label}.`,
          'ok',
        ),
      );
    }
    case 'cable/remove': {
      const c = w.cables.find((k) => k.a === a.port || k.b === a.port);
      if (!c) return w;
      return finalize(pushLog({ ...w, cables: w.cables.filter((k) => k !== c) }, `Desconectado: ${c.a} ↔ ${c.b}.`, 'warn'));
    }
    case 'cable/clearAll':
      return finalize(pushLog({ ...w, cables: [] }, 'Todo desconectado: armá el rack de monitores desde cero.', 'warn'));

    case 'patch/set': {
      const patch = { ...w.patch, [a.outKey]: a.bus };
      return finalize(pushLog(mark({ ...w, patch }, 'patchChanged'), `I/O Patch: ${a.outKey} ← ${a.bus || 'sin asignar'}.`));
    }
    case 'env/toggle':
      return finalize({ ...w, env: { ...w.env, [a.key]: !w.env[a.key] } });

    case 'break': {
      switch (a.fault) {
        case 'gace-drop-b':
          return finalize(
            pushLog(
              { ...w, cables: w.cables.filter((c) => c.a !== 'S5000:gaceB' && c.b !== 'S5000:gaceB') },
              'Falla: se cortó el cable gigaACE B entre S5000 y DM0.',
              'bad',
            ),
          );
        case 'gace-drop-all':
          return finalize(
            pushLog(
              { ...w, cables: w.cables.filter((c) => !c.a.startsWith('S5000:gace') && !c.b.startsWith('S5000:gace')) },
              'Falla: S5000 desconectada del DM0.',
              'bad',
            ),
          );
        case 'dx1-redundant':
          return finalize(
            pushLog(
              { ...w, dx: w.dx.map((x) => (x.order === 1 ? { ...x, mode: 'REDUNDANT' } : x)) },
              'Falla: DX012 #1 pasó a modo Redundant (rompe la cascada al #2).',
              'bad',
            ),
          );
        case 'dx-cable-break':
          return finalize(
            pushLog(
              { ...w, cables: w.cables.filter((c) => !(c.a === 'DX1:dxB' || c.b === 'DX1:dxB')) },
              'Falla: se desconectó el cable de cascada DX012 #1 → #2.',
              'bad',
            ),
          );
        case 'dx1-aes':
          return finalize(
            pushLog(
              { ...w, dx: w.dx.map((x) => (x.order === 1 ? { ...x, out5_8: 'AES3' } : x)) },
              'Falla: Outputs 5–8 del DX012 #1 quedaron en AES3 (digital).',
              'bad',
            ),
          );
        case 'dante-down':
          return finalize(
            pushLog(
              { ...w, cables: w.cables.filter((c) => !c.a.startsWith('DANTE:') && !c.b.startsWith('DANTE:')) },
              'Falla: placa Dante 128×128 desconectada.',
              'bad',
            ),
          );
        case 'foh-split-down':
          return finalize(
            pushLog(
              { ...w, cables: w.cables.filter((c) => !c.a.startsWith('GACE:') && !c.b.startsWith('GACE:')) },
              'Falla: se perdió el split digital gigaACE con FOH.',
              'bad',
            ),
          );
        case 'dm0-psu-b':
          return finalize(
            pushLog({ ...w, dm0: { ...w.dm0, powerB: false } }, 'Falla: se apagó la fuente PSU B del DM0.', 'warn'),
          );
      }
    }
  }
}
