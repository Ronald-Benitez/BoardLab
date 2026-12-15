const state = {
  projects: [],
  projectId: null,
  workspace: null,
  themes: null,
  defaultTheme: null,
  components: {},
  iconGlyphs: {},
  themeId: null,
  boards: [],
  board: null,
  currentRev: 0,
  selectedId: null,
  selectedIds: [],
  collapsed: {},
  layerParents: {},
  nodeMeta: {},
  spaceDown: false,
  panning: null,
  marquee: null,
  zoom: 1,
  history: [],
  historyIndex: -1,
  changeVersion: 0,
  dirty: false,
  saving: false,
  conflict: false,
  saveTimer: null,
  drag: null,
  editingTextId: null,
  editBefore: null,
  layerDrag: null,
  work: null,
  workDiff: null,
  workFocus: [],
  workMode: true,
  workMarks: true,
  workCompareOpen: false,
  workBusy: false,
  compareBase: null,
  compareCurrent: null,
  compareDiff: null,
};

const $ = (id) => document.getElementById(id);
const elements = {
  projectLabel: $('project-label'),
  projectSelect: $('project-select'),
  boardSelect: $('board-select'),
  themeSelect: $('theme-select'),
  newBoard: $('new-board'),
  addText: $('add-text'),
  addRect: $('add-rect'),
  addComponent: $('add-component'),
  save: $('save'),
  exportLink: $('export-link'),
  presentLink: $('present-link'),
  workToggle: $('work-toggle'),
  workPanel: $('work-panel'),
  workTitle: $('work-title'),
  workNote: $('work-note'),
  workSummary: $('work-summary'),
  workFocus: $('work-focus'),
  workBoards: $('work-boards'),
  workNodes: $('work-nodes'),
  workRefresh: $('work-refresh'),
  workCompareBtn: $('work-compare-btn'),
  workHighlightBtn: $('work-highlight-btn'),
  workMarks: $('work-marks'),
  workCompareModal: $('work-compare-modal'),
  workCompareBoard: $('work-compare-board'),
  workCompareMarks: $('work-compare-marks'),
  workCompareClose: $('work-compare-close'),
  workBasePreview: $('work-base-preview'),
  workCurrentPreview: $('work-current-preview'),
  workCompareDiff: $('work-compare-diff'),
  status: $('status'),
  layers: $('layers'),
  layersCount: $('layers-count'),
  canvasWrap: $('canvas-wrap'),
  canvasEmpty: $('canvas-empty'),
  stage: $('stage'),
  board: $('board'),
  guides: $('guides'),
  marquee: $('marquee'),
  selection: $('selection'),
  zoomOut: $('zoom-out'),
  zoomIn: $('zoom-in'),
  zoomReset: $('zoom-reset'),
  zoomLabel: $('zoom-label'),
  gridToggle: $('grid-toggle'),
  coords: $('coords'),
  inspector: $('inspector'),
  selectionId: $('selection-id'),
  conflict: $('conflict'),
  conflictReload: $('conflict-reload'),
};

