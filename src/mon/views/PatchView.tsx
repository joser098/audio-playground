import { locateInput } from '../model/layers';
import { inputOnline } from '../model/levels';
import { outputBanks } from '../model/outputs';
import { useState } from 'react';
import { useMon } from '../context';

/** Matriz de asignación de salidas del DM0 en modo analógico */
export function PatchView({ showSurface }: { showSurface: () => void }) {
  const [showInputs, setShowInputs] = useState(false);
  const { w, dispatch, dxTab, setDxTab } = useMon();
  const [hov, setHov] = useState<{ r: number; c: number } | null>(null);

  const destinations = outputBanks(w);
  const dx = destinations.find((x) => x.id === dxTab) ?? destinations[0];
  const st = dx.dx
    ? w.d.dx[dx.id]
    : { linked: w.d.dantePrimary || w.d.danteSecondary, modeError: false, reason: 'Dante sin enlace' };

  // Filas = salidas de mezcla estéreo (L/R)
  const sources = w.mixes.flatMap((m) =>
    m.stereo
      ? [
          { key: `${m.id}:L`, label: `${m.name} L`, color: m.color, level: m.left },
          { key: `${m.id}:R`, label: `${m.name} R`, color: m.color, level: m.right },
        ]
      : [{ key: `${m.id}:M`, label: m.name, color: m.color, level: m.meter }],
  );

  const offset = dx.offset;
  const togglePatch = (outNum: number, srcKey: string) => {
    const outKey = `${dx.id}:out${outNum}`;
    const cur = w.patch[outKey] ?? '';
    dispatch({ type: 'patch/set', outKey, bus: cur === srcKey ? '' : srcKey });
  };

  return (
    <div className="dl-io-screen" data-ctl="patch.matrix">
      {/* Tabs de destino estilo dLive I/O */}
      <div className="dl-io-bar">
        <div className="dl-io-tabs">
          {w.template === 'v11' && (
            <button className={showInputs ? 'act' : ''} onClick={() => setShowInputs(true)}>
              Entradas · {w.inputs.length}
            </button>
          )}
          {destinations.map((d) => (
            <button
              key={d.id}
              className={!showInputs && dx.id === d.id ? 'act' : ''}
              onClick={() => {
                setShowInputs(false);
                setDxTab(d.id);
              }}
            >
              {d.label} ({d.network} {d.offset + 1}–{d.offset + d.labels.length})
            </button>
          ))}
        </div>
        {showInputs ? (
          <span className="small muted">
            {w.d.surfaceStatus === 'down' ? 'Sin control de la S5000' : 'Elegí un canal para abrirlo en la S5000'}
          </span>
        ) : (
          <div className="dl-io-meta">
            <span className={`mr-badge ${st?.linked && !st.modeError ? 'ok' : 'bad'}`}>
              {st?.linked && !st.modeError ? `${dx.label} LINK OK` : (st?.reason ?? 'SIN LINK')}
            </span>
            <span className="small muted">
              {w.d.surfaceStatus === 'down' ? 'Sin control de la S5000' : 'Clic para asignar o quitar una salida'}
            </span>
          </div>
        )}
      </div>

      {/* Grilla Crosspoint real */}
      {showInputs ? (
        <div className="dl-inputs">
          {w.inputs.map((ch) => (
            <button
              key={ch.id}
              disabled={w.d.surfaceStatus === 'down'}
              style={{ borderLeftColor: ch.color }}
              onClick={() => {
                const position = locateInput(ch.id);
                if (position) dispatch({ type: 'surface/bankLayer', ...position });
                dispatch({ type: 'surface/selectCh', id: ch.id });
                dispatch({ type: 'surface/procBlock', block: 'PRE' });
                showSurface();
              }}
            >
              <span>IP {ch.num}</span>
              <strong>{ch.name}</strong>
              <small className={inputOnline(w, ch) ? '' : 'offline'}>
                {ch.source === 'DANTE' ? 'Dante' : 'gigaACE'} {ch.sourceCh}
                {inputOnline(w, ch) ? '' : ' ×'}
              </small>
              <div className="dl-xmeter">
                <i style={{ width: Math.round(100 * ch.meter) + '%' }} />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="dl-xgrid-wrap" onMouseLeave={() => setHov(null)}>
          <table className="dl-xgrid">
            <thead>
              <tr>
                <th className="corner">
                  MIX BUS →<br />
                  XLR OUT
                </th>
                {dx.labels.map((_, i) => {
                  const n = i + 1;
                  const mode = w.d.outSignal[dx.id + ':out' + n].mode;
                  return (
                    <th key={n} className={`${hov?.c === i ? 'hi' : ''} ${mode === 'AES3' ? 'aes' : ''}`}>
                      <b>{String(n).padStart(2, '0')}</b>
                      <small>
                        {dx.network} {offset + n} · {mode === 'AES3' ? 'AES' : 'AN'}
                      </small>
                      <em title={dx.labels[i]}>{dx.labels[i]}</em>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sources.map((src, r) => (
                <tr key={src.key} className={hov?.r === r ? 'rhi' : ''}>
                  <th className="rhead" style={{ borderLeftColor: src.color }}>
                    <span>{src.label}</span>
                    <div className="dl-xmeter">
                      <i style={{ width: `${Math.round(src.level * 100)}%` }} />
                    </div>
                  </th>
                  {dx.labels.map((_, c) => {
                    const n = c + 1;
                    const outKey = `${dx.id}:out${n}`;
                    const patched = w.patch[outKey] === src.key;
                    const sig = w.d.outSignal[outKey];
                    const isWarn = patched && !!sig?.issue;
                    return (
                      <td
                        key={c}
                        className={`${hov?.c === c ? 'chi' : ''} ${patched ? 'on' : ''} ${isWarn ? 'warn' : ''}`}
                        onMouseEnter={() => setHov({ r, c })}
                        role="button"
                        tabIndex={0}
                        aria-pressed={patched}
                        aria-label={src.label + ' a ' + dx.label + ' salida ' + n}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            togglePatch(n, src.key);
                          }
                        }}
                        onClick={() => togglePatch(n, src.key)}
                        title={`${src.label} → ${dx.label} OUT ${n} (${sig?.mode ?? 'ANALOG'})`}
                      >
                        {patched && <i className={`dl-dot ${isWarn ? 'warn' : ''}`} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
