'use client';

import { useState } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Copy, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, withNext } from '@/features/auth';
import { isApiError } from '@/shared/api/errors';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { cloneItinerary } from '../api/itineraries-api';
import { myItineraryPath } from '../model/paths';

/**
 * ITN-21: copies a public itinerary into the signed-in traveller's own itineraries as an
 * independent Private copy that credits the author, then opens it. Guests are sent to log in and
 * brought back here (ACC-10); the owner gets a link to their editor instead. Other roles cannot
 * clone (the API answers 403), so they see no button.
 */
export function CloneButton({
  itineraryId,
  ownerId,
}: {
  itineraryId: string;
  ownerId: string;
}) {
  const { state } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [cloning, setCloning] = useState(false);

  if (state.status === 'loading')
    return (
      <Button disabled>
        <Copy aria-hidden="true" />
        Clone itinerary
      </Button>
    );

  if (state.status === 'guest')
    return (
      <Button asChild>
        <Link href={withNext(ROUTES.login, pathname) as Route}>
          <Copy aria-hidden="true" />
          Log in to clone
        </Link>
      </Button>
    );

  if (state.user.id === ownerId)
    return (
      <Button asChild variant="outline">
        <Link href={myItineraryPath(itineraryId) as Route}>
          <Pencil aria-hidden="true" />
          Edit your itinerary
        </Link>
      </Button>
    );

  if (state.user.role !== 'USER') return null;

  async function clone() {
    setCloning(true);
    try {
      const copy = await cloneItinerary(itineraryId);
      toast.success('Cloned into your itineraries as a private copy.');
      router.push(myItineraryPath(copy.id) as Route);
    } catch (e) {
      toast.error(
        isApiError(e) ? e.message : 'The itinerary could not be cloned.',
      );
      setCloning(false);
    }
  }

  return (
    <Button onClick={clone} disabled={cloning}>
      {cloning ? <Spinner label="Cloning" /> : <Copy aria-hidden="true" />}
      Clone itinerary
    </Button>
  );
}
