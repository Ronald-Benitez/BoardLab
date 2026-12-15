'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { BoardLabError, ensureDir } = require('./util');
const workspaceModule = require('./workspace');
const { resolveComponentNode } = require('./components');

const iconGlyphs = require('../editor/material-icons.json');
const ICON_FONT_CSS = `@font-face { font-family: 'MaterialIcons'; src: url(data:font/ttf;base64,${fs
  .readFileSync(path.join(__dirname, '..', 'editor', 'fonts', 'MaterialIcons.ttf'))
  .toString('base64')}) format('truetype'); font-display: block; }`;

const glyphFor = (name) => {
  const value = String(name || '');
  return (
    iconGlyphs[value] ??
    iconGlyphs[value.replace(/_/g, '-')] ??
    iconGlyphs[value.replace(/-/g, '_')]
  );
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const flattenTokens = (tokens, prefix = '', out = {}) => {
  if (!tokens || typeof tokens !== 'object') return out;
  for (const [key, value] of Object.entries(tokens)) {
    const name = prefix ? `${prefix}-${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenTokens(value, name, out);
    } else {
      out[name] = value;
    }
  }
  return out;
};

const cssValue = (key, value) => {
  if (typeof value !== 'number') return String(value);
  return /weight|opacity/.test(key) ? String(value) : `${value}px`;
};

const themeCss = (themes) =>
  Object.entries(themes)
    .map(([id, tokens]) => {
      const flat = flattenTokens(tokens);
      const vars = Object.entries(flat)
        .map(([key, value]) => `  --${key}: ${cssValue(key, value)};`)
        .join('\n');
      return `:root[data-theme="${id}"], [data-theme="${id}"] {\n${vars}\n}`;
    })
    .join('\n\n');

const styleCss = (style) => {
  if (!style || typeof style !== 'object') return '';
  const rules = [];
  if (style.fill) {
    if (style.fillOpacity !== undefined && Number(style.fillOpacity) < 1) {
      const pct = Math.max(0, Math.round(Number(style.fillOpacity) * 100));
      rules.push(`background: color-mix(in srgb, var(--color-${style.fill}) ${pct}%, transparent)`);
    } else {
      rules.push(`background: var(--color-${style.fill})`);
    }
  }
  if (style.stroke) rules.push(`border: 1px solid var(--color-${style.stroke})`);
  if (style.color) rules.push(`color: var(--color-${style.color})`);
  if (style.radius !== undefined) rules.push(`border-radius: ${style.radius}px`);
  if (style.padding !== undefined) rules.push(`padding: ${style.padding}px`);
  if (style.opacity !== undefined) rules.push(`opacity: ${style.opacity}`);
  if (style.font) {
    rules.push(`font-family: var(--font-${style.font}-family, sans-serif)`);
    rules.push(`font-size: var(--font-${style.font}-size, 16px)`);
    rules.push(`font-weight: var(--font-${style.font}-weight, 400)`);
  }
  if (style.align) rules.push(`text-align: ${style.align}`);
  return rules.join('; ');
};

const interactionAttributes = (node, interactionsByFrom) => {
  const interaction = interactionsByFrom.get(node.id);
  if (!interaction) return '';
  return ` data-interaction="${escapeHtml(interaction.action)}" data-to="${escapeHtml(
    interaction.to || ''
  )}" tabindex="0" role="button"`;
};

const renderNode = (node, interactionsByFrom = new Map(), components = {}, assets = new Map()) => {
  const isComponent = node.type === 'component';
  const effective = isComponent ? { ...resolveComponentNode(node, components), type: 'frame' } : node;
  const style = [
    'position:absolute',
    `left:${effective.x ?? 0}px`,
    `top:${effective.y ?? 0}px`,
    effective.w !== undefined ? `width:${effective.w}px` : '',
    effective.h !== undefined ? `height:${effective.h}px` : '',
    styleCss(effective.style),
  ]
    .filter(Boolean)
    .join('; ');
  const componentAttr = isComponent
    ? ` data-component="${escapeHtml(node.component)}"`
    : '';
  const attrs = `${interactionAttributes(node, interactionsByFrom)}${componentAttr}`;

  const type = effective.type;
  if (type === 'text') {
    return `<div data-node="${escapeHtml(node.id)}" class="node text" style="${style}"${attrs}>${escapeHtml(
      effective.text || ''
    )}</div>`;
  }
  if (type === 'image') {
    const rawSrc = effective.src || node.src || '';
    const src = assets.get(rawSrc) || rawSrc;
    return `<img data-node="${escapeHtml(node.id)}" class="node image" style="${style}"${attrs} src="${escapeHtml(
      src
    )}" alt="${escapeHtml(effective.alt || '')}" />`;
  }
  if (type === 'icon') {
    const code = glyphFor(effective.name);
    const content = code ? String.fromCodePoint(code) : effective.name || '';
    const size = Math.min(effective.w || 24, effective.h || 24);
    return `<div data-node="${escapeHtml(node.id)}" class="node icon" style="${style};display:flex;align-items:center;justify-content:center;font-family:'MaterialIcons',sans-serif;font-size:${size}px;line-height:1;overflow:visible"${attrs}>${escapeHtml(
      content
    )}</div>`;
  }
  if (type === 'frame' || type === 'component') {
    const children = (effective.children || [])
      .map((child) => renderNode(child, interactionsByFrom, components, assets))
      .join('\n');
    return `<div data-node="${escapeHtml(node.id)}" class="node ${type}" style="${style}"${attrs}>${children}</div>`;
  }
  return `<div data-node="${escapeHtml(node.id)}" class="node ${escapeHtml(type)}" style="${style}"${attrs}></div>`;
};

