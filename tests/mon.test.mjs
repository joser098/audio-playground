import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = (path) => vite.ssrLoadModule('/src/mon/' + path + '.ts');
const { makeReadyMonWorld: ready, makeBlankMonWorld: blank } = await load('model/world');
const { monReducer: reduce } = await load('model/reducer');
const { eqDb, filterDb, phonesSignal } = await load('model/levels');
const { MON_LESSONS } = await load('content/lessons');
const { defaultMonCables } = await load('model/cabling');
const { openRecording, readFrames } = await load('audio/wav');
const { splitBlock, openShared, StreamReader } = await load('audio/shared');
const { listeningBus } = await load('audio/LocalMixer');
const { makeChurchWorld } = await load('model/v11');
const { churchLayers, layers, locateInput, quickMixes } = await load('model/layers');
const tick = (w) => reduce(w, { type: 'tick', dt: 0.12 });
const fault = (w, fault) => reduce(w, { type: 'break', fault });
const pair = { chId: 'IN1', mixId: 'MIX1' };

test('El domingo listo tiene 16 XLR asignados y los dos enlaces', () => {
  const w = tick(ready());
  assert.equal(w.d.surfaceStatus, 'redundant');
  assert.equal(Object.values(w.d.outSignal).filter((o) => o.active && o.level > 0).length, 16);
  assert.deepEqual(w.d.problems, []);
});

test('El armado desde cero se completa con alimentación y cables', () => {
  const lesson = MON_LESSONS.find((l) => l.id === 'mon-start-zero');
  let w = blank();
  assert.equal(lesson.steps[0].done(w, 'rack'), false);
  for (const type of ['surface/power', 'dm0/power']) for (const psu of ['A', 'B']) w = reduce(w, { type, psu });
  for (const dx of w.dx) w = reduce(w, { type: 'dx/power', id: dx.id });
  for (const c of defaultMonCables(2)) w = reduce(w, { type: 'cable/add', ...c });
  assert.ok(!w.d.ready);
  w = reduce(w, { type: 'tick', dt: 15 });
  assert.deepEqual(w.d.problems, []);
  for (const step of lesson.steps) assert.ok(step.done(w, 'rack'), step.text);
});

test('El tiempo no completa las visitas a las vistas', () => {
  const w = reduce(ready(), { type: 'tick', dt: 30 });
  assert.ok(MON_LESSONS[0].steps.every((s) => !s.done(w, 'surface')));
});

test('Sin superficie el audio sigue y los controles dejan de responder', () => {
  const w = fault(ready(), 'gace-drop-all');
  assert.equal(w.d.surfaceStatus, 'down');
  assert.ok(tick(w).d.outSignal['DX1:out1'].level > 0);
  assert.equal(reduce(w, { type: 'mix/mute', id: 'MIX1' }).mixes[0].mute, false);
  assert.equal(fault(ready(), 'gace-drop-b').d.surfaceStatus, 'single');
});

test('Una falla en la cascada solo corta el segundo DX y AES bloquea las salidas analógicas afectadas', () => {
  const w = fault(ready(), 'dx-cable-break');
  assert.ok(w.d.outSignal['DX1:out1'].active);
  assert.ok(!w.d.outSignal['DX2:out1'].active);
  const aes = fault(ready(), 'dx1-aes');
  assert.equal(Object.values(aes.d.outSignal).filter((o) => o.issue?.includes('AES3') && !o.active).length, 4);
});

test('El paneo afecta solo al auxiliar elegido', () => {
  const base = ready(),
    ref = tick(base);
  const w = tick(reduce(base, { type: 'ch/sendPan', ...pair, value: -100 }));
  assert.ok(w.mixes[0].left > w.mixes[0].right);
  assert.deepEqual(w.mixes[1], ref.mixes[1]);
  assert.equal(w.d.outSignal['DX1:out2'].level, w.mixes[0].right);
});

