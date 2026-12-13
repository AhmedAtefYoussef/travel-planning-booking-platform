'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button } from '@/shared/ui/button';
import {
  createAirline,
  createHotel,
  createModerator,
  searchProviders,
} from '../api/admin-api';
import type { CountryOption } from '../model/provider-create';
import type { AdminProvider } from '../model/types';
import { CreateAirlineDialog } from './create-airline-dialog';
import { CreateHotelDialog } from './create-hotel-dialog';
import { CreateModeratorDialog } from './create-moderator-dialog';

// The dialogs live in their own files; they stay importable from here.
export { CreateAirlineDialog, CreateHotelDialog };

/**
 * The two "New ..." buttons of the providers page, wired to the API. A created provider offers a
 * shortcut to its moderator (ACC-13): the moderator dialog opens with that provider preselected.
 * `destinations` is null when the country and city lists could not be loaded.
 */
export function CreateProviderActions({
  destinations,
}: {
  destinations: CountryOption[] | null;
}) {
  const router = useRouter();
  // The moderator dialog stays mounted and is driven from here, so it can animate out and hand
  // focus back to the button that started the flow.
  const [moderatorFor, setModeratorFor] = useState<AdminProvider | null>(null);
  const [moderatorOpen, setModeratorOpen] = useState(false);
  const airlineButton = useRef<HTMLButtonElement>(null);
  const hotelButton = useRef<HTMLButtonElement>(null);
  const refresh = () => router.refresh();
  const startModerator = (provider: AdminProvider) => {
    setModeratorFor(provider);
    setModeratorOpen(true);
  };
  return (
    <>
      <CreateAirlineDialog
        submit={createAirline}
        onCreated={refresh}
        onCreateModerator={startModerator}
        trigger={
          <Button ref={airlineButton} variant="outline">
            New airline
          </Button>
        }
      />
      <CreateHotelDialog
        submit={createHotel}
        destinations={destinations}
        onCreated={refresh}
        onCreateModerator={startModerator}
        trigger={
          <Button ref={hotelButton} variant="outline">
            New hotel
          </Button>
        }
      />
      {moderatorFor ? (
        <CreateModeratorDialog
          key={moderatorFor.id}
          trigger={null}
          open={moderatorOpen}
          onOpenChange={setModeratorOpen}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (moderatorFor.type === 'AIRLINE'
              ? airlineButton
              : hotelButton
            ).current?.focus();
          }}
          initialProvider={moderatorFor}
          submit={createModerator}
          search={searchProviders}
          onCreated={refresh}
        />
      ) : null}
    </>
  );
}
