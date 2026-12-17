# Flowchart Studio

Editor visual de diagramas de flujo con **sincronización bidireccional** entre el lienzo y el código Mermaid.

- Autor: Bernard De Freitas
- Stack: React 19 · TypeScript 5.8 · Tailwind CSS 4 · @xyflow/react 12 · Mermaid 11 · Zustand 5 · CodeMirror 6 · dagre · zod · Vitest

## Uso

```bash
npm install
npm run dev            # servidor de desarrollo
npm test               # tests del conversor Mermaid (Vitest)
npm run typecheck      # comprobación de tipos
npm run build          # build de producción en dist/
npm run build:single   # un único index.html autocontenido en dist-single/
```

## Funcionalidades

| Área | Qué incluye |
| --- | --- |
| Lienzo | Inicio/Fin, Proceso, Decisión y Entrada/Salida; arrastrar desde la paleta o pulsar para añadir (táctil) · doble clic para editar nodos y etiquetas · conexiones desde cualquier lado · zoom, paneo, minimapa, cuadrícula con ajuste, ajustar a pantalla · reorganización automática (dagre) |
| Conexiones | Trazado ortogonal suave, ortogonal, curva o recta · línea continua, discontinua o gruesa · con o sin flecha · borrar con Supr o desde su barra de acciones |
| Historial | Deshacer/rehacer (Ctrl+Z / Ctrl+Y / Ctrl+Mayús+Z), 100 pasos; los arrastres solo cuentan si el nodo se movió |
| Mermaid | Editor con numeración de líneas, resaltado, error marcado en su línea y mensaje claro · sincronización en ambos sentidos · avisos (no errores) para lo que el lienzo no representa |
| Archivos | Guardado automático en localStorage · exportar PNG, SVG del lienzo, SVG vectorial renderizado por Mermaid, `.mmd` y proyecto `.json` · importar `.json` o `.mmd` |
| Interfaz | Modo claro/oscuro · panel derecho colapsable y redimensionable (Propiedades / Mermaid) · adaptada a móvil |

## Arquitectura

```
src/
├─ types/flow.ts              Modelo: FlowNode, FlowEdge, FlowDocument, etiquetas de UI
├─ store/
│  ├─ flowStore.ts            Zustand: documento (fuente única de verdad), historial, estado de UI, persistencia
│  ├─ storage.ts              localStorage con escritura diferida (400 ms) y volcado al ocultar la pestaña
│  └─ initialDocument.ts      Diagrama de ejemplo y lienzo vacío
├─ lib/
│  ├─ mermaid/
│  │  ├─ serialize.ts         Documento → código Mermaid (función pura)
│  │  ├─ parse.ts             Código Mermaid → grafo (parser propio del subconjunto flowchart)
│  │  ├─ merge.ts             Fusiona el grafo parseado con el lienzo conservando posiciones e ids
│  │  ├─ analyze.ts           Validación en dos capas (Mermaid oficial + parser propio)
│  │  ├─ runtime.ts           Carga diferida de Mermaid, validación y render a SVG
│  │  ├─ shapes.ts, text.ts   Tablas de formas/operadores, codificación de etiquetas e ids
│  │  └─ language.ts          Resaltado de sintaxis para CodeMirror
│  ├─ layout/                 dagre y estimación de tamaño de nodos
│  ├─ export/                 Captura PNG/SVG y descargas
│  ├─ geometry.ts             Anclaje "flotante" de aristas y trazados
│  ├─ schema.ts               Esquemas zod del proyecto JSON y del estado guardado
│  └─ ids.ts                  Ids legibles (N1, N2…) y de aristas
├─ hooks/                     useMermaidSync, useKeyboardShortcuts, useExport, useHistory, useThemeEffect…
└─ components/
   ├─ layout/                 TopBar, NodePalette, RightPanel
   ├─ canvas/                 FlowCanvas, nodos (ShapeNode) y aristas (EditableEdge)
   ├─ panels/                 PropertiesPanel, MermaidEditor
   └─ ui/                     IconButton, Menu, Toast, EditableText
tests/mermaid.test.ts         Ida y vuelta, casos del parser, fusión y codificación
```

