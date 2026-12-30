import { quickMixes } from '../model/layers';
import type { CSSProperties } from 'react';
import { useMon } from '../context';
import { bands, paflSignal } from '../model/levels';
import type { MonInputChannel, S5000Surface } from '../model/types';
import { Rotary } from './Rotary';
import { ProcessingScreen } from './ProcessingScreen';
import { SystemScreen } from './SystemScreen';
import { screens, hz, bandColors as colors, type DisplayProps } from './Display';

function Processing(props: DisplayProps) {
  const { w, dispatch } = useMon();
  const s = w.surface;
  const ch = w.inputs.find((c) => c.id === s.selectedCh)!;
  const set = (patch: Partial<MonInputChannel>) => dispatch({ type: 'ch/proc', id: ch.id, patch });
  const focus = (block: S5000Surface['procBlock']) => {
    if (s.mixSelected || s.dcaSelected) dispatch({ type: 'surface/selectCh', id: ch.id });
    dispatch({ type: 'surface/procBlock', block });
  };
  const knob = (
    label: string,
    field: 'gain' | 'hpfFreq' | 'gateThresh' | 'compThresh' | 'pan',
    min: number,
    max: number,
    color: string,
    block: S5000Surface['procBlock'],
  ) => (
    <Rotary
      size={36}
      color={color}
      label={label}
      value={ch[field]}
      min={min}
      max={max}
      display={String(ch[field])}
      onChange={(v) => {
        focus(block);
        set({ [field]: v });
      }}
    />
  );
  return (
    <div className="ds-processing" data-ctl="s5000.left">
      <div className="ds-pre">
        {knob('Gain', 'gain', -10, 60, '#ff4855', 'PRE')}
        <button
          aria-pressed={ch.phantom}
          onClick={() => {
            focus('PRE');
            set({ phantom: !ch.phantom });
          }}
        >
          +48V
        </button>
        <button
          aria-pressed={ch.pad}
          onClick={() => {
            focus('PRE');
            set({ pad: !ch.pad });
          }}
        >
          Pad
        </button>
        {knob('HPF', 'hpfFreq', 20, 400, '#f6c751', 'HPF')}
        <button
          aria-pressed={ch.hpfOn}
          onClick={() => {
            focus('HPF');
            set({ hpfOn: !ch.hpfOn });
          }}
        >
          In
        </button>
      </div>
      <ProcessingScreen {...props} />
      <div className="ds-eq" data-ctl="s5000.eq">
        {bands.map((b, i) => (
          <div key={b}>
            <small>{hz(ch.eqFreq[i])}</small>
            <Rotary
              size={36}
              value={ch[b]}
              min={-15}
              max={15}
              color={colors[i]}
              title={'EQ ' + hz(ch.eqFreq[i])}
              onChange={(v) => {
                focus('PEQ');
                set({ [b]: v, eqOn: true });
              }}
            />
          </div>
        ))}
      </div>
      <div className="ds-soft">
        {knob('Gate', 'gateThresh', -60, 0, '#f76c8b', 'GATE')}
        <button
          aria-pressed={ch.gateOn}
          onClick={() => {
            focus('GATE');
            set({ gateOn: !ch.gateOn });
          }}
        >
          In
        </button>
        {knob('Comp', 'compThresh', -40, 0, '#ebbe46', 'COMP')}
        <button
          aria-pressed={ch.compOn}
          onClick={() => {
            focus('COMP');
            set({ compOn: !ch.compOn });
          }}
        >
          In
        </button>
        {knob('Pan', 'pan', -100, 100, '#36cfff', 'PRE')}
      </div>
      <div className="ds-no-link">NO MIXRACK CONNECTION</div>
    </div>
  );
}

export function Bridge({ openPatch, ...props }: DisplayProps & { openPatch: () => void }) {
  const { w, dispatch } = useMon();
  const s = w.surface;
  const cue = paflSignal(w);
  const tab = s.rightScreen;
  const show = (tab: S5000Surface['rightScreen']) => {
    dispatch({ type: 'surface/rightScreen', tab });
  };
  return (
    <div className="ds-bridge" data-tour="mon-screens">
      <Processing {...props} />
      <div className="ds-system" data-ctl="s5000.right">
        <SystemScreen {...props} openPatch={openPatch} />
        <div className="ds-soft">
          {quickMixes(w)
            .slice(0, 6)
            .map((m) => (
              <Rotary
                key={m.id}
                size={31}
                color={m.color}
                title={m.name + ' Master'}
                value={m.master}
                min={0}
                max={100}
                label={'AUX ' + m.num}
                onChange={(value) => dispatch({ type: 'mix/master', id: m.id, value })}
              />
            ))}
        </div>
        <div className="ds-brand">
          <b>d</b>Live<small>S5000</small>
        </div>
        <div className="ds-no-link">NO MIXRACK CONNECTION</div>
      </div>
      <div className="ds-screenkeys">
        {Object.entries(screens).map(([k, v]) => (
          <button key={k} aria-pressed={tab === k} onClick={() => show(k as S5000Surface['rightScreen'])}>
            {v}
          </button>
        ))}
        <button onClick={() => show('system')}>Home</button>
      </div>
      <div className="ds-cue" data-ctl="s5000.pafl">
        <div>
          {['left', 'right'].map((side) => (
            <i key={side}>
              <b
                style={{
                  height: 100 * Math.sqrt(cue ? (side === 'left' ? cue.left : cue.right) : 0) + '%',
                }}
              />
            </i>
          ))}
        </div>
        <small>{cue?.name ?? 'PAFL'}</small>
        <button disabled={!cue} aria-pressed={!!cue} onClick={() => dispatch({ type: 'pafl/clear' })}>
          Clear
        </button>
        <button onClick={() => show('scenes')}>Scene</button>
      </div>
      <div className="ds-keys" data-ctl="s5000.keys">
        <small>SoftKeys</small>
        {quickMixes(w).map((m) => (
          <button
            key={m.id}
            style={{ '--ink': m.color } as CSSProperties}
            aria-pressed={s.mixModeId === m.id}
            title={'Mix · ' + m.name}
            onClick={() => dispatch({ type: 'surface/mixMode', id: m.id })}
          >
            {m.num}
          </button>
        ))}
        <small>Aux Mix</small>
      </div>
    </div>
  );
}
