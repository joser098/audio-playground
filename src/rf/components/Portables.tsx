/**
 * Transmisores y bodypacks dibujados en SVG siguiendo las ilustraciones de los manuales:
 * - ULXD2: cápsula arriba, ventana con "ULXD2" + LCD + puerto IR, botón "on", y los 4 botones de menú
 *   escondidos debajo de la tapa del compartimiento de batería (hay que abrirla).
 * - ULXD1: TA4F, LED y switch off/on arriba, antena, LCD + IR al frente, botones dentro de la tapa.
 * - P10R+: dos antenas, perilla de volumen/encendido, jack, LCD con ▽△ y fila exit/enter/sync/scan.
 * - P9HW: igual que el P10R+ pero cableado (sin antenas).
 */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { fmtF, fmtGch } from '../model/bands';
import { hm, p10rMenu, p9Menu } from '../model/devices/bodypacks';
import { txMenu } from '../model/devices/ulxdtx';
import type { P10R, P9HW, UlxdTx } from '../model/types';
import { BattIcon, Led, MenuLcd, useSim, usePress } from './parts';

const MW = { Lo: '1mW', Nm: '10mW', Hi: '20mW' } as const;

/** caja posicionada en coordenadas del dibujo */
function At({ x, y, w, h, children, className = '', ctl, style, onClick, title }: { x: number; y: number; w?: number; h?: number; children?: ReactNode; className?: string; ctl?: string; style?: CSSProperties; onClick?: () => void; title?: string }) {
  return (
    <div className={`at ${className}`} data-ctl={ctl} title={title} onClick={onClick} style={{ left: x, top: y, width: w, height: h, ...style }}>
      {children}
    </div>
  );
}

function Key({ x, y, w = 16, h = 9, label, ctl, onClick, flash, silk = true, dark }: { x: number; y: number; w?: number; h?: number; label: string; ctl: string; onClick: () => void; flash?: boolean; silk?: boolean; dark?: boolean }) {
  return (
    <>
      {silk && <At x={x - 4} y={y - 9} w={w + 8} className="silkl">{label}</At>}
      <button className={`pkey ${dark ? 'dark' : ''} ${flash ? 'flash' : ''}`} data-ctl={ctl} style={{ left: x, top: y, width: w, height: h }} onClick={onClick} aria-label={label} />
    </>
  );
}

/** malla de rejilla de micrófono */
const Mesh = ({ id, bg, hole, s = 3.4 }: { id: string; bg: string; hole: string; s?: number }) => (
  <pattern id={id} width={s} height={s} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width={s} height={s} fill={bg} />
    <circle cx={s / 2} cy={s / 2} r={s * 0.3} fill={hole} />
  </pattern>
);

/* ------------------------------ LCD de ULXD1/2 ------------------------------ */
function TxLcd({ t }: { t: UlxdTx }) {
  const { w } = useSim();
  if (!t.power) return <div className="lcd off txl2" />;
  let body: JSX.Element;
  if (t.message) body = <div className="lcd-center big">{t.message.text}</div>;
  else if (t.menu) body = <MenuLcd s={w} root={txMenu(t.id, t.kind)} m={t.menu} rows={2} />;
  else {
    const main = t.homeView === 0 ? t.name || '------' : t.homeView === 1 ? fmtGch(t.group, t.channel) : `${fmtF(t.freq)}`;
    const sub = t.homeView === 2 ? fmtGch(t.group, t.channel) : `${fmtF(t.freq)}MHz`;
    body = (
      <div className="txs">
        <div className="txs-main">{main}</div>
        <div className="txs-sub">
          <span>{sub}</span>
          {t.encKey !== null && <span>⚷</span>}
          <span className="btype">{t.battKind === 'SB900' ? '▭' : 'AA'}</span>
        </div>
        <div className="txs-bot">
          <div className="txs-icons">
            {t.menuLock || t.powerLock ? <span>🔒</span> : <span />}
            {t.muted ? <span className="mutex">✕</span> : <span />}
          </div>
          <span className={`txs-batt ${t.battery < 0.1 ? 'blink' : ''}`}>{t.battKind === 'SB900' ? hm(t.battery * 11) : <BattIcon level={t.battery} />}</span>
          <div className="txs-rf">
            <span>{MW[t.rfPower]}</span>
            <span>{t.offset ? `${t.offset}dB` : t.pad ? '-12dB' : ''}</span>
          </div>
        </div>
      </div>
    );
  }
  return <div className="lcd txl2 mono-lcd">{body}</div>;
}

