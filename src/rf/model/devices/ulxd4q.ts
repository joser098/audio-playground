/**
 * ULXD4Q — receptor digital de 4 canales.
 * Menús y comportamiento según el manual "ULX-D Dual and Quad User Guide" (Shure).
 * Navegación: SEL elige canal → menú del canal · rueda gira/presiona · ENTER guarda · EXIT vuelve.
 * (Supuesto a verificar: desde la pantalla de inicio, presionar la rueda abre DEVICE UTILITIES.)
 */
import { menuBack, menuEnter, menuRotate, openMenu, type MenuNode } from '../../../core/menu';
import { ULXD_G57, fmtF, freqOf, gchOf, tvChannel } from '../bands';
import { micNoiseAt } from '../physics';
import type { RxChannel, ULXD4Q, UlxdRfPower, World } from '../types';
import { DEFAULT_PRESETS, find, log, mark, msg, upd } from '../world';

export const IR_OPTS = {
  bpPad: ['KEEP', '0 dB', '-12 dB'],
  lock: ['KEEP', 'None', 'Power', 'Menu', 'All'],
  rfPower: ['KEEP', '10mW=Nm', '1mW=Lo', '20mW=Hi'],
  batt: ['KEEP', 'Alkaline', 'NiMH', 'Lithium'],
  offset: ['KEEP', '0 dB', '3 dB', '6 dB', '9 dB', '12 dB', '15 dB', '18 dB', '21 dB'],
  muteMode: ['KEEP', 'OFF', 'ON'],
};
const LOCKED = ['UNLOCKED', 'LOCKED'];
const ONOFF = ['OFF', 'ON'];

type W = World;
const R = (w: W, id: string) => find(w, 'rx', id)!;
const setR = (w: W, id: string, f: (r: ULXD4Q) => ULXD4Q) => upd(w, 'rx', id, f);
const setCh = (w: W, id: string, c: number, p: Partial<RxChannel>, evt?: string) => {
  const n = setR(w, id, (r) => ({ ...r, ch: r.ch.map((x, i) => (i === c ? { ...x, ...p } : x)) }));
  return evt ? mark(n, evt) : n;
};
const setUtil = (w: W, id: string, p: Partial<ULXD4Q['util']>, evt?: string) => {
  const n = setR(w, id, (r) => ({ ...r, util: { ...r.util, ...p } }));
  return evt ? mark(n, evt) : n;
};
const setLock = (w: W, id: string, k: keyof ULXD4Q['util']['lock'], v: boolean) =>
  setR(w, id, (r) => ({ ...r, util: { ...r.util, lock: { ...r.util.lock, [k]: v } } }));

