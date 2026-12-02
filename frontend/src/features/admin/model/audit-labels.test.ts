import { describe, expect, it } from 'vitest';
import {
  ACTOR_ROLE_LABELS,
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS,
  AUDIT_TARGET_LABELS,
  AUDIT_TARGET_TYPES,
  compactMetadata,
  humanizeKey,
  shortId,
} from './audit-labels';

describe('label maps', () => {
  it('label every action and target type with readable text', () => {
    expect(Object.keys(AUDIT_ACTION_LABELS).sort()).toEqual(
      [...AUDIT_ACTIONS].sort(),
    );
    expect(Object.keys(AUDIT_TARGET_LABELS).sort()).toEqual(
      [...AUDIT_TARGET_TYPES].sort(),
    );
    for (const label of [
      ...Object.values(AUDIT_ACTION_LABELS),
      ...Object.values(AUDIT_TARGET_LABELS),
      ...Object.values(ACTOR_ROLE_LABELS),
    ])
      expect(label).not.toMatch(/[A-Z]_[A-Z]/);
  });

  it('labels the roles', () => {
    expect(ACTOR_ROLE_LABELS.AIRLINE_MODERATOR).toBe('Airline moderator');
  });
});

describe('shortId', () => {
  it('keeps the last six characters of a long id', () => {
    expect(shortId('6730c5f1e4b0a1b2c3d4e5f6')).toBe('…d4e5f6');
  });

  it('leaves a short id alone', () => {
    expect(shortId('abc')).toBe('abc');
  });
});

describe('humanizeKey', () => {
  it.each([
    ['previousStatus', 'previous status'],
    ['new_role', 'new role'],
    ['reason', 'reason'],
  ])('%s -> %s', (key, expected) => {
    expect(humanizeKey(key)).toBe(expected);
  });
});

describe('compactMetadata', () => {
  it('is empty for missing or non-object metadata', () => {
    expect(compactMetadata(undefined)).toEqual({ entries: [], more: 0 });
    expect(compactMetadata(null)).toEqual({ entries: [], more: 0 });
    expect(compactMetadata('x')).toEqual({ entries: [], more: 0 });
    expect(compactMetadata(['a'])).toEqual({ entries: [], more: 0 });
  });

  it('lists key and value pairs', () => {
    expect(
      compactMetadata({ previousStatus: 'ACTIVE', count: 2, flag: false }),
    ).toEqual({
      entries: [
        { key: 'previous status', value: 'ACTIVE' },
        { key: 'count', value: '2' },
        { key: 'flag', value: 'false' },
      ],
      more: 0,
    });
  });

  it('caps the entries and counts the rest', () => {
    const result = compactMetadata({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 });
    expect(result.entries).toHaveLength(4);
    expect(result.more).toBe(2);
  });

  it('clips long values and flattens nested ones to one line', () => {
    const result = compactMetadata({
      note: 'x'.repeat(200),
      nested: { a: { b: 'y'.repeat(200) } },
      empty: null,
    });
    expect(result.entries[0].value).toHaveLength(60);
    expect(result.entries[0].value.endsWith('…')).toBe(true);
    expect(result.entries[1].value.length).toBeLessThanOrEqual(60);
    expect(result.entries[2].value).toBe('—');
  });
});
