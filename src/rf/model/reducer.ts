import { tvChannel, tvRange, fmtF, ULXD_G57, PSM_G10, gchOf } from './bands';
import { canConnect, portsOf } from './cabling';
import { COMPAT, coordinate, planStats, scanBins } from './coord';
import { applyScenario, PASS_MS, passSources, sampleBin, SCAN_PASSES, scanBase, tvFromScan, type ScanScenario } from './scan';
import { p9Press, p10rPress, type BpBtn } from './devices/bodypacks';
import { p10tPress, p10tTick, type P10TBtn } from './devices/p10t';
import { rxPress, rxTick, type RxBtn } from './devices/ulxd4q';
import { txPress, txTick, type TxBtn } from './devices/ulxdtx';
import { computeDerived, micNoiseAt, NEIGHBOR } from './physics';
import type { CalcOption, Id, P10TChannel, P10TMenuKey, World } from './types';
import { applyPlan, deviceKind, find, IEM_KEYS, log, mark, MIC_KEYS, upd } from './world';

/** frecuencia actual de un canal de rack ("RX1:0" / "IEM2:1") */
function currentFreq(w: World, key: string): number {
  const [id, cs] = key.split(':');
  const c = Number(cs);
  return id.startsWith('RX') ? w.rx.find((r) => r.id === id)!.ch[c].freq : w.iem.find((t) => t.id === id)!.ch[c].freq;
}

export type Fault =
  | 'bias-off' | 'cable-antA' | 'cascade' | 'comb-off' | 'tv-new' | 'dup-freq'
  | 'battery-low' | 'iem-input' | 'ua-gain' | 'led-wall' | 'encryption' | 'neighbor' | 'rf-off';

export type Action =
  | { type: 'press'; dev: Id; btn: string; ch?: number; arg?: number | string }
  | { type: 'hold'; dev: Id | null }
  | { type: 'ir'; unit: Id; ch: number }
  | { type: 'cable/add'; a: string; b: string }
  | { type: 'cable/remove'; port: string }
  | { type: 'cable/clearAll' }
  | { type: 'ua/gain'; id: Id; gain: -6 | 0 | 6 | 12 }
  | { type: 'comb/power' }
  | { type: 'rx/lineSwitch'; id: Id; ch: number }
  | { type: 'env'; patch: Partial<World['env']> }
  | { type: 'tv/toggle'; ch: number }
  | { type: 'speak'; tx: Id }
  | { type: 'pos'; id: Id; x: number; y: number }
  | { type: 'p9/cable'; id: Id }
  | { type: 'charge'; dev: Id }
  | { type: 'wwb/tab'; tab: World['wwb']['tab'] }
  | { type: 'wwb/scan' }
  | { type: 'wwb/scanStop' }
  | { type: 'wwb/scenario'; id: ScanScenario }
  | { type: 'wwb/analyze'; sig: string }
  | { type: 'wwb/pick'; index: number | null }
  | { type: 'seen'; ctl: string }
  | { type: 'wwb/tv'; ch: number }
  | { type: 'wwb/calc' }
  | { type: 'wwb/deploy'; keys?: string[] }
  | { type: 'wwb/select'; key: string | null }
  | { type: 'wwb/remote'; key: string; field: 'gain' | 'mute' | 'rfOn' | 'name' | 'freq' | 'rfPower'; value: number | string }
  | { type: 'wwb/workspace'; on: boolean }
  | { type: 'wwb/wsSet'; keys: string[] }
  | { type: 'wwb/wsRemove'; keys: string[] }
  | { type: 'wwb/lock'; keys: string[]; on: boolean }
  | { type: 'wwb/setFreq'; key: string; freq: number }
  | { type: 'wwb/compat'; v: World['wwb']['compat'] }
  | { type: 'wwb/useScan' }
  | { type: 'wwb/identify'; id: string }
  | { type: 'wwb/reset' }
  | { type: 'wwb/note'; text: string; kind?: 'ok' | 'warn' | 'bad' }
  | { type: 'wwb/load'; data: Partial<World['wwb']> }
  | { type: 'break'; fault: Fault }
  | { type: 'load'; world: World }
  | { type: 'tick'; dt: number };