/* ------------------------------ menú de canal ------------------------------ */
export function channelMenu(id: string, c: number): MenuNode<W>[] {
  const ch = (w: W) => R(w, id).ch[c];
  const preset = (k: keyof RxChannel['presets'], label: string, opts: string[]): MenuNode<W> => ({
    kind: 'enum',
    label,
    options: opts,
    get: (w) => ch(w).presets[k],
    set: (w, v) => setCh(w, id, c, { presets: { ...ch(w).presets, [k]: v } }, 'irPresetChanged'),
  });
  return [
    {
      kind: 'submenu',
      label: 'RADIO',
      children: [
        {
          kind: 'number',
          label: 'G:',
          min: 1,
          max: ULXD_G57.groups.length,
          step: 1,
          get: (w) => Math.max(1, ch(w).group),
          set: (w, g) => {
            const f = freqOf(ULXD_G57, g, Math.max(1, ch(w).channel)) ?? ULXD_G57.groups[g - 1][0];
            return setCh(w, id, c, { group: g, channel: Math.max(1, ch(w).channel), freq: f }, 'rxFreqChange');
          },
          format: (v) => String(v).padStart(2, '0'),
        },
        {
          kind: 'number',
          label: 'CH:',
          min: 1,
          max: 16,
          step: 1,
          get: (w) => Math.max(1, ch(w).channel),
          set: (w, k) => {
            const g = Math.max(1, ch(w).group);
            const f = freqOf(ULXD_G57, g, k);
            return f ? setCh(w, id, c, { group: g, channel: k, freq: f }, 'rxFreqChange') : w;
          },
          format: (v) => String(v).padStart(2, '0'),
        },
        {
          kind: 'number',
          label: 'FREQUENCY',
          min: ULXD_G57.min,
          max: ULXD_G57.max,
          step: ULXD_G57.step,
          get: (w) => ch(w).freq,
          set: (w, f) => setCh(w, id, c, { freq: f, ...gchOf(ULXD_G57, f) }, 'rxFreqChange'),
          format: (v) => `${fmtF(v)} MHz`,
        },
        { kind: 'info', label: 'TV:', lines: (w) => [`TV ${tvChannel(ch(w).freq) || '--'}`, `${fmtF(ch(w).freq)} MHz`] },
      ],
    },
    {
      kind: 'submenu',
      label: 'AUDIO',
      children: [
        {
          kind: 'number',
          label: 'GAIN',
          min: -18,
          max: 42,
          step: 1,
          live: true,
          get: (w) => ch(w).gain,
          set: (w, v) => setCh(w, id, c, { gain: v }, 'gainChanged'),
          format: (v) => `${v > 0 ? '+' : ''}${v} dB`,
        },
        {
          kind: 'enum',
          label: 'MUTE',
          options: ONOFF,
          get: (w) => Number(ch(w).mute),
          set: (w, v) => setCh(w, id, c, { mute: v === 1 }, 'rxMuteChanged'),
        },
      ],
    },
    { kind: 'text', label: 'EDIT NAME', maxLen: 8, get: (w) => ch(w).name, set: (w, v) => setCh(w, id, c, { name: v }, 'rxNameChanged') },
    {
      kind: 'submenu',
      label: 'IR PRESETS',
      children: [
        preset('bpPad', 'BP PAD', IR_OPTS.bpPad),
        preset('lock', 'LOCK', IR_OPTS.lock),
        preset('rfPower', 'RF POWER', IR_OPTS.rfPower),
        preset('batt', 'BATT', IR_OPTS.batt),
        preset('bpOffset', 'BP OFFSET', IR_OPTS.offset),
        preset('hhOffset', 'HH OFFSET', IR_OPTS.offset),
        preset('muteMode', 'MUTE MODE', IR_OPTS.muteMode),
      ],
    },
    {
      kind: 'info',
      label: 'BATTERY INFO',
      lines: (w) => {
        const t = w.d.rx[`${id}:${c}`]?.tx ? find(w, 'utx', w.d.rx[`${id}:${c}`].tx!) : null;
        if (!t) return ['-No Tx-'];
        if (t.battKind !== 'SB900') return ['AA: sin datos', 'usar SB900'];
        return [`HEALTH 98%`, `CHARGE ${Math.round(t.battery * 100)}%`, `CYCLES 41`, `TEMP 31°C/88°F`];
      },
    },
  ];
}

