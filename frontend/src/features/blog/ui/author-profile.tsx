import { Map, UserRound } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { BackLink } from '@/shared/ui/back-link';
import { Card } from '@/shared/ui/card';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageHeader } from '@/shared/ui/page-header';
import { Pagination } from '@/shared/ui/pagination';
import type { AuthorPage } from '../api/posts.server';
import { countLabel, formatPostDate } from '../model/format';
import { authorHref } from '../model/paths';
import { PostList } from './post-card';

/**
 * BLG-12 public author page: name, join date, published posts and public itineraries (ITN-20),
 * 10 per page each. Pure and cookie-free, so the page can be cached (ISR) and shared by everyone.
 * Each list pages on its own query param and keeps the other list's page in its links.
 */
export function AuthorProfile({ author }: { author: AuthorPage }) {
  const { id, posts, itineraries } = author;
  const postsPage = posts.page;
  const itinerariesPage = itineraries.page;
  return (
    <div className="grid gap-8">
      <BackLink href={ROUTES.blog}>Back to the blog</BackLink>
      <PageHeader
        title={author.name}
        description={`Member since ${formatPostDate(author.joinedAt)}`}
      />

      <section aria-labelledby="author-posts" className="grid gap-4">
        <h2 id="author-posts" className="text-xl font-semibold">
          Posts{' '}
          <span className="text-base font-normal text-muted-foreground">
            ({posts.total})
          </span>
        </h2>
        {posts.items.length === 0 ? (
          <EmptyState
            icon={UserRound}
            title={postsPage > 1 ? 'No posts on this page' : 'No posts yet'}
            description={
              postsPage > 1
                ? 'This page is past the end of the list.'
                : `${author.name} has not published any posts yet.`
            }
          />
        ) : (
          <>
            <PostList posts={posts.items} />
            <Pagination
              label="Posts pagination"
              page={postsPage}
              totalPages={posts.totalPages}
              hrefFor={(p) =>
                authorHref(id, { posts: p, itineraries: itinerariesPage })
              }
            />
          </>
        )}
      </section>

      <section aria-labelledby="author-itineraries" className="grid gap-4">
        <h2 id="author-itineraries" className="text-xl font-semibold">
          Public itineraries{' '}
          <span className="text-base font-normal text-muted-foreground">
            ({itineraries.total})
          </span>
        </h2>
        {itineraries.items.length === 0 ? (
          <EmptyState
            icon={Map}
            title="No public itineraries"
            description={`${author.name} has not shared any itineraries.`}
          />
        ) : (
          <>
            <ul className="grid gap-3">
              {itineraries.items.map((trip) => (
                <li key={trip.id}>
                  <Card className="px-5 py-3 text-base">
                    <h3 className="font-semibold">
                      <Link
                        href={
                          `${ROUTES.itineraries}/${encodeURIComponent(trip.id)}` as Route
                        }
                        className="rounded-sm hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        {trip.title}
                      </Link>
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {countLabel(trip.days, 'day', 'days')} · starts{' '}
                      <time dateTime={trip.startDate}>
                        {formatPostDate(trip.startDate)}
                      </time>
                      {trip.countries.length > 0
                        ? ` · ${trip.countries.join(', ')}`
                        : ''}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
            <Pagination
              label="Itineraries pagination"
              page={itinerariesPage}
              totalPages={itineraries.totalPages}
              hrefFor={(p) =>
                authorHref(id, { posts: postsPage, itineraries: p })
              }
            />
          </>
        )}
      </section>
    </div>
  );
}