export function reducer(w: World, a: Action): World {
  switch (a.type) {
    case 'press': {
      const k = deviceKind(w, a.dev);
      if (k === 'ULXD4Q') return rxPress(w, a.dev, a.btn as RxBtn, Number(a.arg ?? a.ch ?? 0));
      if (k === 'ULXD1' || k === 'ULXD2') return txPress(w, a.dev, a.btn as TxBtn);
      if (k === 'P10T') return p10tPress(w, a.dev, a.btn as P10TBtn, a.ch ?? 0, (typeof a.arg === 'string' ? (a.arg as P10TMenuKey) : Number(a.arg ?? 0)));
      if (k === 'P10R+') return p10rPress(w, a.dev, a.btn as BpBtn);
      if (k === 'P9HW') return p9Press(w, a.dev, a.btn as BpBtn);
      return w;
    }
    case 'hold':
      return mark({ ...w, held: a.dev, ir: null }, a.dev ? 'hold' : 'release');
    case 'ir':
      if (!w.held) return log(w, 'Primero agarrá un transmisor o bodypack de la bandeja.', 'warn');
      return mark({ ...w, ir: { unit: a.unit, ch: a.ch } }, 'irAligned');

    case 'cable/add': {
      const ports = portsOf(w);
      const pa = ports.find((p) => p.id === a.a);
      const pb = ports.find((p) => p.id === a.b);
      if (!pa || !pb) return w;
      const err = canConnect(pa, pb);
      if (err) return log(w, err, 'warn');
      const cables = w.cables.filter((c) => ![a.a, a.b].includes(c.a) && ![a.a, a.b].includes(c.b));
      return log(mark({ ...w, cables: [...cables, { a: a.a, b: a.b }] }, 'cableAdded'), `Cable: ${pa.dev} ${pa.label} ↔ ${pb.dev} ${pb.label}.`);
    }
    case 'cable/remove': {
      const c = w.cables.find((k) => k.a === a.port || k.b === a.port);
      if (!c) return w;
      return log(mark({ ...w, cables: w.cables.filter((k) => k !== c) }, 'cableRemoved'), `Cable desconectado: ${c.a} ↔ ${c.b}.`, 'warn');
    }
    case 'cable/clearAll':
      return log(mark({ ...w, cables: [] }, 'cablesCleared'), 'Rack sin cablear: conectá todo desde cero.', 'warn');
    case 'ua/gain':
      return log(mark(upd(w, 'ua', a.id, (u) => ({ ...u, gain: a.gain })), 'uaGain'), `${a.id}: ganancia ${a.gain > 0 ? '+' : ''}${a.gain} dB.`);
    case 'comb/power':
      return log(mark({ ...w, comb: { power: !w.comb.power } }, w.comb.power ? 'combOff' : 'combOn'), `PA821B ${w.comb.power ? 'apagado' : 'encendido'}.`);
    case 'rx/lineSwitch':
      return upd(w, 'rx', a.id, (r) => ({ ...r, ch: r.ch.map((c, i) => (i === a.ch ? { ...c, lineOut: !c.lineOut } : c)) }));
    case 'env':
      return { ...w, env: { ...w.env, ...a.patch } };
    case 'tv/toggle':
      return mark({ ...w, env: { ...w.env, tv: w.env.tv.map((t) => (t.ch === a.ch ? { ...t, on: !t.on } : t)) } }, 'tvToggled');
    case 'speak':
      return mark({ ...w, env: { ...w.env, speaking: { ...w.env.speaking, [a.tx]: !w.env.speaking[a.tx] } } }, 'speak');
    case 'pos':
      return mark({ ...w, pos: { ...w.pos, [a.id]: { x: a.x, y: a.y } } }, 'posMoved');
    case 'p9/cable':
      return upd(w, 'p9', a.id, (p) => ({ ...p, cable: !p.cable }));
    case 'charge': {
      const k = deviceKind(w, a.dev);
      const key = k === 'P10R+' ? 'p10r' : k === 'P9HW' ? 'p9' : 'utx';
      return log(upd(w, key, a.dev, (x) => ({ ...x, battery: 1 })), `${a.dev}: batería cargada.`);
    }

    /* ------------------------------ Wireless Workbench ------------------------------ */
    case 'wwb/tab':
      return mark({ ...w, wwb: { ...w.wwb, tab: a.tab } }, `wwb-${a.tab}`);
    case 'wwb/scan': {
      const src = w.rx.find((r) => w.d.online[r.id]);
      if (!src) return log(w, 'Workbench: no hay ningún receptor en línea para tomar el scan.', 'bad');
      if (w.wwb.scanning) return w;
      const base = scanBase(w);
      const scanning = { from: src.id, pass: 1, pos: 0, base, peak: base.map(() => -120), live: base.map(() => -120), sources: passSources(w), led: Math.random() * 6 - 4 };
      let n = mark({ ...w, wwb: { ...w.wwb, scanning } }, 'wwbScanStart');
      n = log(n, `Workbench: escaneando con ${src.id}… (${SCAN_PASSES} pasadas; la curva guarda el máximo de cada frecuencia).`);
      const ourOn = w.utx.some((t) => t.power) || w.iem.some((t) => t.power && t.ch.some((c) => c.rfOn));
      if (ourOn) n = log(n, 'Ojo: hay transmisores propios encendidos durante el scan. Van a aparecer como "ocupados". Lo correcto es apagarlos (o RF OFF) antes de escanear.', 'warn');
      return n;
    }
    case 'wwb/scanStop':
      return w.wwb.scanning ? finishScan(w) : w;
    case 'wwb/scenario': {
      const name = { normal: 'Domingo normal', tv: 'Canal de TV nuevo', led: 'Pantalla LED encendida', evento: 'Evento vecino con inalámbricos' }[a.id];
      return log(mark(applyScenario(w, a.id), `scenario-${a.id}`), `Situación de práctica: ${name}. Tomá un scan nuevo para ver cómo cambió el espectro.`);
    }
    case 'wwb/analyze':
      if (!w.wwb.wsKeys.length) return log(w, 'Workbench: el workspace está vacío.', 'warn');
      return mark({ ...w, wwb: { ...w.wwb, analyzed: a.sig } }, 'wwbAnalyze');
    case 'wwb/pick': {
      if (a.index === null || !w.wwb.options) return { ...w, wwb: { ...w.wwb, options: null } };
      const o = w.wwb.options[a.index];
      const n = mark({ ...w, wwb: { ...w.wwb, plan: o.plan, options: null } }, 'wwbCalc');
      return log(n, `Workbench: elegiste "${o.name}" (${o.placed}/${o.total} canales). Revisá con Analyze y después Assign and deploy.`, o.placed < o.total ? 'warn' : 'ok');
    }
    case 'seen':
      return w.events[`seen:${a.ctl}`] !== undefined ? w : mark(w, `seen:${a.ctl}`);
    case 'wwb/tv':
      return { ...w, wwb: { ...w.wwb, excludeTv: { ...w.wwb.excludeTv, [a.ch]: !w.wwb.excludeTv[a.ch] } } };
    case 'wwb/calc': {
      if (!w.wwb.wsKeys.length) return log(w, 'Workbench: el workspace está vacío. Primero "Add frequencies" → "Select frequencies from inventory".', 'warn');
      const keys = w.wwb.wsKeys;
      const excl = Object.entries(w.wwb.excludeTv).filter(([, v]) => v).map(([k]) => Number(k));
      const fixed = keys.filter((k) => w.wwb.locks[k] !== undefined).map((k) => ({ key: k, freq: w.wwb.locks[k] }));
      const scan = w.wwb.useScan ? w.wwb.scan?.data : null;
      const base = { mics: MIC_KEYS.filter((k) => keys.includes(k)), iems: IEM_KEYS.filter((k) => keys.includes(k)), excludeTv: excl, scan, fixed };
      const variants: { name: string; desc: string; spacing: World['wwb']['compat']; micStart: number }[] = [
        { name: 'Opción A · Compacta', desc: `Perfil ${w.wwb.compat}. Mics juntos desde 545 MHz, in-ears abajo de 542 MHz.`, spacing: w.wwb.compat, micStart: 545 },
        { name: 'Opción B · Mics arriba', desc: `Perfil ${w.wwb.compat}. Mics desde 580 MHz: más lejos de los in-ears (menos riesgo de IMD entre sistemas).`, spacing: w.wwb.compat, micStart: 580 },
        { name: 'Opción C · Robusta', desc: 'Perfil Robust: más separación entre portadoras. Más segura, pero pueden entrar menos canales.', spacing: 'Robust', micStart: 560 },
      ];
      const options: CalcOption[] = variants.map((v) => {
        const plan = coordinate({ ...base, spacing: COMPAT[v.spacing], micStart: v.micStart });
        return { name: v.name, desc: v.desc, plan, placed: plan.length, total: keys.length, ...planStats(plan, scan), recommended: false };
      });
      const best = [...options].sort((x, y) => y.placed - x.placed || y.imdMargin - x.imdMargin || y.minSep - x.minSep)[0];
      best.recommended = true;
      let n = mark({ ...w, wwb: { ...w.wwb, options } }, 'wwbCalcOptions');
      n = log(n, `Workbench: Calculate encontró ${options.length} opciones. Elegí una.${scan ? '' : ' (Sin scan: sólo se evitaron los canales de TV marcados.)'}`);
      return n;
    }
    case 'wwb/deploy': {
      if (!w.wwb.plan) return log(w, 'Workbench: primero calculá las frecuencias.', 'warn');
      const want = w.wwb.plan.filter((p) => !a.keys || a.keys.includes(p.key));
      const ok = want.filter((p) => w.d.online[p.key.split(':')[0]]);
      const skipped = [...new Set(want.filter((p) => !w.d.online[p.key.split(':')[0]]).map((p) => p.key.split(':')[0]))];
      let n = applyPlan(w, ok);
      n = mark({ ...n, wwb: { ...n.wwb, deployedAt: w.now } }, 'wwbDeploy');
      n = log(n, `Workbench: deploy a ${ok.length} canales. Ahora hay que hacer IR SYNC de cada transmisor/bodypack.`, 'ok');
      if (skipped.length) n = log(n, `No se pudo enviar a ${skipped.join(', ')}: están fuera de línea (apagados o sin cable de red).`, 'bad');
      return n;
    }
    case 'wwb/select':
      return { ...w, wwb: { ...w.wwb, selected: a.key } };
    case 'wwb/workspace':
      return mark({ ...w, wwb: { ...w.wwb, workspace: a.on, wsKeys: a.on ? [...MIC_KEYS, ...IEM_KEYS] : [], plan: a.on ? w.wwb.plan : null } }, 'wwbWorkspace');
    case 'wwb/wsSet': {
      const keys = [...MIC_KEYS, ...IEM_KEYS].filter((k) => a.keys.includes(k));
      const n = { ...w, wwb: { ...w.wwb, wsKeys: keys, workspace: keys.length > 0, plan: w.wwb.plan?.filter((p) => keys.includes(p.key)) ?? null } };
      return log(mark(n, 'wwbWorkspace'), `Workbench: ${keys.length} frecuencias en el workspace.`);
    }
    case 'wwb/wsRemove': {
      const keys = w.wwb.wsKeys.filter((k) => !a.keys.includes(k));
      return { ...w, wwb: { ...w.wwb, wsKeys: keys, workspace: keys.length > 0, plan: w.wwb.plan?.filter((p) => keys.includes(p.key)) ?? null } };
    }
    case 'wwb/lock': {
      const locks = { ...w.wwb.locks };
      for (const k of a.keys) {
        if (!a.on) delete locks[k];
        else locks[k] = w.wwb.plan?.find((p) => p.key === k)?.freq ?? currentFreq(w, k);
      }
      return mark({ ...w, wwb: { ...w.wwb, locks } }, 'wwbLock');
    }
    case 'wwb/setFreq': {
      const band = a.key.startsWith('IEM') ? PSM_G10 : ULXD_G57;
      if (!(a.freq >= band.min && a.freq <= band.max)) return log(w, `Workbench: ${fmtF(a.freq)} MHz está fuera de la banda ${band.name} (${fmtF(band.min)}–${fmtF(band.max)}).`, 'bad');
      const f = Math.round(a.freq * 40) / 40; // pasos de 25 kHz
      const base = w.wwb.plan ?? w.wwb.wsKeys.map((k) => ({ key: k, freq: currentFreq(w, k) }));
      const plan = base.some((p) => p.key === a.key) ? base.map((p) => (p.key === a.key ? { ...p, freq: f } : p)) : [...base, { key: a.key, freq: f }];
      const locks = w.wwb.locks[a.key] !== undefined ? { ...w.wwb.locks, [a.key]: f } : w.wwb.locks;
      return mark({ ...w, wwb: { ...w.wwb, plan, locks } }, 'wwbSetFreq');
    }
    case 'wwb/compat':
      return log({ ...w, wwb: { ...w.wwb, compat: a.v } }, `Workbench: perfil de compatibilidad "${a.v}".`);
    case 'wwb/useScan':
      return { ...w, wwb: { ...w.wwb, useScan: !w.wwb.useScan } };
    case 'wwb/identify':
      if (!w.d.online[a.id]) return log(w, `${a.id} está fuera de línea.`, 'bad');
      return log(mark({ ...w, wwb: { ...w.wwb, identify: { id: a.id, until: w.now + 6000 } } }, 'wwbIdentify'), `Workbench: Identify → la pantalla de ${a.id} titila en el rack.`);
    case 'wwb/note':
      return log(w, a.text, a.kind);
    case 'wwb/reset':
      return log({ ...w, wwb: { ...w.wwb, scan: null, excludeTv: {}, plan: null, workspace: false, wsKeys: [], locks: {}, selected: null, scanning: null, analyzed: null, options: null } }, 'Workbench: show nuevo.');
    case 'wwb/load':
      return log({ ...w, wwb: { ...w.wwb, ...a.data, scanning: null, analyzed: null, options: null, workspace: (a.data.wsKeys ?? w.wwb.wsKeys).length > 0 } }, 'Workbench: show abierto.');
    case 'wwb/remote': {
      const [id, cs] = a.key.split(':');
      const c = Number(cs);
      if (!w.d.online[id]) return log(w, `${id} está fuera de línea.`, 'bad');
      const v = a.value;
      if (id.startsWith('RX')) {
        const patch = (x: World['rx'][0]['ch'][0]) => {
          if (a.field === 'gain') return { ...x, gain: Math.max(-18, Math.min(42, Number(v))) };
          if (a.field === 'mute') return { ...x, mute: !!v };
          if (a.field === 'name') return { ...x, name: String(v).toUpperCase().slice(0, 8) };
          if (a.field === 'freq') return { ...x, freq: Number(v), ...gchOf(ULXD_G57, Number(v)) };
          return x;
        };
        const n = upd(w, 'rx', id, (r) => ({ ...r, ch: r.ch.map((x, i) => (i === c ? patch(x) : x)) }));
        return log(mark(n, `wwbRemote-${a.field}`), `Workbench → ${id} RX${c + 1}: ${a.field} = ${v}${a.field === 'freq' || a.field === 'name' ? ' (recordá hacer SYNC del transmisor)' : ''}.`);
      }
      const patch = (x: P10TChannel): P10TChannel => {
        if (a.field === 'rfOn') return { ...x, rfOn: !!v };
        if (a.field === 'name') return { ...x, name: String(v).toUpperCase().slice(0, 8) };
        if (a.field === 'freq') return { ...x, freq: Number(v), ...gchOf(PSM_G10, Number(v)) };
        if (a.field === 'rfPower') return { ...x, rfPower: Number(v) as 10 | 50 | 100 };
        return x;
      };
      const n = upd(w, 'iem', id, (t) => ({ ...t, ch: t.ch.map((x, i) => (i === c ? patch(x) : x)) as [P10TChannel, P10TChannel] }));
      return log(mark(n, `wwbRemote-${a.field}`), `Workbench → ${id} CH${c + 1}: ${a.field} = ${v}.`);
    }

    /* ------------------------------ fallas para practicar ------------------------------ */
    case 'break':
      return mark(applyFault(w, a.fault), `fault-${a.fault}`);

    case 'load':
      return { ...a.world, d: computeDerived(a.world, a.world.d, Math.random) };

    case 'tick':
      return tick(w, a.dt);
  }
}

