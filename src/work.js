'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError, ensureDir, readJson, writeJsonAtomic, nowIso } = require('./util');
const workspaceModule = require('./workspace');

const WORK_FILE = 'work.json';
const BASE_DIR = path.join('work', 'base');
const META_SCHEMA = 1;

const workFile = (projectInfo) => path.join(projectInfo.stateDir, WORK_FILE);
const baseDir = (projectInfo) => path.join(projectInfo.stateDir, BASE_DIR);
const baseFile = (projectInfo, boardId) => path.join(baseDir(projectInfo), `${boardId}.json`);

const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

const same = (left, right) => canonical(left) === canonical(right);
const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const changedBy = (left, right, epsilon = 0.001) => Math.abs(num(left) - num(right)) > epsilon;

const readMeta = (projectInfo) => {
  const meta = readJson(workFile(projectInfo), null);
  if (!meta || meta.schema !== META_SCHEMA || meta.active !== true) return null;
  return {
    schema: META_SCHEMA,
    active: true,
    id: meta.id || `work-${Date.now()}`,
    title: meta.title || 'Cambios en desarrollo',
    note: meta.note || '',
    startedAt: meta.startedAt || nowIso(),
    updatedAt: meta.updatedAt || meta.startedAt || nowIso(),
    focus: Array.isArray(meta.focus) ? meta.focus : [],
  };
};

const requireMeta = (projectInfo) => {
  const meta = readMeta(projectInfo);
  if (!meta) {
    throw new BoardLabError('WORK_NOT_ACTIVE', 'No hay una sesión en desarrollo activa.');
  }
  return meta;
};

const writeMeta = (projectInfo, meta) => {
  const next = { ...meta, schema: META_SCHEMA, active: true, updatedAt: nowIso() };
  writeJsonAtomic(workFile(projectInfo), next);
  return next;
};

const clearWorkFiles = (projectInfo) => {
  fs.rmSync(path.join(projectInfo.stateDir, 'work'), { recursive: true, force: true });
  fs.rmSync(workFile(projectInfo), { force: true });
};

const snapshotBase = (projectInfo, loaded) => {
  const dir = baseDir(projectInfo);
  fs.rmSync(dir, { recursive: true, force: true });
  ensureDir(dir);
  let snapshotted = 0;
  for (const entry of loaded.boards) {
    writeJsonAtomic(baseFile(projectInfo, entry.board.id), entry.board);
    snapshotted += 1;
  }
  return snapshotted;
};

const readBaseBoards = (projectInfo) => {
  const dir = baseDir(projectInfo);
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort()) {
    const board = readJson(path.join(dir, file), null);
    if (board && board.id) map.set(board.id, board);
  }
  return map;
};

const walkNodes = (root) => {
  const map = new Map();
  const orderByParent = new Map();
  const visit = (parent, offsetX, offsetY, depth) => {
    const children = Array.isArray(parent.children) ? parent.children : [];
    if (children.length > 0) {
      orderByParent.set(parent.id, children.map((child) => child.id));
    }
    children.forEach((child, index) => {
      if (!child || !child.id) return;
      const abs = {
        x: offsetX + num(child.x),
        y: offsetY + num(child.y),
        w: num(child.w),
        h: num(child.h),
      };
      map.set(child.id, {
        node: child,
        parentId: parent.id,
        index,
        depth,
        rect: abs,
      });
      visit(child, abs.x, abs.y, depth + 1);
    });
  };
  visit(root, 0, 0, 0);
  return { map, orderByParent };
};

const nodeLabel = (node, id) => node.name || node.text || node.id || id;

const diffNode = (baseEntry, curEntry) => {
  const base = baseEntry.node;
  const cur = curEntry.node;
  const kinds = [];
  const details = {};
  if (changedBy(base.x, cur.x) || changedBy(base.y, cur.y)) {
    kinds.push('moved');
    details.moved = {
      from: [num(base.x), num(base.y)],
      to: [num(cur.x), num(cur.y)],
    };
  }
  if (changedBy(base.w, cur.w) || changedBy(base.h, cur.h)) {
    kinds.push('resized');
    details.resized = {
      from: [num(base.w), num(base.h)],
      to: [num(cur.w), num(cur.h)],
    };
  }
  if (base.text !== cur.text) {
    kinds.push('text');
    details.text = { from: base.text ?? null, to: cur.text ?? null };
  }
  if (base.type !== cur.type) {
    kinds.push('type');
    details.type = { from: base.type ?? null, to: cur.type ?? null };
  }
  if ((base.name || '') !== (cur.name || '')) {
    kinds.push('renamed');
    details.renamed = { from: base.name || '', to: cur.name || '' };
  }
  if (!same(base.style || {}, cur.style || {})) {
    kinds.push('style');
    const keys = new Set([...Object.keys(base.style || {}), ...Object.keys(cur.style || {})]);
    details.style = { keys: [...keys].filter((key) => !same(base.style?.[key], cur.style?.[key])) };
  }
  for (const key of ['component', 'props', 'overrides', 'src', 'alt', 'fit']) {
    if (!same(base[key] ?? null, cur[key] ?? null)) {
      if (!kinds.includes('props')) kinds.push('props');
      details[key] = { from: base[key] ?? null, to: cur[key] ?? null };
    }
  }
  if (baseEntry.parentId !== curEntry.parentId) {
    kinds.push('reparented');
    details.reparented = { from: baseEntry.parentId, to: curEntry.parentId };
  }
  return { kinds, details };
};

