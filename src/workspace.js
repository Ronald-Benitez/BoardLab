'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError, ensureDir, readJson, writeJsonAtomic } = require('./util');
const { validateBoard, validateWorkspace, flattenTokens } = require('./schema');

const WORKSPACE_FILE = 'workspace.json';

const workspaceFile = (projectInfo) => path.join(projectInfo.workspace, WORKSPACE_FILE);

const readJsonFile = (file, code, message) => {
  const value = readJson(file, null);
  if (!value) throw new BoardLabError(code, message, { detail: file });
  return value;
};

const loadThemes = (projectInfo, workspace) => {
  const themes = {};
  for (const [id, relative] of Object.entries(workspace.themes)) {
    const file = path.resolve(projectInfo.workspace, relative);
    themes[id] = readJsonFile(file, 'THEME_NOT_FOUND', `No se encontró el tema ${id}.`);
  }
  return themes;
};

const boardFiles = (dir) => {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
  return fs
    .readdirSync(dir)
    .filter((entry) => entry.endsWith('.board.json'))
    .sort()
    .map((entry) => path.join(dir, entry));
};

const loadComponents = (projectInfo, workspace) => {
  const relative = workspace.components || 'components/index.json';
  const indexFile = path.resolve(projectInfo.workspace, relative);
  const index = readJson(indexFile, null);
  if (!index) return {};
  const items = index.items && typeof index.items === 'object' ? index.items : {};
  const components = {};
  for (const [id, entry] of Object.entries(items)) {
    const templateRelative = entry?.template || `components/${id}.json`;
    const templateFile = path.resolve(projectInfo.workspace, templateRelative);
    const template = readJsonFile(
      templateFile,
      'COMPONENT_NOT_FOUND',
      `No se encontró la plantilla ${id}.`
    );
    components[id] = {
      ...template,
      id: template.id || id,
      props: template.props || {},
      registry: entry,
    };
  }
  return components;
};

const loadWorkspace = (projectInfo) => {
  const file = workspaceFile(projectInfo);
  const workspace = readJsonFile(file, 'WORKSPACE_NOT_FOUND', 'No se encontró workspace.json.');
  const boards = [];
  for (const page of workspace.pages || []) {
    const dir = path.resolve(projectInfo.workspace, page.boards);
    for (const boardFile of boardFiles(dir)) {
      const board = readJsonFile(boardFile, 'BOARD_NOT_FOUND', `No se pudo leer ${boardFile}.`);
      boards.push({ board, file: boardFile, pageId: page.id });
    }
  }
  const themes = loadThemes(projectInfo, workspace);
  const components = loadComponents(projectInfo, workspace);
  validateWorkspace(workspace, themes, boards, components);
  return { workspace, themes, boards, components, file };
};

const boardIndex = (loaded) => {
  const index = new Map();
  for (const entry of loaded.boards) index.set(entry.board.id, entry);
  return index;
};

const listBoards = (projectInfo) => {
  const loaded = loadWorkspace(projectInfo);
  return {
    workspace: {
      schema: loaded.workspace.schema,
      themes: Object.keys(loaded.themes),
      defaultTheme: loaded.workspace.defaultTheme,
      pages: loaded.workspace.pages,
    },
    boards: loaded.boards.map((entry) => ({
      id: entry.board.id,
      title: entry.board.title || entry.board.id,
      page: entry.board.page,
      size: entry.board.size,
      rev: entry.board.rev,
      file: path.relative(projectInfo.root, entry.file),
    })),
  };
};

const getBoard = (projectInfo, id) => {
  const loaded = loadWorkspace(projectInfo);
  const entry = boardIndex(loaded).get(id);
  if (!entry) {
    throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${id}.`);
  }
  return { board: entry.board, file: entry.file, workspace: loaded.workspace };
};

const saveBoard = (projectInfo, board, expectedRev = null) => {
  const loaded = loadWorkspace(projectInfo);
  const entry = boardIndex(loaded).get(board.id);
  if (!entry) {
    throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${board.id}.`);
  }
  if (expectedRev === null || expectedRev === undefined) {
    throw new BoardLabError('BAD_REQUEST', 'Falta rev para guardar el tablero.');
  }
  if (Number(expectedRev) !== entry.board.rev) {
    throw new BoardLabError(
      'REV_CONFLICT',
      `El tablero cambió: esperaba rev ${expectedRev}, hay ${entry.board.rev}.`,
      { detail: entry.board.rev }
    );
  }
  const next = {
    ...entry.board,
    ...board,
    schema: 2,
    id: entry.board.id,
    page: entry.board.page,
    rev: entry.board.rev + 1,
  };
  const tokenNames = flattenTokens(loaded.themes[loaded.workspace.defaultTheme]);
  validateBoard(next, entry.board.page, tokenNames, loaded.components);
  writeJsonAtomic(entry.file, next, { backup: true });
  return next;
};

