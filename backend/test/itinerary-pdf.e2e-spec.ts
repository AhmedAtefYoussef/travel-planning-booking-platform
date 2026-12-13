import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';
import { pdfText } from './support/pdf-text';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

/**
 * ITN-28: the owner downloads one of their itineraries as a PDF with every day, activity and the
 * per-city budget subtotals; anyone else gets the same 404 as an unknown id (ACC-11).
 */
describe('Itinerary PDF export (e2e): ITN-28', () => {
  let app: INestApplication<App>;
  let owner: LoggedIn;
  let other: LoggedIn;
  let itineraryId: string;
  const http = () => request(app.getHttpServer());

  const download = (who: LoggedIn | null, id: string) => {
    const req = http().get(`/api/itineraries/${id}/pdf`);
    if (who) req.set('Cookie', who.cookie);
    return req.buffer(true).parse((res, cb) => {
      // supertest buffers only text; collect the PDF bytes from the response stream.
      const stream = res as unknown as NodeJS.ReadableStream;
      const chunks: Buffer[] = [];
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    owner = await loginAs(app, Role.User);
    other = await loginAs(app, Role.User);

    itineraryId = (
      await http()
        .post('/api/itineraries')
        .set('Cookie', owner.cookie)
        .send({
          title: 'Nile and desert',
          countries: ['EG'],
          startDate: '2027-03-01',
        })
        .expect(201)
    ).body.id as string;
    const day = await http()
      .post(`/api/itineraries/${itineraryId}/days`)
      .set('Cookie', owner.cookie)
      .send({ cityId: 'cairo', notes: 'Arrive early and check in.' })
      .expect(201);
    const dayId = (day.body.days as { id: string }[])[0].id;
    await http()
      .post(`/api/itineraries/${itineraryId}/days/${dayId}/activities`)
      .set('Cookie', owner.cookie)
      .send({
        name: 'Pyramids tour',
        description: 'Guided tour of Giza.',
        time: '10:00',
        costMinor: 2500,
        currency: 'USD',
      })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('ITN-28 downloads the itinerary as a PDF with its days, activities and budget', async () => {
    const res = await download(owner, itineraryId).expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="itinerary-${itineraryId}.pdf"`,
    );
    expect(res.headers['cache-control']).toBe('private, no-store');
    const pdf = res.body as Buffer;
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const text = pdfText(pdf);
    expect(text).toContain('Nile and desert');
    expect(text).toContain('Mon 1 Mar 2027 to Mon 1 Mar 2027 (1 day)');
    expect(text).toContain('Day 1 · Mon 1 Mar 2027 · Cairo');
    expect(text).toContain('Arrive early and check in.');
    expect(text).toContain('10:00  Pyramids tour · 25.00 USD');
    expect(text).toContain('Guided tour of Giza.');
    expect(text).toContain('Cairo (day 1): 25.00 USD');
  });

  it("ITN-28 hides another user's itinerary behind the same 404 as an unknown id", async () => {
    const res = await download(other, itineraryId).expect(404);
    expect(JSON.parse((res.body as Buffer).toString())).toMatchObject({
      statusCode: 404,
    });
    await download(owner, '6af0eaaec77901aa9f228658').expect(404);
  });

  it('ITN-28 needs a signed-in traveller and a valid id', async () => {
    await download(null, itineraryId).expect(401);
    await download(await loginAs(app, Role.Admin), itineraryId).expect(403);
    await download(owner, 'not-an-id').expect(400);
  });
});
