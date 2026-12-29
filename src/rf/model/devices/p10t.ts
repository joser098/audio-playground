/**
 * P10T — transmisor de in-ear de rack, 2 canales (PSM1000).
 * Según manual PSM1000: teclas de menú (Radio / Audio / Sync / Util), rueda (girar = cambiar,
 * presionar = siguiente ítem), ENTER parpadea con cambios pendientes, EXIT cancela.
 * Switch RF por canal: corta la salida de RF (para escanear o configurar sin emitir).
 */
import { menuBack, menuEnter, menuRotate, openMenu, type MenuNode } from '../../../core/menu';
import { PSM_G10, fmtF, freqOf, gchOf } from '../bands';
import type { P10T, P10TChannel, P10TMenuKey, World } from '../types';
import { find, log, mark, msg, upd } from '../world';

type W = World;
const X = (w: W, id: string) => find(w, 'iem', id)!;
const setX = (w: W, id: string, f: (t: P10T) => P10T) => upd(w, 'iem', id, f);
const setC = (w: W, id: string, c: number, p: Partial<P10TChannel>, evt?: string) => {
  const n = setX(w, id, (t) => ({ ...t, ch: t.ch.map((x, i) => (i === c ? { ...x, ...p } : x)) as [P10TChannel, P10TChannel] }));
  return evt ? mark(n, evt) : n;
};
const POW = [10, 50, 100] as const;

export function p10tMenu(id: string, c: number, key: P10TMenuKey): MenuNode<W>[] {
  const ch = (w: W) => X(w, id).ch[c];
  switch (key) {
    case 'RADIO':
      return [
        {
          kind: 'number',
          label: 'G',
          min: 1,
          max: PSM_G10.groups.length,
          step: 1,
          get: (w) => Math.max(1, ch(w).group),
          set: (w, g) => {
            const f = freqOf(PSM_G10, g, Math.max(1, ch(w).channel)) ?? PSM_G10.groups[g - 1][0];
            return setC(w, id, c, { group: g, channel: Math.max(1, ch(w).channel), freq: f }, 'iemFreqChange');
          },
          format: (v) => String(v).padStart(2, '0'),
        },
        {
          kind: 'number',
          label: 'CH',
          min: 1,
          max: 10,
          step: 1,
          get: (w) => Math.max(1, ch(w).channel),
          set: (w, k) => {
            const f = freqOf(PSM_G10, Math.max(1, ch(w).group), k);
            return f ? setC(w, id, c, { channel: k, freq: f }, 'iemFreqChange') : w;
          },
          format: (v) => String(v).padStart(2, '0'),
        },
        {
          kind: 'number',
          label: 'FREQ',
          min: PSM_G10.min,
          max: PSM_G10.max,
          step: PSM_G10.step,
          get: (w) => ch(w).freq,
          set: (w, f) => setC(w, id, c, { freq: f, ...gchOf(PSM_G10, f) }, 'iemFreqChange'),
          format: (v) => `${fmtF(v)} MHz`,
        },
        {
          kind: 'enum',
          label: 'RF POWER',
          options: ['10 mW', '50 mW', '100 mW'],
          get: (w) => POW.indexOf(ch(w).rfPower),
          set: (w, v) => setC(w, id, c, { rfPower: POW[v] }, 'iemPowerChanged'),
        },
      ];
    case 'AUDIO':
      return [
        {
          kind: 'enum',
          label: 'MODE',
          options: ['STEREO', 'MONO'],
          get: (w) => (ch(w).mode === 'STEREO' ? 0 : 1),
          set: (w, v) => setC(w, id, c, { mode: v ? 'MONO' : 'STEREO' }, 'iemModeChanged'),
        },
        {
          kind: 'enum',
          label: 'INPUT',
          options: ['+4 dBu', '-10 dBV'],
          get: (w) => (ch(w).input === '+4 dBu' ? 0 : 1),
          set: (w, v) => setC(w, id, c, { input: v ? '-10 dBV' : '+4 dBu' }, 'iemInputChanged'),
        },
        {
          kind: 'number',
          label: 'LEVEL',
          min: -30,
          max: 0,
          step: 1,
          live: true,
          get: (w) => ch(w).level,
          set: (w, v) => setC(w, id, c, { level: v }, 'iemLevelChanged'),
          format: (v) => `${v} dB`,
        },
      ];
    case 'SYNC':
      return [
        { kind: 'action', label: 'SYNC', closeAfter: true, run: (w) => p10tSync(w, id, c) },
        {
          kind: 'submenu',
          label: 'RxSetup',
          children: [
            {
              kind: 'enum',
              label: 'LOCK',
              options: ['KEEP', 'OFF', 'ON'],
              get: (w) => ch(w).rxSetup.lock,
              set: (w, v) => setC(w, id, c, { rxSetup: { ...ch(w).rxSetup, lock: v } }),
            },
            {
              kind: 'enum',
              label: 'MODE',
              options: ['KEEP', 'STEREO', 'MIXMODE'],
              get: (w) => ch(w).rxSetup.mode,
              set: (w, v) => setC(w, id, c, { rxSetup: { ...ch(w).rxSetup, mode: v } }),
            },
          ],
        },
        { kind: 'info', label: 'Spectrum', lines: () => ['SyncScan: cargar', 'scan del bodypack', '(próximamente)'] },
      ];
    case 'UTIL':
      return [
        { kind: 'text', label: 'NAME', maxLen: 8, get: (w) => ch(w).name, set: (w, v) => setC(w, id, c, { name: v }, 'iemNameChanged') },
        {
          kind: 'enum',
          label: 'LOCK',
          options: ['OFF', 'ON'],
          get: (w) => Number(X(w, id).powerLock),
          set: (w, v) => mark(setX(w, id, (t) => ({ ...t, powerLock: v === 1 })), 'iemLockChanged'),
        },
        { kind: 'info', label: 'NETWORK', lines: () => ['Mode Automatic', `IP 192.168.1.${id === 'IEM1' ? 111 : 112}`] },
        { kind: 'submenu', label: 'MORE', children: [{ kind: 'info', label: 'FW Update', lines: () => ['Download a bodypack', 'por IR (~50 s)'] }] },
      ];
  }
}

