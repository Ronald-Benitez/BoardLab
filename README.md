# BoardLab

Editor y gateway de diseño **agent-first** para construir y mantener las vistas
de una app con HTML, CSS y JavaScript puro. El workspace vive como JSON
versionado en el proyecto; un agente lo lee, lo valida y lo modifica por CLI,
API o MCP, y el export produce un prototipo HTML navegable con temas.

BoardLab es agnóstico: cada proyecto declara su nombre, páginas, temas y
tokens. PocketTool es el primer caso de migración y consumo, no un requisito.
El editor visual tiene canvas, capas, inspector, mover, redimensionar, editar
texto, guías de alineación, historial de cambios propuestos y modo presentación.

## Qué problemas resuelve

- **Penpot pesado y lento:** sustituye el espejo de Penpot por archivos JSON
  diffables, un servidor local mínimo y un export HTML sin bundler.
- **Diseño atrapado en una UI:** el agente es el usuario principal; puede leer,
  validar y escribir tableros sin abrir un navegador.
- **Duplicar tableros por tema:** un tablero existe una sola vez; claro y oscuro
  son conjuntos de tokens que se aplican al render y al export.
- **Datos de diseño dentro de la herramienta:** el workspace vive en el repo del
  proyecto; el repo de BoardLab solo contiene código y pruebas.
- **Agentes con poco contexto:** el CLI descubre el proyecto desde la carpeta
  actual, expone `--json`, se distribuye como `dist/` con un contrato corto y
  ofrece MCP por stdio.
- **Dependencias pesadas:** Node 22, HTML/CSS/JS puro, sin Docker, sin
  framework y sin bundler. Chromium es opcional para capturas.

## Estado actual

- **Fases 0–5:** finalizadas (núcleo, componentes/tokens/interacciones,
  API/CLI/workspace, importación de Penpot y paridad, export/inventario y
  retirada de Penpot).
- **Modo en desarrollo:** sesiones `work` con snapshot base local, foco, diff
  actual vs propuesto y comparación lado a lado en el editor.
- **MCP:** servidor stdio opcional con 16 herramientas.
- **PocketTool:** 151 tableros, 6393 nodos, 1382 interacciones, 0 divergencias
  abiertas en ledger y kit de 7 componentes reutilizables.
- **Penpot:** retirado del flujo activo; se conserva como archivo histórico y los
  importadores quedan como utilidad de recuperación.

El detalle de fases vive en [`docs/phases.md`](docs/phases.md).

## Arquitectura

```text
Proyecto conectado                          BoardLab (PC)
┌──────────────────────────────┐            ┌─────────────────────────────┐
│ .devtools/project.json       │  manifiesto│ CLI boardlab / boardlab-mcp │
│ design/boardlab/             │◀──────────▶│ Gateway HTTP :8788          │
│   workspace.json             │            │ Validador + renderer/export │
│   themes/*.json              │            │ Editor visual + API :8788   │
│   pages/**/*.board.json      │            │ MCP stdio (opcional)        │
│   components/                │            └─────────────────────────────┘
│ .devtools/local/boardlab/    │
└──────────────────────────────┘
```

- **Workspace en el proyecto:** `design/boardlab/` por defecto; se versiona en
  el Git del proyecto de diseño.
- **Estado local:** `.devtools/local/boardlab/` (fuera de Git); incluye
  snapshots de `work`.
- **Índice reconstruible:** `$XDG_DATA_HOME/boardlab/projects.json` apunta a
  los proyectos; no contiene datos de diseño.
- **Gateway local:** escucha en `127.0.0.1:8788` por defecto; sin Docker.
- **Manifiesto compartido:** `.devtools/project.json` es el mismo que usa
  PocketDeploy; cada herramienta lee su sección y preserva la otra.

## Conceptos y modelo de datos

### Esquema v2: un tablero, varios temas

`workspace.json`:

```json
{
  "schema": 2,
  "themes": {
    "light": "themes/light.json",
    "dark": "themes/dark.json"
  },
  "defaultTheme": "light",
  "pages": [
    { "id": "main", "title": "Principal", "boards": "pages/main" },
    { "id": "settings", "title": "Ajustes", "boards": "pages/settings" }
  ],
  "components": "components/index.json"
}
```

