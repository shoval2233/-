#!/usr/bin/env node
// Entry point: load .env (if present) and start the scheduler.
import { loadEnv } from './env.js';
import { startScheduler } from './scheduler.js';
import { verifyAccount } from './instagram.js';

loadEnv();

async function main() {
  try {
    const account = await verifyAccount();
    console.log(`🔗 Connected to Instagram account: @${account.username}\n`);
  } catch (err) {
    console.error('❌ Could not connect to Instagram:\n   ' + err.message);
    console.error('\n   Check your .env file (IG_USER_ID and IG_ACCESS_TOKEN).');
    console.error('   See README.md for how to get these.\n');
    process.exit(1);
  }

  await startScheduler();
}

main();
