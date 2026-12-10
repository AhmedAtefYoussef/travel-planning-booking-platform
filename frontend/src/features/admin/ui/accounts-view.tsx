import { formatCalendarDate } from '@/shared/lib/format';
import { ROUTES } from '@/shared/config/routes';
import { Card, CardContent } from '@/shared/ui/card';
import { Pagination } from '@/shared/ui/pagination';
import {
  AccountStatusBadge,
  accountStatusLabel,
} from '@/shared/ui/status-badge';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table';
import { assignedProviderLabel } from '../model/account-actions';
import {
  ACCOUNT_QUERY_MAX,
  ACCOUNT_ROLES,
  ACCOUNT_ROLE_LABELS,
  ACCOUNT_STATUSES,
  accountsHref,
  type ParsedAccountsQuery,
} from '../model/accounts-filters';
import type { AdminAccount, ListResult } from '../model/types';
import { AccountActions } from './account-row-actions';
import {
  FilterForm,
  FilterSelect,
  FilterText,
  type FilterOption,
} from './filter-controls';
import { AdminListEmpty, ListFailureNotice } from './list-states';

const ROLE_OPTIONS: FilterOption[] = ACCOUNT_ROLES.map((value) => ({
  value,
  label: ACCOUNT_ROLE_LABELS[value],
}));
const STATUS_OPTIONS: FilterOption[] = ACCOUNT_STATUSES.map((value) => ({
  value,
  label: accountStatusLabel(value),
}));

function registeredOn(account: AdminAccount): string {
  return formatCalendarDate(account.registeredAt.slice(0, 10));
}

/** Filters plus the result of one admin accounts request (ACC-14). Row actions are client islands. */
export function AccountsView({
  query,
  result,
  providerNames = {},
}: {
  query: ParsedAccountsQuery;
  result: ListResult<AdminAccount>;
  /** Provider names by `providerKey`, so moderators show a name instead of an id. */
  providerNames?: Readonly<Record<string, string>>;
}) {
  const { filters, page } = query;
  const apiErrors = result.ok ? {} : result.fieldErrors;
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminAccounts}
        label="Filter accounts"
        active={Object.values(filters).some(Boolean)}
      >
        <FilterText
          name="q"
          label="Name or email"
          value={filters.q}
          maxLength={ACCOUNT_QUERY_MAX}
          error={apiErrors.q}
        />
        <FilterSelect
          name="role"
          label="Role"
          allLabel="All roles"
          value={filters.role}
          options={ROLE_OPTIONS}
          error={apiErrors.role}
        />
        <FilterSelect
          name="status"
          label="Status"
          allLabel="All statuses"
          value={filters.status}
          options={STATUS_OPTIONS}
          error={apiErrors.status}
        />
      </FilterForm>

      {!result.ok ? (
        <ListFailureNotice
          failure={result}
          retryHref={accountsHref(filters, page)}
        />
      ) : result.page.items.length === 0 ? (
        <AdminListEmpty
          title="No accounts found"
          page={page}
          filtered={Object.values(filters).some(Boolean)}
          filteredText="No account matches these filters. Try widening them."
          noneText="There are no accounts yet."
          clearHref={ROUTES.adminAccounts}
          firstPageHref={accountsHref(filters, 1)}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.page.total}{' '}
            {result.page.total === 1 ? 'account' : 'accounts'}, page{' '}
            {result.page.page} of {result.page.totalPages}
          </p>
          <div className="hidden md:block">
            <AccountsTable
              items={result.page.items}
              providerNames={providerNames}
            />
          </div>
          <ul className="grid gap-3 md:hidden">
            {result.page.items.map((account) => (
              <li key={account.id}>
                <AccountCard account={account} providerNames={providerNames} />
              </li>
            ))}
          </ul>
          <Pagination
            page={result.page.page}
            totalPages={result.page.totalPages}
            hrefFor={(p) => accountsHref(filters, p)}
          />
        </>
      )}
    </div>
  );
}

function ProviderCell({
  account,
  providerNames,
}: {
  account: AdminAccount;
  providerNames: Readonly<Record<string, string>>;
}) {
  const label = assignedProviderLabel(account.assignedProvider, providerNames);
  return label ? (
    <span className="text-sm break-words">{label}</span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

function AccountsTable({
  items,
  providerNames,
}: {
  items: AdminAccount[];
  providerNames: Readonly<Record<string, string>>;
}) {
  return (
    <Table>
      <TableCaption className="sr-only">Accounts</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Registered</TableHead>
          <TableHead>Provider</TableHead>
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((account) => (
          <TableRow key={account.id}>
            <TableCell className="font-medium whitespace-normal">
              {account.name}
            </TableCell>
            <TableCell className="break-all whitespace-normal">
              {account.email}
            </TableCell>
            <TableCell>{ACCOUNT_ROLE_LABELS[account.role]}</TableCell>
            <TableCell>
              <AccountStatusBadge status={account.status} />
            </TableCell>
            <TableCell>{registeredOn(account)}</TableCell>
            <TableCell className="whitespace-normal">
              <ProviderCell account={account} providerNames={providerNames} />
            </TableCell>
            <TableCell className="whitespace-normal">
              <AccountActions account={account} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AccountCard({
  account,
  providerNames,
}: {
  account: AdminAccount;
  providerNames: Readonly<Record<string, string>>;
}) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="grid min-w-0 gap-0.5">
            <span className="font-medium">{account.name}</span>
            <span className="text-xs break-all text-muted-foreground">
              {account.email}
            </span>
          </div>
          <AccountStatusBadge status={account.status} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Role</dt>
          <dd>{ACCOUNT_ROLE_LABELS[account.role]}</dd>
          <dt className="text-muted-foreground">Registered</dt>
          <dd>{registeredOn(account)}</dd>
          {account.assignedProvider ? (
            <>
              <dt className="text-muted-foreground">Provider</dt>
              <dd>
                <ProviderCell account={account} providerNames={providerNames} />
              </dd>
            </>
          ) : null}
        </dl>
        <AccountActions account={account} />
      </CardContent>
    </Card>
  );
}
