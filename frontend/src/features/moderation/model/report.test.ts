import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  REPORT_REASON_MAX,
  isAlreadyReported,
  reportReasonError,
} from './report';

describe('report rules (GEN-09)', () => {
  it('asks for a report reason of 1 to 500 characters', () => {
    expect(reportReasonError('  ')).toBe('Tell us what is wrong with it.');
    expect(reportReasonError('Spam')).toBeNull();
    expect(reportReasonError('x'.repeat(REPORT_REASON_MAX + 1))).toMatch(/500/);
  });

  it('recognises the already-reported conflict', () => {
    const conflict = new ApiError({
      status: 409,
      code: 'REPORT_ALREADY_FILED',
      message: 'x',
    });
    expect(isAlreadyReported(conflict)).toBe(true);
    expect(isAlreadyReported(new Error('offline'))).toBe(false);
  });
});
