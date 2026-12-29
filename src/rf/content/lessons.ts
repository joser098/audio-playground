import { reducer, type Fault } from '../model/reducer';
import { peer } from '../model/cabling';
import type { World } from '../model/types';
import { makeReadyWorld, makeWorld, upd } from '../model/world';
import { applyScenario } from '../model/scan';

export type Tab = 'front' | 'back' | 'stage' | 'wwb';
export interface Step {
  text: string;
  hint?: string;
  tab?: Tab;
  done: (w: World) => boolean;
}
export interface Lesson {
  id: string;
  title: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado';
  intro: string;
  start: () => World;
  steps: Step[];
  outro: string;
}

const ev = (w: World, k: string) => w.events[k] !== undefined;
/** pasó el mouse por algún control cuyo id empieza con `prefix` */
const seen = (w: World, prefix: string) => Object.keys(w.events).some((k) => k.startsWith(`seen:${prefix}`));
/** el evento a ocurrió después del evento b */
const after = (w: World, a: string, b: string) => w.events[a] !== undefined && w.events[a] >= (w.events[b] ?? Infinity);
const unplug = (w: World, ...ports: string[]): World => ({ ...w, cables: w.cables.filter((c) => !ports.includes(c.a) && !ports.includes(c.b)) });
const brk = (w: World, ...fs: Fault[]) => fs.reduce((x, f) => reducer(x, { type: 'break', fault: f }), w);

/** cantidad de problemas activos */
export function problemCount(w: World) {
  let n = 0;
  for (const d of Object.values(w.d.rx)) n += d.problems.length;
  for (const d of Object.values(w.d.iemTx)) n += d.problems.length;
  for (const d of Object.values(w.d.iemRx)) n += d.problems.length;
  return n;
}

