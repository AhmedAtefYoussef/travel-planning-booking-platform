import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp } from './support/create-test-app';

describe('Scheduled jobs endpoint (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const SECRET = 'cron-secret-for-tests-0123456789';

  beforeAll(async () => {
    process.env.CRON_SECRET = SECRET;
    app = await createTestApp();
  });
  afterAll(async () => {
    delete process.env.CRON_SECRET;
    await app.close();
  });

  it('refuses a call without the cron secret or with a wrong one', async () => {
    await http().get('/api/internal/jobs/run').expect(401);
    await http()
      .get('/api/internal/jobs/run')
      .set('Authorization', 'Bearer wrong-secret')
      .expect(401);
    await http()
      .get('/api/internal/jobs/run')
      .set('Authorization', SECRET)
      .expect(401);
  });

  it('runs every job once for the right bearer secret', async () => {
    const res = await http()
      .get('/api/internal/jobs/run')
      .set('Authorization', `Bearer ${SECRET}`)
      .expect(200);
    expect(res.body.ran).toBeGreaterThanOrEqual(5);
  });
});
