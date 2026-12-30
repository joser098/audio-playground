import { churchLayers, layers } from '../model/layers';
import { drumBlue } from '../model/v11';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useMon } from '../context';
import { Rotary } from '../components/Rotary';
import { displayDb } from '../model/levels';
import type { DcaGroup, MonInputChannel, MonMixBus } from '../model/types';
import type { DisplaySide } from '../components/Display';
import { Bridge } from '../components/Bridge';
import './surface.css';

type Strip = MonInputChannel | MonMixBus;

const modes = ['GAIN', 'PAN', 'SEND', 'HPF'] as const;
const layout = [
  // Cada fila representa las capas de un banco de la plantilla de práctica.
  ['IN1', 'IN13', 'MIX1', 'IN5', 'IN9', 'IN1'],
  ['MIX1', 'IN1', 'IN9', 'IN5', 'IN13', 'MIX1'],
  ['IN13', 'MIX1', 'IN1', 'IN5', 'IN13', 'MIX1'],
];

function StripMeter({ channel }: { channel: Strip }) {
  const level = Math.min(1, Math.max(0, 1 + Math.log10(channel.meter || 0.0001) / 3));
  const gr = 'gr' in channel ? channel.gr : 0;
  return (
    <div className="ds-meter" data-ctl="s5000.meters">
      <div className="ds-scale">
        Pk
        <br />6<br />0<br />
        12
        <br />
        24
        <br />
        48
      </div>
      <i>
        <b style={{ height: (22 - Math.round(level * 22)) * 4 }} />
      </i>
      <i className="ds-gr">
        <b style={{ height: (6 - Math.round(gr * 6)) * 5 }} />
      </i>
      <em className={channel.meter >= 0.96 ? 'hot' : ''} />
    </div>
  );
}

