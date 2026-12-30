/// <reference types="vite/client" />
import { openShared } from './shared';
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { useMon } from '../context';
import { type InputReading } from '../model/levels';
import { LocalMixer, listeningBus } from './LocalMixer';
import { openRecording, type Recording } from './wav';
import './multitrack.css';

const privateOrigin = 'https://audio-lab-stream.josejaramillo098.workers.dev';
const privatePlayer = location.origin === privateOrigin;
const teamSession = import.meta.env.TEAM_SESSION || privatePlayer;
function SignOut() {
  return privatePlayer ? (
    <a className="mt-account" href="/cdn-cgi/access/logout">
      Cerrar sesión
    </a>
  ) : null;
}
const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
interface Props {
  meterSource: MutableRefObject<(() => InputReading[]) | null>;
  paused: boolean;
  explore: boolean;
}
export function Multitrack({ meterSource, paused, explore }: Props) {
  const { w, dispatch } = useMon();
  const [recording, setRecording] = useState<Recording | null>(null);
  const [loading, setLoading] = useState(!!teamSession);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(0);
  const [bus, setBus] = useState('MAIN');
  const [volume, setVolume] = useState(20);
  const [a, setA] = useState(0),
    [b, setB] = useState(0),
    [loop, setLoop] = useState(false);
  const [editing, edit] = useState(false);
  const player = useRef<LocalMixer | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const sharedRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    if (teamSession) void load();
    return () => sharedRequest.current?.abort();
  }, []);
  const dragging = useRef(false);
  const available = explore && !paused && w.env.bandPlaying;
  function stop() {
    const current = player.current;
    if (current) {
      setFrame(current.position());
      current.close();
      player.current = null;
    }
    setPlaying(false);
  }
  useEffect(
    () => () => {
      request.current++;
      player.current?.close();
      player.current = null;
    },
    [],
  );
  useLayoutEffect(() => {
    meterSource.current = recording && explore ? () => player.current?.meters() ?? [] : null;
    return () => {
      meterSource.current = null;
    };
  }, [recording, explore, meterSource]);
  useEffect(() => {
    if (!available) stop();
  }, [available]);
  useEffect(() => {
    player.current?.update(w, { bus, volume });
    if (player.current) setFrame(player.current.position());
  }, [w, bus, volume]);
  function unload() {
    sharedRequest.current?.abort();
    request.current++;
    stop();
    setRecording(null);
    setError('');
    setLoading(false);
  }
  async function load(files?: File[]) {
    if (files && !files.length) return;
    sharedRequest.current?.abort();
    const controller = (sharedRequest.current = new AbortController());
    const id = ++request.current;
    stop();
    setLoading(true);
    setError('');
    try {
      const names = w.inputs.map((ch) => ch.name);
      const r = files
        ? await openRecording(files, names)
        : await openShared('./multitrack/manifest.json', names, controller.signal);
      if (id !== request.current) return;
      setRecording(r);
      setFrame(0);
      setA(0);
      setB(r.frames);
      setLoop(false);
      setBus(!r.mapping.some((i) => i >= 0) && r.reference.length ? 'REF' : 'MAIN');
      edit(!r.mapping.some((i) => i >= 0));
    } catch (e) {
      if (id === request.current && !controller.signal.aborted)
        setError(e instanceof Error ? e.message : 'No se pudieron abrir las pistas.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }
  function start(position: number) {
    if (!recording || !available) return;
    stop();
    setError('');
    const start = loop && (position < a || position >= b) ? a : position >= recording.frames ? 0 : position;
    try {
      const done = (message?: string) => {
        if (player.current !== instance) return;
        stop();
        if (message) setError(message);
      };
      const instance = new LocalMixer({ recording, start, loop: loop ? [a, b] : undefined }, w, { bus, volume }, done);
      player.current = instance;
      setPlaying(true);
      setFrame(start);
      void instance.play().catch(() => done('No se pudo iniciar la salida de audio del navegador.'));
    } catch {
      setError('No se pudo abrir el motor de audio. Probá en Chrome o Edge para computadora.');
    }
  }
  if (!explore) return null;
  const r = recording;
  const assigned = r?.mapping.filter((n) => n >= 0).length ?? 0;
  const current = listeningBus(w, bus);
  const pfl = bus !== 'REF' && [...w.inputs, ...w.mixes].some((ch) => ch.pafl);
  const validLoop = r && b - a >= r.rate;
  return (
    <section className="mt">
      <input
        hidden
        type="file"
        multiple
        ref={picker}
        {...{ webkitdirectory: '' }}
        aria-label="Carpeta de pistas WAV"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void load(files);
        }}
      />
      {!r ? (
        <div className="mt-line">
          <b>Multitrack</b>
          {teamSession && (
            <button disabled={loading} onClick={() => void load()}>
              {loading ? 'Cargando…' : 'Abrir multitrack del equipo'}
            </button>
          )}
          <button disabled={loading} onClick={() => picker.current?.click()}>
            Abrir carpeta WAV
          </button>
          {!teamSession && (
            <a className="mt-account" href={privateOrigin + '/monitores'} target="_blank" rel="noopener noreferrer">
              Multitrack del equipo ↗
            </a>
          )}
          {!teamSession && <span>Ingresá con tu correo autorizado para escuchar la reunión.</span>}
          <SignOut />
        </div>
      ) : (
        <>
          <div className="mt-line">
            <button
              className="mt-play"
              disabled={!available || loading || (!assigned && bus !== 'REF')}
              onClick={() => (playing ? stop() : start(frame))}
            >
              {playing ? (player.current?.buffering() ? 'Cargando… ×' : 'Ⅱ Pausa') : '▶ Play'}
            </button>
            <button
              aria-label="Volver al inicio"
              onClick={() => {
                stop();
                setFrame(loop ? a : 0);
              }}
            >
              ↤
            </button>
            <output>
              {clock(frame / r.rate)} / {clock(r.frames / r.rate)}
            </output>
            <input
              className="mt-pos"
              type="range"
              min={0}
              max={r.frames}
              value={frame}
              aria-label="Posición de la grabación"
              aria-valuetext={clock(frame / r.rate)}
              onPointerDown={(e) => {
                dragging.current = playing;
                e.currentTarget.setPointerCapture(e.pointerId);
                stop();
              }}
              onChange={(e) => {
                if (playing) stop();
                setFrame(e.target.valueAsNumber);
              }}
              onPointerUp={(e) => {
                if (dragging.current) start(e.currentTarget.valueAsNumber);
                dragging.current = false;
              }}
              onPointerCancel={() => (dragging.current = false)}
            />
            <button
              title="Marcar inicio del bucle"
              onClick={() => {
                stop();
                setLoop(false);
                setA(frame);
                if (b <= frame) setB(r.frames);
              }}
            >
              A {clock(a / r.rate)}
            </button>
            <button
              title="Marcar fin del bucle"
              disabled={frame - a < r.rate}
              onClick={() => {
                stop();
                setLoop(false);
                setB(frame);
              }}
            >
              B {clock(b / r.rate)}
            </button>
            <button
              aria-pressed={loop}
              disabled={!validLoop}
              onClick={() => {
                stop();
                if (!loop) setFrame(a);
                setLoop(!loop);
              }}
            >
              ↻ Bucle
            </button>
            <SignOut />
            <button aria-label="Cerrar multitrack" onClick={unload}>
              ×
            </button>
          </div>
          <div className="mt-line">
            <button aria-expanded={editing} onClick={() => edit(!editing)}>
              Pistas · {assigned}/{w.inputs.length}
            </button>
            <span>
              {r.format === 'opus' ? 'Equipo · ' : ''}
              {r.tracks.length} canales · {r.rate / 1000} kHz ·{' '}
              {r.format === 'opus' ? 'Opus' : r.tracks[0].bytes * 8 + ' bits'}
            </span>
            <label>
              Escucha{' '}
              <select aria-label="Escucha del multitrack" value={bus} onChange={(e) => setBus(e.target.value)}>
                <option value="MAIN">Main</option>
                {w.mixes.map((m) => (
                  <option key={m.id} value={m.id}>
                    Aux {m.num} · {m.name}
                  </option>
                ))}
                <option value="PHONES">Phones DM0</option>
                {!!r.reference.length && <option value="REF">Referencia · MIX L/R</option>}
              </select>
            </label>
            {pfl && (
              <button aria-pressed="true" onClick={() => dispatch({ type: 'pafl/clear' })}>
                PAFL · {w.mixes.find((m) => m.pafl)?.name ?? 'Entrada'} ×
              </button>
            )}
            <label className="mt-level">
              Volumen{' '}
              <input
                type="range"
                aria-label="Volumen local"
                value={volume}
                onChange={(e) => setVolume(e.target.valueAsNumber)}
              />
              {volume}%
            </label>
          </div>
          {!available ? (
            <p>{paused ? 'Reanudá la simulación antes de reproducir.' : 'Activá Banda tocando para reproducir.'}</p>
          ) : bus === 'REF' ? (
            <p>Escuchás MIX L/R tal como se grabó. Volvé a Main o a un auxiliar para escuchar tus ajustes.</p>
          ) : !w.d.ready || !w.d.clockLocked ? (
            <p>El DM0 necesita encendido, Ready y sincronía para dar señal.</p>
          ) : bus === 'PHONES' && (!w.dm0.phonesConnected || !w.dm0.phonesLevel || current === 'SILENT') ? (
            <p>Conectá Phones en el rack, subí su nivel y activá PAFL.</p>
          ) : !assigned ? (
            <p>Elegí las pistas que querés enviar a la consola.</p>
          ) : null}
          {editing && (
            <div className="mt-edit">
              <div className="mt-line">
                <b>Pistas → entradas de consola</b>
                <span>Podés cambiar las asignaciones con la reproducción en pausa.</span>
                <button disabled={loading} onClick={() => picker.current?.click()}>
                  Cambiar carpeta
                </button>
              </div>
              <div className="mt-rows">
                {w.inputs.map((ch, i) => (
                  <label key={ch.id}>
                    <span
                      title={ch.name + ' · ' + ch.source + ' ' + (ch.sourceCh || '—')}
                      style={{ borderLeft: '4px solid ' + ch.color, paddingLeft: 4 }}
                    >
                      {ch.num} · {ch.shortName ?? ch.name}
                    </span>
                    <select
                      aria-label={'WAV para ' + ch.name}
                      value={r.mapping[i]}
                      disabled={playing || loading}
                      onChange={(e) => {
                        const mapping = [...r.mapping];
                        mapping[i] = Number(e.target.value);
                        setRecording({ ...r, mapping });
                      }}
                    >
                      <option value={-1}>Sin pista</option>
                      {r.tracks.map((track, j) => (
                        <option key={j} value={j}>
                          {track.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {w.template === 'v11' ? (
                <span>Los pares L/R arrancan paneados. Las entradas sin pista quedan en silencio.</span>
              ) : (
                <div className="mt-line">
                  <span>Para pares estéreo usá entradas consecutivas y ajustá PAN en la consola.</span>
                  <button
                    disabled={w.d.surfaceStatus === 'down'}
                    onClick={() => {
                      dispatch({ type: 'ch/proc', id: 'IN11', patch: { pan: -100 } });
                      dispatch({ type: 'ch/proc', id: 'IN12', patch: { pan: 100 } });
                    }}
                  >
                    Pan 11 L / 12 R
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