Un tablero (`pages/main/home.board.json`):

```json
{
  "schema": 2,
  "id": "home",
  "title": "Inicio",
  "page": "main",
  "size": { "w": 390, "h": 844 },
  "root": {
    "id": "root",
    "type": "frame",
    "x": 0,
    "y": 0,
    "w": 390,
    "h": 844,
    "style": { "fill": "background" },
    "children": [
      {
        "id": "title",
        "type": "text",
        "x": 24,
        "y": 80,
        "w": 240,
        "h": 32,
        "text": "Inicio",
        "style": { "color": "text" }
      }
    ]
  },
  "interactions": [],
  "rev": 1
}
```

- `pages` agrupa flujos o secciones; **no** son temas.
- `themes` contiene archivos JSON de tokens (`color`, `font`, etc.). El render y
  el export aplican un tema por vez con variables CSS; no se duplican tableros.
- `components` registra plantillas reutilizables con props y overrides.
- `rev` es obligatorio al guardar; un `rev` viejo devuelve `409`.
- Nodos: `frame`, `rect`, `text`, `image`, `icon`, `line`, `component`.
- Los estilos referencian tokens (`color`, `fill`, `stroke`, `font`), nunca
  valores sueltos.

### Interacciones

Cada tablero tiene `interactions` con `from` (id de nodo), `trigger: "click"`,
`action` y `to`:

| Acción | Efecto en el prototipo |
| --- | --- |
| `navigate` | Reemplaza el tablero actual por `to` |
| `open-overlay` | Muestra `to` encima del actual |
| `close-overlay` | Cierra el overlay activo |
| `back` | Vuelve al tablero anterior del prototipo |

El editor y el export usan el mismo grafo; los destinos inexistentes o
duplicados bloquean la validación/export. El runtime de presentación soporta
historial del navegador, overlays con foco atrapado, cierre con fondo/Escape y
cambio de tema.

### Componentes

Una plantilla declara `props` (`string`, `number`, `boolean`, `token`) y un
`root` frame con nodos. Los textos y estilos pueden usar `{{prop}}`; las
instancias llevan `type: "component"`, `component`, `props` y `overrides`
explícitos. El editor y el export resuelven la plantilla; el HTML exportado
lleva `data-component` y no depende del runtime del editor.

PocketTool incluye un kit de 7 plantillas en `design/boardlab/components/`:
`button.primary`, `button.secondary`, `button.link`, `field.input`,
`card.summary`, `badge.status` y `list.row`. Ver
[`design/boardlab/components/README.md`](../PocketTool/design/boardlab/components/README.md)
en el proyecto conectado.

## Requisitos e instalación

- Node.js 22 o superior.
- Nada más para gateway/CLI/editor/export/MCP.
- `unzip` en PATH para `import-penpot` (utilidad histórica).
- Chromium/Chrome para `screenshot` (o define `BOARD_LAB_CHROMIUM`).
- `adb` para `app-shot` y captura de paridad en dispositivo.

```bash
npm install
npm link                 # opcional: deja `boardlab` y `boardlab-mcp` en PATH
npm test                 # 12 pruebas
npm run docs:audit       # auditoría documental
npm run dist             # genera dist/boardlab/
```

`npm run dist` copia `bin/`, `src/`, `editor/`, `package.json`, `README.md` y
un `AGENTS.md` corto a `dist/boardlab/`. Se ejecuta desde cualquier carpeta:

```bash
node /ruta/a/boardlab/dist/boardlab/bin/boardlab.js --version
node /ruta/a/boardlab/dist/boardlab/bin/boardlab-mcp.js --project mi-app
```

`dist/` es un artefacto generado y no se versiona.

## Inicio rápido

En la carpeta del proyecto de diseño:

```bash
boardlab project init --id mi-app --name "Mi App"
boardlab validate
boardlab boards list
boardlab themes list
boardlab serve --port 8788
```

