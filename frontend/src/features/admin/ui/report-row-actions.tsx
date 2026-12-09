'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormField } from '@/shared/ui/form-field';
import { Textarea } from '@/shared/ui/textarea';
import { resolveReport } from '../api/admin-api';
import {
  NOTE_MAX,
  RESOLVE_ACTIONS,
  TARGET_TYPE_LABELS,
  describeModerationError,
  resolvedMessage,
  type AdminReport,
  type ResolveAction,
} from '../model/reports';

/** What the row calls; injected so tests need no module mocks. */
export type ResolveReportFn = (
  id: string,
  action: ResolveAction,
  note: string,
) => Promise<{ otherReportsResolved: number }>;

const ORDER: ResolveAction[] = ['DISMISS', 'HIDE', 'DELETE'];

/** The three resolutions of one open report, wired to the API. */
export function ReportActions({ report }: { report: AdminReport }) {
  const router = useRouter();
  return (
    <ReportRowActions
      report={report}
      resolve={resolveReport}
      onResolved={() => router.refresh()}
    />
  );
}

/**
 * GEN-10: dismiss the report, or hide or delete the content, each behind a confirmation (GEN-03)
 * with an optional note kept on the report and in the audit log.
 */
export function ReportRowActions({
  report,
  resolve,
  onResolved,
}: {
  report: AdminReport;
  resolve: ResolveReportFn;
  onResolved: () => void;
}) {
  if (report.status !== 'OPEN') return null;
  return (
    <div className="flex flex-wrap gap-2">
      {ORDER.map((action) => (
        <ResolveButton
          key={action}
          action={action}
          report={report}
          resolve={resolve}
          onResolved={onResolved}
        />
      ))}
    </div>
  );
}

function ResolveButton({
  action,
  report,
  resolve,
  onResolved,
}: {
  action: ResolveAction;
  report: AdminReport;
  resolve: ResolveReportFn;
  onResolved: () => void;
}) {
  const [note, setNote] = useState('');
  const meta = RESOLVE_ACTIONS[action];
  const target = TARGET_TYPE_LABELS[report.targetType].toLowerCase();

  async function confirm() {
    let others = 0;
    try {
      ({ otherReportsResolved: others } = await resolve(
        report.id,
        action,
        note,
      ));
    } catch (error) {
      throw new Error(describeModerationError(error));
    }
    toast.success(resolvedMessage(action, others));
    setNote('');
    onResolved();
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          size="sm"
          variant={
            action === 'DELETE'
              ? 'destructive'
              : action === 'HIDE'
                ? 'secondary'
                : 'outline'
          }
          aria-label={`${meta.label}: ${target} report`}
        >
          {meta.label}
        </Button>
      }
      title={meta.title}
      description={meta.description}
      confirmLabel={meta.label}
      destructive={meta.destructive}
      onOpenChange={(open) => {
        if (!open) setNote('');
      }}
      onConfirm={confirm}
    >
      <FormField
        label="Note (optional)"
        hint={`Kept on the report and in the audit log. ${note.length}/${NOTE_MAX}`}
      >
        {(control) => (
          <Textarea
            {...control}
            value={note}
            maxLength={NOTE_MAX}
            rows={3}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </FormField>
    </ConfirmDialog>
  );
}