/* ------------------------------ DEVICE UTILITIES ------------------------------ */
export function deviceMenu(id: string): MenuNode<W>[] {
  const u = (w: W) => R(w, id).util;
  const lockItem = (k: keyof ULXD4Q['util']['lock'], label: string): MenuNode<W> => ({
    kind: 'enum',
    label,
    options: LOCKED,
    get: (w) => Number(u(w).lock[k]),
    set: (w, v) => mark(setLock(w, id, k, v === 1), 'rxLockChanged'),
  });
  return [
    {
      kind: 'submenu',
      label: 'DEVICE UTILITIES',
      children: [
        {
          kind: 'enum',
          label: 'FREQ DIVERSITY',
          options: ['OFF', '1 + 2', '3 + 4', '1 + 2 / 3 + 4'],
          get: (w) => u(w).freqDiversity,
          set: (w, v) => setUtil(w, id, { freqDiversity: v }),
        },
        {
          kind: 'enum',
          label: 'AUDIO SUMMING',
          options: ['OFF', '1 + 2', '3 + 4', '1 + 2 / 3 + 4', '1 + 2 + 3 + 4'],
          get: (w) => u(w).audioSumming,
          set: (w, v) => setUtil(w, id, { audioSumming: v }),
        },
        {
          kind: 'enum',
          label: 'ENCRYPTION',
          options: ONOFF,
          get: (w) => Number(u(w).encryption),
          set: (w, v) => {
            const on = v === 1;
            const n = setR(w, id, (r) => ({
              ...r,
              util: { ...r.util, encryption: on },
              ch: r.ch.map((x) => ({ ...x, encKey: on ? Math.floor(Math.random() * 1e9) : null })),
            }));
            return log(mark(n, 'encryptionChanged'), `${id}: cifrado ${on ? 'activado' : 'desactivado'}. Hay que volver a hacer SYNC de cada transmisor para que compartan la clave.`, 'warn');
          },
        },
        {
          kind: 'submenu',
          label: 'ADVANCED RF',
          children: [
            {
              kind: 'enum',
              label: 'HIGH DENSITY',
              options: ONOFF,
              get: (w) => Number(u(w).highDensity),
              set: (w, v) => setUtil(w, id, { highDensity: v === 1 }, 'hdChanged'),
            },
            {
              kind: 'enum',
              label: 'ANTENNA BIAS',
              options: ONOFF,
              get: (w) => Number(u(w).bias),
              set: (w, v) => {
                const n = setUtil(w, id, { bias: v === 1 }, 'biasChanged');
                return log(n, `${id}: ANTENNA BIAS ${v ? 'ON' : 'OFF'} — ${v ? 'las antenas activas conectadas a A/B reciben alimentación.' : 'las antenas ACTIVAS conectadas a este receptor se quedan sin alimentación.'}`, v ? 'info' : 'warn');
              },
            },
            {
              kind: 'enum',
              label: 'TV FORMAT',
              options: ['6 MHz', '7 MHz', '8 MHz', '6 MHz JAPAN', 'NO TV'],
              get: (w) => u(w).tvFormat,
              set: (w, v) => setUtil(w, id, { tvFormat: v }),
            },
          ],
        },
        {
          kind: 'submenu',
          label: 'LOCK',
          children: [lockItem('menu', 'MENU'), lockItem('gain', 'GAIN'), lockItem('power', 'POWER'), lockItem('scan', 'SCAN'), lockItem('sync', 'SYNC')],
        },
        {
          kind: 'enum',
          label: 'HOME INFO',
          options: ['Channel Name', 'Frequency', 'Group & Channel'],
          get: (w) => u(w).homeInfo,
          set: (w, v) => setUtil(w, id, { homeInfo: v }),
          live: true,
        },
        {
          kind: 'submenu',
          label: 'DISPLAY',
          children: [
            { kind: 'number', label: 'CONTRAST', min: 1, max: 10, step: 1, live: true, get: (w) => u(w).contrast, set: (w, v) => setUtil(w, id, { contrast: v }), format: String },
            { kind: 'enum', label: 'BRIGHTNESS', options: ['LOW', 'MEDIUM', 'HIGH'], live: true, get: (w) => u(w).brightness, set: (w, v) => setUtil(w, id, { brightness: v }) },
          ],
        },
        {
          kind: 'submenu',
          label: 'NETWORK',
          children: [
            {
              kind: 'enum',
              label: 'CONFIGURATION',
              options: ['SWITCHED', 'REDUNDANT AUDIO', 'SPLIT'],
              get: (w) => u(w).netConfig,
              set: (w, v) => setUtil(w, id, { netConfig: v }),
            },
            {
              kind: 'submenu',
              label: 'SHURE CONTROL',
              children: [
                { kind: 'text', label: 'Dev. ID', maxLen: 8, get: (w) => u(w).deviceId, set: (w, v) => setUtil(w, id, { deviceId: v }, 'devIdChanged') },
                { kind: 'enum', label: 'NETWORK', options: ['Automatic', 'Manual'], get: (w) => u(w).ipMode, set: (w, v) => setUtil(w, id, { ipMode: v }) },
                { kind: 'info', label: 'IP', lines: (w) => [`IP   ${u(w).ip}`, 'SUB  255.255.255.0'] },
              ],
            },
            { kind: 'info', label: 'DANTE', lines: () => ['DANTE DEVICE ID', 'ULXD4Q-RX', 'AUDIO & CNTRL: AUTO'] },
          ],
        },
        { kind: 'info', label: 'TX FW UPDATE', lines: () => ['IR DOWNLOAD', 'Tx FW 2.7.6'] },
        {
          kind: 'submenu',
          label: 'SYSTEM RESET',
          children: [
            {
              kind: 'action',
              label: 'RESTORE DEFAULTS',
              closeAfter: true,
              run: (w) => {
                const n = setR(w, id, (r) => ({
                  ...r,
                  ch: r.ch.map((x) => ({ ...x, gain: 0, mute: false, presets: { ...DEFAULT_PRESETS }, encKey: null })),
                  util: { ...r.util, encryption: false, bias: true, highDensity: false, lock: { menu: false, gain: false, power: false, scan: false, sync: false } },
                  ui: { ...r.ui, message: msg(w, 'DEFAULTS RESTORED', 2000) },
                }));
                return log(mark(n, 'rxReset'), `${id}: valores de fábrica restaurados.`);
              },
            },
          ],
        },
        { kind: 'info', label: 'VERSION', lines: () => ['Model ULXD4Q', `Band ${ULXD_G57.name}`, 'Ver 2.7.6'] },
      ],
    },
  ];
}