/** SYNC: envía o recibe la configuración del bodypack P10R+ que está frente a la ventana IR */
export function p10tSync(w: W, id: string, c: number): W {
  const t = X(w, id);
  const ch = t.ch[c];
  let n = setX(w, id, (x) => ({ ...x, irUntil: w.now + 1200 }));
  const rx = w.held ? find(w, 'p10r', w.held) : undefined;
  const fail = (why: string) => log(mark(setC(n, id, c, { message: msg(w, 'SYNC FAILED', 2000) }), 'iemSyncFail'), `SYNC falló en ${t.label} CH${c + 1}: ${why}`, 'bad');
  if (!rx) return fail('no hay un bodypack P10R+ frente a la ventana IR.');
  if (w.ir?.unit !== id) return fail(`el ${rx.label} no está frente a la ventana IR de ${t.label}.`);
  if (w.ir.ch !== c) return fail(`el ${rx.label} está frente al canal ${w.ir.ch + 1}, no al canal ${c + 1}.`);
  if (!rx.power) return fail(`el ${rx.label} está apagado.`);

  if (rx.syncNowUntil > w.now) {
    // DESCARGA: del bodypack (que acaba de escanear) al transmisor
    n = setC(n, id, c, { freq: rx.freq, group: rx.group, channel: rx.channel, message: msg(w, 'SYNC SUCCESS', 2000) });
    n = upd(n, 'p10r', rx.id, (r) => ({ ...r, syncNowUntil: 0, name: ch.name, message: msg(w, 'SYNC SUCCESS', 1800) }));
    return log(mark(n, 'iemSyncOk'), `SYNC OK: ${t.label} CH${c + 1} tomó la frecuencia escaneada por el ${rx.label} (${fmtF(rx.freq)} MHz).`, 'ok');
  }
  // ENVÍO: del transmisor al bodypack
  n = upd(n, 'p10r', rx.id, (r) => ({
    ...r,
    freq: ch.freq,
    group: ch.group,
    channel: ch.channel,
    name: ch.name,
    lockPanel: ch.rxSetup.lock === 0 ? r.lockPanel : ch.rxSetup.lock === 2,
    mode: ch.rxSetup.mode === 0 ? r.mode : ch.rxSetup.mode === 1 ? 'STEREO' : 'MIXMODE',
    menu: null,
    message: msg(w, 'SYNC SUCCESS', 1800),
  }));
  n = setC(n, id, c, { message: msg(w, 'SYNC SUCCESS', 2000) });
  return log(mark(n, 'iemSyncOk'), `SYNC OK: ${t.label} CH${c + 1} (${ch.name}) → ${rx.label} en ${fmtF(ch.freq)} MHz.`, 'ok');
}

