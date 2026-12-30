# Audio Lab · Estado al 29 de diciembre de 2026

**Retomar con el Show File de la dLive de Monitores.** Hasta tenerlo, conservamos la plantilla V11 como referencia. El objetivo es que el aspecto se parezca a la consola de la iglesia y que el funcionamiento sea didáctico. Priorizamos computadoras y terminamos Monitores antes de combinarlo con RF.

## Qué se puede usar

- **RF y Monitores** funcionan por separado. En Monitores hay 12 lecciones con escenarios propios. Al volver a Explorar se recuperan los ajustes de la práctica.
- **S5000** con bancos y capas, pantallas ampliables, envíos por fader, PAFL, panorama, procesamiento simplificado y una escena temporal. La escena se pierde al recargar, salir del módulo o iniciar otro escenario.
- **DM0 y dos DX012** con cableado, reloj, alimentación, fallas y diagnóstico. I/O Patch muestra las entradas y permite editar las salidas. Los DT168 A y C están representados como destinos Dante.
- **Patch V11** con 53 entradas y 14 mezclas estéreo. El banco 2 muestra los auxiliares 1–8 en A y 9–14 en B. Cada músico tiene su propia mezcla.

| Salida | Auxiliares | Destinos |
| --- | --- | --- |
| DT168 A · Dante 1–4 | 1–2 | Drums, Bass |
| DT168 C · Dante 17–20 | 3–4 | Keys 1 y 2 |
| DX012 #1 · XLR 1–12 | 5–10 | El. Gtr 1 y 2, Vox 1–4 |
| DX012 #2 · XLR 1–8 | 11–14 | Vox 5, Listen, Ac. Gtr, Item |

Shot L/R son los únicos ambientes. Item y MC 3/4 llegan por gigaACE según la V11. El resto llega por Dante. Batería en azul oscuro, Vox y auxiliares en azul, MC en blanco, guitarras y bajo en verde. Los demás colores, la distribución de capas, los DCA, los niveles y el mute inicial de los triggers son decisiones de práctica pendientes de contrastar.

## Grabación de práctica

- La sesión fija dura 30 minutos y 12 segundos. Se conservaron los 50 WAV originales de 48 kHz y 24 bits en el disco de grabación. La copia de práctica en Opus ocupa 839 MB. R2 guarda 454 bloques y un índice en el bucket privado `audio-lab-multitrack`, prefijo `v1/`.
- La asignación usa los nombres de las pistas. Hay **47 entradas con audio**. Item, HS y MC 1–4 quedan en silencio. MIX L/R sirve de referencia y TODO queda sin asignar.
- En la computadora de desarrollo, Monitores abre la sesión automáticamente. La caché local evita descargar bloques repetidos. El [README](README.md#multitrack-fijo-de-monitores) explica cómo configurarla. Git no incluye la grabación, las credenciales ni los ajustes locales.

## Publicación y acceso

- El [simulador público](https://audio-playground-ten.vercel.app/) se despliega en Vercel desde GitHub. En Monitores, **Multitrack del equipo** abre el [acceso privado](https://audio-lab-stream.josejaramillo098.workers.dev/monitores).
- Cloudflare Access usa códigos por correo. Por ahora hay una sola cuenta habilitada, la del titular. El Worker comprueba el correo en cada pedido. R2 sigue privado. Ver [administración de acceso](README.md#acceso-individual-desde-internet).
- Antes de sumar al equipo, comprobar la reproducción con la cuenta titular en Internet y el cierre de sesión. Verificamos la redirección al login sin sesión y probamos la reproducción con una identidad simulada en local. Queda pendiente la prueba con un código real.

## Próxima sesión de trabajo

1. Conseguir una copia del Show File de **Monitores**, aunque sea de otra reunión. Identificar la versión de firmware, la fecha y la escena de referencia. Trabajar sobre una copia fuera del repositorio. Si el formato no permite leerlo directamente, revisar la configuración con dLive Director o con capturas de la consola.
2. Comparar entradas, salidas, nombres, colores, capas, enlaces estéreo, panoramas, niveles y PRE/POST con [la plantilla V11](src/mon/model/v11.ts) y [las capas](src/mon/model/layers.ts). Documentar diferencias antes de cambiar el ruteo.
3. Confirmar quién recibe MD Talk, Keys Talk y Drum Talk y cómo se activan. Confirmar también si usan reverbs y delays. Falta conocer la configuración de estos canales.
4. Según lo que muestre la consola, priorizar vinculación estéreo, escenas persistentes e importación/exportación, Copy/Paste/Reset y ajustes de Processing y System.
5. Validar cada cambio con el multitrack y las lecciones. Probar Shot L/R, mute de un solo auxiliar, PAFL, fallas de Dante y gigaACE, y recuperación de la sesión al volver de una lección.

Quedan para más adelante Sidefill, Shout, GreenRoom, FOH y sus DCA, la integración con RF y las adaptaciones para tablets y celulares.

## Verificación de esta versión

Desde la raíz del proyecto, con Node.js 24, ejecutar `npm ci`, `npm ci --prefix worker`, `npm run build` y `node --test tests/mon.test.mjs tests/stream.test.mjs`. Esta versión tiene 27 pruebas de Monitores y 4 del servicio privado. Para revisar la interfaz, ejecutar `npm run dev` y abrir `/#/mon` y `/#/rf` en la dirección que indique Vite.