test('Los faders de entrada y DCA afectan solo a POST. Ambos mutes afectan a PRE', () => {
  const pre = ready(),
    post = reduce(pre, { type: 'ch/post', ...pair });
  const level = (w, a) => tick(a ? reduce(w, a) : w).mixes[0].meter;
  for (const [target, id] of [
    ['ch', 'IN1'],
    ['dca', 'DCA1'],
  ]) {
    const a = { type: target + '/fader', id, value: 0 };
    assert.equal(level(pre, a), level(pre));
    assert.ok(level(post, a) < level(post));
    assert.ok(level(pre, { type: target + '/mute', id }) < level(pre));
  }
});
test('PAFL y la escena no cambian el cableado ni recuperan la escucha', () => {
  const w = reduce(ready(), { type: 'dca/pafl', id: 'DCA1' });
  assert.equal(w.inputs.filter((c) => c.pafl).length, 5);
  assert.deepEqual(tick(w).mixes, tick(ready()).mixes);
  const saved = reduce(w, { type: 'scene/store' });
  const muted = reduce(saved, { type: 'ch/mute', id: 'IN1' });
  const recalled = reduce(fault(muted, 'dx-cable-break'), { type: 'scene/recall' });
  assert.equal(recalled.inputs[0].mute, false);
  assert.ok(recalled.inputs.every((c) => !c.pafl));
  assert.ok(!recalled.d.dx.DX2.linked);
});

test('El enlace DX3 no recibe el patch preparado en DX1', () => {
  const w = reduce(ready(), { type: 'cable/add', a: 'DM0:dx3', b: 'DX1:dxA' });
  assert.ok(w.d.dx.DX1.linked);
  assert.ok(!w.d.outSignal['DX1:out1'].active);
  assert.ok(w.d.problems.some((p) => p.text.includes('DX3')));
});

test('El PEQ y el filtro de agudos se guardan por entrada en la escena', () => {
  const base = ready();
  const edit = (w, patch) => reduce(w, { type: 'ch/proc', id: 'IN1', patch });
  const w = edit(base, {
    eqFreq: [100, 600, 2400, 9000],
    eqWidth: [1.5, 2, 1, 1],
    eqMid: 6,
    hpfOn: false,
    lpfOn: true,
    lpfFreq: 10000,
  });
  const ch = w.inputs[0];
  assert.equal(eqDb(ch, 600), 6);
  assert.equal(eqDb(ch, 1200), 3);
  assert.ok(Math.abs(filterDb(ch, 10000) + 3.01) < 0.01);
  assert.deepEqual(w.inputs[1], base.inputs[1]);
  const saved = reduce(w, { type: 'scene/store' });
  const changed = edit(saved, { eqOn: false, lpfOn: false });
  assert.equal(eqDb(changed.inputs[0], 600), 0);
  assert.ok(filterDb(changed.inputs[0], 10000) === 0);
  const recalled = reduce(changed, { type: 'scene/recall' });
  assert.deepEqual(recalled.inputs[0], ch);
});
test('Gate y Comp indican sus reducciones de ganancia por separado', () => {
  const process = (patch) => tick(reduce(ready(), { type: 'ch/proc', id: 'IN1', patch })).inputs[0];
  const gate = process({ gateOn: true, gateThresh: 0, gateDepth: 30, compOn: false });
  assert.equal(gate.gateReduction, 0.5);
  assert.equal(gate.gr, 0);
  const comp = process({ gateOn: false, compOn: true, compThresh: -40, compRatio: 4 });
  assert.equal(comp.gateReduction, 0);
  assert.ok(comp.gr > 0);
});

