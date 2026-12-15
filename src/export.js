'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError } = require('./util');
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

const renderNode = (node, interactionsByFrom = new Map(), components = {}) => {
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
    return `<img data-node="${escapeHtml(node.id)}" class="node image" style="${style}"${attrs} src="${escapeHtml(
      effective.src || ''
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
      .map((child) => renderNode(child, interactionsByFrom, components))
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
  var overlay = document.getElementById('bl-overlay');
  var overlayStage = document.getElementById('bl-overlay-stage');
  var themeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-theme-button]'));
  var start = ${JSON.stringify(startId)};
  var current = start;
  var overlayBoard = null;

  function setHash(hash) {
    try { history.replaceState(null, '', hash); }
    catch (error) { location.hash = hash; }
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeButtons.forEach(function (button) {
      button.disabled = button.dataset.themeButton === theme;
    });
  }

  function parseHash() {
    var match = location.hash.match(/^#\\/([^/]+)\\/(.+)$/);
    if (match) return { theme: decodeURIComponent(match[1]), board: decodeURIComponent(match[2]) };
    return null;
  }

  function showBoard(id, updateHash) {
    var target = boards.find(function (page) { return page.dataset.boardId === id; });
    if (!target) return;
    current = id;
    boards.forEach(function (page) { page.hidden = page !== target; });
    if (updateHash !== false) {
      var parsed = parseHash();
      var theme = parsed ? parsed.theme : document.documentElement.dataset.theme;
      setHash('#/' + encodeURIComponent(theme) + '/' + encodeURIComponent(id));
    }
    closeOverlay();
  }

  function openOverlay(id) {
    var target = boards.find(function (page) { return page.dataset.boardId === id; });
    if (!target) return;
    overlayBoard = id;
    overlayStage.innerHTML = target.querySelector('.stage').innerHTML;
    overlay.hidden = false;
  }

  function closeOverlay() {
    overlayBoard = null;
    overlay.hidden = true;
    overlayStage.innerHTML = '';
  }

  function activate(element) {
    var action = element.dataset.interaction;
    var to = element.dataset.to;
    if (action === 'navigate') {
      showBoard(to, true);
    } else if (action === 'open-overlay') {
      openOverlay(to);
    } else if (action === 'close-overlay') {
      closeOverlay();
    } else if (action === 'back') {
      if (overlayBoard) closeOverlay();
      else history.back();
    }
  }

  document.addEventListener('click', function (event) {
    var target = event.target.closest && event.target.closest('[data-interaction]');
    if (!target) return;
    event.preventDefault();
    activate(target);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && overlayBoard) {
      closeOverlay();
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
      var theme = button.dataset.themeButton;
      setTheme(theme);
      var parsed = parseHash();
      var boardId = parsed ? parsed.board : current;
      setHash('#/' + encodeURIComponent(theme) + '/' + encodeURIComponent(boardId));
    });
  });

  window.addEventListener('hashchange', function () {
    var parsed = parseHash();
    if (!parsed) return;
    setTheme(parsed.theme);
    showBoard(parsed.board, false);
  });

  var initial = parseHash();
  setTheme(initial ? initial.theme : ${JSON.stringify(defaultTheme)});
  showBoard(initial && boards.some(function (page) { return page.dataset.boardId === initial.board; })
    ? initial.board
    : start, false);
})();
</script>`;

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
${renderNode(board.root, interactions, loaded.components)}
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
${renderNode(board.root, interactions, loaded.components)}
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
</style>
</head>
<body>
${toggle}
<main id="bl-pages">
${pages}
</main>
<div id="bl-overlay" hidden><div id="bl-overlay-stage"></div></div>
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
};
