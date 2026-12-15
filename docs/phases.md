# Plan de fases

**Cuándo leer:** al consultar el estado vigente, la fase activa o el resumen
histórico de BoardLab.
**Resumen:** estado de las fases, fase activa y enlaces al plan y a la
arquitectura. Las reglas no viven aquí.
**Secciones:** Estado · Fase activa · Resultado Fase 1 · Resultados Fase 0/0.1 ·
Resumen histórico · Decisiones.

**Última actualización:** 2026-12-14

## Estado

| Fase | Estado | Fecha |
| --- | --- | --- |
| Fase 0 — Base documental y contrato | ✅ Finalizada | 2026-12-09 |
| Fase 0.1 — Agnosticismo multi-proyecto | ✅ Finalizada | 2026-12-09 |
| Fase 1 — Núcleo: esquema, renderer y edición | ✅ Finalizada | 2026-12-14 |
| Fase 2 — Componentes, tokens e interacciones | ✅ Finalizada | 2026-12-14 |
| Fase 3 — API/CLI para agentes y workspace real | ✅ Finalizada | 2026-12-14 |
| Fase 4 — Importación de Penpot y paridad | 🚧 En curso | — |
| Fase 5 — Export, inventario y retirada de Penpot | ⏳ Planificada | — |

## Fase activa

Fase 4 — Importación de Penpot y paridad.

Implementado en este corte:

- `import-penpot` con emparejamiento de temas Bright/Dark, tokens de color y
  fuente, filtros `--only`/`--dry-run`/`--force` y validación previa.
- Migración real de PocketTool: 148 tableros, 6317 nodos, 42 colores y 62
  fuentes en `design/boardlab/`.
- `inventory` (Markdown/JSON), `screenshot` de tableros con Chromium y
  `app-shot` por ADB.
- Componentes: plantillas en `components/index.json`, props tipadas, overrides
  de texto/estilo, instancias renderizadas en editor y export, validación de
  props/overrides y alta desde el editor (`+ Componente`).
- Interacciones: importadas y validadas 1313 relaciones de Penpot en 140
  tableros (596 navigate, 493 open-overlay, 224 close-overlay; 23 omitidas de
  nodos que ya no existen en el diseño actual). Validación de destinos y
  duplicados en workspace. Botón Presentar en el editor reutiliza el runtime
  del export.
- Gráficos: decisión de no incorporar React Native; lógica pura o SVG/ChartSpec
  estático (documentado en architecture/overview.md y runtime.md).
- Paridad: decoder/encoder PNG propio, `parity` compara prototipo vs captura de
  la app, escala la captura al ancho del tablero, genera `diff.png` y
  `report.json`. `audit` detecta componentes extra (ocultos, fuera de tablero,
  nombres inválidos, vacíos, duplicados) y `--fix-occluded` los elimina.
- Plan de revisión vista/modal en
  [`plans/paridad-revision.md`](plans/paridad-revision.md) y ledger inicial en
  `PocketTool/design/boardlab/review/ledger.json` (148 tableros).
- Auditoría inicial: 120 hallazgos en 18 tableros; `11-drawer` corregido
  eliminando 6 nodos ocultos (incluidos `7:15` y `$2,487.50`).
- Editor: multiselección, selección rectangular, ocultar/bloquear, renombrar,
  reordenar y pan con espacio implementados; guías entre hermanos y arrastre
  para reordenar quedan como refinamiento.
- Capas: árbol desplegable con jerarquía real o inferida por contención para
  tableros planos de Penpot; inspector con contenedor; deep links
  `#/<proyecto>/<tablero>/<tema>` en el editor.
- Migración `boardlab migrate`: los 148 tableros de PocketTool quedaron con
  jerarquía real en el JSON (frames contenedores con hijos en coordenadas
  relativas) e iconos convertidos a `type: "icon"`.
- Canvas: scroll horizontal/vertical corregido (sin recorte por centrado flex);
  zoom con CSS `zoom` que respeta el área desplazable. Iconos MaterialIcons
  embebidos en editor y export.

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
- Deuda de la fase: selección rectangular y multiselección, ocultar/bloquear
  capas, reordenar capas por arrastre, pan con espacio y guías entre hermanos
  quedan para iteraciones posteriores; el flujo principal ya es usable.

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
