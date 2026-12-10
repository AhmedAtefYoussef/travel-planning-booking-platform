import type { ReactNode } from 'react';
import { BackLink } from '@/shared/ui/back-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorState } from '@/shared/ui/error-state';
import { bookingsErrorMessage } from '../model/errors';
import type { BookingKind } from '../model/params';
import { bookingsHref } from '../model/hrefs';

/** Back to the list tab the booking belongs to (GEN-14). */
export function BackToBookings({ kind }: { kind: BookingKind }) {
  return (
    <BackLink href={bookingsHref({ kind, group: 'UPCOMING', page: 1 })}>
      My bookings
    </BackLink>
  );
}

export function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

export function DetailError({
  status,
  code,
}: {
  status: number;
  code?: string;
}) {
  return (
    <ErrorState
      title="We could not load this booking"
      message={bookingsErrorMessage(status, code)}
    />
  );
}