const connect = (w, a, b) => reduce(w, { type: 'cable/add', a, b });
const unplug = (w, port) => reduce(w, { type: 'cable/remove', port });
const power = (w, psu) => reduce(w, { type: 'dm0/power', psu });
const clock = (w, src) => reduce(w, { type: 'dm0/clock', src });
test('Un reinicio en frío requiere 15 segundos. Una fuente de respaldo conserva Ready', () => {
  let w = power(tick(ready()), 'A');
  assert.ok(w.d.ready && w.d.outSignal['DX1:out1'].level > 0);
  w = power(w, 'B');
  assert.ok(!w.d.ready);
  w = power(w, 'A');
  w = reduce(w, { type: 'tick', dt: 14 });
  assert.ok(!w.d.ready && !w.d.outSignal['DX1:out1'].active);
  w = power(w, 'B');
  const fast = reduce(w, { type: 'dm0/skipBoot' });
  assert.ok(fast.d.ready);
  w = reduce(w, { type: 'tick', dt: 1 });
  assert.ok(w.d.ready && w.d.outSignal['DX1:out1'].level > 0);
});
test('Word Clock requiere una referencia de 96 kHz y un BNC de salida conectado a una entrada', () => {
  let w = clock(tick(ready()), 'WORDCLOCK');
  assert.ok(!w.d.clockLocked && w.d.surfaceLinkA);
  assert.equal(w.d.outSignal['DX1:out1'].level, 0);
  assert.deepEqual(connect(w, 'CLOCK:wcOut', 'DM0:wcOut').cables, w.cables);
  assert.deepEqual(connect(w, 'S5000:wcIn', 'DM0:wcIn').cables, w.cables);
  w = connect(w, 'CLOCK:wcOut', 'DM0:wcIn');
  assert.ok(w.d.clockLocked && w.d.outSignal['DX1:out1'].level > 0);
  w = reduce(w, { type: 'clock/rate', rate: 48 });
  assert.ok(!w.d.clockLocked && !w.d.outSignal['DX2:out1'].active);
  assert.ok(clock(w, 'INTERNAL').d.clockLocked);
});
test('Los relojes de las placas toleran la caída de una sola línea', () => {
  for (const [source, a, b] of [
    ['DANTE', 'DANTE:pri', 'DANTE:sec'],
    ['GIGAACE', 'GACE:a', 'GACE:b'],
  ]) {
    const w = unplug(clock(ready(), source), a);
    assert.ok(w.d.clockLocked);
    assert.ok(!unplug(w, b).d.clockLocked);
  }
});
test('PAFL mide la mezcla antes del DX y el nivel de Phones no modifica los envíos', () => {
  const base = tick(fault(ready(), 'dx1-aes'));
  let w = reduce(base, { type: 'mix/pafl', id: 'MIX3' });
  w = reduce(w, { type: 'dm0/phones', value: 50 });
  assert.equal(phonesSignal(w).left, 0);
  w = reduce(w, { type: 'dm0/plug' });
  assert.equal(w.d.outSignal['DX1:out5'].level, 0);
  assert.ok(phonesSignal(w).left > 0);
  assert.equal(phonesSignal(w).right, base.mixes[2].right * 0.25);
  assert.deepEqual(w.d.outSignal, base.d.outSignal);
  assert.equal(phonesSignal(clock(w, 'WORDCLOCK')).left, 0);
  assert.equal(phonesSignal(reduce(w, { type: 'pafl/clear' })).left, 0);
});
test('DX B mantiene el primer expansor en Redundant, sin alimentar el segundo', () => {
  let w = reduce(tick(ready()), { type: 'dx/mode', id: 'DX1', mode: 'REDUNDANT' });
  assert.ok(!w.d.dx.DX2.linked);
  w = connect(w, 'DX1:dxB', 'DM0:dx2');
  assert.ok(w.d.dx.DX1.linkA && w.d.dx.DX1.linkB);
  const backup = unplug(w, 'DX1:dxA');
  assert.ok(!backup.d.dx.DX1.linkA && backup.d.dx.DX1.linkB);
  assert.equal(backup.d.outSignal['DX1:out1'].level, w.d.outSignal['DX1:out1'].level);
  assert.ok(!unplug(backup, 'DX1:dxB').d.dx.DX1.linked);
  assert.ok(!connect(w, 'DX1:dxB', 'DM0:dx4').d.dx.DX1.linked);
});
test('Bridge afecta al control por laptop y mantiene el audio', () => {
  const base = tick(ready());
  assert.ok(base.d.fohControl && base.d.rackControl && base.d.danteControl);
  const isolated = reduce(base, { type: 'card/danteBridge' });
  assert.ok(isolated.d.danteControl && !isolated.d.rackControl && !isolated.d.fohControl);
  const viaSwitch = connect(isolated, 'LAPTOP:ctrl', 'NETSW:p3');
  assert.ok(!viaSwitch.d.danteControl && viaSwitch.d.rackControl);
  const direct = reduce(viaSwitch, { type: 'card/danteBridge' });
  assert.ok(direct.d.danteControl && direct.d.fohControl);
  const noFoh = reduce(direct, { type: 'card/gaceBridge' });
  assert.ok(!noFoh.d.fohControl && noFoh.d.gaceOnline);
  assert.deepEqual(noFoh.d.outSignal, base.d.outSignal);
});

