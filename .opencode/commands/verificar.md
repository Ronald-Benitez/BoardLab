---
description: Ejecuta la verificación completa de BoardLab
agent: general
---

Ejecuta la verificación de BoardLab:

```bash
npm run docs:audit
node --test
```

- Si un comando falla, muestra el error real, el archivo y la causa.
- No ocultes fallos ni los resumas como “la acción no se pudo completar”.
- No corrijas nada sin pedir confirmación.
- Cuando exista el MVP, añade:

```bash
boardlab validate
boardlab export
```

- Si la fase toca el editor, abre el workspace, mueve/redimensiona, guarda,
  recarga, previsualiza y comprueba que no hay enlaces muertos.
- Si la fase toca paridad, captura el prototipo y la app, y adjunta el reporte.
- Al final, entrega una tabla con comando, resultado y duración aproximada.