function applyFault(w: World, f: Fault): World {
  switch (f) {
    case 'bias-off':
      return upd(w, 'rx', 'RX1', (r) => ({ ...r, util: { ...r.util, bias: false } }));
    case 'cable-antA':
      return { ...w, cables: w.cables.filter((c) => c.a !== 'UA874-A:out' && c.b !== 'UA874-A:out') };
    case 'cascade':
      return { ...w, cables: w.cables.filter((c) => !c.a.includes(':casc') && !c.b.includes(':casc')) };
    case 'comb-off':
      return { ...w, comb: { power: false } };
    case 'tv-new': {
      const f0 = w.rx[0].ch[0].freq;
      const ch = tvChannel(f0);
      const r = tvRange(ch);
      return { ...w, env: { ...w.env, tv: [...w.env.tv.filter((t) => t.ch !== ch), { ch, ...r, dbm: -50, on: true, name: 'Canal nuevo (prueba)' }] } };
    }
    case 'dup-freq': {
      const h1 = find(w, 'utx', 'VOX1')!;
      return upd(w, 'utx', 'VOX2', (t) => ({ ...t, freq: h1.freq, group: h1.group, channel: h1.channel }));
    }
    case 'battery-low':
      return upd(w, 'utx', 'HS', (t) => ({ ...t, battery: 0.04 }));
    case 'iem-input':
      return upd(w, 'iem', 'IEM1', (t) => ({ ...t, ch: [{ ...t.ch[0], input: '-10 dBV' }, t.ch[1]] }));
    case 'ua-gain':
      return { ...upd(w, 'ua', 'UA874-A', (u) => ({ ...u, gain: 12 })), pos: { ...w.pos, mc1: { x: 3.6, y: 7 } } };
    case 'led-wall':
      return { ...w, env: { ...w.env, ledWall: true } };
    case 'encryption':
      return upd(w, 'rx', 'RX2', (r) => ({ ...r, util: { ...r.util, encryption: true }, ch: r.ch.map((c) => ({ ...c, encKey: 12345 })) }));
    case 'neighbor': {
      // un sistema vecino aparece justo en la frecuencia del pastor (equivale a mover al pastor a la del vecino)
      const f0 = NEIGHBOR[1];
      let n = { ...w, env: { ...w.env, neighbor: true } };
      n = upd(n, 'rx', 'RX2', (r) => ({ ...r, ch: r.ch.map((c, i) => (i === 1 ? { ...c, freq: f0, ...gchOf(ULXD_G57, f0) } : c)) }));
      return upd(n, 'utx', 'HS', (t) => ({ ...t, freq: f0, ...gchOf(ULXD_G57, f0) }));
    }
    case 'rf-off':
      return upd(w, 'iem', 'IEM2', (t) => ({ ...t, ch: [t.ch[0], { ...t.ch[1], rfOn: false }] }));
  }
}

