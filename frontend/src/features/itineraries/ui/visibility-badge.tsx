import { Globe, Lock } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { Itinerary } from '../model/days';

/** ITN-20: Public itineraries appear in shared search; Private ones are visible to their owner only. */
export function VisibilityBadge({
  visibility,
}: {
  visibility: Itinerary['visibility'];
}) {
  return visibility === 'PUBLIC' ? (
    <Badge variant="secondary">
      <Globe aria-hidden="true" data-icon="inline-start" />
      Public
    </Badge>
  ) : (
    <Badge variant="outline">
      <Lock aria-hidden="true" data-icon="inline-start" />
      Private
    </Badge>
  );
}
