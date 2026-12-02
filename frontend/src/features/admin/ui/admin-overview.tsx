import type { Route } from 'next';
import Link from 'next/link';
import { Card, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { ADMIN_SECTIONS, type AdminSection } from '../model/admin-sections';

/** Cards linking to every admin section (responsive: 1, 2, then 3 columns). */
export function AdminOverview({
  sections = ADMIN_SECTIONS,
}: {
  sections?: readonly AdminSection[];
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {sections.map(({ href, title, description, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href as Route}
            className="group block h-full rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Card className="h-full transition-colors group-hover:bg-muted/50">
              <CardHeader>
                <Icon aria-hidden="true" className="mb-1 size-6 text-primary" />
                <CardTitle>{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
