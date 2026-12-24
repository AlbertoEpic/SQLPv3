#!/usr/bin/env node
// Creates smaller WebP versions of the images in public/ so phones don't download full-size photos.
// Runs after sync-images.js. Output: public/responsive/** (gitignored) and an index of widths
// that src/utils/responsive-images.ts reads to build srcset. Originals are never modified.
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WIDTHS = [240, 480, 800, 1200, 1600];
const FOLDERS = ['posts', 'pages', 'projects', 'docs', 'special'];
const FILES = ['banner-ntp-home.png', 'banner-webcams.png', 'Webcams en paisajes alpinos.png'];
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const outputDir = path.join(publicDir, 'responsive');
const indexPath = path.join(root, 'node_modules', '.cache', 'responsive-images.json');

const exists = (file) => fs.access(file).then(() => true, () => false);

async function listFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  return entries.filter((entry) => entry.isFile())
    .map((entry) => path.relative(publicDir, path.join(entry.parentPath, entry.name)).replace(/\\/g, '/'));
}

async function processImage(file, previous) {
  const source = path.join(publicDir, file);
  const { mtimeMs, size } = await fs.stat(source);
  const outputFor = (width) => path.join(outputDir, `${file}-${width}.webp`);

  if (previous?.mtimeMs === mtimeMs && previous.size === size) {
    const present = await Promise.all(previous.variants.map((width) => exists(outputFor(width))));
    if (present.every(Boolean)) return { entry: previous, created: 0 };
  }

  const { width: original, pages = 1 } = await sharp(source).metadata();
  const variants = [];
  if (pages === 1) {
    await fs.mkdir(path.dirname(outputFor(0)), { recursive: true });
    for (const width of WIDTHS) {
      // Skip sizes too close to the original, but always cap very large photos
      if (width > original * 0.8 && !(width === WIDTHS.at(-1) && original > width)) continue;
      const data = await sharp(source).resize({ width }).webp({ quality: 80 }).toBuffer();
      if (data.length >= size) continue;
      await fs.writeFile(outputFor(width), data);
      variants.push(width);
    }
  }
  return { entry: { mtimeMs, size, width: original, variants }, created: variants.length };
}

const previousIndex = await fs.readFile(indexPath, 'utf8').then(JSON.parse).catch(() => ({}));
const files = [
  ...(await Promise.all(FOLDERS.map((folder) => listFiles(path.join(publicDir, folder))))).flat()
    .filter((file) => file.toLowerCase().endsWith('.webp')),
  ...FILES,
];
const index = {};
let created = 0;
const queue = [...files];

await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => {
  let file;
  while ((file = queue.shift())) {
    try {
      const result = await processImage(file, previousIndex[file]);
      index[file] = result.entry;
      created += result.created;
    } catch (error) {
      // The page falls back to the original image
      console.warn(`⚠️  No responsive versions for ${file}: ${error.message}`);
    }
  }
}));

// Remove versions of images that no longer exist
const expected = new Set(Object.entries(index)
  .flatMap(([file, { variants }]) => variants.map((width) => `responsive/${file}-${width}.webp`)));
for (const file of await listFiles(outputDir)) {
  if (!expected.has(file)) await fs.unlink(path.join(publicDir, file));
}

await fs.mkdir(path.dirname(indexPath), { recursive: true });
await fs.writeFile(indexPath, JSON.stringify(index));
console.log(`🖼️  Responsive images: ${expected.size} versions of ${files.length} images (${created} new)`);
