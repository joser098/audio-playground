import { fmtF, fmtGch } from '../model/bands';
import { p10tMenu } from '../model/devices/p10t';
import type { P10T, P10TMenuKey } from '../model/types';
import { useState } from "react";
import { Bnc, Knob, Led, LedBar, MenuLcd, useSim, usePress } from './parts';

const KEYS: P10TMenuKey[] = ['RADIO', 'AUDIO', 'SYNC', 'UTIL'];
const KEY_LABEL: Record<P10TMenuKey, string> = { RADIO: 'Radio', AUDIO: 'Audio', SYNC: 'Sync', UTIL: 'Util' };

/**
 * Frente del P10T según la ilustración del manual PSM1000:
 * marca + ventana IR "sync" · por canal: RF (switch + LED), medidores L/R, LCD y 4 teclas "navigate" ·
 * enter/exit y rueda "control" compartidas · sección monitor (clip, 1/2, perilla, auriculares) · power
 */
export function P10TFront({ t }: { t: P10T }) {
  const { w, dispatch } = useSim();
  const press = usePress();
  const [active, setActive] = useState(0);
  const irOn = t.irUntil > w.now;
  const ac = t.ch[active];
  const shared = (btn: string, arg?: number) => press(t.id, btn, active, arg);
  const mon = w.d.iemTx[`${t.id}:${t.monitor.ch}`];
  return (
    <div className="unit u1 p10t" data-ctl="p10t.unit">
      <div className="ear" />
      <div className="face">
        <div className="badge-block">
          <b className="shure">SHURE</b>
          <span className="mdl">PSM1000 · P10T</span>
          <span className="sub">Dual Wireless Transmitter</span>
          <button
            className={`irwin wide ${irOn ? 'red' : ''} ${w.ir?.unit === t.id ? 'aligned' : ''}`}
            data-ctl="p10t.ir"
            onClick={() => dispatch({ type: 'ir', unit: t.id, ch: active })}
            aria-label="Ventana IR sync"
          />
          <span className="silk lc">sync</span>
        </div>
        {t.ch.map((ch, c) => {
          const d = w.d.iemTx[`${t.id}:${c}`];
          const lvl = t.power && d ? d.inLevel : -100;
          const lit = (k: number) => lvl >= [-36, -30, -24, -18, -12, -6, -3, -1][k] || (k === 7 && !!d?.clip);
          const col = (k: number) => (k < 5 ? 'green' : k < 7 ? 'yellow' : 'red') as 'green' | 'yellow' | 'red';
          return (
            <div key={c} className={`p10ch ${active === c ? 'active' : ''}`} onClick={() => setActive(c)}>
              <div className="col rfsw">
                <span className="silk lc">RF</span>
                <div className="row nowrap center">
                  <Led c={t.power && ch.rfOn ? 'red' : 'off'} size={6} ctl="p10t.rf" />
                  <button className={`rocker sm ${ch.rfOn ? 'on' : ''}`} data-ctl="p10t.rf" onClick={() => press(t.id, 'rf', c)} aria-label="RF" />
                </div>
              </div>
              <div className="col" data-ctl="p10t.audio">
                <span className="silk lc">L R</span>
                <div className="row nowrap lr">
                  <LedBar n={8} size={5} lit={lit} colors={col} />
                  <LedBar n={8} size={5} lit={(k) => (ch.mode === 'STEREO' && !w.cables.some((x) => x.a === `${t.id}:in${c}R` || x.b === `${t.id}:in${c}R`) ? false : lit(k))} colors={col} />
                </div>
              </div>
              <div className={`lcdbez ${w.wwb.identify?.id === t.id && w.wwb.identify.until > w.now ? 'identify' : ''}`} data-ctl="p10t.lcd">
                {!t.power ? (
                  <div className="lcd off p10l" />
                ) : (
                  <div className="lcd p10l mono-lcd">
                    <div className="p10-main">
                      {ch.message ? (
                        <div className="lcd-center big">{ch.message.text}</div>
                      ) : ch.menu && ch.menuKey ? (
                        <MenuLcd s={w} root={p10tMenu(t.id, c, ch.menuKey)} m={ch.menu} rows={3} title={KEY_LABEL[ch.menuKey]} />
                      ) : (
                        <div className="p10home">
                          <div className="h1">{ch.name || `CH ${c + 1}`}</div>
                          <div className="h2">{fmtF(ch.freq)} MHz</div>
                          <div className="h3">
                            <span>{fmtGch(ch.group, ch.channel)}</span>
                            <span>{ch.rfOn ? `${ch.rfPower}mW` : 'RF MUTE'}</span>
                            <span>{ch.mode === 'MONO' ? 'MONO' : 'ST'}</span>
                            <span>{ch.input === '+4 dBu' ? '+4' : '-10'}</span>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="p10-keys">{KEYS.map((k) => <span key={k} className={ch.menuKey === k ? 'act' : ''}>{KEY_LABEL[k]}</span>)}</div>
                  </div>
                )}
              </div>
              <div className="col navkeys">
                <span className="silk lc">navigate</span>
                {KEYS.map((k) => (
                  <button
                    key={k}
                    className={`pb softkey ${ch.menuKey === k ? 'act' : ''}`}
                    data-ctl={`p10t.key.${k}`}
                    title={KEY_LABEL[k]}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActive(c);
                      press(t.id, 'key', c, k);
                    }}
                    aria-label={k}
                  />
                ))}
              </div>
            </div>
          );
        })}
        <div className="col navcol">
          <button className={`pb nav dark ${ac.menu?.edit ? 'flash' : ''}`} data-ctl="p10t.enter" onClick={() => shared('enter')}>enter</button>
          <button className="pb nav dark" data-ctl="p10t.exit" onClick={() => shared('exit')}>exit</button>
        </div>
        <div className="col">
          <span className="silk lc">control</span>
          <Knob ctl="p10t.wheel" size={42} arrows={false} onRotate={(d) => shared('wheel', d)} onPush={() => shared('push')} />
          <span className="silk lc">push</span>
        </div>
        <div className="col mon" data-ctl="p10t.monitor">
          <span className="silk lc">monitor</span>
          <div className="row nowrap center">
            <div className="monleds">
              <span><Led c={t.power && mon?.clip ? 'red' : 'off'} size={5} /> clip</span>
              <span><Led c={t.power && t.monitor.ch === 0 ? 'green' : 'off'} size={5} /> 1</span>
              <span><Led c={t.power && t.monitor.ch === 1 ? 'green' : 'off'} size={5} /> 2</span>
            </div>
            <Knob ctl="p10t.monitor" size={26} arrows={false} onRotate={(d) => press(t.id, 'monLevel', 0, d)} onPush={() => press(t.id, 'monPush')} />
          </div>
          <div className="jack" data-ctl="p10t.phones" />
        </div>
        <div className="col pwr">
          <span className="silk lc">power</span>
          <button className={`rocker ${t.power ? 'on' : ''}`} data-ctl="p10t.power" onClick={() => press(t.id, 'power')} aria-label="Power" />
          <span className="unit-tag">{t.label}</span>
        </div>
      </div>
      <div className="ear" />
    </div>
  );
}

