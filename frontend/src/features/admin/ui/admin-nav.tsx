'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROUTES } from '@/shared/config/routes';
import { cn } from '@/shared/lib/utils';
import { ADMIN_SECTIONS } from '../model/admin-sections';

const TABS = [
  { href: ROUTES.admin as string, title: 'Overview', exact: true },
  ...ADMIN_SECTIONS.map(({ href, title }) => ({ href, title, exact: false })),
];

/** The admin sections, always one click away, with the current one marked (GEN-15 N4). */
export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin sections" className="border-b">
      <ul className="flex gap-1 overflow-x-auto">
        {TABS.map((tab) => {
          const active = tab.exact
            ? path === tab.href
            : path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href as Route}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap',
                  active
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
