import { FileQuestion } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

/** An unknown, draft or hidden post (BLG-02, GEN-10): the same friendly 404 for all three. */
export default function PostNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8">
      <EmptyState
        icon={FileQuestion}
        title="Post not found"
        description="This post does not exist, is not published, or was removed."
        action={
          <Button asChild>
            <Link href={ROUTES.blog as Route}>Browse the blog</Link>
          </Button>
        }
      />
    </main>
  );
}
