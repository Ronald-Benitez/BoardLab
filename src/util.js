'use strict';

const fs = require('node:fs');
const path = require('node:path');

class BoardLabError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = 'BoardLabError';
    this.code = code;
    this.detail = options.detail || null;
    this.exitCode = options.exitCode ?? 1;
  }
}

const ensureDir = (dir) => {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const readJson = (file, fallback = null) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
};

const writeJsonAtomic = (file, value, options = {}) => {
  ensureDir(path.dirname(file));
  const body = `${JSON.stringify(value, null, 2)}\n`;
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  if (options.backup && fs.existsSync(file)) {
    fs.copyFileSync(file, `${file}.bak`);
  }
  fs.writeFileSync(temporary, body, 'utf8');
  fs.renameSync(temporary, file);
  return file;
};

const nowIso = () => new Date().toISOString();

module.exports = {
  BoardLabError,
  ensureDir,
  readJson,
  writeJsonAtomic,
  nowIso,
};
