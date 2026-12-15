'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const project = require('../src/project');
const workspace = require('../src/workspace');
const { exportBoard } = require('../src/export');
const { startServer } = require('../src/server');
const { buildInventory, renderInventoryMarkdown } = require('../src/inventory');
const { extractText, colorKey, fontKey } = require('../src/penpot');
const png = require('../src/png');
const { compareImages } = require('../src/parity');
const { migrateBoardData } = require('../src/migrate');
const { auditBoard, removeNodes } = require('../src/audit');
const work = require('../src/work');

const makeProject = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'boardlab-test-'));
  project.initManifest(root, { id: 'demo', name: 'Demo', workspace: 'design/boardlab' });
  const info = project.projectInfo(root);
  workspace.createWorkspace(info, { themes: ['light', 'dark'] });
  const board = {
    schema: 2,
    id: 'home',
    title: 'Inicio',
    page: 'main',
    size: { w: 390, h: 844 },
    root: {
      id: 'root',
      type: 'frame',
      x: 0,
      y: 0,
      w: 390,
      h: 844,
      style: { fill: 'background' },
      children: [
        { id: 'title', type: 'text', x: 24, y: 80, w: 240, h: 32, text: 'Hola', style: { color: 'text' } },
      ],
    },
    interactions: [],
    rev: 1,
  };
  fs.writeFileSync(
    path.join(info.workspace, 'pages', 'main', 'home.board.json'),
    `${JSON.stringify(board, null, 2)}\n`
  );
  return { root, info, board };
};

test('boardlab: valida workspace v2 y exporta temas sin duplicar tableros', () => {
  const { info } = makeProject();
  const loaded = workspace.loadWorkspace(info);
  assert.equal(loaded.workspace.schema, 2);
  assert.equal(loaded.boards.length, 1);
  assert.deepEqual(Object.keys(loaded.themes).sort(), ['dark', 'light']);

  const html = exportBoard(info, 'home', { theme: 'dark' });
  assert.match(html, /data-theme="dark"/);
  assert.match(html, /data-theme="light"/);
  assert.match(html, /Hola/);
  assert.match(html, /data-theme-button/);
});

test('boardlab: guarda con rev y rechaza conflicto', () => {
  const { info } = makeProject();
  const current = workspace.getBoard(info, 'home').board;
  const saved = workspace.saveBoard(info, { ...current, title: 'Editado' }, current.rev);
  assert.equal(saved.rev, 2);
  assert.equal(saved.title, 'Editado');
  assert.throws(
    () => workspace.saveBoard(info, { ...current, title: 'Viejo' }, current.rev),
    (error) => error.code === 'REV_CONFLICT'
  );
});

