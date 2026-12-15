# Plan de revisión de paridad

**Cuándo leer:** al revisar una vista, modal o estado de PocketTool contra la app
real, o al actualizar divergencias de diseño.
**Resumen:** revisión vista por vista y modal por modal usando capturas reales
por ADB, `boardlab parity` y `boardlab audit`. Cada tablero se cierra solo si
el diff está aprobado, no tiene componentes extra y su divergencia quedó
registrada en el ledger del proyecto.
**Secciones:** Objetivo · Inventario · Flujo por tablero · Componentes extra ·
Divergencias · Ledger · Lotes · Criterios · Comandos.

## Objetivo

- Igualar cada vista y modal de BoardLab con la app real de PocketTool.
- Detectar y eliminar componentes extra que no pertenecen a la pantalla: nodos
  tapados por capas opacas, textos numéricos ocultos, nodos fuera de límites,
  duplicados, placeholders o nombres inválidos.
- Mantener un registro único de divergencias con estado y resolución.
- Dejar evidencia reproducible (capturas, diff y reporte) por tablero.

Fuente de verdad: el código y la app de PocketTool. BoardLab refleja; no
inventa pantallas, textos ni estados.

## Inventario

El workspace de PocketTool tiene **151 tableros** (148 migrados más
`11-drawer-planificacion`, `11-drawer-modulos` y `16e-evolucion`):

- **Sistema de diseño (01–10):** tokens, tipografía, superficies, acciones,
  formularios, datos, feedback, listas y diálogo base. Se usan como referencia
  de tokens y componentes; no se comparan 1:1 con la app.
- **Navegación y vistas principales (11–28):** drawer, inicio, registros,
  compromisos, personas, resumen, créditos, ahorros, compras, presupuestos,
  vehículo, cierre, ayuda, ajustes, bolsas, datos/IA, widgets y recordatorios.
- **Modales y overlays:** diálogos de confirmación/eliminación, filtros,
  selectores, editores, formularios, hojas de importación/exportación y
  variantes vacías/error.
- **Estados y notificaciones:** vacíos, vencidos, permisos, notificaciones y
  widgets.

El ledger en `design/boardlab/review/ledger.json` del proyecto enumera los 151
tableros con `kind`, `group`, `status` y `divergences`; todos tienen estado
terminal (`139 approved`, `12 reference`) y no quedan divergencias abiertas.

## Flujo por tablero

1. **Elegir tablero y estado real:** identificar ruta o acción en la app que
   abre la vista/modal, grupo de datos, idioma y tema. Registrar en el ledger.
2. **Navegar la app** hasta el estado exacto (vista base, modal abierto, vacío,
   error, etc.).
3. **Capturar app y prototipo:**
   - App: `adb exec-out screencap -p` o `boardlab parity ... --serial`.
   - Prototipo: `boardlab screenshot <id> --theme <tema>` o vía `parity`.
4. **Correr paridad:**
   `boardlab parity <id> --serial <serial> --theme light --out-dir shots/parity/<id>`
   y revisar `board.png`, `app.png`, `diff.png` y `report.json`.
5. **Auditar componentes extra:**
   `boardlab audit <id>` y revisar cada hallazgo (`occluded`, `out-of-bounds`,
   `bad-name`, `empty-text`, `zero-size`, `duplicate`).
6. **Clasificar divergencias:** anotar tipo, severidad y evidencia en el
   ledger. No se corrige nada sin registrar el hallazgo.
7. **Corregir BoardLab:** editar con el editor o `boards set`/API, validar con
   `boardlab validate` y verificar que el `rev` suba.
8. **Re-verificar:** nuevo `audit` sin extras aceptados y nuevo `parity`.
   Actualizar % final, estado y fecha en el ledger. Commit con el tablero.

Para modales: capturar primero la vista padre sin modal y luego con el modal
abierto; confirmar que el overlay no deja componentes interactivos ni textos
del estado anterior visibles por error. Si el tablero del modal es solo la
tarjeta, usar `parity --app-crop x,y,w,h` con el recorte de la tarjeta en la
captura de la app.

## Componentes extra

Checklist obligatorio en cada vista/modal:

- **Ocultos por z-order:** nodos cubiertos totalmente por una capa opaca
  posterior (por ejemplo, contenido del home detrás del drawer o de un modal).
- **Números y placeholders:** `7:15`, saldos, porcentajes, `$0.00`, fechas y
  textos de prueba que no existen en la app. Ejemplo real: `11-drawer` tenía
  `7:15`, `$2,487.50` e iconos/textos del home tapados por `drawer.panel`;
  `boardlab audit 11-drawer --fix-occluded` eliminó 6 nodos y dejó 0 hallazgos.
- **Fuera de tablero:** nodos total o parcialmente fuera del `size`; revisar si
  son decoración intencional o residuo de otra variante.
- **Nombres inválidos:** `[object Object]`, vacíos o duplicados; corregirlos al
  nombre semántico del diseño.
- **Textos vacíos, nodos de tamaño cero y duplicados exactos.**
- **Capas de otra variante:** estados vacío/lleno, otro idioma o modal sin
  abrir que no deben convivir en el mismo tablero.
- **Iconos:** deben ser `type: "icon"` con glyph válido, no texto con el nombre
  del icono.
- **Fondos y contenedores:** revisar que un contenedor con hijos no tape un
  hermano que debería estar visible.

