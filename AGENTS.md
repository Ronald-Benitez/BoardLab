# AGENTS.md

Contexto e instrucciones para agentes que trabajen en BoardLab.

## Objetivo

BoardLab es un editor de diseño web agent-first. Diseña vistas con HTML, CSS y
JavaScript puro, guarda un JSON de escena como fuente de verdad, permite
componentes reutilizables, drag & drop, redimensionado e interacciones, y exporta
un prototipo HTML navegable. Es agnóstico: cada workspace declara su proyecto.
Sustituye el espejo de Penpot en cualquier proyecto; PocketTool es el primer caso.

## Estado

El estado vigente, la fase activa y el histórico viven en
[`docs/phases.md`](docs/phases.md). No repitas el estado de las fases aquí.

## Mapa de contexto

| Necesitas | Lee | Skill / comando |
| --- | --- | --- |
| Nueva funcionalidad o cambio grande | `docs/README.md` | `/nueva-funcionalidad` |
| Arquitectura, límites y decisiones | `docs/architecture/overview.md` | `boardlab-editor` |
| Esquema de workspace, tableros y nodos | `docs/architecture/schema.md` | `boardlab-schema` |
| Canvas, edición, undo/redo y autosave | `docs/architecture/editor.md` | `boardlab-editor` |
| Tokens, componentes e instancias | `docs/architecture/components.md` | `boardlab-schema` |
| Interacciones, preview y export | `docs/architecture/runtime.md` | `boardlab-editor` |
| Cambios propuestos y modo work | `docs/architecture/work.md` | `boardlab-editor` |
| API, CLI y MCP para agentes | `docs/architecture/agent-api.md` | `boardlab-agent` |
| Importar Penpot (archivo histórico) | `docs/legacy/fase-04-migracion-penpot.md` | `boardlab-parity` |
| Paridad visual app ↔ prototipo | `docs/architecture/parity.md` | `boardlab-parity` |
| Diseño de la UI del editor | `docs/design/AGENTS.md`, `docs/design/overview.md` | `boardlab-editor` |
| Verificación y cierre | `docs/README.md` | `/verificar`, `/cerrar-fase` |
| Auditar documentación | `docs/README.md` | `/docs-audit` |
| Histórico de fases | `docs/legacy/AGENTS.md` | — |

## Reglas globales

- **JSON es la fuente de verdad.** El HTML/CSS es render y export. No edites el
  export como si fuera el original.
- **Vanilla:** HTML, CSS y módulos ES. Sin framework ni bundler. Las
  dependencias se justifican y se mantienen mínimas.
- **Esquema versionado:** `schema` en workspace y tableros. Todo cambio
  incompatible requiere migración y prueba.
- **IDs estables:** no renombres IDs existentes. Usa `rev` para detectar
  escrituras obsoletas y no sobrescribas cambios ajenos.
- **Un tablero a la vez:** solo se renderiza el tablero activo y miniaturas
  perezosas. No cargues todos los tableros de un proyecto grande en memoria.
- **Tokens:** color, tipografía, espacio y radios salen de tokens. No hardcodees
  estilos en nodos o componentes.
- **Componentes:** instancias con props y overrides explícitos. No dupliques
  estilos para “que se vea igual”.
- **Interacciones:** todo destino debe existir. Un botón sin destino es deuda,
  no decoración. El preview debe navegar sin enlaces muertos.
- **Multi-proyecto:** un workspace pertenece a un proyecto y declara su nombre,
  páginas, temas, tokens y mapa de paridad. No hardcodees PocketTool,
  `bright`/`dark` ni rutas de una app concreta en el editor.
- **Datos en el proyecto:** el workspace y el manifiesto
  (`.devtools/project.json`) viven en el repo del proyecto; el estado de
  máquina va en `.devtools/local/` y fuera de Git. Nunca guardes datos reales
  en el repo de BoardLab.
- **Gateway y dist:** `boardlab serve` expone el gateway; `npm run dist` genera
  `dist/boardlab/` con un `AGENTS.md` corto. Los agentes pueden abrirse en la
  carpeta del proyecto de diseño.
- **El proyecto de origen manda:** el editor refleja la app del workspace; no
  inventa campos, reglas ni estados. Si el diseño y el código discrepan, gana el
  código del proyecto.
- **Accesibilidad:** foco, teclado, contraste y etiquetas en la UI del editor y
  en el prototipo exportado.
- **Cambios visibles:** actualiza esquema, pruebas, documentación y plan en el
  mismo cambio.
- **Lectura:** por secciones. No leas `docs/legacy/*` completos; empieza por su
  `**Resumen:**`.
- **Reglas de área:** `docs/design/AGENTS.md` y `docs/legacy/AGENTS.md`.

## Verificación

Antes de cerrar o entregar:

```bash
npm run docs:audit
node --test
```

Cuando exista código, añade la validación del workspace y el smoke test:
abrir el editor, mover/redimensionar, guardar, recargar, previsualizar y
exportar. No cierres una fase con la auditoría, las pruebas o el smoke test en
rojo.

El índice completo vive en [`docs/README.md`](docs/README.md).
