/** Explicación de cada control / equipo. Se muestra al pasar el mouse por "¿Qué es esto?". */
export interface CtlInfo {
  t: string;
  d: string;
  tip?: string;
}

export const CONTROLS: Record<string, CtlInfo> = {
  /* ------------------------------ ULXD4Q ------------------------------ */
  'ulxd4q.unit': { t: 'Receptor ULXD4Q (4 canales)', d: 'Recibe hasta 4 micrófonos inalámbricos ULX-D. Cada canal tiene su tira de LEDs, su ganancia y su botón SEL. La pantalla y los botones de navegación son compartidos.' },
  'ulxd4q.ir': { t: 'Ventana IR (sync)', d: 'Por acá el receptor manda la frecuencia, el nombre y la configuración al transmisor. Alineá la ventana IR del transmisor con ésta (a menos de ~15 cm) y presioná el botón SYNC del canal que querés.', tip: 'En el simulador: agarrá el transmisor de la bandeja ("en tu mano") y hacé clic acá para alinearlo.' },
  'ulxd4q.net': { t: 'Ícono de red', d: 'Se enciende cuando el receptor está conectado a la red y lo ve Wireless Workbench.' },
  'ulxd4q.enc': { t: 'Ícono de cifrado', d: 'Indica que el cifrado AES-256 está activo. Transmisor y receptor deben tener la misma clave (se pasa con SYNC).' },
  'ulxd4q.lcd': { t: 'Pantalla LCD', d: 'En el inicio muestra una fila por canal (nombre, frecuencia o grupo/canal, TxOn o batería). Con el botón cuadrado de un canal ves sus datos (G/CH, frecuencia, ganancia, TV, batería) y empujando la rueda entrás a su menú. Empujando la rueda en el inicio se abre DEVICE UTILITIES.' },
  'ulxd4q.scan': { t: 'SCAN', d: 'Busca frecuencias libres. CHANNEL SCAN busca una frecuencia para el canal seleccionado; GROUP SCAN busca un grupo entero y lo reparte a los 4 canales (y a otros receptores en red).', tip: 'Antes de escanear, apagá los transmisores propios: si no, el scan los ve como ocupados.' },
  'ulxd4q.sync': { t: 'SYNC (uno por canal)', d: 'El rectángulo chico debajo del botón de canal. Envía por IR la frecuencia, nombre, cifrado y presets de ESE canal al transmisor alineado con la ventana IR.' },
  'ulxd4q.exit': { t: 'EXIT', d: 'Sale del menú o cancela una edición sin guardar.' },
  'ulxd4q.enter': { t: 'ENTER', d: 'Confirma y guarda. Si titila, hay un cambio pendiente de guardar.' },
  'ulxd4q.wheel': { t: 'Rueda de control (control / push)', d: 'Girala para moverte por los menús o cambiar valores; empujala para seleccionar. En el simulador: rueda del mouse o flechas del teclado sobre ella para girar, clic para empujar.' },
  'ulxd4q.diversity': { t: 'LEDs de antena A / B', d: 'Azul: llega señal buena del transmisor por esa antena. Rojo: hay interferencia (RF sin un transmisor válido) o sobrecarga. Apagado: no llega nada.', tip: 'Que los dos LEDs alternen en azul es normal: es la diversidad funcionando.' },
  'ulxd4q.rfmeter': { t: 'Medidor de RF', d: 'Cuántas barras = cuánta señal de radio llega (de -90 a -70 dBm). Si se ponen rojas: sobrecarga (transmisor pegado a la antena o ganancia de antena muy alta).' },
  'ulxd4q.audio': { t: 'Medidor de audio', d: 'Nivel de audio del canal. Lo ideal: picos en amarillo cuando la persona habla normalmente. Rojo = saturación: bajá la ganancia.' },
  'ulxd4q.gain': { t: 'Ganancia ▲ ▼', d: 'Ajusta la ganancia de audio del canal de -18 a +42 dB, en pasos de 1 dB. Afecta lo que sale por el XLR hacia la consola.' },
  'ulxd4q.sel': { t: 'Botón de canal (RX1–RX4)', d: 'Selecciona el canal: la pantalla muestra sus datos y queda elegido para CHANNEL SCAN. Empujá la rueda para entrar a su menú. Presionalo de nuevo (o EXIT) para volver al inicio.' },
  'ulxd4q.power': { t: 'Encendido', d: 'Prende y apaga el receptor. Ojo: si tiene POWER LOCK, no se apaga.' },

  /* ------------------------------ P10T ------------------------------ */
  'p10t.unit': { t: 'Transmisor de in-ear P10T (PSM1000)', d: 'Transmisor de rack de dos canales. Cada canal manda una mezcla de monitoreo por radio a los bodypacks P10R+ de los músicos.' },
  'p10t.ir': { t: 'Ventana IR "sync"', d: 'Una sola para los dos canales, debajo de la marca. Se alinea con la ventana IR del P10R+ y luego, en el menú Sync del canal, SYNC NOW.', tip: 'En el simulador: agarrá el P10R+, tocá el canal (para que quede activo) y hacé clic en la ventana sync.' },
  'p10t.rf': { t: 'RF ON/OFF', d: 'Prende o apaga la transmisión del canal. Útil para escanear o configurar sin "ensuciar" el aire.', tip: 'Nunca transmitas sin antena o carga conectada en la salida.' },
  'p10t.audio': { t: 'Medidores L / R', d: 'Nivel de audio que llega desde la consola. Si llega al rojo: CLIP. Revisá el ajuste de INPUT (+4 dBu / -10 dBV) y el nivel del auxiliar.' },
  'p10t.lcd': { t: 'Pantalla del canal', d: 'Muestra nombre, frecuencia, grupo/canal, potencia RF, modo e input. A la derecha, el nombre de cada tecla "navigate".' },
  'p10t.key.RADIO': { t: 'Tecla RADIO', d: 'Frecuencia, grupo/canal, potencia RF (10/50/100 mW) y nombre.' },
  'p10t.key.AUDIO': { t: 'Tecla AUDIO', d: 'Modo (STEREO / MONO), sensibilidad de entrada (+4 dBu / -10 dBV) y nivel.', tip: 'Si mandás una sola mezcla mono desde la consola, poné el P10T en MONO o el músico escucha por un solo oído.' },
  'p10t.key.SYNC': { t: 'Tecla SYNC', d: 'SYNC NOW: sincroniza con el bodypack alineado por IR.' },
  'p10t.key.UTIL': { t: 'Tecla UTIL', d: 'Utilidades: lock de panel, red, brillo, etc.' },
  'p10t.exit': { t: 'exit', d: 'Compartido por los dos canales: actúa sobre el canal activo (el que tiene el borde azul). Sale del menú sin guardar.' },
  'p10t.enter': { t: 'enter', d: 'Compartido: guarda el cambio del canal activo (titila cuando hay algo pendiente).' },
  'p10t.wheel': { t: 'Rueda "control"', d: 'Compartida: navega y cambia valores en el menú del canal activo.' },
  'p10t.monitor': { t: 'Monitor de auriculares', d: 'Escuchá lo que transmite cada canal. Empujá la perilla para cambiar de canal, girala para el volumen.' },
  'p10t.phones': { t: 'Salida de auriculares', d: 'Jack de 1/4" para escuchar la mezcla de cualquiera de los dos canales.' },
  'p10t.power': { t: 'Encendido', d: 'Prende y apaga el P10T.' },

  /* ------------------------------ PA821B ------------------------------ */
  'pa421b.unit': { t: 'Combinador de antenas PA821B', d: 'Junta las salidas de RF de hasta 8 transmisores de in-ear (nuestros 4 P10T × 2 canales) en una sola antena. Así no hay 8 antenas juntas (que se intermodulan) y se usa una buena antena direccional.' },
  'pa421b.main': { t: 'MAIN OUT', d: 'Salida combinada: va a la antena (en nuestro caso la PA805SWB) con coaxil de 50 Ω.' },
  'pa421b.leds': { t: 'LEDs "input signal" 1–8', d: 'Se encienden cuando llega RF de cada transmisor a su entrada (RF INPUT 1–8 atrás). Si un canal de in-ear no aparece, revisá que tenga RF encendido y su coaxil.' },
  'pa421b.fan': { t: 'Ventilación', d: 'El combinador es activo: dejá espacio para que respire.' },
  'pa421b.exp': { t: 'Expansion port', d: 'Para encadenar otro combinador y sumar más transmisores. No lo usamos.' },
  'pa421b.pled': { t: 'LED de encendido', d: 'Verde: el combinador está alimentado. Sin alimentación, no pasa señal.' },
  'pa421b.power': { t: 'Encendido', d: 'El PA821B es activo: si está apagado, ningún in-ear sale al aire.' },

  /* ------------------------------ transmisores ULXD ------------------------------ */
  'ulxd1.body': { t: 'Petaca ULXD1 (HS)', d: 'Transmisor de cuerpo con el headset (vincha) del pastor, conectado por TA4F.' },
  'ulxd1.antenna': { t: 'Antena', d: 'Antena del transmisor. No la tapes con la mano ni la enrolles en el cable.' },
  'ulxd1.ta4': { t: 'Entrada TA4F', d: 'Conector del micrófono lavalier o headset.' },
  'ulxd2.body': { t: 'Micrófono de mano ULXD2', d: 'Transmisor de mano. La cápsula es intercambiable: ustedes usan Beta 58A (VOX 1–5), KSM9 (MC 1) y Beta 87A (MC 2).' },
  'ulxd2.capsule': { t: 'Cápsula', d: 'Beta 58A: dinámica supercardioide, robusta, ideal para voces de alabanza. KSM9: condensador (cardioide/supercardioide), más detalle. Beta 87A: condensador supercardioide. Se desenroscan para cambiarlas.' },
  'ulxdtx.lcd': { t: 'Pantalla del transmisor', d: 'Arriba la info principal (nombre, G/CH o frecuencia, se cambia con ▲▼), la frecuencia, cifrado y tipo de batería; abajo locks, mute, batería restante, potencia RF (1/10/20 mW) y offset.' },
  'ulxdtx.exit': { t: 'exit', d: 'Sale del menú.' },
  'ulxdtx.arrows': { t: '▲ ▼', d: 'Navegan el menú y cambian valores al editar.' },
  'ulxdtx.enter': { t: 'enter', d: 'Abre el menú y confirma. Si el menú está bloqueado, presioná enter 4 veces seguidas para desbloquear (MENU LOCK).' },
  'ulxdtx.led': { t: 'LED de estado', d: 'Verde: encendido y bien. Rojo: batería baja o audio muteado. Ámbar: power lock activo.' },
  'ulxdtx.power': { t: 'Encendido', d: 'Prende/apaga el transmisor. Con POWER LOCK no se apaga. En MUTE MODE este botón mutea en vez de apagar.' },
  'ulxdtx.ir': { t: 'Ventana IR', d: 'Por acá recibe la configuración del receptor durante el SYNC.' },
  'ulxdtx.battery': { t: 'Tapa y batería', d: 'SB900 recargable (muestra horas y minutos restantes) o 2 pilas AA. En el ULXD2 y el ULXD1 los 4 botones de menú (exit ▼ ▲ enter) están debajo de esta tapa: abrila para usarlos. Cargar antes de cada servicio.' },

  /* ------------------------------ P10R+ ------------------------------ */
  'p10r.body': { t: 'Bodypack de in-ear P10R+', d: 'Receptor que usa el músico en la cintura. Recibe la mezcla del P10T y la manda a sus auriculares.' },
  'p10r.antenna': { t: 'Antenas (diversidad)', d: 'Dos antenas para que el audio no se corte cuando el músico se mueve.' },
  'p10r.volume': { t: 'Volumen / encendido', d: 'Girar desde la posición de apagado lo enciende. Subí el volumen de a poco: cuidá los oídos.', tip: 'En el simulador: clic en la perilla = prender/apagar; − / + para el volumen.' },
  'p10r.phones': { t: 'Salida de auriculares', d: 'Jack de 3,5 mm para los in-ear.' },
  'p10r.battled': { t: 'LED de batería', d: 'Verde: bien. Ámbar: menos de ~1 h. Rojo: menos de 30 min.' },
  'p10r.rfled': { t: 'LED de RF', d: 'Azul: está recibiendo señal válida del transmisor (el squelch está abierto).' },
  'p10r.ir': { t: 'Ventana IR', d: 'Se alinea con la ventana IR del P10T para recibir la configuración.' },
  'p10r.lcd': { t: 'Pantalla', d: 'Nombre, grupo/canal, frecuencia, nivel de RF, modo y batería.' },
  'p10r.sync': { t: 'sync', d: 'Con el P10R+ alineado frente a la ventana IR del P10T, también inicia el IR sync desde el bodypack.' },
  'p10r.scan': { t: 'scan', d: 'Toque corto: busca un canal libre. Mantenido: busca un grupo libre. Después hay que sincronizar con el P10T para que use esa frecuencia.' },
  'p10r.exit': { t: 'exit', d: 'Sale del menú.' },
  'p10r.enter': { t: 'enter', d: 'Abre el menú y confirma cambios.' },
  'p10r.arrows': { t: '▲ ▼', d: 'Navegan el menú y cambian valores.' },
  'p10r.battery': { t: 'Batería', d: 'SB900 recargable o 2 AA.' },

  /* ------------------------------ P9HW ------------------------------ */
  'p9hw.body': { t: 'Bodypack cableado P9HW', d: 'Bodypack de in-ear con cable: no usa radio. Recibe la mezcla por un cable desde el stage box. Ideal para quien no se mueve (batería, teclado).' },
  'p9hw.input': { t: 'Entrada LEMO', d: 'El cable (LEMO a dos XLR) trae la mezcla desde la consola. Clic para conectar/desconectar.' },
  'p9hw.volume': { t: 'Volumen / encendido', d: 'Igual que el P10R+: girar desde apagado lo enciende.' },
  'p9hw.phones': { t: 'Salida de auriculares', d: 'Jack de 3,5 mm.' },
  'p9hw.clip': { t: 'LED de clip', d: 'Se enciende si la señal de entrada satura. Revisá INPUT (Line / AUX).' },
  'p9hw.battled': { t: 'LED de batería', d: 'Estado de la batería.' },
  'p9hw.lcd': { t: 'Pantalla', d: 'Modo (stereo/mixmode), balance, entrada y batería.' },
  'p9hw.exit': { t: 'exit', d: 'Sale del menú.' },
  'p9hw.arrows': { t: '▲ ▼', d: 'Navegan y cambian valores.' },
  'p9hw.enter': { t: 'enter', d: 'Abre el menú y confirma.' },
  'p9hw.battery': { t: 'Batería', d: 'SB900 recargable o 2 AA.' },

  /* ------------------------------ antenas ------------------------------ */
  'ua874': { t: 'Antena activa UA874 (la negra)', d: 'RECIBE a los micrófonos. Antena direccional para los micrófonos. Tiene un amplificador interno con ganancia seleccionable (-6, 0, +6, +12 dB) que se alimenta por el mismo coaxil desde el receptor (ANTENNA BIAS).', tip: 'Usá la ganancia mínima necesaria. Ganancia de más = sobrecarga y más intermodulación. Compensá sólo la pérdida del cable.' },
  'pa805': { t: 'Antena pasiva PA805SWB (la blanca)', d: 'TRANSMITE los in-ears. Antena direccional (de parche) para transmitir los in-ear. Es pasiva: no necesita alimentación. Apuntala hacia donde están los músicos.' },
  'laptop': { t: 'Computadora con Wireless Workbench', d: 'Se conecta a la misma red que los receptores y transmisores para verlos, escanear el espectro, calcular frecuencias y enviarlas (deploy).' },
  'switch': { t: 'Switch de red', d: 'Une los equipos y la computadora en la misma red.' },
  'console': { t: 'Consola de audio', d: 'Las salidas XLR de los receptores van a las entradas de la consola. Los auxiliares (mezclas de monitoreo) van a las entradas de los P10T.' },

  /* ------------------------------ conectores ------------------------------ */
  'port.BNC': { t: 'Conector BNC (RF)', d: 'Coaxil de 50 Ω para señales de radio: antenas, cascada, combinador.' },
  'port.XLR-OUT': { t: 'Salida XLR', d: 'Salida de audio balanceada.' },
  'port.XLR-IN': { t: 'Entrada XLR', d: 'Entrada de audio balanceada.' },
  'port.RJ45': { t: 'Ethernet', d: 'Red para Wireless Workbench.' },
  'port.antA': { t: 'ANTENNA A / B', d: 'Entradas de antena del receptor. Si ANTENNA BIAS está activo, entregan 12 V DC para alimentar antenas activas como la UA874.' },
  'port.casc': { t: 'RF CASCADE', d: 'Salida de la señal de antena para un segundo receptor: así 2 receptores comparten el mismo par de antenas. El primer receptor debe estar encendido.' },
  'port.micline': { t: 'Switch line / mic', d: 'Elige el nivel de la salida XLR: "mic" (-30 dB, para entradas de micrófono de la consola) o "line" (+4 dBu). Tiene que coincidir con cómo está configurada la entrada de la consola.' },
  'port.iec': { t: 'Alimentación AC (IEC)', d: 'Entrada de energía. El P10T además tiene "AC out" para encadenar la alimentación a otro equipo.' },
  'port.loop': { t: 'Loop out (P10T)', d: 'Salidas de 1/4" que repiten el audio que entra al transmisor, para mandarlo a otro equipo (por ejemplo, otro P10T). No las usamos.' },
  'rear.ulxd4q': { t: 'Trasera del ULXD4Q', d: 'De izquierda a derecha: AC, antena B (RF in + cascade), output 4 y 3, red (Secondary/Primary), output 2 y 1, antena A (cascade + RF in). Ojo: vista de atrás, la salida 1 queda a la derecha.' },
  'rear.p10t': { t: 'Trasera del P10T', d: 'Power, AC in/out, antenna 2 out, loop out, entradas del transmisor 2 (L/CH1 y R/CH2, combo XLR/TRS), red, entradas del transmisor 1, loop out y antenna 1 out.' },
  'rear.pa821b': { t: 'Trasera del PA821B', d: 'AC y 8 entradas de RF (RF INPUTS 1–8) para los coaxiles de las salidas de antena de los P10T. La salida MAIN OUT está en el frente.' },
};
