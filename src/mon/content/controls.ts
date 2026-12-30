export interface MonCtlInfo {
  t: string;
  d: string;
  tip?: string;
}

export const MON_CONTROLS: Record<string, MonCtlInfo> = {
  's5000.unit': {
    t: 'Allen & Heath dLive S5000',
    d: 'Superficie de control de 28 faders motorizados (3 bancos × 6 capas = 168 tiras) con doble pantalla táctil Harmony UI de 12". El audio real se procesa en el MixRack DM0.',
    tip: 'Si se corta el cable gigaACE entre la S5000 y el DM0, la consola pierde control pero el audio en el DM0 sigue pasando.',
  },
  's5000.left': {
    t: 'Pantalla izquierda (Harmony UI)',
    d: 'Dedicada al procesamiento del canal seleccionado: ganancia, +48V, Pad, HPF, LPF, puerta de ruido, EQ de cuatro bandas y compresor. Los controles de preamplificador están simplificados.',
  },
  's5000.right': {
    t: 'Pantalla derecha (Sistema / I/O)',
    d: 'En System ↗ podés revisar el estado del DM0 y las placas, ver los medidores, guardar una escena y editar envíos en Routing. En I/O activá Patch para cambiar salidas.',
  },
  's5000.dca': {
    t: 'DCA · Control de grupo',
    d: 'Sel muestra los integrantes en Routing. El fader controla los envíos POST del grupo. Mute también silencia los PRE. Cada entrada conserva su propio ajuste.',
    tip: 'Si un canal indica DCA, revisá los grupos silenciados en el banco 3.',
  },
  's5000.sel': {
    t: 'Sel · Seleccionar',
    d: 'En una entrada, Sel muestra su procesamiento a la izquierda. En un auxiliar muestra su destino, nivel y medidores L/R. Routing sigue tu selección.',
  },
  's5000.meters': {
    t: 'Medidor y reducción de ganancia',
    d: 'La barra larga indica señal. La corta indica cuánto está reduciendo el compresor. El punto rojo marca picos altos.',
  },
  's5000.rotary': {
    t: 'Strip Rotary · Perilla del canal',
    d: 'Seleccioná GAIN, PAN, SEND o HPF entre los bancos 1 y 2. Con PAN y un auxiliar activo ajustás el balance de ese envío.',
    tip: 'Arrastrá verticalmente o usá la rueda. Con la perilla enfocada, las flechas permiten ajustes finos.',
  },
  's5000.routing': {
    t: 'Routing · Asignación por envío',
    d: 'ON incluye esa entrada en el auxiliar. PRE es independiente del fader principal. En POST el fader principal también modifica el envío.',
    tip: 'Para quitar una voz de un solo in-ear, apagá ON en esa combinación.',
  },
  's5000.keys': {
    t: 'SoftKeys',
    d: 'Las teclas activan Mix de los auxiliares 1 a 8. En la V11, cambiá el banco 2 a la capa B para acceder a los auxiliares 9 a 14. Volvé a tocar la tecla activa para salir.',
  },
  's5000.mute': {
    t: 'Mute · Silencio',
    d: 'Mute en una entrada la silencia en todas las mezclas, incluso en PRE. En un auxiliar silencia solo ese destino.',
  },
  's5000.layer': {
    t: 'Bancos y capas',
    d: 'Cada banco cambia de capa por separado. Un canal puede aparecer en varias posiciones y conservar sus ajustes.',
  },
  's5000.eq': {
    t: 'PEQ · Ecualizador',
    d: 'Arrastrá los puntos de las cuatro bandas para ajustar frecuencia y ganancia. Debajo de cada banda podés cambiar su ancho en octavas.',
  },
  's5000.mixbtn': {
    t: 'Botón MIX (Sends on Fader)',
    d: 'Mix en un auxiliar muestra cuánto aporta cada entrada. Mix en una entrada muestra cuánto va a cada auxiliar. En modo SEND los envíos se ajustan con perillas.',
    tip: 'Presioná de nuevo MIX para volver a los niveles principales.',
  },
  's5000.pafl': {
    t: 'PAFL (Pre/After Fade Listen)',
    d: 'Selecciona una entrada o mezcla para comprobarla sin afectar a los músicos. En esta práctica se visualiza en el medidor doble, sin audio.',
  },
  's5000.fader': {
    t: 'Fader motorizado',
    d: 'En modo normal ajusta el nivel del canal. Cuando un MIX está activo (Sends on Fader), ajusta cuánto de ese instrumento/voz va a ese in-ear.',
  },
  'dm0.unit': {
    t: 'dLive DM0 MixRack (4U)',
    d: 'Núcleo de procesamiento XCVI a 96 kHz. No tiene entradas ni salidas XLR físicas: todo entra y sale por sus 3 I/O Ports (128×128) y sus puertos DX Link.',
    tip: 'Power 1 y Power 2 corresponden a las fuentes A y B. Con Ver frente podés revisar sus indicadores y la luz Ready.',
  },
  'dm0.phones': {
    t: 'DM0 · Phones',
    d: 'Elegí PAFL en la consola o en el detalle de una salida. Conectá auriculares con un clic en el jack y girá la perilla para comprobar los niveles L y R simulados.',
    tip: 'El volumen de Phones solo afecta tu escucha. El PAFL de un auxiliar se toma antes del DX012.',
  },
  'dm0.clock': {
    t: 'Audio Sync · 96 kHz',
    d: 'Internal usa el reloj propio del DM0. Dante y gigaACE siguen la placa elegida. Para Wordclock conectá el OUT del generador a Word Clock IN y elegí 96 kHz.',
    tip: 'En esta práctica se silencian las salidas sin sincronía. Podés volver a Internal para recuperar el reloj local.',
  },
  'dm0.gace': {
    t: 'gigaACE Link (Surface A/B)',
    d: 'Enlace Gigabit propietario de baja latencia entre el DM0 y la superficie S5000. Con ambos cables (A y B) tenés redundancia instantánea.',
  },
  'dm0.dx': {
    t: 'DX Links (DX1–DX4)',
    d: 'Puertos Fast Ethernet (32×32 ch @ 96 kHz por par) para conectar expansores como el DX012.',
    tip: 'En modo cascada, el DM0 DX1 alimenta al DX012 #1 (DX-A), y desde su DX-B sale al DX012 #2 (DX-A).',
  },
  'card.dante': {
    t: 'Placa M-DL-DANT128 (Dante 128×128)',
    d: 'En el I/O Port 1 del DM0. Lleva 128×128 canales por red Dante (Primary/Secondary redundantes) más un puerto Control Network RJ45 para Dante Controller.',
    tip: 'El puerto Control Network NO pasa audio: es solo para rutear y configurar en Dante Controller.',
  },
  'card.danteBridge': {
    t: 'Internal Network Bridge (Dante)',
    d: 'Une internamente la red de control del DM0 con la red Control de la placa Dante para poder manejar todo con menos cables.',
  },
  'card.gace': {
    t: 'Placa M-DL-GACE (gigaACE Split)',
    d: 'En el I/O Port 2 del DM0. Enlace punto a punto de 128×128 ch a 96 kHz para hacer split digital con FOH u otro sistema dLive.',
    tip: 'LED amarillo parpadeando = link OK. LED rojo = error de enlace o cable.',
  },
  'card.gaceBridge': {
    t: 'Control Network Bridge (gigaACE)',
    d: 'Permite pasar datos TCP/IP (como dLive Director) a través del mismo cable de audio gigaACE entre Monitores y FOH.',
  },
  'dx012.unit': {
    t: 'Expansor Allen & Heath DX012 (1U)',
    d: '12 salidas XLR de línea/AES3. En Monitores usamos 2 en cascada (24 salidas totales). FOH usa 1 solo DX012.',
    tip: 'Usá Ver dorso para encender el equipo. Hacé clic en un XLR para consultar su estado, editar el patch y escuchar su auxiliar por PAFL.',
  },
  'dx012.mode': {
    t: 'Switch Cascade / Redundant',
    d: 'En Cascade: DX-A recibe y DX-B manda al segundo DX012 (máximo 2 por línea). En Redundant: ambos cables van al DM0 y NO permite cascada.',
    tip: 'Si el DX012 #1 queda en Redundant, el DX012 #2 pierde completamente la señal.',
  },
  'dx012.outMode': {
    t: 'Switch Analog / AES3',
    d: 'Cambia el bloque de 4 salidas (5–8 o 9–12) entre Line Out (analógico) y AES Out (cuatro pares digitales AES3).',
    tip: 'Los P10T y P9HW esperan entrada analógica. Si mandás AES3 a un in-ear vas a escuchar ruido digital o silencio.',
  },
  'dx012.aesRate': {
    t: 'AES Sample Rate',
    d: 'Frecuencia de muestreo global para las salidas digitales AES3 del DX012 (44.1 / 48 / 88.2 / 96 kHz).',
  },
  'patch.matrix': {
    t: 'I/O Patch de salidas',
    d: 'Asigná cada lado de un auxiliar a una salida. En la V11, los DT168 A y C reciben las mezclas por Dante y los DX012 por DX Link.',
  },
};
