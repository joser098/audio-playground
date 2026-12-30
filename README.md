# Audio Lab

Playground interactivo para que el equipo de audio aprenda lo que hacemos cada domingo.
Ya se pueden usar **RF** y **Monitores** en computadora. FOH, Stage y Bump In/Out quedan pendientes.

**[Dónde quedamos y qué falta](ESTADO.md)** · Monitores V11, multitrack y próximos pasos con el Show File.

[Simulador en Vercel](https://audio-playground-ten.vercel.app/) · [Monitores con acceso por correo](https://audio-lab-stream.josejaramillo098.workers.dev/monitores)

## Cómo correrlo

```bash
npm install
npm run dev      # abre http://localhost:5173
npm run build    # genera /dist (sitio estático, se puede subir a cualquier hosting)
```

## Monitores · dLive

Abrí `/#/mon` y elegí **Explorar** o una de las doce lecciones. La superficie, el rack y el patch comparten el mismo estado. **Ampliar** oculta los paneles y **Lupa +** permite recorrer la consola a mayor tamaño.

- **Processing ↗** amplía la pantalla izquierda. En **PEQ** arrastrá un punto para ajustar frecuencia y ganancia, y usá el valor en octavas para modificar el ancho de banda. En **Filters**, **Gate** y **Comp** también podés arrastrar sobre los gráficos. Con un control enfocado ajustá valores con las flechas.
- **System ↗** amplía la pantalla derecha. En **Routing** tocá una barra del resumen para ir al envío. En **I/O** la matriz comienza en modo lectura. Activá **Patch** para modificarla. **Abrir I/O Patch** mantiene seleccionado el mismo destino. Con **Esc** volvés a la consola desde cualquiera de las dos pantallas ampliadas.
- **Explorar** abre la plantilla V11 con 53 entradas, 14 auxiliares estéreo y 4 DCA. Las lecciones usan sus propias plantillas. Al volver a Explorar se recuperan los ajustes anteriores.
- **Banco 1** tiene la batería en A y B, bajo, teclados y guitarras en C, pistas en D, voces y MC en E, toms y Shot en F. **Banco 2** tiene los auxiliares 1–8 en A y 9–14 en B. **Banco 3** abre con las voces y Shot, suma los MC en B y ofrece los DCA en C.
- En **I/O Patch → Entradas**, elegí una fuente para localizarla en la consola. Item y MC 3/4 llegan por gigaACE y las demás entradas por Dante. Shot L/R son los ambientes. Los triggers arrancan en mute. Los niveles de envío y los grupos son valores iniciales para practicar.
- **DT168 A** recibe Drums y Bass por Dante 1–4. **DT168 C** recibe Keys 1 y 2 por Dante 17–20. **DX012 #1** entrega las dos guitarras eléctricas y Vox 1–4. **DX012 #2** entrega Vox 5, Listen, acústica e Item.
- **Mix** en un auxiliar muestra los envíos a ese destino. **Mix** en una entrada permite ajustar sus envíos con los faders de los auxiliares. Tocá la tecla activa otra vez para salir. En modo **SEND** usá las perillas.
- **Sel** elige la entrada, el auxiliar o el grupo. **Routing** permite asignar canales, cambiar PRE/POST y editar grupos. **Mute** de entrada o DCA silencia también los envíos PRE.
- El banco de práctica permite guardar y recuperar una escena durante la sesión. Se pierde al iniciar otro escenario, recargar o salir del módulo.
- Con **Ver frente** y **Ver dorso** podés girar el DM0 y cada DX012 sin alterar el cableado. En el DM0, Power 1 corresponde a la fuente A y Power 2 a la B. Encendé los DX012 desde atrás. Pasá el mouse sobre cada XLR del frente para consultar su asignación y el nivel simulado.
- En **Rack**, elegí dos puertos para conectar. Un clic en un puerto ocupado retira el cable. **Ocultar cables** conserva las conexiones y permite seguir una sola al pasar por un puerto. El ejercicio usa DM0 DX1 y dos DX012 en cascada, con los XLR analógicos 1–12 de cada unidad en DX 1–12 y 17–28 respectivamente.
- Al encender el DM0 desde cero, **Ready** tarda 15 segundos de simulación. **Adelantar** completa el arranque. Si queda una fuente activa, la otra puede apagarse sin reiniciar.
- Hacé clic en un XLR para ver o cambiar el patch y activar **PAFL** del auxiliar. Conectá auriculares en **Phones** y ajustá la perilla o el deslizador para ver L y R. El nivel de auriculares es independiente de las mezclas.
- El **generador Word Clock** es un accesorio virtual de práctica. Conectá OUT a IN del DM0 y usá 96 kHz. En el simulador, perder el reloj silencia las salidas hasta recuperar la referencia. Para los relojes de las placas se presupone una referencia válida si el enlace está activo.
- Los interruptores **Bridge** cambian el acceso de control de la laptop sin modificar los envíos de audio. **Redundant** en el primer DX012 permite usar DX 1 y DX 2 del DM0 como par de respaldo. Para volver a la plantilla de dos expansores, seleccioná Cascade y reconectá el segundo equipo.

### Multitrack fijo de Monitores

En esta computadora, **Explorar** carga el índice de la reunión automáticamente. Tocá **Play** para empezar. Cada bloque guarda cuatro segundos con todas las señales por separado. La copia de práctica usa Opus a 48 kHz, con compresión con pérdida. Los WAV originales se conservan fuera del proyecto.

- La caché de desarrollo está en `%LOCALAPPDATA%/AudioLab/multitrack-v1`. Si falta un archivo se recupera del bucket privado `audio-lab-multitrack`, prefijo `v1/`, con la sesión de Wrangler del servidor local. Si la sesión venció, ejecutá `npx wrangler login` con la cuenta autorizada.
- En `.env.development.local`, `AUDIO_LAB_SESSION` apunta al directorio de caché y `AUDIO_LAB_R2_CLI` al archivo `bin/wrangler.js` de Wrangler. Ambos son ajustes del servidor. La carpeta se sirve solo en localhost. La compilación de producción normal excluye la grabación y las credenciales.
- Para regenerar la copia, instalá `numpy` y `soundfile==0.14.0` en Python y ejecutá `python scripts/prepare-multitrack.py "ruta/Media" "nueva-carpeta"`. Usá una carpeta nueva fuera del repositorio. El proceso genera el índice al terminar. La conversión por sí sola no publica archivos.

### Acceso individual desde Internet

En Vercel, entrá a **Monitores → Multitrack del equipo**. Se abre la versión privada. Usá el correo habilitado y el código de un solo uso enviado por Cloudflare Access. La sesión dura cuatro horas. Si compartís la computadora, usá **Cerrar sesión** al terminar.

El Worker `audio-lab-stream` usa la interfaz de Vercel y obtiene el audio de R2 bajo el mismo origen privado. Para cada pedido comprueba la identidad de Access y la lista de correos del servidor. Limita la frecuencia de lectura y rechaza navegación directa y pedidos de rango. La app recibe bloques de cuatro segundos con las señales Opus. Una persona con permiso para escuchar puede capturar el audio en su dispositivo.

Para administrar el acceso, actualizá tanto la política de la aplicación **Audio Lab - Monitores** en Cloudflare Access como el secreto `ALLOWED_EMAILS` del Worker, con los correos separados por comas. Los secretos `ISSUER` y `AUDIENCE` corresponden a la organización y a la aplicación de Access. No guardes valores en Git ni en variables del cliente. La [guía de Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) explica la protección del dominio.

El frontend se actualiza desde GitHub en Vercel. Si cambiás el Worker, instalá sus dependencias con `npm ci --prefix worker` y publicalo por separado con `npx wrangler deploy -c worker/wrangler.jsonc`. Las pruebas del Worker se ejecutan con `node --test tests/stream.test.mjs`. La caché de desarrollo se sirve únicamente en esta computadora y no usa el inicio de sesión remoto.

### Multitrack local

Para usar otra sesión, cerrá el multitrack fijo con **×**. En **Explorar**, usá **Abrir carpeta WAV** y seleccioná la carpeta que contiene las pistas. El navegador lee los archivos de la computadora, sin subirlos ni copiarlos al proyecto. Usá el botón × para volver a los niveles sintéticos. Las lecciones funcionan con la simulación y pausan la grabación.

- Se admiten WAV RIFF PCM de 16 o 24 bits, mono o estéreo, a 44.1, 48 o 96 kHz. Exportá todas las pistas desde el mismo inicio, con igual duración y frecuencia. Los archivos de picos de REAPER se ignoran.
- En **Pistas** podés asignar los WAV a las 53 entradas con la reproducción en pausa. La asignación automática usa nombres únicos e ignora la numeración del grabador. Los pares L/R arrancan paneados. En esta sesión se reconocen 47 entradas, quedan en silencio Item, HS y los cuatro MC, y TODO queda sin asignar.
- Elegí **Main**, uno de los catorce auxiliares o **Phones DM0**. PAFL tiene prioridad sobre Main y auxiliares. En Phones conectá los auriculares simulados, subí el nivel del rack y activá PAFL. **Referencia · MIX L/R** reproduce el par grabado directamente, independiente de PAFL. Empezá con volumen bajo.
- Usá la barra para ir a una parte de la reunión. Marcá **A** y **B** con un segundo o más de separación, activá **Bucle** y luego **Play**. Los puntos y las asignaciones duran hasta salir del módulo o cambiar la carpeta.
- El motor programa bloques cortos en un reloj compartido y conserva el audio original en disco. En las entradas grabadas, 28 dB del panel equivalen a ganancia digital unitaria antes de Pad. La frecuencia de reproducción corresponde a los WAV y es independiente de la referencia simulada de 96 kHz del rack.

Los niveles de mezcla, el procesamiento de dinámica y la escucha son aproximaciones didácticas. Sin carpeta, la práctica usa niveles sintéticos. No hay conexión a hardware, control de preamplificadores remotos ni intercambio de estado con RF. La plantilla de entrenamiento se mantiene separada del patch real. Los bloques AES3 se usan para practicar fallas de los destinos analógicos.

Para probar el modelo de Monitores ejecutá `node --test tests/mon.test.mjs`. Los ejercicios están en `src/mon/content/lessons.ts` y la plantilla V11 está en `src/mon/model/v11.ts`. Las lecciones usan `src/mon/model/world.ts`.

Referencias del fabricante para [la superficie dLive](https://support.allen-heath.com/hc/en-gb/articles/40830747674769-dLive-S-Class-Surface-Getting-Started-Guide), [el DM0](https://www.allen-heath.com/content/uploads/2023/07/AP10972_3-DM0-Getting-Started-Guide-Issue-3.pdf), [el DX012](https://support.allen-heath.com/hc/en-gb/articles/40427104995857-DX012-Getting-Started-Guide) y [la numeración en cascada](https://support.allen-heath.com/hc/en-gb/articles/48830893970193-DX-GX-System-Guide).

## Estructura

```
src/
  core/menu.ts               ← motor genérico de menús LCD (rueda, ENTER/EXIT, edición)
  hub/Hub.tsx                ← pantalla de inicio con los equipos
  mon/                       ← Monitores con S5000, DM0 y dos DX012
  rf/
    RFModule.tsx             ← layout: modos Explorar / Lecciones, ¿Qué es esto?, diagnóstico
    content/
      lessons.ts             ← LECCIONES: pasos y validaciones            ✏️
      controls.ts            ← texto "¿qué hace este botón?"              ✏️
    model/
      types.ts               ← estado del mundo (equipos, cables, escenario, Workbench)
      world.ts               ← inventario y escenarios iniciales          ✏️
      scan.ts                ← scan animado de WWB y situaciones de práctica ✏️
      bands.ts               ← bandas G57 / G10 y tablas grupo/canal (simuladas)
      cabling.ts             ← conectores traseros y cableado por defecto
      coord.ts               ← cálculo de frecuencias compatibles (tipo WWB)
      physics.ts             ← RF simplificada + diagnósticos en castellano ✏️
      reducer.ts             ← acciones, reloj, Workbench, fallas
      devices/               ← menús y botones de ULXD4Q, ULXD1/2, P10T, P10R+, P9HW
    components/              ← dibujo de cada equipo
    views/                   ← Rack frente, Rack atrás, Escenario, Wireless Workbench
```

Los archivos marcados con ✏️ son contenido: se pueden corregir sin saber React.

## ⚠️ A verificar con el equipo real
La estructura de menús, textos de pantalla y la tabla de frecuencias son aproximados.

Inventario modelado (v2.1):
- 2 ULXD4Q (G57): RX1 = VOX 1–4, RX2 = VOX 5, HS, MC 1, MC 2.
- Transmisores: 5 ULXD2/Beta 58A (VOX 1–5), ULXD1 con headset (HS), ULXD2/KSM9 (MC 1), ULXD2/Beta 87A (MC 2).
- 4 P10T (PSM1000, 2 canales c/u = 8 canales) → combinador PA821B (8 entradas) → PA805SWB.
- 4 P10R+, 4 P9HW, 2 UA874, 1 PA805SWB.

Wireless Workbench (v2.2): workspace por canal (Select frequencies from inventory), locks, edición manual de frecuencias, perfiles de compatibilidad Standard/Robust/More channels, Assign and deploy con selección, Identify, menú File/Edit/View/Tools/Help (Save/Open show en localStorage, export CSV), Group by y filas de portátiles en Inventory.
Wireless Workbench (v2.3): scan animado (6 pasadas con peak hold) y 4 situaciones de práctica (Domingo normal, Canal de TV nuevo, Pantalla LED, Evento vecino); Calculate ofrece 3 opciones para comparar (Compacta, Mics arriba, Robusta); Analyze explica cada conflicto (TV, scan, separación, IMD con los canales involucrados) y avisa si quedó desactualizado; nombres de canal editables con doble clic.
Antenas dibujadas: UA874 (negra, activa, recibe mics) y PA805SWB (blanca, pasiva, transmite in-ears).
Lecciones (en orden): ¿Qué es cada cosa? → Conocer el ULXD4Q → Entradas y salidas → Antenas: bias y cascada → Scan y sync de un mic → Sync de in-ears → In-ears: del P10T al músico → Workbench 1: inventario → Workbench 2: coordinar el domingo → Diagnóstico.

Traseras según las ilustraciones del manual (ULXD4Q, P10T, PA821B). Portátiles dibujados en SVG; los botones de menú de ULXD1/ULXD2 están bajo la tapa de baterías.

Referencias visuales: ilustraciones de los manuales ULX-D Dual/Quad y PSM1000, y capturas de la ayuda de Wireless Workbench 7.

Supuestos:
- Banda del P10T supuesta: G10 (470–542 MHz).
- Tablas de grupo/canal generadas (no son las de Shure). Las frecuencias fuera de tabla se muestran como G:-- CH:--.
- Etiquetas de las teclas "navigate" del P10T y detalles finos de la interfaz de WWB son aproximados.
