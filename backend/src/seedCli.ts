import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from './config/db';
import { env } from './config/env';
import { Organization, User } from './models';
import { seedDemoIntoOrg } from './services/seed';
/** npm run seed — requires MONGODB_URI. Creates/reuses the demo org and seeds labelled demo data. */
async function main() {
  if (!env.mongoUri) { console.error('MONGODB_URI env var is required for seeding.'); process.exit(1); }
  await connectDb();
  let org = await Organization.findOne({ isDemo: true });
  if (!org) org = await Organization.create({ name: 'BizAgent Demo Store', isDemo: true, industry: 'Retail (demo)' });
  if (!(await User.findOne({ organizationId: org._id, email: 'demo@bizagent.local' }))) {
    await User.create({ organizationId: org._id, name: 'Demo Owner', email: 'demo@bizagent.local',
      passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12), role: 'business_owner' });
  }
  const counts = await seedDemoIntoOrg(String(org._id));
  console.log('Demo seed complete (source=demo):', counts);
  await disconnectDb();
}
main().catch((e) => { console.error(e); process.exit(1); });
