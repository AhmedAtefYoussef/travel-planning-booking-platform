import { Search } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

/**
 * BLG-09 search box. A plain GET form to /blog, so it works before any script loads and the
 * keyword lives in the URL (shareable, Back-friendly, GEN-14/15). Searching restarts at page 1
 * because the page param is not part of the form.
 */
export function PostSearchForm({ q }: { q?: string }) {
  return (
    <form
      role="search"
      method="get"
      action={ROUTES.blog}
      className="flex flex-wrap items-end gap-2"
    >
      <div className="grid min-w-56 flex-1 gap-1.5">
        <Label htmlFor="blog-search">Search posts</Label>
        <Input
          id="blog-search"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Title, tag or author"
          autoComplete="off"
        />
      </div>
      <Button type="submit">
        <Search aria-hidden="true" />
        Search
      </Button>
      {q ? (
        <Button asChild variant="ghost">
          <Link href={ROUTES.blog as Route}>Clear search</Link>
        </Button>
      ) : null}
    </form>
  );
}
