'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { BoardLabError, writeJsonAtomic } = require('./util');
const workspaceModule = require('./workspace');
const { validateBoard, flattenTokens } = require('./schema');
const {
  readPages,
  loadPageObjects,
  findRoot,
  topFrames,
} = require('./penpot');

const ACTION_MAP = {
  navigate: 'navigate',
  'open-overlay': 'open-overlay',
  'close-overlay': 'close-overlay',
  back: 'back',
};

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const nodeIndex = (board) => {
  const byId = new Map();
  const byName = new Map();
  const byText = new Map();
  const byRect = new Map();
  const walk = (node, offset) => {
    if (!node) return;
    const abs = {
      x: round(offset.x + (node.x || 0)),
      y: round(offset.y + (node.y || 0)),
      w: round(node.w || 0),
      h: round(node.h || 0),
    };
    const record = { node, abs };
    if (node.id) byId.set(node.id, record);
    if (node.name && !byName.has(node.name)) byName.set(node.name, record);
    if (node.type === 'text' && node.text && !byText.has(node.text)) {
      byText.set(node.text, record);
    }
    const rectKey = `${node.type}|${abs.x}|${abs.y}|${abs.w}|${abs.h}`;
    if (!byRect.has(rectKey)) byRect.set(rectKey, record);
    for (const child of node.children || []) walk(child, abs);
  };
  walk(board.root, { x: 0, y: 0 });
  return { byId, byName, byText, byRect };
};

const findCurrentNode = (index, sourceObject, sourceAbs) => {
  const direct = index.byId.get(sourceObject.__targetId);
  if (direct) return direct;
  const name = String(sourceObject.name || '');
  if (name) {
    const byName = index.byName.get(name);
    if (byName) return byName;
    if (name.startsWith('icon.')) {
      const stripped = name.slice(5);
      const byIconName = index.byName.get(stripped);
      if (byIconName) return byIconName;
    }
  }
  if (sourceObject.__sourceText) {
    const byText = index.byText.get(sourceObject.__sourceText);
    if (byText) return byText;
  }
  if (sourceAbs) {
    const type = sourceObject.type === 'text' ? 'text' : sourceObject.type === 'circle' ? 'rect' : sourceObject.type;
    for (const candidateType of [type, 'icon', 'frame', 'rect', 'text']) {
      const key = `${candidateType}|${round(sourceAbs.x)}|${round(sourceAbs.y)}|${round(sourceAbs.w)}|${round(sourceAbs.h)}`;
      const found = index.byRect.get(key);
      if (found) return found;
    }
  }
  return null;
};

const extractText = (content) => {
  let text = '';
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.children)) {
      for (const child of node.children) visit(child);
    }
    if (typeof node.text === 'string') text += node.text;
  };
  visit(content);
  return text;
};

