import { fmtF, fmtG, tvChannel } from '../model/bands';
import { channelMenu, deviceMenu } from '../model/devices/ulxd4q';
import type { ULXD4Q as Rx, UlxdTx } from '../model/types';
import { find } from '../model/world';
import { Knob, Led, LedBar, MenuLcd, useSim, usePress } from './parts';

export const MW = { Lo: '1mW', Nm: '10mW', Hi: '20mW' } as const;

/**
 * Frente del ULXD4Q, siguiendo la ilustración del manual:
 * marca · ventana IR · LCD (íconos red/cifrado) · ENTER/EXIT/SCAN · rueda · RX1..RX4 · power
 */
export function ULXD4QFront({ r }: { r: Rx }) {
  const { w, dispatch } = useSim();
  const press = usePress();
  const p = (btn: string, arg?: number) => press(r.id, btn, undefined, arg);
  const irOn = r.ui.irUntil > w.now;
  const aligned = w.ir?.unit === r.id;
  const editing = !!r.ui.menu?.edit || r.ui.scan?.phase === 'result';

  return (
    <div className="unit u1 ulxd" data-ctl="ulxd4q.unit">
      <div className="ear" />
      <div className="face">
        <div className="badge-block">
          <b className="shure">SHURE</b>
          <span className="mdl">ULXD4Q</span>
          <span className="sub">Digital Wireless Receiver</span>
          <i className="slot" />
        </div>
        <div className="col">
          <button
            className={`irwin tall ${irOn ? 'red' : ''} ${aligned ? 'aligned' : ''}`}
            data-ctl="ulxd4q.ir"
            onClick={() => dispatch({ type: 'ir', unit: r.id, ch: r.ui.sel ?? 0 })}
            aria-label="Ventana IR"
          />
          <span className="silk">IR</span>
        </div>
        <div className="col">
          <div className={`lcdbez ${w.wwb.identify?.id === r.id && w.wwb.identify.until > w.now ? 'identify' : ''}`} data-ctl="ulxd4q.lcd">
            <RxLcd r={r} />
          </div>
          <div className="icons">
            <span className={`ico ${r.power && w.d.online[r.id] ? 'on' : ''}`} data-ctl="ulxd4q.net">品</span>
            <span className={`ico ${r.power && r.util.encryption ? 'on' : ''}`} data-ctl="ulxd4q.enc">⚷</span>
          </div>
        </div>
        <div className="col navcol">
          <button className={`pb nav ${editing ? 'flash' : ''}`} data-ctl="ulxd4q.enter" onClick={() => p('enter')}>ENTER</button>
          <button className="pb nav" data-ctl="ulxd4q.exit" onClick={() => p('exit')}>EXIT</button>
          <button className="pb nav" data-ctl="ulxd4q.scan" onClick={() => p('scan')}>SCAN</button>
        </div>
        <div className="col">
          <span className="silk lc">control</span>
          <Knob ctl="ulxd4q.wheel" onRotate={(d) => p('wheel', d)} onPush={() => p('push')} size={50} arrows={false} />
          <span className="silk lc">push</span>
        </div>

        {r.ch.map((c, i) => {
          const d = w.d.rx[`${r.id}:${i}`];
          const on = r.power && !!d;
          const audio = on ? Math.max(d.audio, d.peak) : -100;
          return (
            <div key={i} className={`rxch ${r.ui.sel === i ? 'selected' : ''}`} title={c.name}>
              <div className="col sel-col">
                <span className="rxname">RX{i + 1}</span>
                <span className="rxsub" title={c.name}>{c.name || `CH${i + 1}`}</span>
                <button className={`selbtn ${r.power && r.ui.sel === i ? 'lit' : ''}`} data-ctl="ulxd4q.sel" onClick={() => p('sel', i)} aria-label={`Seleccionar canal ${i + 1}`} />
                <button className={`syncbtn ${r.power && r.ui.syncCh === i && r.ui.irUntil > w.now ? 'lit' : ''}`} data-ctl="ulxd4q.sync" onClick={() => p('sync', i)} aria-label={`SYNC canal ${i + 1}`} />
              </div>
              <div className="col rfcol" data-ctl="ulxd4q.diversity">
                <span className="silk lc">RF</span>
                <div className="ab">
                  <span className="silk lc">A</span><span className="silk lc">B</span>
                  <Led c={on ? d.ledA : 'off'} size={6} />
                  <Led c={on ? d.ledB : 'off'} size={6} />
                </div>
                <div className="row nowrap" data-ctl="ulxd4q.rfmeter">
                  <div className="ledlabels"><span>OL</span><span /><span /><span /><span /></div>
                  <LedBar n={5} size={6} lit={(k) => on && (k === 4 ? d.overload : d.bars > k)} colors={(k) => (k === 4 ? 'red' : 'amber')} />
                </div>
              </div>
              <div className="col" data-ctl="ulxd4q.audio">
                <span className="silk lc">audio</span>
                <div className="row nowrap">
                  <LedBar n={6} size={6} lit={(k) => audio >= [-40, -30, -20, -12, -6, -0.2][k]} colors={(k) => (k < 3 ? 'green' : k < 5 ? 'yellow' : 'red')} />
                  <div className="ledlabels"><span>OL</span><span /><span /><span /><span /><span /></div>
                </div>
              </div>
              <div className="col gaincol" data-ctl="ulxd4q.gain">
                <span className="silk lc">gain</span>
                <button className="pb gainb" onClick={() => p('gainUp', i)} aria-label="subir ganancia">▲</button>
                <button className="pb gainb" onClick={() => p('gainDown', i)} aria-label="bajar ganancia">▼</button>
              </div>
            </div>
          );
        })}

        <div className="col pwr">
          <span className="silk lc">power</span>
          <button className={`rocker ${r.power ? 'on' : ''}`} data-ctl="ulxd4q.power" onClick={() => p('power')} aria-label="Power" />
          <span className="unit-tag">{r.label}</span>
        </div>
      </div>
      <div className="ear" />
    </div>
  );
}

