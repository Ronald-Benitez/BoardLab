#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

const PACKAGE = require('../package.json');
const { BoardLabError, ensureDir, readJson, writeJsonAtomic } = require('../src/util');
const project = require('../src/project');
const registry = require('../src/registry');
const workspaceModule = require('../src/workspace');
const { exportBoard } = require('../src/export');
const { importPenpot } = require('../src/penpot');
const { importRelations } = require('../src/relations');
const { buildInventory, renderInventoryMarkdown } = require('../src/inventory');
const { screenshotBoard, captureApp } = require('../src/screenshot');
const { runParity } = require('../src/parity');

const parseCrop = (value) => {
  if (!value) return undefined;
  const parts = String(value)
    .split(',')
    .map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    throw new BoardLabError('USAGE', '--app-crop usa x,y,w,h en píxeles.');
  }
  return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
};
const { migrateWorkspace } = require('../src/migrate');
const { auditWorkspace, fixOccluded } = require('../src/audit');
const { startServer } = require('../src/server');
const workModule = require('../src/work');
const { createMcpHandler } = require('../src/mcp');

const parseGlobal = (argv) => {
  const rest = [];
  let projectRef = null;
  let json = false;
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--project') {
      projectRef = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg.startsWith('--project=')) {
      projectRef = arg.slice('--project='.length);
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    rest.push(arg);
  }
  return { rest, projectRef, json, help };
};

const parse = (args, spec = {}) => {
  const values = new Set(spec.values || []);
  const booleans = new Set(spec.booleans || []);
  const options = {};
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [name, inline] = arg.slice(2).split('=');
    if (booleans.has(name)) {
      options[name] = true;
      continue;
    }
    if (!values.has(name)) {
      throw new BoardLabError('USAGE', `Opción desconocida: ${arg}`);
    }
    const value = inline !== undefined ? inline : args[index + 1];
    if (value === undefined || (inline === undefined && value.startsWith('--'))) {
      throw new BoardLabError('USAGE', `--${name} necesita un valor.`);
    }
    options[name] = value;
    if (inline === undefined) index += 1;
  }
  return { options, positional };
};

const print = (text = '') => process.stdout.write(`${text}\n`);
const printJson = (value) => process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
const emit = (json, data, human) => {
  if (json) return printJson({ ok: true, data });
  human();
};
const emitError = (json, error) => {
  const code = error instanceof BoardLabError ? error.code : 'INTERNAL_ERROR';
  const detail = error instanceof BoardLabError ? error.detail : null;
  if (json) {
    printJson({ ok: false, error: { code, message: error.message, detail } });
  } else {
    process.stderr.write(`ERROR [${code}] ${error.message}\n`);
    if (detail) process.stderr.write(`  ${detail}\n`);
  }
};

