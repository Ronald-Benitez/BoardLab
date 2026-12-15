# Componentes y tokens

**Cuándo leer:** al crear un componente, cambiar tokens, añadir props, migrar el
kit de un proyecto o revisar por qué una instancia no se actualiza.
**Resumen:** los tokens son la única fuente de color y tipografía; los
componentes son plantillas de nodos con props; las instancias aplican overrides
explícitos. El objetivo es reutilizar sin duplicar estilos.
**Secciones:** Tokens · Plantillas · Instancias · Props · Overrides · Registro ·
Render · Versionado · Kit del proyecto · Reglas.

## Tokens

- Cada tema declara su archivo de tokens (`themes/light.json`,
  `themes/dark.json`, o los nombres que use el proyecto) con color, tipografía,
  espacio y radios.
- Cada token tiene un nombre semántico (`surface`, `text`, `primary`, `danger`).
- Los nodos referencian el nombre, nunca el valor.
- Un token nuevo se añade a todas las páginas temáticas y se documenta.
- El contraste se comprueba en claro y oscuro.

Ejemplo:

```json
{
  "color": {
    "background": "#F7F8FA",
    "surface": "#FFFFFF",
    "text": "#1A1D21",
    "primary": "#45ADBF"
  },
  "font": {
    "body": { "family": "Roboto", "size": 16, "weight": 400 }
  }
}
```

## Plantillas

Una plantilla es un árbol de nodos con props declaradas:

```json
{
  "id": "button.primary",
  "props": {
    "label": { "type": "string", "default": "Continuar" },
    "disabled": { "type": "boolean", "default": false }
  },
  "root": {
    "type": "frame",
    "children": [
      { "id": "bg", "type": "rect", "style": { "fill": "primary", "radius": 12 } },
      { "id": "label", "type": "text", "style": { "fill": "onPrimary" } }
    ]
  }
}
```

- Las plantillas no tienen posición absoluta; se componen dentro de la instancia.
- Los IDs internos son estables dentro de la plantilla.
- Las props tienen tipo, valor por defecto y validación.

## Instancias

```json
{
  "id": "n20",
  "type": "component",
  "component": "button.primary",
  "x": 24,
  "y": 700,
  "w": 342,
  "h": 48,
  "props": { "label": "Guardar" },
  "overrides": {
    "label": { "text": "Guardar" }
  }
}
```

- La instancia define posición y tamaño.
- Las props se resuelven al renderizar.
- Los overrides son locales y explícitos; no modifican la plantilla.
- Si una prop no existe, el validador falla.

Implementación actual: las plantillas viven en `components/` y se resuelven en
`src/components.js`, el editor y el export. Los textos admiten `{{prop}}`;
los estilos también interpolan `{{token}}`. El editor permite añadir instancias
con `+ Componente` y editar props/overrides en el inspector.

## Props

- Tipos del MVP: `string`, `number`, `boolean`, `token`.
- Una prop `token` permite cambiar el color semántico de una instancia sin
  duplicar la plantilla.
- Las props obligatorias sin default deben pasarse.
- No se evalúa código en las props.

## Overrides

- Solo se permiten overrides declarados por la plantilla.
- Un override de texto cambia el contenido de un nodo interno concreto.
- Un override de estilo cambia un token, no un valor arbitrario.
- Los overrides se muestran en el inspector y se pueden quitar.
- Si la plantilla cambia y el override deja de tener sentido, la validación
  avisa.

## Registro

- `components/index.json` lista plantillas y sus props.
- El editor carga solo las plantillas usadas por el tablero activo.
- Un componente no puede referenciar a otro componente en v1 (sin anidamiento).
- Los componentes del kit se nombran `familia.variante`.

## Render

- La instancia se expande a un árbol de nodos con las props resueltas.
- El render usa los mismos primitivos que un nodo normal.
- El DOM de una instancia lleva un `data-component` para depuración.
- El export resuelve las instancias; el HTML final no depende del runtime del
  editor.

## Versionado

- Cambiar la estructura de una plantilla puede romper overrides; sube la versión
  del componente y migra.
- Añadir una prop con default es compatible.
- Renombrar una prop requiere migración.
- Las plantillas se versionan en git con el workspace.

## Kit del proyecto

Componentes mínimos que cada proyecto migra o recrea según su app:

- botón primario, secundario y enlace;
- campo de texto, select, fecha y dinero;
- badge, lista, tabla y tarjeta de resumen;
- header, tabs y drawer;
- overlay, diálogo y confirmación;
- gráficos básicos (como imagen o placeholder en v1).

Es una guía, no un catálogo obligatorio: el kit real sale del proyecto y de su
código. El kit no inventa campos ni estados. Si un componente de la app no
existe en el kit, se añade con su contrato y se documenta.

## Reglas

- No dupliques estilos para que una instancia “se vea igual”.
- No hardcodees colores en nodos.
- No cambies una plantilla para resolver un caso puntual; usa una prop.
- Un componente nuevo se prueba en todas las páginas temáticas.
- Un componente del kit se actualiza cuando cambia en el código del proyecto.
