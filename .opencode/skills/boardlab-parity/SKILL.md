---
name: boardlab-parity
description: Migra tableros desde el snapshot .penpot de PocketTool y verifica paridad visual entre el prototipo exportado y la app. Úsala para importar, comparar capturas o decidir reconstruir un bloque.
---

# BoardLab Parity

## Migración

- El `.penpot` es un ZIP con JSON por objeto.
- Reconstruye el árbol por `parent`/`id`, no por orden de archivos.
- Mapea frame, rect, text, image, group, fills, strokes, radios y fuentes.
- Convierte iconos a `icon` con el nombre de Material Symbols.
- Extrae assets y deduplica por hash.
- Limpia interacciones heredadas y flows automáticos.
- Conserva el snapshot; no borres Penpot hasta validar.

## Spike

1. Elige un bloque representativo (`13 · Registros`).
2. Convierte Bright y Dark.
3. Exporta HTML y PNG.
4. Captura la app.
5. Compara y mide.
6. Decide: convertir todo, retocar o reconstruir.

## Paridad

- Exportar el tablero a tamaño real.
- Capturar la app con `adb exec-out screencap -p`.
- Alinear viewport y recortar barras del sistema.
- Diff con `pixelmatch`.
- Reporte con prototipo, app, diff y porcentaje.
- Umbral orientativo: <1 % aprobado, 1–5 % revisar, >5 % rechazar.
- Revisar a mano textos, truncamientos y detalles semánticos.

## Artefactos

- `shots/<page>-<slug>-board.png`.
- `shots/<page>-<slug>-app.png`.
- `shots/<page>-<slug>-diff.png`.
- `report.json` con porcentaje y cajas.

Fuera del repositorio o en carpeta ignorada.

## Decisión

- Si la fidelidad es buena, migrar el bloque.
- Si no, reconstruir con el agente y dejar el snapshot como referencia.
- Registrar la deuda en `docs/phases.md` y el plan.
- No aceptar una migración que obligue a retocar cada nodo.

## Checklist

- [ ] Árbol reconstruido correctamente.
- [ ] Assets extraídos.
- [ ] Tokens mapeados.
- [ ] Interacciones sin destinos nulos.
- [ ] Bright y Dark convertidos.
- [ ] PNG comparado.
- [ ] Bloque aprobado o marcado.
- [ ] Snapshot conservado.

## Referencias

- `docs/architecture/migration.md`
- `docs/architecture/parity.md`
- `docs/design/parity-checklist.md`
