import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useMon } from '../context';
import './harmony.css';

export type DisplaySide = 'left' | 'right';
export type DisplayProps = { expanded: DisplaySide | null; expand: (s: DisplaySide | null) => void };
export const screens = { meters: 'Meters', io: 'I/O', scenes: 'Scenes', system: 'MixRack', routing: 'Routing' } as const;

// Dos escalas del mismo panel. El diálogo nativo permite salir con Escape y mantiene el foco.
export function Display({ side, expanded, expand, children }: DisplayProps & { side: DisplaySide; children: ReactNode }) {
  const { w, dispatch } = useMon();
  const modal = useRef<HTMLDialogElement>(null);
  const large = expanded === side;
  const name = side === 'left' ? 'Processing' : 'System';
  const panel = useRef<HTMLDivElement>(null);
  const s = w.surface;
  useLayoutEffect(() => {
    if (!large) {
      // La primera pulsación amplía la pantalla sin modificar los controles de la vista previa.
      panel.current!.inert = true;
      return;
    }
    const dialog = modal.current!;
    const el = panel.current!;
    dialog.showModal();
    const resize = () => el.style.setProperty('--magnification', String(el.clientWidth / 800));
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => {
      observer.disconnect();
      dialog.close();
    };
  }, [large]);
  const view = (
    <div className="hm-fit" ref={panel}>
      <div className="hm">{children}</div>
    </div>
  );
  return (
    <div className="ds-screen">
      <button
        type="button"
        className="hm-expand"
        aria-label={`Ampliar ${name}`}
        aria-haspopup="dialog"
        title={`Ampliar ${name}`}
        onClick={() => expand(side)}
      />
      {large ? (
        <dialog
          ref={modal}
          className="hm-modal"
          aria-label={name}
          onCancel={() => expand(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) expand(null);
          }}
        >
          <div className="hm-tools">
            <button aria-pressed={side === 'left'} onClick={() => expand('left')}>
              Processing
            </button>
            <button aria-pressed={side === 'right'} onClick={() => expand('right')}>
              System
            </button>
            <select
              aria-label="Sel · Canal o auxiliar"
              value={s.dcaSelected ?? (s.mixSelected ? s.selectedMix : (s.selectedCh ?? ''))}
              onChange={(e) => {
                const id = e.target.value;
                if (id.startsWith('DCA')) {
                  dispatch({ type: 'dca/select', id });
                  expand('right');
                } else if (id.startsWith('MIX')) dispatch({ type: 'surface/selectMix', id });
                else dispatch({ type: 'surface/selectCh', id });
              }}
            >
              {w.inputs.map((c) => (
                <option key={c.id} value={c.id}>
                  IP {c.num} · {c.name}
                </option>
              ))}
              {w.mixes.map((m) => (
                <option key={m.id} value={m.id}>
                  Aux {m.num} · {m.name}
                </option>
              ))}
              {w.dcas.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.id} · {g.name}
                </option>
              ))}
            </select>
            <button onClick={() => expand(null)}>Volver a la consola ×</button>
          </div>
          {view}
          <div className="hm-tools">
            {side === 'right' ? (
              Object.entries(screens).map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={id === s.rightScreen}
                  onClick={() => dispatch({ type: 'surface/rightScreen', tab: id as keyof typeof screens })}
                >
                  {label}
                </button>
              ))
            ) : (
              <span>Arrastrá los puntos del gráfico o ajustá los valores con las flechas.</span>
            )}
          </div>
        </dialog>
      ) : (
        view
      )}
    </div>
  );
}

export function Meter({ value, red = false }: { value: number; red?: boolean }) {
  const pct = red ? value : Math.max(0, 1 + Math.log10(Math.max(0.001, value)) / 3);
  return (
    <i className={'hm-meter' + (red ? ' gr' : '')}>
      <i style={{ height: (1 - Math.min(pct, 1)) * 100 + '%' }} />
    </i>
  );
}

export function Value({
  name,
  value,
  min,
  max,
  step = 1,
  display,
  change,
  log = false,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display: string;
  change: (value: number) => void;
  log?: boolean;
}) {
  const ratio = log ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min);
  return (
    <label className="hm-value" title={name + ' · ' + display}>
      <span>{display}</span>
      <i style={{ width: ratio * 100 + '%' }} />
      <input
        type="range"
        aria-label={name}
        aria-valuetext={display}
        value={log ? Math.round(ratio * 1000) : value}
        onKeyDown={
          log
            ? (e) => {
                if (!['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'].includes(e.key)) return;
                e.preventDefault();
                const direction = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1;
                change(Math.min(max, Math.max(min, value + direction * Math.max(1, Math.round(value / 100)))));
              }
            : undefined
        }
        min={log ? 0 : min}
        max={log ? 1000 : max}
        step={log ? 1 : step}
        onChange={(e) =>
          change(log ? Math.round(min * (max / min) ** (e.target.valueAsNumber / 1000)) : e.target.valueAsNumber)
        }
      />
    </label>
  );
}
export const hz = (v: number) => (v >= 1000 ? (v / 1000).toFixed(2) + ' kHz' : v + ' Hz');
export const bandColors = ['#bd4be4', '#25c6c4', '#427bde', '#fa4640'];
export const bandLabels = ['LF', 'LM', 'HM', 'HF'];
