import { FileQuestion } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

/** A tag the API would reject (not 1-30 characters), BLG-08. */
export default function TagNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8">
      <EmptyState
        icon={FileQuestion}
        title="Tag not found"
        description="A tag is 1 to 30 characters. Browse the blog to find posts."
        action={
          <Button asChild>
            <Link href={ROUTES.blog as Route}>Browse the blog</Link>
          </Button>
        }
      />
    </main>
  );
}