const importRelations = (projectInfo, penpotFile, options = {}) => {
  const sourceFile = path.resolve(penpotFile);
  if (!fs.existsSync(sourceFile)) {
    throw new BoardLabError('FILE_NOT_FOUND', `No existe el archivo ${sourceFile}.`);
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'boardlab-relations-'));
  try {
    execFileSync('unzip', ['-q', sourceFile, '-d', temp], { stdio: 'pipe' });
    const { pages } = readPages(temp);
    const pageName = options.page || 'Bright';
    const page = pages.find((entry) => entry.name.toLowerCase() === String(pageName).toLowerCase());
    if (!page) {
      throw new BoardLabError('PENPOT_PAGE_NOT_FOUND', `No existe la página ${pageName}.`);
    }
    const objects = loadPageObjects(page);
    const root = findRoot(objects);
    const frames = topFrames(objects, root);
    const frameToBoardId = new Map();
    const frameById = new Map(frames.map((frame) => [frame.id, frame]));

    const loaded = workspaceModule.loadWorkspace(projectInfo);
    const boardByTitle = new Map();
    for (const entry of loaded.boards) {
      boardByTitle.set(entry.board.title || entry.board.id, entry);
    }
    for (const frame of frames) {
      const entry = boardByTitle.get(frame.name);
      if (entry) frameToBoardId.set(frame.id, entry.board.id);
    }

    const stats = {
      page: page.name,
      frames: frames.length,
      boards: 0,
      interactions: 0,
      skipped: 0,
      skippedNodes: [],
      skippedTargets: [],
    };
    const tokenNames = flattenTokens(loaded.themes[loaded.workspace.defaultTheme]);
    const pendingWrites = [];

    for (const frame of frames) {
      const entry = boardByTitle.get(frame.name);
      if (!entry) continue;
      const board = entry.board;
      const index = nodeIndex(board);
      const frameX = frame.x || 0;
      const frameY = frame.y || 0;
      const imported = [];
      const seen = new Set();

      for (let idx = 0; idx < (frame.shapes || []).length; idx += 1) {
        const sourceId = frame.shapes[idx];
        const source = objects.get(sourceId);
        if (!source) continue;
        const interactions = Array.isArray(source.interactions) ? source.interactions : [];
        if (interactions.length === 0) continue;
        source.__targetId = `n${idx + 1}`;
        source.__sourceText = source.type === 'text' ? extractText(source.content) : null;
        const sourceAbs = {
          x: round((source.x || 0) - frameX),
          y: round((source.y || 0) - frameY),
          w: round(source.width || 0),
          h: round(source.height || 0),
        };
        const current = findCurrentNode(index, source, sourceAbs);
        if (!current) {
          stats.skipped += interactions.length;
          stats.skippedNodes.push({ board: board.id, source: source.name || sourceId });
          continue;
        }
        for (const raw of interactions) {
          const action = ACTION_MAP[raw.actionType];
          if (!action) {
            stats.skipped += 1;
            continue;
          }
          let to = null;
          if (action === 'navigate' || action === 'open-overlay') {
            const destinationFrame = frameById.get(raw.destination);
            const targetBoardId = destinationFrame ? frameToBoardId.get(destinationFrame.id) : null;
            if (!targetBoardId) {
              stats.skipped += 1;
              stats.skippedTargets.push({
                board: board.id,
                source: source.name || sourceId,
                destination: raw.destination,
                destinationName: destinationFrame?.name || null,
              });
              continue;
            }
            to = targetBoardId;
          }
          const interaction = {
            from: current.node.id,
            trigger: 'click',
            action,
          };
          if (to) interaction.to = to;
          const key = `${interaction.from}|${interaction.action}|${interaction.to || ''}`;
          if (seen.has(key)) continue;
          seen.add(key);
          imported.push(interaction);
        }
      }
      if (imported.length > 0) {
        const before = JSON.stringify(board.interactions || []);
        board.interactions = imported;
        if (JSON.stringify(imported) !== before) {
          board.rev = (board.rev || 1) + 1;
          stats.boards += 1;
          stats.interactions += imported.length;
          pendingWrites.push({ board, file: entry.file, index });
        }
      }
    }

    // Validación completa antes de escribir.
    for (const pending of pendingWrites) {
      validateBoard(pending.board, pending.board.page, tokenNames, loaded.components);
      const boardIds = new Set(loaded.boards.map((item) => item.board.id));
      for (const interaction of pending.board.interactions || []) {
        if (
          (interaction.action === 'navigate' || interaction.action === 'open-overlay') &&
          !boardIds.has(interaction.to)
        ) {
          throw new BoardLabError(
            'VALIDATION_ERROR',
            `Interacción con destino inexistente en ${pending.board.id}: ${interaction.to}`
          );
        }
      }
    }

    if (!options.dryRun) {
      for (const pending of pendingWrites) {
        writeJsonAtomic(pending.file, pending.board);
      }
    }
    return { ...stats, dryRun: Boolean(options.dryRun) };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

module.exports = {
  importRelations,
  ACTION_MAP,
  nodeIndex,
  findCurrentNode,
};
