import type { Route } from 'next';
import Link from 'next/link';
import { FOOTER_GROUPS } from '../model/nav';

/** Site footer with a grouped site map (GEN-14): two columns on phones, a row from `sm` up. */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t print:hidden">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 text-sm text-muted-foreground sm:grid-cols-[1fr_auto] sm:items-start">
        <p>Travel Platform · GIU Software Project I, Winter 2026</p>
        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-10 gap-y-6 sm:grid-cols-3"
        >
          {FOOTER_GROUPS.map((group) => (
            <section key={group.heading} className="grid content-start gap-2">
              <h2 className="text-xs font-semibold tracking-wide text-foreground uppercase">
                {group.heading}
              </h2>
              <ul className="grid gap-1.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href as Route}
                      className="rounded-sm hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </div>
    </footer>
  );
}
