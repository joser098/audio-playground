import { useEffect, useReducer, useRef, useState } from 'react';
import { MON_CONTROLS, type MonCtlInfo } from './content/controls';
import { MON_LESSONS } from './content/lessons';
import { isMonTourDismissed, startMonTour } from './content/tour';
import { MonCtx } from './context';
import { monReducer, type MonFault } from './model/reducer';
import type { MonTab, MonWorld } from './model/types';
import { makeChurchWorld } from './model/v11';
import { PatchView } from './views/PatchView';
import { RackView } from './views/RackView';
import { SurfaceView } from './views/SurfaceView';
import { Multitrack } from './audio/Multitrack';
import type { InputReading } from './model/levels';
import './mon.css';

const TABS: [MonTab, string][] = [
  ['surface', '🎛️ Superficie S5000'],
  ['rack', '🔌 Rack DM0 y DX012'],
  ['patch', '🔀 I/O Patch'],
];

const FAULT_GROUPS: { label: string; items: [MonFault, string][] }[] = [
  {
    label: 'S5000 ↔ DM0',
    items: [
      ['gace-drop-b', 'Cortar redundancia gigaACE B'],
      ['gace-drop-all', 'Desconectar S5000 del DM0'],
      ['dm0-psu-b', 'Apagar PSU B del DM0'],
    ],
  },
  {
    label: 'DX012 en cascada',
    items: [
      ['dx1-redundant', 'Pasar DX012 #1 a Redundant'],
      ['dx-cable-break', 'Sacar cable DX1 → DX2'],
      ['dx1-aes', 'Poner Out 5–8 de DX1 en AES3'],
    ],
  },
  {
    label: 'Placas I/O',
    items: [
      ['dante-down', 'Desconectar placa Dante 128×128'],
      ['foh-split-down', 'Cortar split gigaACE con FOH'],
    ],
  },
];

const boot = (w: MonWorld) => monReducer(w, { type: 'load', world: w });

