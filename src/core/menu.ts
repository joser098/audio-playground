/**
 * Motor genérico de menús por LCD, reutilizable por cualquier equipo
 * (receptores, transmisores, bodypacks, consolas...).
 * S = tipo del estado global sobre el que leen/escriben los ítems.
 */
export interface EditState {
  value: number | string;
  pos: number;
  orig?: number | string;
}

export interface MenuState {
  stack: number[];
  cursor: number;
  edit: EditState | null;
}

export type MenuNode<S> =
  | { kind: 'submenu'; label: string; children: MenuNode<S>[] }
  | {
      kind: 'number';
      label: string;
      min: number;
      max: number;
      step: number;
      get: (s: S) => number;
      set: (s: S, v: number) => S;
      format: (v: number) => string;
      live?: boolean;
    }
  | { kind: 'enum'; label: string; options: string[]; get: (s: S) => number; set: (s: S, v: number) => S; live?: boolean }
  | { kind: 'text'; label: string; maxLen: number; get: (s: S) => string; set: (s: S, v: string) => S }
  | { kind: 'action'; label: string; run: (s: S) => S; closeAfter?: boolean }
  | { kind: 'info'; label: string; lines: (s: S) => string[] };

export const CHARSET = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.';
export const openMenu = (): MenuState => ({ stack: [], cursor: 0, edit: null });

export function listAt<S>(root: MenuNode<S>[], stack: number[]): MenuNode<S>[] {
  let list = root;
  for (const i of stack) {
    const n = list[i];
    if (n && n.kind === 'submenu') list = n.children;
  }
  return list;
}

const cur = <S>(root: MenuNode<S>[], m: MenuState) => listAt(root, m.stack)[m.cursor];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const roundStep = (v: number, step: number) => Math.round(Math.round(v / step) * step * 1000) / 1000;

export type MenuResult<S> = { sim: S; menu: MenuState | null };

export function menuRotate<S>(s: S, root: MenuNode<S>[], m: MenuState, dir: number): MenuResult<S> {
  const node = cur(root, m);
  if (m.edit && node) {
    const e = m.edit;
    switch (node.kind) {
      case 'number': {
        const v = clamp(roundStep(Number(e.value) + dir * node.step, node.step), node.min, node.max);
        return { sim: node.live ? node.set(s, v) : s, menu: { ...m, edit: { ...e, value: v } } };
      }
      case 'enum': {
        const n = node.options.length;
        const v = (Number(e.value) + dir + n) % n;
        return { sim: node.live ? node.set(s, v) : s, menu: { ...m, edit: { ...e, value: v } } };
      }
      case 'text': {
        const chars = String(e.value).split('');
        const ci = Math.max(0, CHARSET.indexOf(chars[e.pos] ?? ' '));
        chars[e.pos] = CHARSET[(ci + dir + CHARSET.length) % CHARSET.length];
        return { sim: s, menu: { ...m, edit: { ...e, value: chars.join('') } } };
      }
      default:
        return { sim: s, menu: m };
    }
  }
  const len = listAt(root, m.stack).length;
  return { sim: s, menu: { ...m, cursor: (m.cursor + dir + len) % len } };
}

/** ENTER / presionar la rueda */
export function menuEnter<S>(s: S, root: MenuNode<S>[], m: MenuState, mode: 'enter' | 'push' = 'enter'): MenuResult<S> {
  const node = cur(root, m);
  if (!node) return { sim: s, menu: m };
  if (m.edit) {
    const e = m.edit;
    switch (node.kind) {
      case 'number':
        return { sim: node.set(s, Number(e.value)), menu: { ...m, edit: null } };
      case 'enum':
        return { sim: node.set(s, Number(e.value)), menu: { ...m, edit: null } };
      case 'text':
        // la rueda avanza de carácter; ENTER guarda directamente
        if (mode === 'push' && e.pos < node.maxLen - 1) return { sim: s, menu: { ...m, edit: { ...e, pos: e.pos + 1 } } };
        return { sim: node.set(s, String(e.value).trim()), menu: { ...m, edit: null } };
      default:
        return { sim: s, menu: { ...m, edit: null } };
    }
  }
  switch (node.kind) {
    case 'submenu':
      return { sim: s, menu: { stack: [...m.stack, m.cursor], cursor: 0, edit: null } };
    case 'number':
    case 'enum': {
      const v = node.get(s);
      return { sim: s, menu: { ...m, edit: { value: v, orig: v, pos: 0 } } };
    }
    case 'text': {
      const v = node.get(s).toUpperCase().padEnd(node.maxLen, ' ').slice(0, node.maxLen);
      return { sim: s, menu: { ...m, edit: { value: v, orig: v, pos: 0 } } };
    }
    case 'info':
      return { sim: s, menu: { ...m, edit: { value: 0, pos: 0 } } };
    case 'action': {
      const sim = node.run(s);
      return { sim, menu: node.closeAfter ? null : m };
    }
  }
}

export function menuBack<S>(s: S, root: MenuNode<S>[], m: MenuState): MenuResult<S> {
  if (m.edit) {
    const node = cur(root, m);
    if (node?.kind === 'text' && m.edit.pos > 0) return { sim: s, menu: { ...m, edit: { ...m.edit, pos: m.edit.pos - 1 } } };
    let sim = s;
    if (node && (node.kind === 'number' || node.kind === 'enum') && node.live && m.edit.orig !== undefined)
      sim = node.set(s, Number(m.edit.orig));
    return { sim, menu: { ...m, edit: null } };
  }
  if (m.stack.length === 0) return { sim: s, menu: null };
  return { sim: s, menu: { stack: m.stack.slice(0, -1), cursor: m.stack[m.stack.length - 1], edit: null } };
}

export interface MenuView {
  title: string;
  rows: { label: string; selected: boolean; sub: boolean; value?: string }[];
  edit: null | { label: string; value: string; textPos?: number; lines?: string[] };
}

function valueOf<S>(s: S, n: MenuNode<S>): string | undefined {
  switch (n.kind) {
    case 'number':
      return n.format(n.get(s));
    case 'enum':
      return n.options[n.get(s)];
    case 'text':
      return n.get(s) || '—';
    default:
      return undefined;
  }
}

export function menuView<S>(s: S, root: MenuNode<S>[], m: MenuState, rootTitle = 'MENU'): MenuView {
  const parts: string[] = [];
  let list = root;
  for (const i of m.stack) {
    const n = list[i];
    parts.push(n.label);
    if (n.kind === 'submenu') list = n.children;
  }
  const node = list[m.cursor];
  let edit: MenuView['edit'] = null;
  if (m.edit && node) {
    const v = m.edit.value;
    if (node.kind === 'number') edit = { label: node.label, value: node.format(Number(v)) };
    else if (node.kind === 'enum') edit = { label: node.label, value: node.options[Number(v)] };
    else if (node.kind === 'text') edit = { label: node.label, value: String(v), textPos: m.edit.pos };
    else if (node.kind === 'info') edit = { label: node.label, value: '', lines: node.lines(s) };
  }
  return {
    title: parts.join(' › ') || rootTitle,
    rows: list.map((n, i) => ({ label: n.label, selected: i === m.cursor, sub: n.kind === 'submenu', value: valueOf(s, n) })),
    edit,
  };
}

export const isEditing = (m: MenuState | null) => !!m?.edit;
