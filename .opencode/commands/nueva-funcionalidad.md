---
description: Planifica, implementa y verifica una funcionalidad de BoardLab
---

Funcionalidad: $ARGUMENTS

Trabaja en este orden.

## 1. Plan

- Carga `boardlab-docs` y la skill del área (`boardlab-schema`,
  `boardlab-editor`, `boardlab-agent` o `boardlab-parity`).
- Crea o actualiza `docs/plans/fase-NN-...` con decisión, alcance, esquema, UI,
  pruebas y criterios.
- Actualiza `docs/phases.md` solo al iniciar o cerrar la fase.
- No escribas código sin plan aprobado.

## 2. Implementación

- Respeta el esquema versionado y los IDs estables.
- Comparte lógica entre API, CLI y editor.
- Si el cambio toca el formato, añade migración y fixture.
- Si toca la UI, revisa `docs/design/`.
- Añade pruebas y actualiza la documentación en el mismo cambio.

## 3. Verificación

- Ejecuta `npm run docs:audit` y `node --test`.
- Si hay workspace, ejecuta `boardlab validate`.
- Si toca el editor, abre el tablero, mueve, guarda, recarga y previsualiza.
- Si toca export, abre el HTML sin servidor.
- Registra el resultado real, no un resumen optimista.

## Reglas

- JSON es la fuente de verdad; HTML es export.
- Sin framework ni bundler.
- Un tablero a la vez.
- No avances sin aprobación del plan.
