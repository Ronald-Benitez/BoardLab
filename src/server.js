'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError } = require('./util');
const workspaceModule = require('./workspace');
const { exportBoard } = require('./export');
const workModule = require('./work');
const PACKAGE = require('../package.json');

const WEB_DIR = path.join(__dirname, '..', 'editor');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const STATUS_BY_CODE = {
  PROJECT_NOT_FOUND: 404,
  PROJECT_MANIFEST_INVALID: 422,
  WORKSPACE_NOT_FOUND: 404,
  THEME_NOT_FOUND: 404,
  BOARD_NOT_FOUND: 404,
  BOARDS_NOT_FOUND: 404,
  VALIDATION_ERROR: 422,
  REV_CONFLICT: 409,
  WORK_ACTIVE: 409,
  WORK_NOT_ACTIVE: 409,
  NODE_NOT_FOUND: 404,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
};

const statusFor = (code) => STATUS_BY_CODE[code] || 500;

const sendJson = (res, status, payload) => {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
};

const sendError = (res, error) => {
  const code = error instanceof BoardLabError ? error.code : 'INTERNAL_ERROR';
  sendJson(res, statusFor(code), {
    ok: false,
    error: {
      code,
      message: error.message || 'Error interno.',
      detail: error.detail || null,
    },
  });
};

const readBody = (req, limit = 2 * 1024 * 1024) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new BoardLabError('BAD_REQUEST', 'El cuerpo es demasiado grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new BoardLabError('BAD_REQUEST', 'El cuerpo no es JSON válido.'));
      }
    });
    req.on('error', reject);
  });

