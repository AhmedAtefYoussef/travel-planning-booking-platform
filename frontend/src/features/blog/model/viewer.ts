import type { UserProfile } from '@/shared/api/types';

/**
 * Who is looking at a post, as far as liking, commenting and reporting go (ACC-10, ACC-11). Only
 * the USER role may take part; admins and providers read only, so the page never offers an action
 * the API would refuse with 403. `loading` shows no actions until the session is known.
 */
export type Viewer =
  | { kind: 'loading' }
  | { kind: 'guest' }
  | { kind: 'user'; id: string }
  | { kind: 'reader' };

export function viewerFrom(
  state:
    | { status: 'loading' }
    | { status: 'guest' }
    | { status: 'authenticated'; user: Pick<UserProfile, 'id' | 'role'> },
): Viewer {
  if (state.status === 'loading') return { kind: 'loading' };
  if (state.status === 'guest') return { kind: 'guest' };
  return state.user.role === 'USER'
    ? { kind: 'user', id: state.user.id }
    : { kind: 'reader' };
}
