'use client';

import { Flag } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormField } from '@/shared/ui/form-field';
import { Textarea } from '@/shared/ui/textarea';
import { reportContent } from '../api/report-api';
import {
  REPORT_REASON_MAX,
  isAlreadyReported,
  reportReasonError,
  type ReportTarget,
} from '../model/report';

const NOUN: Record<ReportTarget, string> = {
  POST: 'post',
  COMMENT: 'comment',
  REVIEW: 'review',
  ITINERARY: 'itinerary',
};

/**
 * GEN-09: reports a post, comment, review or itinerary to the admins (GEN-10) with a reason of 1-500 characters.
 * Each user reports an item at most once: when the API answers 409 REPORT_ALREADY_FILED the dialog
 * closes and says so, since there is nothing left to do.
 */
export function ReportButton({
  targetType,
  targetId,
  itemName,
}: {
  targetType: ReportTarget;
  targetId: string;
  /** Says which item the button is for, e.g. `comment by Omar`, for screen readers. */
  itemName: string;
}) {
  const [reason, setReason] = useState('');
  const noun = NOUN[targetType];

  async function send() {
    const problem = reportReasonError(reason);
    // ConfirmDialog shows a thrown message and stays open.
    if (problem) throw new Error(problem);
    try {
      await reportContent(targetType, targetId, reason.trim());
      toast.success(`Thanks. An admin will review this ${noun}.`);
    } catch (error) {
      if (isAlreadyReported(error)) {
        toast.info(`You have already reported this ${noun}.`);
        return;
      }
      throw new Error(describeApiError(error).message);
    }
  }

  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Report ${itemName}`}>
          <Flag aria-hidden="true" />
          Report
        </Button>
      }
      title={`Report this ${noun}?`}
      description="Tell the admins what is wrong with it. They decide whether to hide or remove it. Each item can be reported once."
      confirmLabel="Send report"
      onOpenChange={(open) => {
        if (!open) setReason('');
      }}
      onConfirm={send}
    >
      <FormField
        label="Reason"
        required
        hint={`${reason.length} / ${REPORT_REASON_MAX}`}
      >
        {(control) => (
          <Textarea
            {...control}
            value={reason}
            maxLength={REPORT_REASON_MAX}
            rows={3}
            placeholder="For example: spam, offensive language, false information"
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </FormField>
    </ConfirmDialog>
  );
}
