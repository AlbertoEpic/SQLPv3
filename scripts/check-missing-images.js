#!/usr/bin/env node

/**
 * Script to check for missing images in content
 * Run with: node scripts/check-missing-images.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, '..');

// Get all markdown files in content directory
function getAllMarkdownFiles(dir) {
  const files = [];
  const items = fs.readdirSync(dir);
  
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    
    if (item === '.obsidian') continue;
    if (stat.isDirectory()) {
      files.push(...getAllMarkdownFiles(fullPath));
    } else if (item.endsWith('.md')) {
      files.push(fullPath);
    }
  }
  
  return files;
}

// Paths are compared with their exact case, as the production server (Linux) does
const publicDir = path.join(projectRoot, 'public');
const directoryCache = new Map();

function fileExists(filePath) {
  const dir = path.dirname(filePath);
  if (!directoryCache.has(dir)) {
    const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    directoryCache.set(dir, new Set(names.map((name) => name.normalize('NFC'))));
  }
  return directoryCache.get(dir).has(path.basename(filePath).normalize('NFC'));
}

// sync-images.js publishes a .webp copy of these formats, so posts may reference either one
const CONVERTIBLE = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif'];

function imageExists(filePath) {
  if (fileExists(filePath)) return true;
  if (!/\.webp$/i.test(filePath)) return false;
  return CONVERTIBLE.some((ext) => fileExists(filePath.replace(/\.webp$/i, ext)));
}

// Blank out code, keeping line breaks so line numbers stay correct
function removeCode(content) {
  return content
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]+`/g, (code) => ' '.repeat(code.length));
}

// Extract image references from markdown content
function extractImageReferences(rawContent) {
  const content = removeCode(rawContent.replace(/\r\n/g, '\n'));
  const images = [];
  const add = (type, src, index) => {
    images.push({ type, src: src.trim(), line: content.substring(0, index).split('\n').length });
  };

  // Markdown images ![alt](src "title"), also with Obsidian brackets: ![alt]([[src]])
  for (const match of content.matchAll(/!\[[^\]]*\]\(((?:[^()\n]|\([^()\n]*\))+)\)/g)) {
    add('markdown', match[1].replace(/\s+["'][^"']*["']\s*$/, ''), match.index);
  }

  // Wikilink images ![[src]]
  for (const match of content.matchAll(/!\[\[([^\]]+)\]\]/g)) add('wikilink', match[1], match.index);

  // Frontmatter covers
  const frontmatter = content.match(/^---\n([\s\S]*?)\n---/)?.[0] ?? '';
  for (const match of frontmatter.matchAll(/^(?:image|heroImage):[ \t]*(\S.*)$/gm)) {
    const src = match[1].trim().replace(/^(["'])(.*)\1$/, '$2');
    if (src) add('frontmatter', src, match.index);
  }

  return images;
}

// Check if image exists
function checkImageExists(imageSrc, filePath) {
  // Remove Obsidian brackets and size (image.jpg|300)
  let imagePath = imageSrc.replace(/^\[\[(.*)\]\]$/, '$1').split('|')[0].trim();

  // External URLs and embedded data are not checked
  if (/^(https?:)?\/\/|^data:/i.test(imagePath)) return { exists: true, path: imagePath };

  imagePath = imagePath.replace(/[?#].*$/, '');
  try {
    imagePath = decodeURIComponent(imagePath);
  } catch {
    // Not an encoded path (e.g. "100%.jpg"): use it as is
  }

  // Audio, video, PDF and note embeds are not images
  if (!/\.(jpe?g|png|gif|webp|svg|bmp|tiff?|avif|ico)$/i.test(imagePath)) return { exists: true, path: imagePath };

  if (imagePath.startsWith('/')) {
    const publicPath = path.join(publicDir, imagePath);
    return { exists: imageExists(publicPath), path: publicPath };
  }

  // Same folder as the file, or the attachments folder of its content type (src/content/{type})
  const contentDir = path.join(projectRoot, 'src', 'content');
  const fileDir = path.dirname(filePath);
  const typeDir = path.join(contentDir, path.relative(contentDir, filePath).split(path.sep)[0]);
  const candidates = [
    path.join(fileDir, imagePath),
    path.join(fileDir, 'attachments', imagePath),
    path.join(typeDir, imagePath),
    path.join(typeDir, 'attachments', imagePath),
  ];
  const found = candidates.find(imageExists);
  return { exists: Boolean(found), path: found ?? candidates[0] };
}

// Main function
function main() {
  console.log('🔍 Checking for missing images...\n');
  
  const contentDir = path.join(projectRoot, 'src', 'content');
  // Files directly in src/content are vault notes, not published pages
  const markdownFiles = getAllMarkdownFiles(contentDir).filter((file) => path.dirname(file) !== contentDir);
  
  let totalImages = 0;
  let missingImages = 0;
  const missingImageDetails = [];
  
  for (const filePath of markdownFiles) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const images = extractImageReferences(content);
    const isDraft = /^---\r?\n(?:(?!---).*\r?\n)*?draft:\s*true\b/.test(content);
    
    for (const image of images) {
      totalImages++;
      const result = checkImageExists(image.src, filePath);
      
      if (!result.exists) {
        missingImages++;
        const relativePath = path.relative(projectRoot, filePath);
        missingImageDetails.push({
          file: relativePath,
          line: image.line,
          type: image.type,
          isDraft,
          src: image.src,
          expectedPath: result.path
        });
      }
    }
  }
  
  // Report results
  console.log(`📊 Summary:`);
  console.log(`   Total images: ${totalImages}`);
  const inDrafts = missingImageDetails.filter((detail) => detail.isDraft).length;
  console.log(`   Missing images: ${missingImages} (${inDrafts} in drafts)`);
  console.log(`   Found images: ${totalImages - missingImages}\n`);
  
  if (missingImages > 0) {
    console.log('❌ Missing images:');
    for (const detail of missingImageDetails) {
      console.log(`   ${detail.file}:${detail.line} (${detail.type})${detail.isDraft ? ' [draft, not published]' : ''}`);
      console.log(`     ${detail.src}`);
      console.log(`     Expected: ${detail.expectedPath}\n`);
    }
    
    console.log('💡 Tips:');
    console.log('   - In development mode, missing images will show placeholder images');
    console.log('   - Check if images are in the correct folder for folder-based posts');
    console.log('   - Verify image paths match exactly (case-sensitive)');
    console.log('   - For Obsidian wikilinks, ensure the image exists in the same folder');
  } else {
    console.log('✅ All images found!');
  }
}

main();
