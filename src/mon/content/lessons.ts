import { monPeer } from '../model/cabling';
import { monReducer, type MonFault } from '../model/reducer';
import type { MonTab, MonWorld } from '../model/types';
import { makeBlankMonWorld, makeReadyMonWorld } from '../model/world';

export interface MonStep {
  text: string;
  hint?: string;
  tab?: MonTab;
  done: (w: MonWorld, tab: MonTab) => boolean;
}

export interface MonLesson {
  id: string;
  title: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado';
  intro: string;
  start: () => MonWorld;
  steps: MonStep[];
  outro: string;
}

const brk = (w: MonWorld, ...fs: MonFault[]) => fs.reduce((x, f) => monReducer(x, { type: 'break', fault: f }), w);
const badCount = (w: MonWorld) => w.d.problems.filter((p) => p.severity === 'bad').length;

export const MON_LESSONS: MonLesson[] = [
  {
    id: 'mon-equipos',
    title: 'Conocer el sistema de Monitores',
    level: 'Básico',
    intro:
      'Recorré las 3 vistas: consola dLive S5000, MixRack DM0 con sus placas (Dante 128×128 y gigaACE) y los 2 DX012 en cascada.',
    start: () => makeReadyMonWorld(),
    steps: [
      {
        text: 'En el banco central, presioná Mix en AUX 1 (Líder).',
        tab: 'surface',
        hint: 'Buscá la tecla entre Sel y PAFL. Arriba de la consola vas a ver el nombre del destino.',
        done: (w) => w.surface.mixModeId === 'MIX1',
      },
      {
        text: 'Subí el fader de Vox2 hasta −4,5 dB o más en la mezcla del líder.',
        done: (w) => w.surface.mixModeId === 'MIX1' && w.inputs[1].sends.MIX1 >= 68,
      },
      {
        text: 'Andá a la pestaña "Rack DM0 y DX012" y revisá las dos placas instaladas (Port 1: Dante 128×128, Port 2: gigaACE) y los dos DX012.',
        done: (_, tab) => tab === 'rack',
      },
      {
        text: 'Abrí "I/O Patch" para ver qué mezcla sale por cada XLR físico de los dos DX012.',
        done: (_, tab) => tab === 'patch',
      },
    ],
    outro:
      'Recordá la arquitectura: la S5000 es solo control; el audio vive en el DM0, entra por Dante / gigaACE y sale por los 2 DX012 en cascada.',
  },
  {
    id: 'mon-link',
    title: 'Conectar S5000 ↔ DM0 (gigaACE redundante)',
    level: 'Básico',
    intro: 'El MixRack y la consola están encendidos pero desconectados. Establecé el enlace gigaACE con redundancia.',
    start: () => brk(makeReadyMonWorld(), 'gace-drop-all'),
    steps: [
      {
        text: 'En "Rack DM0 y DX012", conectá S5000 gigaACE A → DM0 gigaACE A (clic en un puerto y después en el otro).',
        tab: 'rack',
        hint: 'Los puertos violetas son gigaACE (EtherCon).',
        done: (w) => monPeer(w, 'S5000:gaceA') === 'DM0:gaceA',
      },
      {
        text: 'Ahora conectá el cable redundante: S5000 gigaACE B → DM0 gigaACE B.',
        done: (w) => monPeer(w, 'S5000:gaceB') === 'DM0:gaceB',
      },
      {
        text: 'Verificá que el estado del enlace S5000 ↔ DM0 marque A+B OK en verde.',
        done: (w) => w.d.surfaceStatus === 'redundant',
      },
    ],
    outro: 'Con A y B conectados, si alguien patea un cable en pleno show, la consola sigue viva sin corte de audio.',
  },
  {
    id: 'mon-cascade',
    title: 'DX012 en cascada: cableado y switch',
    level: 'Intermedio',
    intro:
      'Los últimos in-ears (DX012 #2) no tienen señal. Revisá tanto el cableado como el switch físico Cascade / Redundant.',
    start: () => brk(makeReadyMonWorld(), 'dx1-redundant', 'dx-cable-break'),
    steps: [
      {
        text: 'En "Rack DM0 y DX012", mirá el switch Cascade/Redundant del DX012 #1 y pasalo a CASCADE.',
        tab: 'rack',
        hint: 'En modo Redundant, el puerto DX-B espera volver al DM0 y no deja encadenar el segundo expansor.',
        done: (w) => w.dx[0]?.mode === 'CASCADE',
      },
      {
        text: 'Conectá el cable de cascada: DX012 #1 (DX B) → DX012 #2 (DX A).',
        done: (w) => monPeer(w, 'DX1:dxB') === 'DX2:dxA',
      },
      {
        text: 'Comprobá que se encienda Ready en ambos DX012.',
        done: (w) => w.dx.every((x) => w.d.dx[x.id]?.linked),
      },
    ],
    outro: 'En esta cascada, DX A recibe la conexión del DM0. DX B del primer expansor va al DX A del segundo.',
  },
  {
    id: 'mon-aes',
    title: 'Salidas Analog vs AES3 en DX012',
    level: 'Intermedio',
    intro:
      'Los in-ears conectados a las salidas 5–8 del DX012 #1 no reciben audio analógico: alguien tocó el switch físico del expansor.',
    start: () => brk(makeReadyMonWorld(), 'dx1-aes'),
    steps: [
      {
        text: 'En el rack, identificá el bloque 5–8 del DX012 #1. Pasá el mouse sobre su selector Line Out / AES Out.',
        tab: 'rack',
        done: (w) => w.events.aesInspected !== undefined || w.dx[0].out5_8 === 'ANALOG',
      },
      {
        text: 'En el DX012 #1, pasá el switch de Outputs 5–8 de AES Out a Line Out.',
        done: (w) => w.dx[0]?.out5_8 === 'ANALOG',
      },
    ],
    outro:
      'Salidas 1–4 siempre son analógicas; 5–8 y 9–12 se conmutan. Para alimentar los P10T y P9HW por XLR, dejalas en ANALOG.',
  },
  {
    id: 'mon-start-zero',
    title: 'Armar el rack de monitores desde cero',
    level: 'Avanzado',
    intro:
      'Todo apagado y desconectado. Encendé, vinculá S5000↔DM0, armá la cascada de los 2 DX012 y dejá las placas Dante y gigaACE online.',
    start: () => makeBlankMonWorld(),
    steps: [
      {
        text: 'Encendé al menos una fuente del DM0 (PSU A y/o B) y de la S5000.',
        tab: 'rack',
        done: (w) => (w.dm0.powerA || w.dm0.powerB) && (w.surface.powerA || w.surface.powerB),
      },
      { text: 'Conectá S5000 ↔ DM0 (gigaACE A y B).', done: (w) => w.d.surfaceStatus === 'redundant' },
      {
        text: 'En cada DX012, usá Ver dorso para encenderlo. Volvé al frente y conectá DX1 del DM0 a DX A del primero y su DX B a DX A del segundo.',
        done: (w) => monPeer(w, 'DX1:dxA') === 'DM0:dx1' && w.dx.every((x) => w.d.dx[x.id]?.linked),
      },
      {
        text: 'Conectá la placa Dante (Primary y Secondary) al switch Dante y la placa gigaACE (Port A y B) a FOH (A y B).',
        done: (w) => w.d.dantePrimary && w.d.danteSecondary && w.d.gacePortA && w.d.gacePortB,
      },
      {
        text: 'Uní CONTROL de Dante con CTRL de la laptop. Comprobá que no queden errores graves.',
        done: (w) => w.d.danteControl && badCount(w) === 0,
      },
      {
        text: 'Esperá a que el DM0 indique Ready o usá Adelantar para terminar el arranque.',
        done: (w) => w.d.ready && w.d.clockLocked && badCount(w) === 0,
      },
    ],
    outro:
      '¡Perfecto! Ya tenés control, entradas y salidas. En el escenario real también se comprueban el reloj, el patch y cada línea.',
  },
  {
    id: 'mon-send',
    title: 'Un poco más de voz en el bajo',
    level: 'Básico',
    intro:
      'El bajista necesita más voz del líder en sus dos oídos. Ajustá solo su auxiliar y controlá el resultado con PAFL.',
    start: makeReadyMonWorld,
    steps: [
      { text: 'Activá Mix en AUX 3 (Bajo).', tab: 'surface', done: (w) => w.surface.mixModeId === 'MIX3' },
      {
        text: 'Subí Vox1 hasta 0 dB en el envío al bajo.',
        hint: 'Doble clic en el fader para llevarlo a unidad.',
        done: (w) => w.inputs[0].sends.MIX3 === 75,
      },
      {
        text: 'Elegí PAN entre los dos primeros bancos. Mové la perilla de Vox1 hacia la izquierda.',
        hint: 'Arrastrá hacia abajo o usá la rueda. L indica izquierda.',
        done: (w) => (w.inputs[0].sendPan.MIX3 ?? 0) < 0,
      },
      { text: 'Volvé al centro (C) para equilibrar ambos oídos.', done: (w) => w.inputs[0].sendPan.MIX3 === 0 },
      { text: 'Pulsá PAFL en AUX 3 y mirá el medidor doble de la derecha.', done: (w) => w.mixes[2].pafl },
      {
        text: 'Pulsá Clear y volvé a la mezcla principal con Main.',
        done: (w) => !w.surface.mixModeId && ![...w.inputs, ...w.mixes].some((c) => c.pafl),
      },
    ],
    outro: 'Cada auxiliar tiene sus propios niveles y paneos. La escucha PAFL se representa con medidores.',
  },
  {
    id: 'mon-patch',
    title: 'Recuperar el oído derecho',
    level: 'Intermedio',
    intro: 'El teclado recibe solo el lado izquierdo. Revisá la salida física del segundo expansor.',
    start: () => {
      const w = makeReadyMonWorld();
      return { ...w, patch: { ...w.patch, 'DX2:out4': '' } };
    },
    steps: [
      {
        text: 'Elegí DX012 #2 y asigná P9HW Tecl R a la salida física 04.',
        tab: 'patch',
        hint: 'El segundo expansor empieza en DX 17. El XLR 4 corresponde a DX 20.',
        done: (w) => w.patch['DX2:out4'] === 'MIX8:R' && w.patch['DX2:out3'] === 'MIX8:L',
      },
      {
        text: 'En la superficie, pulsá Sel en AUX 8 (Tecl) para ver los dos medidores.',
        tab: 'surface',
        done: (w) => w.surface.mixSelected && w.surface.selectedMix === 'MIX8' && w.d.outSignal['DX2:out4'].active,
      },
    ],
    outro: 'Una mezcla estéreo requiere las dos asignaciones. Comprobá siempre el número de expansor y el lado L o R.',
  },
  {
    id: 'mon-pre',
    title: 'Un envío independiente del fader',
    level: 'Intermedio',
    intro: 'Cuando bajás la voz principal también baja en el in-ear de Voz 2. Pasá ese envío a pre-fader.',
    start: () => monReducer(makeReadyMonWorld(), { type: 'ch/post', chId: 'IN1', mixId: 'MIX2' }),
    steps: [
      {
        text: 'Con Vox1 seleccionado, abrí Routing a la derecha.',
        tab: 'surface',
        done: (w) => !w.surface.mixSelected && w.surface.selectedCh === 'IN1' && w.surface.rightScreen === 'routing',
      },
      {
        text: 'Ampliá la pantalla derecha con un clic. En IEM Voz 2, cambiá POST a PRE y dejá el envío en ON. Volvé con Esc.',
        done: (w) => !w.inputs[0].post.MIX2 && !w.inputs[0].sendMute.MIX2,
      },
      {
        text: 'En la mezcla principal, bajá el fader de Vox1 al mínimo. Mirá que su envío mantiene el nivel en Routing.',
        done: (w) => !w.surface.mixModeId && w.inputs[0].fader === 0,
      },
      {
        text: 'Volvé a 0 dB haciendo doble clic en el fader.',
        done: (w) => w.inputs[0].fader === 75 && !w.inputs[0].post.MIX2 && !w.inputs[0].sendMute.MIX2,
      },
    ],
    outro: 'PRE toma la señal antes del fader. Mute sigue afectando a todos los envíos del canal.',
  },
  {
    id: 'mon-dca',
    title: 'Las voces tienen señal pero no se oyen',
    level: 'Intermedio',
    intro: 'Las cinco voces muestran nivel y están asignadas. Los músicos dejaron de recibirlas al mismo tiempo.',
    start: () => monReducer(makeReadyMonWorld(), { type: 'dca/mute', id: 'DCA1' }),
    steps: [
      {
        text: 'Identificá el indicador DCA en las voces. En el banco 3, abrí Sel de DCA1 para revisar sus integrantes.',
        tab: 'surface',
        done: (w) => w.surface.dcaSelected === 'DCA1' && w.surface.rightScreen === 'routing',
      },
      {
        text: 'Sacá el Mute de DCA1 sin cambiar los cinco canales asignados.',
        done: (w) =>
          !w.dcas[0].mute &&
          w.dcas[0].members.length === 5 &&
          w.inputs.slice(0, 5).every((c) => w.dcas[0].members.includes(c.id) && !c.mute),
      },
      { text: 'Activá PAFL en AUX 1 (Líder) y revisá los dos niveles.', done: (w) => w.mixes[0].pafl && !w.dcas[0].mute },
    ],
    outro: 'Un mute de grupo puede afectar varios in-ears aunque los medidores de entrada sigan mostrando señal.',
  },
  {
    id: 'mon-phones',
    title: 'Hay mezcla, pero el in-ear no suena',
    level: 'Intermedio',
    intro:
      'El auxiliar del bajo tiene señal. Usá Phones para localizar la falla entre el DM0 y la salida analógica del primer DX012.',
    start: () => brk(makeReadyMonWorld(), 'dx1-aes'),
    steps: [
      {
        tab: 'rack',
        text: 'Hacé clic en XLR 5 del DX012 #1 y activá PAFL Aux 3 en el detalle de salida.',
        done: (w) => w.mixes[2].pafl,
      },
      {
        text: 'Conectá los auriculares al jack Phones del DM0 y subí el nivel hasta ver señal en L y R.',
        done: (w) =>
          w.d.ready &&
          w.d.clockLocked &&
          w.dm0.phonesConnected &&
          w.dm0.phonesLevel > 0 &&
          w.mixes[2].pafl &&
          w.mixes[2].left > 0 &&
          w.mixes[2].right > 0,
      },
      {
        text: 'Revisá el selector 5–8 y recuperá la señal de línea en las salidas 5 y 6.',
        done: (w) =>
          w.dx[0].out5_8 === 'ANALOG' && w.d.outSignal['DX1:out5'].level > 0 && w.d.outSignal['DX1:out6'].level > 0,
      },
      {
        text: 'Desactivá PAFL y bajá Phones a cero.',
        done: (w) =>
          w.dm0.phonesLevel === 0 && ![...w.inputs, ...w.mixes].some((c) => c.pafl) && w.d.outSignal['DX1:out5'].active,
      },
    ],
    outro:
      'La escucha del auxiliar se toma antes del DX012. Si PAFL tiene señal, revisá el patch y el formato de la salida física.',
  },
  {
    id: 'mon-clock',
    title: 'Recuperar el reloj del DM0',
    level: 'Intermedio',
    intro:
      'En este ejercicio el MixRack sigue un reloj externo. Hay control de la consola, pero el DM0 indica que perdió sincronía.',
    start: () =>
      monReducer(monReducer(makeReadyMonWorld(), { type: 'clock/rate', rate: 48 }), { type: 'dm0/clock', src: 'WORDCLOCK' }),
    steps: [
      {
        tab: 'rack',
        text: 'Uní OUT del generador Word Clock con IN del DM0. El filtro Wordclock te ayuda a seguir el cable.',
        done: (w) => monPeer(w, 'DM0:wcIn') === 'CLOCK:wcOut',
      },
      {
        text: 'En el generador elegí 96 kHz. Mantené Wordclock como fuente del DM0 y comprobá que vuelva la señal.',
        done: (w) => w.dm0.clockSource === 'WORDCLOCK' && w.d.clockLocked && w.d.outSignal['DX1:out1'].level > 0,
      },
      {
        text: 'Volvé a Internal en el DM0 y retirale el cable BNC.',
        done: (w) => w.dm0.clockSource === 'INTERNAL' && w.d.clockLocked && !monPeer(w, 'DM0:wcIn'),
      },
    ],
    outro:
      'El cable y la frecuencia importan. La práctica usa una referencia de 96 kHz y simula silencio durante la pérdida de sincronía.',
  },
  {
    id: 'mon-backup',
    title: 'Probar el respaldo DX y recuperar la cascada',
    level: 'Avanzado',
    intro:
      'En este ejercicio vas a usar el segundo cable para respaldar el primer expansor. Mientras tanto, el segundo DX012 quedará sin enlace.',
    start: () => brk(makeReadyMonWorld(), 'dx-cable-break'),
    steps: [
      {
        tab: 'rack',
        text: 'En el primer DX012 elegí Redundant y conectá su DX B al puerto DX 2 del DM0.',
        done: (w) =>
          w.dx[0].mode === 'REDUNDANT' && w.d.dx.DX1.linkA && w.d.dx.DX1.linkB && w.d.outSignal['DX1:out1'].active,
      },
      {
        text: 'Retirá el cable del puerto DX 1 del DM0. Verificá que siga saliendo señal por el primer expansor.',
        done: (w) => !monPeer(w, 'DM0:dx1') && w.d.dx.DX1.linkB && w.d.outSignal['DX1:out1'].level > 0,
      },
      {
        text: 'Reconectá DX 1 del DM0 al DX A del primer expansor y quitá el cable de respaldo del DX B.',
        done: (w) => monPeer(w, 'DM0:dx1') === 'DX1:dxA' && !monPeer(w, 'DX1:dxB'),
      },
      {
        text: 'Elegí Cascade y conectá DX B del primero al DX A del segundo.',
        done: (w) => w.dx.every((dx) => dx.mode === 'CASCADE' && w.d.dx[dx.id].linked) && w.d.outSignal['DX2:out1'].active,
      },
    ],
    outro: 'El puerto DX B puede respaldar el enlace A o llevar señal al segundo equipo, según la posición del selector.',
  },
];
