# AGENTS.md — Diseño

Reglas locales del diseño de la UI de BoardLab. La interfaz es código: HTML, CSS
y módulos JS. No hay Penpot ni un espejo separado para el editor.

## Cuándo leer

- Antes de crear o cambiar una pantalla, un panel, un componente o un estado.
- Al revisar accesibilidad, teclado o responsive.

## Orden de lectura

1. [`overview.md`](overview.md): contrato, pantallas, layout y tokens.
2. [`parity-checklist.md`](parity-checklist.md): criterios del prototipo
   exportado frente a la app.

## Reglas

- **La UI es una herramienta, no una demo.** Prioriza densidad legible, foco y
  acciones claras.
- **Canvas primero:** el tablero ocupa el centro; las capas y el inspector son
  laterales y colapsables.
- **Superficies sólidas:** sin glass, sin sombras duras y sin degradados
  decorativos.
- **Tokens CSS:** color, espacio, radio y tipografía en variables. No
  hardcodees valores.
- **Claro y oscuro:** el editor y el prototipo exportado respetan ambos modos.
- **Estados:** vacío, carga, error, conflicto y guardado se diseñan.
- **Teclado:** toda acción principal tiene atajo o acceso por foco.
- **Accesibilidad:** contraste, foco visible, etiquetas y `aria-label`.
- **Responsive:** el editor es desktop-first; el preview y el export se adaptan a
  móvil.
- **Cierre:** actualizar `overview.md` y capturas si cambia una pantalla.

## Verificación

- `npm run docs:audit`.
- Recorrido por teclado y con ratón.
- Revisión de claro/oscuro y zoom.
- Capturas fuera del repositorio.

## Referencias

- [`overview.md`](overview.md)
- [`parity-checklist.md`](parity-checklist.md)
- Skill `boardlab-editor`