`project init` crea `.devtools/project.json` (si no existe), el workspace
`design/boardlab/workspace.json` y tokens de ejemplo para `light`/`dark` por
defecto (o solo el tema indicado con `--theme`). Después abre
`http://127.0.0.1:8788` para usar el editor.

Todos los comandos aceptan `--json` para salida estable (`{ "ok": true, "data":
... }` o `{ "ok": false, "error": { "code", "message", "detail" } }`) y
`--project <id|ruta>` para elegir proyecto explícito.

## CLI: cómo usar cada comando

### Proyectos

```bash
boardlab project init [dir] --id <id> --name "<nombre>" [--workspace design/boardlab] [--theme light]
boardlab project add <dir>         # registra un proyecto existente
boardlab project list              # id, nombre, ruta
boardlab project show [id]         # proyecto activo
boardlab project remove <id>       # quita del índice; no borra datos
```

El proyecto activo se resuelve por `--project <id|ruta>`, luego por el
manifiesto `.devtools/project.json` más cercano subiendo desde el cwd, luego por
el único proyecto registrado.

### Tableros y temas

```bash
boardlab boards list
boardlab boards get home
boardlab boards get home --json > board.json
boardlab boards set home board.json        # exige rev actual
boardlab boards set home - < board.json    # lee JSON por stdin
boardlab themes list
boardlab validate
```

- `boards set` valida antes de guardar, sube `rev` automáticamente y hace copia
  `.bak`.
- Para crear un tablero: `POST /api/projects/:id/boards` o botón **Nuevo
  tablero** del editor.
- Los temas se editan en `design/boardlab/themes/*.json` y se registran en
  `workspace.json`; `themes list` los muestra.

### Exportar el prototipo

```bash
boardlab export 12-inicio --theme light --out /tmp/prototipo.html
boardlab export 12-inicio --theme dark --out /tmp/prototipo-dark.html
```

- Genera un único HTML autocontenido con todos los tableros, todos los temas y
  el runtime de navegación.
- El tablero inicial es el indicado; la URL/hash usa `#/<tema>/<boardId>`.
- Con `--out`, las imágenes referenciadas se copian a `assets/` junto al HTML
  con nombre estable por hash; sin `--out`, se incrustan como data URI.
- Un asset inexistente o un destino de interacción inválido bloquea el export.
- Atajo del editor: botón **Exportar** (tema activo) y **Presentar** (navegable
  en pestaña nueva).

### Inventario

```bash
boardlab inventory --out /tmp/inventory.md
boardlab inventory --json
```

Genera un inventario con tableros por página, tamaño, nodos, interacciones y
`rev`, además de totales. En PocketTool está versionado en
`design/boardlab/review/inventory.md`.

### Modo en desarrollo (`work`)

Sirve para que una persona revise qué está agregando o cambiando un agente sin
buscar entre cientos de tableros y capas.

```bash
boardlab work start --title "Propuesta de inicio" --note "Agregar banner"
boardlab work focus 12-inicio n43 --note "Nuevo banner"
# ... el agente edita tableros ...
boardlab work status
boardlab work diff 12-inicio
boardlab work diff                 # todos los tableros cambiados
boardlab work focus --clear
boardlab work stop                 # limpia sesión y snapshot base
```

- `work start` toma un snapshot de **todos** los tableros actuales en
  `.devtools/local/boardlab/work/base/` (~2.7 MB para 151 tableros) y lo compara
  con el estado actual. `--force` reinicia la base.
- El diff detecta tableros nuevos/eliminados, nodos nuevos/eliminados y cambios
  `moved`, `resized`, `text`, `style`, `renamed`, `props`, `reparented`,
  `reordered`, `type`; también título, página, tamaño, estilo raíz e
  interacciones.
- `focus` marca dónde está trabajando el agente aunque todavía no haya cambios.
- `work status` incluye resumen, tableros cambiados, foco y revisiones actuales.
- En el editor: botón **En desarrollo (N)**, panel con foco/tableros/capas,
  marcas en canvas (`nuevo`, modificado, fantasma `antes`, eliminado y foco),
  insignias en capas, y modal **Actual vs propuesto** lado a lado.
