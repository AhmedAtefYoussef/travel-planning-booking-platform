/**
 * Where to send someone after they log in or finish a forced password change (ACC-04, ACC-07a,
 * ACC-10, ACC-13). Pure, so every branch is unit tested.
 */
import {
  CHANGE_PASSWORD_PATH,
  HOME_PATH,
  canAccess,
  isAuthPage,
  safeNextPath,
  withNext,
} from '@/features/auth';
import type { Role } from '@/shared/api/types';

function pathOf(target: string): string {
  return target.split(/[?#]/)[0];
}

/**
 * The page the guest wanted (`next`) when it is a same-site path their role may open, otherwise the
 * role's home page from the API (`homePath`).
 */
export function returnPath(
  next: string | null | undefined,
  role: Role,
  homePath?: string,
): string {
  const home = safeNextPath(homePath, HOME_PATH[role]);
  const target = safeNextPath(next, '');
  if (
    !target ||
    isAuthPage(target) ||
    pathOf(target) === CHANGE_PASSWORD_PATH ||
    !canAccess(target, role)
  ) {
    return home;
  }
  return target;
}

/**
 * After login: a temporary password must be changed first (the API refuses everything else with
 * 403 PASSWORD_CHANGE_REQUIRED), keeping `next` so the user still lands where they were going.
 */
export function landingAfterLogin(input: {
  next: string | null | undefined;
  role: Role;
  homePath?: string;
  mustChangePassword: boolean;
}): string {
  if (!input.mustChangePassword) {
    return returnPath(input.next, input.role, input.homePath);
  }
  // While the change is pending the API's `homePath` is the change page itself, which is not a
  // place to continue to afterwards: keep only the page the user really wanted.
  const target = returnPath(input.next, input.role);
  return target === HOME_PATH[input.role]
    ? CHANGE_PASSWORD_PATH
    : withNext(CHANGE_PASSWORD_PATH, target);
}
