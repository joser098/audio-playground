import { useState, type ReactNode } from 'react';
import { useMon } from '../context';
import { monPeer, isMonUsed } from '../model/cabling';
import type { DX012, AesSampleRate } from '../model/types';
import { Rotary } from '../components/Rotary';
import { phonesSignal } from '../model/levels';
import './rack.css';

export type JackProps = { id: string; short?: string; ctl?: string; ether?: boolean };
type Ports = { jack: (p: JackProps) => ReactNode };
type Faces = { flipped: Record<string, boolean>; flip: (id: string) => void };

function Lamp({ on, color = 'green' }: { on: boolean; color?: 'green' | 'yellow' | 'red' }) {
  return <i className={'rk-lamp ' + (on ? color : '')} />;
}
function Plate({ large = false, children }: { large?: boolean; children: ReactNode }) {
  return (
    <div className={'rk-frame' + (large ? ' four' : '')}>
      <div className="rk-metal">
        <div className="rk-ear" />
        {children}
        <div className="rk-ear right" />
      </div>
    </div>
  );
}
function Brand() {
  return (
    <div className="rk-brand">
      <div>
        <b>
          <em>d</em>Live
        </b>{' '}
        <em>DM0</em>
      </div>
      ALLEN<em>&amp;</em>HEATH
    </div>
  );
}
function DmFront() {
  const {
    w: { dm0, d },
  } = useMon();
  return (
    <div className="rk-dm-front" aria-label="DM0 · Frente">
      <div className="rk-vents" />
      <Brand />
      <div className="rk-indicators">
        <span>
          Ready <Lamp on={d.ready} />
        </span>
        <span>
          Power 1 <Lamp on={dm0.powerA} />
        </span>
        <span>
          Power 2 <Lamp on={dm0.powerB} />
        </span>
      </div>
      <div className="rk-fan">
        <div />
        <i />
        <i />
      </div>
      <small>DO NOT OBSTRUCT VENTILATION OPENINGS</small>
      <span className="rk-lock" title="Kensington" />
    </div>
  );
}
function Power({ name, on, toggle }: { name: string; on: boolean; toggle: () => void }) {
  return (
    <button
      className="hw-iec hw-pwrbtn"
      title={name + ' · ' + (on ? 'ON' : 'OFF')}
      aria-label={name}
      aria-pressed={on}
      onClick={toggle}
    >
      <span className="rk-rocker">
        O<br />
        <b>I</b>
      </span>
      <span className="rk-fuse" />
      <span className="rk-mains">
        <i />
        <i />
        <i />
      </span>
    </button>
  );
}
function Link({ name, on, error = false, children }: { name: string; on: boolean; error?: boolean; children: ReactNode }) {
  return (
    <div className="rk-link">
      {children}
      <b>{name}</b>
      <div>
        <Lamp on={on} color="yellow" />
        {error && <Lamp on={!on} color="red" />}
      </div>
    </div>
  );
}
function Cards({ jack }: Ports) {
  const { w, dispatch } = useMon();
  const live = w.dm0.powerA || w.dm0.powerB;
  const bridge = (card: 'dante' | 'gace') => (
    <button
      className="rk-bridge"
      aria-label={card + ' Network Bridge'}
      title="Network Bridge"
      data-ctl={'card.' + card + 'Bridge'}
      aria-pressed={w.dm0[card].netBridge}
      onClick={() => dispatch({ type: card === 'dante' ? 'card/danteBridge' : 'card/gaceBridge' })}
    >
      <span />
      Bridge
    </button>
  );
  return (
    <div className="rk-slots">
      <div className="rk-card rk-dante" data-ctl="card.dante">
        <b>I/O Port 1</b>
        <strong>Dante</strong>
        <small>128×128</small>
        <Link name="Control Network" on={live && isMonUsed(w, 'DANTE:ctrl')}>
          {jack({ id: 'DANTE:ctrl', ether: true, ctl: 'card.dante' })}
        </Link>
        <Link name="Primary" on={w.d.dantePrimary}>
          {jack({ id: 'DANTE:pri', ctl: 'card.dante' })}
        </Link>
        {bridge('dante')}
        <Link name="Secondary" on={w.d.danteSecondary}>
          {jack({ id: 'DANTE:sec', ctl: 'card.dante' })}
        </Link>
      </div>
      <div className="rk-card rk-gace" data-ctl="card.gace">
        <b>I/O Port 2</b>
        <strong>gigaACE</strong>
        <small>M-DL-GACE</small>
        <Link name="Port A" on={w.d.gacePortA} error={live}>
          {jack({ id: 'GACE:a', ctl: 'card.gace' })}
        </Link>
        {bridge('gace')}
        <Link name="Port B" on={w.d.gacePortB} error={live}>
          {jack({ id: 'GACE:b', ctl: 'card.gace' })}
        </Link>
      </div>
      <div className="rk-card rk-blank" title="I/O Port 3 · Libre">
        <b>I/O Port 3</b>
      </div>
    </div>
  );
}
function DmBack({ jack }: Ports) {
  const { w, dispatch } = useMon();
  const on = w.dm0.powerA || w.dm0.powerB;
  return (
    <div className="rk-dm-back" aria-label="DM0 · Dorso">
      <Cards jack={jack} />
      <Brand />
      <div className="rk-compliance">
        <b>CAUTION</b>RISK OF ELECTRIC SHOCK
        <br />
        DO NOT OPEN
        <hr />
        ALLEN &amp; HEATH
        <br />
        dLive DM0
      </div>
      <div className="hw-psu-bay">
        {(['A', 'B'] as const).map((psu, i) => (
          <div key={psu}>
            Power {i + 1}
            <Power
              name={'DM0 · Power ' + (i + 1) + ' (PSU ' + psu + ')'}
              on={psu === 'A' ? w.dm0.powerA : w.dm0.powerB}
              toggle={() => dispatch({ type: 'dm0/power', psu })}
            />
          </div>
        ))}
        AC MAINS &nbsp; 100–240V ~ 50/60Hz
      </div>
      <div className="rk-middle">
        <span>
          Ready <Lamp on={w.d.ready} />
        </span>
        <small>
          Reset
          <br />
          Network
          <br />
          Settings
        </small>
        <i />
        <div data-ctl="dm0.clock">
          <b>
            Word Clock <Lamp on={w.d.clockLocked} />
          </b>
          {jack({ id: 'DM0:wcIn', short: 'In' })}
          {jack({ id: 'DM0:wcOut', short: 'Out' })}
        </div>
        <div data-ctl="dm0.phones">
          <b>Phones</b>
          <Rotary
            min={0}
            max={100}
            size={43}
            title="DM0 · Phones"
            color="#ddd"
            value={w.dm0.phonesLevel}
            onChange={(value) => dispatch({ type: 'dm0/phones', value })}
          />
          <span>
            PAFL
            <br />
            <Lamp on={w.d.ready && [...w.inputs, ...w.mixes].some((c) => c.pafl)} />
          </span>
          <button
            className="rk-phones"
            aria-label="Jack Phones"
            title="Conectar o retirar auriculares"
            aria-pressed={w.dm0.phonesConnected}
            onClick={() => dispatch({ type: 'dm0/plug' })}
          />
        </div>
        <strong>CE</strong>
      </div>
      <div className="rk-row">
        <div className="rk-net">
          Network{jack({ id: 'DM0:net1' })}
          {jack({ id: 'DM0:net2' })}
        </div>
        <div className="rk-surface" data-ctl="dm0.gace">
          <Link name="gigaACE A" on={w.d.surfaceLinkA}>
            {jack({ id: 'DM0:gaceA', ctl: 'dm0.gace' })}
          </Link>
          <Link name="gigaACE B" on={w.d.surfaceLinkB}>
            {jack({ id: 'DM0:gaceB', ctl: 'dm0.gace' })}
          </Link>
        </div>
        <div className="rk-dxports" data-ctl="dm0.dx">
          {[1, 2, 3, 4].map((n) => {
            const id = 'DM0:dx' + n;
            return (
              <Link
                key={id}
                name={'DX ' + n}
                on={on && w.dx.some((dx) => dx.power && monPeer(w, id)?.startsWith(dx.id + ':'))}
              >
                {jack({ id, ctl: 'dm0.dx' })}
              </Link>
            );
          })}
        </div>
        <Link name="ME" on={on && isMonUsed(w, 'DM0:me')}>
          {jack({ id: 'DM0:me', ether: true })}
        </Link>
      </div>
    </div>
  );
}

