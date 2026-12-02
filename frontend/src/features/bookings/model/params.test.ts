import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, parseListParams } from './params';

describe('parseListParams', () => {
  it('defaults to upcoming flights, page 1', () => {
    expect(parseListParams({})).toEqual(DEFAULT_PARAMS);
    expect(DEFAULT_PARAMS).toEqual({
      kind: 'flights',
      group: 'UPCOMING',
      page: 1,
    });
  });

  it('reads valid values', () => {
    expect(
      parseListParams({ kind: 'hotels', group: 'CANCELLED', page: '3' }),
    ).toEqual({ kind: 'hotels', group: 'CANCELLED', page: 3 });
  });

  it('uses the first value of a repeated param', () => {
    expect(parseListParams({ kind: ['hotels', 'flights'] }).kind).toBe(
      'hotels',
    );
  });

  it.each(['car', 'Hotels', '', 'flight'])('falls back for kind %j', (kind) => {
    expect(parseListParams({ kind }).kind).toBe('flights');
  });

  it.each(['upcoming', 'EXPIRED', ''])('falls back for group %j', (group) => {
    expect(parseListParams({ group }).group).toBe('UPCOMING');
  });

  it.each(['0', '-2', '1.5', 'abc', '', '100001'])(
    'falls back for page %j',
    (page) => {
      expect(parseListParams({ page }).page).toBe(1);
    },
  );

  it('keeps each valid field when another is invalid', () => {
    expect(parseListParams({ kind: 'x', group: 'PAST', page: '2' })).toEqual({
      kind: 'flights',
      group: 'PAST',
      page: 2,
    });
  });
});