const configHome = () =>
  path.resolve(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'));
const configFile = () => path.join(configHome(), 'boardlab', 'config.json');
const loadConfig = () => {
  const stored = readJson(configFile(), null);
  const config = {
    schema: 1,
    port: 8788,
    host: '127.0.0.1',
    ...(stored && typeof stored === 'object' ? stored : {}),
  };
  ensureDir(path.dirname(configFile()));
  if (!stored) writeJsonAtomic(configFile(), config);
  return config;
};

const help = () => {
  print(`BoardLab ${PACKAGE.version}

Uso:
  boardlab <comando> [opciones]

Comandos:
  project init [dir]        Crea .devtools/project.json y un workspace
  project add <dir>         Registra un proyecto
  project list              Lista proyectos
  project show [id]         Muestra el proyecto activo
  project remove <id>       Quita un proyecto del índice
  validate                  Valida el workspace
  boards list               Lista tableros
  boards get <id>           Muestra un tablero JSON
  boards set <id> <file>    Guarda un tablero (o - para stdin)
  themes list               Lista temas
  export <id>               Exporta HTML con temas
  import-penpot <archivo>   Importa tableros de un snapshot .penpot
  import-relations <file>   Importa y valida interacciones de Penpot
  inventory                 Genera inventario Markdown del workspace
  screenshot <id>           Captura PNG de un tablero con Chromium
  app-shot --serial <s>     Captura PNG de la app por ADB
  parity <id>               Compara prototipo y app (reporte + diff PNG)
  migrate                   Anida capas y convierte iconos en los tableros
  audit [boardId]           Detecta nodos extra: ocultos, fuera de tablero, etc.
  work start|status|diff|focus|stop  Sesion en desarrollo y diff actual vs base
  mcp                       Servidor MCP por stdio para agentes
  serve                     Levanta el gateway
  version                   Versión

Globales:
  --project <id|ruta>  Proyecto explícito
  --json               Salida JSON estable
  --help, -h           Esta ayuda
  --version            Versión

Ejemplos:
  boardlab project init --id mi-app --name "Mi App"
  boardlab validate
  boardlab serve --port 8788
  boardlab export records --theme dark --out records.html`);
};

const printProject = (entry) => {
  print(`${entry.name} · ${entry.id}`);
  print(`  root:       ${entry.root}`);
  print(`  workspace:  ${entry.workspace}`);
  print(`  estado:     ${entry.stateDir}`);
};

const resolveProject = (global) => {
  if (global.projectRef) {
    const found = registry.find(global.projectRef);
    if (!found) {
      throw new BoardLabError('PROJECT_NOT_FOUND', `No hay proyecto "${global.projectRef}".`);
    }
    return found;
  }
  const cwdRoot = project.findProjectRoot(process.cwd());
  if (cwdRoot) {
    const info = project.projectInfo(cwdRoot);
    try {
      registry.register(cwdRoot);
    } catch {
      // El proyecto sigue siendo usable aunque no se pueda escribir el índice.
    }
    return info;
  }
  const list = registry.list();
  if (list.length === 1) return list[0];
  return null;
};

const requireProject = (global) => {
  const entry = resolveProject(global);
  if (!entry) {
    throw new BoardLabError(
      'PROJECT_REQUIRED',
      'No hay proyecto activo.',
      { detail: 'Ejecuta "boardlab project init" o pasa --project <id|ruta>.' }
    );
  }
  project.ensureStateDir(entry.root);
  return entry;
};

const cmdProject = (args, global) => {
  const subcommand = args[0] || 'show';
  const rest = args.slice(1);
  if (subcommand === 'init') {
    const { options, positional } = parse(rest, {
      values: ['id', 'name', 'workspace', 'theme'],
    });
    const root = path.resolve(positional[0] || process.cwd());
    const manifest = project.initManifest(root, {
      id: options.id,
      name: options.name,
      workspace: options.workspace,
    });
    const info = project.projectInfo(root);
    project.ensureStateDir(root);
    if (!fs.existsSync(path.join(info.workspace, workspaceModule.WORKSPACE_FILE))) {
      const themes = options.theme ? [options.theme] : ['light', 'dark'];
      workspaceModule.createWorkspace(info, { themes, theme: options.theme || 'light' });
    }
    registry.register(root);
    emit(global.json, { project: info, manifest }, () => {
      print(`Proyecto inicializado: ${info.name} (${info.id})`);
      print(`Workspace: ${info.workspace}`);
    });
    return;
  }
  if (subcommand === 'add') {
    const { positional } = parse(rest, {});
    const root = path.resolve(positional[0] || process.cwd());
    const info = registry.register(root);
    project.ensureStateDir(root);
    emit(global.json, info, () => {
      print(`Proyecto registrado: ${info.name} (${info.id})`);
      printProject(info);
    });
    return;
  }
  if (subcommand === 'list') {
    parse(rest, {});
    const list = registry.list();
    emit(global.json, list, () => {
      if (list.length === 0) return print('No hay proyectos registrados.');
      for (const entry of list) print(`${entry.id.padEnd(20)} ${entry.name}  ${entry.root}`);
    });
    return;
  }
  if (subcommand === 'show') {
    const { positional } = parse(rest, {});
    const entry = positional[0] ? registry.find(positional[0]) : resolveProject(global);
    if (!entry) throw new BoardLabError('PROJECT_REQUIRED', 'No hay proyecto activo.');
    emit(global.json, entry, () => printProject(entry));
    return;
  }
  if (subcommand === 'remove') {
    const { positional } = parse(rest, {});
    if (!positional[0]) throw new BoardLabError('USAGE', 'Falta el id.');
    registry.remove(positional[0]);
    emit(global.json, { removed: positional[0] }, () => print('Proyecto quitado del índice.'));
    return;
  }
  throw new BoardLabError('USAGE', `Subcomando desconocido: ${subcommand}`);
};

const cmdValidate = (args, global) => {
  parse(args, {});
  const entry = requireProject(global);
  const loaded = workspaceModule.loadWorkspace(entry);
  const result = {
    project: entry.id,
    valid: true,
    schema: loaded.workspace.schema,
    themes: Object.keys(loaded.themes),
    boards: loaded.boards.length,
  };
  emit(global.json, result, () => {
    print(`Workspace válido: ${entry.name}`);
    print(`  temas:    ${result.themes.join(', ')}`);
    print(`  tableros: ${result.boards}`);
  });
};

const cmdBoards = (args, global) => {
  const subcommand = args[0] || 'list';
  const rest = args.slice(1);
  const entry = requireProject(global);

  if (subcommand === 'list') {
    parse(rest, {});
    const listed = workspaceModule.listBoards(entry);
    emit(global.json, listed.boards, () => {
      if (listed.boards.length === 0) return print('No hay tableros.');
      for (const board of listed.boards) {
        print(
          `${board.id.padEnd(24)} ${String(board.page).padEnd(10)} rev ${String(board.rev).padStart(3)}  ${board.title}`
        );
      }
    });
    return;
  }
  if (subcommand === 'get') {
    const { positional } = parse(rest, {});
    if (!positional[0]) throw new BoardLabError('USAGE', 'Falta el id del tablero.');
    const found = workspaceModule.getBoard(entry, positional[0]);
    emit(global.json, found.board, () => printJson(found.board));
    return;
  }
  if (subcommand === 'set') {
    const { positional } = parse(rest, {});
    if (!positional[0]) throw new BoardLabError('USAGE', 'Falta el id del tablero.');
    let raw;
    if (!positional[1] || positional[1] === '-') {
      raw = fs.readFileSync(0, 'utf8');
    } else {
      raw = fs.readFileSync(path.resolve(positional[1]), 'utf8');
    }
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new BoardLabError('BAD_REQUEST', 'El tablero no es JSON válido.');
    }
    const saved = workspaceModule.saveBoard(entry, body, body.rev);
    emit(global.json, saved, () => print(`Tablero ${saved.id} guardado en rev ${saved.rev}.`));
    return;
  }
  throw new BoardLabError('USAGE', `Subcomando de boards desconocido: ${subcommand}`);
};

