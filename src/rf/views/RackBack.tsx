import { PA805Drawing, UA874Drawing } from '../components/Antennas';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSim } from '../components/parts';
import { canConnect, isUsed, peer, portsOf } from '../model/cabling';
import type { Port } from '../model/types';

function Iec({ out }: { out?: boolean }) {
  return (
    <div className="r-iec" data-ctl="port.iec">
      <i className={out ? 'out' : ''} />
      <span className="r-silk">{out ? 'AC out' : 'AC in'}</span>
    </div>
  );
}

function LoopOut() {
  return (
    <div className="r-box" data-ctl="port.loop">
      <span className="r-silk">loop out</span>
      <div className="col"><span className="r-trs">L</span><span className="r-trs">R</span></div>
    </div>
  );
}

type Filter = 'all' | 'RF' | 'AUDIO' | 'NET';
const KIND_COLOR: Record<string, string> = { BNC: '#e3b341', 'XLR-OUT': '#58a6ff', 'XLR-IN': '#58a6ff', RJ45: '#3fb950' };
const kindGroup = (kind: string): Exclude<Filter, 'all'> =>
  kind === 'BNC' ? 'RF' : kind === 'RJ45' ? 'NET' : 'AUDIO';

/** Panel trasero: clic en un conector y luego en otro para cablear; clic en uno ocupado para desconectar. */
export function RackBack() {
  const { w, dispatch } = useSim();
  const [pick, setPick] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [hoverPort, setHoverPort] = useState<string | null>(null);
  const ports = portsOf(w);
  const by = (dev: string) => ports.filter((p) => p.dev === dev);
  const port = (dev: string, name: string) => ports.find((p) => p.dev === dev && p.name === name)!;
  const pickPort = pick ? ports.find((p) => p.id === pick) ?? null : null;
  const box = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<{ d: string; c: string; key: string; a: string; b: string; grp: Exclude<Filter, 'all'> }[]>([]);

  useEffect(() => {
    if (!pick) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick]);

  const counts = { all: w.cables.length, RF: 0, AUDIO: 0, NET: 0 };
  for (const c of w.cables) {
    const k = ports.find((p) => p.id === c.a)?.kind ?? 'BNC';
    counts[kindGroup(k)] += 1;
  }

  useLayoutEffect(() => {
    const el = box.current!;
    const calc = () => {
      const r0 = el.getBoundingClientRect();
      const pos = (id: string) => {
        const n = el.querySelector<HTMLElement>(`[data-port="${CSS.escape(id)}"]`);
        if (!n) return null;
        const r = n.getBoundingClientRect();
        return { x: r.left + r.width / 2 - r0.left, y: r.top + r.height / 2 - r0.top };
      };
      const out: typeof lines = [];
      for (const c of w.cables) {
        const a = pos(c.a);
        const b = pos(c.b);
        if (!a || !b) continue;
        const kind = ports.find((p) => p.id === c.a)?.kind ?? 'BNC';
        const sag = Math.min(90, 20 + Math.abs(a.x - b.x) * 0.15 + Math.abs(a.y - b.y) * 0.1);
        out.push({ d: `M${a.x},${a.y} C${a.x},${a.y + sag} ${b.x},${b.y + sag} ${b.x},${b.y}`, c: KIND_COLOR[kind], key: c.a + c.b, a: c.a, b: c.b, grp: kindGroup(kind) });
      }
      setLines(out);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.cables]);

  const click = (p: Port) => {
    if (pick === p.id) return setPick(null);
    if (!pick) {
      if (isUsed(w, p.id)) return dispatch({ type: 'cable/remove', port: p.id });
      return setPick(p.id);
    }
    dispatch({ type: 'cable/add', a: pick, b: p.id });
    setPick(null);
  };

  const Jack = ({ p, small }: { p: Port; small?: boolean }) => {
    const used = isUsed(w, p.id);
    const to = peer(w, p.id);
    const ctl = p.name.startsWith('casc') ? 'port.casc' : p.name.startsWith('ant') && p.dev.startsWith('RX') ? 'port.antA' : `port.${p.kind}`;
    const isCompat = !!pickPort && pickPort.id !== p.id && !canConnect(pickPort, p);
    const isIncompat = !!pickPort && pickPort.id !== p.id && !!canConnect(pickPort, p);
    const isPeerHi = !!hoverPort && (hoverPort === p.id || to === hoverPort);
    return (
      <button
        className={`jackp ${p.kind.replace('-', '').toLowerCase()} ${used ? 'used' : ''} ${pick === p.id ? 'pick' : ''} ${isCompat ? 'compat' : ''} ${isIncompat ? 'incompat' : ''} ${isPeerHi ? 'hi' : ''} ${small ? 'sm' : ''}`}
        data-port={p.id}
        data-ctl={ctl}
        title={to ? `${p.dev} ${p.label} → ${to} (clic para desconectar)` : `${p.dev} ${p.label} (${p.kind})`}
        onMouseEnter={() => setHoverPort(p.id)}
        onMouseLeave={() => setHoverPort(null)}
        onClick={() => click(p)}
      >
        <i />
        <span>{p.label}</span>
      </button>
    );
  };

  const OutBox = ({ r, i }: { r: (typeof w.rx)[number]; i: number }) => (
    <div className="r-box">
      <span className="r-silk">output {i + 1}</span>
      <div className="row nowrap">
        <button className={`r-switch ${r.ch[i].lineOut ? 'line' : ''}`} data-ctl="port.micline" onClick={() => dispatch({ type: 'rx/lineSwitch', id: r.id, ch: i })} title="Switch line / mic">
          <small>line</small>
          <i />
          <small>mic</small>
        </button>
        <Jack p={port(r.id, `xlr${i}`)} />
      </div>
    </div>
  );

  const activeTrace = hoverPort ? peer(w, hoverPort) : null;

  return (
    <div className="rackback" ref={box}>
      <div className="rb-toolbar">
        <div className="rb-filters">
          {([
            ['all', 'Todos', '#e6edf3'],
            ['RF', 'RF · BNC', '#e3b341'],
            ['AUDIO', 'Audio · XLR', '#58a6ff'],
            ['NET', 'Red · RJ45', '#3fb950'],
          ] as [Filter, string, string][]).map(([k, lbl, col]) => (
            <button key={k} className={`rb-pill ${filter === k ? 'act' : ''}`} onClick={() => setFilter(k)}>
              <i style={{ background: col }} />
              {lbl}
              <b>{counts[k]}</b>
            </button>
          ))}
        </div>
        <div className="rb-hint">
          {pick && pickPort ? (
            <b className="pickhint">Conectando {pick} ({pickPort.kind}) → elegí un conector resaltado · Esc para cancelar</b>
          ) : activeTrace && hoverPort ? (
            <span className="trace-hint">Traza: <b>{hoverPort}</b> ↔ <b>{activeTrace}</b></span>
          ) : (
            <span className="muted small">Clic en libre para conectar · clic en ocupado para desconectar · pasá el mouse para trazar</span>
          )}
        </div>
      </div>
      <div className="backgrid">
        <div className="col-rack">
          {w.rx.map((r) => {
            const J = (n: string) => <Jack p={port(r.id, n)} />;
            const bias = r.power && r.util.bias;
            return (
              <div key={r.id} className="rear2" data-ctl="rear.ulxd4q">
                <div className="r-ear" />
                <Iec />
                <div className="r-ant">
                  <b className="r-big">B</b>
                  {J('antB')}
                  {J('cascB')}
                </div>
                {[3, 2].map((i) => <OutBox key={i} r={r} i={i} />)}
                <div className="r-box net">
                  <span className="r-silk">⧉ Secondary · Primary</span>
                  <div className="row nowrap">{J('net2')}{J('net')}</div>
                </div>
                {[1, 0].map((i) => <OutBox key={i} r={r} i={i} />)}
                <div className="r-ant">
                  {J('cascA')}
                  {J('antA')}
                  <b className="r-big">A</b>
                </div>
                <div className="r-tag">
                  {r.id} · ULXD4Q
                  <span className={`bias ${bias ? 'on' : ''}`} data-ctl="port.antA">bias {bias ? '12V' : 'off'}</span>
                </div>
                <div className="r-ear" />
              </div>
            );
          })}
          {w.iem.map((t) => {
            const J = (n: string) => <Jack p={port(t.id, n)} />;
            return (
              <div key={t.id} className="rear2" data-ctl="rear.p10t">
                <div className="r-ear" />
                <div className="r-box plain">
                  <span className={`r-rocker ${t.power ? 'on' : ''}`} />
                  <span className="r-silk">power</span>
                </div>
                <Iec />
                <Iec out />
                <div className="r-box">
                  <span className="r-silk">antenna 2 out</span>
                  {J('rf1')}
                </div>
                <LoopOut />
                <div className="r-box">
                  <span className="r-silk">transmitter 2 inputs</span>
                  <div className="row nowrap">{J('in1')}{J('in1R')}</div>
                </div>
                <div className="r-box net">
                  <span className="r-silk">⧉</span>
                  <div className="col">{J('net')}{J('net2')}</div>
                </div>
                <div className="r-box">
                  <span className="r-silk">transmitter 1 inputs</span>
                  <div className="row nowrap">{J('in0')}{J('in0R')}</div>
                </div>
                <LoopOut />
                <div className="r-box">
                  <span className="r-silk">antenna 1 out</span>
                  {J('rf0')}
                </div>
                <div className="r-tag">{t.id} · P10T</div>
                <div className="r-ear" />
              </div>
            );
          })}
          <div className="rear2" data-ctl="rear.pa821b">
            <div className="r-ear" />
            <Iec />
            <div className="r-vents" />
            <div className="r-box grow">
              <span className="r-silk">RF INPUTS</span>
              <div className="row nowrap">{[7, 6, 5, 4, 3, 2, 1, 0].map((i) => <Jack key={i} p={port('COMB', `in${i}`)} />)}</div>
            </div>
            <div className="r-box front">
              <span className="r-silk">frente</span>
              <Jack p={port('COMB', 'main')} />
            </div>
            <div className="r-tag">
              PA821B <span className={`bias ${w.comb.power ? 'on' : ''}`}>{w.comb.power ? 'on' : 'off'}</span>
            </div>
            <div className="r-ear" />
          </div>
        </div>

        <div className="col-ext">
          <div className="ext" data-ctl="ua874">
            <b>Antenas de micrófonos (UA874)</b>
            {w.ua.map((a) => (
              <div key={a.id} className="ext-row">
                <span title={w.d.ua[a.id]?.powered ? 'alimentada por el bias del receptor (LED azul)' : 'sin alimentación: revisá ANTENNA BIAS'}>
                  <UA874Drawing powered={w.d.ua[a.id]?.powered} gain={a.gain} size={52} />
                </span>
                <span className="ext-name">{a.id}<small>{w.d.ua[a.id]?.powered ? 'activa · alimentada' : 'activa · sin bias'}</small></span>
                <Jack p={by(a.id)[0]} />
                <div className="seg" title="Ganancia de la antena">
                  {([-6, 0, 6, 12] as const).map((g) => (
                    <button key={g} className={a.gain === g ? 'act' : ''} onClick={() => dispatch({ type: 'ua/gain', id: a.id, gain: g })}>
                      {g > 0 ? '+' : ''}{g}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="ext" data-ctl="pa805">
            <b>Antena de in-ears (PA805SWB)</b>
            <div className="ext-row">
              <PA805Drawing size={52} />
              <span className="ext-name">PA805<small>pasiva · transmite</small></span>
              {by('PA805').map((p) => <Jack key={p.id} p={p} />)}
            </div>
          </div>
          <div className="ext" data-ctl="console">
            <b>Consola</b>
            <div className="ext-ports">{by('CONSOLE').filter((p) => p.kind === 'XLR-IN').map((p) => <Jack key={p.id} p={p} small />)}</div>
            <div className="ext-ports">{by('CONSOLE').filter((p) => p.kind === 'XLR-OUT').map((p) => <Jack key={p.id} p={p} small />)}</div>
          </div>
          <div className="ext" data-ctl="switch">
            <b>Switch de red</b>
            <div className="ext-ports">{by('SWITCH').map((p) => <Jack key={p.id} p={p} small />)}</div>
          </div>
          <div className="ext" data-ctl="laptop">
            <b>Laptop (Wireless Workbench)</b>
            <div className="ext-row">{by('LAPTOP').map((p) => <Jack key={p.id} p={p} />)}</div>
          </div>
          <button className="btn small" onClick={() => dispatch({ type: 'cable/clearAll' })}>Desconectar todo (practicar desde cero)</button>
        </div>
      </div>
      <svg className="cables">
        {lines.map((l) => {
          const isHi = !!hoverPort && (l.a === hoverPort || l.b === hoverPort);
          const visible = filter === 'all' || l.grp === filter || isHi;
          if (!visible) return null;
          const dim = (!!hoverPort && !isHi) || (!!pick && !isHi);
          return (
            <path
              key={l.key}
              d={l.d}
              stroke={l.c}
              className={isHi ? 'hi' : dim ? 'dim' : ''}
            />
          );
        })}
      </svg>
    </div>
  );
}
