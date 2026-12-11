import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/features/account';
import { AuthCard } from '../_components/auth-card';

export const metadata: Metadata = {
  title: 'Forgot password',
  robots: { index: false },
};

/**
 * Forgot password (ACC-07). Rendering: static shell, prerendered once; the form is a Client Component
 * that posts the email to the API. Nothing is per user.
 */
export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot your password?"
      description="Enter the email you sign in with and we will send you a link to choose a new password."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