- El editor refresca cada 4 s: si un agente guarda el tablero activo y no hay
  cambios locales sucios, lo recarga y actualiza las marcas.
- Hay una sola sesión `work` por proyecto (no por agente). Detalle en
  [`docs/architecture/work.md`](docs/architecture/work.md).

### Auditoría y migración

```bash
boardlab audit
boardlab audit 11-drawer
boardlab audit --type overlapText
boardlab audit 11-drawer --fix-occluded --dry-run
boardlab audit 11-drawer --fix-occluded
boardlab migrate
boardlab migrate --dry-run
```

- `audit` detecta nodos ocultos, fuera de tablero, nombres inválidos, textos
  vacíos, tamaño cero, duplicados y textos superpuestos.
- `--fix-occluded` elimina nodos tapados por capas opacas; usa `--dry-run` para
  revisar antes.
- `migrate` anida capas planas con jerarquía por contención y convierte textos
  de iconos a nodos `icon`.

### Capturas y paridad con la app

```bash
boardlab screenshot 13-registros --theme light --out shots/13-registros.png
boardlab app-shot --serial e6194ac1 --out shots/app.png
boardlab parity 13-registros --serial e6194ac1 --theme light \
  --out-dir shots/parity/13-registros
```

- `screenshot` captura el prototipo con Chromium; `app-shot` captura la app por
  ADB.
- `parity` captura o usa `--app-image`/`--board-image`, alinea la captura al
  ancho del tablero, calcula porcentaje de píxeles distintos con decoder/encoder
  PNG propio y genera `board.png`, `app.png`, `diff.png` y `report.json`.
- Opciones: `--threshold`, `--no-fit`, `--stretch`, `--app-crop x,y,w,h`,
  `--out-dir`, `--app-image`, `--board-image`.
- El ledger de divergencias de PocketTool está en
  `design/boardlab/review/ledger.json` y el plan en
  [`docs/plans/paridad-revision.md`](docs/plans/paridad-revision.md).

### Importadores históricos (Penpot)

Penpot está retirado del flujo activo; estos comandos se conservan para
recuperar o migrar snapshots `.penpot`:

```bash
boardlab import-penpot /ruta/snapshot.penpot --page Bright --pair-page Dark
boardlab import-penpot snapshot.penpot --only "13 · Registros" --dry-run
boardlab import-penpot snapshot.penpot --only "13 · Registros" --force
boardlab import-relations snapshot.penpot --page Bright --dry-run
```

- `import-penpot` requiere `unzip`; convierte frames superiores en tableros,
  empareja temas, mapea tokens de color/fuente y omite tableros existentes
  salvo `--force`.
- `import-relations` importa interacciones por nombre/id de frame respetando el
  mapeo de nodos; valida destinos y reporta nodos omitidos.

### Servidor y MCP

```bash
boardlab serve --port 8788 --host 127.0.0.1
boardlab mcp [--project id]
boardlab-mcp [--project id]
```

- `serve` expone editor, gateway HTTP y API de todos los proyectos registrados
  (o el proyecto activo del cwd).
- `mcp` y `boardlab-mcp` hablan MCP JSON-RPC 2.0 por líneas en stdin/stdout; no
  imprimen logs en stdout. Resuelven el proyecto por cwd o `--project`.

## Editor visual

Con `boardlab serve`, abre `http://127.0.0.1:8788`:

- **Canvas:** zoom 25–200 % con botones o `Ctrl/Cmd + rueda`; pan con scroll o
  espacio + arrastre; rejilla de 8 px.
- **Selección:** click selecciona el nodo superior; `Shift + click` suma;
  arrastrar en vacío dibuja selección rectangular; `Escape` limpia.
- **Mover/redimensionar:** arrastre y ocho handles; flechas mueven 1 px
  (`Shift` 10 px). `Alt` desactiva snapping temporalmente.
- **Guías:** snapping a rejilla y a bordes/centros del tablero y hermanos (4 px)
  con líneas visuales.
- **Capas:** árbol jerárquico desplegable, contenedor en inspector, renombrar,
  ocultar/bloquear (estado local), reordenar con Subir/Bajar o arrastrando filas.
