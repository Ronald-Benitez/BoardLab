# Fase 1 — Núcleo del editor

**Cuándo leer:** al implementar o revisar el primer núcleo funcional de BoardLab.
**Resumen:** construir el esquema v1, el validador, el renderer de un tablero, el
shell del editor con mover/redimensionar/texto, el guardado con `rev` y el
export HTML mínimo. Sin componentes avanzados ni importación todavía.
**Estado:** ⏳ Planificada · **Fecha:** 2026-12-09
**Leer solo si:** vas a implementar o revisar el núcleo.
**Relacionado:** [`../phases.md`](../phases.md) · [`../README.md`](../README.md) ·
[`../architecture/schema.md`](../architecture/schema.md).
**Secciones:** Decisión · Alcance · Entregables · Esquema · Renderer · Editor ·
Persistencia · Export · Pruebas · Criterios · Riesgos · Fuera de alcance.

## Decisión

El primer corte demuestra el ciclo completo con un solo tablero: cargar JSON,
validar, renderizar, editar, guardar y exportar. Los componentes, las
interacciones y la importación de Penpot se posponen a fases siguientes para no
mezclar el núcleo con la migración.

## Alcance

- Esquema v2 de workspace, tablero, nodos, estilos y `rev`.
- Validador con errores por ruta.
- Gateway/CLI por proyecto (`project`, `validate`, `boards`, `themes`, `export`).
- Renderer DOM con tokens y CSS variables.
- Shell del editor: capas, canvas, inspector y barra superior.
- Mover, redimensionar, editar texto y borrar.
- Undo/redo básico y autosave con `rev`.
- Export HTML de un tablero con selector de temas.
- Un tablero de ejemplo en el workspace del proyecto.

## Entregables

1. `src/schema.js`, `src/workspace.js`, `src/export.js`, `src/project.js`.
2. `src/server.js` y `editor/` con el shell.
3. `bin/boardlab.js` con `serve`, `project`, `validate`, `boards`, `themes`, `export`.
4. Workspace de ejemplo en `design/boardlab/` del proyecto, no en el repo.
5. Pruebas unitarias y de integración.
6. README y docs actualizados con el flujo real y `dist/` para agentes.

## Esquema

- `workspace.json` con `schema: 2`, `themes`, `defaultTheme`, `pages` y
  `components`.
- `pages/<page>/<slug>.board.json` con `schema: 2`, `id`, `page`, `size`,
  `root`, `interactions`, `rev`.
- Un tablero existe una vez; los temas son archivos de tokens aplicados al
  render y al export.
- Nodos `frame`, `rect` y `text` en este corte.
- Estilos con referencias a tokens.
- Validación de IDs, tipos, tokens, tamaños y ciclos.

## Renderer

- Convierte el árbol JSON en DOM.
- Posicionamiento absoluto dentro del frame.
- Tokens como variables CSS por página.
- Texto con Roboto y saltos de línea.
- Sin componentes todavía; un `component` desconocido falla con un error claro.
- El render es determinista y no depende de la ventana del editor.

## Editor

- Barra superior: workspace, página, tablero, guardar y exportar.
- Panel de capas con árbol y selección.
- Canvas con zoom, pan y selección.
- Inspector de posición, tamaño, estilo y texto.
- Mover y redimensionar con handles.
- Edición de texto con doble click.
- Borrar y duplicar.
- Undo/redo de las operaciones del corte.
- Atajos mínimos: `V`, `T`, `R`, `Delete`, `Ctrl/Cmd+Z`,
  `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+S`, `Escape`.

## Persistencia

- `GET /api/boards/:id` y `PUT /api/boards/:id`.
- `PUT` exige `rev`; si no coincide, `409`.
- Guardado atómico: temporal + `rename`.
- Autosave con debounce.
- Copia `.bak` antes de sobrescribir.
- El renderer no guarda; solo el editor/API.

## Export

- Carpeta `export/` con `index.html`, `styles.css`, `runtime.js` y `assets/`.
- Un tablero en este corte; la navegación se añade en la Fase 2.
- El HTML contiene el árbol resuelto y los tokens como CSS.
- Funciona con `file://`.
- PNG opcional vía Playwright; si no está disponible, se documenta.

## Pruebas

- Validación: IDs duplicados, token desconocido, ciclo, tamaño inválido.
- Renderer: un tablero de fixture produce el DOM esperado.
- Persistencia: guardar, recargar y conservar `rev`.
- Conflicto: `PUT` con `rev` viejo devuelve `409`.
- Editor: mover/redimensionar cambia el modelo y se refleja al recargar.
- Export: el HTML resultante abre y muestra el tablero.
- `npm run docs:audit` en verde.

## Criterios de aceptación

- [ ] `boardlab serve` abre el editor con el workspace de ejemplo.
- [ ] Se puede seleccionar, mover, redimensionar y editar un texto.
- [ ] Guardar y recargar conserva los cambios y la revisión.
- [ ] Un `rev` viejo devuelve conflicto, no sobrescribe.
- [ ] `boardlab validate` detecta un workspace inválido con ruta y causa.
- [ ] `boardlab export` genera un HTML que se abre sin servidor.
- [ ] Solo se renderiza el tablero activo.
- [ ] La documentación y la auditoría están al día.

## Riesgos

- **Empezar por la UI y no por el esquema:** el esquema y el validador van
  primero.
- **Renderizar demasiado:** solo el tablero activo; nada de listar todos los
  tableros del proyecto.
- **Autosave sin conflicto:** `rev` es obligatorio desde el primer corte.
- **Export prematuro:** un solo tablero; la navegación llega en la Fase 2.
- **Scope creep:** componentes, Penpot y paridad no entran aquí.

## Fuera de alcance

- Componentes e instancias.
- Interacciones y overlay.
- Importación de Penpot.
- Paridad con capturas.
- Multi-selección avanzada y snapping complejo.
- Edición vectorial, auto-layout y animaciones.
- API/MCP completa; solo lo necesario para el editor.
