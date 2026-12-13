import 'server-only';
import { publicEnv } from '@/shared/config/env';
import { ROUTES } from '@/shared/config/routes';
import { ErrorState } from '@/shared/ui/error-state';
import { loadProfile } from '../api/account.server';
import { DeactivateAccount } from './deactivate-account';
import { ResendVerification } from './resend-verification';
import { ProfileForm } from './profile-form';

/**
 * Profile page body (ACC-09, ACC-12). Dynamic SSR: private, per user, read with the visitor's cookie,
 * so the page renders it inside <Suspense>.
 */
export async function ProfileView() {
  const result = await loadProfile(ROUTES.account);
  if (!result.ok) {
    return (
      <ErrorState
        title="Your profile could not be loaded"
        message={
          result.status === 0 || result.status >= 500
            ? 'Something went wrong on our side. Please reload the page.'
            : 'Please reload the page or sign in again.'
        }
      />
    );
  }
  const { profile, currencies } = result.data;
  return (
    <div className="grid gap-8">
      {profile.emailVerified ? null : <ResendVerification />}
      <ProfileForm
        profile={profile}
        currencies={currencies}
        platformCurrency={publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY}
      />
      {profile.role === 'USER' ? <DeactivateAccount /> : null}
    </div>
  );
}