const SPEAK = () => (Math.random() < 0.15 ? -60 : -32 + Math.random() * 10);

function tick(w: World, dt: number): World {
  const now = w.now + dt * 1000;
  let n: World = { ...w, now };
  n = { ...n, rx: n.rx.map((r) => rxTick(n, r)), utx: n.utx.map((t) => txTick(n, t)), iem: n.iem.map((t) => p10tTick(n, t)) };

  // mensajes de bodypacks y fin de scans
  n = {
    ...n,
    p10r: n.p10r.map((r) => (r.message && r.message.until < now ? { ...r, message: null } : r)),
    p9: n.p9.map((r) => (r.message && r.message.until < now ? { ...r, message: null } : r)),
  };

  // baterías
  const sc = (dt * n.env.timeScale) / 3600;
  const drain = <T extends { power: boolean; battery: number }>(x: T, hours: number): T => {
    if (!x.power) return x;
    const b = x.battery - sc / hours;
    return b <= 0 ? { ...x, battery: 0, power: false } : { ...x, battery: b };
  };
  n = {
    ...n,
    utx: n.utx.map((t) => drain(t, t.rfPower === 'Hi' ? 7 : 11)),
    p10r: n.p10r.map((r) => drain(r, 7.75)),
    p9: n.p9.map((p) => drain(p, 11.75)),
  };

  // voces
  const voice: Record<string, number> = {};
  for (const t of n.utx) {
    if (!n.env.speaking[t.id] || !t.power) continue;
    const prev = n.env.voice[t.id] ?? -100;
    const target = SPEAK();
    voice[t.id] = prev < -80 ? target : prev * 0.55 + target * 0.45;
  }
  n = { ...n, env: { ...n.env, voice } };
  n = { ...n, d: computeDerived(n, w.d, Math.random) };
  if (n.wwb.scanning) n = scanStep(n, dt);
  return n;
}

