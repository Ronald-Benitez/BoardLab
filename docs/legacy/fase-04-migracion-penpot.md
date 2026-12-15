# Migración desde Penpot

**Estado:** archivado. Penpot está retirado del flujo activo; el formato JSON
del workspace es la fuente de verdad. Los comandos `import-penpot` e
`import-relations` se conservan como utilidad histórica o de recuperación.

**Cuándo leer:** solo al recuperar o importar un snapshot `.penpot` histórico.
**Resumen:** el `.penpot` es un ZIP con JSON por objeto. La migración es un
spike por bloque: mapear tipos, comparar PNG y decidir. Si la fidelidad no
alcanza, se reconstruye con el agente.
**Secciones:** Artefacto · Estructura · Mapeo · Spike · Fidelidad · Assets ·
Flows · Fallback · Checklist.

## Artefacto

- Entrada: el `.penpot` exportado por el proyecto que se va a migrar.
- El primer caso de referencia es el snapshot de PocketTool
  (`docs/design/penpot/pockettool.penpot`, ~38 MB).
- Formato: ZIP con `manifest.json`, `files/<file>.json` y una carpeta de páginas
  con un JSON por objeto.
- Las páginas del snapshot (`Bright`, `Dark`, `Propuestas`, `Play Store`, etc.)
  son datos del proyecto, no nombres reservados.
- El snapshot se conserva; no se borra al migrar.

## Estructura

1. Leer `manifest.json` para versión y archivo.
2. Leer `files/<file>.json` para páginas y metadatos.
3. Por cada página, recorrer sus objetos y reconstruir el árbol por `parent` e
   `id`.
4. Extraer assets referenciados a `assets/`.
5. Convertir interacciones y flows.

No se debe asumir que el orden de los archivos del ZIP es el orden del árbol.

## Mapeo

| Penpot | BoardLab |
| --- | --- |
| `frame` / `board` | `frame` |
| `rect` | `rect` |
| `text` | `text` |
| `image` | `image` |
| `path` / vector | `image` o reconstrucción manual |
| `group` | `frame` sin fondo |
| `fills` | `style.fill` / token |
| `strokes` | `style.stroke` |
| `border-radius` | `style.radius` |
| `font-family` / `font-size` | `style.font` |
| `interactions` | `interactions` del tablero |
| `flows` | `start` + navegación |

- Los colores se mapean al token más cercano; si no existe, se crea un token y
  se documenta.
- Los radios y espacios se normalizan a la escala.
- Las fuentes se limitan a Roboto y Material Symbols.
- Los vectores complejos se rasterizan o se reconstruyen; no se inventa un
  editor vectorial.

## Comando

```bash
boardlab import-penpot <archivo.penpot> --page Bright --pair-page Dark \
  [--only "13 · Registros"] [--dry-run] [--force]
```

- El importador lee el ZIP, empareja frames por nombre entre las páginas de
  tema y convierte `text`, `rect`, `circle` y `frame` al esquema v2.
- Genera tokens `c-<hex>` y `f-<familia>-<size>-<weight>` en ambos temas; los
  colores de Dark se emparejan por rol y posición con Bright.
- Los tableros existentes se omiten salvo `--force`.

## Spike

1. Elegir un bloque representativo (por ejemplo `13 · Registros`).
2. Convertir todas las páginas temáticas que use el proyecto.
3. Exportar HTML y PNG.
4. Comparar contra la captura de la app.
5. Medir diferencias de layout, texto, color y componentes.
6. Decidir: convertir todo, convertir con retoques o reconstruir.

El spike es obligatorio antes de prometer una migración completa.

## Fidelidad

Criterios:

- estructura y jerarquía correctas;
- posiciones y tamaños dentro de ±2 px en la mayoría de nodos;
- textos y truncamientos correctos;
- tokens de color equivalentes;
- componentes reconocibles;
- interacciones sin destinos nulos.

Si un bloque queda por debajo del umbral, se marca para reconstrucción. No se
acepta una migración “casi” que obligue a retocar cada nodo.

## Assets

- Las imágenes se extraen del ZIP y se guardan en `design/boardlab/assets/`.
- Se deduplican por hash.
- Se referencian por ruta relativa.
- Los iconos de Material Symbols no se extraen como imágenes; se convierten a
  `icon` con el nombre.
- Los assets del snapshot se conservan aunque el tablero se reconstruya.

## Flows

- Penpot puede tener flows automáticos. Se conserva solo el flujo de producto.
- El inicio se configura en `workspace.json` (`start`).
- Las interacciones heredadas o duplicadas se limpian antes de validar.
- Un tablero sin destino se marca como deuda, no como enlace válido.

## Fallback

Si la conversión no es fiable:

- se conserva el snapshot como referencia;
- se reconstruyen los bloques prioritarios con el agente;
- se migran solo los tableros que se van a mantener;
- se documenta la deuda en `docs/phases.md` y en el plan.

No se borra Penpot ni el snapshot hasta que la paridad esté validada.

## Checklist

- [x] `manifest.json` leído y versión compatible.
- [x] Árbol reconstruido por padre/hijo, no por orden de archivos.
- [ ] Assets extraídos y deduplicados.
- [x] Tokens mapeados o creados.
- [x] Interacciones sin destinos nulos.
- [x] Bright y Dark convertidos como temas emparejados.
- [ ] PNG comparado con captura.
- [ ] Bloque aprobado o marcado para reconstrucción.
- [x] Snapshot conservado.