### Conversión lienzo ↔ Mermaid

**Fuente única de verdad.** El store guarda `{ nodes, edges, direction }`. El código es siempre una proyección del documento, salvo mientras el usuario lo edita.

**Lienzo → código** (`serialize.ts`)

| Editor | Mermaid |
| --- | --- |
| Inicio/Fin | `N1([Texto])` |
| Proceso | `N2[Texto]` |
| Decisión | `N3{Texto}` |
| Entrada/Salida | `N4[/Texto/]` |
| Continua / discontinua / gruesa | `-->` / `-.->` / `==>` (sin flecha: `---` / `-.-` / `===`) |
| Etiqueta | `A -->\|texto\| B` |

Las etiquetas solo llevan comillas cuando hace falta; `"`, `#`, `|` y los saltos de línea se codifican como `#quot;`, `#35;`, `#124;` y `<br/>`. Las posiciones y los trazados que Mermaid no expresa se guardan en un comentario que Mermaid ignora:

```
%% @layout {"nodes":{"N1":[240,0]},"edges":{"N5->N2#0":"straight"}}
```

**Código → lienzo** (`analyze.ts` → `parse.ts` → `merge.ts`)

1. `mermaid.parse()` garantiza que el código es Mermaid válido. El parser propio construye el grafo y da mensajes legibles ("Falta cerrar la forma…"). Si el código es Mermaid válido pero no representable, se indica.
2. Soporta `flowchart`/`graph`, direcciones TD/TB/LR/RL/BT, `;`, cadenas `A --> B --> C`, `&`, etiquetas `|x|` y `-- x -->`, y operadores largos. `subgraph`, `style`, `classDef`, `:::`, formas extra y flechas `o`/`x`/bidireccionales se convierten o ignoran con un aviso.
3. Fusión: los nodos conservan su posición (lienzo > `@layout` > dagre) y las aristas su id y trazado (se identifican por origen, destino y nº de aparición). Solo los nodos nuevos sin posición se colocan automáticamente, alineados con el resto.

**Sin bucles:** cada cambio lleva su origen (`canvas` o `code`).

- Un cambio en el lienzo regenera el código solo si el editor no tiene cambios sin aplicar.
- Al escribir código, se aplica 450 ms después de la última pulsación.
- Si el código es inválido, el lienzo conserva el último estado válido. El editor nunca se sobrescribe en silencio: el botón *Descartar* lo regenera desde el lienzo.

### Decisiones de diseño

- **Aristas flotantes:** se anclan al lado más cercano de cada nodo, así las importadas desde Mermaid (que no tienen puntos de anclaje) se ven bien. Las de retorno en diagonal salen hacia atrás y entran por el lateral (en L), y las opuestas entre el mismo par se separan.
- **Formas en SVG** con el tamaño medido del nodo: bordes nítidos a cualquier zoom, y el halo de selección sigue la forma.
- **Mermaid se carga bajo demanda** (varios MB). Si no carga, el parser propio sigue validando.
- **Persistencia validada con zod:** un `localStorage` corrupto o de otra versión no rompe la app, que vuelve al estado inicial.

## Despliegue en Vercel

El repositorio incluye `vercel.json` (Vite, `npm run build`, salida `dist/`, caché larga para `/assets`).

**Opción A, desde GitHub** (también desde el móvil): sube el proyecto a un repositorio. Luego, en vercel.com → *Add New… → Project*, importa el repositorio y pulsa *Deploy*. Cada `git push` vuelve a desplegar.

**Opción B, desde tu ordenador con la CLI:**

```bash
npm install
npx vercel login
npx vercel --prod
```
