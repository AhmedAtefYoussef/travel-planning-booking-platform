import { describe, expect, it } from 'vitest';
import { countLabel, formatPostDate, toParagraphs } from './format';
import { blogHref, postCacheTag, postPath } from './paths';

describe('blog links (BLG-02)', () => {
  it('builds the post page URL', () => {
    expect(postPath('64b7f0c2a1b2c3d4e5f60718')).toBe(
      '/blog/64b7f0c2a1b2c3d4e5f60718',
    );
  });

  it('keeps one canonical URL for the first page of the listing', () => {
    expect(blogHref()).toBe('/blog');
    expect(blogHref(1)).toBe('/blog');
    expect(blogHref(3)).toBe('/blog?page=3');
  });

  it('tags cached post data by post id', () => {
    expect(postCacheTag('abc')).toBe('post:abc');
  });
});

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
