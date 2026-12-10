# API y CLI para agentes

**Cuándo leer:** al añadir una operación para el agente, cambiar el contrato de
la API o automatizar la creación de tableros.
**Resumen:** la API HTTP y la CLI son la interfaz principal de BoardLab. El
agente lee y escribe el workspace por operaciones pequeñas, validadas y con
revisión. MCP es un envoltorio futuro, no una segunda verdad.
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

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/api/workspace` | Workspace, páginas y metadatos |
| `GET` | `/api/boards` | Lista de tableros (sin árbol completo) |
| `GET` | `/api/boards/:id` | Tablero completo |
| `PUT` | `/api/boards/:id` | Reemplaza un tablero (con `rev`) |
| `POST` | `/api/boards` | Crea un tablero |
| `DELETE` | `/api/boards/:id` | Borra un tablero (con confirmación) |
| `POST` | `/api/boards/:id/nodes` | Añade un nodo |
| `PATCH` | `/api/boards/:id/nodes/:nodeId` | Mueve/edita un nodo |
| `DELETE` | `/api/boards/:id/nodes/:nodeId` | Borra un nodo |
| `PUT` | `/api/boards/:id/interactions` | Reemplaza interacciones |
| `GET` | `/api/components` | Componentes y props |
| `POST` | `/api/validate` | Valida un workspace o tablero |
| `POST` | `/api/export` | Exporta HTML/PNG |
| `GET` | `/api/screenshot/:id` | PNG de un tablero |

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
boardlab serve [--port 8788] [--workspace ./workspace]
boardlab validate
boardlab list
boardlab show <id>
boardlab create <id> --page bright --size 390x844
boardlab export [--out ./export]
boardlab screenshot <id> [--out ./shots]
boardlab inventory
boardlab import-penpot <archivo.penpot>
```

- `--json` en todos los comandos de lectura.
- `serve` es el único comando de larga duración.
- `import-penpot` es explícito; nunca migra al abrir el workspace.
- `inventory` genera un Markdown con tableros, interacciones y conteos.

## Concurrencia

- El cliente envía `rev`.
- Si `rev` no coincide, `409` con la revisión actual y un resumen de cambios.
- El editor recarga el tablero o pide resolver el conflicto; no sobrescribe.
- El agente puede reintentar leyendo el tablero actualizado.
- Las escrituras usan archivo temporal + `rename`.

## Errores

```json
{
  "error": {
    "code": "SCHEMA_INVALID",
    "message": "token desconocido",
    "path": "root.children[2].style.fill",
    "detail": "surfaceAlt"
  }
}
```

- Códigos estables: `SCHEMA_INVALID`, `BOARD_NOT_FOUND`, `REV_CONFLICT`,
  `TOKEN_UNKNOWN`, `COMPONENT_UNKNOWN`, `INTERACTION_TARGET_MISSING`,
  `EXPORT_FAILED`.
- La CLI muestra el mismo código y la ruta.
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

- Envoltorio de la API/CLI, no una implementación paralela.
- Herramientas previstas: `list_boards`, `get_board`, `create_board`,
  `add_node`, `update_node`, `set_interactions`, `validate`, `export`,
  `screenshot`, `inventory`.
- Se añade cuando la API esté estable y probada.