- **Inspector:** posición/tamaño, texto, fuente, alineación, color, fondo,
  borde, radio, opacidad, componente (props/overrides) y acciones duplicar,
  borrar, subir/bajar.
- **Altas:** `+ Texto` (`T`), `+ Rect` (`R`), `+ Componente`; `Ctrl/Cmd+D`
  duplica; `Delete` borra.
- **Historial:** `Ctrl/Cmd+Z` deshace; `Ctrl/Cmd+Shift+Z` rehace.
- **Guardado:** autosave con debounce de 700 ms y `rev`; conflicto `409` muestra
  aviso y permite recargar sin sobrescribir.
- **Temas y enlaces:** selector de tema del workspace, **Exportar**, **Presentar**
  y deep links del editor `#/<proyecto>/<tablero>/<tema>`.
- **En desarrollo:** cuando hay `work` activo, botón/panel para activar u
  ocultar el modo, refrescar, ver focos/tableros/capas, seleccionar y centrar
  una capa, alternar marcas y abrir **Actual vs propuesto**. El modal permite
  ver base y propuesta lado a lado, resaltar cambios y saltar a la capa.

## Presentación y export

- **Presentar** abre el HTML autocontenido del tablero activo con el tema activo.
- Navegación por hash `#/<tema>/<boardId>`; `history.pushState`/`popstate`
  sincronizan atrás/adelante del navegador con tablero y tema.
- Click en nodos con interacción: `navigate`, `open-overlay`, `close-overlay`,
  `back`.
- Overlays: stage clonado con tamaño propio, foco atrapado, cierre con
  `Escape`, `close-overlay` o click en el fondo; el foco vuelve al origen.
- Botones de tema si el workspace define más de un tema.
- Teclado: `Enter`/`Space` activan el control enfocado.
- El export funciona con `file://` o servidor estático y no depende de la API.

## Gateway HTTP (API)

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/health` | Estado y versión |
| `GET` | `/api/config` | Versión, puerto y proyectos |
| `GET` | `/api/projects` | Proyectos con conteo de tableros y temas |
| `GET` | `/api/projects/:id` | Resumen del workspace |
| `GET` | `/api/projects/:id/themes` | Tokens por tema y tema por defecto |
| `GET` | `/api/projects/:id/components` | Plantillas de componentes |
| `GET` | `/api/projects/:id/boards` | Lista de tableros |
| `POST` | `/api/projects/:id/boards` | Crea un tablero |
| `GET` | `/api/projects/:id/boards/:boardId` | Tablero JSON |
| `PUT` | `/api/projects/:id/boards/:boardId` | Guarda con `rev`; `409` si choca |
| `DELETE` | `/api/projects/:id/boards/:boardId` | Borra un tablero |
| `GET` | `/api/projects/:id/export/:boardId?theme=` | HTML con temas |
| `GET` | `/api/projects/:id/work` | Estado del modo en desarrollo |
| `POST` | `/api/projects/:id/work/start` | Inicia sesión con snapshot base |
| `POST` | `/api/projects/:id/work/stop` | Detiene y limpia la sesión |
| `POST`/`DELETE` | `/api/projects/:id/work/focus` | Foco de revisión o limpieza |
| `GET` | `/api/projects/:id/work/diff?board=` | Diff actual vs base |
| `GET` | `/api/projects/:id/work/base/:boardId` | Tablero base congelado |

Ejemplo:

```bash
curl -s -X PUT http://127.0.0.1:8788/api/projects/mi-app/boards/home \
  -H 'Content-Type: application/json' \
  -d @board.json