function FaderStrip({ channel }: { channel: Strip }) {
  const { w, dispatch } = useMon();
  const s = w.surface;
  const isInput = 'sends' in channel;
  const ch = isInput ? channel : w.inputs.find((c) => c.id === s.mixModeId);
  const mix = !isInput ? channel : w.mixes.find((m) => m.id === s.mixModeId);
  const sending = !!ch && !!mix;
  const rotarySend = sending && s.rotaryMode === 'SEND';
  const normal = isInput ? channel.fader : channel.master;
  const level = ch && mix && !rotarySend ? ch.sends[mix.id] : normal;
  const groupMute = isInput && w.dcas.some((g) => g.mute && g.members.includes(channel.id));
  const selected =
    s.dcaSelected === null &&
    (isInput ? !s.mixSelected && channel.id === s.selectedCh : s.mixSelected && channel.id === s.selectedMix);
  const id = channel.id;
  const sel = () => dispatch({ type: isInput ? 'surface/selectCh' : 'surface/selectMix', id });
  const onMix = () => dispatch({ type: 'surface/mixMode', id });
  const setSend = (value: number) => {
    if (ch && mix) dispatch({ type: 'ch/send', chId: ch.id, mixId: mix.id, value });
  };
  const setLevel = (value: number) => {
    if (sending && !rotarySend) setSend(value);
    else dispatch({ type: isInput ? 'ch/fader' : 'mix/master', id, value });
  };
  const rot = () => {
    if (ch && mix && rotarySend)
      return { value: ch.sends[mix.id], min: 0, max: 100, color: mix.color, onChange: setSend, name: 'Send' };
    if (isInput && s.rotaryMode === 'SEND' && !s.mixModeId) {
      const dest = w.mixes.find((m) => m.id === s.selectedMix)!;
      return {
        value: channel.sends[dest.id],
        min: 0,
        max: 100,
        color: dest.color,
        name: 'Send a ' + dest.name,
        onChange: (value: number) => dispatch({ type: 'ch/send', chId: id, mixId: dest.id, value }),
      };
    }
    if (!isInput)
      return {
        value: channel.master,
        min: 0,
        max: 100,
        color: channel.color,
        onChange: (value: number) => dispatch({ type: 'mix/master', id, value }),
        name: 'Master',
      };
    if (s.rotaryMode === 'PAN')
      return {
        value: mix ? (channel.sendPan[mix.id] ?? channel.pan) : channel.pan,
        min: -100,
        max: 100,
        color: '#28bcff',
        onChange: (v: number) =>
          mix
            ? dispatch({ type: 'ch/sendPan', chId: id, mixId: mix.id, value: v })
            : dispatch({ type: 'ch/proc', id, patch: { pan: v } }),
        name: 'Pan',
      };
    if (s.rotaryMode === 'HPF')
      return {
        value: channel.hpfFreq,
        min: 20,
        max: 400,
        color: '#ffaf42',
        onChange: (v: number) => dispatch({ type: 'ch/proc', id, patch: { hpfOn: true, hpfFreq: v } }),
        name: 'HPF',
      };
    return {
      value: channel.gain,
      min: -10,
      max: 60,
      color: '#ff4b54',
      onChange: (v: number) => dispatch({ type: 'ch/proc', id, patch: { gain: v } }),
      name: 'Gain',
    };
  };
  const knob = rot();
  const rotText =
    knob.name === 'Pan'
      ? knob.value === 0
        ? 'C'
        : (knob.value < 0 ? 'L' : 'R') + Math.abs(knob.value)
      : knob.name.startsWith('Send') || knob.name === 'Master'
        ? displayDb(knob.value)
        : knob.value;
  const stripName =
    channel.shortName ??
    channel.name
      .replace(/^(IEM |P9HW )/, '')
      .replace(/^VOX /, 'Vox')
      .replace('HS Pastor', 'HS')
      .replace('Talkback', 'Talk')
      .replace('Bajo DI', 'Bajo')
      .replace('Bombo', 'Kick')
      .replace('Click/Seq', 'Click')
      .replace('Guit L', 'Gt L')
      .replace('Tecl ', 'Key ');
  const label = isInput ? channel.name : 'MIX ' + channel.num + ' · ' + channel.name;
  const sendOff = ch && mix && ch.sendMute[mix.id];
  const faderLabel = ch && mix && !rotarySend ? ch.name + ' → ' + mix.name : label;
  return (
    <div
      className={'ds-strip' + (selected ? ' selected' : '')}
      data-strip={id}
      style={{ '--ink': channel.color } as CSSProperties}
    >
      <StripMeter channel={channel} />
      <button
        className="ds-label"
        style={{ color: channel.color === drumBlue ? 'white' : undefined }}
        title={isInput ? label + ' · ' + channel.source + ' ' + channel.sourceCh : label + ' · ' + channel.target}
        onClick={sel}
      >
        <small>
          {isInput ? 'IP' : 'AUX'} {channel.num} <b>{channel.mute ? 'M' : groupMute ? 'DCA' : sendOff ? 'OFF' : 'ON'}</b>
        </small>
        <strong>{stripName}</strong>
        <small>
          {ch && mix
            ? ch.post[mix.id]
              ? 'POST'
              : 'PRE'
            : isInput
              ? w.template
                ? channel.source[0] + channel.sourceCh
                : channel.source.slice(0, 3)
              : 'ST'}{' '}
          <b>{rotText}</b>
        </small>
      </button>
      <Rotary {...knob} size={33} ctl="s5000.rotary" title={label + ' · ' + knob.name + ' · ' + rotText} />
      <button
        className={'ds-key mute' + (groupMute ? ' group-muted' : '')}
        data-ctl="s5000.mute"
        aria-label={'Mute ' + label}
        aria-pressed={channel.mute}
        onClick={() => dispatch({ type: isInput ? 'ch/mute' : 'mix/mute', id })}
      >
        Mute
      </button>
      <button className="ds-key sel" data-ctl="s5000.sel" aria-label={'Sel ' + label} aria-pressed={selected} onClick={sel}>
        Sel
      </button>
      <button
        className="ds-key mix"
        data-ctl="s5000.mixbtn"
        aria-label={'Mix ' + label}
        aria-pressed={s.mixModeId === id}
        onClick={onMix}
      >
        Mix
      </button>
      <button
        className="ds-key pafl"
        data-ctl="s5000.pafl"
        aria-label={'PAFL ' + label}
        aria-pressed={channel.pafl}
        onClick={() => dispatch({ type: isInput ? 'ch/pafl' : 'mix/pafl', id })}
      >
        PAFL
      </button>
      <Rail level={level} setLevel={setLevel} faderLabel={faderLabel} />
      <output style={{ color: sending && !rotarySend ? mix?.color : undefined }}>{displayDb(level)}</output>
    </div>
  );
}