const diffBoard = (baseBoard, curBoard) => {
  if (!baseBoard && !curBoard) return null;
  if (!baseBoard) {
    const { map } = walkNodes(curBoard.root);
    const nodes = [...map.values()].map((entry) => ({
      id: entry.node.id,
      name: nodeLabel(entry.node, entry.node.id),
      type: entry.node.type,
      change: 'added',
      kinds: ['added'],
      rect: entry.rect,
      baseRect: null,
      details: {},
    }));
    return {
      id: curBoard.id,
      kind: 'added',
      title: curBoard.title || curBoard.id,
      page: curBoard.page || null,
      baseTitle: null,
      basePage: null,
      rev: curBoard.rev,
      metaChanges: ['board'],
      interactions: { changed: (curBoard.interactions || []).length > 0, added: (curBoard.interactions || []).length, removed: 0, modified: 0 },
      counts: {
        total: nodes.length,
        added: nodes.length,
        removed: 0,
        modified: 0,
        moved: 0,
        resized: 0,
        text: 0,
        style: 0,
        renamed: 0,
        props: 0,
        reparented: 0,
        reordered: 0,
      },
      nodes,
    };
  }
  if (!curBoard) {
    const { map } = walkNodes(baseBoard.root);
    const nodes = [...map.values()].map((entry) => ({
      id: entry.node.id,
      name: nodeLabel(entry.node, entry.node.id),
      type: entry.node.type,
      change: 'removed',
      kinds: ['removed'],
      rect: entry.rect,
      baseRect: entry.rect,
      details: {},
    }));
    return {
      id: baseBoard.id,
      kind: 'removed',
      title: baseBoard.title || baseBoard.id,
      page: baseBoard.page || null,
      baseTitle: baseBoard.title || baseBoard.id,
      basePage: baseBoard.page || null,
      rev: null,
      metaChanges: ['board'],
      interactions: { changed: (baseBoard.interactions || []).length > 0, added: 0, removed: (baseBoard.interactions || []).length, modified: 0 },
      counts: {
        total: nodes.length,
        added: 0,
        removed: nodes.length,
        modified: 0,
        moved: 0,
        resized: 0,
        text: 0,
        style: 0,
        renamed: 0,
        props: 0,
        reparented: 0,
        reordered: 0,
      },
      nodes,
    };
  }

  const metaChanges = [];
  if ((baseBoard.title || '') !== (curBoard.title || '')) metaChanges.push('title');
  if ((baseBoard.page || '') !== (curBoard.page || '')) metaChanges.push('page');
  if (!same(baseBoard.size || {}, curBoard.size || {})) metaChanges.push('size');
  if (!same(baseBoard.root?.style || {}, curBoard.root?.style || {})) metaChanges.push('rootStyle');

  const baseWalk = walkNodes(baseBoard.root);
  const curWalk = walkNodes(curBoard.root);
  const entries = new Map();
  for (const [id, curEntry] of curWalk.map) {
    const baseEntry = baseWalk.map.get(id);
    if (!baseEntry) {
      entries.set(id, {
        id,
        name: nodeLabel(curEntry.node, id),
        type: curEntry.node.type,
        change: 'added',
        kinds: ['added'],
        rect: curEntry.rect,
        baseRect: null,
        details: {},
      });
    } else {
      const diff = diffNode(baseEntry, curEntry);
      if (diff.kinds.length > 0) {
        entries.set(id, {
          id,
          name: nodeLabel(curEntry.node, id),
          type: curEntry.node.type,
          change: 'modified',
          kinds: diff.kinds,
          rect: curEntry.rect,
          baseRect: baseEntry.rect,
          details: diff.details,
        });
      }
    }
  }
  for (const [id, baseEntry] of baseWalk.map) {
    if (curWalk.map.has(id)) continue;
    entries.set(id, {
      id,
      name: nodeLabel(baseEntry.node, id),
      type: baseEntry.node.type,
      change: 'removed',
      kinds: ['removed'],
      rect: baseEntry.rect,
      baseRect: baseEntry.rect,
      details: {},
    });
  }
  for (const [parentId, curOrder] of curWalk.orderByParent) {
    const baseOrder = baseWalk.orderByParent.get(parentId);
    if (!baseOrder || same(baseOrder, curOrder)) continue;
    for (const id of curOrder) {
      if (!baseOrder.includes(id) || !curWalk.map.has(id) || !baseWalk.map.has(id)) continue;
      const from = baseOrder.indexOf(id);
      const to = curOrder.indexOf(id);
      if (from === to) continue;
      const entry = entries.get(id) || {
        id,
        name: nodeLabel(curWalk.map.get(id).node, id),
        type: curWalk.map.get(id).node.type,
        change: 'modified',
        kinds: [],
        rect: curWalk.map.get(id).rect,
        baseRect: baseWalk.map.get(id).rect,
        details: {},
      };
      if (!entry.kinds.includes('reordered')) entry.kinds.push('reordered');
      entry.details.reordered = { from, to, parentId };
      entries.set(id, entry);
    }
  }

  const baseInteractions = new Set((baseBoard.interactions || []).map(canonical));
  const curInteractions = new Set((curBoard.interactions || []).map(canonical));
  const interactions = {
    changed: false,
    added: 0,
    removed: 0,
    modified: 0,
  };
  for (const key of curInteractions) if (!baseInteractions.has(key)) interactions.added += 1;
  for (const key of baseInteractions) if (!curInteractions.has(key)) interactions.removed += 1;
  interactions.changed = interactions.added > 0 || interactions.removed > 0;
  if (interactions.changed) metaChanges.push('interactions');

  const nodes = [...entries.values()];
  if (nodes.length === 0 && metaChanges.length === 0) return null;
  const counts = {
    total: nodes.length,
    added: nodes.filter((entry) => entry.change === 'added').length,
    removed: nodes.filter((entry) => entry.change === 'removed').length,
    modified: nodes.filter((entry) => entry.change === 'modified').length,
    moved: nodes.filter((entry) => entry.kinds.includes('moved')).length,
    resized: nodes.filter((entry) => entry.kinds.includes('resized')).length,
    text: nodes.filter((entry) => entry.kinds.includes('text')).length,
    style: nodes.filter((entry) => entry.kinds.includes('style')).length,
    renamed: nodes.filter((entry) => entry.kinds.includes('renamed')).length,
    props: nodes.filter((entry) => entry.kinds.includes('props')).length,
    reparented: nodes.filter((entry) => entry.kinds.includes('reparented')).length,
    reordered: nodes.filter((entry) => entry.kinds.includes('reordered')).length,
  };
  return {
    id: curBoard.id,
    kind: 'modified',
    title: curBoard.title || curBoard.id,
    page: curBoard.page || null,
    baseTitle: baseBoard.title || baseBoard.id,
    basePage: baseBoard.page || null,
    rev: curBoard.rev,
    metaChanges,
    interactions,
    counts,
    nodes,
  };
};

