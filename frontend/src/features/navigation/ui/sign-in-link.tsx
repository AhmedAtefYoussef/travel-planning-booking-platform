'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, type MouseEvent, type ReactNode } from 'react';
import { signInPath } from '@/features/auth';

type SignInLinkProps = {
  page: '/login' | '/register';
  className?: string;
  onNavigate?: () => void;
  children: ReactNode;
};

/**
 * ACC-10: the header's "Log in" and "Sign up" links bring the visitor back to the page they were on.
 * The href carries the path (so it works without JavaScript and on middle-click); a normal click
 * also keeps the query string, e.g. the search filters.
 *
 * `usePathname` can suspend under Cache Components, so the plain link is the fallback.
 */
export function SignInLink(props: SignInLinkProps) {
  return (
    <Suspense fallback={<Anchor {...props} href={props.page} />}>
      <ReturningAnchor {...props} />
    </Suspense>
  );
}

function ReturningAnchor(props: SignInLinkProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { page, onNavigate } = props;

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    onNavigate?.();
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0)
      return;
    const { search, hash } = window.location;
    if (!search && !hash) return; // the href already has everything
    event.preventDefault();
    router.push(signInPath(`${pathname}${search}${hash}`, page) as Route);
  }

  return (
    <Anchor {...props} href={signInPath(pathname, page)} onClick={onClick} />
  );
}

function Anchor({
  href,
  className,
  onNavigate,
  onClick,
  children,
}: SignInLinkProps & {
  href: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link
      href={href as Route}
      className={className}
      onClick={onClick ?? onNavigate}
    >
      {children}
    </Link>
  );
}
