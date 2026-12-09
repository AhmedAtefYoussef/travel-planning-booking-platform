'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

type DiscardChangesLinkProps = {
  href: string;
  /** True while the form holds edits that are not saved yet. */
  dirty: boolean;
  children?: ReactNode;
  variant?: ComponentProps<typeof Button>['variant'];
  size?: ComponentProps<typeof Button>['size'];
  className?: string;
};

/**
 * Cancel / leave control for forms (GEN-14, GEN-03). With no unsaved edits it is a plain link.
 * With unsaved edits it first asks "Discard your changes?", so nothing typed is lost by a misclick,
 * and only this form's edits are dropped: other data on the page or in the session is untouched.
 */
export function DiscardChangesLink({
  href,
  dirty,
  children = 'Cancel',
  variant = 'outline',
  size,
  className,
}: DiscardChangesLinkProps) {
  const router = useRouter();

  if (!dirty) {
    return (
      <Button asChild variant={variant} size={size} className={className}>
        <Link href={href as Route}>{children}</Link>
      </Button>
    );
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant={variant}
          size={size}
          className={className}
        >
          {children}
        </Button>
      }
      title="Discard your changes?"
      description="You have edits that are not saved. If you leave now, they will be lost."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      destructive
      onConfirm={() => router.push(href as Route)}
    />
  );
}
