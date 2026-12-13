import { describe, expect, it } from 'vitest';
import {
  addTags,
  checkImages,
  counterText,
  imageIdOf,
  isPublic,
  normalizeTag,
  postDateLabel,
  postSchema,
} from './editor';

const file = (name: string, type: string, size = 1000) =>
  new File([new Uint8Array(size)], name, { type });

describe('BLG-08 tags', () => {
  it('trims and lowercases a tag, as the API stores it', () => {
    expect(normalizeTag('  Cairo ')).toBe('cairo');
  });

  it('adds typed tags, several at once with commas, and ignores repeats and blanks', () => {
    expect(addTags([], 'Egypt')).toEqual({ tags: ['egypt'], error: null });
    expect(addTags(['egypt'], 'Food, , EGYPT,nile')).toEqual({
      tags: ['egypt', 'food', 'nile'],
      error: null,
    });
  });

  it('refuses a sixth tag and keeps the list unchanged', () => {
    const five = ['a', 'b', 'c', 'd', 'e'];
    expect(addTags(five, 'f')).toEqual({
      tags: five,
      error: 'A post can have at most 5 tags.',
    });
    expect(addTags(['a', 'b', 'c', 'd'], 'e, f').error).toBe(
      'A post can have at most 5 tags.',
    );
  });

  it('refuses a tag over 30 characters', () => {
    expect(addTags(['a'], 'x'.repeat(31))).toEqual({
      tags: ['a'],
      error: 'Keep each tag to 30 characters or fewer.',
    });
    expect(addTags([], 'x'.repeat(30)).error).toBeNull();
  });
});

describe('BLG-01 post fields', () => {
  const valid = {
    title: 'A week in Cairo',
    body: 'Day one.',
    tags: [],
    itineraryId: '',
  };

  it('accepts a title and body, trimming them', () => {
    expect(postSchema.parse({ ...valid, title: '  Hi  ' }).title).toBe('Hi');
  });

  it('requires a title and a body', () => {
    const result = postSchema.safeParse({ title: ' ', body: '', tags: [] });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((i) => i.message);
    expect(messages).toContain('Give your post a title.');
    expect(messages).toContain('Write something before saving.');
  });

  it('limits the title to 150 and the body to 20,000 characters', () => {
    expect(
      postSchema.safeParse({ ...valid, title: 'x'.repeat(150) }).success,
    ).toBe(true);
    expect(
      postSchema.safeParse({ ...valid, title: 'x'.repeat(151) }).success,
    ).toBe(false);
    expect(
      postSchema.safeParse({ ...valid, body: 'x'.repeat(20_001) }).success,
    ).toBe(false);
  });

  it('limits a post to 5 tags', () => {
    const tags = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(postSchema.safeParse({ ...valid, tags }).success).toBe(false);
  });
});

describe('GEN-08 / BLG-10 photo checks', () => {
  it('accepts JPG and PNG files of up to 5 MB', () => {
    expect(
      checkImages(
        [
          file('a.jpg', 'image/jpeg'),
          file('b.png', 'image/png', 5 * 1024 * 1024),
        ],
        0,
      ),
    ).toBeNull();
  });

  it('refuses other types and files over 5 MB, naming the file', () => {
    expect(checkImages([file('notes.pdf', 'application/pdf')], 0)).toBe(
      '"notes.pdf" is not a JPG or PNG image.',
    );
    expect(
      checkImages([file('big.png', 'image/png', 5 * 1024 * 1024 + 1)], 0),
    ).toBe('"big.png" is larger than 5 MB.');
  });

  it('refuses more than 5 photos on the post in all', () => {
    const three = [1, 2, 3].map((n) => file(`${n}.jpg`, 'image/jpeg'));
    expect(checkImages(three, 3)).toBe(
      'A post can have at most 5 photos. You can add 2 more.',
    );
    expect(checkImages(three.slice(0, 1), 5)).toBe(
      'This post already has 5 photos. Remove one to add another.',
    );
    expect(checkImages(three, 2)).toBeNull();
  });

  it('reads the image id the API needs from an upload URL', () => {
    expect(
      imageIdOf('/uploads/posts/3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e.png'),
    ).toBe('3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e');
    expect(imageIdOf('/uploads/posts/abc.JPG')).toBe('abc');
  });
});

describe('BLG-03 list labels', () => {
  it('shows a counter with thousands separators', () => {
    expect(counterText(1234, 20_000)).toBe('1,234 / 20,000');
  });

  it('dates a published post by its publish date and a draft by when it was started', () => {
    const base = { createdAt: '2026-11-30T10:00:00.000Z', publishedAt: null };
    expect(postDateLabel({ ...base, status: 'DRAFT' })).toBe(
      'Started Nov 30, 2026',
    );
    expect(
      postDateLabel({
        ...base,
        status: 'PUBLISHED',
        publishedAt: '2026-12-08T23:30:00.000Z',
      }),
    ).toBe('Published Dec 8, 2026');
  });

  it('treats only published, not hidden posts as public', () => {
    expect(isPublic({ status: 'PUBLISHED', isHidden: false })).toBe(true);
    expect(isPublic({ status: 'PUBLISHED', isHidden: true })).toBe(false);
    expect(isPublic({ status: 'DRAFT', isHidden: false })).toBe(false);
  });
});
