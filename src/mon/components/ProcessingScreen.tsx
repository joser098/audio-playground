import { drumBlue } from '../model/v11';
import { useRef, type PointerEvent as ReactPointer, type CSSProperties } from 'react';
import { useMon } from '../context';
import { bandDb, bands, eqDb, filterDb, displayDb } from '../model/levels';
import type { MonInputChannel as Channel, S5000Surface } from '../model/types';
import { Display, Meter, Value, bandLabels, bandColors, hz, type DisplayProps } from './Display';

const pages = {
  BANK: 'Bank',
  OVERVIEW: 'Overview',
  PRE: 'Preamp',
  HPF: 'Filters',
  GATE: 'Gate',
  PEQ: 'PEQ',
  COMP: 'Comp',
} as const;
type Block = S5000Surface['procBlock'];
type Edit = (patch: Partial<Channel>) => void;
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max));
const axis = Array.from({ length: 121 }, (_, i) => 20 * 1000 ** (i / 120));
const compactAxis = axis.filter((_, i) => i % 3 === 0);
const xs = (f: number) => 200 * Math.log10(f / 20);
const updated = (a: number[], i: number, v: number) => a.map((x, n) => (n === i ? v : x));

function Response({ ch, filters = false, set, band }: { ch: Channel; filters?: boolean; set?: Edit; band?: number }) {
  const dragging = useRef<number | null>(null);
  const y = (db: number) => clamp((filters ? 42 : 116) - 6 * db, 0, 232);
  const path = (fn: (f: number) => number) =>
    'M' + (set ? axis : compactAxis).map((f, i) => i * (set ? 5 : 15) + ',' + y(fn(f)).toFixed(1)).join(' ');
  const total = path((f) => (filters ? filterDb(ch, f) : band === undefined ? eqDb(ch, f) : bandDb(ch, band, f)));
  const move = (e: ReactPointer<SVGSVGElement>) => {
    const i = dragging.current;
    if (i === null || !set) return;
    const r = e.currentTarget.getBoundingClientRect();
    const freq = Math.round(20 * 1000 ** clamp((e.clientX - r.left) / r.width, 0, 1));
    if (filters)
      set(i === 0 ? { hpfOn: true, hpfFreq: Math.min(400, freq) } : { lpfOn: true, lpfFreq: Math.max(1000, freq) });
    else
      set({
        eqOn: true,
        eqFreq: updated(ch.eqFreq, i, freq),
        [bands[i]]: clamp(Math.round((0.5 - (e.clientY - r.top) / r.height) * 38.67), -15, 15),
      });
  };
  return (
    <svg
      className="hm-plot"
      viewBox="0 0 600 232"
      preserveAspectRatio="none"
      onPointerMove={move}
      onLostPointerCapture={() => (dragging.current = null)}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      {band === undefined && (
        <>
          {[
            20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 4000, 5000, 6000,
            7000, 8000, 9000, 10000, 20000,
          ].map((f) => (
            <path key={f} stroke="#444" d={'M' + xs(f) + ' 0v232'} />
          ))}
          {(filters ? [0, -6, -12, -18, -24] : [-12, -6, 0, 6, 12]).map((db) => (
            <g key={db}>
              <path stroke={db ? '#444' : '#888'} d={'M0 ' + y(db) + 'h600'} />
              <text x="3" y={y(db) - 3}>
                {db}
              </text>
            </g>
          ))}
        </>
      )}
      {filters ? (
        <path d={total + ' L600 42 H0Z'} fill="#56cf4d66" />
      ) : (
        bands.map((_, i) =>
          band === undefined || i === band ? (
            <path
              key={i}
              d={path((f) => bandDb(ch, i, f)) + ' L600 116 H0Z'}
              fill={bandColors[i]}
              opacity={ch.eqOn ? 0.58 : 0.2}
            />
          ) : null,
        )
      )}
      <path
        d={total}
        stroke={band !== undefined ? '#eee' : '#f0d85d'}
        strokeWidth={band !== undefined ? 6 : 2.5}
        fill="none"
      />
      {set && (
        <>
          {[50, 100, 200, 500, 1000, 2000, 5000, 10000].map((f) => (
            <text key={f} textAnchor="middle" x={xs(f)} y="229">
              {f >= 1000 ? f / 1000 + 'k' : f}
            </text>
          ))}
          {(filters ? [ch.hpfFreq, ch.lpfFreq] : ch.eqFreq).map((f, i) => (
            <circle
              key={i}
              cx={xs(f)}
              cy={filters ? 42 : y(ch[bands[i]])}
              r="11"
              fill="#0007"
              strokeWidth="3"
              stroke={filters ? ['#6f3', '#fc3'][i] : bandColors[i]}
              style={{ cursor: filters ? 'ew-resize' : 'move' }}
              onPointerDown={(e) => {
                dragging.current = i;
                e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId);
                e.preventDefault();
              }}
            >
              <title>{hz(f)}</title>
            </circle>
          ))}
        </>
      )}
    </svg>
  );
}

