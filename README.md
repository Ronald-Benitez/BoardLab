# BoardLab

Editor y gateway de diseño **agent-first** para construir y mantener las vistas
de una app con HTML, CSS y JavaScript puro. El workspace vive como JSON
versionado en el proyecto; un agente lo lee, lo valida y lo modifica por CLI o
API, y el export produce un prototipo HTML navegable con temas.

BoardLab es agnóstico: cada proyecto declara su nombre, páginas, temas y
tokens. PocketTool es el primer caso de migración, no un requisito. El editor
visual tiene canvas, capas, inspector, mover, redimensionar, editar texto y
previsualizar temas.

## Qué problemas resuelve

- **Penpot pesado y lento:** sustituye el espejo de Penpot por archivos JSON
  diffables, un servidor local mínimo y un export HTML sin bundler.
- **Diseño atrapado en una UI:** el agente es el usuario principal; puede leer,
  validar y escribir tableros sin abrir un navegador.
- **Duplicar tableros por tema:** un tablero existe una sola vez; claro y oscuro
  son conjuntos de tokens que se aplican al render y al export.
- **Datos de diseño dentro de la herramienta:** el workspace vive en el repo del
  proyecto, no en BoardLab. El repo de BoardLab solo contiene código y demo.
- **Agentes con poco contexto:** el CLI descubre el proyecto desde la carpeta
  actual, expone `--json` y se distribuye como `dist/` con un contrato corto.
- **Dependencias pesadas:** Node 22, HTML/CSS/JS puro, sin Docker, sin
  framework y sin bundler. Playwright es opcional para capturas.

## Estado actual

- **Fases 0–4:** finalizadas (núcleo, componentes/tokens/interacciones,
  API/CLI/workspace, importación Penpot y paridad con interacciones).
- **Fase 5 — Export, inventario y retirada de Penpot:** finalizada; Penpot queda como archivo histórico y el flujo activo es JSON + BoardLab.

El detalle vive en [`docs/phases.md`](docs/phases.md).

## Arquitectura

```text
Proyecto conectado                          BoardLab (PC)
┌──────────────────────────────┐            ┌─────────────────────────────┐
│ .devtools/project.json       │  manifiesto│ CLI boardlab                │
│ design/boardlab/             │◀──────────▶│ Gateway HTTP :8788          │
│   workspace.json             │            │ Validador + renderer/export │
│   themes/*.json              │            │ Editor visual + API :8788   │
│   pages/**/*.board.json      │            └─────────────────────────────┘
│ .devtools/local/boardlab/    │
└──────────────────────────────┘
```

- **Workspace en el proyecto:** `design/boardlab/` por defecto; se versiona en
  el Git del proyecto de diseño.
- **Estado local:** `.devtools/local/boardlab/` (fuera de Git).
- **Índice reconstruible:** `$XDG_DATA_HOME/boardlab/projects.json` apunta a
  los proyectos; no contiene datos de diseño.
- **Gateway local:** escucha en `127.0.0.1:8788` por defecto; sin Docker.
- **Manifiesto compartido:** `.devtools/project.json` es el mismo que usa
  PocketDeploy; cada herramienta lee su sección y preserva la otra.

## Esquema v2: un tablero, varios temas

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
- `themes` contiene archivos de tokens; el renderer y el export aplican uno a la
  vez con variables CSS.
- El export genera un solo HTML con todos los temas, todos los tableros y la
  navegación de interacciones (`navigate`, `open-overlay`, `close-overlay`,
  `back`); no duplica tableros.
- `rev` es obligatorio al guardar; un `rev` viejo devuelve `409`.
- Nodos del MVP: `frame`, `rect`, `text`, `image`, `icon`, `line`, `component`.

## Requisitos e instalación

- Node.js 22 o superior.
- Nada más para usar el gateway/CLI/editor/export actual.
- `unzip` en PATH para `import-penpot`.
- Chromium/Chrome para `screenshot` (o define `BOARD_LAB_CHROMIUM`).
- `adb` para `app-shot`.
- Playwright/pixelmatch solo si más adelante se automatiza el diff visual.

```bash
npm install
npm link                 # opcional: deja `boardlab` en PATH
npm test                 # pruebas
npm run docs:audit       # auditoría documental
npm run dist             # genera dist/boardlab/
```

`npm run dist` copia `bin/`, `src/`, `package.json` y un `AGENTS.md` corto. Se
ejecuta desde cualquier carpeta:

```bash
node /ruta/a/boardlab/dist/boardlab/bin/boardlab.js --version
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
defecto (o solo el tema indicado con `--theme`).

### Editor visual

Con `boardlab serve` abre `http://127.0.0.1:8788` en el navegador:

