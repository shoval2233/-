#!/usr/bin/env node
// Quick check that your token + account id are valid before scheduling.
import { loadEnv } from './env.js';
import { verifyAccount } from './instagram.js';

loadEnv();

try {
  const account = await verifyAccount();
  console.log(`✅ Token works. Connected to @${account.username} (id ${account.id}).`);
} catch (err) {
  console.error('❌ ' + err.message);
  console.error('\nMake sure IG_USER_ID and IG_ACCESS_TOKEN in your .env are correct.');
  console.error('See README.md → "Getting your credentials".');
  process.exit(1);
}
