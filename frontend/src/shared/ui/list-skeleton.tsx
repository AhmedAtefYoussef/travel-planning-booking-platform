import { Skeleton } from '@/shared/ui/skeleton';

/**
 * Loading state of one data section, e.g. a table or a set of forms, while the API answers
 * (GEN-04). The page header stays visible around it, so each list has its own loading state.
 */
export function ListSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      <Skeleton className="h-10 w-full" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}
