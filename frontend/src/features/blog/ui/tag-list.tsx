/**
 * A post's tags (BLG-02 shows them on the card and the post page). They become links to each tag's
 * posts with the tag pages (BLG-08); until then they are labels, so no link leads to a missing page.
 */
export function TagList({ tags }: { tags: readonly string[] }) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li
          key={tag}
          className="inline-flex rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
        >
          #{tag}
        </li>
      ))}
    </ul>
  );
}
