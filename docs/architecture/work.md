# Modo en desarrollo

**Cuándo leer:** al preparar o revisar cambios propuestos por un agente sobre
un proyecto, o al implementar el panel de trabajo del editor.
**Resumen:** una sesión `work` por proyecto guarda un snapshot base en estado
local, calcula el diff actual vs propuesto y lo muestra en CLI, API y editor con
foco, resaltado y comparación lado a lado.
**Secciones:** Flujo · Diff · CLI · API · Editor · Datos · Límites.

## Flujo

1. El agente inicia la sesión **antes** de editar:
   `boardlab work start --title "..." --note "..."`.
2. Opcionalmente marca dónde está trabajando:
   `boardlab work focus <boardId> [nodeId] --note "..."`.
3. Edita tableros por CLI, API o editor como siempre.
4. Consulta `boardlab work status` o `boardlab work diff <boardId>`; el editor
   muestra el panel **En desarrollo**, resalta capas cambiadas y permite abrir
   **Actual vs propuesto**.
5. Al terminar: `boardlab work stop`. No se versiona nada en Git salvo los
   tableros que el proyecto decida guardar.

`work start --force` reinicia la sesión tomando el estado actual como base
nueva. Si no hay sesión activa, el editor se comporta como antes.

## Diff

- La base es el snapshot al iniciar; lo propuesto es el workspace actual.
- Tableros nuevos se marcan `added`; eliminados, `removed`; el resto se compara
  por id de nodo.
- Cambios de nodo: `added`, `removed`, `modified` con motivos `moved`,
  `resized`, `text`, `style`, `renamed`, `props`, `reparented`, `reordered` y
  `type`. También se detectan cambios de título, página, tamaño, estilo raíz e
  interacciones del tablero.
- Cada nodo cambiado incluye su rectángulo absoluto actual y base para dibujar
  los marcadores sin recalcular en el cliente.

## CLI

```bash
boardlab work start [--title "..."] [--note "..."] [--force]
boardlab work status
boardlab work diff [boardId]
boardlab work focus <boardId> [nodeId] [--note "..."]
boardlab work focus --clear
boardlab work stop
```

Todos aceptan `--json` global. `status` devuelve resumen, tableros cambiados,
foco y revisiones actuales para refrescar el editor.

## API

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/api/projects/:id/work` | Estado, resumen, foco y `boardRevs` |
| `POST` | `/api/projects/:id/work/start` | Inicia sesión y toma snapshot |
| `POST` | `/api/projects/:id/work/stop` | Detiene y limpia la sesión |
| `POST` / `DELETE` | `/api/projects/:id/work/focus` | Agrega foco o limpia todo |
| `GET` | `/api/projects/:id/work/diff?board=` | Diff completo (o de un tablero) |
| `GET` | `/api/projects/:id/work/base/:boardId` | Tablero base congelado |

## Editor

- Botón **En desarrollo (N)** en la barra superior: activa/oculta el modo sin
  borrar la sesión.
- Panel lateral con título, nota, resumen, foco, tableros cambiados y capas del
  tablero activo; click en una capa la selecciona y desplaza el canvas.
- Marcas en canvas: verde para nuevo, ámbar para modificado (con fantasma
  `antes` si cambió geometría), rojo discontinuo para eliminado y azul
  discontinuo para foco.
- Lista de capas con insignias (`+`, `~`, `−`, foco) y selector de tableros con
  `●` en los que tienen cambios.
- **Actual vs propuesto**: modal lado a lado con la base y el estado actual,
  marcas opcionales, escala al ancho, diff de nodos al pie y salto a la capa.
- Polling suave cada 4 s: si un agente guarda el tablero activo y el editor no
  tiene cambios sucios, se recarga y actualiza el diff automáticamente.

## Datos

- Metadatos: `.devtools/local/boardlab/work.json`.
- Snapshot base: `.devtools/local/boardlab/work/base/<boardId>.json`.
- Todo vive en estado local del proyecto (fuera de Git); `work stop` lo borra.
- Iniciar con 151 tableros copia ~2.7 MB; el diff se calcula bajo demanda.

## Límites

- El diff es estructural por nodo e interacciones; no compara tokens de tema
  globales ni componentes del kit.
- El foco es una ayuda de navegación; no bloquea edición ni valida reglas de
  producto.
- Los overlays de presentación no muestran el modo en desarrollo.
