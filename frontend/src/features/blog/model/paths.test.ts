import { describe, expect, it } from 'vitest';
import {
  authorCacheTag,
  authorHref,
  authorPath,
  blogHref,
  postCacheTag,
  postPath,
  tagHref,
  tagPath,
  itineraryHref,
} from './paths';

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

  it('keeps the search keyword in the URL (BLG-09)', () => {
    expect(blogHref(1, 'cairo')).toBe('/blog?q=cairo');
    expect(blogHref(2, 'new york')).toBe('/blog?q=new+york&page=2');
  });

  it('tags cached post data by post id', () => {
    expect(postCacheTag('abc')).toBe('post:abc');
    expect(authorCacheTag('abc')).toBe('author:abc');
  });
});

describe('tag and author links (BLG-08, BLG-12)', () => {
  it('builds the tag page URL, encoding the tag', () => {
    expect(tagPath('egypt')).toBe('/blog/tags/egypt');
    expect(tagPath('a b/c')).toBe('/blog/tags/a%20b%2Fc');
    expect(tagHref('egypt')).toBe('/blog/tags/egypt');
    expect(tagHref('egypt', 3)).toBe('/blog/tags/egypt?page=3');
  });

  it('builds the author page URL with an independent page per list', () => {
    expect(authorPath('u1')).toBe('/authors/u1');
    expect(authorHref('u1')).toBe('/authors/u1');
    expect(authorHref('u1', { posts: 1, itineraries: 1 })).toBe('/authors/u1');
    expect(authorHref('u1', { posts: 2 })).toBe('/authors/u1?page=2');
    expect(authorHref('u1', { posts: 2, itineraries: 3 })).toBe(
      '/authors/u1?page=2&itinerariesPage=3',
    );
  });
});

describe('itinerary link (BLG-13)', () => {
  it('points to the public itinerary page', () => {
    expect(itineraryHref('64b7f0c2a1b2c3d4e5f60aa1')).toBe(
      '/itineraries/64b7f0c2a1b2c3d4e5f60aa1',
    );
  });
});