const createBoard = (projectInfo, options = {}) => {
  const loaded = loadWorkspace(projectInfo);
  const pageId = options.page || loaded.workspace.pages[0]?.id;
  const page = loaded.workspace.pages.find((entry) => entry.id === pageId);
  if (!page) {
    throw new BoardLabError('VALIDATION_ERROR', `No existe la página ${pageId}.`);
  }
  const id = options.id || `board-${Date.now()}`;
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) {
    throw new BoardLabError('VALIDATION_ERROR', `Id de tablero inválido: ${id}`);
  }
  if (boardIndex(loaded).has(id)) {
    throw new BoardLabError('VALIDATION_ERROR', `Ya existe el tablero ${id}.`);
  }
  const width = options.size?.w || 390;
  const height = options.size?.h || 844;
  const board = {
    schema: 2,
    id,
    title: options.title || id,
    page: pageId,
    size: { w: width, h: height },
    root: {
      id: 'root',
      type: 'frame',
      x: 0,
      y: 0,
      w: width,
      h: height,
      style: { fill: 'background' },
      children: [],
    },
    interactions: [],
    rev: 1,
  };
  const tokenNames = flattenTokens(loaded.themes[loaded.workspace.defaultTheme]);
  validateBoard(board, pageId, tokenNames, loaded.components);
  const dir = path.resolve(projectInfo.workspace, page.boards);
  ensureDir(dir);
  const file = path.join(dir, `${id}.board.json`);
  writeJsonAtomic(file, board);
  return { board, file };
};

const deleteBoard = (projectInfo, id) => {
  const loaded = loadWorkspace(projectInfo);
  const entry = boardIndex(loaded).get(id);
  if (!entry) {
    throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${id}.`);
  }
  fs.rmSync(entry.file, { force: true });
  return { id };
};

const createWorkspace = (projectInfo, options = {}) => {
  const defaultTheme = options.theme || 'light';
  const themes = options.themes || [defaultTheme];
  ensureDir(projectInfo.workspace);
  const workspace = {
    schema: 2,
    themes: Object.fromEntries(themes.map((id) => [id, `themes/${id}.json`])),
    defaultTheme,
    pages: [{ id: 'main', title: options.title || 'Principal', boards: 'pages/main' }],
    components: 'components/index.json',
  };
  ensureDir(path.join(projectInfo.workspace, 'themes'));
  ensureDir(path.join(projectInfo.workspace, 'pages', 'main'));
  ensureDir(path.join(projectInfo.workspace, 'components'));
  const componentsIndex = path.join(projectInfo.workspace, 'components', 'index.json');
  if (!fs.existsSync(componentsIndex)) {
    writeJsonAtomic(componentsIndex, { schema: 1, items: {} });
  }
  for (const id of themes) {
    const file = path.join(projectInfo.workspace, 'themes', `${id}.json`);
    if (!fs.existsSync(file)) {
      writeJsonAtomic(file, {
        color: {
          background: id === 'dark' ? '#0f1419' : '#f7f8fa',
          surface: id === 'dark' ? '#171d24' : '#ffffff',
          text: id === 'dark' ? '#e6edf3' : '#1a1d21',
          primary: '#45adbf',
        },
        font: { body: { family: 'Roboto', size: 16, weight: 400 } },
      });
    }
  }
  writeJsonAtomic(workspaceFile(projectInfo), workspace, { backup: true });
  return workspace;
};

module.exports = {
  WORKSPACE_FILE,
  workspaceFile,
  loadWorkspace,
  listBoards,
  getBoard,
  saveBoard,
  createBoard,
  deleteBoard,
  createWorkspace,
  boardIndex,
};
