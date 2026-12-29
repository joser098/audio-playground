import { P10RView, P9HWView, UlxdTxView } from '../components/Portables';
import { P10TFront, PA821BFront } from '../components/P10T';
import { ULXD4QFront } from '../components/ULXD4Q';
import { FitWidth, useSim } from '../components/parts';
import { fmtF } from '../model/bands';
import type { Id, World } from '../model/types';

export function portableView(w: World, id: Id) {
  const t = w.utx.find((x) => x.id === id);
  if (t) return <UlxdTxView t={t} />;
  const r = w.p10r.find((x) => x.id === id);
  if (r) return <P10RView r={r} />;
  const p = w.p9.find((x) => x.id === id);
  if (p) return <P9HWView r={p} />;
  return null;
}

const who = (w: World, id: Id) => w.performers.find((p) => p.mic === id || p.iem === id)?.name ?? '';

export function RackFront() {
  const { w, dispatch } = useSim();
  const held = w.held;
  const heldDev = held
    ? w.utx.find((x) => x.id === held) ?? w.p10r.find((x) => x.id === held) ?? w.p9.find((x) => x.id === held) ?? null
    : null;

  const groups: { title: string; ids: Id[] }[] = [
    { title: 'Micrófonos (ULXD1 / ULXD2)', ids: w.utx.map((t) => t.id) },
    { title: 'In-ears inalámbricos (P10R+)', ids: w.p10r.map((r) => r.id) },
    { title: 'In-ears cableados (P9HW)', ids: w.p9.map((p) => p.id) },
  ];

  const renderChip = (id: Id) => {
    const dev = w.utx.find((x) => x.id === id) ?? w.p10r.find((x) => x.id === id) ?? w.p9.find((x) => x.id === id)!;
    const kind = 'kind' in dev ? dev.kind : '';
    const battPct = Math.round(dev.battery * 100);
    const lowBatt = dev.power && dev.battery < 0.12;
    const prob = (w.d.iemRx[id]?.problems.length ?? 0) > 0 || (w.d.p9[id]?.problems.length ?? 0) > 0 || lowBatt;
    const hasFreq = 'freq' in dev;
    return (
      <button key={id} className={`chip ${held === id ? 'act' : ''} ${prob ? 'has-prob' : ''}`} onClick={() => dispatch({ type: 'hold', dev: held === id ? null : id })}>
        <i className={`dot ${dev.power ? (prob ? 'warn' : 'ok') : ''}`} />
        <b>{dev.label}</b>
        <small>{kind} · {who(w, id) || 'sin asignar'}</small>
        <span className="chip-meta">
          <span className="mono">{hasFreq ? `${fmtF(dev.freq)}` : 'cableado'}</span>
          <span className={`chip-batt ${lowBatt ? 'low' : ''}`} title={`Batería ${battPct}%`}>
            <i style={{ width: `${battPct}%` }} />
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="rackfront">
      <div className="zone rack-zone" data-tour="rack-front">
        <div className="zone-label-row">
          <span className="zone-label">RACK · FRENTE</span>
          <span className="zone-sub">Arrastrá o girá las ruedas · clic en ventanas IR para alinear el equipo en mano</span>
        </div>
        <FitWidth width={1060}>
          <div className="rack">
            <div className="rail" />
            <div className="rack-units">
              {w.rx.map((r) => <ULXD4QFront key={r.id} r={r} />)}
              {w.iem.map((t) => <P10TFront key={t.id} t={t} />)}
              <PA821BFront />
            </div>
            <div className="rail" />
          </div>
        </FitWidth>
      </div>

      <div className="hands" data-tour="hands">
        <div className={`zone inhand ${w.ir ? 'ir-active' : ''}`}>
          <div className="zone-label-row">
            <span className="zone-label">EN TU MANO</span>
            {held && <button className="link" onClick={() => dispatch({ type: 'hold', dev: null })}>soltar ✕</button>}
          </div>
          {held && heldDev ? (
            <div className="held">
              <div className="held-stage">{portableView(w, held)}</div>
              <div className="held-info">
                <div className="held-head">
                  <b>{heldDev.label}</b>
                  <span className="held-tag">{heldDev.kind}</span>
                </div>
                <div className="small muted">{who(w, held) || 'Sin asignar'}</div>
                <div className="held-stats">
                  <div><span>Estado</span><b className={heldDev.power ? 'ok-text' : 'muted'}>{heldDev.power ? 'Encendido' : 'Apagado'}</b></div>
                  {'freq' in heldDev && <div><span>Frecuencia</span><b className="mono">{fmtF(heldDev.freq)} MHz</b></div>}
                  <div><span>Batería</span><b className={`mono ${heldDev.battery < 0.15 ? 'bad-text' : ''}`}>{Math.round(heldDev.battery * 100)}%</b></div>
                </div>
                <div className={`ir-callout ${w.ir ? 'aligned' : ''}`}>
                  {w.ir
                    ? `IR alineado con ${w.ir.unit}${w.ir.unit.startsWith('IEM') ? ` CH${w.ir.ch + 1}` : ''}. Ahora presioná SYNC en el rack.`
                    : 'Hacé clic en la ventana IR de un receptor o P10T para alinear y hacer SYNC.'}
                </div>
                <div className="row">
                  <button className="btn small" onClick={() => dispatch({ type: 'charge', dev: held })}>🔋 Cargar batería</button>
                </div>
              </div>
            </div>
          ) : (
            <p className="muted small">Elegí un transmisor o bodypack de la bandeja para operarlo, abrir su tapa de batería o alinearlo con la ventana IR del rack.</p>
          )}
        </div>

        <div className="zone tray">
          <div className="zone-label">BANDEJA DE PORTÁTILES</div>
          <div className="tray-groups">
            {groups.map((g) => (
              <div key={g.title} className="tray-group">
                <div className="tray-glabel">{g.title}</div>
                <div className="tray-grid">{g.ids.map(renderChip)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
