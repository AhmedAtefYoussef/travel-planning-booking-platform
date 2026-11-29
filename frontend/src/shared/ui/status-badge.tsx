import { cn } from '@/shared/lib/utils';

export type BookingStatus =
  'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';

const STATUS: Record<BookingStatus, { label: string; tone: string }> = {
  PENDING_PAYMENT: {
    label: 'Pending payment',
    tone: 'bg-warning/12 text-warning',
  },
  CONFIRMED: { label: 'Confirmed', tone: 'bg-success/12 text-success' },
  COMPLETED: { label: 'Completed', tone: 'bg-info/12 text-info' },
  EXPIRED: { label: 'Expired', tone: 'bg-muted text-muted-foreground' },
  CANCELLED: { label: 'Cancelled', tone: 'bg-destructive/12 text-destructive' },
};

/** Human-readable label for a booking status. */
export function bookingStatusLabel(status: BookingStatus): string {
  return STATUS[status].label;
}

type Tone = { label: string; tone: string };

function Pill({ label, tone, className }: Tone & { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Colour-coded booking status pill; the text label always carries the meaning (GEN-11). */
export function StatusBadge({
  status,
  className,
}: {
  status: BookingStatus;
  className?: string;
}) {
  return <Pill {...STATUS[status]} className={className} />;
}

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

const ACCOUNT_STATUS: Record<AccountStatus, Tone> = {
  ACTIVE: { label: 'Active', tone: 'bg-success/12 text-success' },
  SUSPENDED: { label: 'Suspended', tone: 'bg-warning/12 text-warning' },
  DEACTIVATED: {
    label: 'Deactivated',
    tone: 'bg-muted text-muted-foreground',
  },
};

/** Human-readable label for an account status. */
export function accountStatusLabel(status: AccountStatus): string {
  return ACCOUNT_STATUS[status].label;
}

/** Account status pill (ACC-14); the text label always carries the meaning. */
export function AccountStatusBadge({
  status,
  className,
}: {
  status: AccountStatus;
  className?: string;
}) {
  return <Pill {...ACCOUNT_STATUS[status]} className={className} />;
}

const PROVIDER_ACTIVE: Record<'active' | 'inactive', Tone> = {
  active: { label: 'Active', tone: 'bg-success/12 text-success' },
  inactive: { label: 'Inactive', tone: 'bg-muted text-muted-foreground' },
};

/** Whether an airline or hotel is bookable (ACC-15). */
export function ActiveBadge({
  active,
  className,
}: {
  active: boolean;
  className?: string;
}) {
  return (
    <Pill
      {...PROVIDER_ACTIVE[active ? 'active' : 'inactive']}
      className={className}
    />
  );
}