const serveStatic = (res, file) => {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return false;
  }
  const extension = path.extname(file).toLowerCase();
  const body = fs.readFileSync(file);
  res.writeHead(200, {
    'Content-Type': MIME[extension] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
  return true;
};

const projectSummary = (entry) => ({
  id: entry.id,
  name: entry.name,
  root: entry.root,
  workspace: entry.workspace,
  manifest: entry.manifest,
});

const startServer = ({ projects = [], config = {}, logger = console } = {}) => {
  const projectList = projects;
  const findProject = (id) =>
    projectList.find(
      (entry) =>
        entry.id === id ||
        (entry.root && path.resolve(entry.root) === path.resolve(String(id)))
    ) || null;

  const handle = async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(url.pathname);
    logger.log?.(`[http] ${req.method} ${pathname}`);

    try {
      if (pathname === '/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'boardlab',
          version: PACKAGE.version,
        });
      }

      if (pathname === '/api/config') {
        return sendJson(res, 200, {
          ok: true,
          version: PACKAGE.version,
          port: config.port || 8788,
          host: config.host || '127.0.0.1',
          projects: projectList.map((entry) => ({ id: entry.id, name: entry.name })),
        });
      }

      if (pathname === '/' && req.method === 'GET') {
        const editorIndex = path.join(WEB_DIR, 'index.html');
        if (serveStatic(res, editorIndex)) return;
        const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BoardLab</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;background:#101418;color:#e6edf3}code{background:#1e252d;padding:.1rem .3rem;border-radius:4px}a{color:#45adbf}li{margin:.4rem 0}</style>
</head><body><h1>BoardLab</h1><p>Gateway local de diseño. Proyectos registrados:</p>
<ul>${projectList
          .map(
            (entry) =>
              `<li><strong>${entry.name}</strong> <code>${entry.id}</code><br>${entry.root}<br><a href="/api/projects/${encodeURIComponent(
                entry.id
              )}/boards">/api/projects/${entry.id}/boards</a></li>`
          )
          .join('')}</ul>
<p>API: <code>/api/projects/:id/boards</code> · <code>/api/projects/:id/export/:board</code></p>
</body></html>`;
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': Buffer.byteLength(html),
          'Cache-Control': 'no-store',
        });
        return res.end(html);
      }

      if (pathname.startsWith('/editor/') && req.method === 'GET') {
        const relative = pathname.slice('/editor/'.length);
        const file = path.resolve(WEB_DIR, relative);
        if (file.startsWith(WEB_DIR) && serveStatic(res, file)) return;
      }

      if (pathname === '/api/projects' && req.method === 'GET') {
        const data = projectList.map((entry) => {
          let boards = 0;
          let themes = [];
          try {
            const listed = workspaceModule.listBoards(entry);
            boards = listed.boards.length;
            themes = listed.workspace.themes;
          } catch {
            // Proyecto sin workspace válido: se muestra igualmente.
          }
          return { ...projectSummary(entry), boards, themes };
        });
        return sendJson(res, 200, { ok: true, data });
      }

      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)(\/.*)?$/);
      if (projectMatch) {
        const entry = findProject(projectMatch[1]);
        if (!entry) {
          throw new BoardLabError(
            'PROJECT_NOT_FOUND',
            `No hay proyecto "${projectMatch[1]}" en este gateway.`
          );
        }
        const rest = projectMatch[2] || '/';

        if (rest === '/' && req.method === 'GET') {
          const listed = workspaceModule.listBoards(entry);
          return sendJson(res, 200, { ok: true, data: { ...projectSummary(entry), ...listed } });
        }

        if (rest === '/themes' && req.method === 'GET') {
          const loaded = workspaceModule.loadWorkspace(entry);
          return sendJson(res, 200, {
            ok: true,
            data: {
              defaultTheme: loaded.workspace.defaultTheme,
              themes: loaded.themes,
            },
          });
        }

        if (rest === '/components' && req.method === 'GET') {
          const loaded = workspaceModule.loadWorkspace(entry);
          return sendJson(res, 200, { ok: true, data: loaded.components });
        }

        if (rest === '/boards' && req.method === 'GET') {
          const listed = workspaceModule.listBoards(entry);
          return sendJson(res, 200, { ok: true, data: listed });
        }

        if (rest === '/boards' && req.method === 'POST') {
          const body = await readBody(req);
          const created = workspaceModule.createBoard(entry, body);
          return sendJson(res, 201, { ok: true, data: created.board });
        }

        const boardMatch = rest.match(/^\/boards\/([^/]+)$/);
        if (boardMatch) {
          const boardId = boardMatch[1];
          if (req.method === 'GET') {
            const found = workspaceModule.getBoard(entry, boardId);
            return sendJson(res, 200, { ok: true, data: found.board });
          }
          if (req.method === 'PUT') {
            const body = await readBody(req);
            const expectedRev =
              body.rev !== undefined
                ? body.rev
                : url.searchParams.get('rev') !== null
                  ? Number(url.searchParams.get('rev'))
                  : null;
            const saved = workspaceModule.saveBoard(entry, body, expectedRev);
            return sendJson(res, 200, { ok: true, data: saved });
          }
          if (req.method === 'DELETE') {
            const deleted = workspaceModule.deleteBoard(entry, boardId);
            return sendJson(res, 200, { ok: true, data: deleted });
          }
        }

        if (rest === '/work' && req.method === 'GET') {
          return sendJson(res, 200, { ok: true, data: workModule.workStatus(entry) });
        }

        if (rest === '/work/start' && req.method === 'POST') {
          const body = await readBody(req);
          const started = workModule.startWork(entry, body);
          return sendJson(res, 201, { ok: true, data: started });
        }

        if (rest === '/work/stop' && req.method === 'POST') {
          return sendJson(res, 200, { ok: true, data: workModule.stopWork(entry) });
        }

        if (rest === '/work/focus') {
          if (req.method === 'POST') {
            const body = await readBody(req);
            const focused = workModule.focusWork(entry, body);
            return sendJson(res, 200, { ok: true, data: focused });
          }
          if (req.method === 'DELETE') {
            return sendJson(res, 200, { ok: true, data: workModule.focusWork(entry, { clear: true }) });
          }
        }

        if (rest === '/work/diff' && req.method === 'GET') {
          const boardId = url.searchParams.get('board') || null;
          return sendJson(res, 200, { ok: true, data: workModule.workDiff(entry, boardId) });
        }

        const workDiffMatch = rest.match(/^\/work\/diff\/([^/]+)$/);
        if (workDiffMatch && req.method === 'GET') {
          return sendJson(res, 200, { ok: true, data: workModule.workDiff(entry, workDiffMatch[1]) });
        }

        const workBaseMatch = rest.match(/^\/work\/base\/([^/]+)$/);
        if (workBaseMatch && req.method === 'GET') {
          return sendJson(res, 200, { ok: true, data: workModule.baseBoard(entry, workBaseMatch[1]) });
        }

        const exportMatch = rest.match(/^\/export\/([^/]+)$/);
        if (exportMatch && req.method === 'GET') {
          const html = exportBoard(entry, exportMatch[1], {
            theme: url.searchParams.get('theme') || undefined,
          });
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Length': Buffer.byteLength(html),
            'Cache-Control': 'no-store',
          });
          return res.end(html);
        }
      }

      throw new BoardLabError('NOT_FOUND', `Ruta no encontrada: ${pathname}`);
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendError(res, error);
    }
  };

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => sendError(res, error));
  });

  return { server, config, projects: projectList };
};

module.exports = {
  startServer,
  projectSummary,
  MIME,
  statusFor,
};