const interactionsMap = (board) => {
  const map = new Map();
  for (const interaction of board.interactions || []) {
    if (interaction && interaction.from) map.set(interaction.from, interaction);
  }
  return map;
};

const validateInteractions = (boards) => {
  const ids = new Set(boards.map((entry) => entry.board.id));
  for (const entry of boards) {
    for (const interaction of entry.board.interactions || []) {
      if (
        (interaction.action === 'navigate' || interaction.action === 'open-overlay') &&
        !ids.has(interaction.to)
      ) {
        throw new BoardLabError(
          'VALIDATION_ERROR',
          `El tablero ${entry.board.id} apunta a un destino inexistente: ${interaction.to}`,
          { detail: `interactions.${interaction.from}` }
        );
      }
    }
  }
};

const runtimeScript = (startId, defaultTheme) => `<script>
(function () {
  var boards = Array.prototype.slice.call(document.querySelectorAll('[data-board-page]'));
  var pages = document.getElementById('bl-pages');
  var overlay = document.getElementById('bl-overlay');
  var overlayStage = document.getElementById('bl-overlay-stage');
  var themeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-theme-button]'));
  var themeIds = themeButtons.map(function (button) { return button.dataset.themeButton; });
  var start = ${JSON.stringify(startId)};
  var defaultTheme = ${JSON.stringify(defaultTheme)};
  var current = start;
  var currentTheme = defaultTheme;
  var overlayBoard = null;
  var overlayTrigger = null;
  var navStack = [start];

  function parseHash() {
    var match = location.hash.match(/^#\\/([^/]+)\\/(.+)$/);
    if (match) return { theme: decodeURIComponent(match[1]), board: decodeURIComponent(match[2]) };
    return null;
  }

  function hashFor(themeName, boardId) {
    return '#/' + encodeURIComponent(themeName) + '/' + encodeURIComponent(boardId);
  }

  function boardPage(id) {
    return boards.find(function (page) { return page.dataset.boardId === id; });
  }

  function setTheme(nextTheme) {
    currentTheme = themeIds.indexOf(nextTheme) >= 0 ? nextTheme : defaultTheme;
    document.documentElement.dataset.theme = currentTheme;
    themeButtons.forEach(function (button) {
      button.disabled = button.dataset.themeButton === currentTheme;
    });
  }

  function writeHistory(mode, boardId) {
    var hash = hashFor(currentTheme, boardId);
    try {
      if (mode === 'push') {
        if (navStack[navStack.length - 1] !== boardId) navStack.push(boardId);
        history.pushState({ board: boardId, stack: navStack.slice() }, '', hash);
      } else {
        history.replaceState({ board: boardId, stack: navStack.slice() }, '', hash);
      }
    } catch (error) {
      location.hash = hash;
    }
  }

  function showBoard(id, mode) {
    var target = boardPage(id);
    if (!target) return false;
    current = id;
    boards.forEach(function (page) { page.hidden = page !== target; });
    closeOverlay(false);
    if (mode === 'push') {
      writeHistory('push', id);
    } else if (mode === 'sync') {
      writeHistory('replace', id);
    } else {
      if (navStack[navStack.length - 1] === id) navStack[navStack.length - 1] = id;
      else navStack = [id];
      writeHistory('replace', id);
    }
    return true;
  }

  function openOverlay(id) {
    var target = boardPage(id);
    var source = target && target.querySelector('.stage');
    if (!source) return;
    overlayTrigger = document.activeElement && document.activeElement.closest
      ? document.activeElement.closest('[data-interaction]')
      : null;
    overlayBoard = id;
    overlayStage.innerHTML = '';
    overlayStage.appendChild(source.cloneNode(true));
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
    if (pages) pages.setAttribute('aria-hidden', 'true');
    var first = overlayStage.querySelector('[data-interaction], button, a[href], [tabindex]:not([tabindex="-1"])');
    if (first && first.focus) first.focus();
    else if (overlayStage.focus) overlayStage.focus();
  }

  function closeOverlay(restoreFocus) {
    if (!overlayBoard && overlay.hidden) return;
    overlayBoard = null;
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
    overlayStage.innerHTML = '';
    if (pages) pages.removeAttribute('aria-hidden');
    var trigger = overlayTrigger;
    overlayTrigger = null;
    if (restoreFocus !== false && trigger && document.contains(trigger) && trigger.focus) {
      trigger.focus();
    }
  }

  function activate(element) {
    var action = element.dataset.interaction;
    var to = element.dataset.to;
    if (action === 'navigate') {
      if (to) showBoard(to, 'push');
    } else if (action === 'open-overlay') {
      if (to) openOverlay(to);
    } else if (action === 'close-overlay') {
      closeOverlay(true);
    } else if (action === 'back') {
      if (overlayBoard) closeOverlay(true);
      else if (navStack.length > 1) history.back();
      else if (current !== start) showBoard(start, 'replace');
    }
  }

  function syncFromLocation(event) {
    var parsed = parseHash();
    if (!parsed) return;
    var id = parsed.board;
    if (!boardPage(id)) return;
    if (event && event.state && Array.isArray(event.state.stack)) {
      navStack = event.state.stack.slice();
    } else {
      var index = navStack.lastIndexOf(id);
      navStack = index >= 0 ? navStack.slice(0, index + 1) : [id];
    }
    setTheme(parsed.theme);
    showBoard(id, 'sync');
  }

  document.addEventListener('click', function (event) {
    if (event.target === overlay) {
      closeOverlay(true);
      return;
    }
    var target = event.target.closest && event.target.closest('[data-interaction]');
    if (!target) return;
    event.preventDefault();
    activate(target);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && overlayBoard) {
      closeOverlay(true);
      return;
    }
    if (event.key === 'Tab' && overlayBoard) {
      var focusables = Array.prototype.slice.call(
        overlay.querySelectorAll('[data-interaction], button, a[href], [tabindex]:not([tabindex="-1"])')
      );
      if (focusables.length === 0) {
        event.preventDefault();
        overlayStage.focus();
        return;
      }
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    var target = event.target.closest && event.target.closest('[data-interaction]');
    if (!target) return;
    event.preventDefault();
    activate(target);
  });

  themeButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      setTheme(button.dataset.themeButton);
      writeHistory('replace', current);
    });
  });

  window.addEventListener('popstate', syncFromLocation);
  window.addEventListener('hashchange', syncFromLocation);

  var initial = parseHash();
  setTheme(initial ? initial.theme : defaultTheme);
  var initialBoard = initial && boardPage(initial.board) ? initial.board : start;
  if (initialBoard !== start) navStack = [initialBoard];
  showBoard(initialBoard, 'replace');
})();
</script>`;