/** ícono de batería del LCD: SB900 muestra tiempo restante, AA muestra barras */
export function LcdBatt({ tx, big }: { tx: UlxdTx; big?: boolean }) {
  if (tx.battKind === 'SB900') {
    const h = tx.battery * 11;
    const txt = h > 9 ? '>9' : `${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
    return <span className={`lbatt txt ${big ? 'big' : ''} ${tx.battery < 0.1 ? 'blink' : ''}`}>{txt}</span>;
  }
  const bars = Math.ceil(tx.battery * 5);
  return (
    <span className={`lbatt ${big ? 'big' : ''} ${tx.battery < 0.1 ? 'blink' : ''}`}>
      {[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= bars ? 'on' : ''} />)}
    </span>
  );
}

function RxLcd({ r }: { r: Rx }) {
  const { w } = useSim();
  if (!r.power) return <div className="lcd off rxl" />;
  const bright = { filter: `brightness(${0.75 + r.util.brightness * 0.15})` };
  let body: JSX.Element;

  if (r.ui.message) body = <div className="lcd-center big">{r.ui.message.text}</div>;
  else if (r.ui.scan) {
    const s = r.ui.scan;
    if (s.phase === 'choose')
      body = (
        <div className="lcd-menu">
          <div className="lcd-title">Scan</div>
          <div className={`lcd-row ${s.mode === 0 ? 'sel' : ''}`}>Channel Scan: RX{s.ch + 1}</div>
          <div className={`lcd-row ${s.mode === 1 ? 'sel' : ''}`}>Group Scan</div>
        </div>
      );
    else if (s.phase === 'running') {
      const total = s.mode ? 3200 : 2200;
      const pr = 1 - Math.max(0, s.until - w.now) / total;
      body = (
        <div className="lcd-center">
          <div className="big">Scanning...</div>
          <div className="scanbar"><i style={{ width: `${pr * 100}%` }} /></div>
        </div>
      );
    } else {
      const res = s.results[s.mode ? s.cursor : 0];
      body = s.mode ? (
        <div className="lcd-menu">
          <div className="lcd-title">Group Scan</div>
          <div className="lcd-edit">G:{fmtG(res?.group ?? 0)} {res?.count ?? 0} Freqs</div>
          <div className="lcd-hint">ENTER to deploy</div>
        </div>
      ) : (
        <div className="lcd-menu">
          <div className="lcd-title">Channel Scan: RX{s.ch + 1}</div>
          <div className="lcd-edit">{res?.freqs[0] ? `${fmtF(res.freqs[0])}MHz` : 'No Freq'}</div>
          <div className="lcd-hint">ENTER to deploy</div>
        </div>
      );
    }
  } else if (r.ui.menu && r.ui.screen === 'dev') {
    body = <MenuLcd s={w} root={deviceMenu(r.id)} m={r.ui.menu} rows={3} title="Device Utilities" />;
  } else if (r.ui.menu && r.ui.screen === 'chan' && r.ui.sel !== null) {
    body = <MenuLcd s={w} root={channelMenu(r.id, r.ui.sel)} m={r.ui.menu} rows={3} title={`RX${r.ui.sel + 1}: ${r.ch[r.ui.sel].name}`} />;
  } else if (r.ui.screen === 'chan' && r.ui.sel !== null) {
    // pantalla de canal (manual: nombre, G/CH, frecuencia, HD, ganancia, cifrado, potencia y locks del Tx, TV, batería)
    const c = r.ch[r.ui.sel];
    const d = w.d.rx[`${r.id}:${r.ui.sel}`];
    const tx = d?.tx ? find(w, 'utx', d.tx) : null;
    body = (
      <div className="chanscreen">
        <div className="cs-l">
          <div className="cs-name">{c.flash ? c.flash.text : c.name || `RX${r.ui.sel + 1}`}</div>
          <div>G: {fmtG(c.group)} CH: {fmtG(c.channel)}</div>
          <div>{fmtF(c.freq)}MHz {r.util.highDensity && <span className="inv">HD</span>}</div>
          <div className="cs-bot">
            {c.mute ? 'Rx MUTED' : `GAIN: ${c.gain > 0 ? '+' : ''}${c.gain}dB`}
            {r.util.encryption && <span>✱</span>}
            {tx && <span>{tx.rfPower}</span>}
            {tx && (tx.menuLock || tx.powerLock) && <span>🔒{tx.menuLock ? 'M' : ''}{tx.powerLock ? 'P' : ''}</span>}
          </div>
        </div>
        <div className="cs-r">
          <div>TV{tvChannel(c.freq) || '--'}</div>
          {tx ? <LcdBatt tx={tx} /> : <div>NoTx</div>}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="home4">
        {r.ch.map((c, i) => {
          const d = w.d.rx[`${r.id}:${i}`];
          const tx = d?.tx ? find(w, 'utx', d.tx) : null;
          const main = r.util.homeInfo === 0 ? c.name || `RX${i + 1}` : r.util.homeInfo === 1 ? `${fmtF(c.freq)}MHz` : `G:${fmtG(c.group)} CH:${fmtG(c.channel)}`;
          const showBatt = tx && Math.floor(w.now / 3000) % 2 === 1; // alterna TxOn / batería
          return (
            <div key={i} className="hrow">
              <span className="hn">{i + 1}</span>
              <span className="hm">{c.flash ? c.flash.text : main}</span>
              <span className="hs">{!tx ? 'NoTx' : tx.muted ? 'TxMute' : showBatt ? <LcdBatt tx={tx} /> : 'TxOn'}</span>
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div className="lcd rxl mono-lcd" style={bright}>
      {body}
    </div>
  );
}