const cmdThemes = (args, global) => {
  const subcommand = args[0] || 'list';
  if (subcommand !== 'list') throw new BoardLabError('USAGE', `Subcomando desconocido: ${subcommand}`);
  const entry = requireProject(global);
  const loaded = workspaceModule.loadWorkspace(entry);
  const data = {
    defaultTheme: loaded.workspace.defaultTheme,
    themes: Object.keys(loaded.themes),
  };
  emit(global.json, data, () => {
    print(`Temas: ${data.themes.join(', ')} (por defecto ${data.defaultTheme})`);
  });
};

const cmdExport = (args, global) => {
  const { options, positional } = parse(args, { values: ['theme', 'out'] });
  if (!positional[0]) throw new BoardLabError('USAGE', 'Falta el id del tablero.');
  const entry = requireProject(global);
  const out = options.out ? path.resolve(options.out) : null;
  const html = exportBoard(entry, positional[0], { theme: options.theme, outFile: out || undefined });
  if (out) {
    ensureDir(path.dirname(out));
    fs.writeFileSync(out, html, 'utf8');
  }
  emit(global.json, { board: positional[0], out, bytes: Buffer.byteLength(html) }, () => {
    if (out) print(`Exportado: ${out}`);
    else process.stdout.write(html);
  });
};

