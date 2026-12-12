import { describe, expect, it } from 'vitest';
import { forwardedFor } from './forwarded-for';

describe('forwardedFor (ADR-0007)', () => {
  it('passes the edge-written chain on unchanged', () => {
    expect(forwardedFor('203.0.113.7, 10.0.0.2')).toEqual({
      'x-forwarded-for': '203.0.113.7, 10.0.0.2',
    });
  });

  it.each([null, undefined, '', '   '])('adds nothing for %j', (value) => {
    expect(forwardedFor(value)).toEqual({});
  });
});
