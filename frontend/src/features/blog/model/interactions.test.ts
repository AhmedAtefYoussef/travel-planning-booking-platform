import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  COMMENT_MAX,
  REPORT_REASON_MAX,
  commentSchema,
  counterText,
  isAlreadyLiked,
  isAlreadyReported,
  isNotLiked,
  mergeComments,
  reportReasonError,
  wasEdited,
  type Comment,
} from './interactions';
import { viewerFrom } from './viewer';

const at = (iso: string, id: string, edited?: string): Comment => ({
  id,
  postId: 'p1',
  author: { id: 'u1', name: 'Malak' },
  body: id,
  createdAt: iso,
  updatedAt: edited ?? iso,
});

const apiError = (status: number, code: ApiError['code']) =>
  new ApiError({ status, code, message: 'x' });

describe('comment and report checks (BLG-05, GEN-09)', () => {
  it('accepts 1 to 500 characters after trimming', () => {
    expect(commentSchema.safeParse({ body: '  Nice  ' }).success).toBe(true);
    expect(
      commentSchema.safeParse({ body: 'x'.repeat(COMMENT_MAX) }).success,
    ).toBe(true);
    expect(
      commentSchema.safeParse({ body: '   ' }).error?.issues[0].message,
    ).toBe('Write something before posting.');
    expect(
      commentSchema.safeParse({ body: 'x'.repeat(COMMENT_MAX + 1) }).error
        ?.issues[0].message,
    ).toBe('Keep your comment to 500 characters or fewer.');
  });

  it('asks for a report reason of 1 to 500 characters', () => {
    expect(reportReasonError('  ')).toBe('Tell us what is wrong with it.');
    expect(reportReasonError('Spam')).toBeNull();
    expect(reportReasonError('x'.repeat(REPORT_REASON_MAX + 1))).toMatch(/500/);
  });

  it('shows the count against the limit', () => {
    expect(counterText(12, 500)).toBe('12 / 500');
  });
});

describe('mergeComments', () => {
  it('keeps comments oldest first and never lists one twice', () => {
    const a = at('2026-12-01T10:00:00Z', 'a');
    const b = at('2026-12-02T10:00:00Z', 'b');
    const c = at('2026-12-03T10:00:00Z', 'c');
    const merged = mergeComments([c, a], [b, { ...c, body: 'edited' }]);
    expect(merged.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(merged[2].body).toBe('edited');
  });
});

describe('wasEdited (BLG-07)', () => {
  it('is true only when the comment changed after posting', () => {
    expect(wasEdited(at('2026-12-01T10:00:00Z', 'a'))).toBe(false);
    expect(
      wasEdited(at('2026-12-01T10:00:00Z', 'a', '2026-12-01T10:05:00Z')),
    ).toBe(true);
  });
});

describe('API answers', () => {
  it('recognises the like and report conflicts', () => {
    expect(isAlreadyLiked(apiError(409, 'ALREADY_LIKED'))).toBe(true);
    expect(isAlreadyLiked(apiError(409, 'CONFLICT'))).toBe(false);
    expect(isNotLiked(apiError(404, 'NOT_FOUND'))).toBe(true);
    expect(isNotLiked(new Error('offline'))).toBe(false);
    expect(isAlreadyReported(apiError(409, 'REPORT_ALREADY_FILED'))).toBe(true);
  });
});

describe('viewerFrom (ACC-10, ACC-11)', () => {
  it('lets only registered users take part', () => {
    expect(viewerFrom({ status: 'loading' })).toEqual({ kind: 'loading' });
    expect(viewerFrom({ status: 'guest' })).toEqual({ kind: 'guest' });
    expect(
      viewerFrom({ status: 'authenticated', user: { id: 'u1', role: 'USER' } }),
    ).toEqual({ kind: 'user', id: 'u1' });
    for (const role of [
      'ADMIN',
      'AIRLINE_MODERATOR',
      'HOTEL_MODERATOR',
    ] as const) {
      expect(
        viewerFrom({ status: 'authenticated', user: { id: 'u2', role } }),
      ).toEqual({
        kind: 'reader',
      });
    }
  });
});
