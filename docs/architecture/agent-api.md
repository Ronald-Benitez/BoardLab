# API y CLI para agentes

**Cuándo leer:** al añadir una operación para el agente, cambiar el contrato de
la API o automatizar la creación de tableros.
**Resumen:** la API HTTP y la CLI son la interfaz principal de BoardLab. El
agente lee y escribe el workspace por operaciones pequeñas, validadas y con
revisión. MCP es un envoltorio stdio de las mismas operaciones, no una segunda verdad.
**Secciones:** Principios · Endpoints · Operaciones · CLI · Concurrencia ·
Errores · Autenticación · Flujos · MCP.

## Principios

- La API opera sobre el workspace en disco; el editor es otro cliente.
- Toda escritura valida el esquema completo antes de guardar.
- Las operaciones son atómicas: un tablero se guarda entero.
- La CLI usa la misma lógica que la API; no dupliques.
- El agente puede trabajar sin abrir el navegador.
- La API no inventa datos: si falta un token o un componente, falla.

## Endpoints

Implementados en el gateway actual:

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/api/projects` | Proyectos registrados |
| `GET` | `/api/projects/:id` | Workspace, temas y tableros |
| `GET` | `/api/projects/:id/themes` | Tokens por tema |
| `GET` | `/api/projects/:id/boards` | Lista de tableros (sin árbol completo) |
| `GET` | `/api/projects/:id/boards/:boardId` | Tablero completo |
| `PUT` | `/api/projects/:id/boards/:boardId` | Reemplaza un tablero (con `rev`) |
| `GET` | `/api/projects/:id/export/:boardId?theme=` | HTML con temas |

Planificados para el editor: `POST/PATCH/DELETE` de nodos, componentes,
validación puntual y captura PNG.

## Operaciones

- **Crear tablero:** `POST /api/boards` con `id`, `page`, `size`.
- **Añadir nodo:** `POST /api/boards/:id/nodes` con el nodo y el padre.
- **Mover/redimensionar:** `PATCH` con `x`, `y`, `w`, `h`.
- **Editar texto:** `PATCH` con `text`.
- **Instanciar componente:** `POST` con `type: "component"`, `component` y
  `props`.
- **Conectar interacción:** `PUT /interactions` con el grafo completo.
- **Validar:** `POST /api/validate` antes de exportar.

Para cambios masivos, el agente puede construir el tablero completo y usar
`PUT /api/boards/:id` una sola vez. Es más rápido y evita estados intermedios
inválidos.

## CLI

```bash
boardlab project init --id mi-app --name "Mi App"
boardlab project add /ruta/proyecto
boardlab project list
boardlab validate
boardlab boards list
boardlab boards get home
boardlab boards set home board.json
boardlab themes list
boardlab export home --theme dark --out home.html
boardlab work start --title "Propuesta"
boardlab work status | diff [boardId] | focus <board> [node] | stop
boardlab mcp [--project id]
boardlab serve [--port 8788] [--project id]
```

- `--json` en todos los comandos.
- `serve` y `mcp` son comandos de larga duración.
- El proyecto se resuelve por `--project`, manifiesto cercano al cwd o único
  registrado.
- `work` mantiene el estado en `.devtools/local/boardlab/work/` y expone
  `/api/projects/:id/work` para revisar propuestas sin tocar Git.

## Concurrencia

- El cliente envía `rev`.
- Si `rev` no coincide, `409` con la revisión actual y un resumen de cambios.
- El editor recarga el tablero o pide resolver el conflicto; no sobrescribe.
- El agente puede reintentar leyendo el tablero actualizado.
- Las escrituras usan archivo temporal + `rename`.

## Errores

```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Token desconocido: surfaceAlt",
    "detail": "board.root.children[2].style.fill"
  }
}
```

- Códigos estables actuales: `VALIDATION_ERROR`, `BOARD_NOT_FOUND`,
  `THEME_NOT_FOUND`, `WORKSPACE_NOT_FOUND`, `REV_CONFLICT`,
  `PROJECT_REQUIRED`, `PROJECT_NOT_FOUND`, `BAD_REQUEST`, `WORK_ACTIVE`,
  `WORK_NOT_ACTIVE`, `NODE_NOT_FOUND`.
- La CLI muestra el mismo código y el detalle.
- No se devuelve un stack al cliente.

## Autenticación

- El servidor escucha en `127.0.0.1` por defecto.
- No hay multiusuario ni token en el MVP.
- Si se expone en LAN para el editor, se añade token en una fase posterior.
- La API no está pensada para Internet.

## Flujos

**Crear un tablero desde cero:**

1. `POST /api/boards` con `id`, `page`, `size`.
2. `POST /nodes` para header, contenido y tabs.
3. `PUT /interactions` para drawer/tabs.
4. `POST /api/validate`.
5. `POST /api/export`.

**Ajustar un tablero existente:**

1. `GET /api/boards/:id`.
2. `PATCH` de los nodos afectados con `rev`.
3. Validar y exportar.
4. Comparar captura.

## MCP

- Servidor stdio JSON-RPC 2.0 sin dependencias: `boardlab mcp` o
  `boardlab-mcp` (también `node dist/boardlab/bin/boardlab.js mcp`).
- Resuelve el proyecto como el resto del CLI (`cwd`, `--project`); habla por
  líneas JSON en stdin/stdout y no imprime logs en stdout.
- Herramientas: `list_boards`, `get_board`, `create_board`, `add_node`,
  `update_node`, `delete_node`, `set_interactions`, `validate`, `export`,
  `screenshot`, `inventory`, `work_start`, `work_status`, `work_diff`,
  `work_focus`, `work_stop`.
- Las escrituras usan la misma validación y `rev` que la API; los errores de
  herramienta vuelven con `isError: true` y código estable.
- Configuración típica de cliente MCP:
  `{ "command": "node", "args": ["/ruta/boardlab/dist/boardlab/bin/boardlab.js", "mcp"] }`.