const cmdImportPenpot = (args, global) => {
  const { options, positional } = parse(args, {
    values: ['page', 'pair-page', 'theme', 'pair-theme', 'only', 'limit'],
    booleans: ['force', 'dry-run'],
  });
  if (!positional[0]) {
    throw new BoardLabError('USAGE', 'Falta la ruta del archivo .penpot.');
  }
  const entry = requireProject(global);
  const result = importPenpot(entry, positional[0], {
    page: options.page,
    pairPage: options['pair-page'],
    theme: options.theme,
    pairTheme: options['pair-theme'],
    only: options.only,
    limit: options.limit ? Number(options.limit) : undefined,
    force: Boolean(options.force),
    dryRun: Boolean(options['dry-run']),
  });
  emit(global.json, result, () => {
    print(`Página: ${result.page}${result.pairPage ? ` + ${result.pairPage}` : ''}`);
    if (result.dryRun) {
      print(`Dry run: ${result.boards} tablero(s), ${result.nodes} nodo(s), ${result.colors} color(es)`);
      if (result.skipped) print(`Existentes: ${result.skipped}`);
      return;
    }
    print(`Importados: ${result.boards} tablero(s), ${result.nodes} nodo(s)`);
    print(`Colores nuevos: ${result.colors} · fuentes: ${result.fonts}`);
    if (result.skipped) print(`Omitidos por existir: ${result.skipped}`);
  });
};

const cmdImportRelations = (args, global) => {
  const { options, positional } = parse(args, {
    values: ['page'],
    booleans: ['dry-run'],
  });
  if (!positional[0]) {
    throw new BoardLabError('USAGE', 'Falta la ruta del archivo .penpot.');
  }
  const entry = requireProject(global);
  const result = importRelations(entry, positional[0], {
    page: options.page,
    dryRun: Boolean(options['dry-run']),
  });
  emit(global.json, result, () => {
    print(
      `${result.dryRun ? 'Dry run' : 'Importadas'}: ${result.interactions} interacciones en ${result.boards} tablero(s)`
    );
    print(`Omitidas: ${result.skipped}`);
  });
};

const cmdInventory = (args, global) => {
  const { options } = parse(args, { values: ['out'] });
  const entry = requireProject(global);
  const inventory = buildInventory(entry);
  const markdown = renderInventoryMarkdown(inventory);
  if (options.out) {
    const file = path.resolve(options.out);
    ensureDir(path.dirname(file));
    fs.writeFileSync(file, markdown, 'utf8');
    emit(global.json, { ...inventory, out: file }, () => print(`Inventario: ${file}`));
    return;
  }
  if (global.json) {
    emit(true, inventory, () => {});
    return;
  }
  process.stdout.write(markdown);
};

const cmdScreenshot = (args, global) => {
  const { options, positional } = parse(args, { values: ['theme', 'out'] });
  if (!positional[0]) throw new BoardLabError('USAGE', 'Falta el id del tablero.');
  const entry = requireProject(global);
  const result = screenshotBoard(entry, positional[0], {
    theme: options.theme,
    out: options.out,
  });
  emit(global.json, result, () => {
    print(`Captura: ${result.path} (${result.width}×${result.height}, ${result.bytes} bytes)`);
  });
};

const cmdAppShot = (args, global) => {
  const { options, positional } = parse(args, { values: ['serial', 'out'] });
  const serial = options.serial || positional[0];
  if (!serial) throw new BoardLabError('USAGE', 'Falta --serial para capturar la app.');
  const out = options.out || path.join('shots', `app-${serial}-${Date.now()}.png`);
  const result = captureApp(serial, out);
  emit(global.json, result, () => {
    print(`Captura app: ${result.path} (${result.bytes} bytes)`);
  });
};

