import { describe, expect, it } from 'vitest';
import { isPublic, postDateLabel } from './editor';

describe('BLG-03 list labels', () => {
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
