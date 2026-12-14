# Plan de fases

**Cuándo leer:** al consultar el estado vigente, la fase activa o el resumen
histórico de BoardLab.
**Resumen:** estado de las fases, fase activa y enlaces al plan y a la
arquitectura. Las reglas no viven aquí.
**Secciones:** Estado · Fase activa · Resultados Fase 0/0.1 · Resumen histórico ·
Decisiones.

**Última actualización:** 2026-12-09

## Estado

| Fase | Estado | Fecha |
| --- | --- | --- |
| Fase 0 — Base documental y contrato | ✅ Finalizada | 2026-12-09 |
| Fase 0.1 — Agnosticismo multi-proyecto | ✅ Finalizada | 2026-12-09 |
| Fase 1 — Núcleo: esquema, renderer y edición | 🚧 En curso | — |
| Fase 2 — Componentes, tokens e interacciones | ⏳ Planificada | — |
| Fase 3 — API/CLI para agentes y workspace real | ⏳ Planificada | — |
| Fase 4 — Importación de Penpot y paridad | ⏳ Planificada | — |
| Fase 5 — Export, inventario y retirada de Penpot | ⏳ Planificada | — |

## Fase activa

Fase 1 — Núcleo; su plan vive en
[`plans/fase-01-nucleo-editor.md`](plans/fase-01-nucleo-editor.md).

Implementado en este corte:

- Esquema v2 con temas sin duplicar tableros, validador y workspace.
- CLI/gateway `boardlab`: proyectos, tableros, temas, export y `serve`.
- Manifiesto compartido `.devtools/project.json` y estado local fuera de Git.
- `npm run dist` genera `dist/boardlab/` con contrato corto para agentes.
- Pendiente de la fase: editor visual (canvas, capas, inspector, undo/redo) y
  renderer editable; el gateway ya permite gestionar y exportar por JSON.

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
