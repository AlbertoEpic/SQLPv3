#!/usr/bin/env node
// Downloads the latest YouTube videos before dev/build. YouTube's feed fails now and then,
// so it is retried and the last good result is kept.
// Output: public/youtube/feed.json (committed, so the home page keeps its videos when YouTube fails)
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHANNEL_ID = 'UCWB8R8yorwPLJPMwVQdB4Hw'; // @AlbertoEpic
const LIMIT = 3;
const ROUNDS = 3;
const TIMEOUT_MS = 15000;
// The channel's uploads playlist has the same ID with the UU prefix
const FEEDS = [
  `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`,
  `https://www.youtube.com/feeds/videos.xml?playlist_id=${CHANNEL_ID.replace(/^UC/, 'UU')}`,
];
const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputFile = path.join(projectRoot, 'public', 'youtube', 'feed.json');

const decodeXml = (text) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&(?:apos|#39);/g, "'")
    .replace(/&amp;/g, '&');

function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
    .flatMap(([, entry]) => {
      const id = entry.match(/<yt:videoId>([\w-]+)<\/yt:videoId>/)?.[1];
      if (!id) return [];
      const title = decodeXml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() || 'Vídeo de YouTube');
      const link = entry.match(/<link\s+rel="alternate"[^>]*href="(https:\/\/www\.youtube\.com\/[^"]+)"/)?.[1];
      return [{
        title,
        url: link ? decodeXml(link) : `https://www.youtube.com/watch?v=${id}`,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      }];
    })
    .slice(0, LIMIT);
}

async function fetchVideos() {
  let lastError;
  for (let round = 0; round < ROUNDS; round++) {
    if (round > 0) await new Promise((resolve) => setTimeout(resolve, 2000 * round));
    for (const url of FEEDS) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const videos = parseFeed(await response.text());
        if (videos.length === 0) throw new Error('no videos in the feed');
        return videos;
      } catch (error) {
        lastError = error;
      }
    }
  }
  throw lastError;
}

try {
  const videos = await fetchVideos();
  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, JSON.stringify(videos, null, 2) + '\n', 'utf-8');
  console.log(`📺 Saved ${videos.length} YouTube videos`);
} catch (error) {
  // Never fail the build because of YouTube; keep the previous feed
  console.warn(`⚠️  YouTube feed not updated: ${error.message}`);
}
