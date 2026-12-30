import type { MonInputChannel, MonWorld } from './types';

// Curva didáctica. El punto de unidad del recorrido está en 75.
export function faderDb(v: number) {
  return v <= 0 ? -Infinity : v >= 75 ? (v - 75) * 0.4 : v >= 40 ? ((v - 75) * 20) / 35 : v - 60;
}
export const displayDb = (v: number) => (v ? (v > 75 ? '+' : '') + faderDb(v).toFixed(1) : '−∞');
export const amp = (db: number) => Math.pow(10, db / 20);
export const gain = (v: number) => amp(faderDb(v));

export const bands = ['eqLow', 'eqMid', 'eqHiMid', 'eqHigh'] as const;
export function bandDb(ch: MonInputChannel, i: number, freq: number) {
  return ch[bands[i]] * Math.exp(-4 * Math.LN2 * (Math.log2(freq / ch.eqFreq[i]) / ch.eqWidth[i]) ** 2);
}
export function filterDb(ch: MonInputChannel, freq: number) {
  return (
    -(ch.hpfOn ? 10 * Math.log10(1 + (ch.hpfFreq / freq) ** 4) : 0) -
    (ch.lpfOn ? 10 * Math.log10(1 + (freq / ch.lpfFreq) ** 4) : 0)
  );
}
export function eqDb(ch: MonInputChannel, freq: number) {
  return ch.eqOn ? bands.reduce((db, _, i) => db + bandDb(ch, i, freq), 0) : 0;
}
export function toneDb(ch: MonInputChannel, freq: number) {
  return filterDb(ch, freq) + eqDb(ch, freq);
}

// Medición orientativa de una banda representativa de cada fuente, sin procesar audio.
const fundamental = [260, 320, 300, 280, 340, 210, 220, 250, 90, 1200, 650, 850, 65, 1700, 3500, 300];

export type InputReading = Pick<MonInputChannel, 'meter' | 'gateReduction' | 'gr'>;
export function inputOnline(w: MonWorld, ch: MonInputChannel) {
  return ch.source === 'LOCAL'
    ? w.d.surfaceStatus !== 'down'
    : ch.source === 'DANTE'
      ? w.d.dantePrimary || w.d.danteSecondary
      : w.d.gaceOnline;
}
export function inputRouting(w: MonWorld, ch: MonInputChannel) {
  const groups = w.dcas.filter((g) => g.members.includes(ch.id));
  return {
    ch,
    muted: ch.mute || groups.some((g) => g.mute),
    postGain: groups.reduce((factor, g) => factor * gain(g.fader), gain(ch.fader)),
  };
}
export function applyMeters(w: MonWorld, dt: number, readings?: InputReading[]): MonWorld {
  const phase = w.now / 1000;
  const playing = w.env.bandPlaying && (w.dm0.powerA || w.dm0.powerB) && w.now >= w.dm0.readyAt;
  const inputs = w.inputs.map((ch, i) => {
    if (!playing || !inputOnline(w, ch) || (readings && !readings[i])) return { ...ch, meter: 0, gr: 0, gateReduction: 0 };
    if (readings) {
      const measured = readings[i];
      return { ...ch, ...measured, meter: Math.max(measured.meter, ch.meter * Math.exp(-dt * 9)) };
    }
    const raw = ch.name.toUpperCase().includes('CLICK')
      ? Math.sin(phase * 12) > 0.75
        ? 0.68
        : 0.008
      : ch.name === 'Bombo' || ch.name.startsWith('KICK')
        ? Math.max(0, Math.sin(phase * 6.2)) ** 4 * 0.9
        : 0.12 + 0.52 * Math.abs(Math.sin(phase * (1.8 + i * 0.37) + i * 1.3));
    const db =
      20 * Math.log10(raw + 0.00001) +
      ch.gain -
      32 -
      (ch.pad ? 12 : 0) +
      toneDb(
        ch,
        w.template === 'v11'
          ? ch.name.startsWith('KICK')
            ? 65
            : ch.name.startsWith('BASS')
              ? 90
              : 440
          : (fundamental[i] ?? 440),
      );
    const attenuation = ch.gateOn && db < ch.gateThresh ? ch.gateDepth : 0;
    const gated = db - attenuation;
    const reduction = ch.compOn ? Math.max(0, gated - ch.compThresh) * (1 - 1 / ch.compRatio) : 0;
    const level = Math.min(1, amp(gated - reduction + (ch.compOn ? ch.compMakeup : 0)));
    return {
      ...ch,
      meter: Math.max(level, ch.meter * Math.exp(-dt * 8)),
      gateReduction: attenuation / 60,
      gr: Math.min(1, reduction / 18),
    };
  });

  // Los DCA controlan canales, sin sumar audio. El mute también afecta a los envíos PRE.
  const members = inputs.map((ch) => inputRouting(w, ch));
  const mixes = w.mixes.map((m) => {
    let l = 0,
      r = 0;
    if (!m.mute)
      for (const { ch, muted, postGain } of members) {
        if (muted || ch.sendMute[m.id]) continue;
        const v = ch.meter * gain(ch.sends[m.id]) * (ch.post[m.id] ? postGain : 1);
        const angle = (((ch.sendPan[m.id] ?? ch.pan) + 100) * Math.PI) / 400;
        l += (v * Math.cos(angle)) ** 2;
        r += (v * Math.sin(angle)) ** 2;
      }
    const left = Math.min(1, Math.sqrt(l) * gain(m.master));
    const right = Math.min(1, Math.sqrt(r) * gain(m.master));
    return { ...m, left, right, meter: Math.max(left, right) };
  });
  return { ...w, inputs, mixes };
}

// El bus de escucha se toma antes del control de volumen local de Phones.
export function paflSignal(w: MonWorld) {
  const mix = w.mixes.find((m) => m.pafl);
  if (mix) return { name: mix.name, left: mix.left, right: mix.right };
  const selected = w.inputs.filter((c) => c.pafl);
  if (!selected.length) return null;
  const level = Math.min(1, Math.sqrt(selected.reduce((sum, c) => sum + c.meter ** 2, 0)));
  return { name: selected.length === 1 ? selected[0].name : selected.length + ' IP', left: level, right: level };
}
export function phonesSignal(w: MonWorld) {
  const cue = paflSignal(w);
  const level = w.d.ready && w.d.clockLocked && w.dm0.phonesConnected ? (w.dm0.phonesLevel / 100) ** 2 : 0;
  return { name: cue?.name, left: (cue?.left ?? 0) * level, right: (cue?.right ?? 0) * level };
}
