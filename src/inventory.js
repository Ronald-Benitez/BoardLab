'use strict';

const workspaceModule = require('./workspace');

const countNodes = (node) => {
  if (!node) return 0;
  let total = 1;
  for (const child of node.children || []) total += countNodes(child);
  return total;
};

const buildInventory = (projectInfo) => {
  const loaded = workspaceModule.loadWorkspace(projectInfo);
  const pages = new Map();
  for (const entry of loaded.boards) {
    const board = entry.board;
    if (!pages.has(board.page)) pages.set(board.page, []);
    pages.get(board.page).push({
      id: board.id,
      title: board.title || board.id,
      size: board.size,
      rev: board.rev,
      nodes: Math.max(0, countNodes(board.root) - 1),
      interactions: (board.interactions || []).length,
    });
  }
  return {
    project: { id: projectInfo.id, name: projectInfo.name },
    workspace: {
      schema: loaded.workspace.schema,
      themes: Object.keys(loaded.themes),
      defaultTheme: loaded.workspace.defaultTheme,
    },
    pages: [...pages.entries()].map(([id, boards]) => ({
      id,
      title: loaded.workspace.pages.find((page) => page.id === id)?.title || id,
      boards,
    })),
    totals: {
      boards: loaded.boards.length,
      nodes: loaded.boards.reduce(
        (sum, entry) => sum + Math.max(0, countNodes(entry.board.root) - 1),
        0
      ),
      interactions: loaded.boards.reduce(
        (sum, entry) => sum + (entry.board.interactions || []).length,
        0
      ),
    },
  };
};

const renderInventoryMarkdown = (inventory) => {
  const lines = [];
  lines.push(`# Inventario · ${inventory.project.name} (${inventory.project.id})`);
  lines.push('');
  lines.push(`- Schema: ${inventory.workspace.schema}`);
  lines.push(`- Temas: ${inventory.workspace.themes.join(', ')} (por defecto ${inventory.workspace.defaultTheme})`);
  lines.push(`- Tableros: ${inventory.totals.boards}`);
  lines.push(`- Nodos: ${inventory.totals.nodes}`);
  lines.push(`- Interacciones: ${inventory.totals.interactions}`);
  lines.push('');
  for (const page of inventory.pages) {
    lines.push(`## ${page.title} (${page.id})`);
    lines.push('');
    lines.push('| Tablero | Id | Tamaño | Nodos | Interacciones | Rev |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: |');
    for (const board of page.boards) {
      lines.push(
        `| ${board.title.replace(/\|/g, '\\|')} | \`${board.id}\` | ${board.size.w}×${board.size.h} | ${board.nodes} | ${board.interactions} | ${board.rev} |`
      );
    }
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
};

module.exports = {
  buildInventory,
  renderInventoryMarkdown,
  countNodes,
};
