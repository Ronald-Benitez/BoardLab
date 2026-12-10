---
name: boardlab-editor
description: Implementa y mantiene la UI del editor de BoardLab: canvas, selección, mover, redimensionar, capas, inspector, undo/redo, autosave y preview. Úsala para cambios de interacción o rendimiento.
---

# BoardLab Editor

## Invariantes

- Un solo tablero activo en el DOM.
- El estado de UI no se guarda en el tablero.
- Toda mutación pasa por un comando reversible.
- El autosave usa `rev`; si hay conflicto, no sobrescribe.
- El renderer es determinista; el editor no inventa estilos.
- Los atajos no roban el foco del texto.

## Canvas

- Zoom 25–200 %, pan con espacio/rueda.
- Selección por click, `Shift+click` y rectángulo.
- Mover con flechas (1 px; `Shift` 10 px).
- Ocho handles de redimensionado; mínimo 1×1.
- Snapping a rejilla de 8 px y guías; `Alt` lo desactiva.

## Capas e inspector

- Árbol con orden Z y selección sincronizada.
- Renombrar, duplicar, borrar y reordenar.
- Inspector de posición, tamaño, estilo, token, texto o componente.
- Los campos inválidos muestran error inline y no se aplican.

## Undo/Redo

- Pila de comandos con límite (100 por defecto).
- `Ctrl/Cmd+Z` y `Ctrl/Cmd+Shift+Z`.
- El autosave no crea entradas.
- Cambiar de tablero: decide y documenta si la pila se conserva o se limpia.

## Autosave

- Debounce 500–800 ms.
- `PUT` con `rev`.
- `409` → conflicto visible, no sobrescritura.
- Indicador guardado/guardando/error.
- Aviso al cerrar con cambios pendientes.

## Rendimiento

- Solo el tablero activo; miniaturas bajo demanda.
- Transformar en el DOM durante el arrastre y aplicar al soltar.
- Evitar re-render completo por movimiento.
- Abrir un tablero en menos de 100 ms en una laptop modesta.

## Preview

- Navegación por interacciones; sin enlaces implícitos.
- Historial del navegador sincronizado.
- `Escape` cierra overlay.
- El preview usa el mismo renderer que el editor, sin paneles.

## Accesibilidad

- Foco visible y navegación por teclado.
- `aria-label` en iconos y handles.
- Lista de capas navegable como alternativa al canvas.
- Contraste en selección y guías.

## Pruebas

- Transformaciones puras (mover, redimensionar, snap).
- Undo/redo.
- Guardado y conflicto.
- Render del tablero activo.
- Atajos y foco.

## Referencias

- `docs/architecture/editor.md`
- `docs/architecture/runtime.md`
- `docs/design/overview.md`
