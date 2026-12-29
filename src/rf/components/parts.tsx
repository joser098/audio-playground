import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { menuView, type MenuNode, type MenuState } from '../../core/menu';
import type { Action } from '../model/reducer';
import type { LedColor, World } from '../model/types';

/* ------------------------------ contexto de simulación ------------------------------ */
export const SimCtx = createContext<{ w: World; dispatch: Dispatch<Action> } | null>(null);
export const useSim = () => useContext(SimCtx)!;
export const usePress = () => {
  const { dispatch } = useSim();
  return (dev: string, btn: string, ch?: number, arg?: number | string) => dispatch({ type: 'press', dev, btn, ch, arg });
};

/* ------------------------------------- LED ------------------------------------- */
export function Led({ c, size = 8, ctl, blink, title }: { c: LedColor | 'yellow'; size?: number; ctl?: string; blink?: boolean; title?: string }) {
  return <i className={`led ${c} ${blink ? 'blink' : ''}`} style={{ width: size, height: size }} data-ctl={ctl} title={title} />;
}

/* --------------------------------- botón de panel --------------------------------- */
export function Btn(props: {
  label?: string;
  ctl: string;
  onClick: () => void;
  w?: number;
  h?: number;
  flash?: boolean;
  className?: string;
  below?: boolean;
  children?: ReactNode;
}) {
  const { w = 30, h = 18 } = props;
  const btn = (
    <button
      className={`pb ${props.flash ? 'flash' : ''} ${props.className ?? ''}`}
      data-ctl={props.ctl}
      style={{ width: w, height: h }}
      onClick={props.onClick}
      aria-label={props.label}
    >
      {props.children}
    </button>
  );
  if (!props.label) return btn;
  return (
    <div className={`pbw ${props.below ? 'below' : ''}`}>
      {!props.below && <span className="silk">{props.label}</span>}
      {btn}
      {props.below && <span className="silk">{props.label}</span>}
    </div>
  );
}

