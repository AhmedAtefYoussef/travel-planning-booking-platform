import 'server-only';
import { toApiError } from '@/shared/api/errors';
import { serverApi } from '@/shared/api/server';
import type { Page } from '@/shared/api/types';
import { providerKey } from '../model/account-actions';
import type { AccountFilters } from '../model/accounts-filters';
import type { AnalyticsFilters } from '../model/analytics-filters';
import type { AuditFilters } from '../model/audit-filters';
import type { BookingFilters } from '../model/bookings-filters';
import type { ProviderFilters } from '../model/providers-filters';
import type { AdminReport, ReportFilters } from '../model/reports';
import type {
  AdminAccount,
  AnalyticsResult,
  AdminBooking,
  AdminProvider,
  AuditLog,
  ListFailure,
  ListResult,
} from '../model/types';

const NETWORK_FAILURE: ListFailure = {
  ok: false,
  status: 0,
  message: 'Could not reach the server. Check your connection and try again.',
  fieldErrors: {},
};

type RawPage<T> = {
  items?: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

function toPage<T>(data: RawPage<T>): Page<T> {
  return {
    items: data.items ?? [],
    page: data.page,
    limit: data.limit,
    total: data.total,
    totalPages: data.totalPages,
  };
}

function toFailure(response: Response, body: unknown): ListFailure {
  const error = toApiError(response, body);
  return {
    ok: false,
    status: error.status,
    message: error.message,
    fieldErrors: { ...error.fieldErrors },
  };
}

/** GET /api/admin/bookings (ACC-17), read per request with the visitor's session cookie. */
export async function loadAdminBookings(
  filters: BookingFilters,
  page: number,
): Promise<ListResult<AdminBooking>> {
  // Outside the try: reading cookies must be free to bail out of prerendering.
  const api = await serverApi();
  try {
    const { data, error, response } = await api.GET('/api/admin/bookings', {
      params: { query: { page, ...filters } },
    });
    if (!data) return toFailure(response, error);
    return { ok: true, page: toPage(data) };
  } catch {
    return NETWORK_FAILURE;
  }
}

/** GET /api/admin/audit-logs (GEN-07), read per request with the visitor's session cookie. */
export async function loadAuditLogs(
  filters: AuditFilters,
  page: number,
): Promise<ListResult<AuditLog>> {
  // Outside the try: reading cookies must be free to bail out of prerendering.
  const api = await serverApi();
  try {
    const { data, error, response } = await api.GET('/api/admin/audit-logs', {
      params: { query: { page, ...filters } },
    });
    if (!data) return toFailure(response, error);
    return { ok: true, page: toPage(data) };
  } catch {
    return NETWORK_FAILURE;
  }
}

/** GET /api/admin/accounts (ACC-14), read per request with the visitor's session cookie. */
export async function loadAdminAccounts(
  filters: AccountFilters,
  page: number,
): Promise<ListResult<AdminAccount>> {
  // Outside the try: reading cookies must be free to bail out of prerendering.
  const api = await serverApi();
  try {
    const { data, error, response } = await api.GET('/api/admin/accounts', {
      params: { query: { page, ...filters } },
    });
    if (!data) return toFailure(response, error);
    return { ok: true, page: toPage(data) };
  } catch {
    return NETWORK_FAILURE;
  }
}

/**
 * The names of the airlines and hotels that the accounts on a page manage, so the list can show a
 * name instead of an id. The accounts API sends only the id; GET /api/airlines/:id and
 * GET /api/hotels/:id are public. A provider that cannot be read (deactivated, network) is left out
 * and its row keeps showing the id.
 */
export async function loadProviderNames(
  accounts: readonly AdminAccount[],
): Promise<Record<string, string>> {
  const api = await serverApi();
  const providers = new Map<
    string,
    NonNullable<AdminAccount['assignedProvider']>
  >();
  for (const { assignedProvider } of accounts) {
    if (assignedProvider)
      providers.set(providerKey(assignedProvider), assignedProvider);
  }
  const names: Record<string, string> = {};
  await Promise.all(
    [...providers].map(async ([key, { type, providerId }]) => {
      try {
        const name =
          type === 'AIRLINE'
            ? (
                await api.GET('/api/airlines/{id}', {
                  params: { path: { id: providerId } },
                })
              ).data?.name
            : (
                await api.GET('/api/hotels/{id}', {
                  params: { path: { id: providerId } },
                })
              ).data?.hotel.name;
        if (name) names[key] = name;
      } catch {
        // Keep the id for this provider.
      }
    }),
  );
  return names;
}

/** GET /api/admin/providers (ACC-15), read per request with the visitor's session cookie. */
export async function loadAdminProviders(
  filters: ProviderFilters,
  page: number,
): Promise<ListResult<AdminProvider>> {
  // Outside the try: reading cookies must be free to bail out of prerendering.
  const api = await serverApi();
  try {
    const { data, error, response } = await api.GET('/api/admin/providers', {
      params: { query: { page, ...filters } },
    });
    if (!data) return toFailure(response, error);
    return { ok: true, page: toPage(data) };
  } catch {
    return NETWORK_FAILURE;
  }
}

/** GET /api/admin/reports (GEN-10): OPEN reports by default, newest first, 10 per page. */
export async function loadAdminReports(
  filters: ReportFilters,
  page: number,
): Promise<ListResult<AdminReport>> {
  // Outside the try: reading cookies must be free to bail out of prerendering.
  const api = await serverApi();
  try {
    const { data, error, response } = await api.GET('/api/admin/reports', {
      params: { query: { page, ...filters } },
    });
    if (!data) return toFailure(response, error);
    return { ok: true, page: toPage(data) };
  } catch {
    return NETWORK_FAILURE;
  }
}

/** GET /api/admin/analytics (BON-01): bookings and revenue per provider, read per request. */
export async function loadAdminAnalytics(
  filters: AnalyticsFilters,
): Promise<AnalyticsResult> {
  // Outside the try: reading cookies must be free to bail out of prerendering.
  const api = await serverApi();
  try {
    const { data, error, response } = await api.GET('/api/admin/analytics', {
      params: { query: filters },
    });
    if (!data) return toFailure(response, error);
    return { ok: true, data };
  } catch {
    return NETWORK_FAILURE;
  }
}
