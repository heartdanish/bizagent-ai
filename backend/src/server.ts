import { createApp } from './app';
import { connectDb } from './config/db';
import { env } from './config/env';
async function main() {
  await connectDb();
  createApp().listen(env.port, () => console.log(`BizAgent AI backend listening on :${env.port} (docs at /api/docs)`));
}
main().catch((e) => { console.error('Failed to start:', e.message); process.exit(1); });