const cmdParity = (args, global) => {
  const { options, positional } = parse(args, {
    values: ['serial', 'theme', 'app-image', 'board-image', 'out-dir', 'threshold', 'app-crop'],
    booleans: ['no-fit', 'stretch'],
  });
  if (!positional[0]) throw new BoardLabError('USAGE', 'Falta el id del tablero.');
  const entry = requireProject(global);
  const result = runParity(entry, positional[0], {
    serial: options.serial,
    theme: options.theme,
    appImage: options['app-image'],
    boardImage: options['board-image'],
    outDir: options['out-dir'],
    threshold: options.threshold !== undefined ? Number(options.threshold) : undefined,
    fit: options['no-fit'] ? 'none' : options.stretch ? 'stretch' : 'width',
    appCrop: parseCrop(options['app-crop']),
  });
  emit(global.json, result, () => {
    print(`Paridad ${result.board}: ${result.percentage.toFixed(2)}% distinto`);
    print(`  prototipo: ${result.boardImage}`);
    print(`  app:       ${result.appImage}`);
    print(`  diff:      ${result.diffImage}`);
    print(`  reporte:   ${result.report}`);
    if (result.boundingBox) {
      print(
        `  caja:      ${result.boundingBox.width}×${result.boundingBox.height} en ${result.boundingBox.x},${result.boundingBox.y}`
      );
    }
  });
};

const cmdMigrate = (args, global) => {
  const { options } = parse(args, { booleans: ['dry-run'] });
  const entry = requireProject(global);
  const result = migrateWorkspace(entry, { dryRun: Boolean(options['dry-run']) });
  emit(global.json, result, () => {
    print(
      `${result.dryRun ? 'Dry run' : 'Migrados'}: ${result.changed}/${result.boards} tablero(s)`
    );
  });
};

const cmdAudit = (args, global) => {
  const { options, positional } = parse(args, {
    values: ['type'],
    booleans: ['fix-occluded', 'dry-run'],
  });
  const entry = requireProject(global);
  if (options['fix-occluded']) {
    const fixed = fixOccluded(entry, {
      boardId: positional[0],
      dryRun: Boolean(options['dry-run']),
    });
    emit(global.json, fixed, () => {
      print(
        `${fixed.dryRun ? 'Dry run' : 'Corregidos'}: ${fixed.boards} tablero(s), ${fixed.removed} nodo(s) ocultos eliminados`
      );
      for (const item of fixed.detail) print(`  ${item.id}: ${item.removed}`);
    });
    return;
  }
  const result = auditWorkspace(entry, { boardId: positional[0] });
  const filtered = options.type
    ? result.results.map((board) => ({
        ...board,
        findings: board.findings.filter((finding) => finding.type === options.type),
      }))
    : result.results;
  emit(global.json, { ...result, results: filtered }, () => {
    print(
      `Auditoría ${entry.name}: ${result.boards} tablero(s), ${result.totals.total} hallazgo(s)`
    );
    print(
      `  ocultos: ${result.totals.occluded} · fuera: ${result.totals.outOfBounds} · nombres: ${result.totals.badName} · vacíos: ${result.totals.emptyText} · duplicados: ${result.totals.duplicate} · superpuestos: ${result.totals.overlapText}`
    );
    for (const board of filtered) {
      if (board.findings.length === 0) continue;
      print(`\n${board.title} (${board.board}) · ${board.findings.length}`);
      for (const finding of board.findings.slice(0, 30)) {
        const detail = finding.text !== undefined ? ` "${finding.text}"` : '';
        print(`  [${finding.type}] ${finding.name || finding.nodeId}${detail} — ${finding.message}`);
      }
      if (board.findings.length > 30) {
        print(`  … ${board.findings.length - 30} más`);
      }
    }
  });
};

const printWorkStatus = (status) => {
  if (!status.active) {
    print('Sin sesión en desarrollo activa.');
    return;
  }
  print(`${status.title} · ${status.id}`);
  if (status.note) print(`  nota: ${status.note}`);
  const s = status.summary;
  print(
    `  cambios: ${s.boards} tablero(s) (+${s.boardsAdded} nuevos, -${s.boardsRemoved}) · ${s.nodes} nodo(s) (+${s.nodesAdded}, ~${s.nodesModified}, -${s.nodesRemoved})`
  );
  if (status.focus?.length) {
    print('  foco:');
    for (const item of status.focus) {
      print(`    ${item.boardId}${item.nodeId ? `/${item.nodeId}` : ''}${item.note ? ` — ${item.note}` : ''}`);
    }
  }
  if (status.boards?.length) {
    print('  tableros con cambios:');
    for (const board of status.boards) {
      const c = board.counts;
      print(
        `    ${board.id} · ${board.kind} · +${c.added} ~${c.modified} -${c.removed} nodes`
      );
    }
  } else {
    print('  sin cambios en tableros todavía.');
  }
};

