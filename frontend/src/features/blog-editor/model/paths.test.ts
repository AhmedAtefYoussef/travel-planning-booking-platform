import { describe, expect, it } from 'vitest';
import {
  editPostPath,
  isPostId,
  MY_POSTS_PATH,
  myPostsHref,
  NEW_POST_PATH,
  parsePageParam,
  postCacheTag,
  postPath,
} from './paths';

const ID = '64b7f0c2a1b2c3d4e5f60718';

describe('BLG-03 / BLG-04 author paths', () => {
  it('keeps the author pages under /blog/mine', () => {
    expect(MY_POSTS_PATH).toBe('/blog/mine');
    expect(NEW_POST_PATH).toBe('/blog/mine/new');
    expect(editPostPath(ID)).toBe(`/blog/mine/${ID}/edit`);
  });

  it('links pages of the list, keeping page 1 as the bare path', () => {
    expect(myPostsHref()).toBe('/blog/mine');
    expect(myPostsHref(1)).toBe('/blog/mine');
    expect(myPostsHref(3)).toBe('/blog/mine?page=3');
  });

  it('matches the public post page and its cache tag (BLG-02)', () => {
    expect(postPath(ID)).toBe(`/blog/${ID}`);
    expect(postCacheTag(ID)).toBe(`post:${ID}`);
  });

  it('reads ?page= safely, falling back to page 1', () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam('2')).toBe(2);
    expect(parsePageParam(['4', '5'])).toBe(4);
    for (const bad of ['0', '-1', 'abc', '1.5', '100001']) {
      expect(parsePageParam(bad)).toBe(1);
    }
  });

  it('recognises a post id before calling the API', () => {
    expect(isPostId(ID)).toBe(true);
    expect(isPostId('new')).toBe(false);
    expect(isPostId(`${ID}0`)).toBe(false);
  });
});
