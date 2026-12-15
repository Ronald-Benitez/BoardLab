'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { BoardLabError, ensureDir, readJson, writeJsonAtomic } = require('./util');
const projectModule = require('./project');
const workspaceModule = require('./workspace');
const { validateBoard, flattenTokens } = require('./schema');
const { migrateBoardData } = require('./migrate');

const cleanHex = (value) => String(value || '').trim().toLowerCase();

const colorKey = (hex) => `c-${cleanHex(hex).replace(/^#/, '')}`;

const fontKey = (run = {}) => {
  const family = projectModule.slugify(run.fontFamily || 'roboto');
  const size = String(run.fontSize || '16').replace(/[^0-9.]/g, '') || '16';
  const weight = String(run.fontWeight || '400').replace(/[^0-9]/g, '') || '400';
  return `f-${family}-${size}-${weight}`;
};

const fontToken = (run = {}) => ({
  family: run.fontFamily || 'Roboto',
  size: Number(run.fontSize || 16) || 16,
  weight: Number(run.fontWeight || 400) || 400,
});

const extractText = (content) => {
  let text = '';
  let firstRun = null;
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.children)) {
      if (node.type === 'paragraph' && text.length > 0 && !text.endsWith('\n')) {
        text += '\n';
      }
      for (const child of node.children) visit(child);
    }
    if (typeof node.text === 'string') {
      text += node.text;
      if (!firstRun) {
        firstRun = {
          fontFamily: node.fontFamily,
          fontSize: node.fontSize,
          fontWeight: node.fontWeight,
          textAlign: node.textAlign,
          fills: node.fills,
        };
      }
    }
  };
  visit(content);
  return { text, run: firstRun };
};

const firstFill = (fills) =>
  Array.isArray(fills) ? fills.find((fill) => fill && fill.fillColor) || null : null;

