# BoardLab

Editor de diseño web **agent-first** para construir y mantener las vistas de una
app con HTML, CSS y JavaScript puro. Guarda un JSON de escena como fuente de
verdad, permite componentes reutilizables, drag & drop, redimensionado e
interacciones, y exporta un prototipo HTML navegable.

Nació para sustituir el espejo de Penpot de PocketTool: Penpot pesa, tarda en
diseñar y su MCP depende de un plugin y una sesión de navegador. BoardLab apunta
a lo que de verdad se usa: un agente crea y mantiene los tableros, y una persona
puede ajustarlos en un canvas ligero. Es agnóstico: cada workspace declara su
proyecto, sus páginas y sus tokens, sin asumir PocketTool.

## Estado

**Fase 0 — Base documental:** finalizada el 2026-12-09.
**Fase 0.1 — Agnosticismo multi-proyecto:** finalizada el 2026-12-09.
**Fase 1 — Núcleo del editor:** planificada.
**Fase activa:** no hay.

El estado, la fase activa y el histórico viven en
[`docs/phases.md`](docs/phases.md).

## Qué hace

- **Multi-proyecto:** un workspace por app o producto; páginas, tokens y mapa de
  paridad son datos, no constantes del editor.
- **Workspace:** páginas temáticas, tableros, tokens y componentes.
- **Editor visual:** seleccionar, mover, redimensionar, editar texto, capas,
  inspector, snaps, undo/redo y autosave.
- **Componentes:** plantillas con props; instancias con overrides explícitos.
- **Interacciones:** navegar entre tableros, abrir/cerrar overlays y volver.
- **Preview:** recorrer el flujo como un prototipo navegable.
- **Export:** HTML/CSS/JS estático por tablero y PNG para revisión.
- **Agente:** API HTTP, CLI y, más adelante, MCP para crear y editar tableros.
- **Migración:** importar un snapshot `.penpot` de cualquier proyecto y
  comparar; PocketTool es el primer caso.
- **Paridad:** capturas del prototipo contra capturas de la app del proyecto.

## Formato

Un tablero es un documento JSON; el HTML es una consecuencia:

```json
{
  "schema": 1,
  "id": "13 · Registros",
  "page": "light",
  "size": { "w": 390, "h": 844 },
  "root": {
    "type": "frame",
    "children": [
      { "id": "n1", "type": "text", "x": 24, "y": 80, "w": 220, "h": 32,
        "text": "Registros", "token": "text.primary" }
    ]
  },
  "interactions": [
    { "from": "n1", "trigger": "click", "action": "navigate", "to": "12 · Inicio" }
  ],
  "rev": 3
}
```

El workspace completo vive en archivos separados y diffables. El export es HTML
plano con CSS y JS, sin servidor.

## Tecnología

- Node 22 para el servidor local y las herramientas.
- HTML, CSS y módulos ES; sin framework y sin bundler.
- DOM + CSS variables para el renderer.
- Playwright opcional para capturas y paridad.
- `pixelmatch` opcional para el diff visual.

## Documentación

- [Índice y contrato documental](docs/README.md)
- [Estado e histórico de fases](docs/phases.md)
- [Arquitectura general](docs/architecture/overview.md)
- [Esquema](docs/architecture/schema.md)
- [Editor](docs/architecture/editor.md)
- [Componentes y tokens](docs/architecture/components.md)
- [Interacciones y export](docs/architecture/runtime.md)
- [API y CLI para agentes](docs/architecture/agent-api.md)
- [Migración desde Penpot](docs/architecture/migration.md)
- [Paridad visual](docs/architecture/parity.md)
- [Diseño de la UI](docs/design/overview.md)
- [Plan de la Fase 1](docs/plans/fase-01-nucleo-editor.md)
- [Histórico](docs/legacy/README.md)

## Ejecutar

Todavía no hay código de producto. Cuando exista el MVP:

```bash
npm link                  # deja `boardlab` en PATH
boardlab serve            # http://localhost:8788
boardlab validate         # valida el workspace
boardlab export           # HTML + PNG
boardlab inventory        # Markdown de tableros
```

## Verificación

```bash
npm run docs:audit
node --test
```

El smoke test y los criterios reales se definen en la
[Fase 1](docs/plans/fase-01-nucleo-editor.md).

## Relación con los proyectos

BoardLab es un proyecto independiente y agnóstico. Cualquier app o producto
puede mantener su workspace; PocketTool es el primer consumidor, no un requisito.
El proyecto de origen manda: el editor refleja su código y sus capturas, no
inventa campos ni reglas. La migración de un snapshot `.penpot` se hace una vez
por proyecto y se valida por bloques.