/* ------------------------------ scan ------------------------------ */
export function computeScan(w: W, r: ULXD4Q, mode: 0 | 1, chIdx: number) {
  const others = (w2: W) => w2.rx.flatMap((x) => x.ch.map((c, i) => ({ f: c.freq, self: x.id === r.id && i === chIdx })));
  const clear = (f: number) => micNoiseAt(w, f) < -85 && !others(w).some((o) => !o.self && Math.abs(o.f - f) < 0.35);
  if (mode === 0) {
    const g = r.ch[chIdx].group > 0 ? r.ch[chIdx].group : 1;
    const freqs = ULXD_G57.groups[g - 1].filter(clear);
    return [{ group: g, count: freqs.length, freqs }];
  }
  return ULXD_G57.groups
    .map((fs, i) => {
      const freqs = fs.filter((f) => micNoiseAt(w, f) < -85);
      return { group: i + 1, count: freqs.length, freqs };
    })
    .sort((a, b) => b.count - a.count);
}

/* ------------------------------ botones ------------------------------ */
export type RxBtn = 'power' | 'sel' | 'gainUp' | 'gainDown' | 'scan' | 'sync' | 'enter' | 'exit' | 'wheel' | 'push';

export function rxPress(w: W, id: string, btn: RxBtn, arg = 0): W {
  const r = R(w, id);
  const ui = (p: Partial<ULXD4Q['ui']>) => setR(w, id, (x) => ({ ...x, ui: { ...x.ui, ...p } }));
  const locked = () => ui({ message: msg(w, 'LOCKED', 1400) });

  if (btn === 'power') {
    if (r.power && r.util.lock.power) return mark(locked(), 'rxPowerBlocked');
    const n = setR(w, id, (x) => ({
      ...x,
      power: !x.power,
      ui: { ...x.ui, screen: 'home', sel: null, menu: null, scan: null, message: x.power ? null : msg(w, 'ULXD4Q', 1500) },
      ch: x.ch.map((c) => ({ ...c, mute: false })), // un ciclo de encendido quita el mute
    }));
    return log(mark(n, r.power ? 'rxPowerOff' : 'rxPowerOn'), `${id} ${r.power ? 'apagado' : 'encendido'}.`);
  }
  if (!r.power) return w;

  const sel = r.ui.sel ?? 0;
  const root = () => (r.ui.screen === 'dev' ? deviceMenu(id) : channelMenu(id, sel));
  const withMenu = (f: (s: W, rt: MenuNode<W>[]) => { sim: W; menu: typeof r.ui.menu }) => {
    const res = f(w, root());
    // al salir del menú de un canal se vuelve a la pantalla de ese canal; del menú del equipo, al inicio
    const n = setR(res.sim, id, (x) => {
      const back = !res.menu && x.ui.screen === 'chan';
      return { ...x, ui: { ...x.ui, menu: res.menu, screen: res.menu || back ? x.ui.screen : 'home', sel: res.menu || back ? x.ui.sel : null } };
    });
    return res.menu ? n : mark(n, 'rxMenuClose');
  };

  /* ---- scan en curso ---- */
  if (r.ui.scan) {
    const s = r.ui.scan;
    if (btn === 'exit') return ui({ scan: null, message: msg(w, 'SCAN CANCELED', 1200) });
    if (s.phase === 'choose') {
      if (btn === 'wheel') return ui({ scan: { ...s, mode: s.mode === 0 ? 1 : 0 } });
      if (btn === 'scan' || btn === 'enter' || btn === 'push') return mark(ui({ scan: { ...s, phase: 'running', until: w.now + (s.mode ? 3200 : 2200) } }), 'scanStart');
      return w;
    }
    if (s.phase === 'result') {
      if (btn === 'wheel' && s.mode === 1) return ui({ scan: { ...s, cursor: Math.min(Math.max(0, s.cursor + arg), s.results.length - 1) } });
      if (btn === 'enter' || btn === 'push') return deployScan(w, id);
    }
    return w;
  }

  switch (btn) {
    case 'sel': {
      if (r.util.lock.menu) return locked();
      if (r.ui.screen === 'chan' && r.ui.sel === arg) return ui({ screen: 'home', sel: null, menu: null });
      return mark(ui({ screen: 'chan', sel: arg, menu: null }), 'rxSel');
    }
    case 'gainUp':
    case 'gainDown': {
      if (r.util.lock.gain) return locked();
      const ch = r.ch[arg];
      if (ch.mute) return setCh(w, id, arg, { flash: msg(w, 'Rx MUTED', 1200) });
      const g = Math.max(-18, Math.min(42, ch.gain + (btn === 'gainUp' ? 1 : -1)));
      return setCh(w, id, arg, { gain: g, flash: msg(w, `GAIN ${g > 0 ? '+' : ''}${g}`, 1200) }, 'gainChanged');
    }
    case 'scan': {
      if (r.util.lock.scan) return locked();
      return mark(ui({ scan: { phase: 'choose', mode: 1, ch: sel, until: 0, results: [], cursor: 0 }, menu: null, screen: 'home' }), 'scanOpen');
    }
    case 'sync':
      // cada canal tiene su propio botón SYNC
      return rxSync(w, id, arg);
    case 'wheel':
      if (r.ui.menu) return withMenu((s, rt) => menuRotate(s, rt, r.ui.menu!, arg));
      return w;
    case 'push':
    case 'enter':
      if (r.ui.menu) return withMenu((s, rt) => menuEnter(s, rt, r.ui.menu!, btn === 'push' ? 'push' : 'enter'));
      if (r.util.lock.menu) return locked();
      if (r.ui.screen === 'chan') return mark(ui({ menu: openMenu() }), 'rxChanMenu');
      if (btn === 'push') return mark(ui({ screen: 'dev', menu: openMenu() }), 'rxMenuOpen');
      return w;
    case 'exit':
      if (r.ui.menu) return withMenu((s, rt) => menuBack(s, rt, r.ui.menu!));
      if (r.ui.screen === 'chan') return ui({ screen: 'home', sel: null });
      if (r.util.lock.menu) {
        // para desbloquear: EXIT → elegir UNLOCKED → ENTER
        return ui({ screen: 'dev', menu: { stack: [0, 4], cursor: 0, edit: { value: 1, orig: 1, pos: 0 } } });
      }
      return w;
  }
  return w;
}

