/**
 * "Física" simplificada del sistema de RF. No pretende exactitud de laboratorio:
 * busca que causa → efecto sea correcto para enseñar (bias, cascada, combinador,
 * ganancia de antena, distancia, interferencia, intermodulación, cifrado, squelch).
 */
import { fmtF, imd3, tvChannel } from './bands';
import { peer } from './cabling';
import type { Derived, IemRxDerived, IemTxDerived, Id, LedColor, RxChDerived, UlxdTx, World } from './types';

export const NOISE_FLOOR = -105;
/** ruido de la pantalla LED: una "joroba" con ondulaciones entre ~535 y ~575 MHz (justo donde suelen ir los mics) */
export const LED_LO = 535;
export const LED_HI = 575;
export function ledWallAt(f: number): number {
  const out = f < LED_LO ? LED_LO - f : f > LED_HI ? f - LED_HI : 0;
  const ripple = 6 * Math.cos((2 * Math.PI * (f - LED_LO)) / 2.5);
  return -70 + ripple - out * 2.5;
}
export const NEIGHBOR = [486.35, 557.2, 590.725]; // otro sistema inalámbrico en la zona
const NEIGHBOR_DBM = -62;
const ULXD_DBM = { Lo: 0, Nm: 10, Hi: 13 } as const;
const CABLE_LOSS = 4; // coaxil de 25 ft aprox. a 500-600 MHz
const UA874_ELEMENT = 7; // ganancia aprox. de la antena direccional
const PA805_GAIN = 7; // dato de producto: 7 dB típico

const pl = (d: number) => 30 + 22 * Math.log10(Math.max(0.5, d));
const sumDbm = (...xs: number[]) => 10 * Math.log10(xs.reduce((a, x) => a + 10 ** (x / 10), 0) || 1e-12);

export function dist(w: World, a: Id, b: Id) {
  const p = w.pos[a];
  const q = w.pos[b];
  if (!p || !q) return 10;
  return Math.hypot(p.x - q.x, p.y - q.y);
}

/** dónde está físicamente un equipo portátil (su persona, o el rack si está en tu mano / sin asignar) */
export function locOf(w: World, dev: Id): Id {
  if (w.held === dev) return 'RACK';
  const p = w.performers.find((x) => x.mic === dev || x.iem === dev);
  return p ? p.id : 'RACK';
}

/* ---------------------------- cadena de antenas de mic ---------------------------- */
export function uaState(w: World, ua: Id): { powered: boolean; feeds: Id | null } {
  const p = peer(w, `${ua}:out`);
  if (!p) return { powered: false, feeds: null };
  const [dev, port] = p.split(':');
  const rx = w.rx.find((r) => r.id === dev);
  if (!rx || !port.startsWith('ant')) return { powered: false, feeds: dev };
  return { powered: rx.power && rx.util.bias, feeds: dev };
}

/** ganancia del camino antena → entrada A/B de un receptor (null = no llega señal) */
export function micPath(w: World, rxId: Id, ant: 'A' | 'B', depth = 0): { gain: number; ua: Id } | null {
  if (depth > 3) return null;
  const p = peer(w, `${rxId}:ant${ant}`);
  if (!p) return null;
  const [dev, port] = p.split(':');
  const ua = w.ua.find((a) => a.id === dev);
  if (ua) return uaState(w, ua.id).powered ? { gain: UA874_ELEMENT + ua.gain - CABLE_LOSS, ua: ua.id } : null;
  const up = w.rx.find((r) => r.id === dev);
  if (up && port.startsWith('casc')) {
    if (!up.power) return null;
    const side = port === 'cascA' ? 'A' : 'B';
    const g = micPath(w, up.id, side, depth + 1);
    return g ? { gain: g.gain - 1, ua: g.ua } : null;
  }
  return null;
}

const txLevelAt = (w: World, t: UlxdTx, at: Id) => (t.power ? ULXD_DBM[t.rfPower] - pl(dist(w, locOf(w, t.id), at)) - 5 : -200);