`boardlab audit` es la primera pasada; la revisión visual del diff y de la app
es obligatoria.

## Divergencias

Tipos: `EXTRA`, `MISSING`, `LAYOUT`, `TYPO`, `COLOR`, `ICON`, `SPACING`,
`COPY`, `STATE`, `DATA`.

La captura de paridad debe usar el mismo idioma que el diseño (PocketTool está
en español en los tableros); si la app está en otro idioma, cambiar el idioma
antes de medir o registrar la diferencia como `accepted` temporal con motivo.

Severidades:

- **P0:** bloquea la revisión o cambia el flujo (pantalla equivocada, modal sin
  cerrar, componente interactivo de más).
- **P1:** diferencia visible de layout, tipografía, color o icono.
- **P2:** detalle menor de espaciado, copia o dato de ejemplo.

Estados: `open`, `in-review`, `fixed`, `accepted` (diferencia intencional
documentada), `blocked`.

Cada divergencia guarda: `id`, `type`, `severity`, `status`, `summary`,
`evidence`, `resolution`, `fixedAt`.

## Ledger

Ubicación: `design/boardlab/review/ledger.json` en el proyecto (versionado en
su Git, sin datos personales). Estructura:

```json
{
  "schema": 1,
  "project": "pockettool",
  "updatedAt": "2026-12-14",
  "boards": {
    "11-drawer": {
      "title": "11 · Drawer",
      "kind": "view",
      "group": "navegacion",
      "status": "in-review",
      "parity": { "light": null, "dark": null },
      "divergences": [
        {
          "id": "11-drawer-001",
          "type": "EXTRA",
          "severity": "P1",
          "status": "fixed",
          "summary": "Textos e iconos del home ocultos tras drawer.panel",
          "resolution": "boardlab audit --fix-occluded eliminó 6 nodos",
          "fixedAt": "2026-12-14"
        }
      ]
    }
  }
}
```

Estados de tablero: `pending`, `in-review`, `approved`, `accepted`,
`blocked`.

## Lotes

Revisar en este orden, cerrando cada lote con `audit` en verde y ledger
actualizado:

1. **Navegación y shell:** `11-drawer`, `12-inicio` y variantes `12b–12j`.
2. **Registros:** `13`, `13b–13l` (incluye filtros, swipe, selects y formularios).
3. **Compromisos, personas y resumen:** `14*`, `15*`, `16*`.
4. **Módulos financieros:** `17*`, `18*`, `19*`, `20*`.
5. **Vehículo, cierre y soporte:** `21*`, `22*`, `23*`, `24*`.
6. **Bolsas, datos/IA y widgets:** `25*`, `26*`, `27*`.
7. **Recordatorios y notificaciones:** `28*`.

En cada lote, primero los estados base; después los modales/overlays; al final
estados vacíos, error, permisos y notificaciones.

## Después de la paridad: interacciones

La importación y validación de las relaciones de Penpot se hace al terminar los
lotes de paridad, no durante ellos. Así se evita mezclar correcciones visuales
con cambios de flujo. El modo presentación reutilizará `board.interactions` y el
runtime del export.

## Criterios de aceptación

- Todos los tableros de producto tienen estado terminal (`approved` o
  `accepted` con motivo).
- `boardlab audit <id>` sin hallazgos `EXTRA`/occluded sin justificar.
- `boardlab validate` en verde.
- Paridad:
  - **Aprobado:** ≤ 3 % de píxeles distintos y sin cajas grandes.
  - **Revisar:** 3–8 % con diferencias explicadas.
  - **Rechazado:** > 8 % o diferencia estructural.
  - Datos dinámicos, grupos distintos o teclado/estado del sistema pueden
    justificar `accepted` con evidencia y motivo; no se usa para tapar layout.
- Cada modal revisado en estado abierto y cerrado.
- Capturas/diff fuera del repo (`shots/` gitignored o `/tmp/opencode/parity/`).
- Sin textos de prueba, números ocultos ni `[object Object]`.

## Comandos

```bash
# Inventario y auditoría
boardlab audit
boardlab audit 11-drawer
boardlab audit 11-drawer --fix-occluded --dry-run
boardlab audit 11-drawer --fix-occluded

# Captura y paridad
boardlab screenshot 13-registros --theme light --out shots/13-registros.png
boardlab parity 13-registros --serial <serial> --theme light \
  --out-dir shots/parity/13-registros

# Edición y validación
boardlab boards get 11-drawer > board.json
boardlab boards set 11-drawer board.json
boardlab validate
```

## Hallazgos iniciales de auditoría (148 tableros)

`boardlab audit` reportó 120 hallazgos en 18 tableros:

- 52 nodos ocultos (`occluded`), concentrados en `11-drawer`, `28e`, `28f`,
  `28g`, `28l`.
- 62 nodos fuera o parcialmente fuera del tablero.
- 6 nombres `[object Object]` en `12-inicio`.

El caso `11-drawer` quedó corregido con `--fix-occluded` (6 nodos eliminados).
Tras la revisión de los 7 lotes, la auditoría global actual tiene **3
hallazgos `out-of-bounds` intencionales** documentados en ledger:
`13-registros` (chip de créditos en scroll horizontal) y `25f-selector-swipe`
(fila deslizada). El resto de hallazgos quedó corregido; `boardlab validate`
está en verde sobre los 151 tableros.
