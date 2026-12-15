# Documentación de BoardLab

**Cuándo leer:** al buscar un documento vigente, el mapa de `docs/` o el
contrato de documentación.
**Resumen:** índice de la documentación vigente y reglas para mantenerla sin
duplicar reglas ni crear archivos gigantes.
**Secciones:** Contrato · Índice · Mantenimiento.

## Contrato

- **Una regla vive en una sola capa.** `AGENTS.md` raíz para lo que aplica
  siempre; `AGENTS.md` de área para una carpeta; skills para procedimientos;
  comandos para atajos; `docs/` para explicación y decisiones.
- **El estado no se repite.** Fases, fase activa e histórico viven solo en
  [`phases.md`](phases.md).
- **El esquema es la fuente de verdad.** `docs/architecture/schema.md` describe
  el formato; el código lo valida. Si discrepan, gana el código hasta que exista
  un plan aprobado.
- **Los documentos largos empiezan con** `**Cuándo leer:**`, `**Resumen:**` y
  `**Secciones:**`.
- **Los enlaces son relativos** y deben resolver. No pegues inventarios de
  archivos que se pueden descubrir con `rg` o `glob`.
- **`docs/legacy/` no es documentación vigente.** Es archivo histórico.
- **Los ejemplos usan datos ficticios** y no incluyen rutas personales ni
  credenciales.

## Índice

### Documentación vigente

- [`phases.md`](phases.md): estado, fase activa y resumen histórico.
- [`architecture/overview.md`](architecture/overview.md): propósito, principios,
  componentes y límites.
- [`architecture/schema.md`](architecture/schema.md): workspace, tableros, nodos,
  estilos, componentes, interacciones, versiones y validación.
- [`architecture/editor.md`](architecture/editor.md): canvas, selección,
  transformaciones, capas, inspector, undo/redo, autosave y rendimiento.
- [`architecture/components.md`](architecture/components.md): tokens, plantillas,
  instancias, props, overrides y registro.
- [`architecture/runtime.md`](architecture/runtime.md): interacciones, preview,
  navegación, overlays y export HTML.
- [`architecture/agent-api.md`](architecture/agent-api.md): API HTTP, CLI, MCP
  futuro, validación, concurrencia y ejemplos.
- [`architecture/migration.md`](architecture/migration.md): estructura del
  `.penpot`, mapeo, spike y fallback.
- [`architecture/parity.md`](architecture/parity.md): capturas, diff visual,
  umbrales y reportes.
- [`architecture/work.md`](architecture/work.md): modo en desarrollo, snapshot
  base, diff actual vs propuesto, foco y comparación en el editor.
- [`design/overview.md`](design/overview.md): contrato visual de la UI del
  editor; reglas en [`design/AGENTS.md`](design/AGENTS.md).
- [`design/parity-checklist.md`](design/parity-checklist.md): criterios de
  paridad app ↔ prototipo exportado.
- [`plans/fase-01-nucleo-editor.md`](plans/fase-01-nucleo-editor.md): plan de la
  Fase 1.
- [`plans/paridad-revision.md`](plans/paridad-revision.md): plan de revisión de
  paridad vista por vista y modal por modal, auditoría de componentes extra y
  ledger de divergencias.
- [`legacy/README.md`](legacy/README.md): índice del archivo histórico; reglas
  en [`legacy/AGENTS.md`](legacy/AGENTS.md).

### Contexto para agentes

Consulta [`../AGENTS.md`](../AGENTS.md) para el mapa de contexto, las reglas
globales y las skills.

## Mantenimiento

- Ejecuta `npm run docs:audit` (o `node scripts/docs-audit.js`) antes de cerrar
  una fase.
- Presupuestos: `AGENTS.md` raíz 6 KB, `AGENTS.md` de área 4 KB,
  `docs/phases.md` 6 KB, `docs/architecture/*.md` 10 KB, skills 4 KB, comandos
  2 KB, documentos normales 20 KB.
- Al crear o mover un documento, actualiza este índice y los enlaces entrantes.
- Al archivar un plan, muévelo a `docs/legacy/fase-NN-tema.md` y añádelo a
  [`legacy/README.md`](legacy/README.md).
- Si un documento supera su presupuesto, recórtalo, divídelo, muévelo a
  `docs/legacy/` o conviértelo en skill.
- El procedimiento completo vive en la skill `boardlab-docs`.
