# Diseño de la UI

**Cuándo leer:** al crear o cambiar el workspace, el editor, el inspector, el
preview o el export.
**Resumen:** BoardLab es una herramienta de escritorio con un canvas central,
capas a la izquierda, inspector a la derecha y una barra superior de acciones.
Superficies sólidas, tokens CSS, estados explícitos y teclado.
**Secciones:** Contrato · Pantallas · Layout · Tokens · Estados · Responsive ·
Accesibilidad · Contenido.

## Contrato

- La UI es código; no hay mockup separado.
- El editor es desktop-first; el preview y el export funcionan en móvil.
- La acción principal es editar el tablero activo; la secundaria es
  previsualizar/exportar.
- No se muestran datos que el workspace no tenga. Si falta un token o un
  componente, se indica.
- Los errores muestran archivo, ruta y causa, no un texto genérico.

## Pantallas

| Pantalla | Objetivo |
| --- | --- |
| Workspace | Elegir página y tablero; ver estado y acciones |
| Editor | Canvas, capas, inspector e interacciones |
| Componentes | Ver plantillas, props e instancias |
| Preview | Recorrer el prototipo como usuario |
| Export | Elegir tableros, formato y destino |
| Importar | Cargar un `.penpot` y revisar el mapeo |
| Ajustes | Tema, rejilla, autosave y atajos |

## Layout

**Editor:**

- Barra superior: workspace, página, tablero activo, guardar, preview, export.
- Panel izquierdo: capas y buscador.
- Centro: canvas con reglas y guías.
- Panel derecho: inspector del nodo, componente o interacción.
- Barra inferior: zoom, estado de guardado y coordenadas.

Los paneles laterales se pueden colapsar. El canvas nunca queda debajo de un
panel fijo en pantallas pequeñas.

**Workspace:**

- Lista de páginas (`Bright`, `Dark`) y tableros.
- Tarjetas con miniatura, nombre y número de interacciones.
- Acciones: abrir, duplicar, exportar, borrar.

## Tokens

- Variables CSS con prefijo `--bl-`.
- Semánticos: `bg`, `panel`, `panelMuted`, `border`, `text`, `textMuted`,
  `accent`, `onAccent`, `danger`, `success`, `warning`, `selection`, `guide`.
- Radios: paneles 8–12, botones 8, campos 6.
- Tipografía del sistema; tamaños 12/13/14/16/20.
- Espaciado en múltiplos de 4.
- Iconos SVG inline o caracteres; sin CDN.
- El canvas usa un fondo neutro distinto del panel.

## Estados

- **Workspace vacío:** explica cómo crear o importar un tablero.
- **Tablero vacío:** sugiere añadir un frame o importar.
- **Cargando:** esqueleto del panel; el canvas no parpadea.
- **Error de validación:** lista de rutas y causas.
- **Conflicto de revisión:** opción de recargar o sobrescribir con confirmación.
- **Guardando/guardado:** indicador discreto en la barra inferior.
- **Sin interacciones:** aviso, no error.
- **Export fallido:** causa y tablero afectado.

## Responsive

- Editor: mínimo 1024 px; por debajo, paneles colapsados y canvas a pantalla.
- Preview: se adapta al viewport del tablero; sin scroll horizontal.
- Export: móvil primero, con navegación por hash.
- La web del editor no se usa en un teléfono para editar en v1; el preview sí.

## Accesibilidad

- Contraste AA en claro y oscuro.
- Foco visible en todos los controles.
- Navegación por teclado: capas, inspector y canvas.
- `aria-label` en iconos y handles.
- El canvas tiene una lista de capas equivalente.
- Los overlays atrapan el foco y se cierran con `Escape`.
- Los estados usan texto además de color.

## Contenido

- Textos en español neutro; identificadores técnicos en su idioma.
- Nombres de tablero con la convención `NN · Sección`.
- Los tokens se muestran por nombre semántico.
- Las rutas de archivo se muestran relativas al workspace.
- No se muestran rutas absolutas ni datos personales.
