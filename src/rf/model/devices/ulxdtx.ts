/**
 * ULXD1 (bodypack) / ULXD2 (de mano).
 * Botones según manual: exit (atrás) · enter (entrar/confirmar) · ▼▲ (navegar/cambiar).
 * Bloqueos: MENU LOCK se destraba presionando ENTER 4 veces (UTILITY > LOCK > MENU UNLOCK).
 */
import { menuBack, menuEnter, menuRotate, openMenu, type MenuNode } from '../../../core/menu';
import { ULXD_G57, fmtF, freqOf, gchOf } from '../bands';
import type { UlxdRfPower, UlxdTx, World } from '../types';
import { find, log, mark, msg, upd } from '../world';

type W = World;
const T = (w: W, id: string) => find(w, 'utx', id)!;
const setT = (w: W, id: string, p: Partial<UlxdTx>, evt?: string) => {
  const n = upd(w, 'utx', id, (t) => ({ ...t, ...p }));
  return evt ? mark(n, evt) : n;
};
const RF: UlxdRfPower[] = ['Lo', 'Nm', 'Hi'];
const AA = ['Alkaline', 'NiMH', 'Lithium'] as const;

export function txMenu(id: string, kind: UlxdTx['kind']): MenuNode<W>[] {
  const t = (w: W) => T(w, id);
  const radio: MenuNode<W> = {
    kind: 'submenu',
    label: 'RADIO',
    children: [
      {
        kind: 'number',
        label: 'G:',
        min: 1,
        max: ULXD_G57.groups.length,
        step: 1,
        get: (w) => Math.max(1, t(w).group),
        set: (w, g) => {
          const f = freqOf(ULXD_G57, g, Math.max(1, t(w).channel)) ?? t(w).freq;
          return setT(w, id, { group: g, freq: f, channel: Math.max(1, t(w).channel) }, 'txFreqChange');
        },
        format: (v) => String(v).padStart(2, '0'),
      },
      {
        kind: 'number',
        label: 'CH:',
        min: 1,
        max: 16,
        step: 1,
        get: (w) => Math.max(1, t(w).channel),
        set: (w, c) => {
          const f = freqOf(ULXD_G57, Math.max(1, t(w).group), c);
          return f ? setT(w, id, { channel: c, freq: f }, 'txFreqChange') : w;
        },
        format: (v) => String(v).padStart(2, '0'),
      },
      {
        kind: 'number',
        label: 'FREQ',
        min: ULXD_G57.min,
        max: ULXD_G57.max,
        step: ULXD_G57.step,
        get: (w) => t(w).freq,
        set: (w, f) => setT(w, id, { freq: f, ...gchOf(ULXD_G57, f) }, 'txFreqChange'),
        format: fmtF,
      },
      {
        kind: 'enum',
        label: 'RF POWER',
        options: ['Lo 1mW', 'Nm 10mW', 'Hi 20mW'],
        get: (w) => RF.indexOf(t(w).rfPower),
        set: (w, v) => setT(w, id, { rfPower: RF[v] }, 'txRfPowerChanged'),
      },
    ],
  };
  const items: MenuNode<W>[] = [radio];
  if (kind === 'ULXD1')
    items.push({
      kind: 'enum',
      label: 'INPUT PAD',
      options: ['0 dB', '-12 dB'],
      get: (w) => (t(w).pad === 0 ? 0 : 1),
      set: (w, v) => setT(w, id, { pad: v ? -12 : 0 }, 'txPadChanged'),
    });
  items.push({
    kind: 'submenu',
    label: 'UTILITY',
    children: [
      {
        kind: 'number',
        label: 'MIC.OFFSET',
        min: 0,
        max: 21,
        step: 3,
        get: (w) => t(w).offset,
        set: (w, v) => setT(w, id, { offset: v }, 'txOffsetChanged'),
        format: (v) => `+${v} dB`,
      },
      {
        kind: 'enum',
        label: 'MUTE MODE',
        options: ['OFF', 'ON'],
        get: (w) => Number(t(w).muteMode),
        set: (w, v) => setT(w, id, { muteMode: v === 1, muted: false }, 'txMuteModeChanged'),
      },
      {
        kind: 'enum',
        label: 'LOCK',
        options: ['NONE', 'MENU LOCK', 'POWER LOCK', 'ALL'],
        get: (w) => (t(w).menuLock ? 1 : 0) + (t(w).powerLock ? 2 : 0),
        set: (w, v) => setT(w, id, { menuLock: v === 1 || v === 3, powerLock: v >= 2 }, 'txLockChanged'),
      },
      {
        kind: 'submenu',
        label: 'BATTERY',
        children: [
          {
            kind: 'enum',
            label: 'SET.AA.TYPE',
            options: [...AA],
            get: (w) => AA.indexOf(t(w).aaType),
            set: (w, v) => setT(w, id, { aaType: AA[v] }),
          },
          {
            kind: 'info',
            label: 'BATT. STATS',
            lines: (w) =>
              t(w).battKind === 'SB900' ? [`CHARGE ${Math.round(t(w).battery * 100)}%`, 'HEALTH 98%', 'CYCLES 41'] : ['AA', `${t(w).aaType}`],
          },
        ],
      },
    ],
  });
  return items;
}

