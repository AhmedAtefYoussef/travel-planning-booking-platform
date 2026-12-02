/** Filters of the admin accounts list (ACC-14): parsed from the URL, dropped when invalid. */
import { z } from 'zod';
import { ROUTES } from '@/shared/config/routes';
import type { AccountStatus } from '@/shared/ui/status-badge';
import { ACTOR_ROLE_LABELS } from './audit-labels';
import {
  firstParam,
  pageSchema,
  withParams,
  type RawQuery,
} from './search-params';
import type { AdminAccount } from './types';

export type AccountRole = AdminAccount['role'];

export const ACCOUNT_ROLES = [
  'USER',
  'ADMIN',
  'AIRLINE_MODERATOR',
  'HOTEL_MODERATOR',
] as const satisfies readonly AccountRole[];

export const ACCOUNT_ROLE_LABELS: Record<AccountRole, string> =
  ACTOR_ROLE_LABELS;

export const ACCOUNT_STATUSES = [
  'ACTIVE',
  'SUSPENDED',
  'DEACTIVATED',
] as const satisfies readonly AccountStatus[];

/** The API accepts 1 to 100 characters for the text search. */
export const ACCOUNT_QUERY_MAX = 100;

export type AccountFilters = {
  q?: string;
  role?: AccountRole;
  status?: AccountStatus;
};

export type ParsedAccountsQuery = {
  filters: AccountFilters;
  page: number;
};

const schema = z.object({
  q: z.string().max(ACCOUNT_QUERY_MAX).optional().catch(undefined),
  role: z.enum(ACCOUNT_ROLES).optional().catch(undefined),
  status: z.enum(ACCOUNT_STATUSES).optional().catch(undefined),
  page: pageSchema,
});

export function parseAccountsQuery(query: RawQuery): ParsedAccountsQuery {
  const { page, ...filters } = schema.parse({
    q: firstParam(query, 'q'),
    role: firstParam(query, 'role'),
    status: firstParam(query, 'status'),
    page: firstParam(query, 'page'),
  });
  return { filters, page };
}

/** Link to a page of the accounts list with the given filters. */
export function accountsHref(filters: AccountFilters, page = 1): string {
  return withParams(ROUTES.adminAccounts, { ...filters, page });
}
