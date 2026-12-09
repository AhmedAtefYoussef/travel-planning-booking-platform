import { api, unwrap } from '@/shared/api/client';
import type { ReportTarget } from '../model/report';

/** GEN-09: reports a post, comment, review or itinerary once, with a reason for the admins (GEN-10). */
export async function reportContent(
  targetType: ReportTarget,
  targetId: string,
  reason: string,
): Promise<void> {
  await unwrap(
    api.POST('/api/reports', { body: { targetType, targetId, reason } }),
  );
}