test('boardlab: export multi-tablero con interacciones y destinos validados', () => {
  const { info } = makeProject();
  workspace.createBoard(info, { id: 'second', title: 'Segundo', page: 'main' });
  const home = workspace.getBoard(info, 'home').board;
  const saved = workspace.saveBoard(
    info,
    {
      ...home,
      interactions: [{ from: 'title', trigger: 'click', action: 'navigate', to: 'second' }],
    },
    home.rev
  );
  assert.equal(saved.rev, 2);
  const html = exportBoard(info, 'home', { theme: 'dark' });
  assert.match(html, /data-interaction="navigate"/);
  assert.match(html, /data-board-id="second"/);
  assert.match(html, /id="bl-overlay"/);
  assert.match(html, /history\.pushState/);
  assert.match(html, /addEventListener\('popstate'/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /cloneNode\(true\)/);

  const broken = workspace.getBoard(info, 'home').board;
  workspace.saveBoard(
    info,
    {
      ...broken,
      interactions: [{ from: 'title', trigger: 'click', action: 'navigate', to: 'missing' }],
    },
    broken.rev
  );
  assert.throws(
    () => exportBoard(info, 'home'),
    (error) => error.code === 'VALIDATION_ERROR'
  );
  fs.rmSync(info.root, { recursive: true, force: true });
});

test('boardlab: inventario y utilidades de importación Penpot', () => {
  const { info } = makeProject();
  const inventory = buildInventory(info);
  assert.equal(inventory.totals.boards, 1);
  assert.equal(inventory.totals.nodes, 1);
  assert.match(renderInventoryMarkdown(inventory), /Inicio/);

  const extracted = extractText({
    type: 'root',
    children: [
      {
        type: 'paragraph-set',
        children: [
          {
            type: 'paragraph',
            children: [
              {
                text: 'Hola',
                fontFamily: 'Roboto',
                fontSize: '16',
                fontWeight: '400',
                textAlign: 'center',
                fills: [{ fillColor: '#112233' }],
              },
            ],
          },
          { type: 'paragraph', children: [{ text: 'Mundo' }] },
        ],
      },
    ],
  });
  assert.equal(extracted.text, 'Hola\nMundo');
  assert.equal(extracted.run.fontFamily, 'Roboto');
  assert.equal(colorKey('#112233'), 'c-112233');
  assert.equal(fontKey(extracted.run), 'f-roboto-16-400');
  fs.rmSync(info.root, { recursive: true, force: true });
});

test('boardlab: componentes con props y overrides se validan y exportan', () => {
  const { info } = makeProject();
  const template = {
    id: 'button.primary',
    props: {
      label: { type: 'string', default: 'Continuar' },
      disabled: { type: 'boolean', default: false },
    },
    root: {
      id: 'root',
      type: 'frame',
      w: 160,
      h: 44,
      style: { fill: 'primary', radius: 12 },
      children: [
        {
          id: 'label',
          type: 'text',
          x: 12,
          y: 12,
          w: 136,
          h: 20,
          text: '{{label}}',
          style: { color: 'text' },
        },
      ],
    },
  };
  fs.writeFileSync(
    path.join(info.workspace, 'components', 'button.primary.json'),
    `${JSON.stringify(template, null, 2)}\n`
  );
  fs.writeFileSync(
    path.join(info.workspace, 'components', 'index.json'),
    `${JSON.stringify(
      { schema: 1, items: { 'button.primary': { template: 'components/button.primary.json' } } },
      null,
      2
    )}\n`
  );
  const loaded = workspace.loadWorkspace(info);
  assert.ok(loaded.components['button.primary']);

  const current = workspace.getBoard(info, 'home').board;
  const withComponent = workspace.saveBoard(
    info,
    {
      ...current,
      root: {
        ...current.root,
        children: [
          ...current.root.children,
          {
            id: 'c1',
            type: 'component',
            component: 'button.primary',
            x: 24,
            y: 600,
            w: 160,
            h: 44,
            props: { label: 'Guardar' },
            overrides: { label: { text: 'Guardar ahora' } },
          },
        ],
      },
    },
    current.rev
  );
  assert.equal(withComponent.rev, 2);
  const html = exportBoard(info, 'home');
  assert.match(html, /data-component="button.primary"/);
  assert.match(html, /Guardar ahora/);

  assert.throws(
    () =>
      workspace.saveBoard(
        info,
        {
          ...withComponent,
          root: {
            ...withComponent.root,
            children: [
              ...withComponent.root.children.slice(0, -1),
              { ...withComponent.root.children.at(-1), props: { nope: 'x' } },
            ],
          },
        },
        withComponent.rev
      ),
    (error) => error.code === 'VALIDATION_ERROR'
  );
  fs.rmSync(info.root, { recursive: true, force: true });
});

test('boardlab: modo en desarrollo guarda base, foco, diff y API', async () => {
  const { info } = makeProject();
  const started = work.startWork(info, { title: 'Cambio de prueba', note: 'Validar propuesta' });
  assert.equal(started.active, true);
  assert.equal(started.summary.boards, 0);
  assert.equal(started.baseBoards, 1);
  let focused = work.focusWork(info, { boardId: 'home', nodeId: 'title', note: 'ajustar' });
  assert.equal(focused.focus.length, 1);

  const current = workspace.getBoard(info, 'home').board;
  workspace.saveBoard(
    info,
    {
      ...current,
      title: 'Inicio editado',
      root: {
        ...current.root,
        children: [
          { ...current.root.children[0], x: 30, text: 'Hola mundo' },
          { id: 'new1', type: 'rect', x: 10, y: 10, w: 50, h: 50, style: { fill: 'primary' } },
        ],
      },
    },
    current.rev
  );
  workspace.createBoard(info, { id: 'nuevo', title: 'Nuevo', page: 'main' });

  const status = work.workStatus(info);
  assert.equal(status.summary.boards, 2);
  assert.equal(status.summary.boardsAdded, 1);
  const homeSummary = status.boards.find((board) => board.id === 'home');
  assert.equal(homeSummary.kind, 'modified');
  assert.equal(homeSummary.counts.added, 1);
  assert.equal(homeSummary.counts.modified, 1);
  const homeDiff = work.workDiff(info, 'home').diff;
  const changedTitle = homeDiff.nodes.find((node) => node.id === 'title');
  assert.ok(changedTitle.kinds.includes('moved'));
  assert.ok(changedTitle.kinds.includes('text'));
  assert.ok(homeDiff.nodes.some((node) => node.id === 'new1' && node.change === 'added'));
  const base = work.baseBoard(info, 'home');
  assert.equal(base.board.root.children[0].text, 'Hola');
  assert.equal(base.board.title, 'Inicio');

  const { server } = startServer({
    projects: [info],
    config: { port: 0, host: '127.0.0.1' },
    logger: { log() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    let response = await fetch(`${baseUrl}/api/projects/demo/work`);
    const workPayload = await response.json();
    assert.equal(workPayload.data.active, true);
    assert.equal(workPayload.data.summary.boards, 2);
    response = await fetch(`${baseUrl}/api/projects/demo/work/diff?board=home`);
    const diffPayload = await response.json();
    assert.equal(diffPayload.data.diff.id, 'home');
    response = await fetch(`${baseUrl}/api/projects/demo/work/base/home`);
    const basePayload = await response.json();
    assert.equal(basePayload.data.board.title, 'Inicio');
    response = await fetch(`${baseUrl}/api/projects/demo/work/focus`, {
      method: 'DELETE',
    });
    assert.equal((await response.json()).data.focus.length, 0);
    response = await fetch(`${baseUrl}/api/projects/demo/work/stop`, { method: 'POST' });
    assert.equal((await response.json()).data.stopped, true);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(work.workStatus(info).active, false);
  fs.rmSync(info.root, { recursive: true, force: true });
});

test('boardlab: PNG y diff de paridad sin dependencias', () => {
  const width = 2;
  const height = 2;
  const base = Buffer.alloc(width * height * 4, 255);
  const other = Buffer.from(base);
  other[0] = 0;
  const a = png.encode({ width, height, data: base });
  const b = png.encode({ width, height, data: other });
  const decoded = png.decode(a);
  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  const same = compareImages(a, a);
  assert.equal(same.percentage, 0);
  const diff = compareImages(a, b);
  assert.equal(diff.differentPixels, 1);
  assert.equal(diff.percentage, 25);
  assert.ok(diff.diffPng.length > 0);
});

test('boardlab: migracion anida capas planas y convierte iconos', () => {
  const board = {
    schema: 2,
    id: 'flat',
    title: 'Flat',
    page: 'main',
    size: { w: 400, h: 400 },
    root: {
      id: 'root',
      type: 'frame',
      x: 0,
      y: 0,
      w: 400,
      h: 400,
      children: [
        { id: 'n1', type: 'rect', name: 'card', x: 20, y: 20, w: 200, h: 100, style: { fill: 'surface' } },
        { id: 'n2', type: 'text', name: 'Titulo', x: 32, y: 32, w: 100, h: 20, text: 'Hola', style: { color: 'text' } },
        {
          id: 'n3',
          type: 'text',
          name: 'icon.wifi',
          x: 32,
          y: 60,
          w: 18,
          h: 18,
          text: 'wifi',
          style: { color: 'text', font: 'f-material-symbols-outlined-18-400' },
        },
      ],
    },
    interactions: [],
    rev: 1,
  };
  const result = migrateBoardData(board);
  assert.equal(result.changed, true);
  const card = board.root.children[0];
  assert.equal(card.type, 'frame');
  assert.equal(card.children.length, 2);
  assert.equal(card.children[0].x, 12);
  assert.equal(card.children[0].y, 12);
  assert.equal(card.children[1].type, 'icon');
  assert.equal(card.children[1].name, 'wifi');
});

test('boardlab: auditoria detecta nodos ocultos y los puede eliminar', () => {
  const board = {
    schema: 2,
    id: 'audit',
    title: 'Audit',
    page: 'main',
    size: { w: 300, h: 300 },
    root: {
      id: 'root',
      type: 'frame',
      x: 0,
      y: 0,
      w: 300,
      h: 300,
      children: [
        { id: 't1', type: 'text', x: 10, y: 10, w: 60, h: 20, text: '7:15', style: { color: 'text' } },
        { id: 'bg', type: 'rect', name: 'panel', x: 0, y: 0, w: 300, h: 300, style: { fill: 'surface' } },
      ],
    },
    interactions: [],
    rev: 1,
  };
  const result = auditBoard(board);
  assert.equal(result.summary.occluded, 1);
  assert.equal(result.findings.find((f) => f.type === 'occluded').nodeId, 't1');
  const removed = removeNodes(board.root, new Set(['t1']));
  assert.equal(removed, 1);
  assert.equal(auditBoard(board).summary.occluded, 0);
});

test('boardlab: gateway expone proyectos, tableros y export', async () => {
  const { info } = makeProject();
  const { server } = startServer({
    projects: [info],
    config: { port: 0, host: '127.0.0.1' },
    logger: { log() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    let response = await fetch(`${base}/api/projects`);
    assert.equal(response.status, 200);
    const projects = (await response.json()).data;
    assert.equal(projects[0].id, 'demo');
    assert.equal(projects[0].boards, 1);

    response = await fetch(`${base}/api/projects/demo/boards`);
    const listed = (await response.json()).data;
    assert.equal(listed.boards[0].id, 'home');

    response = await fetch(`${base}/`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /id="board"/);

    response = await fetch(`${base}/editor/app.js`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /javascript/);

    response = await fetch(`${base}/api/projects/demo/boards`, {
      method: 'POST',
      body: JSON.stringify({ id: 'nuevo', title: 'Nuevo', page: 'main' }),
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).data.id, 'nuevo');

    response = await fetch(`${base}/api/projects/demo/boards/nuevo`, { method: 'DELETE' });
    assert.equal(response.status, 200);

    response = await fetch(`${base}/api/projects/demo/boards/home`);
    const board = (await response.json()).data;
    assert.equal(board.rev, 1);

    response = await fetch(`${base}/api/projects/demo/boards/home`, {
      method: 'PUT',
      body: JSON.stringify({ ...board, title: 'Nuevo' }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.rev, 2);

    response = await fetch(`${base}/api/projects/demo/export/home?theme=dark`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /data-theme="dark"/);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(info.root, { recursive: true, force: true });
  }
});