const firstStroke = (strokes) =>
  Array.isArray(strokes) ? strokes.find((stroke) => stroke && stroke.strokeColor) || null : null;

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const readPages = (rootDir) => {
  const filesDir = path.join(rootDir, 'files');
  const fileIds = fs
    .readdirSync(filesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  if (fileIds.length === 0) throw new BoardLabError('PENPOT_INVALID', 'El .penpot no contiene archivos.');
  const fileId = fileIds[0];
  const project = JSON.parse(fs.readFileSync(path.join(filesDir, `${fileId}.json`), 'utf8'));
  const pagesDir = path.join(filesDir, fileId, 'pages');
  const pageMetas = fs
    .readdirSync(pagesDir)
    .filter((entry) => entry.endsWith('.json'))
    .map((entry) => {
      const meta = JSON.parse(fs.readFileSync(path.join(pagesDir, entry), 'utf8'));
      return {
        id: meta.id,
        name: meta.name,
        file: path.join(pagesDir, entry),
        dir: path.join(pagesDir, meta.id),
      };
    });
  return { fileId, project, pages: pageMetas, pagesDir };
};

const loadPageObjects = (page) => {
  const objects = new Map();
  for (const entry of fs.readdirSync(page.dir)) {
    if (!entry.endsWith('.json')) continue;
    const object = JSON.parse(fs.readFileSync(path.join(page.dir, entry), 'utf8'));
    if (object && object.id) objects.set(object.id, object);
  }
  return objects;
};

const findRoot = (objects) => {
  for (const object of objects.values()) {
    if (object.type === 'frame' && String(object.id).startsWith('00000000')) return object;
  }
  for (const object of objects.values()) {
    if (object.type === 'frame' && (!object.parentId || object.parentId === object.id)) return object;
  }
  throw new BoardLabError('PENPOT_INVALID', 'No se encontró el frame raíz de la página.');
};

const topFrames = (objects, root) => {
  const frames = [];
  for (const id of root.shapes || []) {
    const object = objects.get(id);
    if (object && object.type === 'frame') frames.push(object);
  }
  return frames;
};

const nodeColors = (object) => {
  const colors = { fill: null, stroke: null, text: null };
  const fill = firstFill(object.fills);
  if (fill) colors.fill = cleanHex(fill.fillColor);
  const stroke = firstStroke(object.strokes);
  if (stroke) colors.stroke = cleanHex(stroke.strokeColor);
  if (object.type === 'text') {
    const { run } = extractText(object.content);
    const runFill = run ? firstFill(run.fills) : null;
    if (runFill) colors.text = cleanHex(runFill.fillColor);
  }
  return colors;
};

const collectColorPairs = (sourceObjects, pairObjects, sourceFrame, pairFrame, pairCounts) => {
  const visit = (source, pair) => {
    if (!source || !pair) return;
    const sourceColors = nodeColors(source);
    const pairColors = nodeColors(pair);
    for (const role of ['fill', 'stroke', 'text']) {
      const from = sourceColors[role];
      const to = pairColors[role];
      if (!from || !to) continue;
      if (!pairCounts.has(from)) pairCounts.set(from, new Map());
      const counts = pairCounts.get(from);
      counts.set(to, (counts.get(to) || 0) + 1);
    }
    const sourceChildren = (source.shapes || []).map((id) => sourceObjects.get(id)).filter(Boolean);
    const pairChildren = (pair.shapes || []).map((id) => pairObjects.get(id)).filter(Boolean);
    const length = Math.min(sourceChildren.length, pairChildren.length);
    for (let index = 0; index < length; index += 1) {
      visit(sourceChildren[index], pairChildren[index]);
    }
  };
  visit(sourceFrame, pairFrame);
};

const resolvePairs = (pairCounts) => {
  const resolved = new Map();
  for (const [sourceHex, counts] of pairCounts.entries()) {
    let best = sourceHex;
    let bestCount = 0;
    for (const [hex, count] of counts.entries()) {
      if (count > bestCount) {
        best = hex;
        bestCount = count;
      }
    }
    resolved.set(sourceHex, best);
  }
  return resolved;
};

const convertTree = (objects, frame, options) => {
  const usedColors = options.usedColors;
  const usedFonts = options.usedFonts;
  const tokenForColor = (hex) => {
    const clean = cleanHex(hex);
    usedColors.add(clean);
    return colorKey(clean);
  };
  const styleFor = (object) => {
    const style = {};
    const fill = firstFill(object.fills);
    if (fill && fill.fillColor) style.fill = tokenForColor(fill.fillColor);
    const stroke = firstStroke(object.strokes);
    if (stroke && stroke.strokeColor) style.stroke = tokenForColor(stroke.strokeColor);
    if (stroke && Number.isFinite(Number(stroke.strokeWidth))) {
      style.strokeWidth = Number(stroke.strokeWidth);
    }
    if (object.type === 'rect' && object.r1) style.radius = round(object.r1);
    if (fill && Number.isFinite(Number(fill.fillOpacity)) && Number(fill.fillOpacity) < 1) {
      style.fillOpacity = Number(fill.fillOpacity);
    }
    return style;
  };
  let counter = 0;
  const convert = (object, parentAbs) => {
    if (!object) return null;
    counter += 1;
    const x = round((object.x || 0) - parentAbs.x);
    const y = round((object.y || 0) - parentAbs.y);
    const w = round(object.width);
    const h = round(object.height);
    const base = {
      id: `n${counter}`,
      name: object.name || `n${counter}`,
      x,
      y,
      w: Math.max(1, w || 1),
      h: Math.max(1, h || 1),
    };
    if (object.type === 'text') {
      const { text, run } = extractText(object.content);
      const style = { ...styleFor(object) };
      if (run) {
        const runFill = firstFill(run.fills);
        if (runFill && runFill.fillColor) style.color = tokenForColor(runFill.fillColor);
        const key = fontKey(run);
        usedFonts.set(key, fontToken(run));
        style.font = key;
        if (run.textAlign) {
          const alignment = String(run.textAlign);
          style.align =
            alignment === 'center'
              ? 'center'
              : alignment === 'right' || alignment === 'end'
                ? 'right'
                : 'left';
        }
      }
      return { ...base, type: 'text', text, style };
    }
    if (object.type === 'circle') {
      return {
        ...base,
        type: 'rect',
        style: { ...styleFor(object), radius: round(Math.min(w, h) / 2) },
      };
    }
    if (object.type === 'frame') {
      const children = (object.shapes || [])
        .map((id) => objects.get(id))
        .filter(Boolean)
        .map((child) => convert(child, { x: object.x || 0, y: object.y || 0 }))
        .filter(Boolean);
      return {
        ...base,
        type: 'frame',
        style: styleFor(object),
        children,
      };
    }
    return { ...base, type: 'rect', style: styleFor(object) };
  };

  const children = (frame.shapes || [])
    .map((id) => objects.get(id))
    .filter(Boolean)
    .map((child) => convert(child, { x: frame.x || 0, y: frame.y || 0 }))
    .filter(Boolean);
  const rootStyle = styleFor(frame);
  const root = {
    id: 'root',
    name: frame.name || 'root',
    type: 'frame',
    x: 0,
    y: 0,
    w: Math.max(1, round(frame.width)),
    h: Math.max(1, round(frame.height)),
    style: rootStyle,
    children,
  };
  return { root, nodeCount: counter };
};

const ensureTheme = (workspace, themes, themeId) => {
  if (!workspace.themes[themeId]) {
    workspace.themes[themeId] = `themes/${themeId}.json`;
  }
  if (!themes[themeId]) {
    themes[themeId] = { color: {}, font: {} };
  }
  if (!themes[themeId].color || typeof themes[themeId].color !== 'object') {
    themes[themeId].color = {};
  }
  if (!themes[themeId].font || typeof themes[themeId].font !== 'object') {
    themes[themeId].font = {};
  }
  return themes[themeId];
};

const importPenpot = (projectInfo, penpotFile, options = {}) => {
  const sourceFile = path.resolve(penpotFile);
  if (!fs.existsSync(sourceFile)) {
    throw new BoardLabError('FILE_NOT_FOUND', `No existe el archivo ${sourceFile}.`);
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'boardlab-penpot-'));
  try {
    execFileSync('unzip', ['-q', sourceFile, '-d', temp], { stdio: 'pipe' });
    const { pages } = readPages(temp);
    if (pages.length === 0) {
      throw new BoardLabError('PENPOT_INVALID', 'El snapshot no tiene páginas.');
    }
    const pickPage = (name, fallbackIndex) => {
      if (name) {
        const found = pages.find((page) => page.name.toLowerCase() === String(name).toLowerCase());
        if (found) return found;
        throw new BoardLabError('PENPOT_PAGE_NOT_FOUND', `No existe la página ${name}.`);
      }
      return pages[fallbackIndex] || pages[0];
    };
    const sourcePage = pickPage(options.page || 'Bright', 0);
    const pairPage = pages.find(
      (page) => page.name.toLowerCase() === String(options.pairPage || 'Dark').toLowerCase()
    );

    const sourceObjects = loadPageObjects(sourcePage);
    const sourceRoot = findRoot(sourceObjects);
    let frames = topFrames(sourceObjects, sourceRoot);
    if (options.only) {
      const needles = String(options.only)
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean);
      frames = frames.filter((frame) =>
        needles.some((needle) => String(frame.name || '').toLowerCase().includes(needle))
      );
    }
    if (options.limit) frames = frames.slice(0, Number(options.limit));
    if (frames.length === 0) {
      throw new BoardLabError('PENPOT_EMPTY', 'No hay tableros que coincidan con el filtro.');
    }

    const pairObjects = pairPage ? loadPageObjects(pairPage) : null;
    const pairRoot = pairObjects ? findRoot(pairObjects) : null;
    const pairFrames = pairObjects
      ? new Map(topFrames(pairObjects, pairRoot).map((frame) => [frame.name, frame]))
      : new Map();
    const pairCounts = new Map();
    if (pairObjects) {
      for (const frame of frames) {
        const pairFrame = pairFrames.get(frame.name);
        if (pairFrame) collectColorPairs(sourceObjects, pairObjects, frame, pairFrame, pairCounts);
      }
    }
    const darkMap = resolvePairs(pairCounts);

    const workspacePath = workspaceModule.workspaceFile(projectInfo);
    const workspace = readJson(workspacePath, null);
    if (!workspace) throw new BoardLabError('WORKSPACE_NOT_FOUND', 'No hay workspace.json.');
    const themeId = options.theme || (workspace.themes.light ? 'light' : Object.keys(workspace.themes)[0] || 'light');
    const pairThemeId =
      options.pairTheme ||
      (workspace.themes.dark ? 'dark' : Object.keys(workspace.themes).find((id) => id !== themeId) || 'dark');
    const themeFiles = {
      [themeId]: path.resolve(projectInfo.workspace, workspace.themes[themeId] || `themes/${themeId}.json`),
      [pairThemeId]: path.resolve(projectInfo.workspace, workspace.themes[pairThemeId] || `themes/${pairThemeId}.json`),
    };
    const themes = {
      [themeId]: readJson(themeFiles[themeId], { color: {}, font: {} }),
      [pairThemeId]: readJson(themeFiles[pairThemeId], { color: {}, font: {} }),
    };
    ensureTheme(workspace, themes, themeId);
    ensureTheme(workspace, themes, pairThemeId);

    const usedColors = new Set();
    const usedFonts = new Map();
    const usedIds = new Set(
      workspaceModule
        .loadWorkspace(projectInfo)
        .boards.map((entry) => entry.board.id)
    );
    const page = workspace.pages[0];
    const pageDir = path.resolve(projectInfo.workspace, page.boards);

    const boards = [];
    const skipped = [];
    let nodeCount = 0;
    for (const frame of frames) {
      const baseId = projectModule.slugify(frame.name || 'tablero');
      let boardId = baseId;
      let suffix = 2;
      while (usedIds.has(boardId)) boardId = `${baseId}-${suffix++}`;
      const file = path.join(pageDir, `${boardId}.board.json`);
      if (fs.existsSync(file) && !options.force) {
        skipped.push(frame.name);
        continue;
      }
      const { root, nodeCount: count } = convertTree(sourceObjects, frame, { usedColors, usedFonts });
      nodeCount += count;
      const board = {
        schema: 2,
        id: boardId,
        title: frame.name || boardId,
        page: page.id,
        size: { w: Math.max(1, round(frame.width)), h: Math.max(1, round(frame.height)) },
        root,
        interactions: [],
        rev: 1,
      };
      migrateBoardData(board);
      usedIds.add(boardId);
      boards.push({ board, file, frame });
    }

    for (const hex of usedColors) {
      const key = colorKey(hex);
      themes[themeId].color[key] = hex;
      themes[pairThemeId].color[key] = darkMap.get(hex) || hex;
    }
    for (const [key, token] of usedFonts.entries()) {
      themes[themeId].font[key] = token;
      themes[pairThemeId].font[key] = token;
    }

    if (options.dryRun) {
      return {
        page: sourcePage.name,
        pairPage: pairPage?.name || null,
        dryRun: true,
        boards: boards.length,
        skipped: skipped.length,
        nodes: nodeCount,
        colors: usedColors.size,
        fonts: usedFonts.size,
      };
    }

    writeJsonAtomic(workspacePath, workspace, { backup: true });
    for (const id of [themeId, pairThemeId]) {
      writeJsonAtomic(path.resolve(projectInfo.workspace, workspace.themes[id]), themes[id], {
        backup: true,
      });
    }

    const tokenNames = flattenTokens(themes[themeId]);
    ensureDir(pageDir);
    for (const entry of boards) {
      validateBoard(entry.board, page.id, tokenNames);
      writeJsonAtomic(entry.file, entry.board);
    }

    return {
      page: sourcePage.name,
      pairPage: pairPage?.name || null,
      dryRun: false,
      boards: boards.length,
      skipped: skipped.length,
      nodes: nodeCount,
      colors: usedColors.size,
      fonts: usedFonts.size,
      created: boards.map((entry) => entry.board.id),
    };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

module.exports = {
  importPenpot,
  extractText,
  colorKey,
  fontKey,
  readPages,
  loadPageObjects,
  findRoot,
  topFrames,
};
