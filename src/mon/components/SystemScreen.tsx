import { quickMixes } from '../model/layers';
import { outputBanks } from '../model/outputs';
import { useRef, useState, type CSSProperties } from 'react';
import { useMon } from '../context';
import { displayDb } from '../model/levels';
import { Display, Meter, screens, type DisplayProps } from './Display';

function PageKeys({ page, choose }: { page: number; choose: (page: number) => void }) {
  const { w } = useMon();
  if (w.inputs.length <= 16) return null;
  return (
    <div className="hm-pagekeys">
      {Array.from({ length: Math.ceil(w.inputs.length / 16) }, (_, p) => (
        <button key={p} aria-pressed={page === p} onClick={() => choose(p)}>
          {w.inputs[16 * p].num}–{w.inputs[Math.min(16 * p + 15, w.inputs.length - 1)].num}
        </button>
      ))}
    </div>
  );
}

function MonitorBars({ mix = false, mini = false, page = 0 }: { mix?: boolean; mini?: boolean; page?: number }) {
  const { w, dispatch } = useMon();
  const selectedIndex = w.inputs.findIndex((c) => c.id === w.surface.selectedCh);
  const start = mini ? Math.max(0, Math.floor(selectedIndex / 16)) * 16 : page * 16;
  const visible = w.inputs.slice(start, start + 16);
  const list = mini ? [...visible, ...w.mixes] : mix ? w.mixes : visible;
  return (
    <div className={'hm-bars' + (mini ? ' mini' : '')}>
      {list.map((c) => (
        <button
          key={c.id}
          style={{ '--ink': c.color } as CSSProperties}
          title={c.name}
          onClick={() =>
            dispatch('sends' in c ? { type: 'surface/selectCh', id: c.id } : { type: 'surface/selectMix', id: c.id })
          }
        >
          <div>
            {'sends' in c ? (
              <>
                <Meter value={c.meter} />
                <Meter value={c.gr} red />
              </>
            ) : (
              <>
                <Meter value={c.left} />
                <Meter value={c.right} />
              </>
            )}
          </div>
          <small>
            {'sends' in c ? 'Ip' : 'Aux'} {!mini && c.num}
          </small>
          <b>{mini ? c.num : (c.shortName ?? c.name)}</b>
        </button>
      ))}
    </div>
  );
}

function Status({ active, choose }: { active: string; choose: (name: string) => void }) {
  const { w } = useMon();
  const items: { name: string; sub: string; lines: [string, boolean][] }[] = [
    {
      name: 'MixRack',
      sub: 'DM0',
      lines: [
        ['Ready', w.d.ready],
        ['Sync Lock', w.d.clockLocked],
        ['Power 1', w.dm0.powerA],
        ['Power 2', w.dm0.powerB],
        ['gigaACE A', w.d.surfaceLinkA],
        ['gigaACE B', w.d.surfaceLinkB],
      ],
    },
    { name: 'DX Ports', sub: 'DX 1/2', lines: w.dx.map((d) => [d.label, w.d.dx[d.id].linked && !w.d.dx[d.id].modeError]) },
    {
      name: 'I/O Ports',
      sub: 'Dante · gigaACE',
      lines: [
        ['Primary', w.d.dantePrimary],
        ['Secondary', w.d.danteSecondary],
        ['Port A', w.d.gacePortA],
        ['Port B', w.d.gacePortB],
      ],
    },
    {
      name: 'Surface',
      sub: 'S5000',
      lines: [
        ['Power 1', w.surface.powerA],
        ['Power 2', w.surface.powerB],
      ],
    },
  ];
  const detail = items.find((x) => x.name === active);
  const time = new Date(w.now).toISOString().slice(11, 19);
  return (
    <div className="hm-status">
      <section>
        <b>System Status</b>
        {items.map((item) => (
          <button key={item.name} aria-pressed={item === detail} onClick={() => choose(item === detail ? '' : item.name)}>
            <i className={item.lines.every((l) => l[1]) ? 'ok' : 'bad'}>{item.lines.every((l) => l[1]) ? '✓' : '×'}</i>
            {item.name}
            <small>{item.sub}</small>
          </button>
        ))}
      </section>
      <section>
        {detail ? (
          <>
            <b>{detail.sub}</b>
            {detail.lines.map(([name, ok]) => (
              <span key={name}>
                {name} <i className={ok ? 'ok' : 'bad'}>{ok ? '✓' : '×'}</i>
              </span>
            ))}
          </>
        ) : (
          <>
            <div className="hm-logo">
              <i>d</i>Live
            </div>
            <span>Surface · S5000</span>
            <span>MixRack · DM0</span>
            <span className={w.d.clockLocked ? 'ok' : 'bad'}>
              Clock · {w.dm0.clockSource} {w.d.clockLocked ? '✓' : '×'}
            </span>
          </>
        )}
      </section>
      <section>
        <b>System</b>
        <div className="hm-symbol">◉</div>Monitor
        <span className={w.d.problems.length ? 'bad' : 'ok'}>
          {!w.d.ready ? 'Iniciando…' : w.d.problems.length ? w.d.problems.length + ' avisos' : 'System OK'}
        </span>
        <small>Tiempo de práctica</small>
        <output>{time}</output>
      </section>
    </div>
  );
}