export function MonModule() {
  const [w, dispatch] = useReducer(monReducer, null, () => boot(makeChurchWorld()));
  const [dxTab, setDxTab] = useState('DX1');
  const [tab, setTab] = useState<MonTab>('surface');
  const [mode, setMode] = useState<'explore' | 'lessons'>('explore');
  const [hover, setHover] = useState<MonCtlInfo | null>(null);
  const [lesson, setLesson] = useState<{ id: string; step: number } | null>(null);
  const meterSource = useRef<(() => InputReading[]) | null>(null);
  const [paused, setPaused] = useState(false);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = window.setInterval(() => dispatch({ type: 'tick', dt: 0.12, readings: meterSource.current?.() }), 120);
    return () => window.clearInterval(t);
  }, [paused]);

  const L = lesson ? MON_LESSONS.find((l) => l.id === lesson.id)! : null;
  useEffect(() => {
    if (mode !== 'lessons' || !L || !lesson || lesson.step >= L.steps.length) return;
    if (L.steps[lesson.step].done(w, tab)) {
      const next = lesson.step + 1;
      setLesson({ ...lesson, step: next });
      const nt = L.steps[next]?.tab;
      if (nt) setTab(nt);
    }
  }, [w, L, lesson, tab, mode]);

  const saved = useRef<MonWorld | null>(null);
  const explore = () => {
    if (saved.current) {
      dispatch({ type: 'load', world: saved.current });
      saved.current = null;
      setLesson(null);
      setDxTab('DX1');
      setHover(null);
    }
    setMode('explore');
  };
  const startLesson = (id: string) => {
    saved.current ??= w;
    const l = MON_LESSONS.find((x) => x.id === id)!;
    setWide(false);
    setPaused(false);
    dispatch({ type: 'load', world: l.start() });
    setHover(null);
    setDxTab('DX1');
    setLesson({ id, step: 0 });
    setTab(l.steps[0].tab ?? 'surface');
  };

  const onOver = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-ctl]');
    const k = el?.dataset.ctl;
    if (el?.dataset.inspect === 'DX1-5' && w.events.aesInspected === undefined) dispatch({ type: 'inspect/aes' });
    if (k && MON_CONTROLS[k]) setHover(MON_CONTROLS[k]);
  };

  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    logRef.current?.scrollTo({ top: 1e6 });
  }, [w.log]);

  const tourDestroy = useRef<(() => void) | null>(null);
  const openTour = () => {
    tourDestroy.current?.();
    explore();
    setWide(false);
    setTab('surface');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        tourDestroy.current = startMonTour({ onClose: () => (tourDestroy.current = null) });
      });
    });
  };

  useEffect(() => {
    if (isMonTourDismissed()) return;
    const t = window.setTimeout(() => {
      tourDestroy.current = startMonTour({ onClose: () => (tourDestroy.current = null) });
    }, 350);
    return () => {
      window.clearTimeout(t);
      tourDestroy.current?.();
    };
  }, []);

  const problems = w.d.problems;

  return (
    <MonCtx.Provider value={{ w, dispatch, dxTab, setDxTab }}>
      <div className={`lab2 mon-lab ${wide ? 'wide' : ''}`} onMouseOver={onOver}>
        {/* Panel izquierdo */}
        <aside className="side">
          <div className="modesw">
            <button className={mode === 'explore' ? 'act' : ''} onClick={explore}>
              🧪 Explorar
            </button>
            <button className={mode === 'lessons' ? 'act' : ''} onClick={() => setMode('lessons')}>
              📘 Lecciones
            </button>
          </div>

          {mode === 'explore' ? (
            <div className="explore-wrap">
              <div className="panel">
                <h3>Monitores · V11</h3>
                <div className="col-btns">
                  <button
                    className="btn full"
                    onClick={() => {
                      setLesson(null);
                      dispatch({ type: 'load', world: makeChurchWorld() });
                    }}
                  >
                    ✅ Domingo listo (todo en línea)
                  </button>
                  <button
                    className="btn full"
                    onClick={() => {
                      setLesson(null);
                      dispatch({ type: 'load', world: makeChurchWorld(false) });
                    }}
                  >
                    ⏻ Rack apagado (desde cero)
                  </button>
                  <button
                    className={`toggle ${w.env.bandPlaying ? 'on' : ''}`}
                    onClick={() => dispatch({ type: 'env/toggle', key: 'bandPlaying' })}
                  >
                    {w.env.bandPlaying ? '🎵 Banda tocando' : '🔇 Banda en silencio'}
                  </button>
                </div>
              </div>
              <div className="panel">
                <h3>Romper algo 🔧</h3>
                <p className="small muted">Elegí una falla del sistema y practicá cómo resolverla.</p>
                <div className="fault-groups">
                  {FAULT_GROUPS.map((g) => (
                    <div key={g.label} className="fault-group">
                      <span className="fault-glabel">{g.label}</span>
                      <div className="faults">
                        {g.items.map(([f, l]) => (
                          <button key={f} className="fault" onClick={() => dispatch({ type: 'break', fault: f })}>
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="panel">
              {!L ? (
                <>
                  <h3>Lecciones</h3>
                  <ul className="lesson-list">
                    {MON_LESSONS.map((l, i) => (
                      <li key={l.id}>
                        <button onClick={() => startLesson(l.id)}>
                          <span className="lnum">{i + 1}</span>
                          <span>
                            <b>{l.title}</b>
                            <small>
                              <em className={`lvl ${l.level}`}>{l.level}</em>
                              {l.intro}
                            </small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <div className="panel-head">
                    <h3>{L.title}</h3>
                    <button className="link" onClick={() => setLesson(null)}>
                      ← lecciones
                    </button>
                  </div>
                  <p className="small">{L.intro}</p>
                  <div className="progress">
                    <i style={{ width: `${(lesson!.step / L.steps.length) * 100}%` }} />
                  </div>
                  <ol className="steps">
                    {L.steps.map((s, i) => (
                      <li key={i} className={i < lesson!.step ? 'done' : i === lesson!.step ? 'current' : ''}>
                        {s.text}
                        {i === lesson!.step && s.hint && <div className="hint">💡 {s.hint}</div>}
                      </li>
                    ))}
                  </ol>
                  {lesson!.step >= L.steps.length && (
                    <div className="outro">
                      <b>🎉 ¡Lección completa!</b>
                      <p>{L.outro}</p>
                      <button className="btn small" onClick={() => startLesson(L.id)}>
                        Repetir
                      </button>{' '}
                      <button className="btn small primary" onClick={() => setLesson(null)}>
                        Otra lección
                      </button>
                    </div>
                  )}
                  <button className="link mt" onClick={() => startLesson(L.id)}>
                    ↺ Reiniciar lección
                  </button>
                </>
              )}
            </div>
          )}
        </aside>

        {/* Centro */}
        <main className="center2">
          <div className="tabs" data-tour="mon-tabs">
            {TABS.map(([k, l]) => (
              <button key={k} className={`tab ${tab === k ? 'act' : ''}`} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
            <span className="spacer" />
            <button className="tab-tool" onClick={() => setWide(!wide)}>
              {wide ? '⇤ Paneles' : '⛶ Ampliar'}
            </button>
            <button className="tab-tool" data-tour="mon-tour-btn" onClick={openTour} title="Abrir guía rápida de Monitores">
              ? Tour
            </button>
            <button className={`tab-tool ${paused ? 'warn' : ''}`} onClick={() => setPaused(!paused)}>
              {paused ? '▶ Reanudar' : '⏸ Pausar'}
            </button>
          </div>
          <Multitrack meterSource={meterSource} paused={paused} explore={mode === 'explore'} />
          {tab === 'surface' && <SurfaceView key={w.template ?? 'lesson'} openPatch={() => setTab('patch')} />}
          {tab === 'rack' && <RackView />}
          {tab === 'patch' && <PatchView showSurface={() => setTab('surface')} />}
        </main>

        {/* Derecha */}
        <aside className="side">
          <div className="panel ctl-info" data-tour="mon-help">
            <h3>¿Qué es esto?</h3>
            {hover ? (
              <>
                <b>{hover.t}</b>
                <p>{hover.d}</p>
                {hover.tip && <p className="tip">💡 {hover.tip}</p>}
              </>
            ) : (
              <p className="muted small">
                Pasá el mouse por pantallas, faders, placas I/O, switches o conectores para ver qué hacen.
              </p>
            )}
          </div>
          <div className="panel">
            <div className="panel-head">
              <h3>Diagnóstico</h3>
              <span className={`badge ${problems.length ? 'bad' : 'ok'}`}>{problems.length || '✓'}</span>
            </div>
            {!problems.length ? (
              <p className="ok-text small">S5000, DM0, placas y salidas en línea.</p>
            ) : (
              <ul className="probs">
                {problems.slice(0, 12).map((p, i) => (
                  <li key={i}>
                    <b>{p.who}</b> {p.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="panel logp">
            <h3>Registro</h3>
            <div className="log" ref={logRef}>
              {w.log.slice(-50).map((l, i) => (
                <div key={i} className={`logl ${l.level}`}>
                  {l.text}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </MonCtx.Provider>
  );
}
