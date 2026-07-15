#!/usr/bin/env node
// Add a scheduled post from the command line.
//
// Usage:
//   npm run add -- --image "https://.../photo.jpg" --caption "Hello!" --at "2026-07-20T18:00:00"
//   npm run add -- --video "https://.../clip.mp4" --caption "Reel time" --at "2026-07-20T18:00"
import { loadEnv } from './env.js';
import { loadPosts, savePosts, postsFilePath } from './store.js';

loadEnv();

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith('--')) {
      args[key.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

if (!args.at || (!args.image && !args.video)) {
  console.error('Usage: npm run add -- --image <url> --caption <text> --at <ISO datetime>');
  console.error('   or: npm run add -- --video <url> --caption <text> --at <ISO datetime>');
  process.exit(1);
}

const when = new Date(args.at);
if (Number.isNaN(when.getTime())) {
  console.error(`Invalid --at datetime: "${args.at}". Use e.g. 2026-07-20T18:00:00`);
  process.exit(1);
}

const posts = await loadPosts();
const id = args.id || `post-${Date.now()}`;

posts.push({
  id,
  caption: args.caption || '',
  imageUrl: args.image || undefined,
  videoUrl: args.video || undefined,
  mediaType: args.video ? 'REELS' : undefined,
  scheduledFor: when.toISOString(),
  status: 'pending',
});

await savePosts(posts);
console.log(`✅ Scheduled post "${id}" for ${when.toISOString()}`);
console.log(`   Saved to ${postsFilePath()}`);
