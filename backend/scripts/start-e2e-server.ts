/**
 * Full-stack e2e backend (Playwright full-stack e2e): starts the real API on PORT (default 3000) against a
 * throwaway in-memory MongoDB replica set, seeded with the official reference data (GEN-12), the admin
 * (ACC-18) and the demo airline, flights, hotel, rooms and accounts (TRVL-135). No credentials needed.
 * The Next.js app under test proxies /api to it, exactly as in production.
 * Usage (from backend/): npm run e2e:server   (stop with Ctrl+C)
 * Real cookie auth only: AUTH_STUB defaults to false here, so the browser tests exercise ACC-19.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
import { join } from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type * as NestCore from '@nestjs/core';
import type * as AppModuleNs from '../src/app.module';
import type * as AppSetupNs from '../src/app.setup';
import type * as ReferenceNs from '../src/modules/reference';
import type * as UsersNs from '../src/modules/users';
import type * as DemoSeedNs from './demo-seed';
import { applyTestEnv } from '../test/support/test-env';

/** Shared with the Playwright suite (frontend/e2e); a test-only value, never a real account. */
export const E2E_DEMO_PASSWORD = 'E2e-Demo-Pass1';

async function main(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  process.env.MONGODB_URI = replSet.getUri('travel_platform_e2e');
  applyTestEnv({
    AUTH_STUB: 'false',
    UPLOAD_DIR: './uploads-e2e',
    // The browser suite logs in a few times per run; keep the per-IP limits out of its way.
    RATE_LIMIT_ENABLED: 'false',
  });

  // Loaded only after the environment is set: ConfigModule validates process.env when imported.
  const { NestFactory } = require('@nestjs/core') as typeof NestCore;
  const { AppModule } = require('../src/app.module') as typeof AppModuleNs;
  const { configureApp } = require('../src/app.setup') as typeof AppSetupNs;
  const { loadReferenceDataset, ReferenceSeedService } =
    require('../src/modules/reference') as typeof ReferenceNs;
  const { AdminSeedService } =
    require('../src/modules/users') as typeof UsersNs;
  const { seedDemo } = require('./demo-seed') as typeof DemoSeedNs;

  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    logger: ['error', 'warn'],
  });
  configureApp(app);
  await app.init();

  await app
    .get(ReferenceSeedService)
    .seed(loadReferenceDataset(join(__dirname, '..', 'seed', 'data')));
  await app.get(AdminSeedService).seedAdmin({
    email: process.env.ADMIN_SEED_EMAIL!,
    password: process.env.ADMIN_SEED_PASSWORD!,
  });
  const demo = await seedDemo(app, E2E_DEMO_PASSWORD);

  const port = Number(process.env.PORT);
  await app.listen(port, '127.0.0.1');
  console.log(
    `e2e API ready on http://127.0.0.1:${port} (demo hotel ${demo.hotelId}, ${demo.flights.length} demo flights)`,
  );

  const stop = async (): Promise<void> => {
    await app.close();
    await replSet.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