function deployScan(w: W, id: string): W {
  const r = R(w, id);
  const s = r.ui.scan!;
  const pick = s.results[s.mode === 1 ? s.cursor : 0];
  if (!pick || pick.count === 0) return setR(w, id, (x) => ({ ...x, ui: { ...x.ui, scan: null, message: msg(w, 'NO FREQUENCIES', 2000) } }));
  let n = w;
  if (s.mode === 0) {
    const f = pick.freqs[0];
    n = setCh(n, id, s.ch, { freq: f, ...gchOf(ULXD_G57, f) }, 'scanDeployed');
    n = log(n, `${id} canal ${s.ch + 1}: CHANNEL SCAN asignó ${fmtF(f)} MHz. Falta sincronizar el transmisor (SYNC).`, 'ok');
  } else {
    // GROUP SCAN: asigna canales del grupo a este receptor y a los demás receptores en red
    const targets = [r, ...n.rx.filter((x) => x.id !== id && n.d.online[x.id] && x.power)];
    let k = 0;
    for (const t of targets)
      for (let c = 0; c < 4 && k < pick.freqs.length; c++, k++) {
        const f = pick.freqs[k];
        n = setCh(n, t.id, c, { freq: f, ...gchOf(ULXD_G57, f) });
      }
    n = mark(n, 'scanDeployed');
    n = log(
      n,
      `GROUP SCAN: grupo ${pick.group} (${pick.count} frecuencias libres) asignado a ${targets.map((t) => t.id).join(' y ')}${targets.length > 1 ? ' por la red' : ''}. Ahora hay que sincronizar cada transmisor.`,
      'ok',
    );
  }
  return setR(n, id, (x) => ({ ...x, ui: { ...x.ui, scan: null, message: msg(n, 'DEPLOYED', 1800) } }));
}

