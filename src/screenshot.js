'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const { BoardLabError, ensureDir } = require('./util');
const workspaceModule = require('./workspace');
const { exportBoard } = require('./export');

const candidates = [
  process.env.BOARD_LAB_CHROMIUM,
  'chromium-browser',
  'chromium',
  'google-chrome',
  'google-chrome-stable',
].filter(Boolean);

const findBrowser = () => {
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (probe.status === 0) return candidate;
  }
  throw new BoardLabError(
    'BROWSER_NOT_FOUND',
    'No se encontró Chromium para capturas.',
    { detail: 'Instala chromium o define BOARD_LAB_CHROMIUM.' }
  );
};

const screenshotBoard = (projectInfo, boardId, options = {}) => {
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const entry = loaded.boards.find((item) => item.board.id === boardId);
  if (!entry) {
    throw new BoardLabError('BOARD_NOT_FOUND', `No existe el tablero ${boardId}.`);
  }
  const theme = options.theme || loaded.workspace.defaultTheme;
  if (!loaded.themes[theme]) {
    throw new BoardLabError('THEME_NOT_FOUND', `No existe el tema ${theme}.`);
  }
  const browser = findBrowser();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'boardlab-shot-'));
  try {
    const htmlFile = path.join(temp, 'board.html');
    const html = exportBoard(projectInfo, boardId, { theme, bare: true });
    fs.writeFileSync(htmlFile, html, 'utf8');
    const out = path.resolve(
      options.out || path.join('shots', `${boardId}-${theme}.png`)
    );
    ensureDir(path.dirname(out));
    const width = entry.board.size.w;
    const height = entry.board.size.h;
    execFileSync(
      browser,
      [
        '--headless',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--hide-scrollbars',
        `--window-size=${width},${height}`,
        `--screenshot=${out}`,
        `file://${htmlFile}`,
      ],
      { stdio: 'pipe', timeout: 60000 }
    );
    if (!fs.existsSync(out)) {
      throw new BoardLabError('SCREENSHOT_FAILED', 'Chromium no generó la captura.');
    }
    return {
      board: boardId,
      theme,
      path: out,
      width,
      height,
      bytes: fs.statSync(out).size,
    };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

const captureApp = (serial, out) => {
  const target = path.resolve(out);
  ensureDir(path.dirname(target));
  const buffer = execFileSync(
    'adb',
    ['-s', serial, 'exec-out', 'screencap', '-p'],
    { maxBuffer: 64 * 1024 * 1024 }
  );
  fs.writeFileSync(target, buffer);
  return { serial, path: target, bytes: buffer.length };
};

module.exports = {
  findBrowser,
  screenshotBoard,
  captureApp,
};