function pcmFile(name, values, { bytes = 3, channels = 1, rate = 48000 } = {}) {
  // Valores de calibración aislados. El bloque JUNK impar exige un byte de relleno.
  const data = Buffer.alloc(56 + values.length * bytes);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(channels, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * channels * bytes, 28);
  data.writeUInt16LE(channels * bytes, 32);
  data.writeUInt16LE(bytes * 8, 34);
  data.write('JUNK', 36);
  data.writeUInt32LE(3, 40);
  data.write('abc', 44);
  data.write('data', 48);
  data.writeUInt32LE(values.length * bytes, 52);
  values.forEach((v, i) => data.writeIntLE(v, 56 + i * bytes, bytes));
  return new File([data], name);
}
test('Los bloques PCM24 conservan el signo, las muestras y el orden de archivos de REAPER', async () => {
  const file = pcmFile('42-VOX 1-261115_1959.wav', [0, -8388608, 4194304, -1, 8388607]);
  const r = await openRecording([
    file,
    pcmFile('02-KICK IN-261115_1959.wav', [1, 2, 3, 4, 5]),
    new File([], 'peaks.reapeaks'),
  ]);
  assert.equal(r.frames, 5);
  assert.equal(r.mapping[0], 1);
  assert.equal(r.mapping[12], 0);
  assert.equal(r.mapping[5], -1);
  assert.deepEqual([...(await readFrames(r.tracks[1], 1, 3))], [-1, 0.5, -1 / 8388608]);
  assert.deepEqual([...(await readFrames(r.tracks[1], 4, 1))], [8388607 / 8388608]);
});
test('La lectura entrelazada separa L y R y mantiene la referencia fuera de las entradas', async () => {
  const r = await openRecording([pcmFile('MIX.wav', [16384, -16384, 8192, -8192], { channels: 2, bytes: 2 })]);
  assert.deepEqual(r.reference, [0, 1]);
  assert.ok(r.mapping.every((i) => i === -1));
  assert.deepEqual([...(await readFrames(r.tracks[0], 0, 2))], [0.5, 0.25]);
  assert.deepEqual([...(await readFrames(r.tracks[1], 0, 2))], [-0.5, -0.25]);
});
test('Se rechazan archivos corruptos o de distinta duración y frecuencia', async () => {
  const one = pcmFile('1.wav', [0, 1]);
  await assert.rejects(openRecording([one, pcmFile('2.wav', [0])]), /duración/);
  await assert.rejects(openRecording([one, pcmFile('2.wav', [0, 1], { rate: 44100 })]), /frecuencia/);
  await assert.rejects(openRecording([new File(['RIFF'], 'roto.wav')]), /WAV/);
});
test('El multitrack da prioridad a PAFL y muestra silencio en entradas sin WAV', () => {
  const w = reduce(ready(), { type: 'tick', dt: 0.12, readings: [{ meter: 0.5, gateReduction: 0, gr: 0.3 }] });
  assert.equal(w.inputs[0].meter, 0.5);
  assert.equal(w.inputs[0].gr, 0.3);
  assert.ok(w.inputs.slice(1).every((c) => !c.meter));
  assert.equal(listeningBus(w, 'PHONES'), 'SILENT');
  const aux = reduce(w, { type: 'mix/pafl', id: 'MIX3' });
  assert.equal(listeningBus(aux, 'MAIN'), 'MIX3');
  assert.equal(listeningBus(aux, 'REF'), 'REF');
  const solo = reduce(aux, { type: 'ch/pafl', id: 'IN1' });
  assert.equal(listeningBus(solo, 'MIX2'), 'PAFL');
  assert.equal(listeningBus(reduce(solo, { type: 'pafl/clear' }), 'MIX2'), 'MIX2');
});