const printBoardDiff = (diff) => {
  const c = diff.counts;
  print(`${diff.id} · ${diff.title} · ${diff.kind}`);
  if (diff.metaChanges?.length) print(`  tablero: ${diff.metaChanges.join(', ')}`);
  print(`  nodos: +${c.added} ~${c.modified} -${c.removed}`);
  for (const node of diff.nodes.slice(0, 80)) {
    const kinds = node.kinds.filter((kind) => kind !== node.change).join(',');
    print(
      `    [${node.change}${kinds ? `:${kinds}` : ''}] ${node.id} · ${node.name} (${node.type})`
    );
  }
  if (diff.nodes.length > 80) print(`    … ${diff.nodes.length - 80} más`);
};

const cmdWork = (args, global) => {
  const subcommand = args[0] || 'status';
  const rest = args.slice(1);
  const entry = requireProject(global);
  if (subcommand === 'start') {
    const { options } = parse(rest, { values: ['title', 'note'], booleans: ['force'] });
    const status = workModule.startWork(entry, {
      title: options.title,
      note: options.note,
      force: Boolean(options.force),
    });
    emit(global.json, status, () => {
      print(`Sesión en desarrollo iniciada: ${status.id}`);
      print(`  base: ${status.snapshotted} tablero(s)`);
      printWorkStatus(status);
    });
    return;
  }
  if (subcommand === 'status') {
    parse(rest, {});
    const status = workModule.workStatus(entry);
    emit(global.json, status, () => printWorkStatus(status));
    return;
  }
  if (subcommand === 'diff') {
    const { positional } = parse(rest, {});
    const boardId = positional[0] || null;
    const result = workModule.workDiff(entry, boardId);
    emit(global.json, result, () => {
      if (!result.active) return print('Sin sesión en desarrollo activa.');
      if (boardId) {
        if (!result.diff) return print(`${boardId}: sin cambios respecto a la base.`);
        printBoardDiff(result.diff);
        return;
      }
      if (!result.diffs.length) return print('Sin cambios respecto a la base.');
      for (const diff of result.diffs) printBoardDiff(diff);
    });
    return;
  }
  if (subcommand === 'focus') {
    const { options, positional } = parse(rest, { values: ['note'], booleans: ['clear'] });
    const status = workModule.focusWork(entry, {
      clear: Boolean(options.clear),
      boardId: positional[0],
      nodeId: positional[1],
      note: options.note,
    });
    emit(global.json, status, () => {
      if (options.clear) print('Foco de trabajo limpio.');
      else print(`Foco: ${positional[0]}${positional[1] ? `/${positional[1]}` : ''}`);
    });
    return;
  }
  if (subcommand === 'stop') {
    parse(rest, {});
    const result = workModule.stopWork(entry);
    emit(global.json, result, () => {
      print(result.stopped ? `Sesión en desarrollo detenida (${result.id}).` : 'No había sesión activa.');
    });
    return;
  }
  throw new BoardLabError('USAGE', `Subcomando de work desconocido: ${subcommand}`);
};

