import { Badge } from '@/shared/ui/badge';

/**
 * A post's tags (BLG-02 shows them on the card and the post page). They become links to each tag's
 * posts with the tag pages (BLG-08); until then they are labels, so no link leads to a missing page.
 * The list is named after its post, so a screen reader's list of lists tells the cards apart.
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
          <Badge variant="secondary">#{tag}</Badge>
        </li>
      ))}
    </ul>
  );
}