/** potencia radiada (dBm a la salida de la antena PA805) de un canal de P10T, o null */
export function iemRadiated(w: World, id: Id, c: number): number | null {
  const t = w.iem.find((x) => x.id === id);
  if (!t || !t.power || !t.ch[c].rfOn) return null;
  const p = peer(w, `${id}:rf${c}`);
  if (!p) return null;
  const pwr = 10 * Math.log10(t.ch[c].rfPower) - 1;
  if (p === 'PA805:in') return pwr;
  if (p.startsWith('COMB:in') && w.comb.power && peer(w, 'COMB:main') === 'PA805:in') return pwr - 1;
  return null;
}

function iemCarriers(w: World) {
  const out: { key: string; f: number; dbm: number }[] = [];
  for (const t of w.iem)
    t.ch.forEach((c, i) => {
      const p = iemRadiated(w, t.id, i);
      if (p !== null) out.push({ key: `${t.id}:${i}`, f: c.freq, dbm: p + PA805_GAIN });
    });
  return out;
}

/** lo que "ve" una antena de micrófonos en la frecuencia f (dBm en la antena) */
export function micNoiseAt(w: World, f: number, excludeTx: Id | null = null): number {
  const parts: number[] = [NOISE_FLOOR];
  const tv = w.env.tv.find((t) => t.on && f >= t.lo && f < t.hi);
  if (tv) parts.push(tv.dbm);
  if (w.env.neighbor) for (const n of NEIGHBOR) if (Math.abs(n - f) < 0.15) parts.push(NEIGHBOR_DBM);
  if (w.env.ledWall) parts.push(ledWallAt(f));
  const ref = 'UA874-A';
  for (const c of iemCarriers(w)) {
    const lvl = c.dbm - pl(dist(w, 'PA805', ref));
    if (Math.abs(c.f - f) < 0.3) parts.push(lvl);
  }
  const iemF = iemCarriers(w);
  for (const p of imd3(iemF.map((c) => c.f))) if (Math.abs(p - f) < 0.1) parts.push(iemF[0].dbm - pl(dist(w, 'PA805', ref)) - 40);
  for (const t of w.utx) if (t.id !== excludeTx && t.power && Math.abs(t.freq - f) < 0.1) parts.push(txLevelAt(w, t, ref));
  const mics = w.utx.filter((t) => t.power);
  for (const p of imd3(mics.map((t) => t.freq))) if (Math.abs(p - f) < 0.05) parts.push(-88);
  return sumDbm(...parts);
}

/** lo que recibe un bodypack de in-ear en f (sin contar el transmisor propio) */
export function iemNoiseAt(w: World, f: number, performer: Id | null, excludeKey: string | null = null): number {
  const at = performer ?? 'lider';
  const parts: number[] = [NOISE_FLOOR];
  const tv = w.env.tv.find((t) => t.on && f >= t.lo && f < t.hi);
  if (tv) parts.push(tv.dbm + 3);
  if (w.env.neighbor) for (const n of NEIGHBOR) if (Math.abs(n - f) < 0.15) parts.push(NEIGHBOR_DBM + 3);
  if (w.env.ledWall) parts.push(ledWallAt(f) + 4);
  const cs = iemCarriers(w);
  for (const c of cs) if (c.key !== excludeKey && Math.abs(c.f - f) < 0.15) parts.push(c.dbm - pl(dist(w, 'PA805', at)) - 3);
  for (const p of imd3(cs.map((c) => c.f))) if (Math.abs(p - f) < 0.08) parts.push(cs[0].dbm - pl(dist(w, 'PA805', at)) - 45);
  for (const t of w.utx) if (t.power && Math.abs(t.freq - f) < 0.15) parts.push(txLevelAt(w, t, at));
  return sumDbm(...parts);
}

/* ----------------------------------- derivados ----------------------------------- */
const SQUELCH_DB = [25, 18, 12, 6, -999];

