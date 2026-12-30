import { StreamReader } from './shared';
import { amp, bands, gain, inputOnline, inputRouting, type InputReading } from '../model/levels';
import type { MonWorld, MonInputChannel } from '../model/types';
import { readFrames, type Recording } from './wav';

export interface Playback {
  recording: Recording;
  start: number;
  loop?: [number, number];
}
export interface Listen {
  bus: string;
  volume: number;
}
const targets = new WeakMap<AudioParam, number>();
function smooth(param: AudioParam, value: number, now: number) {
  if (targets.get(param) === value) return;
  targets.set(param, value);
  param.setTargetAtTime(value, now, 0.012);
}
const peak = (meter: AnalyserNode, samples: Float32Array) => {
  meter.getFloatTimeDomainData(samples);
  let m = 0;
  for (const v of samples) m = Math.max(m, Math.abs(v));
  return Math.min(1, m);
};

function inputStrip(ctx: AudioContext, dest: AudioNode) {
  const input = ctx.createGain(),
    gate = ctx.createGain(),
    pre = ctx.createAnalyser(),
    meter = ctx.createAnalyser();
  const filters = ['highpass', 'lowpass', 'peaking', 'peaking', 'peaking', 'peaking'].map((type) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type as BiquadFilterType;
    return filter;
  });
  const compressor = ctx.createDynamicsCompressor(),
    makeup = ctx.createGain();
  compressor.knee.value = 0;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.15;
  const fader = ctx.createGain(),
    pan = ctx.createStereoPanner();
  fader.gain.value = 0;
  meter.fftSize = pre.fftSize = 4096;
  const samples = new Float32Array(meter.fftSize);
  filters
    .reduce((last, f) => last.connect(f), input as AudioNode)
    .connect(pre)
    .connect(gate)
    .connect(compressor)
    .connect(makeup)
    .connect(meter)
    .connect(fader)
    .connect(pan)
    .connect(dest);

  function update(w: MonWorld, ch: MonInputChannel, listen: Listen) {
    const t = ctx.currentTime;
    const live = w.d.ready && w.d.clockLocked && w.env.bandPlaying && inputOnline(w, ch);
    // Ya fue grabado con preamplificación. 28 dB en el panel equivale a trim de 0 dB.
    smooth(input.gain, live ? amp(ch.gain - 28 - (ch.pad ? 12 : 0)) : 0, t);
    smooth(filters[0].frequency, ch.hpfOn ? ch.hpfFreq : 0, t);
    smooth(filters[1].frequency, ch.lpfOn ? ch.lpfFreq : ctx.sampleRate / 2, t);
    for (let i = 0; i < 4; i++) {
      const f = filters[i + 2],
        width = 2 ** ch.eqWidth[i];
      smooth(f.frequency, ch.eqFreq[i], t);
      smooth(f.Q, Math.sqrt(width) / (width - 1), t);
      smooth(f.gain, ch.eqOn ? ch[bands[i]] : 0, t);
    }
    smooth(compressor.threshold, ch.compThresh, t);
    smooth(compressor.ratio, ch.compOn ? ch.compRatio : 1, t);
    smooth(makeup.gain, ch.compOn ? amp(ch.compMakeup) : 1, t);
    const { muted, postGain } = inputRouting(w, ch);
    const mix = w.mixes.find((m) => m.id === listen.bus);
    let level = muted ? 0 : postGain;
    let balance = ch.pan;
    if (listen.bus === 'PAFL') {
      level = ch.pafl ? 1 : 0;
      balance = 0;
    } else if (mix) {
      level =
        muted || mix.mute || ch.sendMute[mix.id]
          ? 0
          : gain(mix.master) * gain(ch.sends[mix.id]) * (ch.post[mix.id] ? postGain : 1);
      balance = ch.sendPan[mix.id] ?? ch.pan;
    } else if (listen.bus !== 'MAIN') level = 0;
    smooth(pan.pan, balance / 100, t);
    smooth(fader.gain, live ? level : 0, t);
  }
  function read(ch: MonInputChannel): InputReading {
    const closed = ch.gateOn && peak(pre, samples) < amp(ch.gateThresh);
    const attenuation = closed ? ch.gateDepth : 0;
    smooth(gate.gain, amp(-attenuation), ctx.currentTime);
    return { meter: peak(meter, samples), gateReduction: attenuation / 60, gr: Math.min(1, -compressor.reduction / 18) };
  }
  return { input, update, read };
}

export function listeningBus(w: MonWorld, bus: string) {
  if (bus === 'REF') return bus;
  return w.mixes.find((m) => m.pafl)?.id ?? (w.inputs.some((ch) => ch.pafl) ? 'PAFL' : bus === 'PHONES' ? 'SILENT' : bus);
}

// Un único reloj para todas las pistas. Los bloques esperan a la lectura más lenta
// y se programan juntos. La versión Opus anticipa también el siguiente bloque.
export class LocalMixer {
  private ctx: AudioContext;
  private strips: (ReturnType<typeof inputStrip> | null)[];
  private refs: GainNode[];
  private master: GainNode;
  private stream?: StreamReader;
  private frame: number;
  private time = 0;
  private origin = 0;
  private reading = false;
  private disposed = false;
  private timer = 0;
  private world: MonWorld;

