#!/usr/bin/env node
// Downloads the latest Instagram posts before dev/build so the access token never reaches the browser.
// Images are stored locally because Instagram CDN URLs expire.
// Output: public/instagram/feed.json + public/instagram/{id}.webp (committed, so the home page keeps its photos without a valid token)
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import sharp from 'sharp';

const LIMIT = 5;
const SIZE = 400;
const TIMEOUT_MS = 15000;
const FACEBOOK_GRAPH = 'https://graph.facebook.com/v27.0';
const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(projectRoot, 'public', 'instagram');
// PUBLIC_* is the legacy name: never read it from src/, or Astro may expose it
const TOKEN_NAMES = ['INSTAGRAM_ACCESS_TOKEN', 'INSTAFEED_ACCESS_TOKEN', 'PUBLIC_INSTAGRAM_ACCESS_TOKEN'];

async function readToken() {
  const sources = [process.env];
  for (const file of ['.env.local', '.env']) {
    try {
      sources.push(parseEnv(await fs.readFile(path.join(projectRoot, file), 'utf-8')));
    } catch {
      // Optional file
    }
  }
  for (const source of sources) {
    for (const name of TOKEN_NAMES) {
      const value = source[name]?.trim();
      if (value) return value;
    }
  }
  return '';
}

async function getJson(endpoint, params) {
  const url = new URL(endpoint);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message || `HTTP ${response.status}`);
  return body;
}

// Instagram Login tokens start with "IG". Unified Login (the only option Meta gives new apps)
// uses graph.facebook.com, where /me is a system user and the account must be looked up.
async function getMediaEndpoint(token) {
  if (token.startsWith('IG')) return 'https://graph.instagram.com/me/media';
  const accounts = await getJson(`${FACEBOOK_GRAPH}/me/assigned_instagram_accounts`, {
    fields: 'id,username',
    access_token: token,
  });
  const id = accounts.data?.[0]?.id;
  if (!id) throw new Error('the token has no Instagram account assigned');
  return `${FACEBOOK_GRAPH}/${id}/media`;
}

async function fetchPosts(token) {
  const body = await getJson(await getMediaEndpoint(token), {
    fields: 'id,caption,media_type,media_url,thumbnail_url,permalink',
    limit: String(LIMIT),
    access_token: token,
  });
  return (body.data ?? []).slice(0, LIMIT);
}

async function savePost(post) {
  const source = post.media_type === 'VIDEO' ? post.thumbnail_url : post.media_url;
  if (!source || !/^\d+$/.test(post.id) || !post.permalink?.startsWith('https://www.instagram.com/')) return null;
  const response = await fetch(source, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`image HTTP ${response.status}`);
  const image = await sharp(Buffer.from(await response.arrayBuffer()))
    .resize(SIZE, SIZE, { fit: 'cover' })
    .webp({ quality: 80 })
    .toBuffer();
  await fs.writeFile(path.join(outputDir, `${post.id}.webp`), image);
  const caption = (post.caption ?? '').replace(/\s+/g, ' ').trim();
  return {
    url: post.permalink,
    image: `/instagram/${post.id}.webp`,
    caption: caption.length > 120 ? `${caption.slice(0, 117)}...` : caption,
  };
}

async function main() {
  const token = await readToken();
  if (!token) {
    console.log('📷 No Instagram token found; the home page will show only the profile link.');
    return;
  }
  try {
    const posts = await fetchPosts(token);
    await fs.mkdir(outputDir, { recursive: true });
    const results = await Promise.allSettled(posts.map(savePost));
    const feed = results.flatMap((result) => (result.status === 'fulfilled' && result.value ? [result.value] : []));
    if (feed.length === 0) throw new Error('no usable posts');
    await fs.writeFile(path.join(outputDir, 'feed.json'), JSON.stringify(feed, null, 2) + '\n', 'utf-8');

    // Drop images from previous runs
    const keep = new Set(['feed.json', ...feed.map((item) => path.basename(item.image))]);
    for (const file of await fs.readdir(outputDir)) {
      if (/^\d+\.webp$/.test(file) && !keep.has(file)) await fs.unlink(path.join(outputDir, file));
    }
    console.log(`📷 Saved ${feed.length} Instagram posts`);
  } catch (error) {
    // Never fail the build because of Instagram; keep the previous feed if there is one
    console.warn(`⚠️  Instagram feed not updated: ${error.message.replaceAll(token, '***')}`);
  }
}

await main();
