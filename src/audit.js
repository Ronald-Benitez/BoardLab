'use strict';

const { BoardLabError, writeJsonAtomic } = require('./util');
const workspaceModule = require('./workspace');
const { validateBoard, flattenTokens } = require('./schema');

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const absoluteRect = (node, offset) => ({
  x: round(offset.x + (node.x || 0)),
  y: round(offset.y + (node.y || 0)),
  w: round(node.w || 0),
  h: round(node.h || 0),
});

const flatten = (root, boardSize) => {
  const entries = [];
  let clock = 0;
  const visit = (node, offset, parentPath, depth) => {
    if (!node || typeof node !== 'object') return;
    const start = clock;
    clock += 1;
    const abs = absoluteRect(node, offset);
    const path = [...parentPath, node.id];
    const entry = {
      node,
      abs,
      start,
      end: start,
      parentPath,
      path,
      depth,
    };
    entries.push(entry);
    for (const child of node.children || []) {
      visit(child, { x: abs.x, y: abs.y }, path, depth + 1);
    }
    entry.end = clock - 1;
  };
  visit(root, { x: 0, y: 0 }, [], 0);
  return { entries, boardSize };
};

const isOpaque = (node) => {
  if (!node || !node.style) return false;
  if (!node.style.fill) return false;
  const opacity = node.style.opacity !== undefined ? Number(node.style.opacity) : 1;
  const fillOpacity =
    node.style.fillOpacity !== undefined ? Number(node.style.fillOpacity) : 1;
  return opacity >= 0.99 && fillOpacity >= 0.99;
};

const contains = (outer, inner, tolerance = 0.5) =>
  inner.x >= outer.x - tolerance &&
  inner.y >= outer.y - tolerance &&
  inner.x + inner.w <= outer.x + outer.w + tolerance &&
  inner.y + inner.h <= outer.y + outer.h + tolerance;

const intersects = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const isBadName = (node) => {
  const name = String(node.name || '').trim();
  return !name || name === '[object Object]' || name.includes('[object Object]');
};

const auditBoard = (board) => {
  const boardSize = board.size || { w: 0, h: 0 };
  const { entries } = flatten(board.root, boardSize);
  const findings = [];
  const opaqueLater = entries.filter(
    (entry) => entry.depth > 0 && ['rect', 'frame', 'component'].includes(entry.node.type) && isOpaque(entry.node)
  );

  for (const entry of entries) {
    if (entry.depth === 0) continue;
    const node = entry.node;
    if (isBadName(node)) {
      findings.push({
        type: 'bad-name',
        nodeId: node.id,
        name: node.name || '',
        message: 'Nombre vacío o [object Object]',
      });
    }
    if (node.type === 'text' && !String(node.text || '').trim()) {
      findings.push({
        type: 'empty-text',
        nodeId: node.id,
        name: node.name || '',
        message: 'Texto vacío',
      });
    }
    if (entry.abs.w <= 0 || entry.abs.h <= 0) {
      findings.push({
        type: 'zero-size',
        nodeId: node.id,
        name: node.name || '',
        message: `Tamaño ${entry.abs.w}×${entry.abs.h}`,
      });
    }
    if (
      entry.abs.x + entry.abs.w <= 0 ||
      entry.abs.y + entry.abs.h <= 0 ||
      entry.abs.x >= boardSize.w ||
      entry.abs.y >= boardSize.h
    ) {
      findings.push({
        type: 'out-of-bounds',
        nodeId: node.id,
        name: node.name || '',
        rect: entry.abs,
        message: 'Nodo completamente fuera del tablero',
      });
    } else if (
      entry.abs.x < -0.5 ||
      entry.abs.y < -0.5 ||
      entry.abs.x + entry.abs.w > boardSize.w + 0.5 ||
      entry.abs.y + entry.abs.h > boardSize.h + 0.5
    ) {
      findings.push({
        type: 'partially-out-of-bounds',
        nodeId: node.id,
        name: node.name || '',
        rect: entry.abs,
        message: 'Nodo parcialmente fuera del tablero',
      });
    }
    if (entry.abs.w <= 0 || entry.abs.h <= 0) continue;
    for (const candidate of opaqueLater) {
      if (candidate.start <= entry.end) continue;
      if (candidate.path.includes(node.id)) continue;
      if (!contains(candidate.abs, entry.abs)) continue;
      // Un contenedor del propio nodo no lo oculta; solo cuenta si se pinta después.
      findings.push({
        type: 'occluded',
        nodeId: node.id,
        name: node.name || '',
        nodeType: node.type,
        text: node.type === 'text' ? node.text : undefined,
        rect: entry.abs,
        occludedBy: {
          nodeId: candidate.node.id,
          name: candidate.node.name || '',
          type: candidate.node.type,
          rect: candidate.abs,
        },
        message: `Nodo completamente cubierto por ${candidate.node.name || candidate.node.id}`,
      });
      break;
    }
  }

  // Textos duplicados exactamente en la misma posición.
  const seenText = new Map();
  for (const entry of entries) {
    if (entry.depth === 0 || entry.node.type !== 'text') continue;
    const key = `${entry.node.text}|${entry.abs.x}|${entry.abs.y}|${entry.abs.w}|${entry.abs.h}`;
    if (seenText.has(key)) {
      findings.push({
        type: 'duplicate',
        nodeId: entry.node.id,
        name: entry.node.name || '',
        duplicateOf: seenText.get(key),
        message: 'Texto duplicado en la misma posición',
      });
    } else {
      seenText.set(key, entry.node.id);
    }
  }

  // Textos distintos superpuestos significativamente.
  const textEntries = entries.filter(
    (entry) => entry.depth > 0 && entry.node.type === 'text' && String(entry.node.text || '').trim()
  );
  for (let index = 0; index < textEntries.length; index += 1) {
    const first = textEntries[index];
    for (let other = index + 1; other < textEntries.length; other += 1) {
      const second = textEntries[other];
      if (String(first.node.text) === String(second.node.text)) continue;
      const areaFirst = first.abs.w * first.abs.h;
      const areaSecond = second.abs.w * second.abs.h;
      if (areaFirst <= 0 || areaSecond <= 0) continue;
      const overlapW = Math.max(
        0,
        Math.min(first.abs.x + first.abs.w, second.abs.x + second.abs.w) -
          Math.max(first.abs.x, second.abs.x)
      );
      const overlapH = Math.max(
        0,
        Math.min(first.abs.y + first.abs.h, second.abs.y + second.abs.h) -
          Math.max(first.abs.y, second.abs.y)
      );
      const overlap = overlapW * overlapH;
      if (overlap <= 0.5 * Math.min(areaFirst, areaSecond)) continue;
      findings.push({
        type: 'overlap-text',
        nodeId: second.node.id,
        name: second.node.name || '',
        text: second.node.text,
        overlaps: {
          nodeId: first.node.id,
          name: first.node.name || '',
          text: first.node.text,
        },
        rect: second.abs,
        message: `Texto superpuesto con ${first.node.name || first.node.id}`,
      });
    }
  }

  const summary = {
    total: findings.length,
    occluded: findings.filter((f) => f.type === 'occluded').length,
    outOfBounds: findings.filter((f) => f.type.includes('out-of-bounds')).length,
    badName: findings.filter((f) => f.type === 'bad-name').length,
    emptyText: findings.filter((f) => f.type === 'empty-text').length,
    zeroSize: findings.filter((f) => f.type === 'zero-size').length,
    duplicate: findings.filter((f) => f.type === 'duplicate').length,
    overlapText: findings.filter((f) => f.type === 'overlap-text').length,
  };
  return { board: board.id, title: board.title || board.id, summary, findings };
};