- Canvas con zoom (25–200 %), pan por scroll y rejilla de 8 px.
- Capas a la izquierda en árbol desplegable: jerarquía real o inferida por contención geométrica en tableros planos importados; el inspector muestra el contenedor. Inspector a la derecha.
- Arrastrar para mover; ocho handles para redimensionar; flechas 1 px (`Shift` 10 px).
- Selección múltiple con `Shift` + click o selección rectangular en vacío; mover/duplicar/borrar en grupo.
- Ocultar/bloquear capas (estado local del editor), renombrar y reordenar con Subir/Bajar o arrastrando en la lista de capas.
- Guías de alineación con bordes/centros del tablero y nodos hermanos; rejilla de 8 px y `Alt` para desactivar snapping.
- Pan con espacio + arrastre o scroll; zoom con `Ctrl/Cmd + rueda`.
- Iconos: los nodos `type: "icon"` se renderizan con la fuente MaterialIcons embebida (editor y export autocontenido); `import-penpot` y `migrate` convierten textos de Material Symbols a nodos icon.
- Doble click en un texto para editarlo.
- `+ Texto` / `T` y `+ Rect` / `R` añaden nodos; `Ctrl/Cmd+D` duplica; `Delete` borra.
- Undo/redo con `Ctrl/Cmd+Z` y `Ctrl/Cmd+Shift+Z`.
- Autosave con debounce de 700 ms y `rev`; conflicto `409` muestra aviso y recarga.
- Selector de tema `light`/`dark`, botón **Exportar** y **Presentar** (prototipo navegable con interacciones, historial del navegador, overlays y temas).
- **En desarrollo**: panel de trabajo con snapshot base, foco, tableros/capas
  cambiadas, marcas en el canvas y modal **Actual vs propuesto** lado a lado.

### Proyectos

```bash
boardlab project init [dir]        # manifiesto + workspace mínimo
boardlab project add <dir>         # registra un proyecto
boardlab project list              # id, nombre, ruta
boardlab project show [id]         # proyecto activo
boardlab project remove <id>       # quita del índice; no borra datos
```

El proyecto activo se resuelve por `--project <id|ruta>`, luego por el
manifiesto más cercano subiendo desde el cwd, luego por el único registrado.

### Tableros, temas y export

```bash
boardlab boards list
boardlab boards get home
boardlab boards get home --json > board.json
boardlab boards set home board.json        # exige rev actual
boardlab export home --theme dark --out home.html
boardlab validate
boardlab migrate                 # anida capas planas y convierte iconos
boardlab inventory --out inventory.md
boardlab screenshot home --theme dark --out shots/home.png
boardlab app-shot --serial <serial> --out shots/app.png
boardlab parity home --serial <serial> --theme dark
```

`boards set` acepta un archivo o `-` para leer JSON por stdin. El guardado sube
`rev` automáticamente y hace copia `.bak` antes de sobrescribir.

### Modo en desarrollo (cambios propuestos)

Útil cuando un agente va a agregar o modificar vistas y hay que revisar qué
cambió sin buscar entre muchos tableros y capas:

```bash
boardlab work start --title "Propuesta de inicio" --note "Agregar banner"
boardlab work focus 12-inicio n43 --note "Nuevo banner"
# ... el agente edita tableros ...
boardlab work status
boardlab work diff 12-inicio
boardlab work stop
```

El editor muestra el botón **En desarrollo**, un panel con foco, tableros y
capas cambiadas, marcas de `nuevo`/`modificado`/`eliminado`/`antes` en el canvas
y el modal **Actual vs propuesto**. La base se guarda en
`.devtools/local/boardlab/work/` (fuera de Git) y no requiere Penpot. Detalle en
[`docs/architecture/work.md`](docs/architecture/work.md).

### Componentes

`components/index.json` registra las plantillas:

```json
{
  "schema": 1,
  "items": {
    "button.primary": { "template": "components/button.primary.json" }
  }
}
```

Una plantilla declara `props` (tipos `string`, `number`, `boolean`, `token`) y
un `root` frame con nodos. Los textos y estilos pueden usar `{{prop}}` o
`prop: "nombre"`. Una instancia:

```json
{
  "id": "c1",
  "type": "component",
  "component": "button.primary",
  "x": 24,
  "y": 600,
  "w": 160,
  "h": 44,
  "props": { "label": "Guardar" },
  "overrides": { "label": { "text": "Guardar ahora" } }
}
```

- El editor las renderiza y permite editar props/overrides en el inspector.
- `+ Componente` añade una instancia; el servidor valida componente, props y
  overrides (`VALIDATION_ERROR` si algo no existe).
- El export resuelve la plantilla y emite HTML con `data-component`; no depende
  del runtime del editor.

### Paridad

`boardlab parity <boardId>` captura el tablero con Chromium, captura la app por
ADB (o toma `--app-image`), escala la captura al tamaño del tablero, calcula el
porcentaje de píxeles distintos y genera:

- `shots/parity/<boardId>/board.png`
- `shots/parity/<boardId>/app.png`
- `shots/parity/<boardId>/diff.png`
- `shots/parity/<boardId>/report.json`

