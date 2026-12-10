import { ROUTES } from '@/shared/config/routes';
import { Card, CardContent } from '@/shared/ui/card';
import { Pagination } from '@/shared/ui/pagination';
import { ActiveBadge } from '@/shared/ui/status-badge';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table';
import {
  PROVIDER_KINDS,
  PROVIDER_KIND_LABELS,
  PROVIDER_QUERY_MAX,
  PROVIDER_STATUSES,
  PROVIDER_STATUS_LABELS,
  providerDetail,
  providerKind,
  providersHref,
  type ParsedProvidersQuery,
} from '../model/providers-filters';
import type { AdminProvider, ListResult } from '../model/types';
import {
  FilterForm,
  FilterSelect,
  FilterText,
  type FilterOption,
} from './filter-controls';
import { AdminListEmpty, ListFailureNotice } from './list-states';
import { ProviderActions } from './provider-row-actions';

const TYPE_OPTIONS: FilterOption[] = PROVIDER_KINDS.map((value) => ({
  value,
  label: PROVIDER_KIND_LABELS[value],
}));
const STATUS_OPTIONS: FilterOption[] = PROVIDER_STATUSES.map((value) => ({
  value,
  label: PROVIDER_STATUS_LABELS[value],
}));

/** Filters plus the result of one admin providers request (ACC-15). Row actions are client islands. */
export function ProvidersView({
  query,
  result,
}: {
  query: ParsedProvidersQuery;
  result: ListResult<AdminProvider>;
}) {
  const { filters, page } = query;
  const apiErrors = result.ok ? {} : result.fieldErrors;
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminProviders}
        label="Filter providers"
        active={Object.values(filters).some(Boolean)}
      >
        <FilterSelect
          name="type"
          label="Type"
          allLabel="Airlines and hotels"
          value={filters.type}
          options={TYPE_OPTIONS}
          error={apiErrors.type}
        />
        <FilterSelect
          name="status"
          label="Status"
          allLabel="All statuses"
          value={filters.status}
          options={STATUS_OPTIONS}
          error={apiErrors.status}
        />
        <FilterText
          name="q"
          label="Name or airline code"
          value={filters.q}
          maxLength={PROVIDER_QUERY_MAX}
          error={apiErrors.q}
        />
      </FilterForm>

      {!result.ok ? (
        <ListFailureNotice
          failure={result}
          retryHref={providersHref(filters, page)}
        />
      ) : result.page.items.length === 0 ? (
        <AdminListEmpty
          title="No providers found"
          page={page}
          filtered={Object.values(filters).some(Boolean)}
          filteredText="No airline or hotel matches these filters. Try widening them."
          noneText="There are no airlines or hotels yet."
          clearHref={ROUTES.adminProviders}
          firstPageHref={providersHref(filters, 1)}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.page.total}{' '}
            {result.page.total === 1 ? 'provider' : 'providers'}, page{' '}
            {result.page.page} of {result.page.totalPages}
          </p>
          <div className="hidden md:block">
            <ProvidersTable items={result.page.items} />
          </div>
          <ul className="grid gap-3 md:hidden">
            {result.page.items.map((provider) => (
              <li key={provider.id}>
                <ProviderCard provider={provider} />
              </li>
            ))}
          </ul>
          <Pagination
            page={result.page.page}
            totalPages={result.page.totalPages}
            hrefFor={(p) => providersHref(filters, p)}
          />
        </>
      )}
    </div>
  );
}

function ProvidersTable({ items }: { items: AdminProvider[] }) {
  return (
    <Table>
      <TableCaption className="sr-only">
        Airlines and hotels by name
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Code or city</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((provider) => (
          <TableRow key={provider.id}>
            <TableCell className="font-medium whitespace-normal">
              {provider.name}
            </TableCell>
            <TableCell>
              {PROVIDER_KIND_LABELS[providerKind(provider)]}
            </TableCell>
            <TableCell className="font-mono text-xs">
              {providerDetail(provider)}
            </TableCell>
            <TableCell>
              <ActiveBadge active={provider.isActive} />
            </TableCell>
            <TableCell>
              <ProviderActions provider={provider} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ProviderCard({ provider }: { provider: AdminProvider }) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <span className="font-medium">{provider.name}</span>
          <ActiveBadge active={provider.isActive} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Type</dt>
          <dd>{PROVIDER_KIND_LABELS[providerKind(provider)]}</dd>
          <dt className="text-muted-foreground">Code or city</dt>
          <dd className="font-mono text-xs">{providerDetail(provider)}</dd>
        </dl>
        <ProviderActions provider={provider} />
      </CardContent>
    </Card>
  );
}
