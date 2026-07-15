// Polling scheduler: every minute, publish any post whose scheduledFor time
// has arrived and that is still "pending".
import { loadPosts, savePosts } from './store.js';
import { publishPost } from './instagram.js';

const CHECK_INTERVAL_MS = 60 * 1000; // check once per minute

function isDue(post, now) {
  if (post.status && post.status !== 'pending') return false;
  const when = new Date(post.scheduledFor).getTime();
  if (Number.isNaN(when)) {
    console.warn(`⚠️  Post "${post.id}" has an invalid scheduledFor value — skipping.`);
    return false;
  }
  return when <= now;
}

async function runOnce() {
  const posts = await loadPosts();
  const now = Date.now();
  let changed = false;

  for (const post of posts) {
    if (!isDue(post, now)) continue;

    try {
      console.log(`⏫ Publishing "${post.id}" (scheduled for ${post.scheduledFor})...`);
      const result = await publishPost({
        imageUrl: post.imageUrl,
        videoUrl: post.videoUrl,
        caption: post.caption,
        mediaType: post.mediaType,
      });
      post.status = 'published';
      post.publishedAt = new Date().toISOString();
      post.instagramMediaId = result.id;
      console.log(`✅ Published "${post.id}" → media id ${result.id}`);
    } catch (err) {
      post.status = 'error';
      post.error = err.message;
      console.error(`❌ Failed to publish "${post.id}": ${err.message}`);
    }
    changed = true;
  }

  if (changed) await savePosts(posts);
}

export async function startScheduler() {
  console.log('📅 Instagram scheduler started. Checking every minute for due posts.');
  console.log('   Press Ctrl+C to stop.\n');

  await runOnce();
  setInterval(() => {
    runOnce().catch((err) => console.error('Scheduler error:', err.message));
  }, CHECK_INTERVAL_MS);
}
