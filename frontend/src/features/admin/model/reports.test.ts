import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  contentKind,
  describeModerationError,
  isObjectId,
  noteBody,
  parseReportsQuery,
  reportsHref,
  resolvedMessage,
} from './reports';

describe('parseReportsQuery and reportsHref (GEN-10, GEN-05)', () => {
  it('defaults to open reports of every type, page 1', () => {
    expect(parseReportsQuery({})).toEqual({
      filters: { status: 'OPEN', targetType: undefined },
      page: 1,
    });
  });

  it('reads status, type and page, case-insensitively', () => {
    expect(
      parseReportsQuery({
        status: 'hidden',
        targetType: 'itinerary',
        page: '3',
      }),
    ).toEqual({
      filters: { status: 'HIDDEN', targetType: 'ITINERARY' },
      page: 3,
    });
  });

  it('drops unknown values instead of failing', () => {
    expect(
      parseReportsQuery({ status: 'NOPE', targetType: 'PHOTO', page: '0' }),
    ).toEqual({
      filters: { status: 'OPEN', targetType: undefined },
      page: 1,
    });
  });

  it('builds short links (OPEN and page 1 are implicit)', () => {
    expect(reportsHref({ status: 'OPEN' })).toBe('/admin/reports');
    expect(reportsHref({ status: 'DELETED', targetType: 'POST' }, 2)).toBe(
      '/admin/reports?status=DELETED&targetType=POST&page=2',
    );
  });
});

describe('notes, messages and ids', () => {
  it('trims the note and leaves an empty one out', () => {
    expect(noteBody('  spam  ')).toEqual({ note: 'spam' });
    expect(noteBody('   ')).toEqual({});
  });

  it('says how many other reports were closed', () => {
    expect(resolvedMessage('DISMISS', 0)).toBe('Report dismissed.');
    expect(resolvedMessage('HIDE', 1)).toBe(
      'Content hidden. 1 other report of it was closed too.',
    );
    expect(resolvedMessage('DELETE', 3)).toBe(
      'Content deleted. 3 other reports of it were closed too.',
    );
  });

  it('maps the API type to the content path segment', () => {
    expect(contentKind('ITINERARY')).toBe('itinerary');
    expect(contentKind('COMMENT')).toBe('comment');
  });

  it('accepts only 24-hex ids', () => {
    expect(isObjectId('6730c5f1e4b0a1b2c3d4e5f6')).toBe(true);
    expect(isObjectId(' 6730C5F1E4B0A1B2C3D4E5F6 ')).toBe(true);
    expect(isObjectId('not-an-id')).toBe(false);
    expect(isObjectId('6730c5f1e4b0a1b2c3d4e5f')).toBe(false);
  });
});

describe('describeModerationError (GEN-16)', () => {
  const err = (
    status: number,
    code: ApiError['code'],
    message = 'x',
    fieldErrors?: Record<string, string>,
  ) => new ApiError({ status, code, message, fieldErrors });

  it('explains the conflicts and a missing item', () => {
    expect(
      describeModerationError(err(409, 'REPORT_ALREADY_RESOLVED')),
    ).toMatch(/Another admin already resolved/);
    expect(describeModerationError(err(409, 'CONTENT_ALREADY_HIDDEN'))).toBe(
      'This content is already hidden.',
    );
    expect(describeModerationError(err(404, 'NOT_FOUND'))).toMatch(
      /no longer exists/,
    );
  });

  it('shows a note field error, or the API message', () => {
    expect(
      describeModerationError(
        err(400, 'VALIDATION_FAILED', 'Validation failed', {
          note: 'note must be shorter',
        }),
      ),
    ).toBe('note must be shorter');
    expect(
      describeModerationError(err(400, 'INVALID_ID', 'id must be a valid id')),
    ).toBe('id must be a valid id');
    expect(describeModerationError(new Error('boom'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