const ASSET_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

const collectImageSources = (node, out = new Set()) => {
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'image' && typeof node.src === 'string') out.add(node.src);
  for (const child of node.children || []) collectImageSources(child, out);
  return out;
};

const prepareAssets = (projectInfo, boards, loaded, options) => {
  const sources = new Set();
  for (const entry of boards) collectImageSources(entry.board.root, sources);
  for (const template of Object.values(loaded.components || {})) {
    collectImageSources(template.root, sources);
  }
  const map = new Map();
  if (sources.size === 0) return map;
  const outFile = options.outFile ? path.resolve(options.outFile) : null;
  const assetsDir = outFile ? path.join(path.dirname(outFile), 'assets') : null;
  for (const src of sources) {
    if (!src || src.startsWith('data:') || /^https?:\/\//i.test(src)) {
      continue;
    }
    const file = path.resolve(projectInfo.workspace, src);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw new BoardLabError(
        'VALIDATION_ERROR',
        `Asset inexistente: ${src}`,
        { detail: 'assets' }
      );
    }
    const content = fs.readFileSync(file);
    const extension = path.extname(file).toLowerCase() || '.bin';
    if (assetsDir) {
      const hash = crypto.createHash('sha1').update(content).digest('hex').slice(0, 10);
      const name = `${hash}${extension}`;
      ensureDir(assetsDir);
      fs.writeFileSync(path.join(assetsDir, name), content);
      map.set(src, `assets/${name}`);
    } else {
      const mime = ASSET_MIME[extension] || 'application/octet-stream';
      map.set(src, `data:${mime};base64,${content.toString('base64')}`);
    }
  }
  return map;
};

