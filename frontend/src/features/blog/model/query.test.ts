import { describe, expect, it } from 'vitest';
import { isPostId, parsePage } from './query';

describe('blog page param (BLG-02, GEN-05)', () => {
  it.each([
    [undefined, 1],
    ['3', 3],
    [['4', '9'], 4],
    ['0', 1],
    ['-2', 1],
    ['1.5', 1],
    ['abc', 1],
    ['100001', 1],
  ] as const)('page %j becomes %i', (raw, page) => {
    expect(parsePage(raw as string | string[] | undefined)).toBe(page);
  });
});

describe('post ids', () => {
  it('accepts only 24-character hexadecimal ids', () => {
    expect(isPostId('64b7f0c2a1b2c3d4e5f60718')).toBe(true);
    expect(isPostId('64B7F0C2A1B2C3D4E5F60718')).toBe(true);
    expect(isPostId('not-an-id')).toBe(false);
    expect(isPostId('64b7f0c2a1b2c3d4e5f6071')).toBe(false);
  });
});