function sourceLevel(w: World, port: string): number | null {
  // nivel (dBu) que llega a una entrada de audio de P10T desde la consola
  const p = peer(w, port);
  if (!p || !p.startsWith('CONSOLE:aux')) return null;
  return w.env.music ? 4 : null;
}

export function computeDerived(w: World, prev: Derived, rnd: () => number): Derived {
  const d: Derived = { rx: {}, iemTx: {}, iemRx: {}, p9: {}, ua: {}, comb: { rf: [], dc: [] }, online: {} };

  for (const a of w.ua) d.ua[a.id] = uaState(w, a.id);

  /* ------ red (Wireless Workbench) ------ */
  const laptopOn = w.laptop.power && (peer(w, 'LAPTOP:net') ?? '').startsWith('SWITCH:');
  for (const dev of [...w.rx, ...w.iem]) d.online[dev.id] = laptopOn && dev.power && [`${dev.id}:net`, `${dev.id}:net2`].some((n) => (peer(w, n) ?? '').startsWith('SWITCH:'));

  /* ------ receptores de micrófono ------ */
  for (const r of w.rx) {
    const pA = micPath(w, r.id, 'A');
    const pB = micPath(w, r.id, 'B');
    r.ch.forEach((ch, c) => {
      const key = `${r.id}:${c}`;
      const problems: string[] = [];
      const base: RxChDerived = { rfA: -120, rfB: -120, ledA: 'off', ledB: 'off', bars: 0, overload: false, linked: false, interfered: false, tx: null, audio: -100, peak: -100, encMismatch: false, problems };
      if (!r.power) {
        d.rx[key] = base;
        return;
      }
      if (!pA && !pB) problems.push(antennaProblem(w, r.id));
      else if (!pA || !pB) problems.push(`Sólo llega señal por la antena ${pA ? 'A' : 'B'}: se pierde la diversidad. ${antennaProblem(w, r.id, pA ? 'B' : 'A')}`);

      const cands = w.utx.filter((t) => t.power && Math.abs(t.freq - ch.freq) < 0.0125);
      const lvl = (t: UlxdTx, p: typeof pA) => (p ? txLevelAt(w, t, p.ua) + p.gain : -200);
      let best: UlxdTx | null = null;
      let bestLvl = -Infinity;
      for (const t of cands) {
        const l = Math.max(lvl(t, pA), lvl(t, pB));
        if (l > bestLvl) {
          bestLvl = l;
          best = t;
        }
      }
      const rfA = best ? lvl(best, pA) : -120;
      const rfB = best ? lvl(best, pB) : -120;
      const nA = pA ? micNoiseAt(w, ch.freq, best?.id ?? null) + pA.gain : -120;
      const nB = pB ? micNoiseAt(w, ch.freq, best?.id ?? null) + pB.gain : -120;
      const led = (rf: number, n: number, p: typeof pA): LedColor => (!p ? 'off' : rf > -92 ? (rf - n >= 20 ? 'blue' : 'red') : n > -80 ? 'red' : 'off');
      const ledA = led(rfA, nA, pA);
      const ledB = led(rfB, nB, pB);
      const top = Math.max(rfA, rfB, Math.max(nA, nB) > -85 ? Math.max(nA, nB) : -120);
      const bars = top >= -70 ? 5 : top >= -75 ? 4 : top >= -80 ? 3 : top >= -85 ? 2 : top >= -90 ? 1 : 0;
      const overload = top > -25;
      const linked = ledA === 'blue' || ledB === 'blue';
      const interfered = !linked && (ledA === 'red' || ledB === 'red');
      const encMismatch = !!best && (ch.encKey ?? null) !== (best.encKey ?? null);

      if (!pA && !pB) {
        // sin antenas no tiene sentido diagnosticar el transmisor
      } else if (!best) {
        const off = w.utx.find((t) => !t.power && Math.abs(t.freq - ch.freq) < 0.0125);
        if (off) problems.push(`El transmisor ${off.label} (en esta frecuencia) está apagado.`);
        else problems.push(`Ningún transmisor encendido está en ${fmtF(ch.freq)} MHz. ¿Falta hacer SYNC?`);
        if (Math.max(nA, nB) > -85) problems.push(`Hay RF en ${fmtF(ch.freq)} MHz sin ningún transmisor nuestro: interferencia (${noiseSource(w, ch.freq)}).`);
      } else {
        if (cands.length > 1) problems.push(`Hay ${cands.length} transmisores encendidos en la misma frecuencia (${cands.map((t) => t.label).join(', ')}): se interfieren entre sí.`);
        if (!linked && interfered) problems.push(`Interferencia en ${fmtF(ch.freq)} MHz (${noiseSource(w, ch.freq, best.id)}). Hacé un scan y volvé a sincronizar.`);
        if (!linked && !interfered) problems.push(`Señal demasiado débil desde ${best.label} (${Math.round(Math.max(rfA, rfB))} dBm): distancia, obstáculos o potencia RF baja.`);
        if (overload) problems.push('Sobrecarga de RF (LED rojo): transmisor muy cerca de la antena o ganancia de la UA874 demasiado alta.');
        if (encMismatch) problems.push('El cifrado no coincide entre receptor y transmisor: no pasa audio. Hacé SYNC de nuevo.');
        if (ch.mute) problems.push('El canal está en MUTE (Rx MUTED).');
        if (best.muted) problems.push(`El ${best.label} tiene el audio muteado (MUTE MODE).`);
        if (best.battery < 0.12) problems.push(`Batería baja en ${best.label} (~${Math.round(best.battery * 11 * 60)} min). Cambiala antes de que se apague.`);
      }

      let audio = -100;
      if (best && linked && !encMismatch && !ch.mute && !best.muted) {
        const v = w.env.voice[best.id] ?? -100;
        if (v > -90) audio = Math.min(-0.1, v + best.offset + best.pad + ch.gain);
      }
      if (best && interfered === false && linked && (ledA === 'red' || ledB === 'red') && rnd() < 0.02) audio = -100;
      const peak = Math.max(audio, (prev.rx[key]?.peak ?? -100) - 0.5);
      d.rx[key] = { rfA, rfB, ledA, ledB, bars, overload, linked, interfered, tx: best?.id ?? null, audio, peak, encMismatch, problems };
    });
  }

  /* ------ transmisores de in-ear ------ */
  for (const t of w.iem)
    t.ch.forEach((ch, c) => {
      const key = `${t.id}:${c}`;
      const problems: string[] = [];
      const rad = iemRadiated(w, t.id, c);
      if (t.power && ch.rfOn && rad === null) {
        const p = peer(w, `${t.id}:rf${c}`);
        if (!p) problems.push('La salida de antena no tiene nada conectado: no transmite. (En la realidad, nunca transmitas sin antena o carga.)');
        else if (p.startsWith('COMB') && !w.comb.power) problems.push('El combinador PA821B está apagado: es activo, sin energía no pasa la señal.');
        else if (p.startsWith('COMB')) problems.push('La salida MAIN OUT del combinador no va a la antena PA805.');
      }
      if (t.power && !ch.rfOn) problems.push('RF apagada (switch RF): no transmite.');
      const src = sourceLevel(w, `${t.id}:in${c}`) ?? sourceLevel(w, `${t.id}:in${c}R`);
      let inLevel = -100;
      if (t.power && src !== null) inLevel = -18 + (ch.input === '-10 dBV' ? 12 : 0) + (ch.level + 9) + (rnd() * 4 - 2);
      if (t.power && src === null) problems.push(w.env.music ? 'No llega audio a la entrada: revisá el cable desde el auxiliar de la consola.' : 'No hay música sonando en la consola.');
      const clip = inLevel > -9; // con picos de ~+6 dB sobre el promedio
      if (clip) problems.push(ch.input === '-10 dBV' ? 'CLIP: la entrada está en -10 dBV pero la consola manda nivel de línea (+4 dBu). Cambiá INPUT a +4 dBu.' : 'CLIP: nivel de entrada muy alto, bajá LEVEL o el auxiliar.');
      d.iemTx[key] = { radiating: rad !== null, antDbm: rad ?? -120, inLevel, clip, problems } as IemTxDerived;
    });

  /* ------ combinador ------ */
  for (let i = 0; i < 8; i++) {
    const p = peer(w, `COMB:in${i}`);
    let col: LedColor = 'off';
    if (w.comb.power && p) {
      const [dev, port] = p.split(':');
      const t = w.iem.find((x) => x.id === dev);
      if (t && port.startsWith('rf')) {
        const c = Number(port.slice(2));
        if (t.power && t.ch[c].rfOn) col = 10 * Math.log10(t.ch[c].rfPower) > 24 ? 'red' : 'green';
      }
    }
    d.comb.rf.push(col);
    d.comb.dc.push('off'); // los P10T se alimentan por AC: no usan las salidas DC
  }

  /* ------ bodypacks P10R+ ------ */
  for (const r of w.p10r) {
    const problems: string[] = [];
    const out: IemRxDerived = { rssi: -120, snr: 0, squelched: true, rfLed: false, source: null, listen: 0, hiss: false, problems };
    if (!r.power) {
      d.iemRx[r.id] = out;
      continue;
    }
    const at = locOf(w, r.id);
    let best: { key: string; lvl: number } | null = null;
    for (const t of w.iem)
      t.ch.forEach((ch, c) => {
        const rad = iemRadiated(w, t.id, c);
        if (rad === null || Math.abs(ch.freq - r.freq) > 0.0125) return;
        const lvl = rad + PA805_GAIN - pl(dist(w, 'PA805', at)) - 3 + r.rfPad;
        if (!best || lvl > best.lvl) best = { key: `${t.id}:${c}`, lvl };
      });
    const b = best as { key: string; lvl: number } | null;
    const noise = iemNoiseAt(w, r.freq, at, b?.key ?? null);
    out.rssi = b ? b.lvl : Math.max(-120, noise);
    out.snr = b ? b.lvl - noise : 0;
    out.squelched = !b || b.lvl < -95 || out.snr < SQUELCH_DB[r.squelch];
    if (SQUELCH_DB[r.squelch] < -100 && !b) out.squelched = false; // NO SQUELCH: se escucha el ruido
    out.rfLed = !!b && !out.squelched;
    out.hiss = !out.squelched && out.snr < 30;
    out.source = b?.key ?? null;
    if (!b) {
      const off = w.iem.flatMap((t) => t.ch.map((c, i) => ({ t, c, i }))).find((x) => Math.abs(x.c.freq - r.freq) < 0.0125);
      if (off && !off.t.power) problems.push(`El ${off.t.label} está apagado.`);
      else if (off && !off.c.rfOn) problems.push(`${off.t.label} CH${off.i + 1} tiene la RF apagada.`);
      else if (off) problems.push(d.iemTx[`${off.t.id}:${off.i}`]?.problems[0] ?? 'El transmisor no está radiando.');
      else problems.push(`Ningún transmisor de in-ear en ${fmtF(r.freq)} MHz. ¿Falta SYNC con el P10T?`);
    } else {
      if (out.squelched) problems.push(out.snr < 20 && noise > -90 ? `Interferencia en ${fmtF(r.freq)} MHz (${noiseSource(w, r.freq)}): el squelch silencia el audio.` : 'Señal muy débil: el squelch silencia el audio.');
      else if (out.hiss) problems.push('Se escucha soplido/ruido: relación señal/ruido baja.');
      const tx = d.iemTx[b.key];
      const [tid, cs] = b.key.split(':');
      const tch = w.iem.find((x) => x.id === tid)!.ch[Number(cs)];
      if (!out.squelched && tx && tx.inLevel > -90) {
        out.listen = Math.min(118 + r.vlim, 58 + r.volume * 5.5 + (tx.inLevel + 18) + (tx.clip ? 4 : 0));
        if (tch.mode === 'STEREO' && r.mode === 'STEREO') problems.push('El P10T está en STEREO con una sola entrada: el músico escucha sólo por un oído. Poné MODE MONO en el P10T o MIXMODE en el bodypack.');
      }
      if (out.listen > 100) problems.push(`Volumen muy alto (~${Math.round(out.listen)} dB SPL): riesgo de daño auditivo. Usá V LIM.`);
    }
    d.iemRx[r.id] = out;
  }

  /* ------ bodypacks P9HW (cableados) ------ */
  for (const p of w.p9) {
    const problems: string[] = [];
    let listen = 0;
    let clip = false;
    if (p.power) {
      if (!p.cable) problems.push('El cable LEMO (Y a dos XLR) no está conectado.');
      else if (!w.env.music) problems.push('No hay música sonando en la consola.');
      else {
        clip = p.input === 'AUX';
        if (clip) problems.push('CLIP: INPUT está en AUX (-10 dBV) y la consola manda nivel de línea. Cambiá a Line (+4 dBu).');
        listen = Math.min(118 + p.vlim, 58 + p.volume * 5.5 + (clip ? 8 : 0));
        if (listen > 100) problems.push(`Volumen muy alto (~${Math.round(listen)} dB SPL). Usá VLIMIT.`);
      }
    }
    d.p9[p.id] = { listen, clip, problems };
  }
  return d;
}

