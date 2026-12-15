'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { BoardLabError, ensureDir } = require('./util');
const png = require('./png');
const { screenshotBoard, captureApp } = require('./screenshot');

const resizeNearest = (image, width, height) => {
  if (image.width === width && image.height === height) return image;
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(image.height - 1, Math.floor((y * image.height) / height));
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.floor((x * image.width) / width));
      const from = (sourceY * image.width + sourceX) * 4;
      const to = (y * width + x) * 4;
      image.data.copy(data, to, from, from + 4);
    }
  }
  return { width, height, data };
};

const cropImage = (image, crop) => {
  const x = Math.max(0, Math.min(image.width - 1, Math.floor(crop.x)));
  const y = Math.max(0, Math.min(image.height - 1, Math.floor(crop.y)));
  const w = Math.max(1, Math.min(image.width - x, Math.floor(crop.w)));
  const h = Math.max(1, Math.min(image.height - y, Math.floor(crop.h)));
  const data = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row += 1) {
    const from = ((y + row) * image.width + x) * 4;
    image.data.copy(data, row * w * 4, from, from + w * 4);
  }
  return { width: w, height: h, data };
};

const compareImages = (boardBuffer, appBuffer, options = {}) => {
  const board = png.decode(boardBuffer);
  const rawApp = png.decode(appBuffer);
  const appOriginal = options.appCrop ? cropImage(rawApp, options.appCrop) : rawApp;
  const threshold = options.threshold ?? 0.1;
  const limit = threshold * 255;
  const fit = options.fit === undefined ? 'width' : options.fit;
  let app = appOriginal;
  if (fit === 'width') {
    const targetHeight = Math.max(1, Math.round((appOriginal.height * board.width) / appOriginal.width));
    app = resizeNearest(appOriginal, board.width, targetHeight);
  } else if (fit === 'stretch') {
    app = resizeNearest(appOriginal, board.width, board.height);
  }
  const width = board.width;
  const height = board.height;
  const compareWidth = Math.min(board.width, app.width);
  const compareHeight = Math.min(board.height, app.height);
  const diffImage = {
    width,
    height,
    data: Buffer.alloc(width * height * 4),
  };
  let different = 0;
  let total = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const boardPixel = board.data.subarray(index, index + 4);
      let isDifferent = false;
      let compared = false;
      if (x < compareWidth && y < compareHeight) {
        const appIndex = (y * app.width + x) * 4;
        const appPixel = app.data.subarray(appIndex, appIndex + 4);
        const diff = Math.max(
          Math.abs(boardPixel[0] - appPixel[0]),
          Math.abs(boardPixel[1] - appPixel[1]),
          Math.abs(boardPixel[2] - appPixel[2]),
          Math.abs(boardPixel[3] - appPixel[3])
        );
        isDifferent = diff > limit;
        compared = true;
        total += 1;
      }
      if (isDifferent) {
        different += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        diffImage.data[index] = 224;
        diffImage.data[index + 1] = 60;
        diffImage.data[index + 2] = 60;
        diffImage.data[index + 3] = 255;
      } else {
        const gray = Math.round(
          0.3 * boardPixel[0] + 0.59 * boardPixel[1] + 0.11 * boardPixel[2]
        );
        const dim = compared ? Math.round(gray * 0.35 + 150) : 60;
        diffImage.data[index] = dim;
        diffImage.data[index + 1] = dim;
        diffImage.data[index + 2] = dim;
        diffImage.data[index + 3] = 255;
      }
    }
  }
  return {
    width,
    height,
    boardSize: { w: board.width, h: board.height },
    appSize: { w: appOriginal.width, h: appOriginal.height },
    fit,
    scaled: app.width !== appOriginal.width || app.height !== appOriginal.height,
    compareSize: { w: compareWidth, h: compareHeight },
    totalPixels: total,
    differentPixels: different,
    percentage: total > 0 ? (different / total) * 100 : 100,
    boundingBox:
      maxX >= 0
        ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
        : null,
    threshold,
    diffPng: png.encode(diffImage),
  };
};

const runParity = (projectInfo, boardId, options = {}) => {
  const outDir = path.resolve(options.outDir || path.join('shots', 'parity', boardId));
  ensureDir(outDir);
  let boardPath = options.boardImage ? path.resolve(options.boardImage) : null;
  let appPath = options.appImage ? path.resolve(options.appImage) : null;
  if (!boardPath) {
    const shot = screenshotBoard(projectInfo, boardId, {
      theme: options.theme,
      out: path.join(outDir, 'board.png'),
    });
    boardPath = shot.path;
  }
  if (!appPath) {
    if (!options.serial) {
      throw new BoardLabError(
        'PAG_APP_IMAGE_REQUIRED',
        'Falta --serial o --app-image para la captura de la app.'
      );
    }
    const shot = captureApp(options.serial, path.join(outDir, 'app.png'));
    appPath = shot.path;
  }
  const report = compareImages(
    fs.readFileSync(boardPath),
    fs.readFileSync(appPath),
    { threshold: options.threshold, fit: options.fit, appCrop: options.appCrop }
  );
  const diffPath = path.join(outDir, 'diff.png');
  fs.writeFileSync(diffPath, report.diffPng);
  const { diffPng, ...summary } = report;
  const full = {
    board: boardId,
    theme: options.theme || null,
    boardImage: boardPath,
    appImage: appPath,
    diffImage: diffPath,
    ...summary,
    checkedAt: new Date().toISOString(),
  };
  const reportPath = path.join(outDir, 'report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(full, null, 2)}\n`);
  return { ...full, report: reportPath };
};

module.exports = {
  resizeNearest,
  compareImages,
  runParity,
};
