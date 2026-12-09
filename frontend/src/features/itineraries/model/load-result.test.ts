import { describe, expect, it } from 'vitest';
import {
  toItemResult,
  toLoadResult,
  UNREACHABLE,
  unreachable,
} from './load-result';

const apiError = (status: number, message: string) => ({
  statusCode: status,
  error: 'x',
  code: 'FORBIDDEN',
  message,
  path: '/api/itineraries/1',
  timestamp: '2026-12-02T00:00:00.000Z',
});

const res = (status: number) => new Response(null, { status });

describe('toItemResult (ACC-11 privacy)', () => {
  it('returns the data on 200', () => {
    expect(toItemResult(res(200), { id: 'a' }, undefined)).toEqual({
      ok: true,
      data: { id: 'a' },
    });
  });

  it.each<[number]>([[400], [403], [404]])(
    'treats %i as not found without exposing the API message',
    (status) => {
      const result = toItemResult(
        res(status),
        undefined,
        apiError(status, 'You may not view the itinerary "Secret trip"'),
      );
      expect(result).toEqual({
        ok: false,
        notFound: true,
        reason: 'Not found.',
      });
    },
  );

  it('shows the API message for a 500 that has one', () => {
    expect(
      toItemResult(res(500), undefined, apiError(500, 'Database timeout')),
    ).toEqual({ ok: false, notFound: false, reason: 'Database timeout' });
  });

  it('says something went wrong, not unreachable, for a 502 without a body', () => {
    const result = toItemResult(res(502), undefined, undefined);
    expect(result).toEqual({
      ok: false,
      notFound: false,
      reason: 'Something went wrong. Please try again.',
    });
    expect(result.ok ? '' : result.reason).not.toBe(UNREACHABLE);
  });
});

describe('toLoadResult', () => {
  it('returns the data on 200', () => {
    expect(toLoadResult(res(200), [1], undefined)).toEqual({
      ok: true,
      data: [1],
    });
  });

  it('uses the API message or the generic message on failure', () => {
    expect(toLoadResult(res(500), undefined, apiError(500, 'Boom'))).toEqual({
      ok: false,
      reason: 'Boom',
    });
    expect(toLoadResult(res(503), undefined, 'not json')).toEqual({
      ok: false,
      reason: 'Something went wrong. Please try again.',
    });
  });
});

describe('unreachable', () => {
  it('is reserved for requests that never got a response', () => {
    expect(unreachable()).toEqual({
      ok: false,
      notFound: false,
      reason: UNREACHABLE,
    });
  });
});
