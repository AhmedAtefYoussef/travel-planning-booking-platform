import {
  removeTempUploadDir,
  TEMP_UPLOAD_DIR,
} from './support/temp-upload-dir';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (fill = 1): Buffer => {
  const buf = Buffer.alloc(128, fill);
  Buffer.from(PNG_SIGNATURE).copy(buf);
  return buf;
};
const POST_IMAGE_URL =
  /^\/uploads\/posts\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.png$/;
const attachPng = (req: request.Test, name: string, fill: number) =>
  req.attach('images', png(fill), { filename: name, contentType: 'image/png' });

/** BLG-01 with images: one multipart request creates the post and stores its images (GEN-08). */
describe('Blog post creation with images (e2e): BLG-01', () => {
  let app: INestApplication<App>;
  let connection: Connection;
  let author: LoggedIn;
  let reader: LoggedIn;
  const http = () => request(app.getHttpServer());
  const postCount = (title: string) =>
    connection.collection('posts').countDocuments({ title });
  const storedFiles = () => {
    const dir = join(TEMP_UPLOAD_DIR, 'posts');
    return existsSync(dir) ? readdirSync(dir) : [];
  };
  const form = (title: string, status = 'PUBLISHED') =>
    http()
      .post('/api/posts')
      .set('Cookie', author.cookie)
      .field('title', title)
      .field('body', `Body of ${title}`)
      .field('status', status);

  beforeAll(async () => {
    app = await createTestApp();
    connection = app.get<Connection>(getConnectionToken());
    author = await loginAs(app, Role.User);
    reader = await loginAs(app, Role.User);
  });

  afterAll(async () => {
    await app.close();
    removeTempUploadDir();
  });

  it('BLG-01 JSON creation is unchanged: no images, and "images" in JSON is still refused', async () => {
    const res = await http()
      .post('/api/posts')
      .set('Cookie', author.cookie)
      .send({ title: 'Json only', body: 'x', tags: ['A', 'a'] })
      .expect(201);
    expect(res.body).toMatchObject({
      status: 'DRAFT',
      tags: ['a'],
      images: [],
    });
    await http()
      .post('/api/posts')
      .set('Cookie', author.cookie)
      .send({ title: 'Json images', body: 'x', images: [] })
      .expect(400);
    expect(await postCount('Json images')).toBe(0);
  });

  it('BLG-01 multipart creates the post with 2 images in upload order, served by URL', async () => {
    const req = form('With pictures')
      .field('tags', 'Egypt')
      .field('tags', 'cairo');
    attachPng(req, 'a.png', 5);
    attachPng(req, 'b.png', 6);
    const res = await req.expect(201);
    expect(res.body).toMatchObject({
      title: 'With pictures',
      status: 'PUBLISHED',
      tags: ['egypt', 'cairo'],
    });
    const images = res.body.images as string[];
    expect(images).toHaveLength(2);
    for (const url of images) expect(url).toMatch(POST_IMAGE_URL);
    const first = await http().get(images[0]).expect(200);
    const second = await http().get(images[1]).expect(200);
    expect(Buffer.compare(first.body as Buffer, png(5))).toBe(0);
    expect(Buffer.compare(second.body as Buffer, png(6))).toBe(0);
    const stored = await http().get(`/api/posts/${res.body.id}`).expect(200);
    expect(stored.body.images).toEqual(images);
  });

  it('BLG-01 multipart accepts one tag string, no tags, and a long body', async () => {
    const one = await form('One tag', 'DRAFT')
      .field('tags', 'Solo')
      .expect(201);
    expect(one.body.tags).toEqual(['solo']);
    const none = await form('No tags').expect(201);
    expect(none.body).toMatchObject({ tags: [], images: [] });
    const long = await http()
      .post('/api/posts')
      .set('Cookie', author.cookie)
      .field('title', 'Long body')
      .field('body', 'x'.repeat(20_000))
      .expect(201);
    expect(long.body.status).toBe('DRAFT');
  });

  it('BLG-01 multipart keeps the same validation and rejects unknown fields', async () => {
    const before = storedFiles().length;
    await attachPng(
      http()
        .post('/api/posts')
        .set('Cookie', author.cookie)
        .field('title', 'Bad form')
        .field('body', 'x')
        .field('status', 'ARCHIVED'),
      'a.png',
      7,
    ).expect(400);
    await attachPng(
      http()
        .post('/api/posts')
        .set('Cookie', author.cookie)
        .field('title', 'Extra field')
        .field('body', 'x')
        .field('isHidden', 'true'),
      'a.png',
      8,
    ).expect(400);
    expect(await postCount('Bad form')).toBe(0);
    expect(await postCount('Extra field')).toBe(0);
    expect(storedFiles()).toHaveLength(before);
  });

  it('BLG-01 a 6th image is 400 and nothing is created or stored', async () => {
    const before = storedFiles().length;
    const req = form('Six pictures');
    for (let i = 0; i < 6; i++) attachPng(req, `${i}.png`, 20 + i);
    const res = await req.expect(400);
    expect(res.body.fieldErrors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'images' })]),
    );
    expect(await postCount('Six pictures')).toBe(0);
    expect(storedFiles()).toHaveLength(before);
  });

  it('BLG-01 a non-image file is 400 and nothing is created or stored', async () => {
    const before = storedFiles().length;
    const req = form('Fake picture');
    attachPng(req, 'ok.png', 30);
    req.attach('images', Buffer.from('not an image'), {
      filename: 'x.png',
      contentType: 'image/png',
    });
    const res = await req.expect(400);
    expect(res.body.fieldErrors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'images' })]),
    );
    expect(await postCount('Fake picture')).toBe(0);
    expect(storedFiles()).toHaveLength(before);
  });

  it('BLG-01 a draft created with images stays private to its author', async () => {
    const req = form('Private pictures', 'DRAFT');
    attachPng(req, 'a.png', 40);
    const res = await req.expect(201);
    expect(res.body).toMatchObject({ status: 'DRAFT', publishedAt: null });
    expect(res.body.images).toHaveLength(1);
    await http().get(`/api/posts/${res.body.id}`).expect(404);
    await http()
      .get(`/api/posts/mine/${res.body.id}`)
      .set('Cookie', reader.cookie)
      .expect(404);
    const mine = await http()
      .get(`/api/posts/mine/${res.body.id}`)
      .set('Cookie', author.cookie)
      .expect(200);
    expect(mine.body.images).toEqual(res.body.images);
    const list = await http().get('/api/posts').expect(200);
    expect(
      (list.body.items as { id: string }[]).map((p) => p.id),
    ).not.toContain(res.body.id);
  });
});