const cmdMcp = async (args, global) => {
  parse(args, {});
  const entry = requireProject(global);
  const handler = createMcpHandler(entry);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`
      );
      return;
    }
    if (Array.isArray(message)) {
      const responses = [];
      for (const item of message) {
        const response = await handler.handle(item);
        if (response) responses.push(response);
      }
      if (responses.length) process.stdout.write(`${JSON.stringify(responses)}\n`);
      return;
    }
    const response = await handler.handle(message);
    if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
  });
  await new Promise((resolve) => rl.on('close', resolve));
};

const cmdServe = async (args, global) => {
  const { options } = parse(args, { values: ['port', 'host'] });
  const config = loadConfig();
  if (options.port) {
    const port = Number(options.port);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
      throw new BoardLabError('USAGE', '--port necesita un entero entre 1 y 65535.');
    }
    config.port = port;
  }
  if (options.host) config.host = options.host;

  let targets = registry.list();
  if (global.projectRef) {
    const found = registry.find(global.projectRef);
    if (!found) throw new BoardLabError('PROJECT_NOT_FOUND', `No hay proyecto "${global.projectRef}".`);
    targets = [found];
  } else {
    const cwdRoot = project.findProjectRoot(process.cwd());
    if (cwdRoot) {
      const info = project.projectInfo(cwdRoot);
      registry.register(cwdRoot);
      if (!targets.some((entry) => entry.id === info.id)) targets.push(info);
    }
  }
  if (targets.length === 0) {
    throw new BoardLabError(
      'PROJECT_REQUIRED',
      'No hay proyectos para servir.',
      { detail: 'Ejecuta "boardlab project init" en el proyecto que quieras conectar.' }
    );
  }
  for (const entry of targets) project.ensureStateDir(entry.root);

  const { server } = startServer({ projects: targets, config });
  await new Promise((resolve, reject) => {
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        reject(
          new BoardLabError('PORT_IN_USE', `El puerto ${config.port} ya está en uso.`, {
            exitCode: 4,
          })
        );
        return;
      }
      reject(error);
    });
    server.listen(config.port, config.host, resolve);
  });
  const address = server.address();
  if (address && typeof address === 'object') config.port = address.port;
  const base = `http://${config.host === '0.0.0.0' ? '127.0.0.1' : config.host}:${config.port}`;
  const data = {
    url: base,
    port: config.port,
    host: config.host,
    projects: targets.map((entry) => ({ id: entry.id, name: entry.name, root: entry.root })),
  };
  if (global.json) printJson({ ok: true, data });
  else {
    print(`BoardLab ${PACKAGE.version}`);
    print(`Gateway: ${base}`);
    print(`Proyectos: ${data.projects.map((entry) => `${entry.id} (${entry.name})`).join(', ')}`);
    print('Ctrl+C para detener.');
  }
  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  await new Promise(() => {});
};

const main = async (argv = process.argv.slice(2)) => {
  const global = parseGlobal(argv);
  if (global.help || global.rest.length === 0) {
    help();
    return;
  }
  const command = global.rest.shift();
  if (command === 'version' || command === '--version') {
    print(PACKAGE.version);
    return;
  }
  try {
    switch (command) {
      case 'project':
        cmdProject(global.rest, global);
        break;
      case 'validate':
        cmdValidate(global.rest, global);
        break;
      case 'boards':
        cmdBoards(global.rest, global);
        break;
      case 'themes':
        cmdThemes(global.rest, global);
        break;
      case 'export':
        cmdExport(global.rest, global);
        break;
      case 'import-penpot':
        cmdImportPenpot(global.rest, global);
        break;
      case 'import-relations':
        cmdImportRelations(global.rest, global);
        break;
      case 'inventory':
        cmdInventory(global.rest, global);
        break;
      case 'screenshot':
        cmdScreenshot(global.rest, global);
        break;
      case 'app-shot':
        cmdAppShot(global.rest, global);
        break;
      case 'parity':
        cmdParity(global.rest, global);
        break;
      case 'migrate':
        cmdMigrate(global.rest, global);
        break;
      case 'audit':
        cmdAudit(global.rest, global);
        break;
      case 'work':
        cmdWork(global.rest, global);
        break;
      case 'mcp':
        await cmdMcp(global.rest, global);
        break;
      case 'serve':
        await cmdServe(global.rest, global);
        break;
      case 'help':
        help();
        break;
      default:
        throw new BoardLabError('USAGE', `Comando desconocido: ${command}`);
    }
  } catch (error) {
    emitError(global.json, error);
    process.exitCode = error instanceof BoardLabError ? error.exitCode : 1;
  }
};

if (require.main === module) {
  main();
}

module.exports = { main, parse, parseGlobal };
