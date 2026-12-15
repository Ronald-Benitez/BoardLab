'use strict';

const { BoardLabError } = require('./util');
const { validateComponentNode } = require('./components');

const NODE_TYPES = new Set(['frame', 'rect', 'text', 'image', 'icon', 'line', 'component']);
const ACTIONS = new Set(['navigate', 'open-overlay', 'close-overlay', 'back']);

const fail = (path, message) => {
  throw new BoardLabError('VALIDATION_ERROR', message, { detail: path });
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const validateTokenReference = (value, path, tokens) => {
  if (typeof value !== 'string') return;
  if (!value || value.startsWith('#') || value.startsWith('var(')) return;
  const found =
    tokens.has(`color.${value}`) ||
    tokens.has(`font.${value}`) ||
    tokens.has(value);
  if (!found) fail(path, `Token desconocido: ${value}`);
};

const flattenTokens = (tokens, prefix = '', result = new Set()) => {
  if (!tokens || typeof tokens !== 'object') return result;
  for (const [key, value] of Object.entries(tokens)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      result.add(name);
      flattenTokens(value, name, result);
    } else {
      result.add(name);
    }
  }
  return result;
};

const validateNode = (node, pathName, board, tokens, seenIds, components = {}) => {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    fail(pathName, 'El nodo debe ser un objeto.');
  }
  if (!node.id || typeof node.id !== 'string') fail(`${pathName}.id`, 'Falta id.');
  if (seenIds.has(node.id)) fail(`${pathName}.id`, `Id duplicado: ${node.id}`);
  seenIds.add(node.id);
  if (!NODE_TYPES.has(node.type)) fail(`${pathName}.type`, `Tipo desconocido: ${node.type}`);

  if (node.x !== undefined && !isNumber(node.x)) fail(`${pathName}.x`, 'x debe ser numérico.');
  if (node.y !== undefined && !isNumber(node.y)) fail(`${pathName}.y`, 'y debe ser numérico.');
  if (node.w !== undefined && !isNumber(node.w)) fail(`${pathName}.w`, 'w debe ser numérico.');
  if (node.h !== undefined && !isNumber(node.h)) fail(`${pathName}.h`, 'h debe ser numérico.');

  if (node.type === 'frame') {
    if (!Array.isArray(node.children)) fail(`${pathName}.children`, 'El frame necesita children.');
    for (let index = 0; index < node.children.length; index += 1) {
      validateNode(
        node.children[index],
        `${pathName}.children[${index}]`,
        board,
        tokens,
        seenIds,
        components
      );
    }
  }

  if (node.type === 'component') {
    validateComponentNode(node, components);
    for (const [key, override] of Object.entries(node.overrides || {})) {
      if (override && override.style && typeof override.style === 'object') {
        for (const [styleKey, value] of Object.entries(override.style)) {
          if (['fill', 'stroke', 'color', 'font'].includes(styleKey)) {
            validateTokenReference(value, `${pathName}.overrides.${key}.style.${styleKey}`, tokens);
          }
        }
      }
    }
  }

  if (node.type === 'text' && typeof node.text !== 'string') {
    fail(`${pathName}.text`, 'El texto necesita un string.');
  }

  if (node.style && typeof node.style === 'object') {
    for (const [key, value] of Object.entries(node.style)) {
      if (['fill', 'stroke', 'color', 'font'].includes(key)) {
        validateTokenReference(value, `${pathName}.style.${key}`, tokens);
      }
    }
  }
};

