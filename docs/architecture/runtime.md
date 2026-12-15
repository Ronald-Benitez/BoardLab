# Interacciones, preview y export

**Cuándo leer:** al añadir una acción, conectar tableros, implementar el preview
o cambiar el HTML exportado.
**Resumen:** las interacciones son un grafo declarativo sobre nodos. El preview
las ejecuta; el export las convierte en navegación estática. Sin servidor, sin
enlaces muertos.
**Secciones:** Modelo · Acciones · Preview · Navegación · Overlays · Export ·
Assets · Accesibilidad · Validación.

## Modelo

```json
{
  "from": "n20",
  "trigger": "click",
  "action": "navigate",
  "to": "13b · Historial"
}
```

- `from` es un nodo del tablero.
- `trigger`: `click` en v1; `long-press` y `swipe` se representan con estados,
  no como gestos.
- `action`: `navigate`, `open-overlay`, `close-overlay`, `back`.
- `to` es un tablero (para navegar/overlay) o vacío (para cerrar/volver).

## Acciones

| Acción | Efecto |
| --- | --- |
| `navigate` | Reemplaza el tablero actual por `to` |
| `open-overlay` | Muestra `to` encima del actual |
| `close-overlay` | Cierra el overlay activo |
| `back` | Vuelve al tablero anterior del historial |

- El historial del preview es una pila de tableros.
- `open-overlay` no rompe la pila; el cierre vuelve al origen.
- No hay transiciones animadas en v1.

## Preview

- Se abre en el mismo servidor o en el export estático.
- Tamaño del tablero escalado al viewport, sin scroll interno salvo que el
  tablero lo pida.
- Click en un nodo con interacción la ejecuta.
- Click en un nodo sin interacción no hace nada; no hay “links” implícitos.
- `Escape` cierra el overlay activo.
- El historial del navegador se sincroniza con `pushState`/`popstate`: atrás y adelante restauran tablero y tema; la acción `back` vuelve al tablero anterior del prototipo.

## Navegación

- Cada tablero tiene una URL estable: `#/light/13-registros`.
- Los IDs con caracteres especiales se codifican.
- Un enlace directo abre el tablero si existe; si no, muestra error.
- El botón atrás del navegador vuelve al tablero anterior.
- La página de inicio del prototipo es configurable (`start` en el workspace).

## Overlays

- Un overlay es un tablero con `size` menor o igual al viewport.
- Se renderiza sobre un fondo semitransparente del propio prototipo.
- `close-overlay`, `Escape` y click en el fondo cierran; el foco queda atrapado en el overlay y vuelve al control de origen al cerrar.
- Un overlay puede navegar a otro tablero; al volver, se cierra el overlay.
- No se permiten overlays anidados en v1.

## Export

- Genera un único HTML autocontenido con todos los tableros, los temas como
  variables CSS y un runtime inline; el tablero inicial se elige con el id que
  se pasa a `export`.
- Cada tablero se renderiza como HTML resuelto, no como JSON.
- El runtime implementa navegación por hash, overlays, `back` y `Escape`.
- Las interacciones se asocian a nodos con `data-interaction`/`data-to`.
- El export funciona con `file://` o con cualquier servidor estático.
- No depende del servidor de BoardLab ni de la API.
- Un destino inexistente en `navigate`/`open-overlay` bloquea el export con
  `VALIDATION_ERROR`.

## Assets

- El JSON referencia rutas relativas al workspace; un asset inexistente
  bloquea el export.
- Al exportar a archivo (`--out`), las imágenes se copian a `assets/` con nombre
  estable por hash y el HTML reescribe las rutas a `assets/...`.
- Sin archivo de salida (gateway o MCP), las imágenes se incrustan como data
  URI para que el HTML siga siendo autocontenido.
- No se incrustan binarios en el JSON.
- Los iconos usan Material Symbols con la fuente incluida localmente o un SVG.

## Accesibilidad

- Cada tablero exportado tiene `lang`, título y jerarquía de encabezados.
- Los nodos con interacción son focos de teclado y responden a `Enter`/`Space`.
- Los overlays atrapan el foco y se cierran con `Escape`.
- Las imágenes tienen `alt` o `role="presentation"`.
- El contraste se hereda de los tokens.

## Validación

Antes de exportar:

- todo `to` existe en la misma página;
- no hay interacciones duplicadas exactas;
- no hay overlays anidados;
- el tablero de inicio existe;
- todos los assets referenciados existen;
- el workspace pasa el validador de esquema.

Un error de interacción no bloquea la edición, pero sí el export: el prototipo no
debe publicarse con enlaces muertos.

## Presentación e interacciones

- El modo presentación reutiliza el mismo runtime y los mismos
  `interactions` del export; no hay un segundo motor.
- La importación de interacciones de Penpot (2680 relaciones: 1240 `navigate`,
  992 `open-overlay`, 448 `close-overlay`) requiere conservar el mapa
  `id Penpot → id BoardLab` y `frame Penpot → boardId`.
- Se deja para después de la revisión de paridad visual; así los cambios de
  diseño no se mezclan con la adopción de relaciones.
- Al importar y al guardar se validan origen, destino, acción y duplicados; los
  overlays anidados quedan fuera de v1.
- Carga bajo demanda por tablero: el peso en RAM es el del tablero activo, no
  el del workspace completo.