/* ------------------------------------- rueda ------------------------------------- */
export function Knob(props: { onRotate: (d: 1 | -1) => void; onPush?: () => void; ctl: string; size?: number; arrows?: boolean; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [angle, setAngle] = useState(0);
  const [dragging, setDragging] = useState(false);
  const cb = useRef(props.onRotate);
  cb.current = props.onRotate;
  const acc = useRef(0);
  const dragRef = useRef<{ y: number; moved: number; rem: number; active: boolean }>({ y: 0, moved: 0, rem: 0, active: false });
  const rotate = (d: 1 | -1) => {
    setAngle((a) => a + d * 20);
    cb.current(d);
  };
  useEffect(() => {
    const el = ref.current!;
    const h = (e: WheelEvent) => {
      e.preventDefault();
      acc.current += e.deltaY;
      if (Math.abs(acc.current) >= 40) {
        const d = acc.current > 0 ? 1 : -1;
        acc.current = 0;
        setAngle((a) => a + d * 20);
        cb.current(d);
      }
    };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, []);
  const size = props.size ?? 46;
  return (
    <div className="knobw">
      {props.label && <span className="silk">{props.label}</span>}
      <div
        ref={ref}
        className={`knob ${dragging ? 'dragging' : ''}`}
        data-ctl={props.ctl}
        tabIndex={0}
        role="slider"
        aria-label={props.label ?? props.ctl}
        aria-valuenow={angle}
        title="Arrastrá arriba/abajo, usá la rueda del mouse o clic para presionar"
        style={{ width: size, height: size }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          dragRef.current = { y: e.clientY, moved: 0, rem: 0, active: true };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const st = dragRef.current;
          if (!st.active) return;
          const dy = st.y - e.clientY;
          st.y = e.clientY;
          st.moved += Math.abs(dy);
          if (st.moved >= 4 && !dragging) setDragging(true);
          st.rem += dy;
          const step = 12;
          while (Math.abs(st.rem) >= step) {
            const d: 1 | -1 = st.rem > 0 ? 1 : -1;
            st.rem -= d * step;
            rotate(d);
          }
        }}
        onPointerUp={(e) => {
          const st = dragRef.current;
          if (!st.active) return;
          const wasClick = st.moved < 5;
          st.active = false;
          setDragging(false);
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          if (wasClick && props.onPush) props.onPush();
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
          setDragging(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') rotate(1);
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') rotate(-1);
          else if ((e.key === 'Enter' || e.key === ' ') && props.onPush) props.onPush();
          else return;
          e.preventDefault();
        }}
      >
        <div className="knob-cap" style={{ transform: `rotate(${angle}deg)` }}>
          <div className="knob-dot" />
        </div>
      </div>
      {props.arrows !== false && (
        <div className="knob-arrows">
          <button data-ctl={props.ctl} onClick={() => rotate(-1)} aria-label="girar a la izquierda">◀</button>
          <button data-ctl={props.ctl} onClick={() => rotate(1)} aria-label="girar a la derecha">▶</button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ pantalla de menú genérica ------------------------------ */
export function MenuLcd<S>({ s, root, m, rows = 3, title }: { s: S; root: MenuNode<S>[]; m: MenuState; rows?: number; title?: string }) {
  const view = menuView(s, root, m, title);
  if (view.edit) {
    const e = view.edit;
    return (
      <div className="lcd-menu">
        <div className="lcd-title">{view.title} › {e.label}</div>
        {e.lines ? (
          <div className="lcd-lines">{e.lines.map((l) => <div key={l}>{l}</div>)}</div>
        ) : e.textPos !== undefined ? (
          <div className="lcd-edit text">
            {e.value.split('').map((c, i) => (
              <span key={i} className={i === e.textPos ? 'cur' : ''}>{c === ' ' ? ' ' : c}</span>
            ))}
          </div>
        ) : (
          <div className="lcd-edit blinkval">{e.value}</div>
        )}
      </div>
    );
  }
  const sel = view.rows.findIndex((r) => r.selected);
  const start = Math.max(0, Math.min(sel - Math.floor(rows / 2), view.rows.length - rows));
  return (
    <div className="lcd-menu">
      <div className="lcd-title">{view.title}</div>
      {view.rows.slice(start, start + rows).map((r) => (
        <div key={r.label} className={`lcd-row ${r.selected ? 'sel' : ''}`}>
          <span>{r.label}</span>
          <span className="lcd-val">{r.sub ? '›' : r.value}</span>
        </div>
      ))}
    </div>
  );
}

/* --------------------------- columna de LEDs (medidores) --------------------------- */
export function LedBar({ n, lit, colors, vertical = true, size = 6, ctl }: { n: number; lit: (i: number) => boolean; colors: (i: number) => LedColor | 'yellow'; vertical?: boolean; size?: number; ctl?: string }) {
  return (
    <div className={`ledbar ${vertical ? 'v' : 'h'}`} data-ctl={ctl}>
      {Array.from({ length: n }, (_, k) => {
        const i = vertical ? n - 1 - k : k;
        return <Led key={i} c={lit(i) ? colors(i) : 'off'} size={size} />;
      })}
    </div>
  );
}

export function BattIcon({ level, blink }: { level: number; blink?: boolean }) {
  const bars = Math.ceil(level * 5);
  return (
    <span className={`batt ${blink ? 'blink' : ''}`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= bars ? 'on' : ''} />)}
    </span>
  );
}

export function Bnc({ ctl, label }: { ctl: string; label?: string }) {
  return (
    <div className="bncw" data-ctl={ctl}>
      <div className="bnc"><i /></div>
      {label && <span className="silk">{label}</span>}
    </div>
  );
}

/** escala un contenido de ancho fijo para que entre en su contenedor */
export function FitWidth({ width, children }: { width: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(1);
  useEffect(() => {
    const el = ref.current!;
    const calc = () => {
      const natural = Math.max(width, inner.current!.scrollWidth);
      setZ(Math.min(1.15, el.clientWidth / natural));
    };
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    calc();
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={ref} className="fitw">
      <div ref={inner} style={{ width: 'max-content', minWidth: width, zoom: z } as React.CSSProperties}>{children}</div>
    </div>
  );
}
