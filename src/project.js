'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError, ensureDir, readJson, writeJsonAtomic } = require('./util');

const MANIFEST_DIR = '.devtools';
const MANIFEST_FILE = 'project.json';
const MANIFEST_RELATIVE = path.join(MANIFEST_DIR, MANIFEST_FILE);
const STATE_RELATIVE = path.join('.devtools', 'local', 'boardlab');
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

const slugify = (value) => {
  const slug = String(value || 'project')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[._-]{2,}/g, '-')
    .slice(0, 64);
  return slug || 'project';
};

const manifestPath = (root) => path.join(root, MANIFEST_RELATIVE);
const stateDir = (root) => path.join(root, STATE_RELATIVE);

const findProjectRoot = (start = process.cwd()) => {
  let current = path.resolve(start);
  const { root } = path.parse(current);
  for (;;) {
    if (fs.existsSync(manifestPath(current))) return current;
    if (current === root) return null;
    current = path.dirname(current);
  }
};

const defaultManifest = (root, overrides = {}) => {
  const name = overrides.name || path.basename(root) || 'project';
  return {
    schema: 1,
    id: overrides.id || slugify(name),
    name,
    builds: {
      dirs: ['dist/apk-local'],
      packages: [],
    },
    design: {
      workspace: overrides.workspace || 'design/boardlab',
    },
  };
};

const normalizeManifest = (raw, root) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BoardLabError(
      'PROJECT_MANIFEST_INVALID',
      `El manifiesto de ${root} no es un objeto JSON.`
    );
  }
  if (raw.schema !== 1) {
    throw new BoardLabError(
      'PROJECT_MANIFEST_INVALID',
      `El manifiesto de ${root} usa schema ${raw.schema}; se esperaba 1.`
    );
  }
  const defaults = defaultManifest(root);
  const id = raw.id || defaults.id;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    throw new BoardLabError(
      'PROJECT_MANIFEST_INVALID',
      `El id de proyecto "${id}" no es válido.`
    );
  }
  const design = raw.design && typeof raw.design === 'object' ? raw.design : {};
  const builds = raw.builds && typeof raw.builds === 'object' ? raw.builds : {};
  return {
    ...raw,
    schema: 1,
    id,
    name: raw.name || defaults.name,
    builds: {
      dirs: Array.isArray(builds.dirs) ? builds.dirs : defaults.builds.dirs,
      packages: Array.isArray(builds.packages) ? builds.packages : [],
    },
    design: {
      workspace: design.workspace || defaults.design.workspace,
    },
  };
};

const readManifest = (root) => {
  const file = manifestPath(root);
  if (!fs.existsSync(file)) {
    throw new BoardLabError(
      'PROJECT_NOT_FOUND',
      `No hay manifiesto de proyecto en ${root}.`,
      { detail: `Crea ${MANIFEST_RELATIVE} con "boardlab project init".` }
    );
  }
  const raw = readJson(file, null);
  if (!raw) {
    throw new BoardLabError('PROJECT_MANIFEST_INVALID', `No se pudo leer ${file}.`);
  }
  return normalizeManifest(raw, root);
};

const writeManifest = (root, manifest) => {
  ensureDir(root);
  writeJsonAtomic(manifestPath(root), manifest, { backup: true });
  return manifest;
};

const updateManifest = (root, patch = {}) => {
  const existing = fs.existsSync(manifestPath(root))
    ? readManifest(root)
    : defaultManifest(root);
  const next = {
    ...existing,
    ...patch,
    schema: 1,
    builds: { ...existing.builds, ...(patch.builds || {}) },
    design: { ...existing.design, ...(patch.design || {}) },
  };
  return writeManifest(root, normalizeManifest(next, root));
};

const initManifest = (root, overrides = {}) => {
  if (fs.existsSync(manifestPath(root))) {
    return updateManifest(root, {
      ...(overrides.id ? { id: overrides.id } : {}),
      ...(overrides.name ? { name: overrides.name } : {}),
      ...(overrides.workspace ? { design: { workspace: overrides.workspace } } : {}),
    });
  }
  return writeManifest(root, normalizeManifest(defaultManifest(root, overrides), root));
};

const projectInfo = (root) => {
  const resolvedRoot = path.resolve(root);
  const manifest = readManifest(resolvedRoot);
  return {
    id: manifest.id,
    name: manifest.name,
    root: resolvedRoot,
    manifest,
    workspace: path.resolve(resolvedRoot, manifest.design.workspace),
    stateDir: stateDir(resolvedRoot),
  };
};

const ensureStateDir = (root) => {
  const dir = stateDir(root);
  ensureDir(dir);
  return dir;
};

module.exports = {
  MANIFEST_DIR,
  MANIFEST_FILE,
  MANIFEST_RELATIVE,
  STATE_RELATIVE,
  slugify,
  manifestPath,
  stateDir,
  findProjectRoot,
  readManifest,
  writeManifest,
  updateManifest,
  initManifest,
  projectInfo,
  ensureStateDir,
  defaultManifest,
  normalizeManifest,
};
