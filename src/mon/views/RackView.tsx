import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMon } from '../context';
import { canConnectMon, isMonUsed, monPeer, monPortsOf } from '../model/cabling';
import type { MonCableKind, MonPort } from '../model/types';

import { RackDevices, type JackProps } from './RackDevices';

type Filter = 'all' | MonCableKind;

const KIND_COLOR: Record<MonCableKind, string> = {
  GIGAACE: '#b87aff',
  DX: '#38bdf8',
  DANTE: '#fb923c',
  NET: '#3fb950',
  BNC: '#facc15',
  XLR: '#58a6ff',
};

const FILTERS: [Filter, string, string][] = [
  ['all', 'Todos', '#e6edf3'],
  ['GIGAACE', 'gigaACE', KIND_COLOR.GIGAACE],
  ['DX', 'DX Link', KIND_COLOR.DX],
  ['DANTE', 'Dante', KIND_COLOR.DANTE],
  ['NET', 'Red / Ctrl', KIND_COLOR.NET],
  ['BNC', 'Wordclock', KIND_COLOR.BNC],
];

/** Conector físico EtherCon / RJ45 / BNC fiel al hardware A&H */
function PortGlyph({ kind, used, ether }: { kind: MonCableKind; used: boolean; ether?: boolean }) {
  if (kind === 'BNC') {
    return (
      <span className={`hw-bnc ${used ? 'used' : ''}`}>
        <i />
      </span>
    );
  }
  if (kind === 'NET' && !ether) {
    return (
      <span className={`hw-rj45 ${used ? 'used' : ''}`}>
        <i />
      </span>
    );
  }
  // EtherCon locking shell (gigaACE / DX / Dante)
  return (
    <span className={`hw-ethercon ${used ? 'used' : ''}`} style={{ '--ec': KIND_COLOR[kind] } as React.CSSProperties}>
      <i />
    </span>
  );
}

