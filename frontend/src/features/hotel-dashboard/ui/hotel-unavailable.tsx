import { ShieldOff } from 'lucide-react';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

/**
 * ACC-15: an admin deactivated the hotel, so the API hides it (404) and refuses every change. Every
 * dashboard page shows this instead of a bare not-found. Server-safe.
 */
export function HotelUnavailable() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <EmptyState
        icon={ShieldOff}
        title="Your hotel is not available"
        description="An admin has deactivated it, so travellers cannot find it and it cannot be changed. Contact the platform admin to have it reactivated."
        action={
          <Link
            href={ROUTES.home}
            className={buttonVariants({ variant: 'outline' })}
          >
            Back to the home page
          </Link>
        }
      />
    </main>
  );
}
