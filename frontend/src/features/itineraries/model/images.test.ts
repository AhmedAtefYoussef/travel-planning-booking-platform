import { describe, expect, it } from 'vitest';
import {
  IMAGE_ACCEPT,
  MAX_IMAGE_BYTES,
  checkImages,
  imageIdFromUrl,
} from './images';

const file = (name: string, type: string, size = 4) => {
  const f = new File([new Uint8Array(size)], name, { type });
  return f;
};

const message = (r: ReturnType<typeof checkImages>) =>
  r.ok ? null : r.message;

describe('checkImages', () => {
  it('asks to choose a photo when empty', () => {
    expect(message(checkImages([], 0))).toBe('Choose a photo.');
  });

  it('refuses when the activity already has 5 photos', () => {
    expect(message(checkImages([file('a.jpg', 'image/jpeg')], 5))).toMatch(
      /Remove one/,
    );
  });

  it('says how many more photos fit', () => {
    const three = ['a', 'b', 'c'].map((n) => file(`${n}.jpg`, 'image/jpeg'));
    expect(message(checkImages(three, 3))).toMatch(/2 more photos/);
  });

  it('uses the singular for one more photo', () => {
    const two = ['a', 'b'].map((n) => file(`${n}.jpg`, 'image/jpeg'));
    expect(message(checkImages(two, 4))).toMatch(/1 more photo\b/);
  });

  it('refuses a gif, naming the file', () => {
    expect(message(checkImages([file('anim.gif', 'image/gif')], 0))).toMatch(
      /"anim\.gif"/,
    );
  });

  it('accepts an empty type with a .JPG name', () => {
    expect(checkImages([file('PHOTO.JPG', '')], 0).ok).toBe(true);
  });

  it('refuses an empty type with a .txt name', () => {
    expect(message(checkImages([file('notes.txt', '')], 0))).toMatch(
      /"notes\.txt"/,
    );
  });

  it('accepts a file of exactly the maximum size', () => {
    const f = file('big.png', 'image/png');
    Object.defineProperty(f, 'size', { value: MAX_IMAGE_BYTES });
    expect(checkImages([f], 0).ok).toBe(true);
  });

  it('refuses a file over the maximum size, naming it', () => {
    const f = file('huge.png', 'image/png');
    Object.defineProperty(f, 'size', { value: MAX_IMAGE_BYTES + 1 });
    expect(message(checkImages([f], 0))).toMatch(/"huge\.png"/);
  });

  it('returns a copy of a valid batch', () => {
    const files = [file('a.jpg', 'image/jpeg'), file('b.png', 'image/png')];
    const r = checkImages(files, 1);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.files).toEqual(files);
      expect(r.files).not.toBe(files);
    }
  });
});

describe('imageIdFromUrl', () => {
  it.each<[string, string]>([
    ['/uploads/activities/3f2a-uuid.jpg', '3f2a-uuid'],
    ['/uploads/activities/abc-123.png', 'abc-123'],
    ['https://cdn.example.com/uploads/activities/x1y2.jpg?v=3', 'x1y2'],
    ['/uploads/activities/noext', 'noext'],
  ])('extracts the id from %s', (url, id) => {
    expect(imageIdFromUrl(url)).toBe(id);
  });
});

describe('IMAGE_ACCEPT', () => {
  it('lists extensions and MIME types', () => {
    expect(IMAGE_ACCEPT).toContain('.png');
    expect(IMAGE_ACCEPT).toContain('image/jpeg');
  });
});
