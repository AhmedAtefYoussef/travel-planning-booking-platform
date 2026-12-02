/** Filters of the audit log (GEN-07): parsed from the URL, dropped when invalid. */
import { z } from 'zod';
import { ROUTES } from '@/shared/config/routes';
import {
  RANGE_ERROR,
  firstParam,
  isBackwardsRange,
  pageSchema,
  withParams,
  ymdSchema,
  type RawQuery,
} from './search-params';
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  type AuditAction,
  type AuditTargetType,
} from './audit-labels';

/** A MongoDB ObjectId as 24 hex characters. */
export const ACTOR_ID_PATTERN = /^[a-f0-9]{24}$/i;

export type AuditFilters = {
  action?: AuditAction;
  targetType?: AuditTargetType;
  actorId?: string;
  from?: string;
  to?: string;
};

export type ParsedAuditQuery = {
  filters: AuditFilters;
  apiFilters: AuditFilters;
  page: number;
  rangeError?: string;
};

const schema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional().catch(undefined),
  targetType: z.enum(AUDIT_TARGET_TYPES).optional().catch(undefined),
  actorId: z.string().regex(ACTOR_ID_PATTERN).optional().catch(undefined),
  from: ymdSchema.optional().catch(undefined),
  to: ymdSchema.optional().catch(undefined),
  page: pageSchema,
});

export function parseAuditQuery(query: RawQuery): ParsedAuditQuery {
  const { page, ...filters } = schema.parse({
    action: firstParam(query, 'action'),
    targetType: firstParam(query, 'targetType'),
    actorId: firstParam(query, 'actorId'),
    from: firstParam(query, 'from'),
    to: firstParam(query, 'to'),
    page: firstParam(query, 'page'),
  });
  if (!isBackwardsRange(filters.from, filters.to))
    return { filters, apiFilters: filters, page };
  return {
    filters,
    apiFilters: { ...filters, from: undefined, to: undefined },
    page,
    rangeError: RANGE_ERROR,
  };
}

/** Link to a page of the audit log with the given filters. */
export function auditLogsHref(filters: AuditFilters, page = 1): string {
  return withParams(ROUTES.adminAuditLogs, { ...filters, page });
}