const summarizeDiff = (diff) => ({
  id: diff.id,
  title: diff.title,
  page: diff.page,
  kind: diff.kind,
  rev: diff.rev ?? null,
  metaChanges: diff.metaChanges,
  interactions: diff.interactions,
  counts: diff.counts,
});

const emptySummary = () => ({
  boards: 0,
  boardsAdded: 0,
  boardsRemoved: 0,
  nodes: 0,
  nodesAdded: 0,
  nodesRemoved: 0,
  nodesModified: 0,
});

const buildStatus = (projectInfo, meta, options = {}) => {
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const currentMap = new Map(loaded.boards.map((entry) => [entry.board.id, entry.board]));
  const baseMap = readBaseBoards(projectInfo);
  const ids = [];
  for (const entry of loaded.boards) ids.push(entry.board.id);
  for (const id of baseMap.keys()) if (!currentMap.has(id)) ids.push(id);

  const changed = [];
  for (const id of ids) {
    const diff = diffBoard(baseMap.get(id) || null, currentMap.get(id) || null);
    if (diff) changed.push(summarizeDiff(diff));
  }
  const summary = emptySummary();
  summary.boards = changed.length;
  for (const board of changed) {
    if (board.kind === 'added') summary.boardsAdded += 1;
    if (board.kind === 'removed') summary.boardsRemoved += 1;
    summary.nodes += board.counts.total;
    summary.nodesAdded += board.counts.added;
    summary.nodesRemoved += board.counts.removed;
    summary.nodesModified += board.counts.modified;
  }
  const boardRevs = {};
  for (const entry of loaded.boards) boardRevs[entry.board.id] = entry.board.rev;
  const status = {
    active: true,
    id: meta.id,
    title: meta.title,
    note: meta.note,
    startedAt: meta.startedAt,
    updatedAt: meta.updatedAt,
    focus: meta.focus,
    summary,
    boards: changed,
    boardRevs,
    baseBoards: baseMap.size,
  };
  if (options.withDiffs) {
    status.diffs = {};
    for (const board of changed) {
      status.diffs[board.id] = diffBoard(baseMap.get(board.id) || null, currentMap.get(board.id) || null);
    }
  }
  return status;
};