const clone = (value) => JSON.parse(JSON.stringify(value));
const metaStorageKey = () => `boardlab.meta.${state.projectId}.${state.board?.id || ''}`;
const saveNodeMeta = () => {
  try {
    localStorage.setItem(metaStorageKey(), JSON.stringify(state.nodeMeta));
  } catch {
    // localStorage puede no estar disponible; el estado de edición sigue en memoria.
  }
};
const nodeMeta = (id) => state.nodeMeta[id] || {};
const updateNodeMeta = (id, patch) => {
  state.nodeMeta = {
    ...state.nodeMeta,
    [id]: { ...(state.nodeMeta[id] || {}), ...patch },
  };
  saveNodeMeta();
};
const slugify = (value) =>
  String(value || 'tablero')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'tablero';

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.ok === false) {
    const details = payload?.error || {};
    const error = new Error(details.message || `HTTP ${response.status}`);
    error.code = details.code || `HTTP_${response.status}`;
    error.detail = details.detail || null;
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

const setStatus = (text, kind = '') => {
  elements.status.textContent = text;
  elements.status.className = `bl-status ${kind}`.trim();
};

const parseEditorHash = () => {
  const match = location.hash.match(/^#\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/);
  if (!match) return null;
  return {
    projectId: decodeURIComponent(match[1]),
    boardId: decodeURIComponent(match[2]),
    themeId: match[3] ? decodeURIComponent(match[3]) : null,
  };
};

const syncEditorHash = () => {
  if (!state.projectId || !state.board) return;
  const hash = `#/${encodeURIComponent(state.projectId)}/${encodeURIComponent(
    state.board.id
  )}/${encodeURIComponent(state.themeId || '')}`;
  try {
    history.replaceState(null, '', hash);
  } catch {
    location.hash = hash;
  }
};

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

const cssTokenValue = (key, value) => {
  if (typeof value !== 'number') return String(value);
  return /weight|opacity/.test(key) ? String(value) : `${value}px`;
};

const boardRoot = () => state.board?.root || null;

function findPath(id, node = boardRoot(), offset = { x: 0, y: 0 }, parent = null) {
  if (!node) return null;
  for (let index = 0; index < (node.children || []).length; index += 1) {
    const child = node.children[index];
    const rect = {
      x: offset.x + (child.x || 0),
      y: offset.y + (child.y || 0),
      w: child.w || 0,
      h: child.h || 0,
    };
    if (child.id === id) {
      return { node: child, parent: node, index, rect };
    }
    const nested = findPath(id, child, rect, child);
    if (nested) return nested;
  }
  return null;
}

function allNodes(node = boardRoot(), depth = 0, out = []) {
  if (!node) return out;
  for (const child of node.children || []) {
    out.push({ node: child, depth });
    allNodes(child, depth + 1, out);
  }
  return out;
}

function uniqueId(prefix) {
  let index = 1;
  while (findPath(`${prefix}${index}`)) index += 1;
  return `${prefix}${index}`;
}

const rectOf = (node) => ({
  x: node.x ?? 0,
  y: node.y ?? 0,
  w: node.w ?? 0,
  h: node.h ?? 0,
});

const rectArea = (rect) => Math.max(0, rect.w) * Math.max(0, rect.h);

const containsRect = (outer, inner, tolerance = 0.75) =>
  inner.x >= outer.x - tolerance &&
  inner.y >= outer.y - tolerance &&
  inner.x + inner.w <= outer.x + outer.w + tolerance &&
  inner.y + inner.h <= outer.y + outer.h + tolerance;

const CONTAINER_TYPES = new Set(['rect', 'frame', 'component']);

function buildLayerTree(parent) {
  const siblings = (parent?.children || []).map((node, index) => ({
    node,
    index,
    rect: rectOf(node),
    children: [],
  }));
  const assigned = new Map();
  for (const entry of siblings) {
    const area = rectArea(entry.rect);
    let parentEntry = null;
    for (const candidate of siblings) {
      if (candidate === entry) continue;
      if (candidate.index >= entry.index) continue;
      if (!CONTAINER_TYPES.has(candidate.node.type)) continue;
      if (/overlay|backdrop|scrim|dim/i.test(String(candidate.node.name || ''))) continue;
      const candidateArea = rectArea(candidate.rect);
      if (candidateArea <= area) continue;
      if (!containsRect(candidate.rect, entry.rect)) continue;
      // Un contenedor del mismo tamaño exacto no aporta jerarquía.
      if (
        Math.abs(candidate.rect.x - entry.rect.x) < 0.01 &&
        Math.abs(candidate.rect.y - entry.rect.y) < 0.01 &&
        Math.abs(candidate.rect.w - entry.rect.w) < 0.01 &&
        Math.abs(candidate.rect.h - entry.rect.h) < 0.01
      ) {
        continue;
      }
      if (!parentEntry || candidate.index > parentEntry.index) {
        parentEntry = candidate;
      }
    }
    if (parentEntry) assigned.set(entry.index, parentEntry);
  }
  const roots = [];
  for (const entry of siblings) {
    const parentEntry = assigned.get(entry.index);
    if (parentEntry) parentEntry.children.push(entry);
    else roots.push(entry);
  }
  for (const entry of siblings) {
    const own = entry.node.children && entry.node.children.length > 0
      ? buildLayerTree(entry.node)
      : [];
    if (own.length > 0) entry.children = [...entry.children, ...own];
  }
  return roots;
}

function applyThemeTo(target) {
  if (!target || !state.themes || !state.themeId) return {};
  const tokens = flattenTokens(state.themes[state.themeId] || {});
  for (const [key, value] of Object.entries(tokens)) {
    target.style.setProperty(`--${key}`, cssTokenValue(key, value));
  }
  return tokens;
}

function applyTheme() {
  const tokens = applyThemeTo(elements.board);
  const background = tokens['color-background'];
  elements.board.style.background = background ? `var(--color-background)` : '#fff';
}

function nodeStyle(node) {
  const rules = {
    position: 'absolute',
    left: `${node.x ?? 0}px`,
    top: `${node.y ?? 0}px`,
  };
  if (node.w !== undefined) rules.width = `${node.w}px`;
  if (node.h !== undefined) rules.height = `${node.h}px`;
  const style = node.style || {};
  if (style.fill) {
    if (style.fillOpacity !== undefined && Number(style.fillOpacity) < 1) {
      const pct = Math.max(0, Math.round(Number(style.fillOpacity) * 100));
      rules.background = `color-mix(in srgb, var(--color-${style.fill}) ${pct}%, transparent)`;
    } else {
      rules.background = `var(--color-${style.fill})`;
    }
  }
  if (style.stroke) rules.border = `1px solid var(--color-${style.stroke})`;
  if (style.color) rules.color = `var(--color-${style.color})`;
  if (style.radius !== undefined) rules.borderRadius = `${style.radius}px`;
  if (style.padding !== undefined) rules.padding = `${style.padding}px`;
  if (style.opacity !== undefined) rules.opacity = String(style.opacity);
  if (style.align) rules.textAlign = style.align;
  if (style.font) {
    rules.fontFamily = `var(--font-${style.font}-family, sans-serif)`;
    rules.fontSize = `var(--font-${style.font}-size, 16px)`;
    rules.fontWeight = `var(--font-${style.font}-weight, 400)`;
  }
  return rules;
}

const interpolate = (value, props) => {
  if (typeof value !== 'string') return value;
  return value.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(props, name) ? String(props[name]) : match
  );
};

const applyTemplate = (node, props, overrides) => {
  if (!node || typeof node !== 'object') return node;
  const copy = JSON.parse(JSON.stringify(node));
  const override = overrides && overrides[copy.id] ? overrides[copy.id] : null;
  if (copy.type === 'text') {
    if (typeof copy.prop === 'string' && Object.prototype.hasOwnProperty.call(props, copy.prop)) {
      copy.text = String(props[copy.prop]);
    } else if (typeof copy.text === 'string') {
      copy.text = interpolate(copy.text, props);
    }
  }
  if (copy.style && typeof copy.style === 'object') {
    for (const [key, value] of Object.entries(copy.style)) {
      if (typeof value === 'string') copy.style[key] = interpolate(value, props);
    }
  }
  if (override) {
    if (override.text !== undefined && copy.type === 'text') copy.text = String(override.text);
    if (override.style) copy.style = { ...(copy.style || {}), ...override.style };
  }
  if (Array.isArray(copy.children)) {
    copy.children = copy.children.map((child) => applyTemplate(child, props, overrides));
  }
  return copy;
};

function resolveComponentForRender(node) {
  const template = state.components?.[node.component];
  if (!template || !template.root) return null;
  const props = {};
  for (const [name, def] of Object.entries(template.props || {})) {
    props[name] = node.props && Object.prototype.hasOwnProperty.call(node.props, name)
      ? node.props[name]
      : def.default;
  }
  for (const name of Object.keys(node.props || {})) {
    if (!Object.prototype.hasOwnProperty.call(template.props || {}, name)) {
      props[name] = node.props[name];
    }
  }
  const root = applyTemplate(template.root, props, node.overrides || {});
  return {
    ...node,
    ...root,
    id: node.id,
    type: 'frame',
    x: node.x ?? 0,
    y: node.y ?? 0,
    w: node.w ?? root.w ?? 120,
    h: node.h ?? root.h ?? 44,
    style: { ...(root.style || {}), ...(node.style || {}) },
    children: root.children || [],
  };
}

function createNodeElement(node) {
  const isComponent = node.type === 'component';
  const effective = isComponent ? resolveComponentForRender(node) : node;
  if (isComponent && !effective) {
    const el = document.createElement('div');
    el.className = 'bl-node component';
    el.dataset.nodeId = node.id;
    Object.assign(el.style, nodeStyle(node));
    el.textContent = `[${node.component}]`;
    return el;
  }
  const renderNode = effective || node;
  const tag = renderNode.type === 'image' ? 'img' : 'div';
  const el = document.createElement(tag);
  el.className = `bl-node ${isComponent ? 'component' : renderNode.type}`;
  el.dataset.nodeId = node.id;
  if (isComponent) el.dataset.component = node.component;
  Object.assign(el.style, nodeStyle(renderNode));
  if (renderNode.type === 'image') {
    el.src = renderNode.src || '';
    el.alt = renderNode.alt || '';
    el.style.objectFit = renderNode.fit || 'contain';
  } else if (renderNode.type === 'icon') {
    const name = String(renderNode.name || '');
    const code =
      state.iconGlyphs[name] ??
      state.iconGlyphs[name.replace(/_/g, '-')] ??
      state.iconGlyphs[name.replace(/-/g, '_')];
    el.textContent = code ? String.fromCodePoint(code) : name;
    el.style.fontSize = `${Math.min(renderNode.w || 24, renderNode.h || 24)}px`;
  } else if (renderNode.type === 'text') {
    el.textContent = renderNode.text || '';
    if (node.id === state.editingTextId) {
      el.contentEditable = 'true';
      el.spellcheck = false;
    }
  }
  if (Array.isArray(renderNode.children)) {
    for (const child of renderNode.children) {
      if (isComponent || !nodeMeta(child.id).hidden) el.appendChild(createNodeElement(child));
    }
  }
  return el;
}

function renderBoard() {
  if (!state.board) {
    elements.stage.hidden = true;
    elements.canvasEmpty.hidden = false;
    elements.selection.hidden = true;
    if (elements.workMarks) elements.workMarks.hidden = true;
    return;
  }
  elements.canvasEmpty.hidden = true;
  elements.stage.hidden = false;
  elements.stage.style.width = `${state.board.size.w}px`;
  elements.stage.style.height = `${state.board.size.h}px`;
  elements.board.style.width = `${state.board.size.w}px`;
  elements.board.style.height = `${state.board.size.h}px`;
  elements.stage.style.zoom = String(state.zoom);
  applyTheme();
  elements.board.innerHTML = '';
  if (!state.drag) renderGuides([]);
  const rootStyle = state.board.root.style || {};
  if (rootStyle.fill) {
    elements.board.style.background = `var(--color-${rootStyle.fill})`;
  }
  for (const child of state.board.root.children || []) {
    if (nodeMeta(child.id).hidden) continue;
    elements.board.appendChild(createNodeElement(child));
  }
  renderSelection();
  renderWorkMarks();
}

function renderSelection() {
  if (!state.board || !state.selectedId || state.selectedIds.length !== 1) {
    elements.selection.hidden = true;
    elements.selectionId.textContent =
      state.selectedIds.length > 1 ? `${state.selectedIds.length} seleccionados` : '';
    return;
  }
  const info = findPath(state.selectedId);
  if (!info || nodeMeta(state.selectedId).hidden) {
    elements.selection.hidden = true;
    return;
  }
  elements.selection.hidden = false;
  elements.selection.style.left = `${info.rect.x}px`;
  elements.selection.style.top = `${info.rect.y}px`;
  elements.selection.style.width = `${info.rect.w}px`;
  elements.selection.style.height = `${info.rect.h}px`;
  elements.selectionId.textContent = info.node.name || info.node.id;
}

function renderLayers() {
  elements.layers.innerHTML = '';
  if (!state.board) {
    elements.layersCount.textContent = '';
    return;
  }
  const nodes = allNodes(boardRoot());
  elements.layersCount.textContent = `${nodes.length} nodo(s)`;
  const selected = new Set(state.selectedIds);
  state.layerParents = {};
  const workNodes = new Map();
  if (state.work?.active && state.workMode && state.workDiff?.nodes) {
    for (const changed of state.workDiff.nodes) workNodes.set(changed.id, changed);
  }
  const focusIds = new Set(
    state.work?.active && state.workMode
      ? (state.work.focus || [])
          .filter((item) => item.boardId === state.board.id && item.nodeId)
          .map((item) => item.nodeId)
      : []
  );

  const renderEntry = (entry, depth, parentId = null) => {
    const { node } = entry;
    state.layerParents[node.id] = parentId;
    const meta = nodeMeta(node.id);
    const hasChildren = entry.children.length > 0;
    const collapsed = Boolean(state.collapsed[node.id]);
    const row = document.createElement('div');
    row.className = 'bl-layer-row';
    row.dataset.parentId = entry.parentId || '';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bl-layer${selected.has(node.id) ? ' selected' : ''}${
      meta.hidden ? ' hidden' : ''
    }${meta.locked ? ' locked' : ''}${hasChildren ? ' has-children' : ''}`;
    button.dataset.layerId = node.id;
    button.style.paddingLeft = `${6 + depth * 16}px`;

    const caret = document.createElement('span');
    caret.className = 'bl-layer-caret';
    if (hasChildren) {
      caret.textContent = collapsed ? '▸' : '▾';
      caret.setAttribute('role', 'button');
      caret.setAttribute('aria-label', collapsed ? 'Expandir capa' : 'Colapsar capa');
      caret.addEventListener('click', (event) => {
        event.stopPropagation();
        state.collapsed[node.id] = !collapsed;
        renderLayers();
      });
    } else {
      caret.textContent = '·';
    }

    const label = document.createElement('span');
    label.className = 'bl-layer-label';
    label.textContent = node.name || node.id;
    label.title = node.id;
    const type = document.createElement('span');
    type.className = 'bl-layer-type';
    type.textContent = node.type;
    button.append(caret, label, type);
    const workNode = workNodes.get(node.id);
    if (workNode) button.classList.add('work-changed', `work-${workNode.change}`);
    if (workNode || focusIds.has(node.id)) {
      const badge = document.createElement('span');
      const kind = workNode ? workNode.change : 'focus';
      badge.className = `bl-layer-work ${kind}`;
      badge.textContent =
        kind === 'added' ? '+' : kind === 'removed' ? '−' : kind === 'modified' ? '~' : '●';
      badge.title = workNode
        ? `${WORK_KIND_LABELS[workNode.change] || workNode.change}${
            workNode.kinds.length > 1 ? `: ${workNodeKindText(workNode)}` : ''
          }`
        : 'En desarrollo';
      button.append(badge);
    }
    button.addEventListener('click', (event) => {
      if (event.shiftKey) toggleSelection(node.id);
      else selectNode(node.id);
    });
    button.draggable = true;
    button.addEventListener('dragstart', (event) => {
      if (nodeMeta(node.id).locked) {
        event.preventDefault();
        return;
      }
      state.layerDrag = node.id;
      button.classList.add('dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', node.id);
      }
    });
    button.addEventListener('dragend', () => {
      state.layerDrag = null;
      button.classList.remove('dragging');
      elements.layers.querySelectorAll('.drag-over-top,.drag-over-bottom').forEach((row) => {
        row.classList.remove('drag-over-top', 'drag-over-bottom');
      });
    });
    row.addEventListener('dragover', (event) => {
      if (!state.layerDrag || state.layerDrag === node.id) return;
      const sourceInfo = findPath(state.layerDrag);
      const targetInfo = findPath(node.id);
      if (!sourceInfo || !targetInfo || sourceInfo.parent !== targetInfo.parent) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      const rect = row.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      row.classList.toggle('drag-over-top', !after);
      row.classList.toggle('drag-over-bottom', after);
    });
    row.addEventListener('dragleave', (event) => {
      if (!row.contains(event.relatedTarget)) {
        row.classList.remove('drag-over-top', 'drag-over-bottom');
      }
    });
    row.addEventListener('drop', (event) => {
      if (!state.layerDrag || state.layerDrag === node.id) return;
      event.preventDefault();
      const sourceInfo = findPath(state.layerDrag);
      const targetInfo = findPath(node.id);
      if (!sourceInfo || !targetInfo || sourceInfo.parent !== targetInfo.parent) return;
      const rect = row.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      const list = targetInfo.parent.children;
      const [moved] = list.splice(sourceInfo.index, 1);
      let targetIndex = list.findIndex((item) => item.id === node.id);
      if (targetIndex < 0) targetIndex = list.length - 1;
      list.splice(after ? targetIndex + 1 : targetIndex, 0, moved);
      state.layerDrag = null;
      pushHistory();
      render();
      scheduleSave();
    });
    const actions = document.createElement('span');
    actions.className = 'bl-layer-actions';
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'bl-icon-btn';
    eye.textContent = meta.hidden ? '○' : '◉';
    eye.title = meta.hidden ? 'Mostrar' : 'Ocultar';
    eye.setAttribute('aria-label', eye.title);
    eye.addEventListener('click', (event) => {
      event.stopPropagation();
      updateNodeMeta(node.id, { hidden: !meta.hidden });
      renderBoard();
      renderLayers();
      renderSelection();
    });
    const lock = document.createElement('button');
    lock.type = 'button';
    lock.className = 'bl-icon-btn';
    lock.textContent = meta.locked ? '🔒' : '🔓';
    lock.title = meta.locked ? 'Desbloquear' : 'Bloquear';
    lock.setAttribute('aria-label', lock.title);
    lock.addEventListener('click', (event) => {
      event.stopPropagation();
      updateNodeMeta(node.id, { locked: !meta.locked });
      renderLayers();
      renderInspector();
    });
    actions.append(eye, lock);
    row.append(button, actions);
    elements.layers.appendChild(row);

    if (hasChildren && !collapsed) {
      for (const child of entry.children) {
        renderEntry(child, depth + 1, node.id);
      }
    }
  };

  const tree = buildLayerTree(boardRoot());
  for (const entry of tree) renderEntry(entry, 0, null);
}

function colorOptions(select, current) {
  const tokens = state.themes?.[state.themeId]?.color || {};
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = '—';
  select.appendChild(empty);
  for (const key of Object.keys(tokens)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = key;
    select.appendChild(option);
  }
  select.value = current || '';
}

function fontOptions(select, current) {
  const tokens = state.themes?.[state.themeId]?.font || {};
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = '—';
  select.appendChild(empty);
  for (const key of Object.keys(tokens)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = key;
    select.appendChild(option);
  }
  select.value = current || '';
}

function field(labelText, input) {
  const wrap = document.createElement('div');
  wrap.className = 'bl-field';
  const label = document.createElement('label');
  label.textContent = labelText;
  wrap.append(label, input);
  return wrap;
}

function numberInput(value, onChange, min = null) {
  const input = document.createElement('input');
  input.type = 'number';
  input.value = value ?? 0;
  if (min !== null) input.min = String(min);
  input.addEventListener('change', () => {
    const next = Number(input.value);
    if (!Number.isFinite(next)) return;
    onChange(min !== null ? Math.max(min, next) : next);
  });
  return input;
}

function selectInput(options, current, onChange) {
  const select = document.createElement('select');
  options(select, current);
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

function mutateSelected(mutator) {
  const info = findPath(state.selectedId);
  if (!info) return;
  mutator(info.node, info);
  pushHistory();
  renderBoard();
  renderLayers();
  renderInspector();
  scheduleSave();
}

function renderInspector() {
  elements.inspector.innerHTML = '';
  if (state.board && state.selectedIds.length > 1) {
    const note = document.createElement('p');
    note.className = 'bl-empty-note';
    note.textContent = `${state.selectedIds.length} nodos seleccionados. Arrastra para mover el grupo.`;
    elements.inspector.appendChild(note);
    const actions = document.createElement('div');
    actions.className = 'bl-inspector-actions';
    const duplicate = document.createElement('button');
    duplicate.type = 'button';
    duplicate.className = 'bl-btn secondary small';
    duplicate.textContent = 'Duplicar';
    duplicate.addEventListener('click', duplicateSelected);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bl-btn danger small';
    remove.textContent = 'Borrar';
    remove.addEventListener('click', deleteSelected);
    actions.append(duplicate, remove);
    elements.inspector.appendChild(actions);
    return;
  }
  const info = state.board && state.selectedId ? findPath(state.selectedId) : null;
  if (!info) {
    const note = document.createElement('p');
    note.className = 'bl-empty-note';
    note.textContent =
      'Selecciona un nodo en el canvas o en la lista de capas. Doble click edita un texto; las flechas mueven 1 px (Shift 10 px).';
    elements.inspector.appendChild(note);
    return;
  }
  const node = info.node;
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.value = node.name || node.id;
  nameInput.addEventListener('change', () => {
    mutateSelected((n) => {
      n.name = nameInput.value;
    });
  });
  elements.inspector.appendChild(field('Nombre', nameInput));

  const parentId = state.layerParents?.[node.id];
  if (parentId) {
    const parentInfo = findPath(parentId);
    const parentInput = document.createElement('input');
    parentInput.type = 'text';
    parentInput.readOnly = true;
    parentInput.value = parentInfo
      ? `${parentInfo.node.name || parentInfo.node.id} (${parentInfo.node.type})`
      : parentId;
    elements.inspector.appendChild(field('Contenedor', parentInput));
  }

  const meta = nodeMeta(node.id);
  const metaRow = document.createElement('div');
  metaRow.className = 'bl-grid2';
  const hiddenLabel = document.createElement('label');
  hiddenLabel.className = 'bl-check';
  const hiddenInput = document.createElement('input');
  hiddenInput.type = 'checkbox';
  hiddenInput.checked = Boolean(meta.hidden);
  hiddenInput.addEventListener('change', () => {
    updateNodeMeta(node.id, { hidden: hiddenInput.checked });
    renderBoard();
    renderLayers();
    renderSelection();
  });
  hiddenLabel.append(hiddenInput, 'Oculto');
  const lockedLabel = document.createElement('label');
  lockedLabel.className = 'bl-check';
  const lockedInput = document.createElement('input');
  lockedInput.type = 'checkbox';
  lockedInput.checked = Boolean(meta.locked);
  lockedInput.addEventListener('change', () => {
    updateNodeMeta(node.id, { locked: lockedInput.checked });
    renderLayers();
    renderInspector();
  });
  lockedLabel.append(lockedInput, 'Bloqueado');
  metaRow.append(hiddenLabel, lockedLabel);
  elements.inspector.appendChild(metaRow);

  const grid = document.createElement('div');
  grid.className = 'bl-grid2';
  grid.append(
    field('X', numberInput(node.x ?? 0, (value) => mutateSelected((n) => { n.x = value; }))),
    field('Y', numberInput(node.y ?? 0, (value) => mutateSelected((n) => { n.y = value; }))),
    field('Ancho', numberInput(node.w ?? 1, (value) => mutateSelected((n) => { n.w = value; }), 1)),
    field('Alto', numberInput(node.h ?? 1, (value) => mutateSelected((n) => { n.h = value; }), 1))
  );
  elements.inspector.appendChild(grid);

  if (node.type === 'text') {
    const textarea = document.createElement('textarea');
    textarea.value = node.text || '';
    textarea.addEventListener('change', () => mutateSelected((n) => { n.text = textarea.value; }));
    elements.inspector.appendChild(field('Texto', textarea));

    elements.inspector.appendChild(
      field(
        'Fuente',
        selectInput(fontOptions, node.style?.font || '', (value) =>
          mutateSelected((n) => {
            n.style = { ...(n.style || {}) };
            if (value) n.style.font = value;
            else delete n.style.font;
          })
        )
      )
    );
    const align = document.createElement('select');
    for (const value of ['', 'left', 'center', 'right']) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value || '—';
      align.appendChild(option);
    }
    align.value = node.style?.align || '';
    align.addEventListener('change', () =>
      mutateSelected((n) => {
        n.style = { ...(n.style || {}) };
        if (align.value) n.style.align = align.value;
        else delete n.style.align;
      })
    );
    elements.inspector.appendChild(field('Alineación', align));
  }

  if (node.type === 'component') {
    const template = state.components?.[node.component];
    const info = document.createElement('div');
    info.className = 'bl-field';
    const label = document.createElement('label');
    label.textContent = 'Componente';
    const readonly = document.createElement('input');
    readonly.value = node.component || '';
    readonly.readOnly = true;
    info.append(label, readonly);
    elements.inspector.appendChild(info);

    for (const [name, def] of Object.entries(template?.props || {})) {
      const current =
        node.props && Object.prototype.hasOwnProperty.call(node.props, name)
          ? node.props[name]
          : def.default;
      let input;
      if (def.type === 'boolean') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(current);
        input.addEventListener('change', () =>
          mutateSelected((n) => {
            n.props = { ...(n.props || {}), [name]: input.checked };
          })
        );
      } else if (def.type === 'number') {
        input = numberInput(current ?? 0, (value) =>
          mutateSelected((n) => {
            n.props = { ...(n.props || {}), [name]: value };
          })
        );
      } else {
        input = document.createElement('input');
        input.type = 'text';
        input.value = current ?? '';
        input.addEventListener('change', () =>
          mutateSelected((n) => {
            n.props = { ...(n.props || {}), [name]: input.value };
          })
        );
      }
      elements.inspector.appendChild(field(name, input));
    }

    const overridesArea = document.createElement('textarea');
    overridesArea.value = JSON.stringify(node.overrides || {}, null, 2);
    overridesArea.addEventListener('change', () => {
      try {
        const parsed = JSON.parse(overridesArea.value || '{}');
        mutateSelected((n) => {
          n.overrides = parsed;
        });
      } catch {
        setStatus('Overrides: JSON inválido', 'error');
      }
    });
    elements.inspector.appendChild(field('Overrides (JSON)', overridesArea));
  }

  if (['text', 'icon'].includes(node.type)) {
    elements.inspector.appendChild(
      field(
        'Color',
        selectInput(colorOptions, node.style?.color || '', (value) =>
          mutateSelected((n) => {
            n.style = { ...(n.style || {}) };
            if (value) n.style.color = value;
            else delete n.style.color;
          })
        )
      )
    );
  }

  if (node.type !== 'text') {
    elements.inspector.appendChild(
      field(
        'Fondo',
        selectInput(colorOptions, node.style?.fill || '', (value) =>
          mutateSelected((n) => {
            n.style = { ...(n.style || {}) };
            if (value) n.style.fill = value;
            else delete n.style.fill;
          })
        )
      )
    );
  }

  elements.inspector.appendChild(
    field(
      'Borde',
      selectInput(colorOptions, node.style?.stroke || '', (value) =>
        mutateSelected((n) => {
          n.style = { ...(n.style || {}) };
          if (value) n.style.stroke = value;
          else delete n.style.stroke;
        })
      )
    )
  );

  const styleGrid = document.createElement('div');
  styleGrid.className = 'bl-grid2';
  styleGrid.append(
    field(
      'Radio',
      numberInput(node.style?.radius ?? 0, (value) =>
        mutateSelected((n) => {
          n.style = { ...(n.style || {}) };
          n.style.radius = value;
        }), 0)
    ),
    field(
      'Opacidad',
      numberInput(node.style?.opacity ?? 1, (value) =>
        mutateSelected((n) => {
          n.style = { ...(n.style || {}) };
          n.style.opacity = Math.min(1, Math.max(0, value));
        }), 0)
    )
  );
  elements.inspector.appendChild(styleGrid);

  const actions = document.createElement('div');
  actions.className = 'bl-inspector-actions';
  const duplicate = document.createElement('button');
  duplicate.type = 'button';
  duplicate.className = 'bl-btn secondary small';
  duplicate.textContent = 'Duplicar';
  duplicate.addEventListener('click', duplicateSelected);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'bl-btn danger small';
  remove.textContent = 'Borrar';
  remove.addEventListener('click', deleteSelected);
  const up = document.createElement('button');
  up.type = 'button';
  up.className = 'bl-btn secondary small';
  up.textContent = 'Subir';
  up.disabled = info.index <= 0;
  up.addEventListener('click', () => reorderSelected(-1));
  const down = document.createElement('button');
  down.type = 'button';
  down.className = 'bl-btn secondary small';
  down.textContent = 'Bajar';
  down.disabled = info.index >= info.parent.children.length - 1;
  down.addEventListener('click', () => reorderSelected(1));
  actions.append(duplicate, remove, up, down);
  elements.inspector.appendChild(actions);
}

function renderControls() {
  elements.projectSelect.innerHTML = '';
  for (const project of state.projects) {
    const option = document.createElement('option');
    option.value = project.id;
    option.textContent = project.name || project.id;
    option.selected = project.id === state.projectId;
    elements.projectSelect.appendChild(option);
  }
  elements.boardSelect.innerHTML = '';
  const changedBoards = new Set((state.work?.boards || []).map((board) => board.id));
  for (const board of state.boards) {
    const option = document.createElement('option');
    option.value = board.id;
    option.textContent = `${state.work?.active && changedBoards.has(board.id) ? '● ' : ''}${
      board.title || board.id
    } · ${board.page}`;
    option.selected = board.id === state.board?.id;
    elements.boardSelect.appendChild(option);
  }
  elements.themeSelect.innerHTML = '';
  for (const theme of Object.keys(state.themes || {})) {
    const option = document.createElement('option');
    option.value = theme;
    option.textContent = theme;
    option.selected = theme === state.themeId;
    elements.themeSelect.appendChild(option);
  }
  elements.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
  elements.exportLink.href =
    state.projectId && state.board
      ? `/api/projects/${encodeURIComponent(state.projectId)}/export/${encodeURIComponent(
          state.board.id
        )}?theme=${encodeURIComponent(state.themeId || '')}`
      : '#';
  if (elements.presentLink) elements.presentLink.href = elements.exportLink.href;
  elements.projectLabel.textContent = state.projectId ? `· ${state.projectId}` : '';
}

function render() {
  renderControls();
  renderWork();
  renderBoard();
  renderLayers();
  renderInspector();
  renderConflict();
}

function renderConflict() {
  elements.conflict.hidden = !state.conflict;
}

function pushHistory() {
  if (!state.board) return;
  if (state.board.rev !== state.currentRev) state.board.rev = state.currentRev;
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(clone(state.board));
  if (state.history.length > 100) state.history.shift();
  state.historyIndex = state.history.length - 1;
  state.changeVersion += 1;
  state.dirty = true;
}

function restoreHistory(index) {
  if (!state.board || index < 0 || index >= state.history.length) return;
  state.historyIndex = index;
  state.board = clone(state.history[index]);
  state.board.rev = state.currentRev;
  if (state.selectedId && !findPath(state.selectedId)) state.selectedId = null;
  state.changeVersion += 1;
  state.dirty = true;
  render();
  scheduleSave();
}

function undo() {
  if (state.historyIndex > 0) restoreHistory(state.historyIndex - 1);
}

function redo() {
  if (state.historyIndex < state.history.length - 1) restoreHistory(state.historyIndex + 1);
}

function scheduleSave() {
  clearTimeout(state.saveTimer);
  if (state.conflict) return;
  state.dirty = true;
  setStatus('Cambios sin guardar…');
  state.saveTimer = setTimeout(() => {
    void saveNow();
  }, 700);
}

async function saveNow() {
  if (!state.board || state.saving || state.conflict) return;
  clearTimeout(state.saveTimer);
  state.saving = true;
  const version = state.changeVersion;
  setStatus('Guardando…');
  try {
    const result = await api(
      `/api/projects/${encodeURIComponent(state.projectId)}/boards/${encodeURIComponent(
        state.board.id
      )}`,
      { method: 'PUT', body: JSON.stringify(state.board) }
    );
    state.currentRev = result.data.rev;
    state.board.rev = result.data.rev;
    state.history = state.history.map((entry) => ({ ...entry, rev: state.currentRev }));
    if (state.changeVersion === version) {
      state.dirty = false;
      setStatus(`Guardado · rev ${state.currentRev}`, 'saved');
    }
    void refreshWork();
  } catch (error) {
    if (error.code === 'REV_CONFLICT') {
      state.conflict = true;
      renderConflict();
      setStatus('Conflicto de revisión', 'error');
    } else {
      setStatus(`Error: ${error.message}`, 'error');
    }
  } finally {
    state.saving = false;
    if (state.dirty && !state.conflict && state.changeVersion !== version) {
      scheduleSave();
    }
  }
}

function snap(value, event) {
  if (!elements.gridToggle.checked || event?.altKey) return value;
  return Math.round(value / 8) * 8;
}

function renderGuides(guides) {
  if (!elements.guides) return;
  elements.guides.innerHTML = '';
  for (const guide of guides || []) {
    const line = document.createElement('div');
    line.className = `bl-guide ${guide.orientation}`;
    if (guide.orientation === 'x') line.style.left = `${guide.pos}px`;
    else line.style.top = `${guide.pos}px`;
    elements.guides.appendChild(line);
  }
}

function nearestSnap(ownAnchors, targets, tolerance = 4) {
  let best = null;
  for (const own of ownAnchors) {
    for (const target of targets) {
      const delta = target - own;
      if (Math.abs(delta) <= tolerance && (!best || Math.abs(delta) < Math.abs(best.delta))) {
        best = { delta, pos: target };
      }
    }
  }
  return best;
}

function snapNodeWithGuides(id, x, y, w, h, event) {
  if (event?.altKey) return { x, y, guides: [] };
  const info = findPath(id);
  if (!info) return { x, y, guides: [] };
  const parent = info.parent || state.board.root;
  const parentX = info.rect.x - (info.node.x || 0);
  const parentY = info.rect.y - (info.node.y || 0);
  const parentW = parent.w ?? state.board.size.w;
  const parentH = parent.h ?? state.board.size.h;
  const targetsX = [0, parentW / 2, parentW];
  const targetsY = [0, parentH / 2, parentH];
  for (const sibling of parent.children || []) {
    if (!sibling || sibling.id === id || nodeMeta(sibling.id).hidden) continue;
    const sx = sibling.x || 0;
    const sy = sibling.y || 0;
    const sw = sibling.w || 0;
    const sh = sibling.h || 0;
    targetsX.push(sx, sx + sw / 2, sx + sw);
    targetsY.push(sy, sy + sh / 2, sy + sh);
  }
  const guides = [];
  let nextX = x;
  let nextY = y;
  const snapX = nearestSnap([x, x + w / 2, x + w], targetsX);
  if (snapX) {
    nextX = x + snapX.delta;
    guides.push({ orientation: 'x', pos: parentX + snapX.pos });
  } else if (elements.gridToggle.checked) {
    nextX = snap(x, event);
  }
  const snapY = nearestSnap([y, y + h / 2, y + h], targetsY);
  if (snapY) {
    nextY = y + snapY.delta;
    guides.push({ orientation: 'y', pos: parentY + snapY.pos });
  } else if (elements.gridToggle.checked) {
    nextY = snap(y, event);
  }
  return { x: nextX, y: nextY, guides };
}

function setSelection(ids, primary = null) {
  state.selectedIds = [...new Set(ids.filter(Boolean))];
  state.selectedId =
    primary && state.selectedIds.includes(primary)
      ? primary
      : state.selectedIds[state.selectedIds.length - 1] || null;
  renderBoard();
  renderLayers();
  renderInspector();
}

function selectNode(id) {
  setSelection(id ? [id] : [], id || null);
}

function toggleSelection(id) {
  const next = new Set(state.selectedIds);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  setSelection([...next], next.has(id) ? id : state.selectedId);
}

function onPointerMove(event) {
  const drag = state.drag;
  if (!drag) return;
  const dx = (event.clientX - drag.startX) / state.zoom;
  const dy = (event.clientY - drag.startY) / state.zoom;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && !drag.moved) return;
  drag.moved = true;
  if (drag.type === 'move') {
    let primary = null;
    const ids = Object.keys(drag.origById);
    const single = ids.length === 1;
    const snapped = single
      ? snapNodeWithGuides(
          drag.id,
          drag.origById[drag.id].x + dx,
          drag.origById[drag.id].y + dy,
          findPath(drag.id)?.node.w || 0,
          findPath(drag.id)?.node.h || 0,
          event
        )
      : null;
    if (snapped) renderGuides(snapped.guides);
    else renderGuides([]);
    for (const [id, orig] of Object.entries(drag.origById)) {
      const info = findPath(id);
      if (!info) continue;
      const nextX = snapped ? snapped.x : snap(orig.x + dx, event);
      const nextY = snapped ? snapped.y : snap(orig.y + dy, event);
      info.node.x = nextX;
      info.node.y = nextY;
      if (id === drag.id) primary = { x: nextX, y: nextY };
    }
    if (primary) elements.coords.textContent = `x ${primary.x} · y ${primary.y}`;
  } else {
    renderGuides([]);
    const info = findPath(drag.id);
    if (!info) return;
    const node = info.node;
    let x = drag.orig.x;
    let y = drag.orig.y;
    let w = drag.orig.w;
    let h = drag.orig.h;
    if (drag.handle.includes('e')) w = drag.orig.w + dx;
    if (drag.handle.includes('s')) h = drag.orig.h + dy;
    if (drag.handle.includes('w')) {
      w = drag.orig.w - dx;
      x = drag.orig.x + dx;
    }
    if (drag.handle.includes('n')) {
      h = drag.orig.h - dy;
      y = drag.orig.y + dy;
    }
    if (w < 1) {
      if (drag.handle.includes('w')) x = drag.orig.x + drag.orig.w - 1;
      w = 1;
    }
    if (h < 1) {
      if (drag.handle.includes('n')) y = drag.orig.y + drag.orig.h - 1;
      h = 1;
    }
    if (event.shiftKey && drag.orig.w && drag.orig.h) {
      const ratio = drag.orig.w / drag.orig.h;
      if (Math.abs(w - drag.orig.w) > Math.abs(h - drag.orig.h)) h = w / ratio;
      else w = h * ratio;
      if (drag.handle.includes('w')) x = drag.orig.x + drag.orig.w - w;
      if (drag.handle.includes('n')) y = drag.orig.y + drag.orig.h - h;
    }
    node.x = snap(x, event);
    node.y = snap(y, event);
    node.w = Math.max(1, snap(w, event));
    node.h = Math.max(1, snap(h, event));
    elements.coords.textContent = `${node.x}, ${node.y} · ${node.w}×${node.h}`;
  }
  renderBoard();
  renderSelection();
  renderInspector();
}

function endDrag() {
  const drag = state.drag;
  if (!drag) return;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', endDrag);
  state.drag = null;
  renderGuides([]);
  if (drag.moved) {
    pushHistory();
    render();
    scheduleSave();
  }
}

function startDrag(event, drag) {
  renderGuides([]);
  state.drag = drag;
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', endDrag, { once: true });
  event.preventDefault();
}

function updateMarqueeView() {
  const marquee = state.marquee;
  if (!marquee) return;
  elements.marquee.hidden = false;
  elements.marquee.style.left = `${marquee.x}px`;
  elements.marquee.style.top = `${marquee.y}px`;
  elements.marquee.style.width = `${marquee.w}px`;
  elements.marquee.style.height = `${marquee.h}px`;
}

function onMarqueeMove(event) {
  const marquee = state.marquee;
  if (!marquee) return;
  const rect = elements.stage.getBoundingClientRect();
  const x = (event.clientX - rect.left) / state.zoom;
  const y = (event.clientY - rect.top) / state.zoom;
  marquee.x = Math.min(marquee.startX, x);
  marquee.y = Math.min(marquee.startY, y);
  marquee.w = Math.abs(x - marquee.startX);
  marquee.h = Math.abs(y - marquee.startY);
  updateMarqueeView();
}

function endMarquee() {
  const marquee = state.marquee;
  if (!marquee) return;
  window.removeEventListener('pointermove', onMarqueeMove);
  state.marquee = null;
  elements.marquee.hidden = true;
  if (marquee.w < 2 || marquee.h < 2) {
    if (!marquee.additive) selectNode(null);
    return;
  }
  const hits = [];
  for (const { node } of allNodes(boardRoot())) {
    if (nodeMeta(node.id).hidden) continue;
    const info = findPath(node.id);
    if (!info) continue;
    const a = info.rect;
    const intersects =
      a.x < marquee.x + marquee.w &&
      a.x + a.w > marquee.x &&
      a.y < marquee.y + marquee.h &&
      a.y + a.h > marquee.y;
    if (intersects) hits.push(node.id);
  }
  const ids = marquee.additive ? [...state.selectedIds, ...hits] : hits;
  setSelection(ids, ids[ids.length - 1] || null);
}

function startMarquee(event, additive) {
  if (!state.board) return;
  const rect = elements.stage.getBoundingClientRect();
  const x = (event.clientX - rect.left) / state.zoom;
  const y = (event.clientY - rect.top) / state.zoom;
  state.marquee = {
    startX: x,
    startY: y,
    x,
    y,
    w: 0,
    h: 0,
    additive,
  };
  updateMarqueeView();
  window.addEventListener('pointermove', onMarqueeMove);
  window.addEventListener('pointerup', endMarquee, { once: true });
  event.preventDefault();
}

function startPan(event) {
  if (!state.spaceDown) return;
  state.panning = {
    startX: event.clientX,
    startY: event.clientY,
    scrollLeft: elements.canvasWrap.scrollLeft,
    scrollTop: elements.canvasWrap.scrollTop,
  };
  elements.canvasWrap.classList.add('panning');
  window.addEventListener('pointermove', movePan);
  window.addEventListener('pointerup', endPan, { once: true });
  event.preventDefault();
  event.stopPropagation();
}

function movePan(event) {
  if (!state.panning) return;
  elements.canvasWrap.scrollLeft =
    state.panning.scrollLeft - (event.clientX - state.panning.startX);
  elements.canvasWrap.scrollTop =
    state.panning.scrollTop - (event.clientY - state.panning.startY);
}

function endPan() {
  state.panning = null;
  elements.canvasWrap.classList.remove('panning');
  window.removeEventListener('pointermove', movePan);
}

function onBoardPointerDown(event) {
  if (state.editingTextId || state.spaceDown) return;
  const nodeEl = event.target.closest('[data-node-id]');
  if (!nodeEl) {
    startMarquee(event, event.shiftKey);
    return;
  }
  const id = nodeEl.dataset.nodeId;
  if (event.shiftKey) {
    event.preventDefault();
    toggleSelection(id);
    return;
  }
  if (!state.selectedIds.includes(id)) selectNode(id);
  const info = findPath(id);
  if (!info) return;
  if (nodeMeta(id).locked) return;
  const origById = {};
  for (const sid of state.selectedIds) {
    if (nodeMeta(sid).locked) continue;
    const target = findPath(sid);
    if (target) origById[sid] = { x: target.node.x || 0, y: target.node.y || 0 };
  }
  if (Object.keys(origById).length === 0) return;
  startDrag(event, {
    type: 'move',
    id,
    startX: event.clientX,
    startY: event.clientY,
    origById,
    moved: false,
  });
}

function onSelectionPointerDown(event) {
  const handle = event.target.closest('[data-handle]');
  if (!handle || !state.selectedId || state.selectedIds.length !== 1) return;
  if (nodeMeta(state.selectedId).locked) return;
  const info = findPath(state.selectedId);
  if (!info) return;
  startDrag(event, {
    type: 'resize',
    id: state.selectedId,
    handle: handle.dataset.handle,
    startX: event.clientX,
    startY: event.clientY,
    orig: {
      x: info.node.x || 0,
      y: info.node.y || 0,
      w: info.node.w || 1,
      h: info.node.h || 1,
    },
    moved: false,
  });
}

function onBoardDblClick(event) {
  const nodeEl = event.target.closest('[data-node-id]');
  if (!nodeEl) return;
  const info = findPath(nodeEl.dataset.nodeId);
  if (!info || info.node.type !== 'text') return;
  state.editingTextId = info.node.id;
  state.editBefore = clone(state.board);
  state.selectedId = info.node.id;
  state.selectedIds = [info.node.id];
  renderBoard();
  const editable = elements.board.querySelector(`[data-node-id="${CSS.escape(info.node.id)}"]`);
  if (editable) {
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(editable);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
}

function finishTextEdit() {
  if (!state.editingTextId) return;
  const id = state.editingTextId;
  const editable = elements.board.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
  const nextText = editable ? editable.textContent : null;
  const before = state.editBefore;
  state.editingTextId = null;
  state.editBefore = null;
  const info = findPath(id);
  if (info && nextText !== null && nextText !== info.node.text) {
    info.node.text = nextText;
    pushHistory();
    render();
    scheduleSave();
  } else {
    renderBoard();
    renderLayers();
    renderInspector();
  }
  void before;
}

function onBoardFocusOut(event) {
  if (!state.editingTextId) return;
  if (!event.target.closest?.(`[data-node-id="${CSS.escape(state.editingTextId)}"]`)) return;
  finishTextEdit();
}

function addNode(type) {
  if (!state.board) return;
  const root = boardRoot();
  root.children = root.children || [];
  const count = root.children.length;
  const node =
    type === 'text'
      ? {
          id: uniqueId('t'),
          type: 'text',
          x: 24,
          y: 48 + count * 12,
          w: 200,
          h: 32,
          text: 'Texto',
          style: { color: 'text' },
        }
      : {
          id: uniqueId('r'),
          type: 'rect',
          x: 40,
          y: 96 + count * 12,
          w: 160,
          h: 96,
          style: { fill: 'surface', radius: 12 },
        };
  root.children.push(node);
  state.selectedId = node.id;
  pushHistory();
  render();
  scheduleSave();
}

function addComponent() {
  if (!state.board) return;
  const ids = Object.keys(state.components || {});
  if (ids.length === 0) {
    window.alert('No hay componentes en components/index.json.');
    return;
  }
  const component = window.prompt(`Componente (${ids.join(', ')})`, ids[0]);
  if (!component || !state.components[component]) return;
  const root = state.components[component].root || {};
  const rootNode = boardRoot();
  rootNode.children = rootNode.children || [];
  const count = rootNode.children.length;
  const node = {
    id: uniqueId('c'),
    type: 'component',
    component,
    x: 24,
    y: 48 + count * 12,
    w: root.w || 120,
    h: root.h || 44,
    props: {},
    overrides: {},
  };
  rootNode.children.push(node);
  state.selectedId = node.id;
  pushHistory();
  render();
  scheduleSave();
}

function duplicateSelected() {
  if (!state.board || !state.selectedId) return;
  const ids = state.selectedIds.length ? [...state.selectedIds] : [state.selectedId];
  const used = new Set(allNodes(boardRoot()).map((entry) => entry.node.id));
  const nextId = (prefix) => {
    let index = 1;
    while (used.has(`${prefix}${index}`)) index += 1;
    const id = `${prefix}${index}`;
    used.add(id);
    return id;
  };
  const created = [];
  for (const id of ids) {
    const info = findPath(id);
    if (!info) continue;
    const copy = clone(info.node);
    const remap = (node) => {
      node.id = nextId(node.type === 'text' ? 't' : 'n');
      node.x = (node.x || 0) + 8;
      node.y = (node.y || 0) + 8;
      for (const child of node.children || []) remap(child);
    };
    remap(copy);
    info.parent.children.splice(info.index + 1, 0, copy);
    created.push(copy.id);
  }
  setSelection(created, created[created.length - 1] || null);
  pushHistory();
  render();
  scheduleSave();
}

function deleteSelected() {
  if (!state.board || !state.selectedId) return;
  const ids = state.selectedIds.length ? [...state.selectedIds] : [state.selectedId];
  for (const id of ids) {
    const info = findPath(id);
    if (!info) continue;
    info.parent.children.splice(info.index, 1);
  }
  state.selectedIds = [];
  state.selectedId = null;
  pushHistory();
  render();
  scheduleSave();
}

function moveSelected(dx, dy) {
  if (!state.selectedId) return;
  const ids = state.selectedIds.length ? [...state.selectedIds] : [state.selectedId];
  const movable = ids.filter((id) => !nodeMeta(id).locked);
  if (movable.length === 0) return;
  const before = clone(state.board);
  for (const id of movable) {
    const info = findPath(id);
    if (!info) continue;
    info.node.x = (info.node.x || 0) + dx;
    info.node.y = (info.node.y || 0) + dy;
  }
  void before;
  pushHistory();
  render();
  scheduleSave();
}

function reorderSelected(direction) {
  if (!state.board || !state.selectedId) return;
  const info = findPath(state.selectedId);
  if (!info) return;
  const next = info.index + direction;
  if (next < 0 || next >= info.parent.children.length) return;
  const list = info.parent.children;
  const [item] = list.splice(info.index, 1);
  list.splice(next, 0, item);
  pushHistory();
  render();
  scheduleSave();
}

const WORK_KIND_LABELS = {
  added: 'nuevo',
  removed: 'eliminado',
  modified: 'modificado',
  moved: 'movido',
  resized: 'tamaño',
  text: 'texto',
  style: 'estilo',
  renamed: 'nombre',
  props: 'props',
  reparented: 'jerarquía',
  reordered: 'orden',
  type: 'tipo',
};

function workNodeKindText(node) {
  return (node.kinds || [])
    .filter((kind) => kind !== node.change)
    .map((kind) => WORK_KIND_LABELS[kind] || kind)
    .join(', ');
}

function selectAndReveal(id) {
  const info = findPath(id);
  if (!info) return;
  selectNode(id);
  requestAnimationFrame(() => {
    const el = elements.board.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
    if (!el) return;
    const wrapper = elements.canvasWrap.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    elements.canvasWrap.scrollBy({
      left: rect.left - wrapper.left - wrapper.width / 2 + rect.width / 2,
      top: rect.top - wrapper.top - wrapper.height / 2 + rect.height / 2,
      behavior: 'smooth',
    });
  });
}

function addWorkMark(container, rect, className, label) {
  if (!container || !rect) return;
  const mark = document.createElement('div');
  mark.className = `bl-work-mark ${className}`;
  mark.style.left = `${rect.x}px`;
  mark.style.top = `${rect.y}px`;
  mark.style.width = `${Math.max(2, rect.w)}px`;
  mark.style.height = `${Math.max(2, rect.h)}px`;
  if (label) {
    const text = document.createElement('span');
    text.className = 'bl-work-mark-label';
    text.textContent = label;
    mark.appendChild(text);
  }
  container.appendChild(mark);
}

function renderWorkMarks() {
  if (!elements.workMarks) return;
  elements.workMarks.innerHTML = '';
  const active = Boolean(state.work?.active) && state.workMode;
  elements.workMarks.hidden = !active || !state.workMarks;
  if (!active || !state.workMarks || !state.board) return;
  const diff = state.workDiff;
  const covered = new Set();
  for (const node of diff?.nodes || []) {
    if (node.id === 'root') continue;
    if (node.change === 'removed') {
      addWorkMark(elements.workMarks, node.rect, 'removed', 'eliminado');
    } else if (node.change === 'added') {
      addWorkMark(elements.workMarks, node.rect, 'added', 'nuevo');
    } else if (node.change === 'modified') {
      if (
        node.baseRect &&
        (node.kinds.includes('moved') || node.kinds.includes('resized'))
      ) {
        addWorkMark(elements.workMarks, node.baseRect, 'previous', 'antes');
      }
      addWorkMark(
        elements.workMarks,
        node.rect,
        'modified',
        workNodeKindText(node) || 'cambio'
      );
    }
    covered.add(node.id);
  }
  const focusIds = new Set(
    (state.work.focus || [])
      .filter((item) => item.boardId === state.board.id && item.nodeId)
      .map((item) => item.nodeId)
  );
  for (const id of focusIds) {
    if (covered.has(id)) continue;
    const info = findPath(id);
    if (!info) continue;
    addWorkMark(
      elements.workMarks,
      { x: info.rect.x, y: info.rect.y, w: info.rect.w, h: info.rect.h },
      'focus',
      'en desarrollo'
    );
  }
}

function renderWork() {
  const active = Boolean(state.work?.active);
  if (elements.workToggle) {
    elements.workToggle.hidden = !active;
    if (active) {
      const count = state.work.summary?.boards ?? 0;
      elements.workToggle.textContent = `${state.workMode ? '●' : '○'} En desarrollo (${count})`;
      elements.workToggle.classList.toggle('work-active', state.workMode);
    }
  }
  if (!elements.workPanel) return;
  elements.workPanel.hidden = !active || !state.workMode;
  if (!active) return;
  elements.workTitle.textContent = state.work.title || 'Cambios en desarrollo';
  elements.workNote.textContent = state.work.note || '';
  const summary = state.work.summary || {};
  elements.workSummary.textContent = `${summary.boards || 0} tablero(s) con cambios · +${
    summary.nodesAdded || 0
  } nuevos · ~${summary.nodesModified || 0} modificados · -${summary.nodesRemoved || 0} eliminados`;

  elements.workFocus.innerHTML = '';
  const focusList = state.work.focus || [];
  if (focusList.length) {
    const heading = document.createElement('div');
    heading.className = 'bl-muted';
    heading.textContent = 'En foco';
    elements.workFocus.appendChild(heading);
    for (const item of focusList) {
      const board = state.boards.find((entry) => entry.id === item.boardId);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bl-work-item';
      const label = document.createElement('span');
      label.className = 'bl-work-item-label';
      label.textContent = `${board?.title || item.boardId}${
        item.nodeId ? ` · ${item.nodeId}` : ''
      }${item.note ? ` — ${item.note}` : ''}`;
      const tag = document.createElement('span');
      tag.className = 'bl-work-tag focus';
      tag.textContent = 'foco';
      button.append(label, tag);
      button.addEventListener('click', async () => {
        try {
          if (state.board?.id !== item.boardId) await loadBoard(item.boardId);
          if (item.nodeId) selectAndReveal(item.nodeId);
        } catch (error) {
          setStatus(`Error: ${error.message}`, 'error');
        }
      });
      elements.workFocus.appendChild(button);
    }
  }

  elements.workBoards.innerHTML = '';
  const boards = state.work.boards || [];
  if (boards.length) {
    const heading = document.createElement('div');
    heading.className = 'bl-muted';
    heading.textContent = 'Tableros';
    elements.workBoards.appendChild(heading);
    for (const board of boards) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `bl-work-item${state.board?.id === board.id ? ' current' : ''}`;
      const label = document.createElement('span');
      label.className = 'bl-work-item-label';
      label.textContent = `${
        board.kind === 'added' ? '+ ' : board.kind === 'removed' ? '− ' : ''
      }${board.title || board.id}`;
      label.title = board.id;
      const meta = document.createElement('span');
      meta.className = 'bl-work-item-meta';
      meta.textContent = `+${board.counts.added} ~${board.counts.modified} -${board.counts.removed}`;
      const tag = document.createElement('span');
      tag.className = `bl-work-tag ${
        board.kind === 'added' ? 'added' : board.kind === 'removed' ? 'removed' : 'modified'
      }`;
      tag.textContent =
        board.kind === 'added' ? 'nuevo' : board.kind === 'removed' ? 'eliminado' : 'cambio';
      button.append(label, meta, tag);
      button.addEventListener('click', async () => {
        try {
          if (state.board?.id !== board.id) await loadBoard(board.id);
        } catch (error) {
          setStatus(`Error: ${error.message}`, 'error');
        }
      });
      elements.workBoards.appendChild(button);
    }
  } else {
    const note = document.createElement('div');
    note.className = 'bl-muted';
    note.textContent = 'Sin cambios todavía. Edita o agrega tableros/capas.';
    elements.workBoards.appendChild(note);
  }

  elements.workNodes.innerHTML = '';
  const diff = state.workDiff;
  if (diff) {
    const counts = diff.counts || {};
    const heading = document.createElement('div');
    heading.className = 'bl-muted';
    heading.textContent = `Capas en este tablero: +${counts.added || 0} ~${
      counts.modified || 0
    } -${counts.removed || 0}${
      diff.metaChanges?.length ? ` · ${diff.metaChanges.join(', ')}` : ''
    }`;
    elements.workNodes.appendChild(heading);
    for (const node of (diff.nodes || []).slice(0, 120)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bl-work-item';
      button.title = node.id;
      const label = document.createElement('span');
      label.className = 'bl-work-item-label';
      label.textContent = node.name || node.id;
      const meta = document.createElement('span');
      meta.className = 'bl-work-item-meta';
      meta.textContent = workNodeKindText(node) || node.type;
      const tag = document.createElement('span');
      tag.className = `bl-work-tag ${node.change}`;
      tag.textContent =
        node.change === 'added' ? 'nuevo' : node.change === 'removed' ? 'eliminado' : 'mod';
      button.append(label, meta, tag);
      button.addEventListener('click', () => {
        if (node.change === 'removed') void openWorkCompare();
        else selectAndReveal(node.id);
      });
      elements.workNodes.appendChild(button);
    }
    if ((diff.nodes || []).length > 120) {
      const note = document.createElement('div');
      note.className = 'bl-muted';
      note.textContent = `… ${diff.nodes.length - 120} capa(s) más`;
      elements.workNodes.appendChild(note);
    }
  }
  if (elements.workHighlightBtn) {
    elements.workHighlightBtn.textContent = state.workMarks ? 'Ocultar marcas' : 'Mostrar marcas';
  }
}

function createPreviewElement(node) {
  const isComponent = node.type === 'component';
  const effective = isComponent ? resolveComponentForRender(node) : node;
  if (isComponent && !effective) {
    const el = document.createElement('div');
    el.className = 'bl-node component';
    Object.assign(el.style, nodeStyle(node));
    el.textContent = `[${node.component}]`;
    return el;
  }
  const renderNode = effective || node;
  const tag = renderNode.type === 'image' ? 'img' : 'div';
  const el = document.createElement(tag);
  el.className = `bl-node ${isComponent ? 'component' : renderNode.type}`;
  Object.assign(el.style, nodeStyle(renderNode));
  if (renderNode.type === 'image') {
    el.src = renderNode.src || '';
    el.alt = renderNode.alt || '';
    el.style.objectFit = renderNode.fit || 'contain';
  } else if (renderNode.type === 'icon') {
    const name = String(renderNode.name || '');
    const code =
      state.iconGlyphs[name] ??
      state.iconGlyphs[name.replace(/_/g, '-')] ??
      state.iconGlyphs[name.replace(/-/g, '_')];
    el.textContent = code ? String.fromCodePoint(code) : name;
    el.style.fontSize = `${Math.min(renderNode.w || 24, renderNode.h || 24)}px`;
  } else if (renderNode.type === 'text') {
    el.textContent = renderNode.text || '';
  }
  for (const child of renderNode.children || []) {
    el.appendChild(createPreviewElement(child));
  }
  return el;
}

function renderPreviewPane(container, board, mode, diff, showMarks) {
  if (!container) return;
  container.innerHTML = '';
  if (!board) {
    const note = document.createElement('div');
    note.className = 'bl-preview-empty';
    note.textContent = 'Sin versión base (tablero nuevo).';
    container.appendChild(note);
    return;
  }
  const available = Math.max(200, (container.clientWidth || 600) - 30);
  const scale = Math.min(1, available / Math.max(1, board.size.w));
  const wrap = document.createElement('div');
  wrap.className = 'bl-preview-scale';
  wrap.style.width = `${board.size.w * scale}px`;
  wrap.style.height = `${board.size.h * scale}px`;
  const canvas = document.createElement('div');
  canvas.className = 'bl-preview-board';
  canvas.style.width = `${board.size.w}px`;
  canvas.style.height = `${board.size.h}px`;
  canvas.style.zoom = String(scale);
  applyThemeTo(canvas);
  const rootFill = board.root?.style?.fill;
  canvas.style.background = rootFill
    ? `var(--color-${rootFill}, #fff)`
    : 'var(--color-background, #fff)';
  canvas.style.color = 'var(--color-text, #111)';
  for (const child of board.root?.children || []) {
    canvas.appendChild(createPreviewElement(child));
  }
  if (showMarks && diff) {
    for (const node of diff.nodes || []) {
      if (node.id === 'root') continue;
      if (mode === 'base') {
        if (node.change === 'added') continue;
        addWorkMark(
          canvas,
          node.baseRect || node.rect,
          node.change === 'removed' ? 'removed' : 'modified',
          node.change === 'removed' ? 'eliminado' : 'modificado'
        );
      } else {
        if (node.change === 'removed') {
          addWorkMark(canvas, node.rect, 'removed', 'eliminado');
        } else {
          addWorkMark(
            canvas,
            node.rect,
            node.change === 'added' ? 'added' : 'modified',
            node.change === 'added' ? 'nuevo' : 'modificado'
          );
          if (
            node.change === 'modified' &&
            node.baseRect &&
            (node.kinds.includes('moved') || node.kinds.includes('resized'))
          ) {
            addWorkMark(canvas, node.baseRect, 'previous', 'antes');
          }
        }
      }
    }
  }
  wrap.appendChild(canvas);
  container.appendChild(wrap);
}

function renderCompareDiff(diff) {
  const foot = elements.workCompareDiff;
  if (!foot) return;
  foot.innerHTML = '';
  if (!diff) {
    foot.textContent = 'Sin cambios en este tablero respecto a la base.';
    return;
  }
  const counts = diff.counts || {};
  const summary = document.createElement('div');
  summary.textContent = `+${counts.added || 0} nuevos · ~${counts.modified || 0} modificados · -${
    counts.removed || 0
  } eliminados${
    diff.metaChanges?.length ? ` · tablero: ${diff.metaChanges.join(', ')}` : ''
  }${
    diff.interactions?.changed
      ? ` · interacciones +${diff.interactions.added} -${diff.interactions.removed}`
      : ''
  }`;
  foot.appendChild(summary);
  for (const node of (diff.nodes || []).slice(0, 120)) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'bl-work-item';
    const label = document.createElement('span');
    label.className = 'bl-work-item-label';
    label.textContent = `${node.name || node.id}`;
    const meta = document.createElement('span');
    meta.className = 'bl-work-item-meta';
    meta.textContent = workNodeKindText(node) || node.type;
    const tag = document.createElement('span');
    tag.className = `bl-work-tag ${node.change}`;
    tag.textContent =
      node.change === 'added' ? 'nuevo' : node.change === 'removed' ? 'eliminado' : 'mod';
    row.append(label, meta, tag);
    row.addEventListener('click', () => {
      if (node.change === 'removed') return;
      closeWorkCompare();
      selectAndReveal(node.id);
    });
    foot.appendChild(row);
  }
}

function renderWorkCompare() {
  const showMarks = Boolean(elements.workCompareMarks?.checked);
  renderPreviewPane(
    elements.workBasePreview,
    state.compareBase,
    'base',
    state.compareDiff,
    showMarks
  );
  renderPreviewPane(
    elements.workCurrentPreview,
    state.compareCurrent,
    'current',
    state.compareDiff,
    showMarks
  );
  renderCompareDiff(state.compareDiff);
}

async function openWorkCompare() {
  if (!state.projectId || !state.board) return;
  try {
    if (state.dirty && !state.saving && !state.conflict) await saveNow();
    const boardId = state.board.id;
    const [diffPayload, basePayload] = await Promise.all([
      api(
        `/api/projects/${encodeURIComponent(state.projectId)}/work/diff?board=${encodeURIComponent(
          boardId
        )}`
      ),
      api(
        `/api/projects/${encodeURIComponent(state.projectId)}/work/base/${encodeURIComponent(
          boardId
        )}`
      ),
    ]);
    state.workDiff = diffPayload.data.diff || null;
    state.workFocus = diffPayload.data.focus || [];
    state.compareBase = basePayload.data.board || null;
    state.compareCurrent = clone(state.board);
    state.compareDiff = diffPayload.data.diff || null;
    elements.workCompareBoard.textContent = `· ${state.board.title || boardId} (${boardId})`;
    elements.workCompareMarks.checked = true;
    elements.workCompareModal.hidden = false;
    state.workCompareOpen = true;
    renderWorkCompare();
    renderWork();
    renderBoard();
    renderLayers();
  } catch (error) {
    setStatus(`Error: ${error.message}`, 'error');
  }
}

function closeWorkCompare() {
  if (!elements.workCompareModal) return;
  elements.workCompareModal.hidden = true;
  state.workCompareOpen = false;
}

async function refreshWork(options = {}) {
  if (!state.projectId || state.workBusy) return;
  state.workBusy = true;
  try {
    const payload = await api(`/api/projects/${encodeURIComponent(state.projectId)}/work`);
    const status = payload.data;
    state.work = status;
    if (!status.active) {
      state.workDiff = null;
      state.workFocus = [];
      closeWorkCompare();
      renderControls();
      renderWork();
      renderWorkMarks();
      renderLayers();
      return;
    }
    const remoteRev = state.board ? status.boardRevs?.[state.board.id] : undefined;
    if (
      state.board &&
      remoteRev !== undefined &&
      Number(remoteRev) !== state.currentRev &&
      !state.dirty &&
      !state.saving &&
      !state.drag &&
      !state.editingTextId &&
      !state.conflict
    ) {
      await loadBoard(state.board.id, { skipWorkRefresh: true });
    }
    if (state.board) {
      const diffPayload = await api(
        `/api/projects/${encodeURIComponent(state.projectId)}/work/diff?board=${encodeURIComponent(
          state.board.id
        )}`
      );
      if (state.board && diffPayload.data.board === state.board.id) {
        state.workDiff = diffPayload.data.diff || null;
        state.workFocus = diffPayload.data.focus || [];
      }
    } else {
      state.workDiff = null;
      state.workFocus = [];
    }
    renderControls();
    renderWork();
    renderWorkMarks();
    renderLayers();
    if (state.workCompareOpen) {
      state.compareCurrent = clone(state.board);
      state.compareDiff = state.workDiff;
      const basePayload = await api(
        `/api/projects/${encodeURIComponent(state.projectId)}/work/base/${encodeURIComponent(
          state.board.id
        )}`
      );
      state.compareBase = basePayload.data.board || null;
      renderWorkCompare();
    }
  } catch (error) {
    if (options.report) setStatus(`Error: ${error.message}`, 'error');
  } finally {
    state.workBusy = false;
  }
}

async function loadProjects() {
  const payload = await api('/api/projects');
  state.projects = payload.data || [];
  if (state.projects.length === 0) {
    setStatus('No hay proyectos registrados', 'error');
    elements.projectSelect.disabled = true;
    elements.canvasEmpty.hidden = false;
    elements.canvasEmpty.textContent = 'Crea un proyecto con "boardlab project init".';
    return;
  }
  const hash = parseEditorHash();
  const stored = localStorage.getItem('boardlab.project');
  if (!state.projectId || !state.projects.some((entry) => entry.id === state.projectId)) {
    state.projectId =
      (hash && state.projects.find((entry) => entry.id === hash.projectId)?.id) ||
      state.projects.find((entry) => entry.id === stored)?.id ||
      state.projects[0].id;
  }
  await loadProject(state.projectId);
}

async function loadProject(projectId) {
  const [detail, themesPayload, componentsPayload] = await Promise.all([
    api(`/api/projects/${encodeURIComponent(projectId)}`),
    api(`/api/projects/${encodeURIComponent(projectId)}/themes`),
    api(`/api/projects/${encodeURIComponent(projectId)}/components`),
  ]);
  state.projectId = projectId;
  state.work = null;
  state.workDiff = null;
  state.workFocus = [];
  state.workMode = true;
  closeWorkCompare();
  localStorage.setItem('boardlab.project', projectId);
  state.workspace = detail.data.workspace;
  state.boards = detail.data.boards || [];
  state.themes = themesPayload.data.themes;
  state.defaultTheme = themesPayload.data.defaultTheme;
  state.components = componentsPayload.data || {};
  const hash = parseEditorHash();
  const storedTheme = hash?.themeId || localStorage.getItem('boardlab.theme');
  state.themeId =
    state.themes[storedTheme] ? storedTheme : state.defaultTheme;
  if (state.boards.length === 0) {
    state.board = null;
    state.selectedId = null;
    state.selectedIds = [];
    render();
    setStatus('Workspace sin tableros');
    return;
  }
  const storedBoard = hash?.boardId || localStorage.getItem(`boardlab.board.${projectId}`);
  const target =
    state.boards.find((entry) => entry.id === storedBoard)?.id ||
    state.boards[0].id;
  await loadBoard(target);
}

async function loadBoard(boardId, options = {}) {
  if (!state.projectId) return;
  const payload = await api(
    `/api/projects/${encodeURIComponent(state.projectId)}/boards/${encodeURIComponent(boardId)}`
  );
  state.board = payload.data;
  state.currentRev = state.board.rev;
  state.selectedId = null;
  state.selectedIds = [];
  try {
    state.nodeMeta = JSON.parse(localStorage.getItem(metaStorageKey()) || '{}');
  } catch {
    state.nodeMeta = {};
  }
  state.conflict = false;
  state.dirty = false;
  state.changeVersion = 0;
  state.history = [clone(state.board)];
  state.historyIndex = 0;
  localStorage.setItem(`boardlab.board.${state.projectId}`, boardId);
  syncEditorHash();
  render();
  setStatus(`Cargado · rev ${state.currentRev}`);
  elements.canvasWrap.scrollTop = 0;
  elements.canvasWrap.scrollLeft = 0;
  if (!options.skipWorkRefresh) await refreshWork();
}

async function refreshBoardList() {
  if (!state.projectId) return;
  const detail = await api(`/api/projects/${encodeURIComponent(state.projectId)}`);
  state.boards = detail.data.boards || [];
  renderControls();
}

async function createBoard() {
  if (!state.projectId || !state.workspace) return;
  const title = window.prompt('Nombre del tablero');
  if (!title) return;
  const defaultId = slugify(title);
  const id = window.prompt('Id del tablero', defaultId) || defaultId;
  try {
    const payload = await api(
      `/api/projects/${encodeURIComponent(state.projectId)}/boards`,
      {
        method: 'POST',
        body: JSON.stringify({
          id,
          title,
          page: state.workspace.pages[0]?.id || 'main',
        }),
      }
    );
    await refreshBoardList();
    await loadBoard(payload.data.id);
  } catch (error) {
    window.alert(`${error.code || 'ERROR'}: ${error.message}`);
  }
}

async function reloadAfterConflict() {
  if (!state.projectId || !state.board) return;
  try {
    const payload = await api(
      `/api/projects/${encodeURIComponent(state.projectId)}/boards/${encodeURIComponent(
        state.board.id
      )}`
    );
    state.board = payload.data;
    state.currentRev = state.board.rev;
    state.conflict = false;
    state.dirty = false;
    state.changeVersion = 0;
    state.selectedId = null;
    state.selectedIds = [];
    state.history = [clone(state.board)];
    state.historyIndex = 0;
    render();
    setStatus(`Recargado · rev ${state.currentRev}`, 'saved');
    await refreshWork();
  } catch (error) {
    setStatus(`Error: ${error.message}`, 'error');
  }
}

function setZoom(next) {
  state.zoom = Math.min(2, Math.max(0.25, Math.round(next * 100) / 100));
  renderBoard();
  renderControls();
}

function bindEvents() {
  elements.projectSelect.addEventListener('change', async (event) => {
    try {
      state.board = null;
      await loadProject(event.target.value);
    } catch (error) {
      setStatus(`Error: ${error.message}`, 'error');
    }
  });
  elements.boardSelect.addEventListener('change', async (event) => {
    try {
      await loadBoard(event.target.value);
    } catch (error) {
      setStatus(`Error: ${error.message}`, 'error');
    }
  });
  elements.themeSelect.addEventListener('change', (event) => {
    state.themeId = event.target.value;
    localStorage.setItem('boardlab.theme', state.themeId);
    syncEditorHash();
    render();
  });
  elements.newBoard.addEventListener('click', () => {
    void createBoard();
  });
  elements.addText.addEventListener('click', () => addNode('text'));
  elements.addRect.addEventListener('click', () => addNode('rect'));
  elements.addComponent.addEventListener('click', () => addComponent());
  elements.save.addEventListener('click', () => {
    void saveNow();
  });
  elements.workToggle.addEventListener('click', () => {
    if (!state.work?.active) return;
    state.workMode = !state.workMode;
    renderControls();
    renderWork();
    renderWorkMarks();
    renderLayers();
  });
  elements.workRefresh.addEventListener('click', () => {
    void refreshWork({ report: true });
  });
  elements.workCompareBtn.addEventListener('click', () => {
    void openWorkCompare();
  });
  elements.workHighlightBtn.addEventListener('click', () => {
    state.workMarks = !state.workMarks;
    renderWork();
    renderWorkMarks();
  });
  elements.workCompareClose.addEventListener('click', closeWorkCompare);
  elements.workCompareMarks.addEventListener('change', renderWorkCompare);
  elements.workCompareModal.addEventListener('click', (event) => {
    if (event.target === elements.workCompareModal) closeWorkCompare();
  });
  elements.conflictReload.addEventListener('click', () => {
    void reloadAfterConflict();
  });
  elements.zoomOut.addEventListener('click', () => setZoom(state.zoom - 0.1));
  elements.zoomIn.addEventListener('click', () => setZoom(state.zoom + 0.1));
  elements.zoomReset.addEventListener('click', () => setZoom(1));
  elements.canvasWrap.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setZoom(state.zoom + (event.deltaY < 0 ? 0.1 : -0.1));
    },
    { passive: false }
  );
  elements.canvasWrap.addEventListener('pointerdown', startPan, true);
  elements.board.addEventListener('pointerdown', onBoardPointerDown);
  elements.board.addEventListener('dblclick', onBoardDblClick);
  elements.board.addEventListener('focusout', onBoardFocusOut);
  elements.board.addEventListener('keydown', (event) => {
    if (!state.editingTextId) return;
    if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
      event.preventDefault();
      event.target.blur();
    }
  });
  elements.selection.addEventListener('pointerdown', onSelectionPointerDown);

  window.addEventListener('keydown', (event) => {
    const target = event.target;
    const editing =
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT');
    const mod = event.ctrlKey || event.metaKey;
    if (editing) return;
    if (event.code === 'Space') {
      state.spaceDown = true;
      elements.canvasWrap.classList.add('panning');
      event.preventDefault();
      return;
    }
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void saveNow();
      return;
    }
    if (mod && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteSelected();
      return;
    }
    if (event.key === 'Escape') {
      if (state.workCompareOpen) {
        event.preventDefault();
        closeWorkCompare();
        return;
      }
      if (state.editingTextId) return;
      selectNode(null);
      return;
    }
    if (event.key === 't' || event.key === 'T') {
      addNode('text');
      return;
    }
    if (event.key === 'r' || event.key === 'R') {
      addNode('rect');
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveSelected(event.shiftKey ? -10 : -1, 0);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveSelected(event.shiftKey ? 10 : 1, 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSelected(0, event.shiftKey ? -10 : -1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveSelected(0, event.shiftKey ? 10 : 1);
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') {
      state.spaceDown = false;
      elements.canvasWrap.classList.remove('panning');
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}

async function start() {
  bindEvents();
  try {
    const response = await fetch('/editor/material-icons.json');
    if (response.ok) state.iconGlyphs = await response.json();
  } catch {
    state.iconGlyphs = {};
  }
  try {
    await loadProjects();
  } catch (error) {
    setStatus(`Error: ${error.message}`, 'error');
  }
}

start();
setInterval(() => {
  if (document.hidden || !state.projectId || state.workBusy) return;
  void refreshWork();
}, 4000);