/** fila de 4 botones de menú de los ULXD (exit ▼ ▲ enter) */
function TxKeys({ t, x, y, gap = 18 }: { t: UlxdTx; x: number; y: number; gap?: number }) {
  const press = usePress();
  const p = (b: string) => press(t.id, b);
  return (
    <>
      <Key x={x} y={y} w={14} label="exit" ctl="ulxdtx.exit" onClick={() => p('exit')} />
      <Key x={x + gap} y={y} w={14} label="▼" ctl="ulxdtx.arrows" onClick={() => p('down')} />
      <Key x={x + gap * 2} y={y} w={14} label="▲" ctl="ulxdtx.arrows" onClick={() => p('up')} />
      <Key x={x + gap * 3} y={y} w={14} label="enter" ctl="ulxdtx.enter" onClick={() => p('enter')} flash={!!t.menu?.edit} />
    </>
  );
}

/* ------------------------------ ULXD2 ------------------------------ */
const CAPS = {
  'Beta 58A': { key: 'b58', label: 'BETA 58A', bg: '#8d939a', hole: '#23262a' },
  KSM9: { key: 'ksm9', label: 'KSM9', bg: '#cbbd98', hole: '#4e4636' },
  'Beta 87A': { key: 'b87', label: 'BETA 87A', bg: '#a9afb6', hole: '#2c3035' },
  Headset: { key: 'hs', label: 'HEADSET', bg: '#555', hole: '#222' },
} as const;