const auditWorkspace = (projectInfo, options = {}) => {
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  let boards = loaded.boards;
  if (options.boardId) {
    boards = boards.filter((entry) => entry.board.id === options.boardId);
    if (boards.length === 0) {
      throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${options.boardId}.`);
    }
  }
  const results = boards.map((entry) => auditBoard(entry.board));
  const totals = results.reduce(
    (acc, result) => {
      for (const [key, value] of Object.entries(result.summary)) {
        if (key !== 'total') acc[key] += value;
      }
      acc.total += result.summary.total;
      return acc;
    },
    { total: 0, occluded: 0, outOfBounds: 0, badName: 0, emptyText: 0, zeroSize: 0, duplicate: 0, overlapText: 0 }
  );
  return { project: projectInfo.id, boards: results.length, totals, results };
};

const removeNodes = (root, ids) => {
  let removed = 0;
  const visit = (parent) => {
    if (!Array.isArray(parent.children)) return;
    parent.children = parent.children.filter((child) => {
      if (ids.has(child.id)) {
        removed += 1;
        return false;
      }
      visit(child);
      return true;
    });
  };
  visit(root);
  return removed;
};

const fixOccluded = (projectInfo, options = {}) => {
  const audit = auditWorkspace(projectInfo, { boardId: options.boardId });
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const tokenNames = flattenTokens(loaded.themes[loaded.workspace.defaultTheme]);
  let boardsChanged = 0;
  let removedNodes = 0;
  const boards = [];
  for (const result of audit.results) {
    const ids = new Set(
      result.findings.filter((finding) => finding.type === 'occluded').map((finding) => finding.nodeId)
    );
    if (ids.size === 0) continue;
    const entry = loaded.boards.find((item) => item.board.id === result.board);
    if (!entry) continue;
    const removed = removeNodes(entry.board.root, ids);
    if (removed === 0) continue;
    entry.board.rev += 1;
    validateBoard(entry.board, entry.board.page, tokenNames, loaded.components);
    if (!options.dryRun) writeJsonAtomic(entry.file, entry.board);
    boardsChanged += 1;
    removedNodes += removed;
    boards.push({ id: entry.board.id, removed });
  }
  return {
    dryRun: Boolean(options.dryRun),
    boards: boardsChanged,
    removed: removedNodes,
    detail: boards,
  };
};

module.exports = {
  auditBoard,
  auditWorkspace,
  fixOccluded,
  removeNodes,
  isOpaque,
  flatten,
};
