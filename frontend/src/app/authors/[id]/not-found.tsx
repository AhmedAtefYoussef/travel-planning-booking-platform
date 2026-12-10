import { FileQuestion } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

/** An unknown or deactivated author (BLG-12, ACC-12). */
export default function AuthorNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8">
      <EmptyState
        icon={FileQuestion}
        title="Author not found"
        description="This author does not exist or is no longer available."
        action={
          <Button asChild>
            <Link href={ROUTES.blog as Route}>Browse the blog</Link>
          </Button>
        }
      />
    </main>
  );
}