export type P10TBtn = 'power' | 'rf' | 'key' | 'enter' | 'exit' | 'wheel' | 'push' | 'monLevel' | 'monPush';

export function p10tPress(w: W, id: string, btn: P10TBtn, c = 0, arg: number | P10TMenuKey = 0): W {
  const t = X(w, id);
  if (btn === 'power') {
    if (t.power && t.powerLock) return setC(w, id, 0, { message: msg(w, 'LOCKED', 1400) });
    const n = setX(w, id, (x) => ({ ...x, power: !x.power, ch: x.ch.map((k) => ({ ...k, menu: null, menuKey: null })) as [P10TChannel, P10TChannel] }));
    return log(mark(n, t.power ? 'iemPowerOff' : 'iemPowerOn'), `${t.label} ${t.power ? 'apagado' : 'encendido'}.`);
  }
  if (!t.power) return w;
  if (btn === 'monLevel') return setX(w, id, (x) => ({ ...x, monitor: { ...x.monitor, level: Math.max(0, Math.min(10, x.monitor.level + Number(arg))) } }));
  if (btn === 'monPush') return setX(w, id, (x) => ({ ...x, monitor: { ...x.monitor, ch: x.monitor.ch === 0 ? 1 : 0 } }));

  const ch = t.ch[c];
  if (btn === 'rf') {
    const on = !ch.rfOn;
    const n = setC(w, id, c, { rfOn: on, message: msg(w, on ? 'RF ON' : 'RF MUTED', 1200) }, on ? 'iemRfOn' : 'iemRfOff');
    return log(n, `${t.label} CH${c + 1}: RF ${on ? 'encendida (transmitiendo)' : 'apagada (no transmite)'}.`);
  }
  if (btn === 'key') {
    const key = arg as P10TMenuKey;
    if (ch.menuKey === key) return setC(w, id, c, { menuKey: null, menu: null });
    return mark(setC(w, id, c, { menuKey: key, menu: openMenu() }), `iemMenu${key}`);
  }
  if (!ch.menu || !ch.menuKey) return w;
  const root = p10tMenu(id, c, ch.menuKey);
  const apply = (r: { sim: W; menu: P10TChannel['menu'] }) =>
    setC(r.sim, id, c, { menu: r.menu, menuKey: r.menu ? X(r.sim, id).ch[c].menuKey : null });
  switch (btn) {
    case 'wheel':
      return apply(menuRotate(w, root, ch.menu, Number(arg)));
    case 'push':
      return apply(menuEnter(w, root, ch.menu, 'push'));
    case 'enter':
      return apply(menuEnter(w, root, ch.menu, 'enter'));
    case 'exit':
      return apply(menuBack(w, root, ch.menu));
  }
  return w;
}

export function p10tTick(w: W, t: P10T): P10T {
  if (!t.ch.some((c) => c.message && c.message.until < w.now)) return t;
  return { ...t, ch: t.ch.map((c) => (c.message && c.message.until < w.now ? { ...c, message: null } : c)) as [P10TChannel, P10TChannel] };
}