export function RackView() {
  const { w, dispatch } = useMon();
  const [pick, setPick] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [hoverPort, setHoverPort] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState(false);
  const [hidden, setHidden] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ports = monPortsOf(w);
  const port = (id: string) => ports.find((p) => p.id === id)!;
  const pickPort = pick ? (ports.find((p) => p.id === pick) ?? null) : null;

  const [lines, setLines] = useState<{ d: string; c: string; key: string; a: string; b: string; kind: MonCableKind }[]>([]);

  useEffect(() => {
    if (!pick) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick]);

  const counts: Record<Filter, number> = { all: w.cables.length, GIGAACE: 0, DX: 0, DANTE: 0, NET: 0, BNC: 0, XLR: 0 };
  for (const c of w.cables) {
    const k = ports.find((p) => p.id === c.a)?.kind;
    if (k) counts[k] += 1;
  }

  useLayoutEffect(() => {
    const el = box.current!;
    const calc = () => {
      const rack = el.querySelector<HTMLElement>('.mr-rack')!;
      rack.style.setProperty('--rack-scale', String(rack.clientWidth / 1200));
      const r0 = el.getBoundingClientRect();
      const pos = (id: string) => {
        const n = el.querySelector<HTMLElement>(`[data-mport="${CSS.escape(id)}"]`);
        if (!n) return null;
        const r = (n.firstElementChild ?? n).getBoundingClientRect();
        return { x: r.left + r.width / 2 - r0.left - el.clientLeft, y: r.top + r.height / 2 - r0.top - el.clientTop };
      };
      const out: typeof lines = [];
      for (const c of w.cables) {
        const a = pos(c.a);
        const b = pos(c.b);
        if (!a || !b) continue;
        const kind = ports.find((p) => p.id === c.a)?.kind ?? 'NET';
        const sag = Math.min(72, 16 + Math.abs(a.x - b.x) * 0.1 + Math.abs(a.y - b.y) * 0.06);
        out.push({
          d: `M${a.x},${a.y} C${a.x},${a.y + sag} ${b.x},${b.y + sag} ${b.x},${b.y}`,
          c: KIND_COLOR[kind],
          key: c.a + c.b,
          a: c.a,
          b: c.b,
          kind,
        });
      }
      setLines(out);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.cables, flipped, zoom]);

  const onPortClick = (p: MonPort) => {
    if (pick === p.id) return setPick(null);
    if (!pick) {
      if (isMonUsed(w, p.id)) return dispatch({ type: 'cable/remove', port: p.id });
      return setPick(p.id);
    }
    dispatch({ type: 'cable/add', a: pick, b: p.id });
    setPick(null);
  };

  const jack = ({ id, ctl, short, ether }: JackProps) => {
    const p = port(id);
    if (!p) return null;
    const used = isMonUsed(w, p.id);
    const to = monPeer(w, p.id);
    const isCompat = !!pickPort && pickPort.id !== p.id && !canConnectMon(pickPort, p);
    const isIncompat = !!pickPort && pickPort.id !== p.id && !!canConnectMon(pickPort, p);
    const isHi = !!hoverPort && (hoverPort === p.id || to === hoverPort);
    return (
      <button
        className={`mr-hwjack ${used ? 'used' : ''} ${pick === p.id ? 'pick' : ''} ${isCompat ? 'compat' : ''} ${isIncompat ? 'incompat' : ''} ${isHi ? 'hi' : ''}`}
        data-mport={p.id}
        aria-label={p.dev + ' · ' + p.label}
        data-ctl={ctl}
        title={to ? `${p.dev} · ${p.label} ↔ ${to} (clic para desconectar)` : `${p.dev} · ${p.label} (${p.kind})`}
        onMouseEnter={() => setHoverPort(p.id)}
        onMouseLeave={() => setHoverPort(null)}
        onClick={() => onPortClick(p)}
      >
        <PortGlyph ether={ether} kind={p.kind} used={used} />
        <span>{short ?? p.label}</span>
      </button>
    );
  };

  const activeTrace = hoverPort ? monPeer(w, hoverPort) : null;

  return (
    <div className={'mr-wrap' + (zoom ? ' rack-zoom' : '')} ref={box}>
      <div className="rb-toolbar">
        <div className="rb-filters">
          {FILTERS.map(([k, lbl, col]) => (
            <button
              key={k}
              className={`rb-pill ${filter === k ? 'act' : ''}`}
              onClick={() => {
                setFilter(k);
                setHidden(false);
              }}
            >
              <i style={{ background: col }} />
              {lbl}
              <b>{counts[k]}</b>
            </button>
          ))}
          <button className="rb-pill" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>
            {hidden ? 'Mostrar cables' : 'Ocultar cables'}
          </button>
          <button className="rb-pill" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            {zoom ? 'Ajustar al ancho' : 'Lupa +'}
          </button>
        </div>
        <div className="rb-hint">
          {pick && pickPort ? (
            <b className="pickhint">
              Conectando {pickPort.id} ({pickPort.kind}) → elegí un puerto resaltado · Esc para cancelar
            </b>
          ) : activeTrace && hoverPort ? (
            <span className="trace-hint">
              Traza: <b>{hoverPort}</b> ↔ <b>{activeTrace}</b>
            </span>
          ) : (
            <span className="muted small">
              Uní dos puertos libres o tocá uno ocupado para desconectar. Hacé clic en un XLR para ver el patch y PAFL. Esc
              cancela.
            </span>
          )}
        </div>
      </div>

      <div className="mr-grid">
        <div className="mr-rack">
          {/* ============ S5000 REAR LINK STRIP ============ */}
          <div className="hw-unit s5rear" data-ctl="s5000.unit">
            <div className="hw-ear" />
            <div className="hw-face">
              <div className="hw-plate-title">
                <b>ALLEN&amp;HEATH</b>
                <span>dLive S5000 · Rear Panel (Surface Links)</span>
              </div>
              <div className="hw-box">
                <small>gigaACE LINK</small>
                <div className="hw-jrow">
                  {jack({ id: 'S5000:gaceA', short: 'A', ctl: 'dm0.gace' })}
                  {jack({ id: 'S5000:gaceB', short: 'B', ctl: 'dm0.gace' })}
                </div>
              </div>
              <div className="hw-box">
                <small>NETWORK</small>
                {jack({ id: 'S5000:net', short: 'RJ45' })}
              </div>
              <div className="hw-box">
                <small>WORDCLOCK</small>
                {jack({ id: 'S5000:wcIn', short: 'IN' })}
              </div>
              <div className="hw-jrow">
                {(['A', 'B'] as const).map((psu) => (
                  <button
                    key={psu}
                    className={'hw-iec ' + ((psu === 'A' ? w.surface.powerA : w.surface.powerB) ? 'on' : '')}
                    onClick={() => dispatch({ type: 'surface/power', psu })}
                  >
                    <span className="hw-iec-sock" />
                    <small>PSU {psu}</small>
                  </button>
                ))}
              </div>
              <span
                className={`mr-badge ${w.d.surfaceStatus === 'redundant' ? 'ok' : w.d.surfaceStatus === 'single' ? 'warn' : 'bad'}`}
              >
                {w.d.surfaceStatus === 'redundant' ? 'A+B OK' : w.d.surfaceStatus === 'single' ? 'SINGLE' : 'NO LINK'}
              </span>
            </div>
            <div className="hw-ear" />
          </div>

          <RackDevices
            jack={jack}
            flipped={flipped}
            flip={(id) => {
              setPick(null);
              setHoverPort(null);
              setFlipped((prev) => ({ ...prev, [id]: !prev[id] }));
            }}
          />
        </div>

        {/* Columna derecha: equipos externos */}
        <div className="mr-ext">
          <div className="ext">
            <b>FOH · Split digital (gigaACE)</b>
            <small className={w.d.fohControl ? 'ok-text' : 'muted'}>Control desde laptop {w.d.fohControl ? '✓' : '—'}</small>
            <div className="hw-jrow">
              {jack({ id: 'FOH:gaceA', short: 'FOH A' })}
              {jack({ id: 'FOH:gaceB', short: 'FOH B' })}
            </div>
          </div>
          <div className="ext">
            <b>Dante · redes PRI y SEC</b>
            <div className="hw-jrow">
              {jack({ id: 'DSWITCH:p1', short: 'PRI' })}
              {jack({ id: 'DSWITCH:p2', short: 'SEC' })}
            </div>
          </div>
          <div className="ext">
            <b>Laptop · Control</b>
            <small className={w.d.danteControl ? 'ok-text' : 'muted'}>
              Dante {w.d.danteControl ? '✓' : '—'} · DM0 {w.d.rackControl ? '✓' : '—'}
            </small>
            <div className="hw-jrow">{jack({ id: 'LAPTOP:ctrl', short: 'CTRL' })}</div>
          </div>
          <div className="ext">
            <b>Switch Control (TCP/IP)</b>
            <div className="hw-jrow">
              {jack({ id: 'NETSW:p1', short: 'SW 1' })}
              {jack({ id: 'NETSW:p2', short: 'SW 2' })}
              {jack({ id: 'NETSW:p3', short: 'SW 3' })}
            </div>
          </div>
          <div className="ext" data-ctl="dm0.clock">
            <b>Generador Word Clock</b>
            <div className="hw-jrow">
              {jack({ id: 'CLOCK:wcOut', short: 'OUT' })}
              <select
                className="mr-select"
                aria-label="Frecuencia Word Clock"
                value={w.env.wordClockRate}
                onChange={(e) => dispatch({ type: 'clock/rate', rate: e.target.value === '96' ? 96 : 48 })}
              >
                <option value={96}>96 kHz</option>
                <option value={48}>48 kHz</option>
              </select>
            </div>
          </div>
          <button className="btn small full" onClick={() => dispatch({ type: 'cable/clearAll' })}>
            Desconectar todo (desde cero)
          </button>
        </div>
      </div>

      <svg className="cables">
        {lines.map((l) => {
          const isHi = !!hoverPort && (l.a === hoverPort || l.b === hoverPort);
          const visible = (!hidden && (filter === 'all' || l.kind === filter)) || isHi;
          if (!visible) return null;
          const dim = (!!hoverPort && !isHi) || (!!pick && !isHi);
          return <path key={l.key} d={l.d} stroke={l.c} className={isHi ? 'hi' : dim ? 'dim' : ''} />;
        })}
      </svg>
    </div>
  );
}
