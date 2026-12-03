import { Flag } from 'lucide-react';
import { ROUTES } from '@/shared/config/routes';
import { formatInZone } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent } from '@/shared/ui/card';
import { EmptyState } from '@/shared/ui/empty-state';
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
import { shortId } from '../model/audit-labels';
import {
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  TARGET_TYPES,
  TARGET_TYPE_LABELS,
  reportsHref,
  type AdminReport,
  type ParsedReportsQuery,
} from '../model/reports';
import type { ListResult } from '../model/types';
import { FilterForm, FilterSelect, type FilterOption } from './filter-controls';
import { ListFailureNotice } from './list-states';
import { ReportActions } from './report-row-actions';

const STATUS_OPTIONS: FilterOption[] = REPORT_STATUSES.filter(
  (s) => s !== 'OPEN',
).map((value) => ({ value, label: REPORT_STATUS_LABELS[value] }));
const TYPE_OPTIONS: FilterOption[] = TARGET_TYPES.map((value) => ({
  value,
  label: TARGET_TYPE_LABELS[value],
}));

const when = (iso: string) => formatInZone(iso, 'UTC');

/**
 * GEN-10 reports list: OPEN first by default, filter by status and content type, 10 per page
 * (GEN-05). Each open report has dismiss / hide / delete as client islands that refresh the list.
 */
export function ReportsView({
  query,
  result,
}: {
  query: ParsedReportsQuery;
  result: ListResult<AdminReport>;
}) {
  const { filters, page } = query;
  const apiErrors = result.ok ? {} : result.fieldErrors;
  const open = filters.status === 'OPEN';
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminReports}
        label="Filter reports"
        active={!open || Boolean(filters.targetType)}
      >
        <FilterSelect
          name="status"
          label="Status"
          allLabel="Open"
          value={open ? undefined : filters.status}
          options={STATUS_OPTIONS}
          error={apiErrors.status}
        />
        <FilterSelect
          name="targetType"
          label="Content type"
          allLabel="All content"
          value={filters.targetType}
          options={TYPE_OPTIONS}
          error={apiErrors.targetType}
        />
      </FilterForm>

      {!result.ok ? (
        <ListFailureNotice
          failure={result}
          retryHref={reportsHref(filters, page)}
        />
      ) : result.page.items.length === 0 ? (
        <EmptyState
          icon={Flag}
          title={open ? 'No open reports' : 'No reports found'}
          description={
            open
              ? 'Nothing is waiting for a decision. New reports from users appear here.'
              : 'No report matches these filters.'
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.page.total} {result.page.total === 1 ? 'report' : 'reports'}
            , page {result.page.page} of {result.page.totalPages}
          </p>
          <div className="hidden md:block">
            <ReportsTable items={result.page.items} />
          </div>
          <ul className="grid gap-3 md:hidden">
            {result.page.items.map((report) => (
              <li key={report.id}>
                <ReportCard report={report} />
              </li>
            ))}
          </ul>
          <Pagination
            page={result.page.page}
            totalPages={result.page.totalPages}
            hrefFor={(p) => reportsHref(filters, p)}
          />
        </>
      )}
    </div>
  );
}

function Outcome({ report }: { report: AdminReport }) {
  if (report.status === 'OPEN') return <ReportActions report={report} />;
  return (
    <div className="grid gap-1 text-sm">
      <Badge variant="secondary">{REPORT_STATUS_LABELS[report.status]}</Badge>
      {report.resolvedAt ? (
        <span className="text-xs text-muted-foreground">
          {when(report.resolvedAt)} UTC
        </span>
      ) : null}
      {report.resolutionNote ? (
        <span className="text-xs whitespace-normal">
          {report.resolutionNote}
        </span>
      ) : null}
    </div>
  );
}

function ContentRef({ report }: { report: AdminReport }) {
  return (
    <span className="grid">
      <span>{TARGET_TYPE_LABELS[report.targetType]}</span>
      <span
        className="font-mono text-xs text-muted-foreground"
        title={report.targetId}
      >
        {report.targetId}
      </span>
    </span>
  );
}

function ReportsTable({ items }: { items: AdminReport[] }) {
  return (
    <Table>
      <TableCaption className="sr-only">Reports, newest first</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Reported</TableHead>
          <TableHead>Content</TableHead>
          <TableHead>Reason</TableHead>
          <TableHead>Reporter</TableHead>
          <TableHead>Decision</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((report) => (
          <TableRow key={report.id}>
            <TableCell className="text-sm whitespace-nowrap">
              {when(report.createdAt)} UTC
            </TableCell>
            <TableCell>
              <ContentRef report={report} />
            </TableCell>
            <TableCell className="max-w-72 text-sm whitespace-normal">
              {report.reason}
            </TableCell>
            <TableCell className="font-mono text-xs" title={report.reporterId}>
              {shortId(report.reporterId)}
            </TableCell>
            <TableCell>
              <Outcome report={report} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ReportCard({ report }: { report: AdminReport }) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <ContentRef report={report} />
          <span className="text-xs text-muted-foreground">
            {when(report.createdAt)} UTC
          </span>
        </div>
        <p className="text-sm">{report.reason}</p>
        <Outcome report={report} />
      </CardContent>
    </Card>
  );
}
