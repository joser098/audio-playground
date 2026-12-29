import { AntennaGlyph } from '../components/Antennas';
import { useRef, useState } from 'react';
import { useSim } from '../components/parts';
import { fmtF } from '../model/bands';
import { dist } from '../model/physics';
import type { Id, World } from '../model/types';

const W = 30;
const H = 11;
const S = 32; // px por metro

function micStatus(w: World, tx: Id): 'ok' | 'warn' | 'bad' | 'off' {
  const t = w.utx.find((x) => x.id === tx);
  if (!t || !t.power) return 'off';
  const e = Object.values(w.d.rx).find((d) => d.tx === tx);
  if (!e) return 'bad';
  if (!e.linked || e.encMismatch) return 'bad';
  return e.problems.length ? 'warn' : 'ok';
}
function iemStatus(w: World, id: Id): 'ok' | 'warn' | 'bad' | 'off' {
  const r = w.p10r.find((x) => x.id === id);
  if (r) {
    if (!r.power) return 'off';
    const d = w.d.iemRx[id];
    if (!d || d.squelched) return 'bad';
    return d.problems.length ? 'warn' : 'ok';
  }
  const p = w.p9.find((x) => x.id === id);
  if (!p || !p.power) return 'off';
  const d = w.d.p9[id];
  return d.listen <= 0 ? 'bad' : d.problems.length ? 'warn' : 'ok';
}
const COL = { ok: '#3fb950', warn: '#d29922', bad: '#f85149', off: '#4a5361' };

