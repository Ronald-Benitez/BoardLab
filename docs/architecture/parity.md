# Paridad visual

**Cuándo leer:** al comparar el prototipo exportado con la app, definir umbrales
o automatizar capturas.
**Resumen:** Playwright captura el tablero exportado; ADB captura la app. Un
diff con `pixelmatch` marca diferencias y genera un reporte. La revisión humana
decide lo que el diff no puede.
**Secciones:** Pipeline · Capturas · Alineación · Diff · Umbrales · Reporte ·
Mapa · CI · Límites.

## Pipeline

```
BoardLab export ──▶ Playwright ──▶ PNG del tablero
App del proyecto ──▶ adb screencap ──▶ PNG de la app
                         │
                         ▼
                   pixelmatch + reporte
```

- El tablero exportado se captura a su tamaño real, sin zoom.
- La app se captura en un dispositivo con la misma densidad lógica.
- El reporte incluye lado a lado, diff y porcentaje.

## Capturas

- `boardlab screenshot <id> --out shots/` usa Playwright/Chromium.
- `adb exec-out screencap -p` para la app.
- Guardar fuera del repositorio (`/tmp/opencode` o `shots/` gitignored).
- Nombrar `<page>-<board-slug>-<origen>.png`.
- Repetir en claro y oscuro.

## Alineación

- Recortar la barra de estado y la navegación del sistema si la app las incluye.
- Igualar el viewport lógico del proyecto (PocketTool usa `390×844`; ajustar si
  cambia).
- Escalar la captura de la app al tamaño del tablero si la densidad difiere.
- No deformar: mantener proporción y recortar el excedente.

## Diff

- `pixelmatch` con umbral de color configurable.
- Ignorar zonas dinámicas (hora, batería, datos de ejemplo) mediante máscaras.
- Generar:
  - `board.png` (prototipo);
  - `app.png` (app);
  - `diff.png` (rojo donde difiere);
  - `report.json` con porcentaje y cajas.
- El diff no distingue un texto mal escrito de un color distinto; el reporte
  debe permitir inspeccionar.

Implementación: `boardlab parity <id>` usa `src/png.js` (decoder/encoder PNG
propio con `zlib`, sin dependencias) y genera `board.png`, `app.png`,
`diff.png` y `report.json`. La captura de la app se toma con `adb` o se pasa con
`--app-image`; por defecto se escala al tamaño del tablero (`--no-fit` lo
desactiva).

## Umbrales

- **Aprobado:** menos de 1 % de píxeles distintos y sin cajas grandes.
- **Revisar:** 1–5 % o una caja mayor de 20×20.
- **Rechazado:** más de 5 % o diferencias estructurales.
- Los umbrales son una guía, no una verdad absoluta. Un detalle pequeño pero
  importante (un texto truncado) puede requerir revisión manual.
- Los umbrales se ajustan por tablero si hay animaciones o datos dinámicos.

## Reporte

- Tabla por tablero con estado, porcentaje y enlace a las imágenes.
- Las imágenes se guardan fuera del repo o en una carpeta ignorada.
- El reporte se puede adjuntar al cierre de un bloque.
- No se commitean PNG de todos los tableros.

## Mapa

- Cada tablero tiene un `appId` o una ruta conocida en la app del proyecto.
- El mapa vive en `design/boardlab/parity.json`:

```json
{
  "13 · Registros": { "route": "/(records)", "theme": "light" },
  "13b · Historial": { "route": "/(records)/history", "theme": "light" }
}
```

- Si no hay ruta, la captura de la app es manual.
- El mapa se actualiza al añadir un tablero.

## CI

- Opcional en el MVP.
- En CI se puede exportar y capturar el prototipo; la app necesita un
  dispositivo o un emulador, así que la paridad completa no es headless.
- El diff del prototipo contra una referencia versionada sí es headless.
- No bloquees el cierre por falta de dispositivo; deja constancia.

## Límites

- El diff no entiende semántica ni accesibilidad.
- Las fuentes pueden variar por plataforma.
- Los datos de ejemplo deben ser los mismos en app y prototipo.
- Las animaciones y estados transitorios se capturan en un estado fijo.
- La paridad visual no sustituye la revisión de interacciones y textos.
