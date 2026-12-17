# Flowchart Studio

Editor visual de diagramas de flujo con **sincronización bidireccional con Mermaid**, las 45 formas de Mermaid 11, grupos y carriles, plantillas, colaboración en tiempo real e IA.

- Autor: Bernard De Freitas
- Stack: React 19 · TypeScript 5.8 · Tailwind CSS 4 · @xyflow/react 12 · Mermaid 11 · Zustand 5 · CodeMirror 6 · dagre · zod · Liveblocks · jsPDF · Vitest · Playwright

## Uso

```bash
npm install
npm run dev            # desarrollo
npm test               # tests unitarios e integración (Vitest)
npm run test:e2e       # tests E2E (Playwright, contra la build de producción)
npm run typecheck      # tipos
npm run build          # build de producción en dist/
npm run build:single   # un único index.html autocontenido en dist-single/
```

Para los E2E en local: `npx playwright install chromium` (o `CHROME_PATH=/ruta/a/chrome npm run test:e2e`).

## Funcionalidades

| Área | Qué incluye |
| --- | --- |
| Formas | Las 45 de Mermaid 11 en 6 categorías con buscador (proceso, decisión, base de datos, documento, varios documentos, espera, entrada manual, límite de bucle, bifurcación, intercalar, resumen, comentarios…), sintaxis clásica o `@{ shape: … }` |
| Contenedores | Grupos y carriles (swimlanes) redimensionables, anidables, que equivalen a `subgraph`. Se entra y se sale de ellos arrastrando, y existen *Agrupar* (Ctrl+G) y *Desagrupar* (Ctrl+Mayús+G). Admiten conexiones al grupo entero y una dirección propia del contenido (`direction LR` dentro del `subgraph`) |
| Edición | Copiar, cortar, pegar, duplicar y seleccionar todo; guías magnéticas; alinear y distribuir; Tab crea el paso siguiente ya conectado; Enter/F2 edita; Alt+flechas navega entre nodos; menú contextual (clic derecho o pulsación larga); búsqueda (Ctrl+F); paleta de comandos (Ctrl+K) |
| Estilos | Relleno, borde, color y tamaño de texto por nodo o selección; color de las conexiones. Se guardan en Mermaid como `style`/`linkStyle` (también se importan `classDef`, `class` y `:::`) |
| Conexiones | Cuatro trazados, tres estilos de línea, con o sin flecha. Se reconectan arrastrando un extremo, admiten puntos intermedios arrastrables y se pueden invertir |
| Mermaid | Editor con números de línea, resaltado, error en su línea con mensaje claro, avisos para lo no representable y vista previa renderizada por Mermaid |
| Diagramas | Biblioteca de diagramas en el navegador (crear, renombrar, duplicar, eliminar) y 8 plantillas listas en 3 idiomas |
| Exportar / importar | PNG, SVG, SVG de Mermaid, PDF, copiar imagen, `.mmd`, JSON y draw.io. Se importa JSON, `.mmd` y draw.io (comprimido o no) |
| Compartir | Enlace con una copia del diagrama comprimida en la URL (sin servidor) |
| Colaboración | Sesiones en tiempo real con Liveblocks: cambios sincronizados por elemento, cursores y avatares |
| IA | Genera un diagrama desde una descripción mediante OpenRouter, con una función serverless de Vercel y código de acceso opcional |
| App | Idiomas español, portugués e inglés; tema claro/oscuro; PWA instalable que funciona sin conexión; adaptada a móvil; error boundary con copia de seguridad |

## Variables de entorno (Vercel → Settings → Environment Variables)

Todas son opcionales: sin ellas, la app funciona y simplemente oculta la función correspondiente. Consulta `.env.example`.

| Variable | Para qué |
| --- | --- |
| `VITE_LIVEBLOCKS_PUBLIC_KEY` | Colaboración. Clave **pública** (`pk_…`) de [liveblocks.io](https://liveblocks.io). Se lee al compilar, así que hay que volver a desplegar tras añadirla |
| `OPENROUTER_API_KEY` | IA. Clave de [openrouter.ai/keys](https://openrouter.ai/keys). Solo vive en el servidor |
| `OPENROUTER_MODEL` | Modelo (por defecto `anthropic/claude-sonnet-4.5`) |
| `AI_ACCESS_CODE` | Si se define, la IA pide este código: evita que terceros gasten tu saldo |

## Arquitectura

```
api/generate.ts            Función serverless (OpenRouter)
src/
├─ types/flow.ts           Modelo: nodos (formas y grupos), aristas, estilos, puntos intermedios
├─ store/                  Zustand: documento, historial con agrupación de cambios, biblioteca, UI, persistencia v2 (migra v1)
├─ lib/
│  ├─ shapes/registry.ts   Catálogo de las 45 formas: geometría SVG, nombres y alias de Mermaid, categorías
│  ├─ mermaid/             parse · serialize · merge · analyze · runtime · syntax · text · language
│  ├─ layout/              dagre jerárquico (grupos como clusters, grupos con dirección propia como cajas, carriles en bandas)
│  ├─ groups.ts            Orden padre→hijo, posiciones absolutas, ajuste de grupos
│  ├─ export/              Imagen/PDF, descargas (incluida la capacidad de descargas de Claude), draw.io
│  ├─ collab/diff.ts       Instantáneas y diferencias por elemento para la colaboración
│  ├─ i18n/                es · pt · en con claves tipadas
│  ├─ templates.ts         Plantillas en Mermaid con textos localizados
│  ├─ share.ts · schema.ts · geometry.ts · helperLines.ts · ids.ts · ai/prompt.ts
├─ hooks/                  Sincronización, colaboración, IA, exportación, comandos, atajos, enlaces
└─ components/             canvas (nodos, aristas, guías, cursores, barra de selección, búsqueda),
                           layout (barra superior, paleta, panel), panels, overlays (diálogos, menú contextual, comandos), ui
tests/                     Vitest: conversor, plantillas, store, draw.io, enlaces, colaboración simulada
e2e/                       Playwright: flujos completos en escritorio y móvil
```

### Conversión lienzo ↔ Mermaid

- **Fuente única de verdad:** el store. El código es una proyección del documento, salvo mientras se edita.
- **Lienzo → código:** se usan las formas clásicas cuando existen (`[ ]`, `( )`, `([ ])`, `{ }`, `[/ /]`, `[( )]`, `[[ ]]`, `{{ }}`, `> ]`, `(( ))`, `((( )))`, `[\ \]`, `[/ \]`, `[\ /]`) y `id@{ shape: …, label: "…" }` para el resto. Los grupos se escriben como `subgraph` (con `direction` si tienen dirección propia), las conexiones a un grupo como `A --> GRUPO`, los estilos como `style`/`linkStyle`, y las posiciones, tamaños, carriles, trazados y puntos intermedios en `%% @layout {…}`.
- **Código → lienzo:** validación en dos capas (Mermaid oficial y parser propio con mensajes traducidos) y fusión que conserva posiciones e ids. Los nodos nuevos se colocan con dagre, alineados con los existentes.
- **Sin bucles:** cada cambio lleva su origen (`canvas`, `code` o `remote`), y el editor nunca se sobrescribe si tiene cambios sin aplicar.

## Despliegue en Vercel

`vercel.json` ya configura Vite (`npm ci`, `npm run build`, `dist/`). Importa el repositorio en Vercel y pulsa *Deploy*. La función `api/generate.ts` se despliega automáticamente.

GitHub Actions (`.github/workflows/ci.yml`) ejecuta tipos, tests unitarios, build y E2E en cada push.
