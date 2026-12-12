// Must be the first import: it points UPLOAD_DIR at a fresh temp folder before AppModule is loaded.
import {
  removeTempUploadDir,
  TEMP_UPLOAD_DIR,
} from './support/temp-upload-dir';
process.env.UPLOAD_STORAGE = 'mongo';
import { existsSync, readdirSync } from 'node:fs';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { UPLOADED_IMAGES_COLLECTION } from '../src/modules/uploads/mongo-uploads.service';
import { createTestApp } from './support/create-test-app';

const png = (fill: number) => {
  const buf = Buffer.alloc(256, fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf);
  return buf;
};

describe('Image uploads in MongoDB (e2e): GEN-08 with UPLOAD_STORAGE=mongo', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const images = () =>
    app
      .get<Connection>(getConnectionToken())
      .collection(UPLOADED_IMAGES_COLLECTION);

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
    removeTempUploadDir();
  });

  it('stores an airline logo in the database, serves it at the same /uploads URL and deletes it', async () => {
    const airline = await http()
      .post('/api/airlines')
      .set('x-dev-user', 'ADMIN')
      .send({ name: 'Mongo Air', code: 'MQ1' })
      .expect(201);
    const bytes = png(7);
    const uploaded = await http()
      .put(`/api/airlines/${airline.body.id}/logo`)
      .set('x-dev-user', 'ADMIN')
      .attach('logo', bytes, { filename: 'l.png', contentType: 'image/png' })
      .expect(200);
    const url = uploaded.body.logoUrl as string;
    expect(url).toMatch(/^\/uploads\/airlines\/[0-9a-f-]{36}\.png$/);

    // The bytes are in MongoDB, not on disk.
    const file = url.split('/').pop() as string;
    expect(await images().countDocuments({ folder: 'airlines', file })).toBe(1);
    expect(
      existsSync(TEMP_UPLOAD_DIR)
        ? readdirSync(TEMP_UPLOAD_DIR).includes('airlines')
        : false,
    ).toBe(false);

    const served = await http().get(url).buffer(true).expect(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect(served.headers['x-content-type-options']).toBe('nosniff');
    expect(served.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(served.body as Buffer, bytes)).toBe(0);
    await http().head(url).expect(200);

    // A name that was never stored, and a path that is not an upload URL, are plain 404s.
    await http()
      .get('/uploads/airlines/00000000-0000-4000-8000-000000000000.png')
      .expect(404);
    await http().get('/uploads/airlines/..%2f..%2fetc%2fpasswd').expect(404);

    await http()
      .delete(`/api/airlines/${airline.body.id}/logo`)
      .set('x-dev-user', 'ADMIN');
    await images().deleteMany({ folder: 'airlines', file });
    await http().get(url).expect(404);
  });
});