const exportProject = (projectInfo, options = {}) => {
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const { workspace, themes, boards } = loaded;
  if (boards.length === 0) {
    throw new BoardLabError('BOARD_NOT_FOUND', 'El workspace no tiene tableros.');
  }
  validateInteractions(boards);
  const themeIds = Object.keys(themes);
  if (themeIds.length === 0) {
    throw new BoardLabError('THEME_NOT_FOUND', 'El workspace no tiene temas.');
  }
  const theme = options.theme || workspace.defaultTheme || themeIds[0];
  if (!themes[theme]) {
    throw new BoardLabError('THEME_NOT_FOUND', `No existe el tema ${theme}.`);
  }
  const startId = options.start || options.board || boards[0].board.id;
  if (!boards.some((entry) => entry.board.id === startId)) {
    throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${startId}.`);
  }

  const assets = prepareAssets(projectInfo, boards, loaded, options);

  if (options.bare) {
    const entry = boards.find((item) => item.board.id === startId);
    const board = entry.board;
    const interactions = interactionsMap(board);
    return `<!doctype html>
<html lang="es" data-theme="${escapeHtml(theme)}">
<head>
<meta charset="utf-8">
<style>
${ICON_FONT_CSS}
${themeCss(themes)}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; width: ${board.size.w}px; height: ${board.size.h}px; overflow: hidden; background: var(--color-background, #fff); }
.stage { position: relative; width: ${board.size.w}px; height: ${board.size.h}px; overflow: hidden; background: var(--color-background, #fff); }
.node { overflow: hidden; }
</style>
</head>
<body>
<div class="stage" data-board="${escapeHtml(board.id)}">
${renderNode(board.root, interactions, loaded.components, assets)}
</div>
</body>
</html>
`;
  }

  const pages = boards
    .map((entry) => {
      const board = entry.board;
      const interactions = interactionsMap(board);
      return `<div class="board-page" data-board-page data-board-id="${escapeHtml(board.id)}" hidden>
  <div class="stage" style="width:${board.size.w}px;height:${board.size.h}px">
${renderNode(board.root, interactions, loaded.components, assets)}
  </div>
</div>`;
    })
    .join('\n');

  const toggle =
    themeIds.length > 1
      ? `<div class="bar">${themeIds
          .map(
            (id) =>
              `<button type="button" data-theme-button="${escapeHtml(id)}"${
                id === theme ? ' disabled' : ''
              }>${escapeHtml(id)}</button>`
          )
          .join('')}</div>`
      : '';

  return `<!doctype html>
<html lang="es" data-theme="${escapeHtml(theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(projectInfo.name || projectInfo.id)} · BoardLab</title>
<style>
${ICON_FONT_CSS}
${themeCss(themes)}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--color-background, #0d1117); color: var(--color-text, #000); font-family: Roboto, system-ui, sans-serif; }
body { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
.board-page { display: grid; place-items: center; }
.board-page[hidden] { display: none; }
.stage { position: relative; overflow: hidden; background: var(--color-background, #fff); box-shadow: 0 12px 40px rgba(0,0,0,.35); }
.node { overflow: hidden; }
[data-interaction] { cursor: pointer; }
[data-interaction]:focus-visible { outline: 2px solid var(--color-primary, #45adbf); outline-offset: 2px; }
.bar { position: fixed; top: 8px; right: 8px; display: flex; gap: 6px; z-index: 20; }
.bar button { font: inherit; padding: 4px 10px; border-radius: 6px; border: 1px solid var(--color-primary, #45adbf); background: var(--color-surface, #fff); color: var(--color-text, #000); }
.bar button[disabled] { opacity: .5; }
#bl-overlay { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(0,0,0,.45); z-index: 30; padding: 16px; overflow: auto; }
#bl-overlay[hidden] { display: none; }
#bl-overlay-stage .stage { box-shadow: 0 18px 60px rgba(0,0,0,.5); }
#bl-overlay-stage:focus { outline: none; }
#bl-overlay-stage[hidden] { display: none; }
</style>
</head>
<body>
${toggle}
<main id="bl-pages">
${pages}
</main>
<div id="bl-overlay" hidden aria-hidden="true"><div id="bl-overlay-stage" tabindex="-1" role="dialog" aria-modal="true" aria-label="Overlay"></div></div>
${runtimeScript(startId, workspace.defaultTheme || theme)}
</body>
</html>
`;
};

const exportBoard = (projectInfo, boardId, options = {}) =>
  exportProject(projectInfo, { ...options, start: boardId });

module.exports = {
  exportBoard,
  exportProject,
  themeCss,
  renderNode,
  flattenTokens,
  validateInteractions,
  prepareAssets,
};
