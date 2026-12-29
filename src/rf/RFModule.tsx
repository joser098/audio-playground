import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { SimCtx } from './components/parts';
import { CONTROLS, type CtlInfo } from './content/controls';
import { LESSONS, problemCount, type Tab } from './content/lessons';
import { isTourDismissed, startRfTour } from './content/tour';
import { reducer, type Fault } from './model/reducer';
import type { World } from './model/types';
import { makeReadyWorld, makeWorld } from './model/world';
import { RackBack } from './views/RackBack';
import { RackFront } from './views/RackFront';
import { Stage } from './views/Stage';
import { Workbench } from './views/Workbench';

const TABS: [Tab, string][] = [
  ['front', '🎛️ Rack (frente)'],
  ['back', '🔌 Rack (atrás)'],
  ['stage', '🎤 Escenario'],
  ['wwb', '💻 Wireless Workbench'],
];

const FAULT_GROUPS: { label: string; items: [Fault, string][] }[] = [
  {
    label: 'Antenas y RF',
    items: [
      ['bias-off', 'Apagar ANTENNA BIAS de RX1'],
      ['cable-antA', 'Desconectar la antena A'],
      ['cascade', 'Sacar los cables de cascada'],
      ['ua-gain', 'UA874 al máximo + mic pegado'],
      ['tv-new', 'Aparece un canal de TV nuevo'],
      ['led-wall', 'Encender la pantalla LED'],
      ['neighbor', 'Sistema vecino en frec. del pastor'],
    ],
  },
  {
    label: 'In-ears',
    items: [
      ['comb-off', 'Apagar el combinador PA821B'],
      ['iem-input', 'Entrada del P10T en -10 dBV'],
      ['rf-off', 'RF apagada en un in-ear'],
    ],
  },
  {
    label: 'Transmisores y red',
    items: [
      ['dup-freq', 'Dos mics en la misma frecuencia'],
      ['battery-low', 'Batería baja en el pastor'],
      ['encryption', 'Cifrado distinto en RX2'],
    ],
  },
];

const boot = (w: World) => reducer(w, { type: 'load', world: w });