test('V11 conserva el orden IP, colores, fuentes y panoramas de los 53 canales', () => {
  const w = makeChurchWorld();
  assert.equal(w.inputs.length, 53);
  assert.deepEqual(
    w.inputs.filter((c) => c.source === 'GIGAACE').map((c) => [c.name, c.sourceCh]),
    [
      ['ITEM', 46],
      ['MC 3', 50],
      ['MC 4', 51],
    ],
  );
  assert.equal(w.inputs.filter((c) => c.source === 'DANTE').length, 50);
  assert.deepEqual(
    w.inputs.slice(-2).map((c) => [c.name, c.sourceCh, c.pan]),
    [
      ['SHOT L', 31, -100],
      ['SHOT R', 47, 100],
    ],
  );
  assert.deepEqual(
    w.inputs.slice(8, 14).map((c) => c.name),
    ['TOM 1', 'TOM 1 TRIGGER', 'TOM 2', 'TOM 2 TRIGGER', 'TOM 3', 'TOM 3 TRIGGER'],
  );
  assert.deepEqual(
    w.inputs.filter((c) => c.mute).map((c) => c.num),
    [4, 8, 10, 12, 14],
  );
  assert.ok(w.inputs.slice(0, 20).every((c) => c.color === '#193d89'));
  assert.ok(w.inputs.slice(40, 45).every((c) => c.color === w.mixes[0].color));
  assert.ok(w.inputs.slice(47, 51).every((c) => c.color === '#ffffff'));
  assert.ok(w.inputs.slice(35, 40).every((c) => c.color === w.inputs[20].color));
  assert.ok(w.inputs.every((c) => Object.keys(c.sends).length === 14));
  for (const ch of w.inputs) {
    const { bank, layer } = locateInput(ch.id);
    assert.ok(churchLayers[bank][layers.indexOf(layer)][1].includes(ch.id));
  }
  assert.deepEqual(
    quickMixes(reduce(w, { type: 'surface/bankLayer', bank: 1, layer: 'B' })).map((m) => m.num),
    [9, 10, 11, 12, 13, 14],
  );
});
test('V11 reparte 14 pares estéreo entre DT168 A/C y DX012 1/2', () => {
  const w = tick(makeChurchWorld());
  assert.equal(w.mixes.length, 14);
  assert.deepEqual(w.d.problems, []);
  assert.equal(Object.keys(w.patch).length, 28);
  assert.equal(Object.values(w.d.outSignal).filter((o) => o.active && o.level > 0).length, 28);
  assert.ok(w.mixes.every((m) => m.stereo && m.color === '#509bff'));
  for (const [id, first, count] of [
    ['DTA', 1, 2],
    ['DTC', 3, 2],
    ['DX1', 5, 6],
    ['DX2', 11, 4],
  ]) {
    for (let i = 0; i < count; i++) {
      assert.equal(w.patch[id + ':out' + (2 * i + 1)], 'MIX' + (first + i) + ':L');
      assert.equal(w.patch[id + ':out' + (2 * i + 2)], 'MIX' + (first + i) + ':R');
    }
  }
  const unplugged = reduce(w, { type: 'patch/set', outKey: 'DTC:out4', bus: '' });
  assert.equal(unplugged.d.outSignal['DTC:out4'].issue, 'Sin asignar');
  assert.equal(unplugged.d.outSignal['DX2:out12'].issue, undefined);
  assert.ok(Object.values(makeChurchWorld(false).d.outSignal).every((o) => !o.active));
});
test('V11 aísla las fallas Dante, gigaACE y DX', () => {
  const w = tick(makeChurchWorld());
  const d = tick(fault(w, 'dante-down'));
  assert.deepEqual(
    d.inputs.filter((c) => c.meter).map((c) => c.num),
    [46, 50, 51],
  );
  assert.equal(d.d.outSignal['DTA:out1'].active, false);
  assert.equal(d.d.outSignal['DX2:out8'].active, true);
  const g = tick(fault(w, 'foh-split-down'));
  assert.deepEqual(
    g.inputs.filter((c) => !c.meter).map((c) => c.num),
    [46, 50, 51],
  );
  assert.equal(g.d.outSignal['DTC:out4'].active, true);
  const dx = fault(w, 'dx-cable-break');
  assert.equal(dx.d.outSignal['DTC:out4'].active, true);
  assert.equal(dx.d.outSignal['DX2:out8'].active, false);
});
test('V11 identifica toms y Shot por nombre aunque la numeración de REAPER difiera', async () => {
  const names = makeChurchWorld().inputs.map((c) => c.name);
  const r = await openRecording(
    ['01-TODO', '10-TOM 1', '11-TOM 1 TRIGGER', '45-VOX 4 ', '53-SHOT L', '54-SHOT R', '57-MIX L', '58-MIX R'].map((s) =>
      pcmFile(s + '-261115_1959.wav', [1, 2]),
    ),
    names,
  );
  assert.deepEqual(
    r.mapping.filter((i) => i >= 0),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(r.mapping.slice(8, 10), [1, 2]);
  assert.deepEqual(r.mapping.slice(-2), [4, 5]);
  assert.deepEqual(r.reference, [6, 7]);
  const duplicate = await openRecording([pcmFile('01-SHOT L.wav', [1, 2]), pcmFile('02-Shot_L.wav', [1, 2])], names);
  assert.equal(duplicate.mapping[51], -1);
});

test('El multitrack separa cada Ogg sin aceptar canales incompletos', () => {
  const raw = Uint8Array.of(5, 0, 0, 0, 4, 0, 0, 0, 79, 103, 103, 83, 7, 79, 103, 103, 83);
  const parts = splitBlock(raw.buffer, 2);
  assert.equal(parts[0].byteLength, 5);
  assert.equal(parts[1].byteLength, 4);
  assert.throws(() => splitBlock(raw.slice(0, -1).buffer, 2));
  assert.throws(() => splitBlock(raw.buffer, 1));
});
test('El índice se carga antes del audio y los bucles cortan el margen de Opus', async (t) => {
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    seen.push(url);
    if (url.endsWith('manifest.json'))
      return {
        url: 'https://example.org/multitrack/manifest.json',
        ok: true,
        headers: new Headers(),
        json: async () => ({
          version: 1,
          rate: 48000,
          frames: 384000,
          block: 192000,
          pad: 4800,
          names: ['53-SHOT L', '54-SHOT R'],
        }),
      };
    return new Response(Uint8Array.of(4, 0, 0, 0, 4, 0, 0, 0, 79, 103, 103, 83, 79, 103, 103, 83));
  });
  const session = await openShared('./multitrack/manifest.json', ['SHOT L', 'SHOT R'], new AbortController().signal);
  assert.deepEqual(session.mapping, [0, 1]);
  assert.equal(seen.length, 1);
  const ctx = { decodeAudioData: async () => ({ sampleRate: 48000, numberOfChannels: 1, length: 201600 }) };
  const reader = new StreamReader(ctx, session, [0, 1]);
  const first = await reader.read(191995, 192010, 191995);
  assert.equal(first.count, 5);
  assert.equal(first.offset, 196795);
  const last = await reader.read(192000, 192010, 191995);
  assert.equal(last.count, 10);
  assert.equal(last.offset, 4800);
  assert.equal(last.buffers.size, 2);
  await reader.read(191995, 192010, 191995);
  assert.equal(seen.length, 3);
  reader.close();
});
