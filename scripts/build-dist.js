'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const out = path.join(root, 'dist', 'boardlab');

const copy = (relative) => {
  const source = path.join(root, relative);
  if (!fs.existsSync(source)) return;
  const destination = path.join(out, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const entry of ['bin', 'src', 'editor', 'package.json', 'package-lock.json', 'README.md', 'AGENTS.md']) {
  copy(entry);
}

const contract = `# BoardLab ${version} · contrato para agentes

Ejecuta el CLI desde la carpeta del proyecto de diseño (invocando el dist por
ruta) o desde el propio dist:

\`\`\`bash
node /ruta/a/dist/boardlab/bin/boardlab.js <comando> --json
\`\`\`

## Proyecto y datos

Cada proyecto declara \`.devtools/project.json\` (versionado). El workspace vive
en la carpeta indicada por \`design.workspace\` (por defecto
\`design/boardlab/\`) y se versiona en el repo del proyecto. El estado local vive
en \`.devtools/local/boardlab/\` (fuera de Git). No hay datos de proyectos reales
en el repo de BoardLab.

El workspace usa \`schema: 2\`: \`themes\` (light/dark u otros), \`defaultTheme\`
y \`pages\`. Los tableros existen una sola vez; el tema es un parámetro de render
y export.

\`\`\`bash
boardlab project init --id mi-app --name "Mi App"
boardlab project add /ruta/al/proyecto
boardlab project list
boardlab validate
boardlab boards list
boardlab boards get <boardId>
boardlab boards set <boardId> board.json
boardlab themes list
boardlab export <boardId> --theme dark --out board.html
boardlab work start --title "Propuesta"   # snapshot base local
boardlab work focus <boardId> [nodeId]    # marcar foco de revision
boardlab work status | diff [boardId] | stop
boardlab mcp                 # servidor MCP por stdio (o boardlab-mcp)
boardlab serve --port 8788
\`\`\`

## Gateway HTTP

Escucha en \`127.0.0.1:8788\` por defecto. Sin Docker.

- \`GET /api/projects\`
- \`GET /api/projects/:id\` (resumen, temas y tableros)
- \`GET /api/projects/:id/themes\`
- \`GET /api/projects/:id/boards\`
- \`GET|PUT /api/projects/:id/boards/:boardId\` (PUT con \`rev\`; conflicto 409)
- \`GET /api/projects/:id/export/:boardId?theme=dark\`
- \`GET /api/projects/:id/work\` · \`POST /work/start|stop|focus\`
- \`GET /api/projects/:id/work/diff?board=\` · \`GET /work/base/:boardId\`

## MCP

\`boardlab mcp\` (o \`boardlab-mcp\`) expone por stdio:
\`list_boards\`, \`get_board\`, \`create_board\`, \`add_node\`, \`update_node\`,
\`delete_node\`, \`set_interactions\`, \`validate\`, \`export\`, \`screenshot\`,
\`inventory\`, \`work_start\`, \`work_status\`, \`work_diff\`, \`work_focus\`,
\`work_stop\`. Respeta \`cwd\` y \`--project\`; stdout es solo JSON-RPC.

## Reglas

- JSON es la fuente de verdad; el HTML es render/export.
- No dupliques tableros por tema.
- IDs estables; \`rev\` obligatorio al guardar.
- Errores JSON: \`{ "ok": false, "error": { "code", "message", "detail" } }\`.
`;

fs.writeFileSync(path.join(out, 'AGENTS.md'), contract, 'utf8');
fs.writeFileSync(path.join(out, 'VERSION'), `${version}\n`, 'utf8');
fs.chmodSync(path.join(out, 'bin', 'boardlab.js'), 0o755);

process.stdout.write(`dist listo: ${out}\n`);
