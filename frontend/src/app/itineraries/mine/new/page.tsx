import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { NewItinerary } from '@/features/itineraries';
import { loadCountries } from '@/features/itineraries/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'New itinerary',
  robots: { index: false },
};

/**
 * ITN-01: create an itinerary. Rendering (brief section 9): dynamic SSR behind the
 * /itineraries/mine guard loads the predefined country list; the form is a Client Component.
 */
export default async function NewItineraryPage() {
  const countries = (await loadCountries()).map(({ code, name }) => ({
    code,
    name,
  }));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={ROUTES.myItineraries as Route}>
          <ArrowLeft aria-hidden="true" />
          My itineraries
        </Link>
      </Button>
      <PageHeader
        title="New itinerary"
        description="Start with the basics. You add days, cities and activities next."
      />
      <Card>
        <CardContent>
          <NewItinerary countries={countries} />
        </CardContent>
      </Card>
    </main>
  );
}
