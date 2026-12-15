'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { ensureDir, readJson, writeJsonAtomic } = require('./util');
const workspaceModule = require('./workspace');
const { validateBoard, flattenTokens } = require('./schema');

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const rectOf = (node) => ({
  x: node.x ?? 0,
  y: node.y ?? 0,
  w: node.w ?? 0,
  h: node.h ?? 0,
});

const areaOf = (rect) => Math.max(0, rect.w) * Math.max(0, rect.h);

const contains = (outer, inner, tolerance = 0.75) =>
  inner.x >= outer.x - tolerance &&
  inner.y >= outer.y - tolerance &&
  inner.x + inner.w <= outer.x + outer.w + tolerance &&
  inner.y + inner.h <= outer.y + outer.h + tolerance;

const CONTAINERS = new Set(['rect', 'frame', 'component']);

const isMaterialIcon = (node) => {
  if (node.type !== 'text') return false;
  const font = String(node.style?.font || '');
  const name = String(node.name || '');
  return (
    font.startsWith('f-material-symbols') ||
    font.toLowerCase().includes('material-symbols') ||
    name.startsWith('icon.')
  );
};

const toIcon = (node) => {
  const iconName = String(node.text || node.name || '')
    .replace(/^icon\./, '')
    .trim();
  return {
    id: node.id,
    name: iconName || node.name || node.id,
    type: 'icon',
    x: node.x ?? 0,
    y: node.y ?? 0,
    w: node.w ?? 16,
    h: node.h ?? 16,
    style: node.style?.color ? { color: node.style.color } : {},
  };
};

const convertIcons = (node) => {
  if (!node || typeof node !== 'object') return node;
  if (isMaterialIcon(node)) return toIcon(node);
  if (Array.isArray(node.children)) {
    node.children = node.children.map(convertIcons);
  }
  return node;
};

const isFlat = (root) => {
  if (!Array.isArray(root.children) || root.children.length === 0) return true;
  return root.children.every(
    (child) => !Array.isArray(child.children) || child.children.length === 0
  );
};

const flatToTree = (root) => {
  const siblings = (root.children || []).map((node, index) => ({
    node,
    index,
    rect: rectOf(node),
    children: [],
  }));
  const boardArea = areaOf({ x: 0, y: 0, w: root.w || 0, h: root.h || 0 });
  const assigned = new Map();
  for (const entry of siblings) {
    const area = areaOf(entry.rect);
    let parentEntry = null;
    for (const candidate of siblings) {
      if (candidate === entry) continue;
      if (candidate.index >= entry.index) continue;
      if (!CONTAINERS.has(candidate.node.type)) continue;
      const candidateArea = areaOf(candidate.rect);
      if (candidateArea <= area) continue;
      // Un overlay/dim de pantalla completa no es un contenedor de la pantalla.
      if (
        /overlay|backdrop|scrim|dim/i.test(String(candidate.node.name || '')) &&
        boardArea > 0 &&
        candidateArea >= boardArea * 0.9
      ) {
        continue;
      }
      if (!contains(candidate.rect, entry.rect)) continue;
      if (
        Math.abs(candidate.rect.x - entry.rect.x) < 0.01 &&
        Math.abs(candidate.rect.y - entry.rect.y) < 0.01 &&
        Math.abs(candidate.rect.w - entry.rect.w) < 0.01 &&
        Math.abs(candidate.rect.h - entry.rect.h) < 0.01
      ) {
        continue;
      }
      // Entre contenedores superpuestos gana el pintado más arriba (índice mayor).
      if (!parentEntry || candidate.index > parentEntry.index) {
        parentEntry = candidate;
      }
    }
    if (parentEntry) assigned.set(entry.index, parentEntry);
  }
  for (const entry of siblings) {
    const parentEntry = assigned.get(entry.index);
    if (!parentEntry) continue;
    // Coordenadas relativas al contenedor.
    entry.node.x = round(entry.rect.x - parentEntry.rect.x);
    entry.node.y = round(entry.rect.y - parentEntry.rect.y);
    parentEntry.children.push(entry);
  }
  for (const entry of siblings) {
    if (entry.children.length > 0) {
      entry.node.children = entry.children.map((child) => child.node);
      if (entry.node.type === 'rect') entry.node.type = 'frame';
    }
  }
  root.children = siblings
    .filter((entry) => !assigned.has(entry.index))
    .map((entry) => entry.node);
  return root;
};

const countNodes = (node) => {
  if (!node) return 0;
  let total = 1;
  for (const child of node.children || []) total += countNodes(child);
  return total;
};

const convertFillOpacity = (node) => {
  if (!node || typeof node !== 'object') return node;
  if (
    node.style &&
    typeof node.style === 'object' &&
    node.style.fill &&
    node.style.opacity !== undefined &&
    node.style.fillOpacity === undefined
  ) {
    node.style.fillOpacity = node.style.opacity;
    delete node.style.opacity;
  }
  for (const child of node.children || []) convertFillOpacity(child);
  return node;
};

const migrateBoardData = (board) => {
  const before = JSON.stringify(board);
  if (board?.root) {
    convertFillOpacity(board.root);
    convertIcons(board.root);
    if (isFlat(board.root) && (board.root.children || []).length > 1) {
      flatToTree(board.root);
    }
  }
  return { board, changed: JSON.stringify(board) !== before };
};

const migrateWorkspace = (projectInfo, options = {}) => {
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const tokenNames = flattenTokens(loaded.themes[loaded.workspace.defaultTheme]);
  const results = [];
  let changed = 0;
  for (const entry of loaded.boards) {
    const { board, changed: didChange } = migrateBoardData(entry.board);
    if (!didChange) continue;
    validateBoard(board, entry.board.page, tokenNames, loaded.components);
    results.push({
      id: board.id,
      nodes: Math.max(0, countNodes(board.root) - 1),
    });
    if (!options.dryRun) {
      writeJsonAtomic(entry.file, board);
    }
    changed += 1;
  }
  return {
    dryRun: Boolean(options.dryRun),
    boards: loaded.boards.length,
    changed,
    boardsChanged: results,
  };
};

module.exports = {
  isMaterialIcon,
  toIcon,
  convertIcons,
  flatToTree,
  migrateBoardData,
  migrateWorkspace,
  countNodes,
};