/** avanza el barrido del scan de WWB */
function scanStep(w: World, dt: number): World {
  const s = w.wwb.scanning!;
  const per = Math.ceil((scanBins * dt * 1000) / PASS_MS);
  const end = Math.min(scanBins, s.pos + per);
  const peak = s.peak.slice();
  const live = s.live.slice();
  for (let i = s.pos; i < end; i++) {
    const v = sampleBin(w, s.base, i, s.sources, s.led);
    live[i] = v;
    if (v > peak[i]) peak[i] = v;
  }
  let next = { ...s, peak, live, pos: end };
  if (end >= scanBins) {
    if (s.pass >= SCAN_PASSES) return finishScan({ ...w, wwb: { ...w.wwb, scanning: next } });
    next = { ...next, pass: s.pass + 1, pos: 0, sources: passSources(w), led: Math.random() * 6 - 4 };
  }
  return { ...w, wwb: { ...w.wwb, scanning: next } };
}

/** cierra el scan: guarda el peak hold y excluye los canales de TV detectados */
function finishScan(w: World): World {
  const s = w.wwb.scanning!;
  // si se detuvo a mitad de la primera pasada, lo no barrido queda en el piso de ruido
  const data = s.peak.map((v, i) => (v > -120 ? v : s.base[i]));
  const ex = { ...w.wwb.excludeTv };
  const found = tvFromScan(data);
  for (const ch of found) ex[ch] = true;
  let n = mark({ ...w, wwb: { ...w.wwb, scanning: null, scan: { at: w.now, data, from: s.from }, excludeTv: ex, analyzed: null } }, 'wwbScan');
  n = log(n, `Workbench: scan terminado (${s.pass} pasada${s.pass > 1 ? 's' : ''}).${found.length ? ` Canales de TV detectados y excluidos: ${found.join(', ')}.` : ''}`, 'ok');
  return n;
}

export { fmtF, ULXD_G57, PSM_G10, gchOf };
