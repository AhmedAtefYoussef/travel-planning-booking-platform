import { EyeOff, FileText, Globe } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { MyPostSummary } from '../model/editor';

/**
 * BLG-03: where a post stands. Drafts are visible to their author only; a post hidden by an admin
 * (GEN-10) stays published but readers cannot open it. The text carries the meaning, not the colour
 * (GEN-11).
 */
export function PostStatusBadges({
  post,
}: {
  post: Pick<MyPostSummary, 'status' | 'isHidden'>;
}) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {post.status === 'PUBLISHED' ? (
        <Badge variant="secondary">
          <Globe aria-hidden="true" data-icon="inline-start" />
          Published
        </Badge>
      ) : (
        <Badge variant="outline">
          <FileText aria-hidden="true" data-icon="inline-start" />
          Draft
        </Badge>
      )}
      {post.isHidden ? (
        <Badge variant="destructive">
          <EyeOff aria-hidden="true" data-icon="inline-start" />
          Hidden by an admin
        </Badge>
      ) : null}
    </span>
  );
}