export function Stage() {
  const { w, dispatch } = useSim();
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Id | null>(null);
  const [sel, setSel] = useState<Id | null>('pastor');

  const toM = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.max(0.5, Math.min(W - 0.5, ((e.clientX - r.left) / r.width) * W)), y: Math.max(0.5, Math.min(H - 0.5, ((e.clientY - r.top) / r.height) * H)) };
  };
  const p = (id: Id) => w.pos[id] ?? { x: 0, y: 0 };
  const selP = w.performers.find((x) => x.id === sel);
  const startDrag = (id: Id, e: React.PointerEvent) => {
    svg.current?.setPointerCapture?.(e.pointerId);
    setDrag(id);
  };

  return (
    <div className="stagev">
      <div className="zone">
        <div className="zone-label-row">
          <span className="zone-label">ESCENARIO · VISTA SUPERIOR</span>
          <span className="zone-sub">Arrastrá personas o antenas · 1 cuadro = 1 m</span>
        </div>
        <svg
          ref={svg}
          className={`floor ${drag ? 'dragging' : ''}`}
          viewBox={`0 0 ${W * S} ${H * S}`}
          onPointerMove={(e) => {
            if (!drag) return;
            const m = toM(e);
            dispatch({ type: 'pos', id: drag, x: +m.x.toFixed(2), y: +m.y.toFixed(2) });
          }}
          onPointerUp={(e) => {
            if (svg.current?.hasPointerCapture?.(e.pointerId)) svg.current.releasePointerCapture(e.pointerId);
            setDrag(null);
          }}
          onPointerCancel={() => setDrag(null)}
        >
          <defs>
            <pattern id="grid" width={S} height={S} patternUnits="userSpaceOnUse">
              <path d={`M ${S} 0 L 0 0 0 ${S}`} fill="none" stroke="#ffffff0d" />
            </pattern>
            <radialGradient id="coneBlue" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#4da3ff" stopOpacity="0.16" />
              <stop offset="1" stopColor="#4da3ff" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="coneGold" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#e3b341" stopOpacity="0.14" />
              <stop offset="1" stopColor="#e3b341" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width={W * S} height={H * S} fill="url(#grid)" />
          {/* cobertura aproximada de antenas */}
          {(['UA874-A', 'UA874-B'] as const).map((a) => {
            const pp = p(a);
            const on = !!w.d.ua[a]?.powered;
            if (!on) return null;
            return <circle key={a + 'cov'} cx={pp.x * S} cy={pp.y * S} r={8.5 * S} fill="url(#coneBlue)" pointerEvents="none" />;
          })}
          <circle cx={p('PA805').x * S} cy={p('PA805').y * S} r={9 * S} fill="url(#coneGold)" pointerEvents="none" />
          <rect x={4 * S} y={0.2 * S} width={22 * S} height={0.5 * S} fill={w.env.ledWall ? '#5b8cff' : '#2a3140'} opacity={w.env.ledWall ? 0.9 : 0.6} />
          <text x={15 * S} y={0.58 * S} className="fl-wall" textAnchor="middle">PANTALLA LED {w.env.ledWall ? '(encendida: genera ruido de RF)' : '(apagada)'}</text>
          <rect x={2 * S} y={0.8 * S} width={26 * S} height={9.2 * S} fill="none" stroke="#ffffff22" strokeDasharray="6 6" />
          <text x={15 * S} y={10.7 * S} className="fl-label" textAnchor="middle">← público →</text>
          {/* rack */}
          <rect x={p('RACK').x * S - 14} y={p('RACK').y * S - 20} width={28} height={40} rx={3} fill="#1f2630" stroke="#4da3ff66" />
          <text x={p('RACK').x * S} y={p('RACK').y * S + 32} className="fl-label" textAnchor="middle">RACK</text>

          {/* enlaces */}
          {w.performers.map((pf) => {
            const pp = p(pf.id);
            return (
              <g key={pf.id + 'l'}>
                {pf.mic && (() => {
                  const st = micStatus(w, pf.mic);
                  if (st === 'off') return null;
                  return ['UA874-A', 'UA874-B'].map((a) => <line key={a} x1={pp.x * S} y1={pp.y * S} x2={p(a).x * S} y2={p(a).y * S} stroke={COL[st]} strokeOpacity={0.35} strokeDasharray={st === 'bad' ? '4 6' : undefined} />);
                })()}
                {pf.iem && w.p10r.some((r) => r.id === pf.iem) && (() => {
                  const st = iemStatus(w, pf.iem);
                  if (st === 'off') return null;
                  return <line x1={p('PA805').x * S} y1={p('PA805').y * S} x2={pp.x * S} y2={pp.y * S} stroke={COL[st]} strokeOpacity={0.3} strokeDasharray="2 4" />;
                })()}
              </g>
            );
          })}

          {/* antenas */}
          {(['UA874-A', 'UA874-B', 'PA805'] as const).map((a) => {
            const pp = p(a);
            const on = a === 'PA805' ? true : w.d.ua[a]?.powered;
            return (
              <g key={a} className="draggable" data-ctl={a === 'PA805' ? 'pa805' : 'ua874'} onPointerDown={(e) => startDrag(a, e)}>
                <AntennaGlyph kind={a === 'PA805' ? 'PA805' : 'UA874'} on={on} x={pp.x * S} y={pp.y * S} />
                <text x={pp.x * S} y={pp.y * S + 22} className="fl-label" textAnchor="middle">{a}{a !== 'PA805' && !on ? ' (sin bias)' : ''}</text>
              </g>
            );
          })}

          {/* personas */}
          {w.performers.map((pf) => {
            const pp = p(pf.id);
            const ms = pf.mic ? micStatus(w, pf.mic) : null;
            const is = pf.iem ? iemStatus(w, pf.iem) : null;
            const speaking = pf.mic && w.env.speaking[pf.mic];
            return (
              <g key={pf.id} className="draggable" onPointerDown={(e) => { startDrag(pf.id, e); setSel(pf.id); }}>
                <circle cx={pp.x * S} cy={pp.y * S} r={15} fill={sel === pf.id ? '#24324a' : '#1a212c'} stroke={sel === pf.id ? '#4da3ff' : '#3a4352'} strokeWidth={2} />
                {speaking && <circle cx={pp.x * S} cy={pp.y * S} r={18} fill="none" stroke="#3fb950" strokeOpacity={0.6} className="pulse" />}
                {ms && <circle cx={pp.x * S - 9} cy={pp.y * S - 10} r={4.5} fill={COL[ms]} />}
                {is && <rect x={pp.x * S + 5} y={pp.y * S - 14} width={8} height={8} rx={2} fill={COL[is]} />}
                <text x={pp.x * S} y={pp.y * S + 4} textAnchor="middle" className="fl-ini">{pf.name.slice(0, 2)}</text>
                <text x={pp.x * S} y={pp.y * S + 26} textAnchor="middle" className="fl-label">{pf.name}</text>
              </g>
            );
          })}
        </svg>
        <div className="legend small muted">
          ● micrófono · ■ in-ear — <span style={{ color: COL.ok }}>bien</span> · <span style={{ color: COL.warn }}>con advertencias</span> · <span style={{ color: COL.bad }}>sin señal / interferencia</span> · <span style={{ color: COL.off }}>apagado</span>
        </div>
      </div>

      <div className="stage-side">
        {selP && (
          <div className="panel">
            <h3>{selP.name} <span className="muted small">· {selP.role}</span></h3>
            <div className="dist-row">
              <span><b>A</b> {dist(w, selP.id, 'UA874-A').toFixed(1)} m</span>
              <span><b>B</b> {dist(w, selP.id, 'UA874-B').toFixed(1)} m</span>
              <span><b>IEM</b> {dist(w, selP.id, 'PA805').toFixed(1)} m</span>
            </div>
            {selP.mic && (() => {
              const rxD = Object.values(w.d.rx).find((d) => d.tx === selP.mic);
              const rfPct = rxD ? Math.max(0, Math.min(100, ((Math.max(rxD.rfA, rxD.rfB) + 100) / 70) * 100)) : 0;
              return (
                <div className="pf-row">
                  <div className="pf-head">
                    <span>🎤 {selP.mic}</span>
                    {rxD && <span className="mono small muted">RF {Math.round(Math.max(rxD.rfA, rxD.rfB))} dBm</span>}
                  </div>
                  {rxD && <div className="sigbar"><i style={{ width: `${rfPct}%`, background: rxD.linked ? '#4da3ff' : '#f85149' }} /></div>}
                  <button className={`toggle ${w.env.speaking[selP.mic] ? 'on' : ''}`} onClick={() => dispatch({ type: 'speak', tx: selP.mic! })}>
                    {w.env.speaking[selP.mic] ? '🗣️ Hablando (clic para callar)' : 'Hacer hablar'}
                  </button>
                  <ProblemLine list={rxD?.problems} />
                </div>
              );
            })()}
            {selP.iem && (() => {
              const irx = w.d.iemRx[selP.iem];
              const p9d = w.d.p9[selP.iem];
              const rfPct = irx ? Math.max(0, Math.min(100, ((irx.rssi + 100) / 70) * 100)) : 0;
              return (
                <div className="pf-row">
                  <div className="pf-head">
                    <span>🎧 {selP.iem}</span>
                    {irx && <span className="mono small muted">RF {Math.round(irx.rssi)} dBm</span>}
                  </div>
                  {irx && <div className="sigbar"><i style={{ width: `${rfPct}%`, background: irx.rfLed ? '#3fb950' : '#f85149' }} /></div>}
                  <span className="small muted">
                    {irx ? `Escucha ~${Math.round(irx.listen)} dB SPL · SNR ${Math.round(irx.snr)} dB` : p9d ? `Cableado · escucha ~${Math.round(p9d.listen)} dB SPL` : ''}
                  </span>
                  <ProblemLine list={irx?.problems ?? p9d?.problems} />
                </div>
              );
            })()}
            <button className="btn small full" onClick={() => dispatch({ type: 'hold', dev: selP.mic ?? selP.iem ?? null })}>Tomar su equipo en la mano</button>
          </div>
        )}
        <div className="panel">
          <h3>Ambiente</h3>
          <div className="env-grid">
            <button className={`toggle ${w.env.music ? 'on' : ''}`} onClick={() => dispatch({ type: 'env', patch: { music: !w.env.music } })}>🎵 Música en la consola</button>
            <button className={`toggle ${w.env.ledWall ? 'on' : ''}`} onClick={() => dispatch({ type: 'env', patch: { ledWall: !w.env.ledWall } })}>🟦 Pantalla LED</button>
            <button className={`toggle ${w.env.neighbor ? 'on' : ''}`} onClick={() => dispatch({ type: 'env', patch: { neighbor: !w.env.neighbor } })}>📡 Sistema vecino</button>
            <button
              className="toggle"
              onClick={() => {
                const all = w.utx.filter((t) => t.power).every((t) => w.env.speaking[t.id]);
                for (const t of w.utx.filter((t) => t.power)) if (!!w.env.speaking[t.id] === all) dispatch({ type: 'speak', tx: t.id });
              }}
            >
              🗣️ Todos hablan / callan
            </button>
          </div>
          <h3 className="mt">Canales de TV en el aire</h3>
          <div className="tvlist">
            {w.env.tv.map((t) => (
              <button key={t.ch} className={`toggle ${t.on ? 'on' : ''}`} onClick={() => dispatch({ type: 'tv/toggle', ch: t.ch })}>
                TV {t.ch} <small className="muted">{fmtF(t.lo).slice(0, 3)}–{fmtF(t.hi).slice(0, 3)} MHz</small>
              </button>
            ))}
          </div>
          <label className="field mt">
            Velocidad del tiempo (batería): ×{w.env.timeScale}
            <input type="range" min={1} max={600} step={1} value={w.env.timeScale} onChange={(e) => dispatch({ type: 'env', patch: { timeScale: Number(e.target.value) } })} />
          </label>
        </div>
      </div>
    </div>
  );
}

function ProblemLine({ list }: { list?: string[] }) {
  if (!list?.length) return <span className="ok-text small">✓ Sin problemas</span>;
  return <span className="bad-text small">⚠ {list[0]}</span>;
}
