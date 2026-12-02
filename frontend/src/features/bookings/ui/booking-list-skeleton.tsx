import { Skeleton } from '@/shared/ui/skeleton';

/** Loading state of the bookings list (GEN-16). */
export function BookingListSkeleton() {
  return (
    <div
      className="grid gap-4 md:grid-cols-2"
      role="status"
      aria-label="Loading bookings"
    >
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-44 w-full" />
      ))}
    </div>
  );
}
