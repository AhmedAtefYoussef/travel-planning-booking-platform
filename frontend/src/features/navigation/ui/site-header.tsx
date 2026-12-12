'use client';

import { Menu, Plane } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/features/auth';
import { NotificationBell } from '@/features/notifications';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui/sheet';
import { PUBLIC_LINKS, accountLinks, roleLinks } from '../model/nav';
import { AccountMenu } from './account-menu';
import { NavItem } from './nav-link';
import { SignInLink } from './sign-in-link';

const MOBILE_LINK =
  'rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';

/**
 * Global header (GEN-14, GEN-16): discovery links for everyone, the role's own area once signed in,
 * the notifications bell (FE-04), and a sheet menu below 1024 px (lg), where a signed-in user's links
 * would not fit on one row. The session comes from GET /api/auth/me on the client, so the
 * pages under it can stay static or cached (brief section 9).
 */
export function SiteHeader() {
  const { state, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const links = [...PUBLIC_LINKS, ...roleLinks(state.user?.role ?? null)];
  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 print:hidden">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4">
        <Link
          href={ROUTES.home}
          className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight"
        >
          <Plane className="size-5 text-primary" aria-hidden="true" />
          Travel Platform
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <NavItem key={link.href} link={link} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <NotificationBell />

          <div className="hidden lg:block">
            <AccountMenu />
          </div>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
                <SheetDescription className="sr-only">
                  Site navigation
                </SheetDescription>
              </SheetHeader>
              <nav aria-label="Mobile" className="flex flex-col gap-1 px-4">
                {links.map((link) => (
                  <NavItem key={link.href} link={link} onNavigate={close} />
                ))}
                <div className="my-2 border-t" />
                {state.status === 'authenticated' ? (
                  <>
                    {accountLinks(state.user.role).map((link) => (
                      <NavItem key={link.href} link={link} onNavigate={close} />
                    ))}
                    <Button
                      variant="ghost"
                      className="justify-start"
                      onClick={() => {
                        close();
                        void logout();
                      }}
                    >
                      Log out
                    </Button>
                  </>
                ) : state.status === 'guest' ? (
                  <>
                    <SignInLink
                      page="/login"
                      onNavigate={close}
                      className={MOBILE_LINK}
                    >
                      Log in
                    </SignInLink>
                    <SignInLink
                      page="/register"
                      onNavigate={close}
                      className={MOBILE_LINK}
                    >
                      Sign up
                    </SignInLink>
                  </>
                ) : null}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
