# Esquema

**Cuándo leer:** al crear o cambiar el formato del workspace, un tablero, un
nodo, un componente o una interacción.
**Resumen:** el workspace es un conjunto de archivos JSON con `schema`
versionado. Cada tablero tiene un árbol de nodos, tokens, interacciones y una
revisión. El validador es la frontera entre el agente y el renderer.
**Secciones:** Workspace · Páginas · Tablero · Nodos · Estilos · Componentes ·
Interacciones · Revisiones · Validación · Migraciones · Nombres.

## Workspace

```json
{
  "schema": 1,
  "name": "MiApp",
  "pages": ["light", "dark"],
  "tokens": {
    "light": "tokens/light.json",
    "dark": "tokens/dark.json"
  },
  "components": "components/index.json",
  "boards": "pages"
}
```

- `schema` es la versión del formato.
- `name` identifica el proyecto o producto; es libre y no se usa como regla.
- `pages` declara las páginas del workspace. No hay nombres reservados: un
  proyecto puede usar `light`/`dark`, `bright`/`dark`, `brand` o una sola página.
- Las rutas son relativas al workspace.
- No se guardan rutas absolutas ni datos de máquina.
- PocketTool usa `bright` y `dark`; es un ejemplo, no un requisito del formato.

## Páginas

- Una página es un conjunto de tableros con el mismo tema.
- Cada entrada de `pages` tiene su archivo de tokens en `tokens`.
- Si hay varias páginas temáticas, contienen los mismos tableros y cambian solo
  los tokens.
- El nombre de la página no se muestra en el tablero; el tema se aplica por
  tokens.

## Tablero

```json
{
  "schema": 1,
  "id": "13 · Registros",
  "page": "light",
  "size": { "w": 390, "h": 844 },
  "root": { "id": "root", "type": "frame", "children": [] },
  "interactions": [],
  "rev": 3
}
```

- `id` es estable y legible; se usa en enlaces e interacciones.
- `size` es el viewport del tablero, no el tamaño de la ventana del editor.
- `root` es un frame contenedor; sus hijos se posicionan en absoluto.
- `rev` incrementa en cada escritura aceptada.

## Nodos

Tipos del MVP:

| Tipo | Uso | Campos clave |
| --- | --- | --- |
| `frame` | Contenedor y tablero | `children` |
| `rect` | Superficie, tarjeta, fondo | `w`, `h`, `style` |
| `text` | Texto editable | `text`, `style`, `w`, `h` |
| `image` | Imagen | `src`, `fit` |
| `icon` | Material Symbols | `name`, `size`, `color` |
| `line` | Separador | `w`, `h`, `style` |
| `component` | Instancia | `component`, `props`, `overrides` |

Nodo base:

```json
{
  "id": "n1",
  "type": "rect",
  "x": 16,
  "y": 72,
  "w": 358,
  "h": 96,
  "style": {
    "fill": "surface",
    "stroke": "border",
    "radius": 16
  }
}
```

- `x`/`y` son relativos al frame padre.
- `w`/`h` son obligatorios salvo en `icon`, que usa `size`.
- Los IDs son únicos en el tablero.
- Un nodo no puede ser hijo de sí mismo ni crear ciclos.

## Estilos

- Los valores de `style` son referencias a tokens (`surface`, `text`, `primary`)
  o números explícitos para geometría.
- No se guardan colores hex en el JSON salvo en un token.
- Tipografía: `font`, `size`, `weight`, `lineHeight`, `align`.
- Radios, bordes y sombras usan tokens o valores numéricos del sistema.

## Componentes

`components/index.json` registra plantillas:

```json
{
  "schema": 1,
  "items": {
    "button.primary": {
      "template": "components/button.primary.json",
      "props": ["label", "disabled"]
    }
  }
}
```

- Una plantilla es un árbol de nodos con `props` declaradas.
- Una instancia referencia `component` y pasa `props`.
- Los overrides de texto/estilo son explícitos y locales a la instancia.
- Cambiar la plantilla afecta a las instancias sin overrides.

## Interacciones

```json
{
  "from": "n1",
  "trigger": "click",
  "action": "navigate",
  "to": "12 · Inicio"
}
```

Acciones del MVP: `navigate`, `open-overlay`, `close-overlay`, `back`.
- `from` debe existir en el tablero.
- `to` debe existir en la misma página o ser una acción de cierre.
- No se permiten destinos nulos ni duplicados exactos.
- El preview recorre las interacciones; un enlace muerto es un error de
  validación.

## Revisiones

- `rev` empieza en 1 y sube en cada escritura.
- Una escritura con `rev` menor que la actual se rechaza con `409`.
- El editor y la API usan el mismo mecanismo.
- Para cambios en lote, se envía una sola revisión nueva.

## Validación

El validador comprueba:

1. `schema` conocido.
2. IDs únicos y no vacíos.
3. Tipos de nodo permitidos.
4. Tokens existentes.
5. Componentes existentes y props declaradas.
6. Interacciones con origen y destino válidos.
7. Sin ciclos en el árbol.
8. Tamaño y posición numéricos.
9. Assets referenciados existentes.

Un workspace inválido no se renderiza ni se exporta. El error indica archivo,
ruta JSON y causa.

## Migraciones

- Cada cambio incompatible sube `schema` y añade una función de migración.
- Las migraciones son deterministas y probadas con fixtures.
- El workspace migrado se guarda con una copia `.bak` antes de sobrescribir.
- No se migra silenciosamente en el renderer.

## Nombres

- Tableros: `NN · Sección` (por ejemplo `13 · Registros`).
- Tabs: `NNb · Tab`; modales: `NNc · Modal`; estados: `NNd · Estado`.
- Páginas: libres; el ejemplo de PocketTool usa `bright` y `dark`.
- IDs de nodo: cortos y estables; no se renombran al mover.
- Componentes: `familia.variante` (por ejemplo `button.primary`).
