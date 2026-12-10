---
name: boardlab-schema
description: Mantiene el esquema JSON de BoardLab, el validador, los nodos, tokens, componentes, interacciones y migraciones. Úsala al añadir un tipo de nodo, una prop, un token o un cambio incompatible.
---

# BoardLab Schema

## Invariantes

- `schema` versionado en workspace y tableros.
- IDs únicos y estables; no se renombran al mover.
- Posiciones y tamaños numéricos; sin negativos.
- Los estilos referencian tokens, no valores hex.
- Un componente referencia una plantilla existente y props declaradas.
- Toda interacción tiene origen y destino válidos.
- El validador es la frontera; el renderer no corrige datos inválidos.

## Añadir un tipo de nodo

1. Documenta el tipo y sus campos en `docs/architecture/schema.md`.
2. Añade validación y render.
3. Define el comportamiento en el inspector.
4. Añade un fixture y una prueba de render.
5. Comprueba export HTML.
6. Actualiza la fase y el plan.

## Añadir un token

1. Añádelo a `tokens/bright.json` y `tokens/dark.json`.
2. Comprueba contraste.
3. Úsalo en los componentes, no en nodos sueltos.
4. Actualiza `components.md` si cambia el contrato.
5. Prueba claro/oscuro.

## Añadir un componente

1. Crea la plantilla con props y defaults.
2. Regístralo en `components/index.json`.
3. Renderiza una instancia de prueba.
4. Verifica overrides y validación.
5. Documenta props y variantes en `components.md`.
6. Actualiza el kit de PocketTool si aplica.

## Migraciones

- Cada cambio incompatible sube `schema`.
- Escribe una migración determinista y pruébala con fixtures.
- Guarda `.bak` antes de sobrescribir.
- No migres silenciosamente en el renderer.
- Actualiza `schema.md` y el plan.

## Validación

Errores con `code`, `path` y `detail`. Códigos: `SCHEMA_INVALID`,
`TOKEN_UNKNOWN`, `COMPONENT_UNKNOWN`, `INTERACTION_TARGET_MISSING`,
`REV_CONFLICT`.

## Pruebas

- Fixtures válidos e inválidos.
- IDs duplicados, ciclos y tamaños negativos.
- Token/componente desconocido.
- Interacción sin destino.
- Migración de la versión anterior.

## Referencias

- `docs/architecture/schema.md`
- `docs/architecture/components.md`
- `docs/architecture/runtime.md`
