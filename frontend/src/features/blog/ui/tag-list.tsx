import type { Route } from 'next';
import Link from 'next/link';
import { Badge } from '@/shared/ui/badge';
import { tagPath } from '../model/paths';

/**
 * A post's tags (BLG-02 shows them on the card and the post page). Each one links to the page
 * listing the published posts with that tag (BLG-08). The list is named after its post, so a screen
 * reader's list of lists tells the cards apart.
 */
export function TagList({
  tags,
  postTitle,
}: {
  tags: readonly string[];
  postTitle: string;
}) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label={`Tags for ${postTitle}`} className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li key={tag}>
          <Badge variant="secondary" asChild>
            <Link
              href={tagPath(tag) as Route}
              className="focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              #{tag}
            </Link>
          </Badge>
        </li>
      ))}
    </ul>
  );
}