function Rail({ level, setLevel, faderLabel }: { level: number; setLevel: (v: number) => void; faderLabel: string }) {
  return (
    <div className="ds-rail" data-ctl={faderLabel.startsWith('DCA') ? 's5000.dca' : 's5000.fader'}>
      {[
        ['10', 0],
        ['5', 12.5],
        ['0', 25],
        ['5', 33.75],
        ['10', 42.5],
        ['20', 60],
        ['30', 70],
        ['40', 80],
        ['∞', 100],
      ].map(([v, y]) => (
        <small key={y} style={{ top: y + '%' }}>
          {v}
        </small>
      ))}
      <input
        type="range"
        min="0"
        max="100"
        aria-label={'Fader ' + faderLabel}
        aria-valuetext={displayDb(level) + ' dB'}
        value={level}
        title={faderLabel + ' · ' + displayDb(level) + ' dB'}
        onChange={(e) => setLevel(e.target.valueAsNumber)}
        onDoubleClick={() => setLevel(75)}
      />
    </div>
  );
}

function DcaStrip({ group }: { group: DcaGroup }) {
  const { w, dispatch } = useMon();
  const { id, name, members, fader, mute } = group;
  const select = () => dispatch({ type: 'dca/select', id });
  const pafl = members.length > 0 && members.every((id) => w.inputs.find((c) => c.id === id)?.pafl);
  return (
    <div className="ds-strip ds-dca" data-strip={id} data-ctl="s5000.dca">
      <div className="ds-meter">
        <div className="ds-dca-print">
          DCA
          <br />
          {id.slice(3)}
        </div>
      </div>
      <button className="ds-label" title={id + ' · ' + name} onClick={select}>
        <small>{id}</small>
        <strong>{name}</strong>
        <small>{members.length} IP</small>
      </button>
      <div className="ds-dca-blank" />
      <button
        className="ds-key mute"
        aria-label={'Mute ' + id}
        aria-pressed={mute}
        onClick={() => dispatch({ type: 'dca/mute', id })}
      >
        Mute
      </button>
      <button className="ds-key sel" aria-label={'Sel ' + id} aria-pressed={w.surface.dcaSelected === id} onClick={select}>
        Sel
      </button>
      <button className="ds-key mix" aria-label={'Asignaciones ' + id} onClick={select}>
        Mix
      </button>
      <button
        className="ds-key pafl"
        aria-label={'PAFL ' + id}
        disabled={!members.length}
        aria-pressed={pafl}
        onClick={() => dispatch({ type: 'dca/pafl', id })}
      >
        PAFL
      </button>
      <Rail level={fader} faderLabel={id + ' ' + name} setLevel={(value) => dispatch({ type: 'dca/fader', id, value })} />
      <output>{displayDb(fader)}</output>
    </div>
  );
}

function Bank({ bank }: { bank: 0 | 1 | 2 }) {
  const { w, dispatch } = useMon();
  const layer = w.surface.bankLayers[bank];
  const first = layout[bank][layers.indexOf(layer)];
  const list: Strip[] = first.startsWith('IN') ? w.inputs : w.mixes;
  const size = bank === 0 ? 12 : 8;
  const start = list.findIndex((c) => c.id === first);
  const strips = list.slice(start, start + size);
  const groups = bank === 2 && layer === 'A' ? w.dcas : [];
  const all = [...w.inputs, ...w.mixes, ...w.dcas];
  const visible: (Strip | DcaGroup)[] =
    w.template === 'v11'
      ? churchLayers[bank][layers.indexOf(layer)][1].map((id) => all.find((c) => c.id === id)!)
      : [...strips, ...groups];
  return (
    <div className="ds-bank">
      {Array.from({ length: size }, (_, i) =>
        !visible[i] ? (
          <div key={i} className="ds-empty" />
        ) : 'members' in visible[i] ? (
          <DcaStrip key={i} group={visible[i]} />
        ) : (
          <FaderStrip key={i} channel={visible[i]} />
        ),
      )}
      <div className="ds-bank-tools" data-ctl="s5000.layer">
        {bank === 0 && (
          <div>
            {modes.map((m) => (
              <button
                key={m}
                aria-pressed={w.surface.rotaryMode === m}
                onClick={() => dispatch({ type: 'surface/rotaryMode', mode: m })}
              >
                {m}
              </button>
            ))}
            <small>Strip rotary</small>
          </div>
        )}
        {bank === 1 && (
          <div>
            <button onClick={() => dispatch({ type: 'surface/rightScreen', tab: 'routing' })}>Routing</button>
            <button onClick={() => dispatch({ type: 'surface/mixMode', id: null })}>Main</button>
          </div>
        )}
        <div className="ds-layers">
          <small>Bank {bank + 1}</small>
          {layers.map((ly, i) => (
            <button
              aria-label={'Banco ' + (bank + 1) + ' capa ' + ly}
              title={'Capa ' + ly + ' · ' + (w.template ? churchLayers[bank][i][0] : 'desde ' + layout[bank][i])}
              key={ly}
              aria-pressed={ly === layer}
              onClick={() => dispatch({ type: 'surface/bankLayer', bank, layer: ly })}
            >
              {ly}
            </button>
          ))}
          <small>Layers</small>
        </div>
      </div>
    </div>
  );
}

