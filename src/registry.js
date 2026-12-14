'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { BoardLabError, ensureDir, readJson, writeJsonAtomic } = require('./util');
const project = require('./project');

const SCHEMA = 1;

const dataHome = () =>
  path.resolve(
    process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share')
  );

const registryDir = () => path.join(dataHome(), 'boardlab');
const registryFile = () => path.join(registryDir(), 'projects.json');

const empty = () => ({ schema: SCHEMA, projects: {} });

const load = () => {
  const raw = readJson(registryFile(), null);
  if (!raw || typeof raw !== 'object') return empty();
  return {
    schema: SCHEMA,
    projects: raw.projects && typeof raw.projects === 'object' ? raw.projects : {},
  };
};

const save = (registry) => {
  ensureDir(registryDir());
  writeJsonAtomic(registryFile(), { schema: SCHEMA, projects: registry.projects }, {
    backup: true,
  });
  return registry;
};

const register = (root) => {
  const resolvedRoot = path.resolve(root);
  const info = project.projectInfo(resolvedRoot);
  const registry = load();
  const collision = Object.values(registry.projects).find(
    (entry) => entry.id === info.id && path.resolve(entry.root) !== resolvedRoot
  );
  if (collision) {
    throw new BoardLabError(
      'PROJECT_ID_CONFLICT',
      `El id "${info.id}" ya lo usa ${collision.root}.`
    );
  }
  registry.projects[info.id] = {
    id: info.id,
    name: info.name,
    root: resolvedRoot,
    updatedAt: new Date().toISOString(),
  };
  save(registry);
  return info;
};

const list = () => {
  const registry = load();
  const result = [];
  for (const entry of Object.values(registry.projects)) {
    const resolvedRoot = path.resolve(entry.root);
    if (!fs.existsSync(project.manifestPath(resolvedRoot))) continue;
    try {
      result.push(project.projectInfo(resolvedRoot));
    } catch {
      // Ignora manifiestos rotos en el índice.
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
};

const find = (idOrPath) => {
  if (!idOrPath) return null;
  const maybePath = path.resolve(String(idOrPath));
  if (fs.existsSync(project.manifestPath(maybePath))) {
    return project.projectInfo(maybePath);
  }
  const entry = load().projects[idOrPath];
  if (!entry) return null;
  const resolvedRoot = path.resolve(entry.root);
  if (!fs.existsSync(project.manifestPath(resolvedRoot))) return null;
  return project.projectInfo(resolvedRoot);
};

const remove = (id) => {
  const registry = load();
  if (!registry.projects[id]) {
    throw new BoardLabError('PROJECT_NOT_FOUND', `No hay proyecto "${id}".`);
  }
  delete registry.projects[id];
  save(registry);
  return true;
};

const defaultProject = () => list()[0] || null;

module.exports = {
  SCHEMA,
  dataHome,
  registryDir,
  registryFile,
  load,
  save,
  register,
  list,
  find,
  remove,
  defaultProject,
};