```

Comportamiento concurrente: un agente por proyecto o tableros distintos; cada
tablero usa `rev` optimista y devuelve `409 REV_CONFLICT` si otro agente guardó
antes. El modo `work` es único por proyecto.

## MCP (opcional)

Servidor stdio JSON-RPC 2.0 sin dependencias. Configuración típica del cliente:

```json
{
  "command": "node",
  "args": ["/ruta/a/boardlab/dist/boardlab/bin/boardlab.js", "mcp"]
}
```

También funciona `boardlab-mcp` o el flag global `--project <id|ruta>`.

Herramientas disponibles:

- **Tableros:** `list_boards`, `get_board`, `create_board`.
- **Nodos:** `add_node`, `update_node`, `delete_node`.
- **Interacciones y validación:** `set_interactions`, `validate`.
- **Salida:** `export` (con `out` opcional e `includeHtml`), `screenshot`,
  `inventory`.
- **Trabajo en curso:** `work_start`, `work_status`, `work_diff`,
  `work_focus`, `work_stop`.

`tools/call` devuelve `content: [{ type: "text", text: JSON }]`; los errores de
herramienta usan `isError: true` con código estable. Protocolo soportado:
`initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`,
`prompts/list`.

## Uso por agentes

- Abre el agente en la carpeta del proyecto de diseño; `boardlab` descubre el
  manifiesto sin leer el repo de BoardLab.
- Usa `--json` en CLI o MCP para respuestas estables.
- `dist/boardlab/AGENTS.md` resume comandos, endpoints, errores y reglas.
- Guarda siempre con el `rev` leído; ante `REV_CONFLICT`, relee antes de
  reintentar.
- Para propuestas revisables: `work start` → `work focus` → editar → `work
  status`/`diff`; la persona revisa en **En desarrollo**.
- No dupliques tableros para temas: cambia tokens o exporta con `--theme`.
- No inventes campos de producto: el código de la app manda.

## Datos y Git

| Dato | Ubicación | ¿Git? |
| --- | --- | --- |
| Manifiesto del proyecto | `<proyecto>/.devtools/project.json` | Sí, del proyecto |
| Workspace y tokens | `<proyecto>/design/boardlab/` | Sí, del proyecto |
| Componentes | `<proyecto>/design/boardlab/components/` | Sí, del proyecto |
| Assets | `<proyecto>/design/boardlab/assets/` | Sí, del proyecto |
| Ledger/inventario | `<proyecto>/design/boardlab/review/` | Sí, del proyecto |
| Estado local (`work`) | `<proyecto>/.devtools/local/boardlab/` | No |
| Índice de proyectos | `$XDG_DATA_HOME/boardlab/projects.json` | No |
| Config del gateway | `$XDG_CONFIG_HOME/boardlab/config.json` | No |

BoardLab no guarda datos de proyectos reales en su propio repositorio.

## Penpot como archivo histórico

El flujo activo ya no depende de Penpot: el workspace JSON, el editor, el
export, los componentes y las interacciones viven en BoardLab. El snapshot
`.penpot` se conserva como archivo y los importadores permiten recuperar o
migrar snapshots históricos; el detalle quedó en
[`docs/legacy/fase-04-migracion-penpot.md`](docs/legacy/fase-04-migracion-penpot.md).

## Documentación

- [Índice y contrato documental](docs/README.md)
- [Estado e histórico de fases](docs/phases.md)
- [Arquitectura general](docs/architecture/overview.md)
- [Esquema](docs/architecture/schema.md)
- [Editor](docs/architecture/editor.md)
- [Componentes y tokens](docs/architecture/components.md)
- [Interacciones y export](docs/architecture/runtime.md)
- [Modo en desarrollo y diff propuesto](docs/architecture/work.md)
- [API y CLI para agentes](docs/architecture/agent-api.md)
- [Paridad visual](docs/architecture/parity.md)
- [Migración histórica desde Penpot](docs/legacy/fase-04-migracion-penpot.md)
- [Plan de revisión de paridad](docs/plans/paridad-revision.md)
- [Histórico](docs/legacy/README.md)

## Verificación

```bash
npm test
npm run docs:audit
npm run dist
node dist/boardlab/bin/boardlab.js --version
node dist/boardlab/bin/boardlab-mcp.js --project <id>
```

## Relación con otros proyectos

BoardLab es independiente y agnóstico. PocketTool es el primer consumidor y
caso de migración, no un requisito. Comparte con PocketDeploy el manifiesto
`.devtools/project.json` para que un agente abra un solo contexto de proyecto,
pero cada gateway y cada conjunto de datos son independientes. BoardLab queda
cerrado como herramienta; PocketDeploy continúa como siguiente proyecto.