function Ulxd2({ t }: { t: UlxdTx }) {
  const { w } = useSim();
  const press = usePress();
  const [open, setOpen] = useState(false);
  const cap = CAPS[t.capsule];
  const led = !t.power ? 'off' : t.battery < 0.1 || t.muted ? 'red' : 'green';
  const id = `m-${t.id}`;
  const W = 150;
  return (
    <div className="pdev" style={{ width: W, height: 580 }} data-ctl="ulxd2.body">
      <svg viewBox={`0 0 ${W} 580`} width={W} height={580}>
        <defs>
          <Mesh id={id} bg={cap.bg} hole={cap.hole} s={cap.key === 'b87' ? 2.8 : 3.4} />
          <radialGradient id={`${id}-sh`} cx="35%" cy="30%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" />
            <stop offset=".45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".6" />
          </radialGradient>
          <linearGradient id={`${id}-body`} x1="0" x2="1">
            <stop offset="0" stopColor="#0a0b0c" />
            <stop offset=".32" stopColor="#3b3e43" />
            <stop offset=".55" stopColor="#1c1e21" />
            <stop offset="1" stopColor="#08090a" />
          </linearGradient>
          <linearGradient id={`${id}-ring`} x1="0" x2="1">
            <stop offset="0" stopColor="#1a1b1d" />
            <stop offset=".35" stopColor="#5d6167" />
            <stop offset="1" stopColor="#141517" />
          </linearGradient>
        </defs>
        {/* cápsula */}
        <g data-ctl="ulxd2.capsule">
          {cap.key === 'b87' ? (
            <>
              <path d="M30,126 L30,62 Q30,6 75,6 Q120,6 120,62 L120,126 Z" fill={`url(#${id})`} stroke="#6d737a" strokeWidth="2" />
              <path d="M30,126 L30,62 Q30,6 75,6 Q120,6 120,62 L120,126 Z" fill={`url(#${id}-sh)`} />
            </>
          ) : (
            <>
              <ellipse cx="75" cy="66" rx={cap.key === 'ksm9' ? 60 : 63} ry="60" fill={`url(#${id})`} stroke={cap.key === 'ksm9' ? '#8c7f5f' : '#5d6369'} strokeWidth="2" />
              {cap.key === 'ksm9' && <ellipse cx="75" cy="66" rx="60" ry="9" fill="none" stroke="#9c8f6c" strokeWidth="1.2" opacity=".7" />}
              <ellipse cx="75" cy="66" rx="63" ry="60" fill={`url(#${id}-sh)`} />
            </>
          )}
          <rect x="26" y="118" width="98" height="24" rx="4" fill={`url(#${id}-ring)`} />
          <text x="75" y="134" textAnchor="middle" className="svg-silk" fontSize="7.5">{cap.label}</text>
        </g>
        {/* cuerpo */}
        <path d="M28,142 L122,142 L103,552 Q75,572 47,552 Z" fill={`url(#${id}-body)`} stroke="#000" />
        <text x="75" y="162" textAnchor="middle" className="svg-logo" fontSize="12.5">SHURE</text>
        <rect x="37" y="170" width="76" height="98" rx="7" fill="#060708" stroke="#2c2f33" />
        <text x="54" y="181" textAnchor="middle" className="svg-silk" fontSize="7">ULXD2</text>
        <rect x="50" y="246" width="50" height="8" rx="2" fill="#2a0c10" stroke="#3b1418" />
        <text x="75" y="282" textAnchor="middle" className="svg-silk" fontSize="7">on</text>
        {/* costura de la tapa */}
        <line x1="34" y1="302" x2="116" y2="302" stroke="#000" strokeWidth="2" />
        {!open ? (
          <g data-ctl="ulxdtx.battery">
            {[0, 1, 2, 3, 4].map((k) => (
              <line key={k} x1={40 + k} y1={318 + k * 8} x2={110 - k} y2={318 + k * 8} stroke="#2b2e32" strokeWidth="1" />
            ))}
          </g>
        ) : (
          <g data-ctl="ulxdtx.battery">
            <path d="M42,304 L108,304 L101,470 L49,470 Z" fill="#141518" stroke="#000" />
            <rect x="48" y="304" width="54" height="22" fill="#1d1f23" />
            {t.battKind === 'SB900' ? (
              <rect x="54" y="336" width="42" height="122" rx="4" fill="#33465e" stroke="#1d2a3a" />
            ) : (
              <>
                <rect x="53" y="336" width="20" height="122" rx="8" fill="#9aa2ab" />
                <rect x="77" y="336" width="20" height="122" rx="8" fill="#9aa2ab" />
              </>
            )}
            <text x="75" y="404" textAnchor="middle" className="svg-silk" fontSize="7" transform="rotate(-90 75 404)">
              {t.battKind} {Math.round(t.battery * 100)}%
            </text>
          </g>
        )}
        <path d="M47,552 Q75,572 103,552 L101,540 Q75,556 49,540 Z" fill="#050506" />
      </svg>
      <At x={41} y={186} w={68} h={54} ctl="ulxdtx.lcd" className="clip"><TxLcd t={t} /></At>
      <At x={97} y={174} ctl="ulxdtx.led"><Led c={led} size={5} /></At>
      <At x={50} y={246} w={50} h={8} ctl="ulxdtx.ir" className={`irhit ${w.ir && w.held === t.id ? 'aligned' : ''}`} />
      <button className={`pkey power ${t.power ? 'on' : ''}`} data-ctl="ulxdtx.power" style={{ left: 61, top: 285, width: 28, height: 11 }} onClick={() => press(t.id, 'power')} aria-label="Power" />
      {open && <TxKeys t={t} x={42} y={315} gap={18} />}
      <button className="lidbtn" style={{ left: 30, top: open ? 476 : 360 }} onClick={() => setOpen(!open)}>
        {open ? 'cerrar tapa' : 'abrir tapa (botones)'}
      </button>
      <span className="pmodel" style={{ left: 0, width: W, top: 520 }}>{t.label}</span>
    </div>
  );
}

