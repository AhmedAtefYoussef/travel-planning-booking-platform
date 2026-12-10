import { formatInZone } from '@/shared/lib/format';
import { ROUTES } from '@/shared/config/routes';
import { Card, CardContent } from '@/shared/ui/card';
import { Pagination } from '@/shared/ui/pagination';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table';
import { auditLogsHref, type ParsedAuditQuery } from '../model/audit-filters';
import {
  ACTOR_ROLE_LABELS,
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS,
  AUDIT_TARGET_LABELS,
  AUDIT_TARGET_TYPES,
  compactMetadata,
  shortId,
} from '../model/audit-labels';
import type { AuditLog, ListResult } from '../model/types';
import {
  FilterDate,
  FilterForm,
  FilterSelect,
  FilterText,
  type FilterOption,
} from './filter-controls';
import { AdminListEmpty, ListFailureNotice } from './list-states';

const ACTION_OPTIONS: FilterOption[] = AUDIT_ACTIONS.map((value) => ({
  value,
  label: AUDIT_ACTION_LABELS[value],
}));
const TARGET_OPTIONS: FilterOption[] = AUDIT_TARGET_TYPES.map((value) => ({
  value,
  label: AUDIT_TARGET_LABELS[value],
}));

/** Filters plus the result of one audit-log request (GEN-07). Presentational: no fetching. */
export function AuditView({
  query,
  result,
}: {
  query: ParsedAuditQuery;
  result: ListResult<AuditLog>;
}) {
  const { filters, apiFilters, page, rangeError } = query;
  const apiErrors = result.ok ? {} : result.fieldErrors;
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminAuditLogs}
        label="Filter audit log"
        active={Object.values(filters).some(Boolean)}
      >
        <FilterSelect
          name="action"
          label="Action"
          allLabel="All actions"
          value={filters.action}
          options={ACTION_OPTIONS}
          error={apiErrors.action}
        />
        <FilterSelect
          name="targetType"
          label="Target type"
          allLabel="All targets"
          value={filters.targetType}
          options={TARGET_OPTIONS}
          error={apiErrors.targetType}
        />
        <FilterText
          name="actorId"
          label="Actor id"
          hint="24 hex characters"
          value={filters.actorId}
          maxLength={24}
          error={apiErrors.actorId}
        />
        <div className="grid grid-cols-2 gap-4">
          <FilterDate
            name="from"
            label="From"
            value={filters.from}
            error={apiErrors.from}
          />
          <FilterDate
            name="to"
            label="To"
            value={filters.to}
            error={rangeError ?? apiErrors.to}
          />
        </div>
      </FilterForm>

      {!result.ok ? (
        <ListFailureNotice
          failure={result}
          retryHref={auditLogsHref(apiFilters, page)}
        />
      ) : result.page.items.length === 0 ? (
        <AdminListEmpty
          title="No audit entries found"
          page={page}
          filtered={Object.values(apiFilters).some(Boolean)}
          filteredText="No entry matches these filters. Try widening them."
          noneText="Nothing has been recorded yet."
          clearHref={ROUTES.adminAuditLogs}
          firstPageHref={auditLogsHref(apiFilters, 1)}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.page.total} {result.page.total === 1 ? 'entry' : 'entries'},
            page {result.page.page} of {result.page.totalPages}
          </p>
          <div className="hidden md:block">
            <AuditTable items={result.page.items} />
          </div>
          <ul className="grid gap-3 md:hidden">
            {result.page.items.map((entry) => (
              <li key={entry.id}>
                <AuditCard entry={entry} />
              </li>
            ))}
          </ul>
          <Pagination
            page={result.page.page}
            totalPages={result.page.totalPages}
            hrefFor={(p) => auditLogsHref(apiFilters, p)}
          />
        </>
      )}
    </div>
  );
}

function Metadata({ metadata }: { metadata: AuditLog['metadata'] }) {
  const { entries, more } = compactMetadata(metadata);
  if (entries.length === 0) return <span>—</span>;
  return (
    <ul className="grid gap-0.5 text-xs">
      {entries.map((entry) => (
        <li key={entry.key} className="break-words">
          <span className="text-muted-foreground">{entry.key}:</span>{' '}
          {entry.value}
        </li>
      ))}
      {more > 0 ? (
        <li className="text-muted-foreground">+{more} more</li>
      ) : null}
    </ul>
  );
}

function Actor({ actor }: { actor: AuditLog['actor'] }) {
  return (
    <>
      {ACTOR_ROLE_LABELS[actor.role]}{' '}
      <span
        className="font-mono text-xs text-muted-foreground"
        title={actor.id}
      >
        {shortId(actor.id)}
      </span>
    </>
  );
}

function Target({ entry }: { entry: AuditLog }) {
  return (
    <>
      {AUDIT_TARGET_LABELS[entry.targetType]}{' '}
      <span className="font-mono text-xs break-all text-muted-foreground">
        {entry.targetId}
      </span>
    </>
  );
}

function AuditTable({ items }: { items: AuditLog[] }) {
  return (
    <Table>
      <TableCaption className="sr-only">Audit log, newest first</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Time</TableHead>
          <TableHead>Action</TableHead>
          <TableHead>Actor</TableHead>
          <TableHead>Target</TableHead>
          <TableHead>Reason</TableHead>
          <TableHead>Details</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((entry) => (
          <TableRow key={entry.id} className="align-top">
            <TableCell className="align-top">
              {formatInZone(entry.createdAt, 'UTC')}
            </TableCell>
            <TableCell className="align-top font-medium">
              {AUDIT_ACTION_LABELS[entry.action]}
            </TableCell>
            <TableCell className="align-top">
              <Actor actor={entry.actor} />
            </TableCell>
            <TableCell className="align-top whitespace-normal">
              <Target entry={entry} />
            </TableCell>
            <TableCell className="max-w-64 align-top whitespace-normal">
              {entry.reason ?? '—'}
            </TableCell>
            <TableCell className="max-w-64 align-top whitespace-normal">
              <Metadata metadata={entry.metadata} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AuditCard({ entry }: { entry: AuditLog }) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-2">
        <div className="grid gap-0.5">
          <span className="font-medium">
            {AUDIT_ACTION_LABELS[entry.action]}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatInZone(entry.createdAt, 'UTC')}
          </span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Actor</dt>
          <dd>
            <Actor actor={entry.actor} />
          </dd>
          <dt className="text-muted-foreground">Target</dt>
          <dd>
            <Target entry={entry} />
          </dd>
          <dt className="text-muted-foreground">Reason</dt>
          <dd className="break-words">{entry.reason ?? '—'}</dd>
          <dt className="text-muted-foreground">Details</dt>
          <dd>
            <Metadata metadata={entry.metadata} />
          </dd>
        </dl>
      </CardContent>
    </Card>
  );
}
