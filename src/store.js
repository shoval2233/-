// Simple JSON-file store for scheduled posts. No database needed.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTS_FILE = process.env.IG_POSTS_FILE || join(__dirname, '..', 'posts.json');

export async function loadPosts() {
  if (!existsSync(POSTS_FILE)) return [];
  const raw = await readFile(POSTS_FILE, 'utf8');
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const parsed = JSON.parse(trimmed);
  if (!Array.isArray(parsed)) {
    throw new Error(`${POSTS_FILE} must contain a JSON array of posts.`);
  }
  return parsed;
}

export async function savePosts(posts) {
  await writeFile(POSTS_FILE, JSON.stringify(posts, null, 2) + '\n', 'utf8');
}

export function postsFilePath() {
  return POSTS_FILE;
}