const rates: AesSampleRate[] = [96, 88.2, 48, 44.1];
function DxFront({
  dx,
  jack,
  inspect,
  select,
  selected,
}: { dx: DX012; select: (n: number) => void; selected: number | null; inspect: (n: number | null) => void } & Ports) {
  const { w, dispatch } = useMon();
  const st = w.d.dx[dx.id];
  const nextRate = rates[(rates.indexOf(dx.aesRate) + rates.length - 1) % rates.length];
  const cascade = dx.mode === 'CASCADE';
  return (
    <div className="rk-dx-front">
      <em>&amp;</em>
      {[1, 5, 9].map((first) => {
        const group = first === 5 ? 'out5_8' : 'out9_12';
        const analog = dx[group] === 'ANALOG';
        return (
          <div className="rk-outputs" key={first}>
            <div className="rk-block">
              {[0, 1, 2, 3].map((i) => {
                const n = first + i;
                const aes = 2 * (n - 5) + 1;
                return (
                  <button
                    key={n}
                    className="rk-xlr"
                    aria-pressed={selected === n}
                    onClick={() => select(n)}
                    title="Ver salida, patch y PAFL"
                    aria-label={'Out ' + n + ' · ' + dx.labels[n - 1]}
                    onFocus={() => inspect(n)}
                    onBlur={() => inspect(null)}
                    onMouseEnter={() => inspect(n)}
                    onMouseLeave={() => inspect(null)}
                  >
                    <b>{n}</b>
                    <span className="rk-pins">
                      <i />
                      <i />
                      <i />
                    </span>
                    {n > 4 && (
                      <small>
                        {aes}/{aes + 1}
                      </small>
                    )}
                  </button>
                );
              })}
              {first > 1 && <span>AES Out</span>}
            </div>
            {first > 1 && (
              <div className="rk-dips" data-ctl="dx012.outMode" data-inspect={dx.id + '-' + first}>
                <button
                  className="hw-dip"
                  aria-label={dx.label + ' · Out ' + first + '–' + (first + 3) + ' · Line Out'}
                  aria-pressed={analog}
                  title={'Out ' + first + '–' + (first + 3) + ' · ' + (analog ? 'Line Out' : 'AES Out')}
                  onClick={() => dispatch({ type: 'dx/outGroup', id: dx.id, group, mode: analog ? 'AES3' : 'ANALOG' })}
                >
                  <Lamp on={dx.power && analog} color="red" />
                  Line Out
                  <i className="rk-switch" />
                  AES Out
                  <Lamp on={dx.power && !analog} color="yellow" />
                </button>
              </div>
            )}
          </div>
        );
      })}
      <button
        className="rk-rate"
        data-ctl="dx012.aesRate"
        title={'AES · ' + dx.aesRate + ' kHz · Cambiar a ' + nextRate + ' kHz'}
        aria-label={dx.label + ' · AES ' + dx.aesRate + ' kHz'}
        onClick={() => dispatch({ type: 'dx/aesRate', id: dx.id, rate: nextRate })}
      >
        {rates.map((rate) => (
          <span key={rate}>
            <Lamp on={dx.power && rate === dx.aesRate} color="yellow" />
            {rate}
          </span>
        ))}
        <i className="rk-switch" />
      </button>
      <div className="hw-dx-link">
        <Link name="DX A" on={st.linkA}>
          {jack({ id: dx.id + ':dxA' })}
        </Link>
        <Link name="DX B" on={st.linkB}>
          {jack({ id: dx.id + ':dxB' })}
        </Link>
        <div className="rk-mode">
          <b>DX012</b>
          <button
            className="hw-dip"
            aria-label={dx.label + ' · Cascade'}
            aria-pressed={cascade}
            data-ctl="dx012.mode"
            title={cascade ? 'Cascade' : 'Redundant'}
            onClick={() => dispatch({ type: 'dx/mode', id: dx.id, mode: cascade ? 'REDUNDANT' : 'CASCADE' })}
          >
            Cascade
            <i className="rk-switch" />
            Redundant
          </button>
          <div>
            <span>
              <Lamp on={st.linked} />
              Ready
            </span>
            <span>
              <Lamp on={dx.power} />
              Power
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
function Expander({ dx, jack, back, turn }: { dx: DX012; back: boolean; turn: () => void } & Ports) {
  const { w, dispatch } = useMon();
  const [selected, select] = useState<number | null>(null);
  const [n, inspect] = useState<number | null>(null);
  const sig = n ? w.d.outSignal[dx.id + ':out' + n] : null;
  const [bus, side] = sig?.bus.split(':') ?? [];
  const mix = w.mixes.find((m) => m.id === bus);
  const st = w.d.dx[dx.id];
  return (
    <section data-ctl="dx012.unit" className="rk-device">
      <div className="rk-bar">
        <b>{dx.label}</b>
        <span className={sig?.issue || !st.linked || st.modeError || st.aesWarning ? 'warn' : ''}>
          {sig && n ? (
            <>
              Out {n} · {dx.labels[n - 1]} · {mix ? mix.name + ' ' + side : 'Sin asignar'} ·{' '}
              {sig.issue ?? (sig.level > 0 ? (20 * Math.log10(sig.level)).toFixed(1) + ' dBFS' : 'Sin señal')}
            </>
          ) : st.reason !== 'OK' ? (
            st.reason
          ) : st.aesWarning ? (
            'Revisá las salidas AES'
          ) : (
            'DX ' + (dx.order === 1 ? '1–12' : '17–28') + ' · Line Out'
          )}
        </span>
        <button
          onClick={() => {
            inspect(null);
            select(null);
            turn();
          }}
          aria-label={dx.label + ' · ' + (back ? 'Ver frente' : 'Ver dorso')}
        >
          {back ? 'Ver frente' : 'Ver dorso'} ↻
        </button>
      </div>
      <Plate>
        {back ? (
          <div className="rk-dx-back">
            <div className="rk-compliance">
              <b>CAUTION</b>RISK OF ELECTRIC SHOCK
              <br />
              DO NOT OPEN
            </div>
            <strong>CE</strong>
            <div className="rk-grill" />
            <div>
              <b>ALLEN&amp;HEATH &nbsp; DX012</b>
              <br />
              AC MAINS &nbsp; 100–240V ~ 50/60Hz
            </div>
            <Power
              name={dx.label + ' · Alimentación'}
              on={dx.power}
              toggle={() => dispatch({ type: 'dx/power', id: dx.id })}
            />
          </div>
        ) : (
          <DxFront
            dx={dx}
            jack={jack}
            inspect={inspect}
            selected={selected}
            select={(v) => select(v === selected ? null : v)}
          />
        )}
      </Plate>
      {selected && !back && <OutputDetail dx={dx} n={selected} close={() => select(null)} />}
    </section>
  );
}
function StereoLevel({ left, right }: { left: number; right: number }) {
  return (
    <div className="rk-stereo">
      {[left, right].map((value, i) => {
        const db = value > 0 ? 20 * Math.log10(value) : -Infinity;
        return (
          <div key={i}>
            {i ? 'R' : 'L'}
            <span>
              <i style={{ width: Math.max(0, 100 + (db * 100) / 60) + '%' }} />
            </span>
            {value > 0 ? db.toFixed(1) : '−∞'}
          </div>
        );
      })}
    </div>
  );
}
function Phones() {
  const { w, dispatch } = useMon();
  const { phonesLevel, phonesConnected } = w.dm0;
  const cue = phonesSignal(w);
  return (
    <div className="rk-monitor" data-ctl="dm0.phones">
      <b>PHONES</b>
      <button aria-pressed={phonesConnected} onClick={() => dispatch({ type: 'dm0/plug' })}>
        {phonesConnected ? 'Desenchufar' : 'Conectar auriculares'}
      </button>
      <span>
        {!w.d.ready
          ? w.dm0.powerA || w.dm0.powerB
            ? 'Iniciando DM0'
            : 'DM0 apagado'
          : !w.d.clockLocked
            ? 'Sin sincronía'
            : cue.name
              ? 'PAFL · ' + cue.name
              : 'Elegí PAFL en la S5000'}
      </span>
      <label>
        Nivel{' '}
        <input
          type="range"
          aria-label="Nivel de auriculares"
          value={phonesLevel}
          onChange={(e) => dispatch({ type: 'dm0/phones', value: e.target.valueAsNumber })}
        />
        {phonesLevel}%
      </label>
      <StereoLevel left={cue.left} right={cue.right} />
    </div>
  );
}
function OutputDetail({ dx, n, close }: { dx: DX012; n: number; close: () => void }) {
  const { w, dispatch } = useMon();
  const outKey = dx.id + ':out' + n;
  const out = w.d.outSignal[outKey];
  const mix = w.mixes.find((m) => out.bus.split(':')[0] === m.id);
  const issue = out.issue ?? (!mix ? 'Sin asignar' : mix.mute ? 'Auxiliar en Mute' : out.level === 0 ? 'Sin señal' : '');
  return (
    <div className="rk-monitor rk-detail" data-ctl="patch.matrix">
      <b>
        XLR {n} · {dx.labels[n - 1]}
      </b>
      <label>
        Patch{' '}
        <select
          aria-label={dx.label + ' · Patch XLR ' + n}
          value={out.bus}
          disabled={w.d.surfaceStatus === 'down'}
          onChange={(e) => dispatch({ type: 'patch/set', outKey, bus: e.target.value })}
        >
          <option value="">Sin asignar</option>
          {w.mixes.flatMap((m) =>
            ['L', 'R'].map((side) => (
              <option key={m.id + side} value={m.id + ':' + side}>
                {m.name} {side}
              </option>
            )),
          )}
        </select>
      </label>
      <span className={issue ? 'warn' : ''}>
        {issue || 'Line Out · ' + (20 * Math.log10(out.level)).toFixed(1) + ' dBFS'}
      </span>
      {mix && (
        <button
          disabled={w.d.surfaceStatus === 'down'}
          title="Escuchar el auxiliar antes del DX"
          aria-pressed={mix.pafl}
          onClick={() => dispatch({ type: 'mix/pafl', id: mix.id })}
        >
          PAFL Aux {mix.num}
        </button>
      )}
      <button onClick={close} aria-label="Cerrar detalle de salida">
        ×
      </button>
    </div>
  );
}
export function RackDevices({ jack, flipped, flip }: Ports & Faces) {
  const { w, dispatch } = useMon();
  const dm = w.dm0;
  return (
    <>
      <section data-ctl="dm0.unit" className="rk-device">
        <div className="rk-bar">
          <b>dLive DM0</b>
          <span>{dm.powerA && dm.powerB ? 'Power 1 + 2' : dm.powerA ? 'Power 1' : dm.powerB ? 'Power 2' : 'Apagado'}</span>
          {(dm.powerA || dm.powerB) &&
            (!w.d.ready ? (
              <button onClick={() => dispatch({ type: 'dm0/skipBoot' })}>
                Iniciando · {Math.ceil((dm.readyAt - w.now) / 1000)} s · Adelantar
              </button>
            ) : (
              <b className={w.d.clockLocked ? 'ok-text' : 'warn'}>{w.d.clockLocked ? 'Ready · 96 kHz' : 'Sin sincronía'}</b>
            ))}
          <label data-ctl="dm0.clock">
            Reloj{' '}
            <select
              className="mr-select"
              aria-label="Reloj DM0"
              value={dm.clockSource}
              onChange={(e) => dispatch({ type: 'dm0/clock', src: e.target.value as typeof dm.clockSource })}
            >
              <option value="INTERNAL">Internal</option>
              <option value="WORDCLOCK">Wordclock</option>
              <option value="DANTE">Dante</option>
              <option value="GIGAACE">gigaACE</option>
            </select>
          </label>
          <button onClick={() => flip('DM0')}>{flipped.DM0 ? 'Ver dorso' : 'Ver frente'} ↻</button>
        </div>
        <Plate large>{flipped.DM0 ? <DmFront /> : <DmBack jack={jack} />}</Plate>
        <Phones />
      </section>
      {w.dx.map((dx) => (
        <Expander key={dx.id} dx={dx} jack={jack} back={!!flipped[dx.id]} turn={() => flip(dx.id)} />
      ))}
    </>
  );
}