function Dynamics({ ch, gate, set }: { ch: Channel; gate: boolean; set?: Edit }) {
  const adjust = (e: ReactPointer<SVGSVGElement>) => {
    if (!set || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const db = clamp(Math.round(((e.clientX - r.left) / r.width - 1) * 60), gate ? -60 : -40, 0);
    set(gate ? { gateThresh: db } : { compThresh: db });
  };
  const threshold = gate ? ch.gateThresh : ch.compThresh;
  const x = 100 + (threshold * 100) / 60;
  const enabled = gate ? ch.gateOn : ch.compOn;
  const path = gate
    ? 'M0 ' +
      (100 + (ch.gateDepth * 100) / 60) +
      ' L' +
      x +
      ' ' +
      (100 - x + (ch.gateDepth * 100) / 60) +
      ' V' +
      (100 - x) +
      ' L100 0'
    : 'M0 100 L' + x + ' ' + (100 - x) + ' L100 ' + (100 - x) * (1 - 1 / ch.compRatio);
  return (
    <svg
      viewBox="0 0 100 100"
      className="hm-plot dyn"
      preserveAspectRatio="none"
      onPointerDown={
        set
          ? (e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              adjust(e);
            }
          : undefined
      }
      onPointerMove={set ? adjust : undefined}
    >
      {[25, 50, 75].map((v) => (
        <path key={v} d={'M0 ' + v + 'h100 M' + v + ' 0v100'} stroke="#393c3b" strokeWidth=".4" />
      ))}
      <path d={path + ' V100 H0Z'} fill={enabled ? '#09485e' : '#33373b'} stroke={enabled ? '#17c5f3' : '#999'} />
      {set &&
        [-45, -30, -15].map((db) => (
          <text key={db} x={100 + (db * 100) / 60} y="98" textAnchor="middle">
            {db}
          </text>
        ))}
      <circle cx={x} cy={100 - x} r="3" stroke="#ffe822" fill="#0006" />
    </svg>
  );
}

function BankPage({ ch }: { ch: Channel }) {
  const { w, dispatch } = useMon();
  const offset = Math.floor(w.inputs.indexOf(ch) / 12) * 12;
  return (
    <div className="hm-bank">
      {w.inputs.slice(offset, offset + 12).map((c) => (
        <button key={c.id} aria-pressed={ch.id === c.id} onClick={() => dispatch({ type: 'surface/selectCh', id: c.id })}>
          <b style={{ color: c.color === drumBlue ? 'white' : undefined, background: c.color }}>Ip {c.num}</b>
          <small title={c.name}>{c.shortName ?? c.name}</small>
          <i className="hm-dial" style={{ transform: 'rotate(' + (c.gain * 4 - 90) + 'deg)' }} />
          {c.gain} dB
          <Dynamics ch={c} gate />
          <Response ch={c} filters />
          <Response ch={c} />
          <Dynamics ch={c} gate={false} />
          <Meter value={c.meter} />
          {displayDb(c.fader)}
        </button>
      ))}
    </div>
  );
}

function Editor({ ch, set, block, focus }: { ch: Channel; set: Edit; block: Block; focus: (b: Block) => void }) {
  const { w } = useMon();
  const gain = (
    <Value name="Gain" value={ch.gain} min={-10} max={60} display={ch.gain + ' dB'} change={(gain) => set({ gain })} />
  );
  if (block === 'BANK') return <BankPage ch={ch} />;
  if (block === 'OVERVIEW')
    return (
      <div className="hm-overview">
        <button onClick={() => focus('PRE')}>
          <b>Preamp</b>
          <small>
            {ch.source} {ch.sourceCh}
          </small>
          <em>{ch.gain} dB</em>
          <span>
            {ch.pad ? 'Pad' : ''} {ch.phantom ? '48V' : ''}
          </span>
        </button>
        <button onClick={() => focus('HPF')}>
          <b>Filter</b>
          <Response ch={ch} filters />
          <em>{hz(ch.hpfFreq)}</em>
        </button>
        <button onClick={() => focus('GATE')}>
          <b>Gate</b>
          <Dynamics ch={ch} gate />
          <em>{ch.gateThresh} dB</em>
        </button>
        <div>
          <b>Insert A</b>
          <small>Unassigned</small>
        </div>
        <button className="wide-plot" onClick={() => focus('PEQ')}>
          <b>PEQ</b>
          <Response ch={ch} />
        </button>
        <button onClick={() => focus('COMP')}>
          <b>Compressor</b>
          <Dynamics ch={ch} gate={false} />
          <em>{ch.compRatio} : 1</em>
        </button>
        <div>
          <b>Insert B</b>
          <small>Unassigned</small>
        </div>
      </div>
    );
  if (block === 'PRE')
    return (
      <div className="hm-preamp">
        <section>
          <b>Channel Source</b>
          <em>
            {ch.source} · {ch.sourceCh}
          </em>
          <strong style={{ color: ch.color === drumBlue ? '#92bbff' : ch.color }}>{ch.name}</strong>
        </section>
        <section>
          <b>Input</b>
          <span>{ch.source === 'LOCAL' ? 'Surface' : ch.source === 'DANTE' ? 'I/O Port 1' : 'I/O Port 2'}</span>
          <strong>
            {(
              ch.source === 'LOCAL'
                ? w.d.surfaceStatus !== 'down'
                : ch.source === 'GIGAACE'
                  ? w.d.gaceOnline
                  : w.d.dantePrimary || w.d.danteSecondary
            )
              ? 'Link ✓'
              : 'No link'}
          </strong>
        </section>
        <section>
          <b>Socket Preamp</b>
          <button aria-pressed={ch.phantom} onClick={() => set({ phantom: !ch.phantom })}>
            48V
          </button>
          <button aria-pressed={ch.pad} onClick={() => set({ pad: !ch.pad })}>
            Pad
          </button>
          Gain {gain}
        </section>
        <section>
          <b>Level</b>
          <Meter value={ch.meter} />
          <span>{ch.meter > 0 ? (20 * Math.log10(ch.meter)).toFixed(1) : '−∞'} dBFS</span>
        </section>
      </div>
    );
  if (block === 'PEQ' || block === 'HPF')
    return (
      <div className="hm-equalizer">
        <Response ch={ch} filters={block === 'HPF'} set={set} />
        {block === 'PEQ' ? (
          <div className="hm-peq">
            <button aria-pressed={ch.eqOn} onClick={() => set({ eqOn: !ch.eqOn })}>
              {ch.eqOn ? 'In' : 'Out'}
            </button>
            {bands.map((b, i) => (
              <div key={b} style={{ '--line': bandColors[i] } as CSSProperties}>
                <b>{bandLabels[i]}</b>
                <Value
                  name={bandLabels[i] + ' Frequency'}
                  value={ch.eqFreq[i]}
                  min={20}
                  max={20000}
                  log
                  display={hz(ch.eqFreq[i])}
                  change={(v) => set({ eqFreq: updated(ch.eqFreq, i, v), eqOn: true })}
                />
                <Value
                  name={bandLabels[i] + ' Width'}
                  value={ch.eqWidth[i]}
                  min={0.1}
                  max={3}
                  step={0.1}
                  display={ch.eqWidth[i].toFixed(1) + ' oct'}
                  change={(v) => set({ eqWidth: updated(ch.eqWidth, i, v), eqOn: true })}
                />
                <Value
                  name={bandLabels[i] + ' Gain'}
                  value={ch[b]}
                  min={-15}
                  max={15}
                  display={ch[b] + ' dB'}
                  change={(v) => set({ [b]: v, eqOn: true })}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="hm-filters">
            <section>
              <b>HPF</b>
              <Value
                name="HPF"
                value={ch.hpfFreq}
                min={20}
                max={400}
                display={hz(ch.hpfFreq)}
                change={(hpfFreq) => set({ hpfFreq })}
              />
              <button aria-pressed={ch.hpfOn} onClick={() => set({ hpfOn: !ch.hpfOn })}>
                {ch.hpfOn ? 'In' : 'Out'}
              </button>
            </section>
            <section>
              <b>LPF</b>
              <Value
                name="LPF"
                value={ch.lpfFreq}
                min={1000}
                max={20000}
                log
                display={hz(ch.lpfFreq)}
                change={(lpfFreq) => set({ lpfFreq })}
              />
              <button aria-pressed={ch.lpfOn} onClick={() => set({ lpfOn: !ch.lpfOn })}>
                {ch.lpfOn ? 'In' : 'Out'}
              </button>
            </section>
          </div>
        )}
      </div>
    );
  const gate = block === 'GATE',
    active = gate ? ch.gateOn : ch.compOn,
    threshold = gate ? ch.gateThresh : ch.compThresh;
  return (
    <div className="hm-dynamics">
      <section>
        <b>{gate ? 'Gate' : 'Compressor'} · Self Keyed</b>
        <div>
          <Meter value={ch.meter} />
          <Dynamics ch={ch} gate={gate} set={set} />
          <Meter value={gate ? ch.gateReduction : ch.gr} red />
        </div>
      </section>
      <section>
        <b>{gate ? 'Gate' : 'Manual RMS'}</b>
        {!gate && (
          <>
            Ratio
            <Value
              name="Ratio"
              min={1}
              max={20}
              step={0.5}
              value={ch.compRatio}
              display={ch.compRatio + ' : 1'}
              change={(compRatio) => set({ compRatio })}
            />
          </>
        )}
        Threshold
        <Value
          name="Threshold"
          min={gate ? -60 : -40}
          max={0}
          value={threshold}
          display={threshold + ' dB'}
          change={(v) => set(gate ? { gateThresh: v } : { compThresh: v })}
        />
        {gate ? (
          <>
            Depth
            <Value
              name="Depth"
              min={0}
              max={60}
              value={ch.gateDepth}
              display={ch.gateDepth + ' dB'}
              change={(gateDepth) => set({ gateDepth })}
            />
          </>
        ) : (
          <>
            Gain
            <Value
              name="Make-up"
              min={0}
              max={20}
              value={ch.compMakeup}
              display={ch.compMakeup + ' dB'}
              change={(compMakeup) => set({ compMakeup })}
            />
          </>
        )}
        <button aria-pressed={active} onClick={() => set(gate ? { gateOn: !active } : { compOn: !active })}>
          {active ? 'In' : 'Out'}
        </button>
      </section>
    </div>
  );
}
export function ProcessingScreen(props: DisplayProps) {
  const { w, dispatch } = useMon();
  const s = w.surface;
  const ch = w.inputs.find((c) => c.id === s.selectedCh)!;
  const mix = w.mixes.find((m) => m.id === s.selectedMix)!;
  const dca = w.dcas.find((g) => g.id === s.dcaSelected);
  const target = [...w.inputs, ...w.mixes].find((c) => c.id === s.mixModeId);
  const focus = (block: Block) => {
    if (s.mixSelected || s.dcaSelected) dispatch({ type: 'surface/selectCh', id: ch.id });
    dispatch({ type: 'surface/procBlock', block });
  };
  const set: Edit = (patch) => dispatch({ type: 'ch/proc', id: ch.id, patch });
  const group = !!dca || s.mixSelected;
  return (
    <Display {...props} side="left">
      <div className="hm-proc">
        <div
          className="hm-badge"
          style={{
            color: !group && ch.color === drumBlue ? 'white' : undefined,
            background: dca ? '#e9618f' : s.mixSelected ? mix.color : ch.color,
          }}
        >
          {dca?.id ?? (s.mixSelected ? 'Aux ' + mix.num : 'Ip ' + ch.num)}
          <b title={dca?.name ?? (s.mixSelected ? mix.name : ch.name)}>
            {dca?.name ?? (s.mixSelected ? mix.name : (ch.shortName ?? ch.name))}
          </b>
        </div>
        <nav>
          {group ? (
            <>
              <b>Overview</b>
              <button onClick={() => focus('OVERVIEW')}>
                Ip {ch.num} · {ch.name}
              </button>
            </>
          ) : (
            (Object.keys(pages) as Block[]).map((b) => (
              <button key={b} aria-pressed={s.procBlock === b} onClick={() => focus(b)}>
                {pages[b]}
              </button>
            ))
          )}
        </nav>
        <button
          className="hm-badge"
          style={{ color: target?.color === drumBlue ? 'white' : undefined, background: target?.color ?? '#ffeb78' }}
          onClick={() => dispatch({ type: 'surface/mixMode', id: null })}
        >
          {target?.shortName ?? target?.name ?? 'Main'}
        </button>
        {group ? (
          <div className="hm-work hm-master">
            <section>
              <b>
                {dca ? 'DCA' : 'Stereo Aux'} · {dca?.name ?? mix.name}
              </b>
              {dca ? (
                <div className="hm-chips">
                  {w.inputs
                    .filter((c) => dca.members.includes(c.id))
                    .map((c) => (
                      <em key={c.id}>{c.name}</em>
                    ))}
                </div>
              ) : (
                <>
                  <strong>{mix.target}</strong>
                  <div className="hm-stereo">
                    L <Meter value={mix.left} />
                    <Meter value={mix.right} /> R
                  </div>
                </>
              )}
              <Value
                name="Master"
                min={0}
                max={100}
                value={dca?.fader ?? mix.master}
                display={displayDb(dca?.fader ?? mix.master) + ' dB'}
                change={(value) =>
                  dispatch(dca ? { type: 'dca/fader', id: dca.id, value } : { type: 'mix/master', id: mix.id, value })
                }
              />
              <button
                aria-pressed={dca?.mute ?? mix.mute}
                onClick={() => dispatch(dca ? { type: 'dca/mute', id: dca.id } : { type: 'mix/mute', id: mix.id })}
              >
                Mute
              </button>
              <button
                onClick={() => {
                  dispatch({ type: 'surface/rightScreen', tab: 'routing' });
                  if (props.expanded) props.expand('right');
                }}
              >
                Routing
              </button>
            </section>
          </div>
        ) : (
          <>
            <aside>
              <button onClick={() => focus('PRE')}>
                Gain
                <i className="hm-dial" style={{ transform: 'rotate(' + (ch.gain * 4 - 90) + 'deg)' }} />
                {ch.gain} dB
              </button>
              <Meter value={ch.meter} />
              <button onClick={() => focus('HPF')}>
                HPF
                <Response ch={{ ...ch, lpfOn: false }} filters />
                {hz(ch.hpfFreq)}
              </button>
              <button onClick={() => focus('HPF')}>
                LPF
                <Response ch={{ ...ch, hpfOn: false }} filters />
                {hz(ch.lpfFreq)}
              </button>
            </aside>
            <div className="hm-work">
              <Editor ch={ch} set={set} block={s.procBlock} focus={focus} />
            </div>
            <aside>
              <button onClick={() => focus('GATE')}>
                Gate
                <Dynamics ch={ch} gate />
                <small>Thres</small>
                {ch.gateThresh} dB
              </button>
              <button onClick={() => focus('COMP')}>
                Comp
                <Dynamics ch={ch} gate={false} />
                <small>Ratio</small>
                {ch.compRatio} : 1<small>Thres</small>
                {ch.compThresh} dB
              </button>
            </aside>
          </>
        )}
        <footer>
          {!group &&
            bands.map((b, i) => (
              <button key={b} style={{ '--line': bandColors[i] } as CSSProperties} onClick={() => focus('PEQ')}>
                <b>
                  {bandLabels[i]}{' '}
                  <small>
                    {hz(ch.eqFreq[i])} · {ch[b]} dB
                  </small>
                </b>
                <Response ch={ch} band={i} />
              </button>
            ))}
        </footer>
      </div>
    </Display>
  );
}
