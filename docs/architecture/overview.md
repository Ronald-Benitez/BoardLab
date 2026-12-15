# Arquitectura general

**Cuándo leer:** al añadir una capacidad, cambiar el modelo de datos, revisar
límites o explicar cómo se relacionan editor, renderer, API y export.
**Resumen:** BoardLab es un servidor local en Node con un editor vanilla. El
workspace vive en JSON; el renderer lo convierte en DOM; el export produce HTML
estático. El agente es el usuario principal y la persona ajusta a mano.
**Secciones:** Propósito · Principios · Componentes · Flujo · Estructura ·
Límites · Decisiones.

## Propósito

Reemplazar el espejo de Penpot de un proyecto con un formato que un agente pueda
leer, escribir y validar sin una sesión de navegador, y con una UI ligera para
que una persona pueda ajustar lo que haga falta. PocketTool es el primer caso.

## Principios

1. **Agent-first:** la API y los archivos son la interfaz principal. La UI es
   una capa de ajuste, no la única vía.
2. **JSON fuente de verdad:** divulgable, diffable, validable y migrable.
3. **HTML como salida:** el export es HTML/CSS/JS puro y navegable.
4. **Vanilla:** sin framework ni bundler; menos RAM, menos magia y más control.
5. **Un tablero a la vez:** el editor no carga el workspace completo en el DOM.
6. **Componentes con contrato:** tokens y props; no se duplican estilos.
7. **Código de la app manda:** el editor refleja; no inventa reglas de producto.

## Componentes

| Componente | Responsabilidad |
| --- | --- |
| Servidor local | Sirve el editor, la API y el workspace |
| Validador | Comprueba esquema, IDs, tokens, componentes e interacciones |
| Renderer | Convierte un tablero JSON en DOM con CSS variables |
| Editor | Canvas, capas, inspector, transformaciones y undo/redo |
| Runtime | Preview, navegación y overlays |
| Exportador | HTML/CSS/JS estático + PNG |
| CLI | `serve`, `mcp`, `validate`, `export`, `inventory`, `screenshot`, `work` |
| Importador histórico | Convierte un snapshot `.penpot` (retirado del flujo activo) |
| Paridad | Capturas del prototipo y de la app + diff |
| Trabajo en curso | Snapshot base local, diff actual vs propuesto y foco |
| MCP | Servidor stdio con herramientas de tableros, validación, export y work |

## Flujo

```
Agente / persona
      │  API / canvas
      ▼
design/boardlab/*.json  ◀── validación ──┐
      │                            │
      ▼                            │
   renderer ──▶ DOM del tablero ───┘
      │
      ├─ preview navegable
      └─ export HTML/CSS/JS + PNG
```

## Estructura prevista

```
boardlab/
├─ bin/boardlab.js
├─ src/
│  ├─ server.js
│  ├─ project.js
│  ├─ registry.js
│  ├─ workspace.js
│  ├─ schema.js
│  ├─ export.js
│  └─ util.js
├─ editor/             # UI visual (fase siguiente)
└─ test/

Los datos de diseño no viven en el repo de BoardLab: cada proyecto conectado
guarda su workspace en `design/boardlab/` (por defecto) y su manifiesto en
`.devtools/project.json`. El repo solo contiene código y pruebas.

La estructura es una previsión; se ajusta cuando el código demuestra una
división más simple. Los cambios se reflejan aquí.

## Límites

**Dentro del alcance:**

- tableros de tamaño móvil, páginas claro/oscuro, tokens y componentes;
- edición directa (mover, redimensionar, texto), capas e inspector;
- interacciones de navegación y overlays;
- preview y export HTML;
- API/CLI para agentes;
- importación de Penpot y paridad visual.

**Fuera del alcance:**

- edición vectorial (pen, booleanos, máscaras);
- auto-layout, constraints y responsive avanzado;
- animaciones y transiciones de prototipo;
- colaboración en tiempo real y comentarios;
- generación de código React Native;
- publicación en la nube.

## Decisiones

- **JSON, no HTML como fuente.** HTML es difícil de manipular, comparar y
  validar para un agente; el JSON es el punto medio.
- **Presentación e interacciones.** El modo presentación reutiliza
  `board.interactions` y el runtime de navegación/overlays del export, cargando
  un tablero a la vez. Las 2680 interacciones del snapshot de Penpot se
  importarán y validarán **después** de cerrar la revisión de paridad visual,
  para no mezclar cambios funcionales con los de diseño. No añade dependencias:
  ~482 KB de JSON y menos de 1 MB de RSS en el gateway.
- **Gráficos.** BoardLab no incorpora los componentes React Native de PocketTool
  (`react-native-svg`, Reanimated, contextos). Si se necesitan gráficos en
  prototipos se reutiliza la lógica pura (`ChartSpec`, escalas, validación y
  geometría) o se importan como SVG/ChartSpec estático y se renderizan con
  SVG/DOM plano.
- **Servidor local, no Electron.** Un navegador y Node bastan; menos RAM y menos
  empaquetado.
- **Sin framework.** El DOM del editor es manejable a mano y el equipo conoce el
  estándar.
- **Multi-proyecto:** un workspace por app o producto; páginas, temas y mapa de
  paridad son datos, no constantes del editor.
- **Un tablero visible.** Los tableros de un proyecto grande no deben existir a la
  vez en memoria.
- **Export estático.** El prototipo se puede abrir sin el servidor y comparar con
  capturas.
- **Penpot como archivo.** El snapshot se conserva; la migración se valida por
  bloques.
