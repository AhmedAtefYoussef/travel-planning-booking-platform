import 'server-only';
import { KeyRound } from 'lucide-react';
import { requireUser } from '@/features/auth/server';
import { ROUTES } from '@/shared/config/routes';
import { ChangePasswordForm } from './change-password-form';

/**
 * ACC-08 page body, and the forced change after an admin reset or for a new moderator (ACC-07a,
 * ACC-13): the proxy sends such accounts here until the temporary password is replaced.
 */
export async function ChangePasswordView() {
  const user = await requireUser(ROUTES.changePassword);
  return (
    <div className="grid gap-6">
      {user.mustChangePassword ? (
        <p
          role="status"
          className="flex max-w-md items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"
        >
          <KeyRound aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            Your password was set by an administrator. Choose your own password
            to continue.
          </span>
        </p>
      ) : null}
      <ChangePasswordForm forced={user.mustChangePassword} role={user.role} />
    </div>
  );
}