export function RFModule() {
  const [w, dispatch] = useReducer(reducer, null, () => boot(makeReadyWorld()));
  const [tab, setTab] = useState<Tab>('front');
  const [mode, setMode] = useState<'explore' | 'lessons'>('explore');
  const [hover, setHover] = useState<CtlInfo | null>(null);
  const [lesson, setLesson] = useState<{ id: string; step: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [wideWwb, setWideWwb] = useState(false);
  const wide = (tab === 'wwb' || tab === 'back') && wideWwb;

  /* reloj de simulación */
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => dispatch({ type: 'tick', dt: 0.1 }), 100);
    return () => clearInterval(t);
  }, [paused]);

  /* avance de lección */
  const L = lesson ? LESSONS.find((l) => l.id === lesson.id)! : null;
  useEffect(() => {
    if (!L || !lesson || lesson.step >= L.steps.length) return;
    if (L.steps[lesson.step].done(w)) {
      const next = lesson.step + 1;
      setLesson({ ...lesson, step: next });
      const nt = L.steps[next]?.tab;
      if (nt) setTab(nt);
    }
  }, [w, L, lesson]);

  const startLesson = (id: string) => {
    const l = LESSONS.find((x) => x.id === id)!;
    dispatch({ type: 'load', world: l.start() });
    setLesson({ id, step: 0 });
    setTab(l.steps[0].tab ?? 'front');
  };

  const lastSeen = useRef<string | null>(null);
  const onOver = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-ctl]');
    const k = el?.dataset.ctl;
    if (k && CONTROLS[k]) setHover(CONTROLS[k]);
    if (k && lastSeen.current !== k) {
      lastSeen.current = k;
      dispatch({ type: 'seen', ctl: k });
    }
  };

  const problems = useMemo(() => {
    const out: { who: string; text: string }[] = [];
    for (const [k, d] of Object.entries(w.d.rx)) {
      const [id, c] = k.split(':');
      const r = w.rx.find((x) => x.id === id)!;
      if (r.power) for (const p of d.problems) out.push({ who: `${id} · ${r.ch[+c].name || 'CH ' + (+c + 1)}`, text: p });
    }
    for (const [k, d] of Object.entries(w.d.iemTx)) {
      const [id, c] = k.split(':');
      const t = w.iem.find((x) => x.id === id)!;
      for (const p of d.problems) out.push({ who: `${id} · ${t.ch[+c].name}`, text: p });
    }
    for (const [id, d] of Object.entries(w.d.iemRx)) for (const p of d.problems) out.push({ who: id, text: p });
    for (const [id, d] of Object.entries(w.d.p9)) for (const p of d.problems) out.push({ who: id, text: p });
    return out;
  }, [w.d, w.rx, w.iem]);

  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    logRef.current?.scrollTo({ top: 1e6 });
  }, [w.log.length]);

  const tourDestroy = useRef<(() => void) | null>(null);
  const openTour = () => {
    tourDestroy.current?.();
    setMode('explore');
    setTab('front');
    setWideWwb(false);
    // esperar un frame para que estén montados los paneles y el rack frontal
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        tourDestroy.current = startRfTour({ onClose: () => (tourDestroy.current = null) });
      });
    });
  };

  useEffect(() => {
    if (isTourDismissed()) return;
    const t = window.setTimeout(() => {
      tourDestroy.current = startRfTour({ onClose: () => (tourDestroy.current = null) });
    }, 350);
    return () => {
      window.clearTimeout(t);
      tourDestroy.current?.();
    };
  }, []);

  return (
    <SimCtx.Provider value={{ w, dispatch }}>
      <div className={`lab2 ${wide ? 'wide' : ''}`} onMouseOver={onOver}>
        {/* ------------------------------ izquierda ------------------------------ */}
        <aside className="side">
          <div className="modesw" data-tour="modes">
            <button className={mode === 'explore' ? 'act' : ''} onClick={() => setMode('explore')}>🧪 Explorar</button>
            <button className={mode === 'lessons' ? 'act' : ''} onClick={() => setMode('lessons')}>📘 Lecciones</button>
          </div>

          {mode === 'explore' ? (
            <div className="explore-wrap" data-tour="explore-tools">
              <div className="panel">
                <h3>Escenario inicial</h3>
                <div className="col-btns">
                  <button className="btn full" onClick={() => { setLesson(null); dispatch({ type: 'load', world: makeReadyWorld() }); }}>✅ Domingo listo (todo funcionando)</button>
                  <button className="btn full" onClick={() => { setLesson(null); dispatch({ type: 'load', world: makeWorld() }); }}>⏻ Rack apagado (empezar de cero)</button>
                </div>
              </div>
              <div className="panel">
                <h3>Romper algo 🔧</h3>
                <p className="small muted">Provocá una falla y mirá qué cambia en los equipos. Después intentá arreglarla.</p>
                <div className="fault-groups">
                  {FAULT_GROUPS.map((g) => (
                    <div key={g.label} className="fault-group">
                      <span className="fault-glabel">{g.label}</span>
                      <div className="faults">
                        {g.items.map(([f, l]) => (
                          <button key={f} className="fault" onClick={() => dispatch({ type: 'break', fault: f })}>{l}</button>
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
                    {LESSONS.map((l, i) => (
                      <li key={l.id}>
                        <button onClick={() => startLesson(l.id)}>
                          <span className="lnum">{i + 1}</span>
                          <span>
                            <b>{l.title}</b>
                            <small><em className={`lvl ${l.level}`}>{l.level}</em>{l.intro}</small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="small muted mt">Vamos a sumar más lecciones a medida que avancemos.</p>
                </>
              ) : (
                <>
                  <div className="panel-head">
                    <h3>{L.title}</h3>
                    <button className="link" onClick={() => setLesson(null)}>← lecciones</button>
                  </div>
                  <p className="small">{L.intro}</p>
                  <div className="progress"><i style={{ width: `${(lesson!.step / L.steps.length) * 100}%` }} /></div>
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
                      <button className="btn small" onClick={() => startLesson(L.id)}>Repetir</button>{' '}
                      <button className="btn small primary" onClick={() => setLesson(null)}>Otra lección</button>
                    </div>
                  )}
                  <button className="link mt" onClick={() => startLesson(L.id)}>↺ Reiniciar lección</button>
                </>
              )}
            </div>
          )}
        </aside>

        {/* ------------------------------ centro ------------------------------ */}
        <main className="center2">
          <div className="tabs" data-tour="tabs">
            {TABS.map(([k, l]) => (
              <button key={k} className={`tab ${tab === k ? 'act' : ''}`} onClick={() => setTab(k)}>{l}</button>
            ))}
            <span className="spacer" />
            {w.held && (
              <span className={`pill ${w.ir ? 'ir' : 'held-pill'}`} title="Equipo actualmente en tu mano">
                {w.ir ? `IR · ${w.held} → ${w.ir.unit}` : `✋ ${w.held}`}
                <button className="pill-x" onClick={() => dispatch({ type: 'hold', dev: null })} aria-label="Soltar">✕</button>
              </span>
            )}
            {wide && (
              <button
                className={`pill status-pill ${problems.length ? 'bad' : 'ok'}`}
                onClick={() => setWideWwb(false)}
                title="Mostrar paneles laterales y diagnóstico"
              >
                {problems.length ? `⚠ ${problems.length}` : '✓ OK'}
              </button>
            )}
            {(tab === 'wwb' || tab === 'back') && (
              <button className="tab-tool" onClick={() => setWideWwb(!wideWwb)}>
                {wideWwb ? '⇤ Paneles' : '⛶ Ampliar'}
              </button>
            )}
            <button className="tab-tool" data-tour="tour-btn" onClick={openTour} title="Abrir guía rápida del módulo RF">
              ? Tour
            </button>
            <button className={`tab-tool ${paused ? 'warn' : ''}`} onClick={() => setPaused(!paused)}>
              {paused ? '▶ Reanudar' : '⏸ Pausar'}
            </button>
          </div>
          {wide && L && lesson && (
            <div className="lesson-strip">
              <span className="ls-badge">{L.title} · {Math.min(lesson.step + 1, L.steps.length)}/{L.steps.length}</span>
              <span className="ls-text">
                {lesson.step >= L.steps.length ? '🎉 ¡Lección completa! ' + L.outro : L.steps[lesson.step].text}
              </span>
              {lesson.step < L.steps.length && L.steps[lesson.step].hint && (
                <span className="ls-hint">💡 {L.steps[lesson.step].hint}</span>
              )}
              <button className="link" onClick={() => setWideWwb(false)}>ver pasos</button>
            </div>
          )}
          {tab === 'front' && <RackFront />}
          {tab === 'back' && <RackBack />}
          {tab === 'stage' && <Stage />}
          {tab === 'wwb' && <Workbench />}
        </main>

        {/* ------------------------------ derecha ------------------------------ */}
        <aside className="side">
          <div className="panel ctl-info" data-tour="help">
            <h3>¿Qué es esto?</h3>
            {hover ? (
              <>
                <b>{hover.t}</b>
                <p>{hover.d}</p>
                {hover.tip && <p className="tip">💡 {hover.tip}</p>}
              </>
            ) : (
              <p className="muted small">Pasá el mouse por cualquier botón, LED, pantalla o conector para ver qué hace.</p>
            )}
          </div>
          <div className="panel" data-tour="diag">
            <div className="panel-head">
              <h3>Diagnóstico</h3>
              <span className={`badge ${problems.length ? 'bad' : 'ok'}`}>{problems.length || '✓'}</span>
            </div>
            {mode === 'lessons' && L?.id === 'diagnostico' && lesson!.step < L.steps.length ? (
              <details>
                <summary className="small muted">Ver pistas ({problemCount(w)} problemas)</summary>
                <ProblemList list={problems} />
              </details>
            ) : (
              <ProblemList list={problems} />
            )}
          </div>
          <div className="panel logp" data-tour="log">
            <h3>Registro</h3>
            <div className="log" ref={logRef}>
              {w.log.slice(-60).map((l, i) => (
                <div key={i} className={`logl ${l.level}`}>{l.text}</div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </SimCtx.Provider>
  );
}

function ProblemList({ list }: { list: { who: string; text: string }[] }) {
  if (!list.length) return <p className="ok-text small">Todo funcionando: no hay problemas detectados.</p>;
  return (
    <ul className="probs">
      {list.slice(0, 14).map((p, i) => (
        <li key={i}><b>{p.who}</b> {p.text}</li>
      ))}
      {list.length > 14 && <li className="muted">… y {list.length - 14} más</li>}
    </ul>
  );
}
