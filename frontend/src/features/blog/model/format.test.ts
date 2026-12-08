import { describe, expect, it } from 'vitest';
import { countLabel, formatPostDate, toParagraphs } from './format';

describe('post formatting', () => {
  it('shows the UTC calendar day, the same for every visitor', () => {
    expect(formatPostDate('2026-12-06T23:30:00.000Z')).toBe('Dec 6, 2026');
  });

  it('pluralises counts', () => {
    expect(countLabel(1, 'like', 'likes')).toBe('1 like');
    expect(countLabel(0, 'like', 'likes')).toBe('0 likes');
  });

  it('splits a plain-text body into paragraphs on blank lines', () => {
    expect(
      toParagraphs('First line\nsame paragraph\n\n\nSecond\r\n\r\nThird '),
    ).toEqual(['First line\nsame paragraph', 'Second', 'Third']);
    expect(toParagraphs('   ')).toEqual([]);
  });
});