Opciones: `--theme`, `--threshold` (0–1, por defecto 0.1), `--no-fit`,
`--stretch`, `--app-crop x,y,w,h`, `--out-dir`, `--board-image`, `--app-image`. Por defecto la
captura de la app se escala al ancho del tablero conservando proporción y se
compara el área visible común; `--stretch` fuerza el tamaño del tablero y
`--no-fit` compara píxeles originales. El diff usa un decoder/encoder PNG
propio en Node, sin dependencias externas.

### Importar desde Penpot (utilidad histórica)

Penpot está retirado del flujo activo. Los importadores se conservan para
recuperar snapshots o como fallback de migración:

```bash
boardlab import-penpot /ruta/pockettool.penpot --page Bright --pair-page Dark
boardlab import-penpot snapshot.penpot --only "13 · Registros" --dry-run
boardlab import-penpot snapshot.penpot --only "13 · Registros" --force
```

- Lee el ZIP `.penpot` (requiere `unzip` en PATH).
- Convierte los frames superiores de una página en tableros; `--page` y
  `--pair-page` emparejan colores entre temas (por defecto `Bright`/`Dark`).
- Convierte `text`, `rect`, `circle` y `frame`; ignora componentes Penpot no
  soportados y añade advertencia en el resultado.
- Genera tokens de color/fuente y los añade a los temas; no duplica tableros.
- `--dry-run` cuenta tableros/nodos/colores sin escribir.
- Los tableros existentes se omiten salvo `--force`.

## Gateway HTTP

Escucha en `127.0.0.1:8788` por defecto (configurable con `--port`/`--host`).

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

Respuestas: `{ "ok": true, "data": ... }` o
`{ "ok": false, "error": { "code", "message", "detail" } }`.

Ejemplo de actualización por API:

```bash
curl -s -X PUT http://127.0.0.1:8788/api/projects/mi-app/boards/home \
  -H 'Content-Type: application/json' \
  -d @board.json
```

## MCP (opcional)

BoardLab incluye un servidor MCP por stdio sin dependencias, envoltorio de las
mismas operaciones del CLI/API:

```bash
boardlab mcp
# o el alias
boardlab-mcp --project mi-app
```

Configuración típica del cliente MCP:

```json
{
  "command": "node",
  "args": ["/ruta/a/boardlab/dist/boardlab/bin/boardlab.js", "mcp"]
}
```

Herramientas: `list_boards`, `get_board`, `create_board`, `add_node`,
`update_node`, `delete_node`, `set_interactions`, `validate`, `export`,
`screenshot`, `inventory`, `work_start`, `work_status`, `work_diff`,
`work_focus`, `work_stop`. El proceso habla JSON-RPC 2.0 por líneas en
stdin/stdout y no mezcla logs en stdout.

## Uso por agentes

- Abre el agente en la carpeta del proyecto de diseño; `boardlab` descubre el
  manifiesto sin leer el repo de BoardLab.
- Usa `--json` para respuestas estables.
- `dist/boardlab/AGENTS.md` resume comandos, endpoints, errores y reglas de
  datos.
- Guarda siempre con el `rev` leído; ante `REV_CONFLICT`, vuelve a leer antes
  de reintentar.
- No dupliques tableros para temas: cambia tokens o exporta con `--theme`.

## Datos y Git

| Dato | Ubicación | ¿Git? |
| --- | --- | --- |
| Manifiesto del proyecto | `<proyecto>/.devtools/project.json` | Sí, del proyecto |
| Workspace y tokens | `<proyecto>/design/boardlab/` | Sí, del proyecto |
| Assets | `<proyecto>/design/boardlab/assets/` | Sí, del proyecto |
| Estado local | `<proyecto>/.devtools/local/boardlab/` | No |
| Índice de proyectos | `$XDG_DATA_HOME/boardlab/projects.json` | No |
| Config del gateway | `$XDG_CONFIG_HOME/boardlab/config.json` | No |

BoardLab no guarda datos de proyectos reales en su propio repositorio.

## Penpot como archivo histórico

El flujo activo ya no depende de Penpot: el workspace JSON, el editor, el export
y las interacciones viven en BoardLab. El snapshot `.penpot` se conserva como
archivo y los importadores permiten recuperar o migrar snapshots históricos; el
detalle quedó en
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
- [Migración histórica desde Penpot](docs/legacy/fase-04-migracion-penpot.md)
- [Paridad visual](docs/architecture/parity.md)
- [Plan de la Fase 1](docs/plans/fase-01-nucleo-editor.md)
- [Plan de revisión de paridad](docs/plans/paridad-revision.md)
- [Histórico](docs/legacy/README.md)

## Verificación

```bash
npm test
npm run docs:audit
npm run dist
node dist/boardlab/bin/boardlab.js --version
```

## Relación con otros proyectos

BoardLab es independiente y agnóstico. PocketTool es el primer consumidor y
caso de migración, no un requisito. Comparte con PocketDeploy el manifiesto
`.devtools/project.json` para que un agente abra un solo contexto de proyecto,
pero cada gateway y cada conjunto de datos son independientes.
