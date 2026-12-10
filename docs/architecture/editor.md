# Editor

**Cuándo leer:** al implementar o cambiar el canvas, la selección, el
redimensionado, las capas, el inspector, el autosave o el undo/redo.
**Resumen:** el editor es una SPA vanilla que renderiza un solo tablero. El
estado vive en el workspace JSON; el DOM es una proyección. Las operaciones son
comandos reversibles y el guardado es explícito y con `rev`.
**Secciones:** Modelo · Canvas · Selección · Transformaciones · Snapping ·
Capas · Inspector · Texto · Undo/Redo · Autosave · Teclado · Rendimiento ·
Accesibilidad.

## Modelo

- El tablero activo se carga del workspace y se mantiene en memoria.
- Los demás tableros solo existen como metadatos para la lista y las miniaturas.
- El estado de UI (zoom, selección, panel) no se guarda en el tablero.
- Toda mutación pasa por un comando; el DOM se actualiza después.

## Canvas

- Sistema de coordenadas del tablero: origen arriba-izquierda, píxeles CSS.
- Zoom entre 25 % y 200 %; el 100 % muestra el tablero a tamaño real.
- Pan con espacio + arrastre o rueda; zoom con `Ctrl/Cmd + rueda`.
- El lienzo muestra el tablero centrado, con fondo neutro y borde.
- El tamaño del tablero no cambia con el zoom; solo la escala visual.
- Los overlays del editor (guías, selección) viven fuera del DOM del tablero.

## Selección

- Click selecciona el nodo superior bajo el puntero.
- `Shift + click` añade o quita de la selección.
- Arrastrar en vacío dibuja una selección rectangular.
- `Escape` limpia la selección.
- La selección se refleja en el panel de capas.
- Los nodos bloqueados no se mueven ni se redimensionan.

## Transformaciones

- Mover: arrastre del nodo o flechas (1 px; `Shift` 10 px).
- Redimensionar: ocho handles; `Shift` conserva proporción.
- El mínimo es 1×1; no se permiten tamaños negativos.
- El texto se redimensiona y puede crecer en altura si se edita.
- Las imágenes respetan `fit`: `cover`, `contain` o `fill`.
- Los cambios se aplican al soltar, no en cada píxel, para no saturar el
  historial.

## Snapping

- Rejilla de 8 px activable.
- Guías contra bordes y centros del tablero y de nodos hermanos.
- Umbral de 4 px; se muestra una guía cuando engancha.
- `Alt` desactiva el snapping temporalmente.
- El snapping no cambia el modelo hasta soltar.

## Capas

- Árbol con orden Z: el último hijo se dibuja encima.
- Renombrar, duplicar, borrar, agrupar visualmente (sin grupo lógico en v1).
- Arrastrar para reordenar; el orden se refleja en el tablero.
- Ocultar y bloquear son estado de edición, no del export.
- Los IDs no cambian al reordenar.

## Inspector

- Posición, tamaño, estilo, token de color, radio, borde y opacidad.
- Para texto: contenido, fuente, tamaño, peso, interlineado y alineación.
- Para componente: componente, props y overrides.
- Para interacción: trigger, acción y destino.
- Los campos inválidos muestran error inline; no se aplican.

## Texto

- Doble click entra en edición; `Escape` o click fuera confirma.
- El texto se guarda como string plano; los saltos de línea se conservan.
- No hay texto enriquecido por rango en v1.
- La altura puede ser fija o automática; el editor avisa si se recorta.
- Los textos visibles del prototipo deben ser los reales de la app.

## Undo/Redo

- Pila de comandos con límite configurable (por defecto 100).
- Cada comando guarda el estado anterior y el posterior del tablero activo.
- `Ctrl/Cmd + Z` deshace; `Ctrl/Cmd + Shift + Z` rehace.
- Cambiar de tablero vacía la pila o la conserva por tablero; se decide en la
  Fase 1 y se documenta.
- El autosave no crea entradas de historial.

## Autosave

- Debounce de 500–800 ms tras una mutación.
- `PUT /api/boards/:id` con `rev` actual.
- Si el servidor devuelve `409`, se detiene y se muestra conflicto; no se
  sobrescribe.
- Indicador de estado: guardado, guardando, error.
- Al cerrar con cambios pendientes, se avisa.

## Teclado

| Atajo | Acción |
| --- | --- |
| `V` | Selección |
| `H` | Pan |
| `T` | Texto |
| `R` | Rectángulo |
| `Ctrl/Cmd + D` | Duplicar |
| `Delete` | Borrar |
| `Ctrl/Cmd + Z` | Deshacer |
| `Ctrl/Cmd + Shift + Z` | Rehacer |
| `Ctrl/Cmd + S` | Guardar ahora |
| `Escape` | Cancelar selección/edición |

## Rendimiento

- Solo el tablero activo se renderiza.
- Las miniaturas se generan bajo demanda y se cachean.
- Las listas grandes usan virtualización simple.
- Evitar re-render completo en cada movimiento; transformar el nodo y aplicar al
  soltar.
- Presupuesto: abrir un tablero en menos de 100 ms en una laptop modesta.

## Accesibilidad

- La UI del editor tiene foco visible y navegación por teclado.
- Los controles tienen etiqueta; los iconos, `aria-label`.
- El canvas expone una lista de capas navegable como alternativa.
- Los colores de selección y guías tienen contraste suficiente.