function antennaProblem(w: World, rxId: Id, only?: 'A' | 'B'): string {
  const sides: ('A' | 'B')[] = only ? [only] : ['A', 'B'];
  for (const s of sides) {
    const p = peer(w, `${rxId}:ant${s}`);
    if (!p) return `La entrada ANTENNA ${s} de ${rxId} no tiene cable.`;
    const [dev, port] = p.split(':');
    if (dev.startsWith('UA874')) {
      const rx = w.rx.find((r) => r.id === rxId)!;
      if (!rx.util.bias) return `La ${dev} es una antena ACTIVA y ${rxId} tiene ANTENNA BIAS en OFF: no recibe alimentación.`;
    }
    const up = w.rx.find((r) => r.id === dev);
    if (up && port.startsWith('casc') && !up.power) return `${rxId} toma antenas por cascada desde ${dev}, que está apagado.`;
    if (up && port.startsWith('casc')) return `${dev} no recibe señal en su antena ${port.slice(-1)}, así que la cascada tampoco tiene.`;
    if (!dev.startsWith('UA874') && !(up && port.startsWith('casc'))) return `ANTENNA ${s} de ${rxId} está conectada a ${p}, que no es una antena.`;
  }
  return 'Sin señal de antena.';
}

function noiseSource(w: World, f: number, excludeTx: Id | null = null): string {
  const tv = w.env.tv.find((t) => t.on && f >= t.lo && f < t.hi);
  if (tv) return `canal de TV ${tv.ch}`;
  const tx = w.utx.find((t) => t.id !== excludeTx && t.power && Math.abs(t.freq - f) < 0.1);
  if (tx) return `otro transmisor (${tx.label}) en la misma frecuencia`;
  for (const t of w.iem) for (let i = 0; i < 2; i++) if (iemRadiated(w, t.id, i) !== null && Math.abs(t.ch[i].freq - f) < 0.3) return `el in-ear ${t.label} CH${i + 1} está demasiado cerca`;
  if (w.env.neighbor && NEIGHBOR.some((n) => Math.abs(n - f) < 0.15)) return 'un sistema inalámbrico vecino';
  if (w.env.ledWall && ledWallAt(f) > -90) return 'ruido de la pantalla LED';
  return 'intermodulación';
}

export { tvChannel };
