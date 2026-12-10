---
name: boardlab-agent
description: Mantiene la API HTTP, la CLI y el futuro MCP de BoardLab para que un agente cree y edite tableros. Úsala al añadir endpoints, operaciones en lote, validación o manejo de conflictos.
---

# BoardLab Agent

## Principios

- API y CLI comparten lógica; no dupliques.
- Toda escritura valida el esquema completo.
- Operaciones atómicas por tablero.
- `rev` obligatorio en escrituras.
- La API no inventa tokens, componentes ni destinos.
- El agente puede trabajar sin navegador.

## Endpoints

- `GET /api/workspace`, `/api/boards`, `/api/boards/:id`.
- `PUT /api/boards/:id` con `rev`.
- `POST /api/boards`, `/nodes`.
- `PATCH /api/boards/:id/nodes/:nodeId`.
- `PUT /api/boards/:id/interactions`.
- `POST /api/validate`, `/api/export`.
- `GET /api/screenshot/:id`.

## Operaciones

- Crear tablero con `id`, `page`, `size`.
- Añadir nodo con padre y posición.
- Mover/redimensionar con `PATCH`.
- Instanciar componente con `component` y `props`.
- Reemplazar interacciones en una sola llamada.
- Para cambios masivos, construir el tablero y hacer un `PUT` único.

## Concurrencia

- `rev` actual en cada escritura.
- `409` con revisión actual.
- El cliente recarga o resuelve; no sobrescribe.
- Escritura atómica: temporal + `rename`.

## Errores

- `code`, `message`, `path`, `detail`.
- Códigos: `SCHEMA_INVALID`, `BOARD_NOT_FOUND`, `REV_CONFLICT`,
  `TOKEN_UNKNOWN`, `COMPONENT_UNKNOWN`, `INTERACTION_TARGET_MISSING`,
  `EXPORT_FAILED`.
- La CLI muestra el mismo código y la ruta.

## CLI

```bash
boardlab serve
boardlab validate
boardlab list
boardlab show <id>
boardlab create <id> --page bright --size 390x844
boardlab export
boardlab screenshot <id>
boardlab inventory
```

`--json` en lecturas; `serve` es el único proceso largo.

## MCP

- Envoltorio de la API/CLI, no una segunda implementación.
- Herramientas: `list_boards`, `get_board`, `create_board`, `add_node`,
  `update_node`, `set_interactions`, `validate`, `export`, `screenshot`,
  `inventory`.
- Se añade cuando la API esté estable.

## Flujos

- Crear tablero → nodos → interacciones → validar → exportar.
- Ajustar → `GET` → `PATCH` con `rev` → validar → exportar.

## Referencias

- `docs/architecture/agent-api.md`
- `docs/architecture/schema.md`
- `docs/architecture/runtime.md`
