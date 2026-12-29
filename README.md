# Audio Lab

Playground interactivo para que el equipo de audio aprenda lo que hacemos cada domingo.
Equipos: **RF** (disponible), FOH, Monitores, Stage y Bump In/Out (próximamente).

## Cómo correrlo

```bash
npm install
npm run dev      # abre http://localhost:5173
npm run build    # genera /dist (sitio estático, se puede subir a cualquier hosting)
```

## Estructura

```
src/
  core/menu.ts               ← motor genérico de menús LCD (rueda, ENTER/EXIT, edición)
  hub/Hub.tsx                ← pantalla de inicio con los equipos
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