  private routes = new Map<number, AudioNode[]>();
  private readings: InputReading[] = [];
  constructor(
    private session: Playback,
    w: MonWorld,
    listen: Listen,
    private done: (error?: string) => void,
  ) {
    const { recording, start } = session;
    const ctx = (this.ctx = new AudioContext({ sampleRate: recording.rate }));
    this.frame = start;
    this.world = w;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.ratio.value = 20;
    limiter.knee.value = 1;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(ctx.destination);
    const route = (track: number, dest: AudioNode) => {
      if (track >= 0) this.routes.set(track, [...(this.routes.get(track) ?? []), dest]);
    };
    this.strips = recording.mapping.map((track) => {
      if (track < 0) return null;
      const strip = inputStrip(ctx, this.master);
      route(track, strip.input);
      return strip;
    });
    this.refs = recording.reference.map((track, i) => {
      const node = ctx.createGain(),
        pan = ctx.createStereoPanner();
      node.gain.value = 0;
      pan.pan.value = i ? 1 : -1;
      node.connect(pan).connect(this.master);
      route(track, node);
      return node;
    });
    if (recording.format === 'opus') this.stream = new StreamReader(ctx, recording, Array.from(this.routes.keys()));
    this.update(w, listen);
  }
  async play() {
    await this.ctx.resume();
    if (this.disposed) return;
    this.timer = window.setInterval(() => {
      this.readings = this.strips.map(
        (strip, i) => strip?.read(this.world.inputs[i]) ?? { meter: 0, gr: 0, gateReduction: 0 },
      );
      void this.schedule();
    }, 45);
    await this.schedule();
  }
  update(w: MonWorld, listen: Listen) {
    this.world = w;

    const bus = listeningBus(w, listen.bus);
    this.strips.forEach((strip, i) => strip?.update(w, w.inputs[i], { ...listen, bus }));
    this.refs.forEach((node) => smooth(node.gain, bus === 'REF' ? 1 : 0, this.ctx.currentTime));
    const phones = listen.bus === 'PHONES' ? (w.dm0.phonesConnected ? (w.dm0.phonesLevel / 100) ** 2 : 0) : 1;
    smooth(this.master.gain, (phones * listen.volume) / 100, this.ctx.currentTime);
  }
  meters() {
    return this.readings;
  }
  buffering() {
    return !!this.stream && !this.origin;
  }
  position() {
    const { recording, start, loop } = this.session;
    const current =
      start + (this.origin ? Math.max(0, Math.floor((this.ctx.currentTime - this.origin) * recording.rate)) : 0);
    if (loop && current >= loop[1]) return loop[0] + ((current - loop[0]) % (loop[1] - loop[0]));
    return Math.min(current, recording.frames);
  }
  private async schedule() {
    const ctx = this.ctx;
    if (this.disposed || this.reading || this.time > ctx.currentTime + (this.stream ? 3 : 2)) return;
    const { recording, loop } = this.session;
    const end = loop?.[1] ?? recording.frames;
    if (this.frame >= end) {
      if (loop) this.frame = loop[0];
      else {
        if (ctx.currentTime >= this.time) this.done();
        return;
      }
    }
    this.reading = true;
    try {
      let count = Math.min(recording.rate, end - this.frame),
        offset = 0;
      let buffers: Map<number, AudioBuffer>;
      if (recording.format === 'opus') {
        ({ buffers, offset, count } = await this.stream!.read(this.frame, end, loop?.[0]));
      } else {
        buffers = new Map();
        await Promise.all(
          Array.from(this.routes.keys(), async (index) => {
            const samples = await readFrames(recording.tracks[index], this.frame, count);
            if (this.disposed) return;
            const buffer = ctx.createBuffer(1, count, recording.rate);
            buffer.getChannelData(0).set(samples);
            buffers.set(index, buffer);
          }),
        );
      }
      if (this.disposed) return;
      const sources = Array.from(this.routes, ([index, destinations]) => {
        const src = ctx.createBufferSource();
        src.buffer = buffers.get(index)!;
        for (const dest of destinations) src.connect(dest);
        return src;
      });

      if (!this.origin) this.origin = this.time = ctx.currentTime + 0.1;
      if (this.time < ctx.currentTime + 0.005)
        throw new Error('Lectura lenta. Reanudá para volver a sincronizar las pistas.');
      for (const src of sources) src.start(this.time, offset / recording.rate, count / recording.rate);
      this.time += count / recording.rate;
      this.frame += count;
    } catch (e) {
      if (!this.disposed) this.done(e instanceof Error ? e.message : 'No se pudo leer la grabación.');
    } finally {
      this.reading = false;
    }
  }
  close() {
    if (this.disposed) return;
    this.disposed = true;
    this.stream?.close();
    clearInterval(this.timer);
    void this.ctx.close();
  }
}
