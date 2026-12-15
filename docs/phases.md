# Plan de fases

**Cuándo leer:** al consultar el estado vigente, la fase activa o el resumen
histórico de BoardLab.
**Resumen:** estado de las fases, fase activa y enlaces al plan y a la
arquitectura. Las reglas no viven aquí.
**Secciones:** Estado · Fase activa · Resultado Fase 5 · Resultado Fase 4 · Resultado Fase 1 ·
Resultados Fase 0/0.1 · Resumen histórico · Decisiones.

**Última actualización:** 2026-12-14

## Estado

| Fase | Estado | Fecha |
| --- | --- | --- |
| Fase 0 — Base documental y contrato | ✅ Finalizada | 2026-12-09 |
| Fase 0.1 — Agnosticismo multi-proyecto | ✅ Finalizada | 2026-12-09 |
| Fase 1 — Núcleo: esquema, renderer y edición | ✅ Finalizada | 2026-12-14 |
| Fase 2 — Componentes, tokens e interacciones | ✅ Finalizada | 2026-12-14 |
| Fase 3 — API/CLI para agentes y workspace real | ✅ Finalizada | 2026-12-14 |
| Fase 4 — Importación de Penpot y paridad | ✅ Finalizada | 2026-12-14 |
| Fase 5 — Export, inventario y retirada de Penpot | ✅ Finalizada | 2026-12-14 |

## Fase activa

No hay fase activa. BoardLab queda cerrado; el siguiente proyecto es
PocketDeploy.

## Resultado Fase 5

- Export: assets validados; con `--out` se copian a `assets/` por hash y sin
  archivo se incrustan como data URI.
- Inventario final PocketTool: 151 tableros, 6393 nodos, 1382 interacciones;
  export de control y `validate` en verde.
- Penpot retirado del flujo activo: migración en
  `docs/legacy/fase-04-migracion-penpot.md`; importadores como utilidad
  histórica.
- MCP stdio (`boardlab mcp` / `boardlab-mcp`): 16 herramientas de tableros,
  nodos, validación, export, screenshot, inventario y `work`.
- Kit PocketTool: 7 plantillas (`button.*`, `field.input`, `card.summary`,
  `badge.status`, `list.row`) con props/overrides.
- Verificación: 12 pruebas, `docs:audit` y `dist` en verde.

## Resultado Fase 4

- `import-penpot` empareja Bright/Dark, tokens y fuentes, con filtros y
  validación previa. Migración real de PocketTool: 148 tableros migrados (151
  actuales), jerarquía real e iconos `type: "icon"`.
- `inventory` (Markdown/JSON), `screenshot` con Chromium y `app-shot` por ADB.
- Componentes: plantillas, props tipadas, overrides, instancias en editor/export
  y alta desde el editor (`+ Componente`).
- Interacciones: 1382 relaciones en 143 tableros (663 `navigate`, 495
  `open-overlay`, 224 `close-overlay`) importadas y validadas (destinos,
  duplicados, triggers). Subsecciones internas validadas: drawer expandido,
  Finanzas/Catálogos, Compromisos/Análisis, Resumen/Evolución (`16e`),
  Presupuestos/Plantillas. Botón **Presentar** reutiliza el runtime del export.
- Gráficos: sin React Native; lógica pura o SVG/ChartSpec estático.
- Paridad: revisión por lotes cerrada; ledger en
  `PocketTool/design/boardlab/review/ledger.json` con 151 tableros (139
  `approved`, 12 `reference`) y 0 divergencias abiertas.
- Auditoría: corregidos los hallazgos de nodos fuera de tablero, nombres y
  textos superpuestos; quedan 3 `out-of-bounds` intencionales aceptados en
  ledger (`13-registros`, `25f-selector-swipe`).
- Editor: multiselección, selección rectangular, ocultar/bloquear, renombrar,
  reordenar (botones o arrastre en capas), pan con espacio, snapping 8 px,
  guías de alineación con tablero/hermanos, capas jerárquicas, zoom y deep
  links. Presentación con historial del navegador, overlays con foco atrapado,
  cierre por fondo/Escape y tema.
- Canvas: scroll corregido, CSS `zoom` y MaterialIcons embebidos.
- Extensión: modo en desarrollo (`boardlab work`) con snapshot base local,
  foco, diff actual vs propuesto, marcas en el editor y comparación lado a lado.
- Verificación: 10 pruebas, `docs:audit` y validación del workspace en verde.

## Resultado Fase 1

- Esquema v2 con temas sin duplicar tableros, validador y workspace.
- CLI/gateway `boardlab`: proyectos, tableros, temas, export y `serve`.
- Editor visual vanilla: canvas con zoom, capas, inspector, mover,
  redimensionar, edición de texto, añadir/duplicar/borrar, undo/redo,
  autosave con `rev` y conflicto `409`, selector de temas y export.
- Export multi-tablero con temas, navegación, overlays y validación de destinos.
- Manifiesto compartido `.devtools/project.json` y estado local fuera de Git.
- `npm run dist` genera `dist/boardlab/` con contrato corto para agentes.
- Verificación: 3 pruebas, `docs:audit` y smoke de gateway/editor.

## Resultado Fase 0

- Repositorio y estructura documental creados antes que el código de producto.
- Contrato documental, índice, fases, arquitectura, diseño y plan de la Fase 1.
- Skills y comandos para mantenimiento, verificación y cierre.
- Auditoría de documentación (`scripts/docs-audit.js`) con presupuestos,
  cabeceras, índices, enlaces y anclas.
- Decisiones cerradas: JSON como fuente de verdad, HTML/CSS/JS puro, render de
  un tablero a la vez, componentes con props y export estático.

## Resultado Fase 0.1

- El workspace declara nombre, páginas y tokens del proyecto; no hay páginas
  reservadas ni PocketTool hardcodeado.
- Reglas generalizadas: “el proyecto de origen manda”, kit del proyecto y
  paridad contra la app del workspace.
- PocketTool queda como primer caso de migración y paridad, no como requisito.
- Documentación alineada en README, AGENTS, esquema, componentes, migración y
  paridad.

## Resumen histórico

BoardLab nace de una limitación concreta: Penpot y su MCP consumían RAM, la
edición era lenta y el agente era el único que diseñaba. En lugar de replicar
Figma, BoardLab se limita a lo que el flujo necesita: tableros, tokens,
componentes, interacciones y export, en un formato que un agente puede leer y
escribir sin una sesión de navegador.

## Decisiones

- Arquitectura y límites: [`architecture/overview.md`](architecture/overview.md).
- Esquema: [`architecture/schema.md`](architecture/schema.md).
- Contrato de la UI: [`design/overview.md`](design/overview.md).
- Plan de la siguiente fase: [`plans/fase-01-nucleo-editor.md`](plans/fase-01-nucleo-editor.md).
- Reglas globales: [`../AGENTS.md`](../AGENTS.md).