const validateBoard = (board, expectedPage, tokens, components = {}) => {
  if (!board || typeof board !== 'object' || Array.isArray(board)) {
    fail('board', 'El tablero debe ser un objeto.');
  }
  if (board.schema !== 2) fail('board.schema', 'El tablero debe usar schema 2.');
  if (!board.id || typeof board.id !== 'string') fail('board.id', 'Falta id.');
  if (expectedPage && board.page !== expectedPage) {
    fail('board.page', `El tablero pertenece a "${board.page}", no a "${expectedPage}".`);
  }
  if (!board.size || !isNumber(board.size.w) || !isNumber(board.size.h)) {
    fail('board.size', 'size necesita w y h numéricos.');
  }
  if (!Number.isInteger(board.rev) || board.rev < 1) {
    fail('board.rev', 'rev debe ser un entero positivo.');
  }
  if (!board.root || board.root.type !== 'frame') {
    fail('board.root', 'root debe ser un frame.');
  }
  validateNode(board.root, 'board.root', board, tokens, new Set(), components);

  if (board.interactions !== undefined) {
    if (!Array.isArray(board.interactions)) fail('board.interactions', 'Debe ser un array.');
    const ids = new Set();
    const collect = (node) => {
      ids.add(node.id);
      for (const child of node.children || []) collect(child);
    };
    collect(board.root);
    for (let index = 0; index < board.interactions.length; index += 1) {
      const interaction = board.interactions[index];
      const pathName = `board.interactions[${index}]`;
      if (!interaction || typeof interaction !== 'object') fail(pathName, 'Interacción inválida.');
      if (!ids.has(interaction.from)) fail(`${pathName}.from`, `Origen inexistente: ${interaction.from}`);
      if (!ACTIONS.has(interaction.action)) {
        fail(`${pathName}.action`, `Acción desconocida: ${interaction.action}`);
      }
      if (
        (interaction.action === 'navigate' || interaction.action === 'open-overlay') &&
        !interaction.to
      ) {
        fail(`${pathName}.to`, `${interaction.action} necesita destino.`);
      }
      if (interaction.trigger && interaction.trigger !== 'click') {
        fail(`${pathName}.trigger`, `Trigger no soportado: ${interaction.trigger}`);
      }
    }
  }
  return board;
};

const validateWorkspace = (workspace, themes, boards, components = {}) => {
  if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) {
    fail('workspace', 'El workspace debe ser un objeto.');
  }
  if (workspace.schema !== 2) fail('workspace.schema', 'El workspace debe usar schema 2.');
  if (!workspace.themes || typeof workspace.themes !== 'object') {
    fail('workspace.themes', 'Falta themes.');
  }
  const themeIds = Object.keys(workspace.themes);
  if (themeIds.length === 0) fail('workspace.themes', 'Debe haber al menos un tema.');
  if (!workspace.defaultTheme || !workspace.themes[workspace.defaultTheme]) {
    fail('workspace.defaultTheme', 'defaultTheme debe existir en themes.');
  }
  if (!Array.isArray(workspace.pages) || workspace.pages.length === 0) {
    fail('workspace.pages', 'pages debe ser un array no vacío.');
  }
  const pageIds = new Set();
  for (let index = 0; index < workspace.pages.length; index += 1) {
    const page = workspace.pages[index];
    if (!page || !page.id) fail(`workspace.pages[${index}].id`, 'Falta id de página.');
    if (pageIds.has(page.id)) fail(`workspace.pages[${index}].id`, `Página duplicada: ${page.id}`);
    pageIds.add(page.id);
    if (!page.boards || typeof page.boards !== 'string') {
      fail(`workspace.pages[${index}].boards`, 'Falta la carpeta de tableros.');
    }
  }
  for (const [themeId, tokens] of Object.entries(themes)) {
    if (!tokens || typeof tokens !== 'object') {
      fail(`themes.${themeId}`, 'Los tokens deben ser un objeto.');
    }
  }
  const tokenNames = flattenTokens(themes[workspace.defaultTheme]);
  const boardIds = new Set();
  for (const entry of boards) {
    if (boardIds.has(entry.board.id)) {
      fail(`boards.${entry.board.id}`, `Tablero duplicado: ${entry.board.id}`);
    }
    boardIds.add(entry.board.id);
    validateBoard(entry.board, entry.pageId, tokenNames, components);
  }
  for (const entry of boards) {
    const seen = new Set();
    for (let index = 0; index < (entry.board.interactions || []).length; index += 1) {
      const interaction = entry.board.interactions[index];
      const key = `${interaction.from}|${interaction.trigger || 'click'}|${interaction.action}|${interaction.to || ''}`;
      if (seen.has(key)) {
        fail(
          `boards.${entry.board.id}.interactions[${index}]`,
          'Interacción duplicada exacta.'
        );
      }
      seen.add(key);
      if (
        (interaction.action === 'navigate' || interaction.action === 'open-overlay') &&
        !boardIds.has(interaction.to)
      ) {
        fail(
          `boards.${entry.board.id}.interactions[${index}].to`,
          `Destino inexistente: ${interaction.to}`
        );
      }
    }
  }
  return { themeIds, pageIds, boardIds };
};

module.exports = {
  NODE_TYPES,
  ACTIONS,
  validateBoard,
  validateWorkspace,
  flattenTokens,
};