export const LESSONS: Lesson[] = [
  {
    id: 'equipos',
    title: '¿Qué es cada cosa?',
    level: 'Básico',
    intro: 'Antes de tocar nada, conozcamos los equipos. Pasá el mouse por cada uno y leé el cuadro "¿Qué es esto?" de la derecha.',
    start: () => makeReadyWorld(),
    steps: [
      { text: 'Pasá el mouse por un receptor ULXD4Q (los dos primeros equipos del rack). Recibe 4 micrófonos inalámbricos cada uno.', tab: 'front', done: (w) => seen(w, 'ulxd4q.') },
      { text: 'Ahora por un transmisor de in-ear P10T (los 4 equipos del medio). Cada uno manda 2 mezclas de monitoreo por radio.', done: (w) => seen(w, 'p10t.') },
      { text: 'El último equipo del rack es el combinador PA821B: junta las 8 salidas de RF de los P10T en una sola antena. Pasá el mouse.', done: (w) => seen(w, 'pa421b.') },
      { text: 'De la bandeja de abajo, agarrá el VOX 1 (micrófono de mano ULXD2) y pasá el mouse por el dibujo.', done: (w) => seen(w, 'ulxd2.') },
      { text: 'Agarrá el HS: es un ULXD1, el transmisor de petaca (bodypack) que usa el pastor con el headset.', done: (w) => seen(w, 'ulxd1.') },
      { text: 'Agarrá el P10R-1: es el receptor de in-ear inalámbrico que el músico lleva en la cintura.', done: (w) => seen(w, 'p10r.') },
      { text: 'Agarrá el P9HW-1: es un in-ear con cable (lo usan la batería y el teclado, que no se mueven).', done: (w) => seen(w, 'p9hw.') },
      { text: 'Andá a "Rack (atrás)". A la derecha están las antenas. La negra con LED es la UA874: ACTIVA, recibe a los micrófonos. Pasá el mouse.', tab: 'back', done: (w) => seen(w, 'ua874') },
      { text: 'La blanca es la PA805SWB: PASIVA, transmite los in-ears. Pasá el mouse.', done: (w) => seen(w, 'pa805') },
      { text: 'En "Escenario" vas a ver dónde está cada antena y cada persona. Arrastrá la UA874-A un poco para ver cómo cambia la señal.', tab: 'stage', done: (w) => ev(w, 'posMoved') },
    ],
    outro: 'Los dos caminos: MICS → antena UA874 → receptor ULXD4Q → consola. IN-EARS → consola (aux) → P10T → combinador PA821B → antena PA805 → bodypack P10R+ (o P9HW por cable).',
  },
  {
    id: 'ulxd4q',
    title: 'Conocer el ULXD4Q',
    level: 'Básico',
    intro: 'Encendemos los receptores y recorremos su frente: canales, ganancia y menús.',
    start: () => makeWorld(),
    steps: [
      { text: 'Encendé el receptor RX1 (botón POWER a la derecha).', tab: 'front', done: (w) => w.rx[0].power },
      { text: 'Encendé también RX2.', tab: 'front', done: (w) => w.rx[1].power },
      { text: 'En RX1, presioná el botón cuadrado del canal RX1 para seleccionarlo: la pantalla muestra los datos de ese canal.', hint: 'Cada canal tiene un botón cuadrado (seleccionar) y abajo uno rectangular chico (SYNC).', done: (w) => w.rx[0].ui.screen === 'chan' && w.rx[0].ui.sel === 0 },
      { text: 'Subí la ganancia del canal 1 con ▲ hasta +6 dB o más.', done: (w) => w.rx[0].ch[0].gain >= 6 },
      { text: 'Empujá la rueda para abrir el menú del canal, entrá en EDIT NAME y cambiale el nombre (por ejemplo "VOX 1A"). Guardá con ENTER.', hint: 'Rueda: girar para elegir, empujar para entrar. En edición de texto, empujar avanza al siguiente carácter y ENTER guarda.', done: (w) => ev(w, 'rxNameChanged') },
      { text: 'Presioná EXIT hasta volver a la pantalla de inicio (4 filas) y empujá la rueda: se abre DEVICE UTILITIES.', done: (w) => ev(w, 'rxMenuOpen') && w.rx.some((r) => r.ui.screen === 'dev') },
    ],
    outro: 'Ya sabés moverte por el ULXD4Q: SEL para elegir canal, ▲▼ para la ganancia, rueda + ENTER/EXIT para los menús.',
  },
  {
    id: 'cableado',
    title: 'Entradas y salidas: el cableado',
    level: 'Básico',
    intro: 'Alguien desarmó parte del rack. Vamos a reconectar cada cosa entendiendo qué entra y qué sale de cada equipo.',
    start: () => unplug(makeReadyWorld(), 'RX1:xlr0', 'IEM1:in0', 'IEM1:rf0', 'RX1:net'),
    steps: [
      { text: 'Andá a "Rack (atrás)". El audio de cada mic SALE del receptor por XLR. Conectá "output 1" de RX1 a "IN 1" de la consola (clic en un conector y después en el otro).', tab: 'back', hint: 'Salida XLR (azul) → entrada XLR. Cada canal del ULXD4Q tiene su propia salida.', done: (w) => peer(w, 'RX1:xlr0') === 'CONSOLE:in0' },
      { text: 'Los in-ears van al revés: la mezcla SALE de la consola (AUX) y ENTRA al P10T. Conectá AUX 1 de la consola a "transmitter 1 inputs · L/CH1" del IEM1.', done: (w) => peer(w, 'IEM1:in0') === 'CONSOLE:aux0' },
      { text: 'La radio del P10T sale por "antenna 1 out" (BNC dorado). Conectala a "RF INPUT 1" del combinador PA821B.', hint: 'Los conectores dorados son de RF (BNC). Nunca se mezclan con audio.', done: (w) => peer(w, 'IEM1:rf0') === 'COMB:in0' },
      { text: 'Por último la red: conectá "Primary" de RX1 a un puerto libre del switch. Sin esto, Wireless Workbench no ve al receptor.', done: (w) => !!peer(w, 'RX1:net')?.startsWith('SWITCH') },
      { text: 'Revisá que no queden problemas (panel de Diagnóstico vacío) y que el líder tenga señal en su in-ear.', tab: 'front', done: (w) => w.now > 1500 && problemCount(w) === 0 },
    ],
    outro: 'Regla: audio en XLR (salida → entrada), RF en BNC (dorado), red en RJ45 (verde). Mics: salen del receptor hacia la consola. In-ears: salen de la consola hacia el P10T.',
  },
  {
    id: 'antenas',
    title: 'Antenas: bias y cascada',
    level: 'Intermedio',
    intro: 'Hoy algunos micrófonos no andan. Alguien tocó el rack: falta la cascada a RX2 y el bias de RX1 está apagado.',
    start: () => brk(makeReadyWorld(), 'bias-off', 'cascade'),
    steps: [
      { text: 'Mirá el frente: ningún LED A/B en azul. Pasá el mouse por los LEDs de antena para entender qué significan.', tab: 'front', done: (w) => w.now > 3000 },
      { text: 'Andá a "Rack atrás" y conectá RF CASCADE A de RX1 a ANTENNA A de RX2.', tab: 'back', done: (w) => peer(w, 'RX1:cascA') === 'RX2:antA' },
      { text: 'Conectá también RF CASCADE B de RX1 a ANTENNA B de RX2.', done: (w) => peer(w, 'RX1:cascB') === 'RX2:antB' },
      { text: 'Las UA874 son antenas activas: necesitan ANTENNA BIAS. En RX1: empujá la rueda (DEVICE UTILITIES) → RF → ANTENNA BIAS → ON.', tab: 'front', hint: 'El indicador BIAS en "Rack atrás" muestra si está entregando 12 V.', done: (w) => w.rx[0].util.bias },
      { text: 'Comprobá que todos los micrófonos encendidos tengan LEDs azules.', done: (w) => ['RX1:0', 'RX1:1', 'RX1:2', 'RX1:3', 'RX2:0', 'RX2:1', 'RX2:2', 'RX2:3'].every((k) => w.d.rx[k]?.linked) },
    ],
    outro: 'Regla: antena activa = BIAS encendido en el receptor que la alimenta. Y con cascada, el primer receptor tiene que estar prendido para que el segundo reciba.',
  },
  {
    id: 'scan-sync',
    title: 'Scan y sync de un micrófono',
    level: 'Intermedio',
    intro: 'El flujo básico de cada domingo: buscar frecuencias libres en el receptor y pasarlas al transmisor por IR.',
    start: () => {
      const w = makeWorld();
      return { ...w, rx: w.rx.map((r) => ({ ...r, power: true })) };
    },
    steps: [
      { text: 'En RX1 presioná SCAN. Dejá elegido GROUP SCAN (con la rueda cambiás entre CHANNEL y GROUP) y presioná SCAN de nuevo para iniciar.', tab: 'front', done: (w) => ev(w, 'scanStart') },
      { text: 'Cuando termine, presioná ENTER para hacer deploy del grupo a los 4 canales.', done: (w) => ev(w, 'scanDeployed') },
      { text: 'De la bandeja, agarrá el VOX 1 (Beta 58A del líder).', done: (w) => w.held === 'VOX1' },
      { text: 'Encendelo con su botón de power.', done: (w) => !!w.utx.find((t) => t.id === 'VOX1')?.power },
      { text: 'Hacé clic en la ventana IR de RX1 (la franja vertical a la izquierda del LCD) para alinear el micrófono.', done: (w) => w.ir?.unit === 'RX1' },
      { text: 'En RX1, presioná el botón SYNC del canal RX1 (el rectángulo chico debajo del botón cuadrado).', done: (w) => ev(w, 'syncOk') && Math.abs(w.utx[0].freq - w.rx[0].ch[0].freq) < 0.001 },
      { text: 'En "Escenario", seleccioná al Líder y hacé que cante. Mirá cómo se mueve el medidor de audio de RX1.', tab: 'stage', done: (w) => (w.d.rx['RX1:0']?.audio ?? -100) > -60 },
    ],
    outro: 'Eso es todo el flujo: SCAN → deploy → transmisor encendido → alinear IR → SYNC del canal. Si después cambiás la frecuencia en el receptor, hay que volver a hacer SYNC.',
  },
  {
    id: 'sync-iem',
    title: 'Sync de in-ears (P10T → P10R+)',
    level: 'Intermedio',
    intro: 'El líder no escucha nada: su bodypack P10R-1 quedó en otra frecuencia. Hay que pasarle la del transmisor por IR.',
    start: () => upd(makeReadyWorld(), 'p10r', 'PR1', (r) => ({ ...r, freq: 520.4, group: 0, channel: 0, name: '' })),
    steps: [
      { text: 'De la bandeja, agarrá el P10R-1 del líder. Fijate en su pantalla: la frecuencia no coincide con la del IEM1 canal 1.', tab: 'front', done: (w) => w.held === 'PR1' },
      { text: 'Si está apagado, encendelo (clic en la perilla de volumen).', done: (w) => !!w.p10r.find((r) => r.id === 'PR1')?.power },
      { text: 'Hacé clic en la ventana IR "sync" del IEM1 (el rectángulo oscuro debajo de la marca) para alinear el bodypack.', done: (w) => w.ir?.unit === 'IEM1' },
      { text: 'En el canal 1 del IEM1, presioná la tecla "Sync" (al lado de su pantalla) y confirmá SYNC con ENTER.', hint: 'En el P10T el SYNC se hace desde el menú del canal, no con un botón aparte como en el ULXD4Q.', done: (w) => ev(w, 'iemSyncOk') && w.p10r[0].freq === w.iem[0].ch[0].freq },
      { text: 'Comprobá que se encendió el LED azul de RF del P10R-1: ya recibe la mezcla.', done: (w) => !!w.d.iemRx['PR1']?.rfLed },
    ],
    outro: 'Mics: el SYNC va del receptor al transmisor (botón SYNC del canal). In-ears: del P10T al bodypack (tecla Sync → SYNC). En los dos casos: equipos enfrentados por IR y encendidos.',
  },
  {
    id: 'combinador',
    title: 'In-ears: del P10T al músico',
    level: 'Intermedio',
    intro: 'El líder dice que no escucha nada en sus in-ears y el bajista escucha distorsionado.',
    start: () => {
      let w = brk(makeReadyWorld(), 'comb-off', 'iem-input');
      w = { ...w, env: { ...w.env, music: true } };
      return upd(w, 'p10r', 'PR1', (r) => ({ ...r, power: false }));
    },
    steps: [
      { text: 'Mirá el PA821B: no tiene ningún LED encendido. Encendelo.', tab: 'front', done: (w) => w.comb.power },
      { text: 'El canal 1 de IEM1 marca CLIP. Abrí el menú Audio de ese canal (2ª tecla "navigate" al lado de su pantalla) y cambiá INPUT a +4 dBu.', hint: 'Tecla Audio → rueda hasta INPUT → empujar → girar → enter.', done: (w) => w.iem[0].ch[0].input === '+4 dBu' },
      { text: 'Agarrá el P10R-1 del líder y encendelo (clic en la perilla de volumen).', done: (w) => !!w.p10r[0].power },
      { text: 'Verificá que el LED de RF azul del bodypack se encienda (recibe señal).', done: (w) => !!w.d.iemRx['PR1']?.rfLed },
    ],
    outro: 'Cadena del in-ear: consola (aux) → entrada del P10T (nivel bien ajustado) → RF → combinador encendido → antena PA805 → bodypack en la misma frecuencia.',
  },
  {
    id: 'wwb-inventario',
    title: 'Workbench 1: inventario',
    level: 'Avanzado',
    intro: 'Wireless Workbench ve a todos los equipos que están en la red. Empezamos por el inventario: qué hay, cómo se llama cada canal y dónde está.',
    start: () => makeReadyWorld(),
    steps: [
      { text: 'En "Wireless Workbench" → Inventory, hacé clic en la fila del VOX 1 para ver sus propiedades a la derecha (Item properties).', tab: 'wwb', done: (w) => w.wwb.selected === 'RX1:0' },
      { text: 'Presioná "Identify": la pantalla del RX1 titila en el rack. Sirve para encontrar el equipo correcto.', done: (w) => ev(w, 'wwbIdentify') },
      { text: 'Cambiá el nombre de un canal: doble clic sobre el nombre en la tabla (o en Item properties → Channel name) y Enter.', hint: 'Hasta 8 caracteres, como en la pantalla del equipo.', done: (w) => ev(w, 'wwbRemote-name') },
      { text: 'Pasá a "Monitor": cada canal tiene su tira con RF, audio, batería y alertas.', done: (w) => ev(w, 'wwb-monitor') },
    ],
    outro: 'El inventario es la lista de lo que está en red. Si un equipo no aparece: revisá que esté encendido y con cable de red al switch.',
  },
  {
    id: 'wwb-coord',
    title: 'Workbench 2: coordinar el domingo',
    level: 'Avanzado',
    intro: 'Empezó a transmitir un canal de TV nuevo (el 26) justo encima de varios mics. Vamos a hacer la coordinación completa: inventario → coordinación → scan → calcular → analizar → deploy → sync.',
    start: () => applyScenario(makeReadyWorld(), 'tv'),
    steps: [
      { text: 'En "Wireless Workbench" → Frequency coordination: a la derecha, Add frequencies → "Select frequencies from inventory…" → "Add 16 frequencies".', tab: 'wwb', done: (w) => w.wwb.wsKeys.length >= 16 },
      { text: 'Tomá un scan ("Scan with 1 source"). Mirá cómo la curva va creciendo pasada a pasada. Esperá a que termine.', hint: 'Lo ideal es escanear con los transmisores propios apagados; si no, aparecen como señales "ocupadas".', done: (w) => !!w.wwb.scan },
      { text: 'Abajo del plot, el canal de TV 26 quedó en rojo (excluido). Presioná Calculate, compará las opciones y elegí una.', done: (w) => ev(w, 'wwbCalc') && !!w.wwb.plan },
      { text: 'Presioná Analyze: todas las frecuencias tienen que dar ✔ Compatible.', done: (w) => after(w, 'wwbAnalyze', 'wwbCalc') },
      { text: 'Presioná "Assign and deploy" y confirmá con Deploy: las frecuencias nuevas se mandan a los receptores y P10T.', done: (w) => w.wwb.deployedAt > 0 },
      { text: 'Los transmisores siguen en la frecuencia vieja. En "Rack (frente)": agarrá el VOX 1, clic en la ventana IR de RX1 y presioná SYNC del canal 1.', tab: 'front', done: (w) => after(w, 'syncOk', 'wwbDeploy') && !!w.d.rx['RX1:0']?.linked },
      { text: 'Ahora el in-ear del líder: agarrá el P10R-1, alinealo con la ventana IR del IEM1 y hacé tecla Sync → SYNC en el canal 1.', done: (w) => after(w, 'iemSyncOk', 'wwbDeploy') && !!w.d.iemRx['PR1']?.rfLed },
    ],
    outro: 'Ese es el flujo completo de Workbench. Un domingo real se sincronizan TODOS los transmisores y bodypacks después del deploy. Tip: guardá el show (File → Save show).',
  },
  {
    id: 'diagnostico',
    title: 'Diagnóstico: ¿qué se rompió?',
    level: 'Avanzado',
    intro: 'Todo estaba funcionando y algo se rompió. Usá los LEDs, las pantallas y Workbench para encontrarlo y arreglarlo. (Cada vez que empieces, la falla es distinta.)',
    start: () => {
      const faults: Fault[] = ['bias-off', 'cable-antA', 'cascade', 'comb-off', 'dup-freq', 'iem-input', 'encryption', 'rf-off', 'ua-gain'];
      const f = faults[Math.floor(Math.random() * faults.length)];
      const w = makeReadyWorld();
      return brk({ ...w, env: { ...w.env, music: true } }, f);
    },
    steps: [
      { text: 'Buscá la falla. Mirá el panel de Diagnóstico de la derecha sólo si te trabás.', tab: 'front', done: (w) => w.now > 2000 && problemCount(w) === 0 },
    ],
    outro: '¡Bien! Mientras más fallas resuelvas, más rápido las vas a encontrar un domingo real.',
  },
];
