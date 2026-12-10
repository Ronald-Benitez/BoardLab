# Checklist de paridad app ↔ prototipo

**Cuándo leer:** al cerrar un bloque, revisar un cambio visual o autorizar la
migración de un tablero.
**Resumen:** criterios mínimos para que el prototipo exportado y la app
representen la misma pantalla, los mismos estados y las mismas interacciones.
**Secciones:** Estructura · Visual · Texto · Componentes · Estados ·
Interacciones · Datos · Cierre.

## Estructura

- [ ] El tablero existe en `Bright` y `Dark` con el mismo nombre y tamaño.
- [ ] La pantalla tiene cabecera, contenido, tabs y FAB si la app los tiene.
- [ ] Un tab de la app tiene un tablero propio; un modal tiene un overlay.
- [ ] Los estados especiales (cerrado, vacío, swipe) están representados.
- [ ] El tablero está en el inventario y es alcanzable desde el inicio.

## Visual

- [ ] Colores, superficies, bordes y radios usan tokens.
- [ ] No hay glass ni sombras duras.
- [ ] El espaciado y los tamaños coinciden con la captura.
- [ ] La pill de grupo está en la cabecera y no tapa el título.
- [ ] Dark conserva contraste y no reutiliza colores de Bright.

## Texto

- [ ] Los textos visibles son los reales de la app, en español de ejemplo.
- [ ] No hay claves crudas ni “Select an option”.
- [ ] Los títulos largos se truncan igual que en la app.
- [ ] La ayuda bilingüe se actualiza si cambió una regla o un flujo.

## Componentes

- [ ] Botones, campos, selects, badges, listas y overlays salen del kit.
- [ ] Un componente nuevo de `src/ui` se añade al kit.
- [ ] Los iconos usan Material Symbols.
- [ ] Los estados disabled/loading/error solo aparecen si son estables.

## Datos

- [ ] Se usan solo columnas existentes.
- [ ] Los importes van en centavos formateados; no se inventan cuentas.
- [ ] Los datos de ejemplo son breves y representativos.
- [ ] Si falta un estado, se creó por UI/backup y se anotó.

## Interacciones

- [ ] Drawer → sección; tabs → tablero; botones → overlay/acción.
- [ ] Los modales abren y cierran; confirmar/cancelar regresan al origen.
- [ ] “Ver todo” y enlaces apuntan a su sección.
- [ ] El preview se recorre sin enlaces muertos.
- [ ] No hay destinos nulos ni duplicados.
- [ ] El swipe se representa con estados, no como gesto.

## Cierre

- [ ] Captura de app y PNG del prototipo comparados.
- [ ] `docs/phases.md` y el plan de la fase actualizados.
- [ ] Hallazgos de app registrados; no se corrigen desde el diseño.
- [ ] `npm run docs:audit` en verde.
- [ ] El builder implementó el diseño aprobado y las pruebas pasan.