/**
 * Frente del combinador PA821B (8 entradas) según la ilustración del manual PA421B/PA821B:
 * marca · MAIN OUT · "active combiner" con LEDs de señal de entrada 1–8 · ventilación · expansion port · power
 */
export function PA821BFront() {
  const { w, dispatch } = useSim();
  const on = w.comb.power;
  return (
    <div className="unit u1 pa821" data-ctl="pa421b.unit">
      <div className="ear" />
      <div className="face">
        <div className="badge-block">
          <b className="shure">SHURE</b>
          <span className="mdl">PA821B</span>
          <span className="sub">PSM Antenna Combiner 470–952 MHz</span>
        </div>
        <div className="col">
          <Bnc ctl="pa421b.main" label="" />
          <span className="silk lc">main out</span>
        </div>
        <div className="combleds8" data-ctl="pa421b.leds">
          <span className="silk lc">ACTIVE COMBINER · input signal</span>
          <div className="cl8">
            {w.d.comb.rf.map((c, i) => (
              <span key={i}>
                <Led c={on ? c : 'off'} size={6} />
                <small>{i + 1}</small>
              </span>
            ))}
          </div>
        </div>
        <div className="vents wide" data-ctl="pa421b.fan" />
        <div className="col exp" data-ctl="pa421b.exp">
          <div className="row nowrap">
            <Bnc ctl="pa421b.exp" label="" />
            <Bnc ctl="pa421b.exp" label="" />
            <Bnc ctl="pa421b.exp" label="" />
          </div>
          <span className="silk lc">expansion port</span>
        </div>
        <div className="col pwr">
          <Led c={on ? 'green' : 'off'} ctl="pa421b.pled" />
          <span className="silk lc">power</span>
          <button className={`rocker ${on ? 'on' : ''}`} data-ctl="pa421b.power" onClick={() => dispatch({ type: 'comb/power' })} aria-label="Power" />
        </div>
      </div>
      <div className="ear" />
    </div>
  );
}
