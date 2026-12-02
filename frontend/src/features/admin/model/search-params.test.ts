import { describe, expect, it } from 'vitest';
import {
  firstParam,
  isBackwardsRange,
  isRealYmd,
  withParams,
} from './search-params';

describe('firstParam', () => {
  it('trims, takes the first of many and maps blanks to undefined', () => {
    expect(firstParam({ a: ' x ' }, 'a')).toBe('x');
    expect(firstParam({ a: ['x', 'y'] }, 'a')).toBe('x');
    expect(firstParam({ a: '  ' }, 'a')).toBeUndefined();
    expect(firstParam({}, 'a')).toBeUndefined();
  });
});

describe('isRealYmd', () => {
  it.each(['2028-02-29', '2026-11-30'])('accepts %s', (v) => {
    expect(isRealYmd(v)).toBe(true);
  });

  it.each(['2027-02-29', '2026-13-01', '2026-1-1', '2026-11-30T00:00', ''])(
    'rejects %j',
    (v) => {
      expect(isRealYmd(v)).toBe(false);
    },
  );
});

describe('isBackwardsRange', () => {
  it('is true only when both are set and to is earlier', () => {
    expect(isBackwardsRange('2026-02-01', '2026-01-01')).toBe(true);
    expect(isBackwardsRange('2026-01-01', '2026-01-01')).toBe(false);
    expect(isBackwardsRange(undefined, '2026-01-01')).toBe(false);
  });
});

describe('withParams', () => {
  it('skips empty values, keeps order and encodes', () => {
    expect(withParams('/x', { a: 'b c', b: undefined, c: '', d: 2 })).toBe(
      '/x?a=b+c&d=2',
    );
  });

  it('leaves page 1 out', () => {
    expect(withParams('/x', { page: 1 })).toBe('/x');
  });
});
