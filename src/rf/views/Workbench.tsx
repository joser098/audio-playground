/**
 * Simulación de Wireless Workbench 7. Disposición tomada de las capturas de la ayuda oficial:
 * pestañas Inventory / Frequency coordination / Monitor, sidebar "Item properties",
 * "Scan sources / Scan data", plot con umbrales, workspace con Analyze / Calculate / Assign and deploy,
 * channel strips con mini-timeline y panel "Devices".
 */
import { useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import type { Action } from '../model/reducer';
import { useSim } from '../components/parts';
import { PSM_G10, ULXD_G57, fmtF, fmtG, fmtGch, gchOf, imd3, tvChannel, tvRange } from '../model/bands';
import { COMPAT, SCAN_MAX, SCAN_MIN, SCAN_STEP } from '../model/coord';
import { SCAN_PASSES, SCAN_SCENARIOS } from '../model/scan';
import type { World } from '../model/types';
import { find } from '../model/world';

/* ------------------------------ filas de inventario ------------------------------ */
interface Row {
  key: string;
  dev: string;
  model: string;
  type: 'Microphone' | 'In Ear Monitor';
  online: boolean;
  ch: number;
  name: string;
  freq: number;
  g: number;
  c: number;
  band: string;
  enc: boolean;
}
function rows(w: World): Row[] {
  const out: Row[] = [];
  for (const r of w.rx)
    r.ch.forEach((c, i) =>
      out.push({ key: `${r.id}:${i}`, dev: r.id, model: 'ULXD4Q', type: 'Microphone', online: !!w.d.online[r.id], ch: i, name: c.name, freq: c.freq, g: c.group, c: c.channel, band: 'G57', enc: r.util.encryption }),
    );
  for (const t of w.iem)
    t.ch.forEach((c, i) =>
      out.push({ key: `${t.id}:${i}`, dev: t.id, model: 'P10T', type: 'In Ear Monitor', online: !!w.d.online[t.id], ch: i, name: c.name, freq: c.freq, g: c.group, c: c.channel, band: 'G10', enc: false }),
    );
  return out;
}

const TABS = [
  ['inventory', 'Inventory'],
  ['coord', 'Frequency coordination'],
  ['monitor', 'Monitor'],
] as const;

export function Workbench() {
  const { w, dispatch } = useSim();
  const laptop = w.laptop.power && w.cables.some((c) => c.a === 'LAPTOP:net' || c.b === 'LAPTOP:net');
  const online = rows(w).filter((r) => r.online);
  const devs = new Set(online.map((r) => r.dev)).size;
  return (
    <div className="wwb7">
      <div className="w7-title">
        <span className="w7-app">Wireless Workbench</span>
        <MenuBar />
        <span className="spacer" />
        <span className="w7-show">{w.wwb.wsKeys.length || w.wwb.plan ? 'Domingo.shw *' : 'Domingo.shw'}</span>
      </div>
      <div className="w7-tabs">
        {TABS.map(([k, l]) => (
          <button key={k} className={w.wwb.tab === k ? 'act' : ''} onClick={() => dispatch({ type: 'wwb/tab', tab: k })}>
            {l}
          </button>
        ))}
      </div>
      <div className="w7-body">
        {w.wwb.tab === 'inventory' && <Inventory />}
        {w.wwb.tab === 'coord' && <Coord />}
        {w.wwb.tab === 'monitor' && <Monitor />}
      </div>
      <div className="w7-status">
        <span>Network: {laptop ? 'Ethernet · 192.168.1.10' : <b className="w7-red">no network connection</b>}</span>
        <span>Online devices: {devs}</span>
        <span className="spacer" />
        <span>{w.wwb.scan ? `Scan: ${w.wwb.scan.from}` : 'No scan data'}</span>
      </div>
    </div>
  );
}

/* ================================== MENÚ ================================== */
const SHOW_KEY = 'audiolab-wwb-show';

function saveShow(w: World, dispatch: Dispatch<Action>) {
  const { excludeTv, plan, wsKeys, locks, compat, useScan } = w.wwb;
  localStorage.setItem(SHOW_KEY, JSON.stringify({ excludeTv, plan, wsKeys, locks, compat, useScan, savedAt: new Date().toISOString() }));
  dispatch({ type: 'wwb/note', text: 'Workbench: show guardado (en este navegador).', kind: 'ok' });
}
function openShow(dispatch: Dispatch<Action>) {
  const raw = localStorage.getItem(SHOW_KEY);
  if (!raw) return dispatch({ type: 'wwb/note', text: 'Workbench: no hay ningún show guardado todavía (File → Save show).', kind: 'warn' });
  const { savedAt: _s, ...data } = JSON.parse(raw);
  dispatch({ type: 'wwb/load', data });
}

/** reporte de coordinación en CSV, como "Export" de WWB */
function exportCsv(w: World) {
  const all = rows(w);
  const lines = ['Device ID,Model,Channel,Channel name,Band,Frequency (MHz),Planned (MHz),Locked'];
  for (const r of all) {
    const p = w.wwb.plan?.find((x) => x.key === r.key);
    lines.push([r.dev, r.model, r.ch + 1, r.name, r.band, fmtF(r.freq), p ? fmtF(p.freq) : '', w.wwb.locks[r.key] !== undefined ? 'yes' : ''].join(','));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = 'Domingo-coordinacion.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

type MenuItem = { label: string; on?: () => void; disabled?: boolean; check?: boolean } | '-';

function MenuBar() {
  const { w, dispatch } = useSim();
  const [open, setOpen] = useState<string | null>(null);
  const sel = w.wwb.selected;
  const hasSaved = typeof localStorage !== 'undefined' && !!localStorage.getItem(SHOW_KEY);
  const menus: Record<string, MenuItem[]> = {
    File: [
      { label: 'New show', on: () => dispatch({ type: 'wwb/reset' }) },
      { label: 'Open show…', on: () => openShow(dispatch), disabled: !hasSaved },
      { label: 'Save show', on: () => saveShow(w, dispatch) },
      '-',
      { label: 'Export coordination (CSV)', on: () => exportCsv(w) },
    ],
    Edit: [
      { label: 'Select frequencies from inventory', on: () => { dispatch({ type: 'wwb/tab', tab: 'coord' }); dispatch({ type: 'wwb/workspace', on: true }); } },
      { label: 'Lock all frequencies', on: () => dispatch({ type: 'wwb/lock', keys: w.wwb.wsKeys, on: true }), disabled: !w.wwb.wsKeys.length },
      { label: 'Unlock all frequencies', on: () => dispatch({ type: 'wwb/lock', keys: Object.keys(w.wwb.locks), on: false }), disabled: !Object.keys(w.wwb.locks).length },
      { label: 'Clear workspace', on: () => dispatch({ type: 'wwb/wsSet', keys: [] }), disabled: !w.wwb.wsKeys.length },
    ],
    View: [
      { label: 'Inventory', on: () => dispatch({ type: 'wwb/tab', tab: 'inventory' }), check: w.wwb.tab === 'inventory' },
      { label: 'Frequency coordination', on: () => dispatch({ type: 'wwb/tab', tab: 'coord' }), check: w.wwb.tab === 'coord' },
      { label: 'Monitor', on: () => dispatch({ type: 'wwb/tab', tab: 'monitor' }), check: w.wwb.tab === 'monitor' },
    ],
    Tools: [
      { label: 'Take scan', on: () => { dispatch({ type: 'wwb/tab', tab: 'coord' }); dispatch({ type: 'wwb/scan' }); } },
      { label: 'Calculate', on: () => { dispatch({ type: 'wwb/tab', tab: 'coord' }); dispatch({ type: 'wwb/calc' }); }, disabled: !w.wwb.wsKeys.length },
      { label: 'Identify selected device', on: () => sel && dispatch({ type: 'wwb/identify', id: sel.split(':')[0] }), disabled: !sel },
      '-',
      ...(['Standard', 'Robust', 'More channels'] as const).map((v) => ({ label: `Compatibility: ${v}`, on: () => dispatch({ type: 'wwb/compat', v }), check: w.wwb.compat === v })),
    ],
    Help: [
      { label: 'Wireless Workbench help (shure.com)', on: () => window.open('https://www.shure.com/en-US/docs/quickstart/wireless-workbench-7', '_blank', 'noopener') },
      { label: 'Simulación de entrenamiento · no es el software real', disabled: true },
    ],
  };
  return (
    <div className="w7-menubar" onMouseLeave={() => setOpen(null)}>
      {Object.entries(menus).map(([name, items]) => (
        <div key={name} className="w7-mi">
          <button className={open === name ? 'act' : ''} onClick={() => setOpen(open === name ? null : name)} onMouseEnter={() => open && setOpen(name)}>{name}</button>
          {open === name && (
            <div className="w7-drop">
              {items.map((it, i) =>
                it === '-' ? (
                  <hr key={i} />
                ) : (
                  <button key={it.label} disabled={it.disabled} onClick={() => { it.on?.(); setOpen(null); }}>
                    <span className="w7-chkm">{it.check ? '✓' : ''}</span>
                    {it.label}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** transmisor / bodypack enlazado a un canal (para las "portable rows") */
function portableOf(w: World, r: Row): string | null {
  if (r.type === 'Microphone') {
    const d = w.d.rx[r.key];
    const t = d?.tx ? find(w, 'utx', d.tx) : null;
    return t ? `${t.kind}${t.kind === 'ULXD2' ? ' · ' + t.capsule : ''} · ${t.battKind} ${Math.round(t.battery * 100)}% · ${({ Lo: 1, Nm: 10, Hi: 20 } as const)[t.rfPower]} mW` : null;
  }
  const p = w.p10r.find((x) => x.power && Math.abs(x.freq - r.freq) < 0.001);
  return p ? `P10R+ · ${p.label} · ${p.battKind} ${Math.round(p.battery * 100)}%` : null;
}

/* ================================== INVENTORY ================================== */
function Inventory() {
  const { w, dispatch } = useSim();
  const [q, setQ] = useState('');
  const [groupBy, setGroupBy] = useState<'Type' | 'Model' | 'Device ID' | 'None'>('Type');
  const [portables, setPortables] = useState(true);
  const all = rows(w);
  const list = all.filter((r) => !q || `${r.model} ${r.name} ${r.dev} ${fmtF(r.freq)}`.toLowerCase().includes(q.toLowerCase()));
  const sel = all.find((r) => r.key === w.wwb.selected) ?? null;
  const gkey = (r: Row) => (groupBy === 'Type' ? r.type : groupBy === 'Model' ? r.model : groupBy === 'Device ID' ? r.dev : 'All');
  const groups = groupBy === 'Type' ? ['Microphone', 'In Ear Monitor'] : [...new Set(all.map(gkey))];
  return (
    <div className="w7-inv">
      <div className="w7-main">
        <div className="w7-bar">
          <span>Group by</span>
          <select className="w7-select" value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}>
            {['Type', 'Model', 'Device ID', 'None'].map((g) => <option key={g}>{g}</option>)}
          </select>
          <label><input type="checkbox" checked={portables} onChange={() => setPortables(!portables)} /> Show portable rows</label>
          <button className="w7-btn" disabled={!sel?.online} onClick={() => sel && dispatch({ type: 'wwb/identify', id: sel.dev })}>Identify</button>
          <span className="spacer" />
          <input className="w7-search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <table className="w7-table">
          <thead>
            <tr>
              <th style={{ width: 54 }} />
              <th>Model</th><th>Channel name</th><th>Device ID</th><th>Band</th><th>Group &amp; Channel</th><th>Frequency</th><th>RF zone</th><th>Tags</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const gr = list.filter((r) => gkey(r) === g);
              return [
                groupBy !== 'None' && <tr key={g} className="w7-group"><td colSpan={9}>{g} ({gr.length})</td></tr>,
                ...gr.flatMap((r) => [
                  <tr
                    key={r.key}
                    className={`${r.online ? 'on' : 'off'} ${w.wwb.selected === r.key ? 'sel' : ''}`}
                    onClick={() => dispatch({ type: 'wwb/select', key: r.key })}
                  >
                    <td className="w7-icons"><i className="w7-devico" />{r.type === 'Microphone' && <i className={`w7-shield ${r.enc ? 'enc' : ''}`} />}</td>
                    <td>{r.model}</td>
                    <td><NameCell value={r.name} disabled={!r.online} onCommit={(v) => dispatch({ type: 'wwb/remote', key: r.key, field: 'name', value: v })} /></td>
                    <td>[{find(w, r.dev.startsWith('RX') ? 'rx' : 'iem', r.dev)?.label.replace(' ', '')}]</td>
                    <td>{r.band}</td>
                    <td>G:{fmtG(r.g)} Ch:{fmtG(r.c)}</td>
                    <td>{fmtF(r.freq)} MHz</td>
                    <td>Default</td>
                    <td>{w.wwb.locks[r.key] !== undefined ? '🔒' : ''}</td>
                  </tr>,
                  portables && portableOf(w, r) && (
                    <tr key={r.key + 'p'} className="w7-port">
                      <td />
                      <td colSpan={8}>↳ {portableOf(w, r)}</td>
                    </tr>
                  ),
                ]),
              ];
            })}
            {groupBy === 'Type' && ['Spectrum Manager', 'Charger', 'Antenna distributor', 'Other equipment'].map((g) => (
              <tr key={g} className="w7-group"><td colSpan={9}>{g} (0)</td></tr>
            ))}
          </tbody>
        </table>
        {!all.some((r) => r.online) && <p className="w7-empty">No hay equipos en línea. Revisá la red (laptop → switch → equipos) y que estén encendidos.</p>}
      </div>
      <Properties row={sel} />
    </div>
  );
}

function Section({ title, count, children, open = true }: { title: string; count?: number; children?: React.ReactNode; open?: boolean }) {
  const [o, setO] = useState(open);
  return (
    <div className="w7-sec">
      <div className="w7-sec-h" onClick={() => setO(!o)}>
        <span>{children ? (o ? '▾' : '▸') : '▸'} {title}</span>
        {count !== undefined && <span>({count})</span>}
      </div>
      {o && children && <div className="w7-sec-b">{children}</div>}
    </div>
  );
}

/** campo editable: aplica al presionar Enter o al salir (como la edición en tiempo real de WWB) */
function Field({ value, onCommit, disabled, width = 120 }: { value: string; onCommit: (v: string) => void; disabled?: boolean; width?: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      className="w7-input"
      style={{ width }}
      value={v}
      disabled={disabled}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

function Properties({ row }: { row: Row | null }) {
  const { w, dispatch } = useSim();
  if (!row)
    return (
      <aside className="w7-side">
        <div className="w7-side-h">Item properties</div>
        <p className="w7-hint">Seleccioná un canal del inventario para ver y cambiar sus propiedades.</p>
      </aside>
    );
  const remote = (field: 'gain' | 'mute' | 'rfOn' | 'name' | 'freq' | 'rfPower', value: number | string) => dispatch({ type: 'wwb/remote', key: row.key, field, value });
  const off = !row.online;
  const rx = row.dev.startsWith('RX') ? find(w, 'rx', row.dev)! : null;
  const iem = !rx ? find(w, 'iem', row.dev)! : null;
  const chR = rx?.ch[row.ch];
  const chI = iem?.ch[row.ch];
  const d = rx ? w.d.rx[row.key] : null;
  const tx = d?.tx ? find(w, 'utx', d.tx) : null;
  return (
    <aside className="w7-side">
      <div className="w7-side-h">Item properties</div>
      {off && <div className="w7-offline">Dispositivo fuera de línea: los cambios no se pueden aplicar.</div>}
      <Section title="Presets" count={0} />
      <Section title="Device properties" count={1}>
        <div className="w7-kv"><span>Device ID</span><span>[{(rx ?? iem)!.label.replace(' ', '')}]</span></div>
        <div className="w7-kv"><span>Model</span><b>{row.model}</b></div>
        <div className="w7-kv"><span>IP address</span><span>{rx ? rx.util.ip : `192.168.1.${110 + Number(row.dev.slice(3))}`}</span></div>
        <div className="w7-kv"><span>Band</span><span>{row.band}</span></div>
        {rx && <div className="w7-kv"><span>Encryption</span><span>{rx.util.encryption ? 'AES-256' : 'Off'}</span></div>}
        {rx && <div className="w7-kv"><span>Antenna bias</span><span>{rx.util.bias ? 'On' : 'Off'}</span></div>}
        <div className="w7-kv"><span>Front panel</span><button className="w7-btn" disabled={off} onClick={() => dispatch({ type: 'wwb/identify', id: row.dev })}>Identify</button></div>
      </Section>
      <Section title="Channel properties" count={1}>
        <div className="w7-kv"><span>Channel name</span><Field value={row.name} disabled={off} onCommit={(v) => remote('name', v)} /></div>
        <div className="w7-kv">
          <span>Frequency (MHz)</span>
          <Field
            value={fmtF(row.freq)}
            disabled={off}
            onCommit={(v) => {
              const f = Math.round(Number(v) / 0.025) * 0.025;
              const [lo, hi] = rx ? [470, 616] : [470, 542];
              if (f >= lo && f <= hi) remote('freq', +f.toFixed(3));
            }}
          />
        </div>
        <div className="w7-kv"><span>Group &amp; Channel</span><span>G:{fmtG(row.g)} Ch:{fmtG(row.c)}</span></div>
        <div className="w7-kv"><span>TV channel</span><span>{tvChannel(row.freq) || '--'}</span></div>
        {chR && (
          <>
            <div className="w7-kv">
              <span>Audio gain</span>
              <span className="w7-spin">
                <button disabled={off} onClick={() => remote('gain', chR.gain - 1)}>▼</button>
                <b>{chR.gain > 0 ? '+' : ''}{chR.gain} dB</b>
                <button disabled={off} onClick={() => remote('gain', chR.gain + 1)}>▲</button>
              </span>
            </div>
            <div className="w7-kv"><span>Audio mute</span><button className={`w7-btn ${chR.mute ? 'red' : ''}`} disabled={off} onClick={() => remote('mute', chR.mute ? 0 : 1)}>{chR.mute ? 'Muted' : 'Mute'}</button></div>
          </>
        )}
        {chI && (
          <>
            <div className="w7-kv"><span>RF</span><button className={`w7-btn ${chI.rfOn ? 'lime' : ''}`} disabled={off} onClick={() => remote('rfOn', chI.rfOn ? 0 : 1)}>{chI.rfOn ? 'RF On' : 'RF Muted'}</button></div>
            <div className="w7-kv">
              <span>RF power</span>
              <span className="w7-seg">
                {[10, 50, 100].map((p) => <button key={p} disabled={off} className={chI.rfPower === p ? 'act' : ''} onClick={() => remote('rfPower', p)}>{p} mW</button>)}
              </span>
            </div>
            <div className="w7-kv"><span>Mode / Input</span><span>{chI.mode} · {chI.input}</span></div>
          </>
        )}
      </Section>
      {rx && (
        <Section title="Transmitter" count={tx ? 1 : 0}>
          {tx ? (
            <>
              <div className="w7-kv"><span>Model</span><span>{tx.kind}{tx.kind === 'ULXD2' ? ` / ${tx.capsule}` : ''}</span></div>
              <div className="w7-kv"><span>RF power</span><span>{({ Lo: '1', Nm: '10', Hi: '20' } as const)[tx.rfPower]} mW</span></div>
              <div className="w7-kv"><span>Battery</span><span>{tx.battKind} · {Math.round(tx.battery * 100)}%</span></div>
              <div className="w7-kv"><span>Locks</span><span>{tx.menuLock ? 'Menu ' : ''}{tx.powerLock ? 'Power' : ''}{!tx.menuLock && !tx.powerLock ? 'None' : ''}</span></div>
            </>
          ) : (
            <p className="w7-hint">No transmitter</p>
          )}
        </Section>
      )}
      <Section title="Tags and color" open={false} />
      <Section title="Coordination" open={false} />
      <Section title="Interference detection" open={false} />
      <Section title="IR presets" open={false} />
    </aside>
  );
}

/* ============================ FREQUENCY COORDINATION ============================ */
const PW = 1000;
const PH = 300;
const Y_TOP = -20;
const Y_BOT = -120;

interface AResult { key: string; ok: boolean; why: string; detail?: string }

/** Analyze: revisa cada frecuencia del workspace contra todo lo que WWB sabe (TV, scan, separación, IMD, banda) */
function analyze(w: World, list: { key: string; freq: number; name: string }[], thr: number): AResult[] {
  const excl = Object.entries(w.wwb.excludeTv).filter(([, v]) => v).map(([k]) => Number(k));
  const scan = w.wwb.useScan ? w.wwb.scan?.data : null;
  const sp = COMPAT[w.wwb.compat];
  const nm = (k: string) => list.find((x) => x.key === k)?.name || k;
  return list.map((x) => {
    const iemX = x.key.startsWith('IEM');
    const band = iemX ? PSM_G10 : ULXD_G57;
    if (x.freq < band.min || x.freq > band.max) return { key: x.key, ok: false, why: 'Fuera de banda', detail: `${band.name}: ${fmtF(band.min)}–${fmtF(band.max)} MHz` };
    const tv = tvChannel(x.freq);
    if (excl.includes(tv)) return { key: x.key, ok: false, why: `Canal de TV ${tv}`, detail: 'Está dentro de un canal de TV excluido' };
    if (scan) {
      const i = Math.round((x.freq - SCAN_MIN) / SCAN_STEP);
      const lvl = Math.max(...[-1, 0, 1].map((d) => scan[i + d] ?? -120));
      if (lvl > thr) return { key: x.key, ok: false, why: 'Scan ocupado', detail: `El scan mide ${lvl.toFixed(0)} dBm (umbral ${thr} dBm)` };
    }
    const other = list.find((o) => o.key !== x.key && Math.abs(o.freq - x.freq) < (o.key.startsWith('IEM') !== iemX ? sp.mi : iemX ? sp.ii : sp.mm));
    if (other) return { key: x.key, ok: false, why: `Muy cerca de ${other.name}`, detail: `${(Math.abs(other.freq - x.freq) * 1000).toFixed(0)} kHz de separación (mínimo ${(other.key.startsWith('IEM') !== iemX ? sp.mi : iemX ? sp.ii : sp.mm) * 1000} kHz)` };
    for (const a of list)
      for (const b of list) {
        if (a.key === b.key || a.key === x.key || b.key === x.key) continue;
        if (Math.abs(2 * a.freq - b.freq - x.freq) < 0.05) return { key: x.key, ok: false, why: 'Intermodulación (IMD)', detail: `2 × ${nm(a.key)} − ${nm(b.key)} = ${fmtF(2 * a.freq - b.freq)} MHz cae encima` };
      }
    return { key: x.key, ok: true, why: 'Compatible' };
  });
}

/** firma de las frecuencias + condiciones: si cambia algo, el análisis queda viejo */
const sigOf = (w: World, ws: { key: string; freq: number }[], thr: number) =>
  [ws.map((x) => x.key + '@' + x.freq).join(), thr, w.wwb.compat, w.wwb.useScan, w.wwb.scan?.at ?? 0, Object.keys(w.wwb.excludeTv).filter((k) => w.wwb.excludeTv[+k]).join()].join('|');

function Coord() {
  const { w, dispatch } = useSim();
  const [thr, setThr] = useState(-85);
  const [peak, setPeak] = useState(-60);
  const [rtab, setRtab] = useState<'add' | 'spectrum' | 'compat'>('add');
  const [show, setShow] = useState({ tv: true, imd: false, markers: true });
  const [deployOpen, setDeployOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [selOpen, setSelOpen] = useState(false);
  const all = rows(w);
  const sources = w.rx.filter((r) => w.d.online[r.id]);
  const plan = w.wwb.plan;
  const ws = all
    .filter((r) => w.wwb.wsKeys.includes(r.key))
    .map((r) => {
      const pf = plan?.find((p) => p.key === r.key)?.freq;
      return { ...r, freq: pf ?? r.freq, cur: r.freq, isNew: pf !== undefined && Math.abs(pf - r.freq) > 0.001, locked: w.wwb.locks[r.key] !== undefined };
    });
  const sig = sigOf(w, ws, thr);
  const fresh = w.wwb.analyzed === sig;
  const stale = !!w.wwb.analyzed && !fresh && ws.length > 0;
  const results = useMemo(
    () => (fresh ? analyze(w, ws, thr) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fresh, sig],
  );
  const bad = results.filter((r) => !r.ok);
  const runAnalyze = () => {
    dispatch({ type: 'wwb/analyze', sig });
    setShow((s) => ({ ...s, imd: true }));
  };
  const sc = w.wwb.scanning;
  const targets = picked.filter((k) => w.wwb.wsKeys.includes(k));
  const act = targets.length ? targets : w.wwb.wsKeys;
  const togglePick = (k: string) => setPicked(picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]);

  const x = (f: number) => ((f - SCAN_MIN) / (SCAN_MAX - SCAN_MIN)) * PW;
  const y = (d: number) => ((Y_TOP - Math.max(Y_BOT, Math.min(Y_TOP, d))) / (Y_TOP - Y_BOT)) * PH;
  const scan = sc ? sc.peak : w.wwb.scan?.data;
  const tvChs = Array.from({ length: 24 }, (_, i) => 14 + i);
  const markers = ws.length ? ws : all.filter((r) => r.online);
  const imdP = show.imd ? imd3(markers.map((m) => m.freq)) : [];

  return (
    <div className="w7-coord">
      {/* -------- scan sidebar -------- */}
      <aside className="w7-scan">
        <div className="w7-ph">Scan sources</div>
        <div className="w7-list">
          {sources.length ? (
            sources.map((r) => (
              <div key={r.id} className="w7-src">
                <label><input type="checkbox" defaultChecked /> [{r.label}]</label>
                <small>ULXD4Q · G57: 470.000–616.000 MHz</small>
              </div>
            ))
          ) : (
            <p className="w7-hint">No hay receptores en línea para escanear.</p>
          )}
        </div>
        {sc ? (
          <div className="w7-scanning">
            <div>Escaneando con [{sc.from}] · pasada {sc.pass}/{SCAN_PASSES}</div>
            <div className="w7-prog"><i style={{ width: `${(((sc.pass - 1) * 1460 + sc.pos) / (SCAN_PASSES * 1460)) * 100}%` }} /></div>
            <button className="w7-btn" onClick={() => dispatch({ type: 'wwb/scanStop' })}>Stop</button>
          </div>
        ) : (
          <button className="w7-btn" disabled={!sources.length} onClick={() => dispatch({ type: 'wwb/scan' })}>Scan with {Math.min(1, sources.length)} source</button>
        )}
        <div className="w7-ph">Situación de práctica</div>
        <select className="w7-select full" value={w.wwb.scenario ?? ''} disabled={!!sc} onChange={(e) => e.target.value && dispatch({ type: 'wwb/scenario', id: e.target.value as 'normal' })}>
          <option value="">Según el escenario actual</option>
          {SCAN_SCENARIOS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        {w.wwb.scenario && <p className="w7-hint">{SCAN_SCENARIOS.find((x) => x.id === w.wwb.scenario)?.desc}</p>}
        <div className="w7-ph">Scan data</div>
        <div className="w7-list">
          {w.wwb.scan ? (
            <div className="w7-src">
              <label><input type="checkbox" checked={w.wwb.useScan} onChange={() => dispatch({ type: 'wwb/useScan' })} /> <i className="w7-sw" /> New scan 1</label>
              <small>[{w.wwb.scan.from}] · {fmtF(SCAN_MIN)}–{fmtF(SCAN_MAX)} MHz</small>
            </div>
          ) : (
            <p className="w7-hint">Sin datos de scan. Recomendado: apagar (o RF mute) los transmisores propios antes de escanear.</p>
          )}
        </div>
      </aside>

      {/* -------- plot -------- */}
      <div className="w7-plotwrap">
        <svg className="w7-plot" viewBox={`-44 -26 ${PW + 52} ${PH + 52}`}>
          <rect x={0} y={0} width={PW} height={PH} fill="#0b0b0e" stroke="#444" />
          {[-20, -40, -60, -80, -100, -120].map((d) => (
            <g key={d}>
              <line x1={0} x2={PW} y1={y(d)} y2={y(d)} stroke="#ffffff12" />
              <text x={-6} y={y(d) + 4} className="w7-ax" textAnchor="end">{d}</text>
            </g>
          ))}
          <text x={-36} y={PH / 2} className="w7-ax" transform={`rotate(-90 -36 ${PH / 2})`} textAnchor="middle">Amplitude [dBm]</text>
          {show.tv &&
            tvChs.map((ch) => {
              const { lo, hi } = tvRange(ch);
              return w.wwb.excludeTv[ch] ? <rect key={ch} x={x(lo)} y={0} width={x(hi) - x(lo)} height={PH} fill="#ff2a2a33" /> : null;
            })}
          {sc && (
            <>
              <path
                d={`M0,${PH} ` + sc.live.map((v, i) => `L${x(SCAN_MIN + i * SCAN_STEP).toFixed(1)},${y(v).toFixed(1)}`).join(' ') + ` L${PW},${PH} Z`}
                fill="none"
                stroke="#ffd43b88"
                strokeWidth={0.6}
              />
              <line x1={x(SCAN_MIN + sc.pos * SCAN_STEP)} x2={x(SCAN_MIN + sc.pos * SCAN_STEP)} y1={0} y2={PH} stroke="#ffd43b" strokeWidth={1.5} />
            </>
          )}
          {scan && (w.wwb.useScan || sc) && (
            <path
              d={`M0,${PH} ` + scan.map((v, i) => `L${x(SCAN_MIN + i * SCAN_STEP).toFixed(1)},${y(v).toFixed(1)}`).join(' ') + ` L${PW},${PH} Z`}
              fill="#1d2a6b88"
              stroke="#8fb4ff"
              strokeWidth={0.8}
            />
          )}
          <line x1={0} x2={PW} y1={y(peak)} y2={y(peak)} stroke="#ff9f1a" strokeWidth={1.2} />
          <line x1={0} x2={PW} y1={y(thr)} y2={y(thr)} stroke="#ff2a2a" strokeWidth={1.2} />
          {imdP.map((f, i) => <line key={i} x1={x(f)} x2={x(f)} y1={PH - 18} y2={PH} stroke="#c678dd" strokeWidth={0.8} />)}
          {show.markers &&
            markers.map((m) => {
              const bad = results.find((r) => r.key === m.key && !r.ok);
              const col = bad ? '#ff4040' : m.type === 'Microphone' ? '#7CFC3A' : '#3ad1fc';
              return (
                <g key={m.key} className="w7-mark" onClick={() => setPicked([m.key])}>
                  <title>{`${m.name} · ${fmtF(m.freq)} MHz`}</title>
                  <line x1={x(m.freq)} x2={x(m.freq)} y1={6} y2={PH} stroke={col} strokeWidth={1.3} />
                  <polygon points={`${x(m.freq)},2 ${x(m.freq) + 7},6 ${x(m.freq)},10`} fill={col} />
                  {picked.includes(m.key) && <rect x={x(m.freq) - 3} y={0} width={6} height={PH} fill={col} opacity={0.25} />}
                </g>
              );
            })}
          <text x={4} y={14} className="w7-ax">{fmtF(SCAN_MIN)} MHz</text>
          <text x={PW - 4} y={14} className="w7-ax" textAnchor="end">{fmtF(SCAN_MAX)} MHz</text>
          {[480, 500, 520, 540, 560, 580, 600].map((f) => <text key={f} x={x(f)} y={PH + 13} className="w7-ax" textAnchor="middle">{f}.000 MHz</text>)}
          <text x={-6} y={PH + 26} className="w7-ax" textAnchor="end">TV</text>
          {tvChs.map((ch) => {
            const { lo, hi } = tvRange(ch);
            const ex = w.wwb.excludeTv[ch];
            return (
              <g key={ch} className="w7-tv" onClick={() => dispatch({ type: 'wwb/tv', ch })}>
                <rect x={x(lo) + 1} y={PH + 18} width={x(hi) - x(lo) - 2} height={12} fill={ex ? '#c42b2b' : '#2b2b30'} />
                <text x={(x(lo) + x(hi)) / 2} y={PH + 27.5} className="w7-tvt" textAnchor="middle">{ch}</text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* -------- plot view -------- */}
      <aside className="w7-pview">
        <div className="w7-ph">Plot view</div>
        <div className="w7-kv sm"><span>Start</span><span className="w7-box">{fmtF(SCAN_MIN)} MHz</span></div>
        <div className="w7-kv sm"><span>End</span><span className="w7-box">{fmtF(SCAN_MAX)} MHz</span></div>
        <div className="w7-kv sm"><span>Center</span><span className="w7-box">{fmtF((SCAN_MIN + SCAN_MAX) / 2)} MHz</span></div>
        <div className="w7-kv sm"><span>Span</span><span className="w7-box">{fmtF(SCAN_MAX - SCAN_MIN)} MHz</span></div>
        <div className="w7-ph">Exclusion threshold</div>
        <div className="w7-kv sm"><span>Scan peak threshold</span><input className="w7-box orange" type="number" value={peak} onChange={(e) => setPeak(Number(e.target.value))} /></div>
        <div className="w7-kv sm"><span>Exclusion threshold</span><input className="w7-box red" type="number" value={thr} onChange={(e) => setThr(Number(e.target.value))} /></div>
        <div className="w7-ph">View coordination data</div>
        <label className="w7-chk"><input type="checkbox" checked={show.tv} onChange={() => setShow({ ...show, tv: !show.tv })} /><i style={{ background: '#e03131' }} /> TV channels</label>
        <label className="w7-chk"><input type="checkbox" checked={show.markers} onChange={() => setShow({ ...show, markers: !show.markers })} /><i style={{ background: '#7CFC3A' }} /> Frequency markers</label>
        <label className="w7-chk"><input type="checkbox" checked={show.imd} onChange={() => setShow({ ...show, imd: !show.imd })} /><i style={{ background: '#c678dd' }} /> IMD products</label>
      </aside>

      {/* -------- workspace -------- */}
      <div className="w7-ws">
        <div className="w7-wsbar">
          <span className="w7-tbar">
            <button title="Desbloquear (seleccionadas o todas)" disabled={!act.length} onClick={() => dispatch({ type: 'wwb/lock', keys: act, on: false })}>🔓</button>
            <button title="Bloquear (seleccionadas o todas): Calculate no las mueve" disabled={!act.length} onClick={() => dispatch({ type: 'wwb/lock', keys: act, on: true })}>🔒</button>
            <button title="Quitar seleccionadas del workspace" disabled={!targets.length} onClick={() => { dispatch({ type: 'wwb/wsRemove', keys: targets }); setPicked([]); }}>✕</button>
            <i />
            <button title="Abrir show guardado" onClick={() => openShow(dispatch)}>📂</button>
            <button title="Guardar show" onClick={() => saveShow(w, dispatch)}>💾</button>
            <button title="Vaciar workspace" disabled={!ws.length} onClick={() => { setPicked([]); dispatch({ type: 'wwb/wsSet', keys: [] }); }}>🗑</button>
          </span>
          <span className="w7-hint">{targets.length ? `${targets.length} seleccionadas` : 'Doble clic en una frecuencia o un nombre para editarlo'}</span>
          <span className="spacer" />
          {fresh && <span className={`w7-sum ${bad.length ? 'bad' : 'ok'}`}>{bad.length ? `✖ ${bad.length} con conflicto · ${results.length - bad.length}/${results.length} compatibles` : `✔ ${results.length}/${results.length} compatibles`}</span>}
          {stale && <span className="w7-sum warn">Algo cambió: volvé a hacer Analyze</span>}
          <button className={`w7-btn ${stale ? 'pulse' : ''}`} disabled={!ws.length || !!sc} onClick={runAnalyze}>Analyze</button>
          <button className="w7-btn" disabled={!ws.length || !!sc} onClick={() => dispatch({ type: 'wwb/calc' })}>Calculate</button>
          <button className="w7-btn blue" disabled={!plan?.length || !ws.length} onClick={() => setDeployOpen(true)}>Assign and deploy</button>
        </div>
        <table className="w7-table ws">
          <thead>
            <tr>
              <th style={{ width: 22 }}><input type="checkbox" checked={!!ws.length && targets.length === ws.length} onChange={() => setPicked(targets.length === ws.length ? [] : ws.map((r) => r.key))} /></th>
              <th style={{ width: 26 }} />
              <th>Frequency (MHz)</th><th>Group &amp; Channel</th><th>Channel name</th><th>Device</th><th>Analysis results</th><th style={{ width: 24 }} />
            </tr>
          </thead>
          <tbody>
            {!ws.length && (
              <tr><td colSpan={8} className="w7-empty">El workspace está vacío. Usá <b>Add frequencies → Select frequencies from inventory…</b></td></tr>
            )}
            {(['Microphone', 'In Ear Monitor'] as const).map((t) => {
              const g = ws.filter((r) => r.type === t);
              if (!g.length) return null;
              const okN = g.filter((r) => results.find((x) => x.key === r.key)?.ok).length;
              return [
                <tr key={t} className="w7-group left">
                  <td colSpan={7}>{t === 'Microphone' ? `ULXD - G57 - ${w.wwb.compat}` : `PSM1000 - G10 - ${w.wwb.compat}`}</td>
                  <td className={results.length ? (okN === g.length ? 'w7-cnt ok' : 'w7-cnt bad') : 'w7-cnt'}>{results.length ? `${okN}/${g.length}` : g.length}</td>
                </tr>,
                ...g.map((r) => {
                  const res = results.find((x) => x.key === r.key);
                  return (
                    <tr key={r.key} className={`${r.online ? '' : 'off'} ${picked.includes(r.key) ? 'sel' : ''}`} onClick={() => togglePick(r.key)}>
                      <td><input type="checkbox" checked={picked.includes(r.key)} onChange={() => togglePick(r.key)} onClick={(e) => e.stopPropagation()} /></td>
                      <td>
                        <button className="w7-ico" title={r.locked ? 'Desbloquear' : 'Bloquear'} onClick={(e) => { e.stopPropagation(); dispatch({ type: 'wwb/lock', keys: [r.key], on: !r.locked }); }}>{r.locked ? '🔒' : '🔓'}</button>
                      </td>
                      <td className={r.isNew ? 'w7-new' : ''}>
                        <FreqCell value={r.freq} disabled={r.locked} onCommit={(f) => dispatch({ type: 'wwb/setFreq', key: r.key, freq: f })} />
                        {r.isNew && <small className="w7-was"> (era {fmtF(r.cur)})</small>}
                      </td>
                      <td>{fmtGch(...gch(r))}</td>
                      <td><NameCell value={r.name} disabled={!r.online} onCommit={(v) => dispatch({ type: 'wwb/remote', key: r.key, field: 'name', value: v })} /></td>
                      <td>[{r.dev}] {r.model}</td>
                      <td title={res?.detail}>{res ? <span className={res.ok ? 'w7-okt' : 'w7-badt'}>{res.ok ? '✔ Compatible' : `✖ ${res.why}`}</span> : ''}{res?.detail && <small className="w7-det"> · {res.detail}</small>}</td>
                      <td><button className="w7-ico" title="Quitar del workspace" onClick={(e) => { e.stopPropagation(); dispatch({ type: 'wwb/wsRemove', keys: [r.key] }); }}>✕</button></td>
                    </tr>
                  );
                }),
              ];
            })}
          </tbody>
        </table>
      </div>

      {/* -------- tabs de la derecha -------- */}
      <aside className="w7-rt">
        <div className="w7-rtabs">
          <button className={rtab === 'add' ? 'act' : ''} onClick={() => setRtab('add')}>Add frequencies</button>
          <button className={rtab === 'spectrum' ? 'act' : ''} onClick={() => setRtab('spectrum')}>Spectrum</button>
          <button className={rtab === 'compat' ? 'act' : ''} onClick={() => setRtab('compat')}>Compatibility</button>
        </div>
        {rtab === 'add' && (
          <div className="w7-rtb">
            <button className="w7-btn full" onClick={() => setSelOpen(true)}>Select frequencies from inventory…</button>
            {w.wwb.workspace && <button className="w7-btn full" onClick={() => { setPicked([]); dispatch({ type: 'wwb/wsSet', keys: [] }); }}>Clear workspace</button>}
            <div className="w7-ph c">Request additional frequencies</div>
            <div className="w7-kv sm"><span>Manufacturer</span><span className="w7-box">Shure ▾</span></div>
            <div className="w7-kv sm"><span>Model</span><span className="w7-box">Select… ▾</span></div>
            <div className="w7-kv sm"><span>Band</span><span className="w7-box">Select… ▾</span></div>
          </div>
        )}
        {rtab === 'spectrum' && (
          <div className="w7-rtb">
            <div className="w7-ph">TV channels</div>
            <p className="w7-hint">Los canales con señal fuerte en el scan se excluyen solos. Clic para excluir / incluir.</p>
            <div className="w7-tvgrid">
              {tvChs.map((ch) => (
                <button key={ch} className={w.wwb.excludeTv[ch] ? 'ex' : ''} onClick={() => dispatch({ type: 'wwb/tv', ch })}>{ch}</button>
              ))}
            </div>
          </div>
        )}
        {rtab === 'compat' && (
          <div className="w7-rtb">
            <div className="w7-ph">Compatibility profile</div>
            <div className="w7-seg col">
              {(['More channels', 'Standard', 'Robust'] as const).map((v) => (
                <button key={v} className={w.wwb.compat === v ? 'act' : ''} onClick={() => dispatch({ type: 'wwb/compat', v })}>{v}</button>
              ))}
            </div>
            <p className="w7-hint">
              Separación mínima: mic–mic {COMPAT[w.wwb.compat].mm} MHz · IEM–IEM {COMPAT[w.wwb.compat].ii} MHz · mic–IEM {COMPAT[w.wwb.compat].mi} MHz. Siempre evita productos de intermodulación de 3er orden (2A−B).
              <br />Robust = más margen, menos canales posibles. More channels = entran más canales con menos margen.
            </p>
          </div>
        )}
      </aside>

      {deployOpen && plan && <DeployDialog onClose={() => setDeployOpen(false)} />}
      {selOpen && <SelectDialog onClose={() => setSelOpen(false)} />}
      {w.wwb.options && <OptionsDialog />}
    </div>
  );
}

/** diálogo "Select frequencies from inventory" */
function SelectDialog({ onClose }: { onClose: () => void }) {
  const { w, dispatch } = useSim();
  const all = rows(w);
  const [chk, setChk] = useState<string[]>(() => (w.wwb.wsKeys.length ? w.wwb.wsKeys : all.map((r) => r.key)));
  const tog = (k: string) => setChk(chk.includes(k) ? chk.filter((x) => x !== k) : [...chk, k]);
  return (
    <div className="w7-modal" onClick={onClose}>
      <div className="w7-dlg" onClick={(e) => e.stopPropagation()}>
        <div className="w7-dlg-h">Select frequencies from inventory <button onClick={onClose}>✕</button></div>
        <table className="w7-table">
          <thead>
            <tr><th><input type="checkbox" checked={chk.length === all.length} onChange={() => setChk(chk.length === all.length ? [] : all.map((r) => r.key))} /></th><th>Model</th><th>Device ID</th><th>Channel name</th><th>Band</th><th>Frequency</th></tr>
          </thead>
          <tbody>
            {all.map((r) => (
              <tr key={r.key} className={chk.includes(r.key) ? 'on' : 'off'} onClick={() => tog(r.key)}>
                <td><input type="checkbox" checked={chk.includes(r.key)} onChange={() => tog(r.key)} onClick={(e) => e.stopPropagation()} /></td>
                <td>{r.model}</td>
                <td>[{r.dev}]</td>
                <td>{r.name}</td>
                <td>{r.band}</td>
                <td>{fmtF(r.freq)} MHz</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="w7-dlg-f">
          <button className="w7-btn" onClick={onClose}>Cancel</button>
          <button className="w7-btn blue" onClick={() => { dispatch({ type: 'wwb/wsSet', keys: chk }); onClose(); }}>Add {chk.length} frequencies</button>
        </div>
      </div>
    </div>
  );
}

const gch = (r: { key: string; freq: number }) => {
  const g = gchOf(r.key.startsWith('IEM') ? PSM_G10 : ULXD_G57, r.freq);
  return [g.group, g.channel] as [number, number];
};

/** celda de frecuencia editable con doble clic */
function FreqCell({ value, onCommit, disabled }: { value: number; onCommit: (f: number) => void; disabled?: boolean }) {
  const [ed, setEd] = useState<string | null>(null);
  if (ed === null)
    return (
      <span className="w7-fcell" title={disabled ? 'Bloqueada' : 'Doble clic para editar'} onDoubleClick={(e) => { e.stopPropagation(); if (!disabled) setEd(fmtF(value)); }}>
        {fmtF(value)}
      </span>
    );
  const done = () => {
    const f = Number(ed.replace(',', '.'));
    if (Number.isFinite(f) && f > 0) onCommit(f);
    setEd(null);
  };
  return (
    <input
      autoFocus
      className="w7-input w7-fin"
      value={ed}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setEd(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setEd(null); }}
    />
  );
}

/** nombre de canal editable con doble clic (máx. 8 caracteres, como en el equipo) */
function NameCell({ value, onCommit, disabled }: { value: string; onCommit: (v: string) => void; disabled?: boolean }) {
  const [ed, setEd] = useState<string | null>(null);
  if (ed === null)
    return (
      <span className="w7-fcell" title={disabled ? 'Equipo fuera de línea' : 'Doble clic para cambiar el nombre'} onDoubleClick={(e) => { e.stopPropagation(); if (!disabled) setEd(value); }}>
        {value || '—'} {!disabled && <i className="w7-pen">✎</i>}
      </span>
    );
  const done = () => {
    const v = ed.trim().toUpperCase().slice(0, 8);
    if (v && v !== value) onCommit(v);
    setEd(null);
  };
  return (
    <input
      autoFocus
      maxLength={8}
      className="w7-input w7-fin"
      value={ed}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setEd(e.target.value.toUpperCase())}
      onBlur={done}
      onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setEd(null); }}
    />
  );
}

/** resultado de Calculate: 2–3 planes para comparar y elegir */
function OptionsDialog() {
  const { w, dispatch } = useSim();
  const opts = w.wwb.options!;
  const all = rows(w);
  const [view, setView] = useState(Math.max(0, opts.findIndex((o) => o.recommended)));
  const o = opts[view];
  const close = () => dispatch({ type: 'wwb/pick', index: null });
  return (
    <div className="w7-modal" onClick={close}>
      <div className="w7-dlg wide" onClick={(e) => e.stopPropagation()}>
        <div className="w7-dlg-h">Calculate · elegí una opción <button onClick={close}>✕</button></div>
        <div className="w7-opts">
          {opts.map((x, i) => (
            <button key={x.name} className={`w7-opt ${i === view ? 'act' : ''}`} onClick={() => setView(i)}>
              <b>{x.name}{x.recommended && <span className="w7-rec">Recomendada</span>}</b>
              <small>{x.desc}</small>
              <span className={x.placed < x.total ? 'w7-badt' : 'w7-okt'}>{x.placed}/{x.total} canales</span>
              <span>Separación mínima: {(x.minSep * 1000).toFixed(0)} kHz</span>
              <span>Margen a IMD: {(x.imdMargin * 1000).toFixed(0)} kHz</span>
              {x.worstScan !== null && <span>Peor nivel del scan: {x.worstScan.toFixed(0)} dBm</span>}
            </button>
          ))}
        </div>
        <svg className="w7-optplot" viewBox="0 0 1000 40">
          <rect x={0} y={0} width={1000} height={40} fill="#0b0b0e" />
          {o.plan.map((p) => {
            const X = ((p.freq - SCAN_MIN) / (SCAN_MAX - SCAN_MIN)) * 1000;
            return <line key={p.key} x1={X} x2={X} y1={4} y2={36} stroke={p.key.startsWith('IEM') ? '#3ad1fc' : '#7CFC3A'} strokeWidth={2} />;
          })}
          {[480, 500, 520, 540, 560, 580, 600].map((f) => <text key={f} x={((f - SCAN_MIN) / (SCAN_MAX - SCAN_MIN)) * 1000} y={38} className="w7-ax" textAnchor="middle">{f}</text>)}
        </svg>
        <table className="w7-table">
          <thead><tr><th>Channel name</th><th>Device</th><th>Actual</th><th>Nueva</th></tr></thead>
          <tbody>
            {o.plan.map((p) => {
              const r = all.find((x) => x.key === p.key)!;
              return (
                <tr key={p.key}>
                  <td>{r.name}</td>
                  <td>[{r.dev}] {r.model}</td>
                  <td>{fmtF(r.freq)}</td>
                  <td className={Math.abs(r.freq - p.freq) > 0.001 ? 'w7-new' : ''}>{fmtF(p.freq)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="w7-hint">Más separación y más margen a la intermodulación = más seguro. Si una opción no ubica todos los canales, elegí otra o cambiá el perfil de compatibilidad.</p>
        <div className="w7-dlg-f">
          <button className="w7-btn" onClick={close}>Cancel</button>
          <button className="w7-btn blue" onClick={() => dispatch({ type: 'wwb/pick', index: view })}>Usar {o.name.split(' · ')[0]}</button>
        </div>
      </div>
    </div>
  );
}

function DeployDialog({ onClose }: { onClose: () => void }) {
  const { w, dispatch } = useSim();
  const plan = w.wwb.plan!;
  const all = rows(w);
  const [chk, setChk] = useState<string[]>(() => plan.filter((p) => all.find((r) => r.key === p.key)?.online).map((p) => p.key));
  return (
    <div className="w7-modal" onClick={onClose}>
      <div className="w7-dlg" onClick={(e) => e.stopPropagation()}>
        <div className="w7-dlg-h">Assign and deploy <button onClick={onClose}>✕</button></div>
        <table className="w7-table">
          <thead><tr><th /><th>Device</th><th>Channel name</th><th>Current</th><th>New</th><th>Status</th></tr></thead>
          <tbody>
            {plan.map((p) => {
              const r = all.find((x) => x.key === p.key)!;
              return (
                <tr key={p.key} className={r.online ? '' : 'off'}>
                  <td><input type="checkbox" checked={chk.includes(p.key)} disabled={!r.online} onChange={() => setChk(chk.includes(p.key) ? chk.filter((k) => k !== p.key) : [...chk, p.key])} /></td>
                  <td>[{r.dev}] {r.model}</td>
                  <td>{r.name}</td>
                  <td>{fmtF(r.freq)}</td>
                  <td className="w7-new">{fmtF(p.freq)}</td>
                  <td>{!r.online ? 'Offline' : Math.abs(r.freq - p.freq) < 0.001 ? 'No change' : 'Ready'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="w7-hint">Después del deploy, los transmisores y bodypacks siguen en la frecuencia vieja: hay que hacer IR SYNC de cada uno.</p>
        <div className="w7-dlg-f">
          <button className="w7-btn" onClick={onClose}>Cancel</button>
          <button className="w7-btn blue" disabled={!chk.length} onClick={() => { dispatch({ type: 'wwb/deploy', keys: chk }); onClose(); }}>Deploy ({chk.length})</button>
        </div>
      </div>
    </div>
  );
}

/* =================================== MONITOR =================================== */
interface Hist { rf: number[]; au: number[] }

function Monitor() {
  const { w, dispatch } = useSim();
  const online = rows(w).filter((r) => r.online);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const hist = useRef<Record<string, Hist>>({});
  // historia para los Mini-Timelines (≈ 30 s)
  for (const r of online) {
    const h = (hist.current[r.key] ??= { rf: [], au: [] });
    let rf = -120;
    let au = -60;
    if (r.type === 'Microphone') {
      const d = w.d.rx[r.key];
      rf = d ? Math.max(d.rfA, d.rfB) : -120;
      au = d ? d.audio : -60;
    } else {
      const d = w.d.iemTx[r.key];
      rf = d?.radiating ? -40 : -120;
      au = d ? d.inLevel : -60;
    }
    if (h.rf.length === 0 || w.now % 500 < 100) {
      h.rf.push(rf);
      h.au.push(au);
      if (h.rf.length > 60) { h.rf.shift(); h.au.shift(); }
    }
  }
  return (
    <div className="w7-mon">
      <div className="w7-strips">
        {online.filter((r) => !hidden[r.key]).map((r) => <Strip key={r.key} r={r} h={hist.current[r.key]} />)}
        {!online.length && <p className="w7-empty">No hay canales en línea.</p>}
      </div>
      <aside className="w7-side">
        <div className="w7-side-h">Devices</div>
        <Section title="Monitor groups" count={0} />
        <Section title="Channels" count={online.length}>
          <table className="w7-table mini">
            <thead><tr><th>Strip</th><th>Channel name</th><th>Device ID</th></tr></thead>
            <tbody>
              {online.map((r) => (
                <tr key={r.key} className={!hidden[r.key] ? 'sel' : ''}>
                  <td><input type="checkbox" checked={!hidden[r.key]} onChange={() => setHidden({ ...hidden, [r.key]: !hidden[r.key] })} /></td>
                  <td>{r.name}</td>
                  <td>[{r.dev}]</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title="Chargers" count={0} />
        <Section title="Spectrum Managers" count={0} />
        <button className="w7-btn full" onClick={() => dispatch({ type: 'wwb/tab', tab: 'coord' })}>Ir a Frequency coordination</button>
      </aside>
    </div>
  );
}

function Spark({ data, lo, hi, color, fill }: { data: number[]; lo: number; hi: number; color: string; fill?: boolean }) {
  const W = 150;
  const H = 34;
  const pts = data.map((v, i) => `${(i / 59) * W},${H - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * H}`);
  return (
    <svg className="w7-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {fill && pts.length > 1 && <polygon points={`0,${H} ${pts.join(' ')} ${((data.length - 1) / 59) * W},${H}`} fill={color} opacity={0.5} />}
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={1.2} />
    </svg>
  );
}

function Strip({ r, h }: { r: Row; h: Hist }) {
  const { w, dispatch } = useSim();
  const remote = (field: 'gain' | 'mute' | 'rfOn', value: number) => dispatch({ type: 'wwb/remote', key: r.key, field, value });
  if (r.type === 'Microphone') {
    const d = w.d.rx[r.key];
    const rx = find(w, 'rx', r.dev)!;
    const ch = rx.ch[r.ch];
    const tx = d?.tx ? find(w, 'utx', d.tx) : null;
    const top = d ? Math.max(d.rfA, d.rfB) : -120;
    const aud = d ? Math.max(d.audio, d.peak) : -100;
    const alert = !!d?.problems.length;
    return (
      <div className={`w7-strip ${alert ? 'alert' : ''}`}>
        <div className="w7-tl">
          <div className="w7-tlh">{ch.name} <span>{fmtF(ch.freq)} MHz</span></div>
          <div className="w7-tlr"><small>RF</small><Spark data={h.rf} lo={-100} hi={-30} color={d?.interfered ? '#ff4040' : '#4da3ff'} fill /></div>
          <div className="w7-tlr"><small>Audio</small><Spark data={h.au} lo={-60} hi={0} color="#3fdc6a" fill /></div>
          {alert && <div className="w7-alert">⚠ {d.problems[0]}</div>}
        </div>
        <div className="w7-cs">
          <div className="w7-csh"><i className={`w7-shield ${rx.util.encryption ? 'enc' : ''}`} />{ch.name}</div>
          <div className="w7-csf"><span>{fmtF(ch.freq)}</span><span>TV {tvChannel(ch.freq) || '--'}</span></div>
          <div className="w7-meters">
            <div className="w7-rfm">
              <div className="w7-mh">RF</div>
              <div className="w7-ab"><span>A</span><span>B</span></div>
              <div className="w7-ab"><i className={`w7-l ${d?.ledA}`} /><i className={`w7-l ${d?.ledB}`} /></div>
              {['OL', '-70', '-75', '-80', '-85', '-90'].map((l, k) => (
                <div key={l} className="w7-lr"><i className={`w7-l ${k === 0 ? (d?.overload ? 'red' : '') : top >= [0, -70, -75, -80, -85, -90][k] ? 'amber' : ''}`} /><span>{l}</span></div>
              ))}
            </div>
            <div className="w7-aum">
              <div className="w7-mh">Audio</div>
              {[-0.2, -6, -12, -20, -30, -40, -50].map((l, k) => (
                <div key={l} className="w7-lr c"><i className={`w7-l ${aud >= l ? (k === 0 ? 'red' : k < 3 ? 'yellow' : 'green') : ''}`} /></div>
              ))}
            </div>
          </div>
          <div className="w7-cell">{tx ? `${tx.kind}${tx.kind === 'ULXD2' ? '/' + tx.capsule.replace(' ', '') : ''}` : 'No transmitter'}</div>
          <div className="w7-cell">⚡ {tx ? `${({ Lo: 1, Nm: 10, Hi: 20 } as const)[tx.rfPower]} mW` : 'No transmitter'}</div>
          <div className="w7-cell">⚷ {rx.util.encryption ? 'Encrypted' : 'Not encrypted'}</div>
          <div className="w7-cell">{tx ? <span className={tx.battery < 0.15 ? 'w7-red' : ''}>▭ {tx.battKind === 'SB900' ? `${Math.floor(tx.battery * 11)}:${String(Math.floor(((tx.battery * 11) % 1) * 60)).padStart(2, '0')}` : `${Math.round(tx.battery * 100)}%`}</span> : '▭ --'}</div>
          <button className="w7-cell hdr w7-link" onClick={() => { dispatch({ type: 'wwb/select', key: r.key }); dispatch({ type: 'wwb/tab', tab: 'inventory' }); }}>Receiver ▸</button>
          <div className="w7-ctl">
            <button className={ch.mute ? 'red' : ''} onClick={() => remote('mute', ch.mute ? 0 : 1)}>Mute</button>
            <span>{ch.gain > 0 ? '+' : ''}{ch.gain} dB</span>
            <span className="w7-arw"><button onClick={() => remote('gain', ch.gain + 1)}>▲</button><button onClick={() => remote('gain', ch.gain - 1)}>▼</button></span>
          </div>
        </div>
      </div>
    );
  }
  const t = find(w, 'iem', r.dev)!;
  const ch = t.ch[r.ch];
  const d = w.d.iemTx[r.key];
  const alert = !!d?.problems.length;
  return (
    <div className={`w7-strip iem ${alert ? 'alert' : ''}`}>
      <div className="w7-tl">
        <div className="w7-tlh">{ch.name} <span>{fmtF(ch.freq)} MHz</span></div>
        <div className="w7-tlr"><small>RF out</small><Spark data={h.rf} lo={-120} hi={-20} color="#3ad1fc" /></div>
        <div className="w7-tlr"><small>Audio in</small><Spark data={h.au} lo={-60} hi={0} color="#3fdc6a" fill /></div>
        {alert && <div className="w7-alert">⚠ {d.problems[0]}</div>}
      </div>
      <div className="w7-cs">
        <div className="w7-csh iem">{ch.name}</div>
        <div className="w7-csf"><span>{fmtF(ch.freq)}</span><span>TV {tvChannel(ch.freq) || '--'}</span></div>
        <div className="w7-meters">
          <div className="w7-aum wide">
            <div className="w7-mh">Audio L / R</div>
            {[-1, -6, -12, -18, -24, -30, -36].map((l, k) => (
              <div key={l} className="w7-lr c">
                <i className={`w7-l ${d && d.inLevel >= l ? (k === 0 ? 'red' : k < 2 ? 'yellow' : 'green') : ''}`} />
                <i className={`w7-l ${d && d.inLevel >= l ? (k === 0 ? 'red' : k < 2 ? 'yellow' : 'green') : ''}`} />
              </div>
            ))}
          </div>
        </div>
        <div className="w7-cell">P10T · {ch.mode}</div>
        <div className="w7-cell">⚡ {ch.rfPower} mW</div>
        <div className="w7-cell">Input {ch.input}</div>
        <div className="w7-cell hdr">Transmitter ▸</div>
        <div className="w7-ctl">
          <button className={ch.rfOn ? 'lime' : 'red'} onClick={() => remote('rfOn', ch.rfOn ? 0 : 1)}>{ch.rfOn ? 'RF On' : 'RF Mute'}</button>
        </div>
      </div>
    </div>
  );
}
