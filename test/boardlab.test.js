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
