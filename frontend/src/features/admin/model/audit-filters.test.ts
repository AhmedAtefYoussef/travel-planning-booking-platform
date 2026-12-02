import { describe, expect, it } from 'vitest';
import { auditLogsHref, parseAuditQuery } from './audit-filters';
import { AUDIT_ACTIONS, AUDIT_TARGET_TYPES } from './audit-labels';
import { RANGE_ERROR } from './search-params';

const ACTOR = '6730c5f1e4b0a1b2c3d4e5f6';

describe('parseAuditQuery', () => {
  it('returns page 1 and no filters for an empty query', () => {
    const parsed = parseAuditQuery({});
    expect(parsed.page).toBe(1);
    expect(Object.values(parsed.filters).some(Boolean)).toBe(false);
  });

  it('keeps valid values', () => {
    const parsed = parseAuditQuery({
      action: 'RESET_PASSWORD',
      targetType: 'USER',
      actorId: ACTOR,
      from: '2026-11-01',
      to: '2026-11-30',
      page: '2',
    });
    expect(parsed.filters).toEqual({
      action: 'RESET_PASSWORD',
      targetType: 'USER',
      actorId: ACTOR,
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(parsed.page).toBe(2);
  });

  it.each(AUDIT_ACTIONS)('accepts action %s', (action) => {
    expect(parseAuditQuery({ action }).filters.action).toBe(action);
  });

  it.each(AUDIT_TARGET_TYPES)('accepts target type %s', (targetType) => {
    expect(parseAuditQuery({ targetType }).filters.targetType).toBe(targetType);
  });

  it('drops invalid values', () => {
    const parsed = parseAuditQuery({
      action: 'EXPLODE',
      targetType: 'user',
      actorId: 'not-an-id',
      from: '2026-13-01',
      page: 'x',
    });
    expect(Object.values(parsed.filters).some(Boolean)).toBe(false);
    expect(parsed.page).toBe(1);
  });

  it.each([ACTOR.slice(1), `${ACTOR}0`, 'g'.repeat(24)])(
    'rejects actor id %j',
    (actorId) => {
      expect(parseAuditQuery({ actorId }).filters.actorId).toBeUndefined();
    },
  );

  it('flags a backwards range and drops the dates from the API filters', () => {
    const parsed = parseAuditQuery({
      actorId: ACTOR,
      from: '2026-11-30',
      to: '2026-11-01',
    });
    expect(parsed.rangeError).toBe(RANGE_ERROR);
    expect(parsed.apiFilters.from).toBeUndefined();
    expect(parsed.apiFilters.to).toBeUndefined();
    expect(parsed.apiFilters.actorId).toBe(ACTOR);
  });
});

describe('auditLogsHref', () => {
  it('is the bare path with no filters', () => {
    expect(auditLogsHref({})).toBe('/admin/audit-logs');
  });

  it('keeps filters and adds the page after page 1', () => {
    expect(auditLogsHref({ action: 'HIDE_CONTENT', actorId: ACTOR }, 3)).toBe(
      `/admin/audit-logs?action=HIDE_CONTENT&actorId=${ACTOR}&page=3`,
    );
  });
});
