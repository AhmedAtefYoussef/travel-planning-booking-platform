import { describe, expect, it } from 'vitest';
import { bookingsErrorMessage, errorCode } from './errors';

describe('bookingsErrorMessage', () => {
  it.each([
    [0, undefined, 'could not reach'],
    [403, 'FORBIDDEN', 'cannot view'],
    [429, undefined, 'Too many'],
    [503, undefined, 'servers had a problem'],
    [400, 'VALIDATION_FAILED', 'not valid'],
    [418, undefined, 'could not load'],
  ] as const)('%i %s', (status, code, text) => {
    expect(bookingsErrorMessage(status, code)).toContain(text);
  });
});

describe('errorCode', () => {
  it('reads a string code', () => {
    expect(errorCode({ code: 'NOT_FOUND' })).toBe('NOT_FOUND');
  });

  it.each([undefined, null, 'x', { code: 4 }, {}])('ignores %j', (body) => {
    expect(errorCode(body)).toBeUndefined();
  });
});