export type TxBtn = 'power' | 'up' | 'down' | 'enter' | 'exit';

export function txPress(w: W, id: string, btn: TxBtn): W {
  const t = T(w, id);
  if (btn === 'power') {
    if (!t.power) {
      if (t.battery <= 0) return log(w, `${t.label}: sin batería. Cargala o cambiá las pilas.`, 'warn');
      return log(mark(setT(w, id, { power: true, muted: false, homeView: 0, message: msg(w, t.name || t.kind, 1400) }), 'txPowerOn'), `${t.label} encendido.`);
    }
    if (t.muteMode) {
      const m = !t.muted;
      return setT(w, id, { muted: m, message: msg(w, m ? 'AUDIO MUTED' : 'AUDIO ON', 1400) }, 'txMuteToggled');
    }
    if (t.powerLock) return log(setT(w, id, { message: msg(w, 'LOCKED', 1400) }, 'txPowerBlocked'), `${t.label}: el encendido está bloqueado (POWER LOCK).`, 'warn');
    return log(mark(setT(w, id, { power: false, menu: null, message: null }), 'txPowerOff'), `${t.label} apagado.`);
  }
  if (!t.power) return w;
  const root = txMenu(id, t.kind);
  const apply = (r: { sim: W; menu: UlxdTx['menu'] }) => upd(r.sim, 'utx', id, (x) => ({ ...x, menu: r.menu }));

  if (!t.menu) {
    if (btn === 'up' || btn === 'down') return setT(w, id, { homeView: (t.homeView + (btn === 'up' ? 1 : 2)) % 3 });
    if (btn === 'enter') {
      if (t.menuLock) {
        const p = t.unlockPresses + 1;
        if (p >= 4) return log(setT(w, id, { menuLock: false, unlockPresses: 0, message: msg(w, 'MENU UNLOCK', 1600) }, 'txMenuUnlocked'), `${t.label}: menú desbloqueado.`, 'info');
        return setT(w, id, { unlockPresses: p, message: msg(w, 'LOCKED', 1200) }, 'txMenuBlocked');
      }
      return setT(w, id, { menu: openMenu() }, 'txMenuOpen');
    }
    return w;
  }
  switch (btn) {
    // ▲ sube en la lista, pero al editar un valor lo aumenta
    case 'up':
      return apply(menuRotate(w, root, t.menu, t.menu.edit ? 1 : -1));
    case 'down':
      return apply(menuRotate(w, root, t.menu, t.menu.edit ? -1 : 1));
    case 'enter':
      return apply(menuEnter(w, root, t.menu, 'push'));
    case 'exit':
      return apply(menuBack(w, root, t.menu));
  }
  return w;
}

export function txTick(w: W, t: UlxdTx): UlxdTx {
  if (t.message && t.message.until < w.now) return { ...t, message: null };
  return t;
}
