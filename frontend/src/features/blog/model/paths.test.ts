import { describe, expect, it } from 'vitest';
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
