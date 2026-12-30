import { useEffect, useRef } from 'react';

interface RotaryProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  size?: number;
  color?: string;
  label?: string;
  display?: string;
  onChange: (v: number) => void;
  title?: string;
  ctl?: string;
}

/** Encoder rotativo estilo Allen & Heath Harmony UI / S5000 (arrastrar vertical, rueda o flechas) */
export function Rotary({
  value,
  min,
  max,
  step = 1,
  size = 34,
  color = '#38bdf8',
  label,
  display,
  onChange,
  title,
  ctl,
}: RotaryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef({ value, min, max, step, onChange });
  latest.current = { value, min, max, step, onChange };
  const drag = useRef<{ y: number; start: number; active: boolean }>({ y: 0, start: 0, active: false });

  const clampStep = (v: number) => {
    const c = Math.max(latest.current.min, Math.min(latest.current.max, v));
    return Math.round(c / latest.current.step) * latest.current.step;
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const { value: v, step: s, onChange: cb } = latest.current;
      cb(clampStep(v + dir * s));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const norm = max === min ? 0 : (value - min) / (max - min);
  const angle = -135 + norm * 270;
  const r = size / 2 - 2;
  const circ = 2 * Math.PI * r;
  const arcLen = circ * 0.75;

  return (
    <div className="ah-rot-wrap" data-ctl={ctl} title={title ?? `${label ?? ''}: ${display ?? value}`}>
      {label && <span className="ah-rot-lbl">{label}</span>}
      <div
        ref={ref}
        className="ah-rot"
        tabIndex={0}
        role="slider"
        aria-label={title?.split(' · ').slice(0, 2).join(' · ') ?? label ?? 'Rotary'}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        style={{ width: size, height: size }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = { y: e.clientY, start: value, active: true };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current.active) return;
          const dy = drag.current.y - e.clientY;
          const span = max - min;
          const next = clampStep(drag.current.start + (dy / 110) * span);
          if (next !== value) onChange(next);
        }}
        onPointerUp={(e) => {
          drag.current.active = false;
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          drag.current.active = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(clampStep(value + step));
          else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onChange(clampStep(value - step));
          else return;
          e.preventDefault();
        }}
      >
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#1e2530"
            strokeWidth={3}
            strokeDasharray={`${arcLen} ${circ}`}
            strokeLinecap="round"
            transform={`rotate(135 ${size / 2} ${size / 2})`}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={3}
            strokeDasharray={`${arcLen * norm} ${circ}`}
            strokeLinecap="round"
            transform={`rotate(135 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="ah-rot-cap" style={{ transform: `rotate(${angle}deg)` }}>
          <i style={{ background: color }} />
        </div>
      </div>
      {display !== undefined && <span className="ah-rot-val mono">{display}</span>}
    </div>
  );
}