/** SYNC IR: del receptor (canal c) al transmisor que está frente a la ventana IR */
export function rxSync(w: W, id: string, c: number): W {
  const r = R(w, id);
  if (r.util.lock.sync) return setR(w, id, (x) => ({ ...x, ui: { ...x.ui, message: msg(w, 'LOCKED', 1400) } }));
  let n = setR(w, id, (x) => ({ ...x, ui: { ...x.ui, irUntil: w.now + 1200, syncCh: c } }));
  const tx = w.held ? find(w, 'utx', w.held) : undefined;
  const fail = (why: string) =>
    log(mark(setR(n, id, (x) => ({ ...x, ui: { ...x.ui, message: msg(w, 'SYNC FAILED', 2000) } })), 'syncFail'), `SYNC falló en ${id} canal ${c + 1}: ${why}`, 'bad');
  if (!tx) return fail('no hay ningún transmisor de micrófono frente a la ventana IR. Agarrá uno de la bandeja y apuntalo al receptor.');
  if (w.ir?.unit !== id) return fail(`el ${tx.label} no está frente a la ventana IR de ${id}.`);
  if (!tx.power) return fail(`el ${tx.label} está apagado.`);
  const ch = r.ch[c];
  const p = ch.presets;
  const rf: (UlxdRfPower | null)[] = [null, 'Nm', 'Lo', 'Hi'];
  const lock = IR_OPTS.lock[p.lock];
  n = upd(n, 'utx', tx.id, (t) => ({
    ...t,
    freq: ch.freq,
    group: ch.group,
    channel: ch.channel,
    name: ch.name,
    encKey: r.util.encryption ? ch.encKey : null,
    rfPower: rf[p.rfPower] ?? t.rfPower,
    pad: p.bpPad === 0 ? t.pad : p.bpPad === 1 ? 0 : -12,
    offset: (t.kind === 'ULXD1' ? p.bpOffset : p.hhOffset) === 0 ? t.offset : ((t.kind === 'ULXD1' ? p.bpOffset : p.hhOffset) - 1) * 3,
    aaType: p.batt === 0 ? t.aaType : (['Alkaline', 'NiMH', 'Lithium'] as const)[p.batt - 1],
    muteMode: p.muteMode === 0 ? t.muteMode : p.muteMode === 2,
    menuLock: lock === 'KEEP' ? t.menuLock : lock === 'Menu' || lock === 'All',
    powerLock: lock === 'KEEP' ? t.powerLock : lock === 'Power' || lock === 'All',
    menu: null,
    message: msg(w, 'SYNC SUCCESS', 2000),
  }));
  n = setR(n, id, (x) => ({ ...x, ui: { ...x.ui, message: msg(w, 'SYNC SUCCESS!', 2000) } }));
  return log(mark(n, 'syncOk'), `SYNC OK: ${tx.label} → ${id} canal ${c + 1} (${ch.name}, ${fmtF(ch.freq)} MHz).`, 'ok');
}

/** avanza el scan (lo llama el reloj) */
export function rxTick(w: W, r: ULXD4Q): ULXD4Q {
  let ui = r.ui;
  if (ui.message && ui.message.until < w.now) ui = { ...ui, message: null };
  if (ui.scan?.phase === 'running' && w.now >= ui.scan.until) {
    ui = { ...ui, scan: { ...ui.scan, phase: 'result', results: computeScan(w, r, ui.scan.mode, ui.scan.ch), cursor: 0 } };
  }
  const ch = r.ch.some((c) => c.flash && c.flash.until < w.now) ? r.ch.map((c) => (c.flash && c.flash.until < w.now ? { ...c, flash: null } : c)) : r.ch;
  return ui === r.ui && ch === r.ch ? r : { ...r, ui, ch };
}