/* ------------------------------ ULXD1 ------------------------------ */
function Ulxd1({ t }: { t: UlxdTx }) {
  const { w } = useSim();
  const press = usePress();
  const [open, setOpen] = useState(false);
  const led = !t.power ? 'off' : t.battery < 0.1 || t.muted ? 'red' : 'green';
  const id = `b1-${t.id}`;
  return (
    <div className="pdev" style={{ width: 180, height: 330 }} data-ctl="ulxd1.body">
      <svg viewBox="0 0 180 330" width={180} height={330}>
        <defs>
          <linearGradient id={id} x1="0" x2="1">
            <stop offset="0" stopColor="#141518" />
            <stop offset=".3" stopColor="#3a3d42" />
            <stop offset=".7" stopColor="#24262a" />
            <stop offset="1" stopColor="#0d0e10" />
          </linearGradient>
        </defs>
        {/* antena */}
        <g data-ctl="ulxd1.antenna">
          <rect x="132" y="8" width="5" height="60" rx="2.5" fill="#0c0c0d" />
          <rect x="129" y="56" width="11" height="12" rx="2" fill="#2a2c30" />
        </g>
        {/* tapa superior */}
        <rect x="20" y="64" width="140" height="24" rx="6" fill="#1e2023" stroke="#000" />
        <g data-ctl="ulxd1.ta4">
          <circle cx="48" cy="76" r="9" fill="#a6acb3" stroke="#555" />
          {[[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([dx, dy], k) => <circle key={k} cx={48 + dx} cy={76 + dy} r="1.3" fill="#222" />)}
        </g>
        <text x="96" y="86" className="svg-silk" fontSize="5.5">off</text>
        <text x="111" y="86" className="svg-silk" fontSize="5.5">on</text>
        {/* cuerpo */}
        <rect x="18" y="86" width="144" height="238" rx="14" fill={`url(#${id})`} stroke="#000" />
        <rect x="40" y="96" width="100" height="98" rx="6" fill="#08090a" stroke="#2f3236" />
        <text x="90" y="108" textAnchor="middle" className="svg-logo" fontSize="9">SHURE</text>
        <text x="90" y="117" textAnchor="middle" className="svg-silk" fontSize="6">ULXD1</text>
        <rect x="76" y="183" width="28" height="7" rx="2" fill="#2a0c10" stroke="#3b1418" />
        {/* tapa de baterías */}
        <line x1="22" y1="204" x2="158" y2="204" stroke="#000" strokeWidth="2" />
        {!open ? (
          <g data-ctl="ulxdtx.battery">
            <rect x="26" y="208" width="128" height="110" rx="10" fill="#1b1d20" stroke="#000" />
            {[0, 1, 2, 3].map((k) => <rect key={k} x="70" y={292 + k * 5} width="40" height="2" rx="1" fill="#2e3135" />)}
            <text x="90" y="250" textAnchor="middle" className="svg-silk" fontSize="7">{t.battKind === 'SB900' ? 'SB900' : 'AA'}</text>
          </g>
        ) : (
          <g data-ctl="ulxdtx.battery">
            <rect x="26" y="208" width="128" height="110" rx="6" fill="#121315" stroke="#000" />
            <rect x="32" y="212" width="116" height="22" rx="3" fill="#202226" />
            {t.battKind === 'SB900' ? (
              <rect x="36" y="242" width="108" height="56" rx="4" fill="#33465e" />
            ) : (
              <>
                <rect x="36" y="242" width="108" height="24" rx="10" fill="#9aa2ab" />
                <rect x="36" y="272" width="108" height="24" rx="10" fill="#9aa2ab" />
              </>
            )}
            <text x="90" y="310" textAnchor="middle" className="svg-silk" fontSize="7">{t.battKind} {Math.round(t.battery * 100)}% · {t.capsule}</text>
          </g>
        )}
      </svg>
      <At x={86} y={72} ctl="ulxdtx.led"><Led c={led} size={5} /></At>
      <button className={`slide ${t.power ? 'on' : ''}`} data-ctl="ulxdtx.power" style={{ left: 97, top: 69 }} onClick={() => press(t.id, 'power')} aria-label="Power"><i /></button>
      <At x={46} y={121} w={88} h={58} ctl="ulxdtx.lcd" className="clip"><TxLcd t={t} /></At>
      <At x={76} y={183} w={28} h={7} ctl="ulxdtx.ir" className={`irhit ${w.ir && w.held === t.id ? 'aligned' : ''}`} />
      {open && <TxKeys t={t} x={44} y={222} gap={26} />}
      <button className="lidbtn" style={{ left: 50, top: open ? 318 : 262 }} onClick={() => setOpen(!open)}>
        {open ? 'cerrar tapa' : 'abrir tapa (botones)'}
      </button>
    </div>
  );
}

export function UlxdTxView({ t }: { t: UlxdTx }) {
  return t.kind === 'ULXD2' ? <Ulxd2 t={t} /> : <Ulxd1 t={t} />;
}

/* ------------------------------ cuerpo común P10R+ / P9HW ------------------------------ */
function PsmShell({ id, wired, children, top }: { id: string; wired?: boolean; children: ReactNode; top: ReactNode }) {
  return (
    <div className="pdev" style={{ width: 180, height: 360 }} data-ctl={wired ? 'p9hw.body' : 'p10r.body'}>
      <svg viewBox="0 0 180 360" width={180} height={360}>
        <defs>
          <linearGradient id={id} x1="0" x2="1">
            <stop offset="0" stopColor={wired ? '#2b2e33' : '#7d838a'} />
            <stop offset=".3" stopColor={wired ? '#4b4f55' : '#c9ced4'} />
            <stop offset=".7" stopColor={wired ? '#34373c' : '#a2a8af'} />
            <stop offset="1" stopColor={wired ? '#1b1d20' : '#6c7178'} />
          </linearGradient>
        </defs>
        {!wired && (
          <g data-ctl="p10r.antenna">
            {[38, 142].map((x) => (
              <g key={x}>
                <rect x={x - 3} y="4" width="6" height="56" rx="3" fill="#121214" />
                <rect x={x - 6} y="50" width="12" height="16" rx="2" fill="#b7bcc2" stroke="#666" />
                {[0, 1, 2].map((k) => <line key={k} x1={x - 6} x2={x + 6} y1={54 + k * 4} y2={54 + k * 4} stroke="#777" />)}
              </g>
            ))}
          </g>
        )}
        {/* perilla de volumen (vista de frente) */}
        <g data-ctl={wired ? 'p9hw.volume' : 'p10r.volume'}>
          <rect x="74" y="34" width="32" height="34" rx="4" fill="#1b1c1f" stroke="#000" />
          {[0, 1, 2, 3, 4, 5, 6].map((k) => <line key={k} x1={78 + k * 4} x2={78 + k * 4} y1="37" y2="65" stroke="#3a3c40" />)}
        </g>
        <g data-ctl={wired ? 'p9hw.phones' : 'p10r.phones'}>
          <rect x="114" y={wired ? 52 : 58} width="18" height="12" rx="3" fill="#a9aeb4" stroke="#555" />
        </g>
        <rect x="20" y="64" width="140" height="290" rx="14" fill={`url(#${id})`} stroke="#3a3d41" />
        <rect x="30" y="72" width="120" height="150" rx="8" fill="#141518" stroke="#000" />
        <text x="90" y="88" textAnchor="middle" className="svg-logo" fontSize="9.5">SHURE</text>
        <text x="90" y="98" textAnchor="middle" className="svg-silk" fontSize="7">{wired ? 'P9HW' : 'P10R+'}</text>
        {/* fila de teclas, rebajada */}
        <rect x="28" y="230" width="124" height="30" rx="5" fill={wired ? '#1d1f22' : '#8c9298'} stroke="#555" />
        {/* tapa de baterías */}
        <rect x="26" y="268" width="128" height="80" rx="10" fill={wired ? '#25282c' : '#9ba1a7'} stroke="#555" data-ctl={wired ? 'p9hw.battery' : 'p10r.battery'} />
        {[0, 1, 2].map((k) => <rect key={k} x="70" y={330 + k * 5} width="40" height="2" rx="1" fill={wired ? '#3a3d42' : '#7c8288'} />)}
      </svg>
      {top}
      {children}
    </div>
  );
}

function VolKnob({ on, vol, ctl, p }: { on: boolean; vol: number; ctl: string; p: (b: string) => void }) {
  return (
    <div
      className={`volhit ${on ? 'on' : ''}`}
      data-ctl={ctl}
      style={{ left: 74, top: 34, width: 32, height: 34 }}
      title="Clic: encender/apagar · rueda del mouse: volumen"
      onClick={() => p('power')}
      onWheel={(e) => p(e.deltaY < 0 ? 'volUp' : 'volDown')}
    >
      <span className="volnum">{on ? vol : ''}</span>
      <button className="vbtn l" onClick={(e) => { e.stopPropagation(); p('volDown'); }} aria-label="bajar volumen">−</button>
      <button className="vbtn r" onClick={(e) => { e.stopPropagation(); p('volUp'); }} aria-label="subir volumen">+</button>
    </div>
  );
}

/* ------------------------------ P10R+ ------------------------------ */
export function P10RView({ r }: { r: P10R }) {
  const { w } = useSim();
  const press = usePress();
  const p = (b: string) => press(r.id, b);
  const d = w.d.iemRx[r.id];
  const battC = !r.power ? 'off' : r.battery < 0.06 ? 'red' : r.battery < 0.12 ? 'amber' : 'green';
  const syncNow = r.syncNowUntil > w.now;
  let holdTimer: number | undefined;
  return (
    <PsmShell id={`p10-${r.id}`} top={<VolKnob on={r.power} vol={r.volume} ctl="p10r.volume" p={p} />}>
      <At x={36} y={78} ctl="p10r.battled"><Led c={battC} size={6} /></At>
      <At x={48} y={78} ctl="p10r.rfled"><Led c={r.power && d?.rfLed ? 'blue' : 'off'} size={6} /></At>
      <At x={122} y={78} w={22} h={7} ctl="p10r.ir" className={`irhit vis ${w.ir && w.held === r.id ? 'aligned' : ''}`} />
      <At x={38} y={104} w={104} h={80} ctl="p10r.lcd" className="clip">
        {!r.power ? (
          <div className="lcd off iel2" />
        ) : (
          <div className="lcd iel2 mono-lcd">
            <div className="lcd-top">
              <span>RF</span>
              <span className="rfmini">{[1, 2, 3, 4, 5].map((k) => <i key={k} className={d && !d.squelched && d.rssi > -95 + k * 10 ? 'on' : ''} />)}</span>
              <span className="spacer" />
              <span>{r.mode === 'MIXMODE' ? 'MIX' : 'ST'}</span>
              {r.lockPanel && <span>🔒</span>}
              <BattIcon level={r.battery} />
            </div>
            <div className="lcd-main">
              {r.scanUntil > w.now ? (
                <div className="lcd-center big">SCANNING...</div>
              ) : r.message ? (
                <div className="lcd-center big">{r.message.text}</div>
              ) : r.menu ? (
                <MenuLcd s={w} root={p10rMenu(r.id)} m={r.menu} rows={2} title="MAIN MENU" />
              ) : (
                <div className="txhome">
                  <div className="h1">{r.name || fmtF(r.freq)}</div>
                  <div className="h2">{fmtGch(r.group, r.channel)} {fmtF(r.freq)}</div>
                  {syncNow && <div className="h3 blink">SYNC NOW...</div>}
                </div>
              )}
            </div>
          </div>
        )}
      </At>
      <Key x={48} y={198} w={22} h={12} label="▽" ctl="p10r.arrows" onClick={() => p('down')} silk={false} dark />
      <Key x={110} y={198} w={22} h={12} label="△" ctl="p10r.arrows" onClick={() => p('up')} silk={false} dark />
      <At x={53} y={198} className="silkl inv">▽</At>
      <At x={115} y={198} className="silkl inv">△</At>
      <Key x={36} y={245} w={22} label="exit" ctl="p10r.exit" onClick={() => p('exit')} />
      <Key x={64} y={245} w={22} label="enter" ctl="p10r.enter" onClick={() => p('enter')} flash={!!r.menu?.edit} />
      <Key x={92} y={245} w={22} label="sync" ctl="p10r.sync" onClick={() => p('sync')} />
      <button
        className="pkey"
        data-ctl="p10r.scan"
        style={{ left: 120, top: 245, width: 22, height: 9 }}
        onMouseDown={() => {
          holdTimer = window.setTimeout(() => {
            holdTimer = undefined;
            p('scanHold');
          }, 1200);
        }}
        onMouseUp={() => {
          if (holdTimer !== undefined) {
            clearTimeout(holdTimer);
            p('scan');
          }
        }}
        onMouseLeave={() => holdTimer !== undefined && clearTimeout(holdTimer)}
        aria-label="scan"
      />
      <At x={116} y={236} w={30} className="silkl">scan</At>
      <span className="pmodel dark" style={{ left: 0, width: 180, top: 292 }}>{r.label} · {r.battKind} {Math.round(r.battery * 100)}%</span>
    </PsmShell>
  );
}

/* ------------------------------ P9HW ------------------------------ */
export function P9HWView({ r }: { r: P9HW }) {
  const { w, dispatch } = useSim();
  const press = usePress();
  const p = (b: string) => press(r.id, b);
  const d = w.d.p9[r.id];
  const battC = !r.power ? 'off' : r.battery < 0.07 ? 'red' : r.battery < 0.15 ? 'amber' : 'green';
  return (
    <PsmShell
      id={`p9-${r.id}`}
      wired
      top={
        <>
          <button className={`lemo2 ${r.cable ? 'on' : ''}`} data-ctl="p9hw.input" style={{ left: 34, top: r.cable ? 0 : 44 }} onClick={() => dispatch({ type: 'p9/cable', id: r.id })} title={r.cable ? 'Desconectar el cable' : 'Conectar el cable'}>
            {r.cable && <i className="cord" />}
            <b />
          </button>
          <VolKnob on={r.power} vol={r.volume} ctl="p9hw.volume" p={p} />
        </>
      }
    >
      <At x={36} y={78} ctl="p9hw.clip"><Led c={r.power && d?.clip ? 'red' : 'off'} size={6} /></At>
      <At x={136} y={78} ctl="p9hw.battled"><Led c={battC} size={6} /></At>
      <At x={38} y={104} w={104} h={80} ctl="p9hw.lcd" className="clip">
        {!r.power ? (
          <div className="lcd off iel2" />
        ) : (
          <div className="lcd iel2 mono-lcd">
            <div className="lcd-top">
              <span>{r.mode === 'MIXMODE' ? 'MIX' : 'ST'}</span>
              <span>{r.input}</span>
              <span className="spacer" />
              {r.lockPanel && <span>🔒</span>}
              <BattIcon level={r.battery} />
            </div>
            <div className="lcd-main">
              {r.message ? (
                <div className="lcd-center big">{r.message.text}</div>
              ) : r.menu ? (
                <MenuLcd s={w} root={p9Menu(r.id)} m={r.menu} rows={2} />
              ) : (
                <div className="txhome">
                  <div className="h1">{r.mode === 'MIXMODE' ? 'MIXMODE' : 'STEREO'}</div>
                  <div className="h2">BAL {r.bal === 0 ? 'C' : r.bal < 0 ? 'L' + -r.bal : 'R' + r.bal}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </At>
      <Key x={48} y={198} w={22} h={12} label="▽" ctl="p9hw.arrows" onClick={() => p('down')} silk={false} dark />
      <Key x={110} y={198} w={22} h={12} label="△" ctl="p9hw.arrows" onClick={() => p('up')} silk={false} dark />
      <At x={53} y={198} className="silkl inv">▽</At>
      <At x={115} y={198} className="silkl inv">△</At>
      <Key x={50} y={245} w={26} label="exit" ctl="p9hw.exit" onClick={() => p('exit')} />
      <Key x={104} y={245} w={26} label="enter" ctl="p9hw.enter" onClick={() => p('enter')} flash={!!r.menu?.edit} />
      <span className="pmodel" style={{ left: 0, width: 180, top: 292 }}>{r.label} · {r.battKind} {Math.round(r.battery * 100)}%</span>
    </PsmShell>
  );
}