function Routing() {
  const sends = useRef<HTMLDivElement>(null);
  const [page, choose] = useState(0);
  const { w, dispatch } = useMon();
  const s = w.surface,
    ch = w.inputs.find((c) => c.id === s.selectedCh)!,
    mix = w.mixes.find((m) => m.id === s.selectedMix)!;
  const group = w.dcas.find((g) => g.id === s.dcaSelected);
  if (group)
    return (
      <div className="ds-routing" data-ctl="s5000.dca">
        <nav>
          <b>Routing</b>
          {group.id} · {group.name}
        </nav>
        <div className="hm-members">
          {w.inputs.map((c) => (
            <button
              key={c.id}
              aria-pressed={group.members.includes(c.id)}
              onClick={() => dispatch({ type: 'dca/member', id: group.id, chId: c.id })}
            >
              Ip {c.num}
              <br />
              {c.name}
            </button>
          ))}
        </div>
      </div>
    );
  const master = s.mixSelected;
  const pairs = master
    ? w.inputs.slice(page * 16, page * 16 + 16).map((c) => ({ c, m: mix }))
    : w.mixes.map((m) => ({ c: ch, m }));
  return (
    <div className="ds-routing" data-ctl="s5000.routing">
      <nav>
        <b>Routing</b>
        {master ? 'St Aux ' + mix.num + ' · ' + mix.name : 'Ip ' + ch.num + ' · ' + ch.name}
        {master && <PageKeys page={page} choose={choose} />}
      </nav>
      <div className={'hm-routing' + (master ? ' master' : '')}>
        <div className="hm-map">
          {pairs.map(({ c, m }, i) => (
            <button
              key={c.id + m.id}
              title={'Ir a ' + (master ? c.name : m.name)}
              onClick={() => {
                const list = sends.current;
                const cell = list?.children[i] as HTMLElement | undefined;
                if (list && cell) list.scrollTo({ left: cell.offsetLeft, top: cell.offsetTop, behavior: 'smooth' });
              }}
            >
              <span>{master ? c.num : m.num}</span>
              <i
                style={{
                  width: c.sends[m.id] + '%',
                  background: c.sendMute[m.id] ? '#555' : c.post[m.id] ? '#bd22ee' : '#2cea28',
                }}
              />
            </button>
          ))}
        </div>
        <div ref={sends} className="hm-sends" key={master ? 'inputs' + page : 'mixes'}>
          {pairs.map(({ c, m }) => {
            const pair = { chId: c.id, mixId: m.id },
              v = c.sends[m.id],
              name = master ? c.name : m.name;
            return (
              <section key={c.id + m.id}>
                <span>
                  {master ? c.num : m.num} · {name}
                </span>
                <label title={name + ' · ' + displayDb(v) + ' dB'}>
                  <i className="hm-dial" style={{ transform: 'rotate(' + (v * 2.7 - 135) + 'deg)' }} />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    aria-label={c.name + ' a ' + m.name}
                    value={v}
                    onChange={(e) => dispatch({ type: 'ch/send', ...pair, value: e.target.valueAsNumber })}
                  />
                  {displayDb(v)} dB
                </label>
                <button className={c.post[m.id] ? 'post' : 'pre'} onClick={() => dispatch({ type: 'ch/post', ...pair })}>
                  {c.post[m.id] ? 'POST' : 'PRE'}
                </button>
                <button aria-pressed={!c.sendMute[m.id]} onClick={() => dispatch({ type: 'ch/sendMute', ...pair })}>
                  {c.sendMute[m.id] ? 'OFF' : 'ON'}
                </button>
              </section>
            );
          })}
        </div>
        {!master && (
          <section>
            <b>DCA</b>
            {w.dcas.map((g) => (
              <button
                key={g.id}
                aria-pressed={g.members.includes(ch.id)}
                onClick={() => dispatch({ type: 'dca/member', id: g.id, chId: ch.id })}
              >
                {g.id}
                <br />
                {g.name}
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

function Io({ openPatch }: { openPatch: () => void }) {
  const { w, dispatch, dxTab, setDxTab } = useMon();
  const [editing, edit] = useState(false);
  const destinations = outputBanks(w);
  const dx = destinations.find((d) => d.id === dxTab) ?? destinations[0];
  const offset = dx.offset;
  return (
    <div className="hm-io">
      <nav>
        <b>I/O</b>
        {dx.network} Out{' '}
        {destinations.map((d) => (
          <button key={d.id} aria-pressed={dx === d} onClick={() => setDxTab(d.id)}>
            {d.label}
          </button>
        ))}
      </nav>
      <div className="hm-grid" style={{ gridTemplateColumns: '88px repeat(' + dx.labels.length + ',1fr)' }}>
        <small>Mix Out</small>
        {dx.labels.map((label, i) => (
          <small key={i} title={label}>
            {offset + i + 1}
          </small>
        ))}
        {w.mixes.flatMap((m) =>
          ['L', 'R'].map((side) => {
            const bus = m.id + ':' + side;
            return (
              <div key={bus}>
                <small>
                  Aux {m.num} {side}
                </small>
                {dx.labels.map((name, i) => {
                  const outKey = dx.id + ':out' + (i + 1);
                  const on = w.patch[outKey] === bus;
                  return (
                    <button
                      key={outKey}
                      title={m.name + ' ' + side + ' → ' + name}
                      disabled={!editing}
                      aria-pressed={on}
                      className={on && w.d.outSignal[outKey].issue ? 'bad' : ''}
                      onClick={() => dispatch({ type: 'patch/set', outKey, bus: on ? '' : bus })}
                    />
                  );
                })}
              </div>
            );
          }),
        )}
      </div>
      <div className="hm-io-actions">
        <button aria-pressed={editing} onClick={() => edit(!editing)}>
          Patch
        </button>
        <span>{editing ? 'Patch mode' : 'View only'}</span>
        <button onClick={openPatch}>Abrir I/O Patch</button>
      </div>
    </div>
  );
}

function Scene() {
  const { w, dispatch } = useMon();
  const [confirm, setConfirm] = useState<'store' | 'recall' | null>(null);
  return (
    <div className="hm-scene">
      <nav>
        <b>Scenes</b>Scene Manager
      </nav>
      <div>
        <section>
          <b>All Scenes</b>
          <span>001 · {w.scene ? 'Práctica ✓' : 'Vacía'}</span>
        </section>
        <section>
          <b>Name</b>
          <em>{w.scene ? 'Práctica' : '—'}</em>
          <b>Description</b>
          <p>Canales, grupos, mezclas y patch de esta práctica. Se borra al cambiar de escenario o salir del módulo.</p>
          {confirm ? (
            <>
              <button
                onClick={() => {
                  dispatch({ type: confirm === 'store' ? 'scene/store' : 'scene/recall' });
                  setConfirm(null);
                }}
              >
                {confirm === 'store' ? 'Confirmar guardado' : 'Recuperar y reemplazar ajustes'}
              </button>
              <button onClick={() => setConfirm(null)}>Cancelar</button>
            </>
          ) : (
            <>
              <button onClick={() => setConfirm('store')}>Store</button>
              <button disabled={!w.scene} onClick={() => setConfirm('recall')}>
                Recall
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export function SystemScreen({ openPatch, ...props }: DisplayProps & { openPatch: () => void }) {
  const { w, dispatch } = useMon();
  const [active, choose] = useState('');
  const [mixMeters, setMixMeters] = useState(false);
  const [meterPage, setMeterPage] = useState(0);
  const tab = w.surface.rightScreen;
  const show = (tab: keyof typeof screens) => dispatch({ type: 'surface/rightScreen', tab });
  return (
    <Display side="right" {...props}>
      <div className="hm-system">
        <aside>
          <div>
            Selected<b>001</b>
          </div>
          <button onClick={() => show('scenes')}>
            001
            <br />
            {w.scene ? 'Práctica' : '—'}
          </button>
          <div className="hm-slots" />
        </aside>
        <div className="hm-main">
          {tab === 'system' && <Status active={active} choose={choose} />}
          {tab === 'meters' && (
            <>
              <nav>
                <b>Meters</b>
                <button aria-pressed={!mixMeters} onClick={() => setMixMeters(false)}>
                  Inputs
                </button>
                <button aria-pressed={mixMeters} onClick={() => setMixMeters(true)}>
                  Mix
                </button>
                {!mixMeters && <PageKeys page={meterPage} choose={setMeterPage} />}
              </nav>
              <MonitorBars mix={mixMeters} page={meterPage} />
            </>
          )}
          {tab === 'io' && <Io openPatch={openPatch} />}
          {tab === 'scenes' && <Scene />}
          {tab === 'routing' && <Routing />}
        </div>
        <aside>
          <div>
            Next<b>{w.scene ? '001' : '—'}</b>
          </div>
          {quickMixes(w)
            .slice(0, 6)
            .map((m) => (
              <button key={m.id} title={m.name} onClick={() => dispatch({ type: 'surface/selectMix', id: m.id })}>
                <i
                  className="hm-dial"
                  style={{ background: m.color, transform: 'rotate(' + (m.master * 2.7 - 135) + 'deg)' }}
                />
                Aux {m.num}
                <small>{displayDb(m.master)}</small>
              </button>
            ))}
        </aside>
        <MonitorBars mini />
      </div>
    </Display>
  );
}
