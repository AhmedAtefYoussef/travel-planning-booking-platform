import type { Route } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorState } from '@/shared/ui/error-state';
import { bookingsErrorMessage } from '../model/errors';
import type { BookingKind } from '../model/params';
import { bookingsHref } from '../model/hrefs';

/** Back to the list tab the booking belongs to. */
export function BackToBookings({ kind }: { kind: BookingKind }) {
  return (
    <Link
      href={bookingsHref({ kind, group: 'UPCOMING', page: 1 }) as Route}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      My bookings
    </Link>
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