export function SurfaceView({ openPatch }: { openPatch: () => void }) {
  const { w, dispatch } = useMon();
  const [expanded, expand] = useState<DisplaySide | null>(null);
  const [zoom, setZoom] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current!;
    const resize = () => setScale(Math.min(1.25, el.clientWidth / 1460));
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => observer.disconnect();
  }, []);
  const on = w.surface.powerA || w.surface.powerB;
  const linked = w.d.surfaceStatus !== 'down';
  const active = [...w.inputs, ...w.mixes].find((c) => c.id === w.surface.mixModeId);
  const gain = zoom ? Math.max(1.08, scale * 1.32) : scale;
  return (
    <div className="ds-wrap" data-ctl="s5000.unit">
      <div className="ds-bar">
        <b className={linked ? 'online' : 'offline'}>
          {linked
            ? w.d.surfaceStatus === 'single'
              ? 'gigaACE · SIMPLE'
              : 'gigaACE · A+B'
            : on
              ? 'SIN ENLACE'
              : 'S5000 APAGADA'}
        </b>
        {active ? (
          <button
            className="ds-context"
            style={{ color: active.color === drumBlue ? '#92bbff' : active.color }}
            onClick={() => dispatch({ type: 'surface/mixMode', id: null })}
          >
            {'sends' in active ? 'Envíos de ' : 'Envíos a '}
            {active.name} · Volver a Main ×
          </button>
        ) : (
          <span>
            {w.surface.rotaryMode === 'SEND'
              ? 'Perillas → ' + w.mixes.find((m) => m.id === w.surface.selectedMix)?.name
              : 'Mezcla principal'}
          </span>
        )}
        <span className="spacer" />
        <button disabled={!linked} onClick={() => expand('left')}>
          Processing ↗
        </button>
        <button disabled={!linked} onClick={() => expand('right')}>
          System ↗
        </button>
        <button aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          {zoom ? 'Ajustar' : 'Lupa +'}
        </button>
        {(['A', 'B'] as const).map((psu) => (
          <button
            key={psu}
            className="ds-power"
            aria-pressed={psu === 'A' ? w.surface.powerA : w.surface.powerB}
            onClick={() => dispatch({ type: 'surface/power', psu })}
          >
            PSU {psu}
          </button>
        ))}
      </div>
      {w.template === 'v11' && (
        <div className="ds-selectors" data-ctl="s5000.layer">
          {([0, 1, 2] as const).map((bank) => (
            <label key={bank}>
              Banco {bank + 1}
              <select
                value={w.surface.bankLayers[bank]}
                disabled={!linked}
                onChange={(e) => dispatch({ type: 'surface/bankLayer', bank, layer: layers[e.target.selectedIndex] })}
              >
                {churchLayers[bank].map(([name], i) => (
                  <option key={i} value={layers[i]}>
                    {layers[i]} · {name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <div ref={box} className="ds-viewport">
        <div style={{ width: 1460 * gain, height: 923 * gain, margin: 'auto', overflow: 'hidden' }}>
          <div
            className={'ds-desk' + (!on ? ' off' : '') + (!linked ? ' unlinked' : '')}
            style={{ transform: 'scale(' + gain + ')' }}
            ref={(el) => {
              if (el) el.inert = !linked;
            }}
          >
            <Bridge expanded={linked ? expanded : null} expand={expand} openPatch={openPatch} />
            <div className="ds-banks" data-tour="mon-faders">
              {([0, 1, 2] as const).map((bank) => (
                <Bank key={bank} bank={bank} />
              ))}
            </div>
            <div className="ds-rest">
              <i />
              <i />
            </div>
          </div>
        </div>
      </div>
      <div className="ds-tip">
        {!linked
          ? 'Revisá las fuentes y los dos enlaces gigaACE en Rack.'
          : active
            ? 'Ajustá los envíos con ' +
              (w.surface.rotaryMode === 'SEND' ? 'las perillas' : 'los faders') +
              ('sends' in active ? ' de las mezclas.' : ' de las entradas.') +
              ' En Routing podés cambiar ON y PRE/POST.'
            : 'Mix en un auxiliar para ajustar sus envíos · Sel para procesar · Arrastrá las perillas o usá la rueda · Doble clic en un fader para 0 dB'}
      </div>
    </div>
  );
}
