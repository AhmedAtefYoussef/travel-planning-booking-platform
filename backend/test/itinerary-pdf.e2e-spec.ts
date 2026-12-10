import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { FX_RATES_CLIENT } from '../src/modules/currency/fx-rates.client';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';
import { pdfText } from './support/pdf-text';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

/** Base USD (the test PLATFORM_CURRENCY): 1 USD = 50 EGP = 0.9 EUR. */
const RATES = { EGP: 50, EUR: 0.9 };

/**
 * ITN-28: an itinerary downloads as a PDF by its owner (private or public) and by anyone, guests
 * included, when it is public, not hidden and its owner is active; everyone else gets the same 404.
 * The budget is converted to ?currency=; with no exchange rate the PDF still comes, with a note.
 */
describe('Itinerary PDF (e2e): ITN-28', () => {
  let app: INestApplication<App>;
  let connection: Connection;
  let owner: LoggedIn;
  let stranger: LoggedIn;
  const http = () => request(app.getHttpServer());

  const seedRates = async (rates: Record<string, number> | null) => {
    await connection.collection('exchange_rates').deleteMany({});
    if (rates) {
      await connection.collection('exchange_rates').insertOne({
        base: 'USD',
        rateDate: '2026-11-15',
        rates,
        fetchedAt: new Date(),
      });
    }
  };

  /** An itinerary of `who` with two Cairo days and one activity of 250.00 EGP. */
  const make = async (
    who: LoggedIn,
    visibility: 'PRIVATE' | 'PUBLIC',
    title = 'Spring trip: Cairo & more',
  ) => {
    const id = new Types.ObjectId();
    const day1 = new Types.ObjectId();
    await connection.collection('itineraries').insertOne({
      _id: id,
      ownerId: new Types.ObjectId(who.userId),
      title,
      countries: ['EG'],
      startDate: '2027-03-01',
      visibility,
      isHidden: false,
      days: [
        { _id: day1, order: 1, cityId: 'cairo', notes: 'Arrive and rest' },
        { _id: new Types.ObjectId(), order: 2, cityId: 'cairo', notes: '' },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await connection.collection('activities').insertOne({
      itineraryId: id,
      dayId: day1,
      name: 'Pyramids',
      description: 'Giza plateau',
      time: '09:30',
      costMinor: 25000,
      currency: 'EGP',
      images: [],
    });
    return id.toHexString();
  };

  const pdf = (id: string, who?: LoggedIn, qs = '') => {
    const req = http().get(`/api/itineraries/${id}/pdf${qs}`);
    if (who) req.set('Cookie', who.cookie);
    return req.buffer(true).parse((res, cb) => {
      const stream = res as unknown as NodeJS.ReadableStream;
      const chunks: Buffer[] = [];
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  };
  const errorOf = (body: unknown) =>
    JSON.parse((body as Buffer).toString()) as { code: string };

  beforeAll(async () => {
    const fx = {
      latest: jest.fn().mockRejectedValue(new Error('FX API not used here')),
    };
    app = await createTestApp([], [{ provide: FX_RATES_CLIENT, useValue: fx }]);
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    connection = app.get<Connection>(getConnectionToken());
    await seedRates(RATES);
    owner = await loginAs(app, Role.User);
    stranger = await loginAs(app, Role.User);
  });

  afterAll(async () => {
    await app.close();
  });

  it('ITN-28 the owner downloads a private itinerary as an attachment PDF with its details', async () => {
    const id = await make(owner, 'PRIVATE');
    const res = await pdf(id, owner).expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="itinerary-spring-trip-cairo-more.pdf"',
    );
    const file = res.body as Buffer;
    expect(file.subarray(0, 5).toString()).toBe('%PDF-');
    const text = pdfText(file);
    expect(text).toContain('Spring trip: Cairo & more');
    expect(text).toContain('Countries: Egypt');
    expect(text).toContain('Dates: 2027-03-01 to 2027-03-02 (2 days)');
    expect(text).toContain('Day 1 - 2027-03-01 - Cairo');
    expect(text).toContain('Arrive and rest');
    expect(text).toContain('09:30 Pyramids (250.00 EGP)');
    expect(text).toContain('Total: 250.00 EGP');
    // 250.00 EGP = 5.00 USD (platform currency, the default display currency).
    expect(text).toContain(
      'Total in USD: 5.00 USD, exchange rates of 2026-11-15',
    );
  });

  it('ITN-28 ?currency= converts the total; an unknown or malformed currency is 400', async () => {
    const id = await make(owner, 'PRIVATE');
    const eur = await pdf(id, owner, '?currency=eur').expect(200);
    expect(pdfText(eur.body as Buffer)).toContain('Total in EUR: 4.50 EUR');
    const bad = await pdf(id, owner, '?currency=ZZZ').expect(400);
    expect(errorOf(bad.body).code).toBe('VALIDATION_FAILED');
    await pdf(id, owner, '?currency=euros').expect(400);
  });

  it('ITN-28 guests and other users get a public itinerary; the same request for a private one is 404', async () => {
    const pub = await make(owner, 'PUBLIC');
    const priv = await make(owner, 'PRIVATE');
    const guest = await pdf(pub).expect(200);
    expect(guest.headers['content-type']).toBe('application/pdf');
    expect(pdfText(guest.body as Buffer)).toContain('Author: ');
    await pdf(pub, stranger).expect(200);

    const hidden = await pdf(priv).expect(404);
    expect(errorOf(hidden.body).code).toBe('NOT_FOUND');
    await pdf(priv, stranger).expect(404);
    await pdf(new Types.ObjectId().toHexString(), owner).expect(404);
    await pdf('not-an-id', owner).expect(400);
  });

  it('ITN-28 a hidden public itinerary or one of a deactivated owner is 404 for others, not for the owner of a hidden one', async () => {
    const hidden = await make(owner, 'PUBLIC');
    await connection
      .collection('itineraries')
      .updateOne(
        { _id: new Types.ObjectId(hidden) },
        { $set: { isHidden: true } },
      );
    await pdf(hidden, stranger).expect(404);
    await pdf(hidden).expect(404);
    await pdf(hidden, owner).expect(200);

    const leaver = await loginAs(app, Role.User);
    const pub = await make(leaver, 'PUBLIC');
    await pdf(pub).expect(200);
    await connection
      .collection('users')
      .updateOne(
        { _id: new Types.ObjectId(leaver.userId) },
        { $set: { status: 'DEACTIVATED' } },
      );
    await pdf(pub).expect(404);
    await pdf(pub, stranger).expect(404);
  });

  it('ITN-28 without an exchange rate the PDF still downloads, with a note and no converted total', async () => {
    const id = await make(owner, 'PRIVATE');
    await seedRates(null);
    try {
      const res = await pdf(id, owner).expect(200);
      const text = pdfText(res.body as Buffer);
      expect(text).toContain('Total: 250.00 EGP');
      expect(text).not.toContain('Total in USD');
      expect(text).toContain('exchange rates are unavailable');
    } finally {
      await seedRates(RATES);
    }
  });

  it('ITN-28 an empty itinerary and a title the font cannot print still make a valid PDF', async () => {
    const id = new Types.ObjectId();
    await connection.collection('itineraries').insertOne({
      _id: id,
      ownerId: new Types.ObjectId(owner.userId),
      title: 'رحلة',
      countries: ['EG'],
      startDate: '2027-03-01',
      visibility: 'PRIVATE',
      isHidden: false,
      days: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const res = await pdf(id.toHexString(), owner).expect(200);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="itinerary.pdf"',
    );
    const text = pdfText(res.body as Buffer);
    expect(text).toContain('This itinerary has no days yet.');
    expect(text).not.toContain('�');
  });
});
