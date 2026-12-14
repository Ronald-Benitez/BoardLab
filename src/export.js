'use strict';

const { BoardLabError } = require('./util');
const { getBoard } = require('./workspace');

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

const themeCss = (themes) =>
  Object.entries(themes)
    .map(([id, tokens]) => {
      const flat = flattenTokens(tokens);
      const vars = Object.entries(flat)
        .map(([key, value]) => {
          const val = typeof value === 'number' ? `${value}px` : String(value);
          return `  --${key}: ${val};`;
        })
        .join('\n');
      const selector = id === 'default' ? ':root' : `:root[data-theme="${id}"], [data-theme="${id}"]`;
      return `${selector} {\n${vars}\n}`;
    })
    .join('\n\n');

const styleCss = (style) => {
  if (!style || typeof style !== 'object') return '';
  const rules = [];
  if (style.fill) rules.push(`background: var(--color-${style.fill})`);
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

const renderNode = (node) => {
  const style = [
    'position:absolute',
    `left:${node.x ?? 0}px`,
    `top:${node.y ?? 0}px`,
    node.w !== undefined ? `width:${node.w}px` : '',
    node.h !== undefined ? `height:${node.h}px` : '',
    styleCss(node.style),
  ]
    .filter(Boolean)
    .join('; ');

  const type = node.type;
  if (type === 'text') {
    return `<div data-node="${escapeHtml(node.id)}" class="node text" style="${style}">${escapeHtml(
      node.text || ''
    )}</div>`;
  }
  if (type === 'image') {
    return `<img data-node="${escapeHtml(node.id)}" class="node image" style="${style}" src="${escapeHtml(
      node.src || ''
    )}" alt="${escapeHtml(node.alt || '')}" />`;
  }
  if (type === 'icon') {
    return `<div data-node="${escapeHtml(node.id)}" class="node icon" style="${style}">${escapeHtml(
      node.name || ''
    )}</div>`;
  }
  if (type === 'frame' || type === 'component') {
    const children = (node.children || []).map(renderNode).join('\n');
    return `<div data-node="${escapeHtml(node.id)}" class="node ${type}" style="${style}">${children}</div>`;
  }
  return `<div data-node="${escapeHtml(node.id)}" class="node ${escapeHtml(type)}" style="${style}"></div>`;
};

const exportBoard = (projectInfo, boardId, options = {}) => {
  const { board, workspace } = getBoard(projectInfo, boardId);
  const { themes } = require('./workspace').loadWorkspace(projectInfo);
  const themeIds = Object.keys(themes);
  const theme = options.theme || workspace.defaultTheme;
  if (!themes[theme]) {
    throw new BoardLabError('THEME_NOT_FOUND', `No existe el tema ${theme}.`);
  }
  const css = themeCss(themes);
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
  const script = themeIds.length > 1
    ? `<script>
document.querySelectorAll('[data-theme-button]').forEach(function (button) {
  button.addEventListener('click', function () {
    document.documentElement.dataset.theme = button.dataset.themeButton;
    document.querySelectorAll('[data-theme-button]').forEach(function (item) {
      item.disabled = item === button;
    });
  });
});
</script>`
    : '';
  return `<!doctype html>
<html lang="es" data-theme="${escapeHtml(theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(board.title || board.id)}</title>
<style>
${css}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--color-background, #fff); color: var(--color-text, #000); font-family: Roboto, system-ui, sans-serif; }
body { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
.stage { position: relative; width: ${board.size.w}px; height: ${board.size.h}px; overflow: hidden; background: var(--color-background, #fff); }
.node { overflow: hidden; }
.bar { position: fixed; top: 8px; right: 8px; display: flex; gap: 6px; z-index: 10; }
.bar button { font: inherit; padding: 4px 10px; border-radius: 6px; border: 1px solid var(--color-primary, #45adbf); background: var(--color-surface, #fff); color: var(--color-text, #000); }
.bar button[disabled] { opacity: .5; }
</style>
</head>
<body>
${toggle}
<div class="stage" data-board="${escapeHtml(board.id)}">
${renderNode(board.root)}
</div>
${script}
</body>
</html>
`;
};

module.exports = {
  exportBoard,
  themeCss,
  renderNode,
  flattenTokens,
};
