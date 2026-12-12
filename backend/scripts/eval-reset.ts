/**
 * Final evaluation: empties the database so `npm run seed` and `npm run seed:eval` start from nothing.
 * Usage (from backend/): npm run eval:reset -- --yes
 * Deletes every document of every collection EXCEPT `audit_logs` (the guide wants earlier admin actions to
 * stay: LOG1) and keeps the collections and their indexes. Reference data (countries, cities, airports,
 * attractions, currencies) and the admin account come back with `npm run seed`. Nothing is deleted
 * without --yes; without it the script only lists what it would delete.
 */
import { existsSync } from 'node:fs';
import { MongoClient } from 'mongodb';

export const KEPT_COLLECTIONS: readonly string[] = ['audit_logs'];

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  const apply = process.argv.includes('--yes');
  const client = new MongoClient(uri);
  await client.connect();
  try {
    const db = client.db();
    console.log(
      `Database ${db.databaseName}${apply ? '' : ' (dry run, add --yes)'}`,
    );
    for (const { name } of await db.listCollections().toArray()) {
      if (name.startsWith('system.')) continue;
      const count = await db.collection(name).countDocuments();
      if (KEPT_COLLECTIONS.includes(name)) {
        console.log(`  keep   ${name} (${count})`);
        continue;
      }
      if (apply) await db.collection(name).deleteMany({});
      console.log(`  ${apply ? 'wiped ' : 'would wipe'} ${name} (${count})`);
    }
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
