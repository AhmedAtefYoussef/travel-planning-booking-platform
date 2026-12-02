import type { RefundDetails } from './types';

export type RefundStatus = RefundDetails['status'];

export const REFUND_STATUS_LABELS: Readonly<Record<RefundStatus, string>> = {
  PENDING: 'Pending',
  REFUNDED: 'Refunded',
  FAILED: 'Failed',
};

/** Short explanation of each refund status (PAY-03). */
export const REFUND_STATUS_HELP: Readonly<Record<RefundStatus, string>> = {
  PENDING:
    'Your refund is being processed. It can take a few business days to reach your original payment method.',
  REFUNDED: 'The refund was sent to your original payment method.',
  FAILED:
    'The refund could not be completed. Contact support and quote your booking reference.',
};

/** Badge tone per status, with semantic tokens only. */
export const REFUND_STATUS_TONE: Readonly<Record<RefundStatus, string>> = {
  PENDING: 'bg-warning/12 text-warning',
  REFUNDED: 'bg-success/12 text-success',
  FAILED: 'bg-destructive/12 text-destructive',
};
