'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError, ensureDir } = require('./util');
const workspaceModule = require('./workspace');
const exportModule = require('./export');
const { screenshotBoard } = require('./screenshot');
const { buildInventory, renderInventoryMarkdown } = require('./inventory');
const workModule = require('./work');
const PACKAGE = require('../package.json');

const DEFAULT_PROTOCOL = '2024-11-05';

const toolDefs = [
  {
    name: 'list_boards',
    description: 'Lista los tableros del proyecto activo con su página, tamaño y rev.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_board',
    description: 'Lee un tablero completo por id.',
    inputSchema: {
      type: 'object',
      properties: { boardId: { type: 'string' } },
      required: ['boardId'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_board',
    description: 'Crea un tablero vacío en una página del workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        page: { type: 'string' },
        size: {
          type: 'object',
          properties: { w: { type: 'number' }, h: { type: 'number' } },
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'add_node',
    description: 'Agrega un nodo a un tablero dentro del padre indicado (root por defecto).',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        parentId: { type: 'string' },
        node: { type: 'object' },
      },
      required: ['boardId', 'node'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_node',
    description: 'Actualiza un nodo existente aplicando un patch superficial y guarda con rev.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        nodeId: { type: 'string' },
        patch: { type: 'object' },
      },
      required: ['boardId', 'nodeId', 'patch'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_node',
    description: 'Elimina un nodo de un tablero.',
    inputSchema: {
      type: 'object',
      properties: { boardId: { type: 'string' }, nodeId: { type: 'string' } },
      required: ['boardId', 'nodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_interactions',
    description: 'Reemplaza o agrega interacciones a un tablero y valida destinos.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        interactions: { type: 'array', items: { type: 'object' } },
        mode: { type: 'string', enum: ['replace', 'append'] },
      },
      required: ['boardId', 'interactions'],
      additionalProperties: false,
    },
  },
  {
    name: 'validate',
    description: 'Valida el workspace completo (esquema, tokens, componentes e interacciones).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'export',
    description: 'Exporta el prototipo HTML multi-tablero de un tablero inicial.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        theme: { type: 'string' },
        out: { type: 'string', description: 'Archivo HTML de salida' },
        includeHtml: { type: 'boolean' },
      },
      required: ['boardId'],
      additionalProperties: false,
    },
  },
  {
    name: 'screenshot',
    description: 'Captura PNG de un tablero con Chromium.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        theme: { type: 'string' },
        out: { type: 'string' },
      },
      required: ['boardId'],
      additionalProperties: false,
    },
  },
  {
    name: 'inventory',
    description: 'Genera el inventario del workspace (JSON y Markdown).',
    inputSchema: {
      type: 'object',
      properties: { out: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'work_start',
    description: 'Inicia una sesión en desarrollo con snapshot base local.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        note: { type: 'string' },
        force: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'work_status',
    description: 'Consulta el estado y resumen del modo en desarrollo.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'work_diff',
    description: 'Devuelve el diff actual vs base de un tablero o de todos los cambiados.',
    inputSchema: {
      type: 'object',
      properties: { boardId: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'work_focus',
    description: 'Marca el foco de revisión en un tablero o nodo, o limpia el foco.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        nodeId: { type: 'string' },
        note: { type: 'string' },
        clear: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'work_stop',
    description: 'Detiene la sesión en desarrollo y limpia el snapshot base local.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

const textResult = (value, isError = false) => ({
  content: [
    {
      type: 'text',
      text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    },
  ],
  isError,
});

const findNode = (node, id) => {
  if (!node) return null;
  if (node.id === id) return { node, parent: null, index: -1 };
  for (let index = 0; index < (node.children || []).length; index += 1) {
    const child = node.children[index];
    if (child.id === id) return { node: child, parent: node, index };
    const nested = findNode(child, id);
    if (nested) return nested;
  }
  return null;
};

const requireArg = (args, name) => {
  if (args[name] === undefined || args[name] === null) {
    throw new BoardLabError('BAD_REQUEST', `Falta el argumento "${name}".`);
  }
  return args[name];
};

const createToolRunner = (projectInfo) => {
  const project = () => {
    if (!projectInfo) {
      throw new BoardLabError(
        'PROJECT_REQUIRED',
        'No hay proyecto activo. Inicia el MCP desde la carpeta del proyecto o usa --project.'
      );
    }
    return projectInfo;
  };

  const save = (entry, board) => workspaceModule.saveBoard(entry, board, board.rev);

  const tools = {
    list_boards: () => {
      const entry = project();
      return workspaceModule.listBoards(entry);
    },
    get_board: (args) => {
      const entry = project();
      return workspaceModule.getBoard(entry, requireArg(args, 'boardId')).board;
    },
    create_board: (args) => {
      const entry = project();
      return workspaceModule.createBoard(entry, {
        id: args.id,
        title: args.title,
        page: args.page,
        size: args.size,
      }).board;
    },
    add_node: (args) => {
      const entry = project();
      const boardId = requireArg(args, 'boardId');
      if (!args.node || typeof args.node !== 'object') {
        throw new BoardLabError('BAD_REQUEST', 'node debe ser un objeto.');
      }
      if (!args.node.id) throw new BoardLabError('BAD_REQUEST', 'El nodo necesita id.');
      const board = workspaceModule.getBoard(entry, boardId).board;
      if (findNode(board.root, args.node.id)) {
        throw new BoardLabError('VALIDATION_ERROR', `Ya existe el nodo ${args.node.id}.`);
      }
      const parentId = args.parentId || board.root.id;
      const found = findNode(board.root, parentId);
      if (!found) {
        throw new BoardLabError('NODE_NOT_FOUND', `No existe el nodo padre ${parentId}.`);
      }
      found.node.children = found.node.children || [];
      found.node.children.push(args.node);
      const saved = save(entry, board);
      return { boardId, nodeId: args.node.id, rev: saved.rev };
    },
    update_node: (args) => {
      const entry = project();
      const boardId = requireArg(args, 'boardId');
      const nodeId = requireArg(args, 'nodeId');
      if (!args.patch || typeof args.patch !== 'object' || Array.isArray(args.patch)) {
        throw new BoardLabError('BAD_REQUEST', 'patch debe ser un objeto.');
      }
      if (args.patch.id !== undefined && args.patch.id !== nodeId) {
        throw new BoardLabError('BAD_REQUEST', 'No se puede cambiar el id de un nodo.');
      }
      const board = workspaceModule.getBoard(entry, boardId).board;
      const found = findNode(board.root, nodeId);
      if (!found) throw new BoardLabError('NODE_NOT_FOUND', `No existe el nodo ${nodeId}.`);
      Object.assign(found.node, args.patch, { id: nodeId });
      const saved = save(entry, board);
      return { boardId, nodeId, rev: saved.rev };
    },
    delete_node: (args) => {
      const entry = project();
      const boardId = requireArg(args, 'boardId');
      const nodeId = requireArg(args, 'nodeId');
      const board = workspaceModule.getBoard(entry, boardId).board;
      const found = findNode(board.root, nodeId);
      if (!found || !found.parent) {
        throw new BoardLabError('NODE_NOT_FOUND', `No existe el nodo ${nodeId}.`);
      }
      found.parent.children.splice(found.index, 1);
      const saved = save(entry, board);
      return { boardId, nodeId, rev: saved.rev, deleted: true };
    },
    set_interactions: (args) => {
      const entry = project();
      const boardId = requireArg(args, 'boardId');
      if (!Array.isArray(args.interactions)) {
        throw new BoardLabError('BAD_REQUEST', 'interactions debe ser un array.');
      }
      const board = workspaceModule.getBoard(entry, boardId).board;
      board.interactions =
        args.mode === 'append'
          ? [...(board.interactions || []), ...args.interactions]
          : args.interactions;
      const saved = save(entry, board);
      return { boardId, rev: saved.rev, interactions: saved.interactions.length };
    },
    validate: () => {
      const entry = project();
      const loaded = workspaceModule.loadWorkspace(entry);
      return {
        project: entry.id,
        valid: true,
        schema: loaded.workspace.schema,
        themes: Object.keys(loaded.themes),
        boards: loaded.boards.length,
      };
    },
    export: (args) => {
      const entry = project();
      const boardId = requireArg(args, 'boardId');
      const out = args.out ? path.resolve(args.out) : undefined;
      const html = exportModule.exportBoard(entry, boardId, {
        theme: args.theme,
        outFile: out,
      });
      if (args.out) {
        const out = path.resolve(args.out);
        ensureDir(path.dirname(out));
        fs.writeFileSync(out, html, 'utf8');
        return { boardId, out, bytes: Buffer.byteLength(html) };
      }
      const result = { boardId, bytes: Buffer.byteLength(html) };
      if (args.includeHtml) result.html = html;
      return result;
    },
    screenshot: (args) => {
      const entry = project();
      return screenshotBoard(entry, requireArg(args, 'boardId'), {
        theme: args.theme,
        out: args.out,
      });
    },
    inventory: (args) => {
      const entry = project();
      const inventory = buildInventory(entry);
      const markdown = renderInventoryMarkdown(inventory);
      if (args.out) {
        const out = path.resolve(args.out);
        ensureDir(path.dirname(out));
        fs.writeFileSync(out, markdown, 'utf8');
        return { out, totals: inventory.totals };
      }
      return { totals: inventory.totals, markdown };
    },
    work_start: (args) => {
      const entry = project();
      return workModule.startWork(entry, {
        title: args.title,
        note: args.note,
        force: Boolean(args.force),
      });
    },
    work_status: () => {
      const entry = project();
      return workModule.workStatus(entry);
    },
    work_diff: (args) => {
      const entry = project();
      return workModule.workDiff(entry, args.boardId || null);
    },
    work_focus: (args) => {
      const entry = project();
      return workModule.focusWork(entry, {
        boardId: args.boardId,
        nodeId: args.nodeId,
        note: args.note,
        clear: Boolean(args.clear),
      });
    },
    work_stop: () => {
      const entry = project();
      return workModule.stopWork(entry);
    },
  };

  return async (name, args = {}) => {
    if (!Object.prototype.hasOwnProperty.call(tools, name)) {
      throw new BoardLabError('NOT_FOUND', `Herramienta MCP desconocida: ${name}`);
    }
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      throw new BoardLabError('BAD_REQUEST', 'Los argumentos deben ser un objeto.');
    }
    return tools[name](args);
  };
};

const createMcpHandler = (projectInfo) => {
  const runTool = createToolRunner(projectInfo);
  const respond = (id, result) => ({ jsonrpc: '2.0', id, result });
  const fail = (id, code, message, data = undefined) => ({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, ...(data !== undefined ? { data } : {}) },
  });

  return {
    async handle(message) {
      if (!message || typeof message !== 'object' || Array.isArray(message)) {
        return fail(null, -32600, 'Solicitud inválida');
      }
      if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
        return fail(message.id, -32600, 'Solicitud JSON-RPC inválida');
      }
      const hasId = Object.prototype.hasOwnProperty.call(message, 'id');
      if (!hasId) return null;
      const id = message.id;
      const params = message.params || {};
      try {
        if (message.method === 'initialize') {
          return respond(id, {
            protocolVersion: params.protocolVersion || DEFAULT_PROTOCOL,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'boardlab', version: PACKAGE.version },
          });
        }
        if (message.method === 'ping') return respond(id, {});
        if (message.method === 'tools/list') return respond(id, { tools: toolDefs });
        if (message.method === 'resources/list') return respond(id, { resources: [] });
        if (message.method === 'prompts/list') return respond(id, { prompts: [] });
        if (message.method === 'tools/call') {
          if (!params.name) return fail(id, -32602, 'Falta params.name');
          try {
            const data = await runTool(params.name, params.arguments || {});
            return respond(id, textResult(data));
          } catch (error) {
            const payload = {
              code: error instanceof BoardLabError ? error.code : 'INTERNAL_ERROR',
              message: error.message || 'Error ejecutando herramienta',
              detail: error instanceof BoardLabError ? error.detail : null,
            };
            return respond(id, textResult(payload, true));
          }
        }
        return fail(id, -32601, `Método no encontrado: ${message.method}`);
      } catch (error) {
        return fail(id, -32603, error.message || 'Error interno');
      }
    },
  };
};

module.exports = {
  createMcpHandler,
  createToolRunner,
  toolDefs,
  DEFAULT_PROTOCOL,
};