const startWork = (projectInfo, options = {}) => {
  const existing = readMeta(projectInfo);
  if (existing && !options.force) {
    throw new BoardLabError(
      'WORK_ACTIVE',
      `Ya hay una sesión en desarrollo activa (${existing.id}). Usa --force para reiniciarla.`
    );
  }
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  clearWorkFiles(projectInfo);
  ensureDir(projectInfo.stateDir);
  const snapshotted = snapshotBase(projectInfo, loaded);
  const meta = {
    schema: META_SCHEMA,
    active: true,
    id: `work-${Date.now()}`,
    title: options.title || 'Cambios en desarrollo',
    note: options.note || '',
    startedAt: nowIso(),
    updatedAt: nowIso(),
    focus: [],
  };
  writeMeta(projectInfo, meta);
  return { ...buildStatus(projectInfo, meta), snapshotted };
};

const stopWork = (projectInfo) => {
  const meta = readMeta(projectInfo);
  clearWorkFiles(projectInfo);
  return { stopped: Boolean(meta), id: meta?.id || null };
};

const focusWork = (projectInfo, options = {}) => {
  const meta = requireMeta(projectInfo);
  if (options.clear) {
    meta.focus = [];
    const saved = writeMeta(projectInfo, meta);
    return buildStatus(projectInfo, saved);
  }
  const boardId = options.boardId;
  if (!boardId) throw new BoardLabError('USAGE', 'Falta el id del tablero para enfocar.');
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const current = loaded.boards.find((entry) => entry.board.id === boardId)?.board || null;
  const baseMap = readBaseBoards(projectInfo);
  const base = baseMap.get(boardId) || null;
  if (!current && !base) {
    throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${boardId}.`);
  }
  const nodeId = options.nodeId || null;
  if (nodeId) {
    const hasNode = (board) => {
      if (!board) return false;
      const { map } = walkNodes(board.root);
      return map.has(nodeId);
    };
    if (!hasNode(current) && !hasNode(base)) {
      throw new BoardLabError('NODE_NOT_FOUND', `No existe el nodo ${nodeId} en ${boardId}.`);
    }
  }
  const entry = {
    boardId,
    nodeId,
    note: options.note || '',
    updatedAt: nowIso(),
  };
  meta.focus = (meta.focus || []).filter((item) => !(item.boardId === entry.boardId && (item.nodeId || null) === entry.nodeId));
  meta.focus.push(entry);
  const saved = writeMeta(projectInfo, meta);
  return buildStatus(projectInfo, saved);
};

const workStatus = (projectInfo) => {
  const meta = readMeta(projectInfo);
  if (!meta) {
    return { active: false, summary: emptySummary(), boards: [], focus: [], boardRevs: {}, baseBoards: 0 };
  }
  return buildStatus(projectInfo, meta);
};

const workDiff = (projectInfo, boardId = null) => {
  const meta = readMeta(projectInfo);
  if (!meta) {
    return { active: false, board: boardId, diff: null, focus: [] };
  }
  const baseMap = readBaseBoards(projectInfo);
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const currentMap = new Map(loaded.boards.map((entry) => [entry.board.id, entry.board]));
  if (boardId) {
    if (!currentMap.has(boardId) && !baseMap.has(boardId)) {
      throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${boardId}.`);
    }
    return {
      active: true,
      board: boardId,
      diff: diffBoard(baseMap.get(boardId) || null, currentMap.get(boardId) || null),
      focus: (meta.focus || []).filter((item) => item.boardId === boardId),
    };
  }
  const diffs = [];
  const ids = [...currentMap.keys()];
  for (const id of baseMap.keys()) if (!currentMap.has(id)) ids.push(id);
  for (const id of ids) {
    const diff = diffBoard(baseMap.get(id) || null, currentMap.get(id) || null);
    if (diff) diffs.push(diff);
  }
  return { active: true, diffs, focus: meta.focus || [] };
};

const baseBoard = (projectInfo, boardId) => {
  const meta = readMeta(projectInfo);
  if (!meta) return { active: false, board: null };
  const file = baseFile(projectInfo, boardId);
  return { active: true, board: readJson(file, null) };
};

module.exports = {
  WORK_FILE,
  workFile,
  baseDir,
  readMeta,
  startWork,
  stopWork,
  focusWork,
  workStatus,
  workDiff,
  baseBoard,
  diffBoard,
  // exported for tests
  walkNodes,
};
