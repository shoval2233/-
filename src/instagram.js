// Minimal client for the Instagram Graph API "Content Publishing" endpoints.
// Docs: https://developers.facebook.com/docs/instagram-api/guides/content-publishing
//
// The password of your Instagram account is NEVER used here. Only a Meta
// access token (which you generate yourself) and your IG user id are needed.

const GRAPH_VERSION = process.env.IG_GRAPH_VERSION || 'v21.0';
const BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. ` +
        `Copy .env.example to .env and fill it in.`
    );
  }
  return value;
}

async function graphRequest(path, params) {
  const body = new URLSearchParams(params);
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const message = data.error?.message || `HTTP ${res.status}`;
    const code = data.error?.code ? ` (code ${data.error.code})` : '';
    throw new Error(`Instagram Graph API error${code}: ${message}`);
  }
  return data;
}

async function graphGet(path, params) {
  const query = new URLSearchParams(params).toString();
  const res = await fetch(`${BASE}/${path}?${query}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const message = data.error?.message || `HTTP ${res.status}`;
    throw new Error(`Instagram Graph API error: ${message}`);
  }
  return data;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Create a media "container", then publish it. Supports images, videos and reels.
export async function publishPost({ imageUrl, videoUrl, caption, mediaType }) {
  const igUserId = requireEnv('IG_USER_ID');
  const token = requireEnv('IG_ACCESS_TOKEN');

  const containerParams = {
    access_token: token,
    caption: caption || '',
  };

  const isVideo = Boolean(videoUrl) || mediaType === 'REELS' || mediaType === 'VIDEO';

  if (isVideo) {
    if (!videoUrl) throw new Error('videoUrl is required for a video/reel post.');
    containerParams.media_type = mediaType === 'VIDEO' ? 'VIDEO' : 'REELS';
    containerParams.video_url = videoUrl;
  } else {
    if (!imageUrl) throw new Error('imageUrl is required for an image post.');
    containerParams.image_url = imageUrl;
  }

  const container = await graphRequest(`${igUserId}/media`, containerParams);
  const creationId = container.id;

  // Videos process asynchronously — wait until the container is FINISHED.
  if (isVideo) {
    await waitForContainerReady(creationId, token);
  }

  const published = await graphRequest(`${igUserId}/media_publish`, {
    access_token: token,
    creation_id: creationId,
  });

  return { id: published.id, creationId };
}

async function waitForContainerReady(creationId, token, { attempts = 30, delayMs = 5000 } = {}) {
  for (let i = 0; i < attempts; i++) {
    const status = await graphGet(creationId, {
      access_token: token,
      fields: 'status_code',
    });
    if (status.status_code === 'FINISHED') return;
    if (status.status_code === 'ERROR') {
      throw new Error('Instagram failed to process the video container.');
    }
    await sleep(delayMs);
  }
  throw new Error('Timed out waiting for the video to finish processing.');
}

// Verify the token + account are usable. Returns the account username.
export async function verifyAccount() {
  const igUserId = requireEnv('IG_USER_ID');
  const token = requireEnv('IG_ACCESS_TOKEN');
  const me = await graphGet(igUserId, {
    access_token: token,
    fields: 'id,username',
  });
  return me;
}
