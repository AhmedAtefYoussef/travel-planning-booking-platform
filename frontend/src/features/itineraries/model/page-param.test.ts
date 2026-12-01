import { describe, expect, it } from 'vitest';
import { MAX_PAGE, parsePageParam } from './page-param';

describe('parsePageParam', () => {
  it('defaults to page 1 when absent', () => {
    expect(parsePageParam(undefined)).toBe(1);
  });

  it('reads a whole page number', () => {
    expect(parsePageParam('3')).toBe(3);
    expect(parsePageParam(String(MAX_PAGE))).toBe(MAX_PAGE);
  });

  it('takes the first value of a repeated param', () => {
    expect(parsePageParam(['2', '5'])).toBe(2);
  });

  it.each(['0', '-1', '1.5', 'abc', '', ' 2', String(MAX_PAGE + 1), '1e3'])(
    'falls back to 1 for %j',
    (raw) => {
      expect(parsePageParam(raw)).toBe(1);
    },
  );
});
