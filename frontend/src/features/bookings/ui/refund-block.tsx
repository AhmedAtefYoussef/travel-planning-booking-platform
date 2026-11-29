import { formatMoney } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import {
  REFUND_STATUS_HELP,
  REFUND_STATUS_LABELS,
  REFUND_STATUS_TONE,
  type RefundStatus,
} from '../model/refund';

export type RefundSummary = {
  status: RefundStatus;
  amountMinor: number;
  currency: string;
  /** Known once GET /api/refunds/{id} was loaded. */
  refundPercent?: number;
};

/** The refund issued for a cancelled booking (PAY-03): amount, percent, status and what it means. */
export function RefundBlock({ refund }: { refund: RefundSummary }) {
  return (
    <Card aria-labelledby="refund-heading" role="region">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle id="refund-heading" className="text-base">
            Refund
          </CardTitle>
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
              REFUND_STATUS_TONE[refund.status],
            )}
          >
            {REFUND_STATUS_LABELS[refund.status]}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-lg font-semibold tabular-nums">
          {formatMoney(refund.amountMinor, refund.currency)}
          {refund.refundPercent === undefined ? null : (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              ({refund.refundPercent}% of the booking)
            </span>
          )}
        </p>
        <p className="text-sm text-muted-foreground">
          {REFUND_STATUS_HELP[refund.status]}
        </p>
      </CardContent>
    </Card>
  );
}
