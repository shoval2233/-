#!/usr/bin/env node
// List all scheduled posts and their status.
import { loadPosts } from './store.js';

const posts = await loadPosts();

if (posts.length === 0) {
  console.log('No posts scheduled yet. Add one with:  npm run add -- --image <url> --caption <text> --at <datetime>');
  process.exit(0);
}

const statusIcon = { pending: '🕒', published: '✅', error: '❌' };

for (const post of posts) {
  const icon = statusIcon[post.status] || '❔';
  const media = post.videoUrl ? '🎬 video' : '🖼️  image';
  console.log(`${icon}  ${post.id}`);
  console.log(`    when:    ${post.scheduledFor}`);
  console.log(`    media:   ${media}`);
  console.log(`    caption: ${(post.caption || '').slice(0, 60)}`);
  if (post.status === 'error') console.log(`    error:   ${post.error}`);
  if (post.instagramMediaId) console.log(`    ig id:   ${post.instagramMediaId}`);
  console.log('');
}
