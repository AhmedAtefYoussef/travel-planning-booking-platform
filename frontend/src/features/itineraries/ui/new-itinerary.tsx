'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ROUTES } from '@/shared/config/routes';
import { createItinerary } from '../api/itineraries-api';
import { EMPTY_ITINERARY_FORM, toCreateBody } from '../model/itinerary-form';
import { myItineraryPath } from '../model/paths';
import { ItineraryForm, type CountryOption } from './itinerary-form';

/** ITN-01: creates the itinerary, then opens it so the traveller can add days. */
export function NewItinerary({
  countries,
}: {
  countries: readonly CountryOption[];
}) {
  const router = useRouter();
  return (
    <ItineraryForm
      countries={countries}
      defaultValues={EMPTY_ITINERARY_FORM}
      submitLabel="Create itinerary"
      onCancel={() => router.push(ROUTES.myItineraries as Route)}
      onSubmit={async (values) => {
        const created = await createItinerary(toCreateBody(values));
        toast.success('Itinerary created.');
        router.push(myItineraryPath(created.id) as Route);
      }}
    />
  );
}
