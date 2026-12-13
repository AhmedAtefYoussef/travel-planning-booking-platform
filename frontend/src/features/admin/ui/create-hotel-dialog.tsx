'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { Button } from '@/shared/ui/button';
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { FormAlert } from '@/shared/ui/form-alert';
import {
  HOTEL_FIELDS,
  hotelSchema,
  hotelToProvider,
  toHotelBody,
  type CountryOption,
  type CreateHotelBody,
  type CreatedHotel,
  type HotelValues,
} from '../model/provider-create';
import type { AdminProvider } from '../model/types';
import { HotelFields } from './hotel-fields';
import { FormFooter, ProviderDialogShell } from './provider-dialog-parts';
import { useProviderDialog } from './use-provider-dialog';

const HOTEL_DEFAULTS: HotelValues = {
  name: '',
  address: '',
  countryCode: '',
  cityId: '',
  description: '',
  starClass: '',
  amenities: '',
};

/** HTL-01: an admin creates a hotel profile; the country only narrows the city list. */
export function CreateHotelDialog({
  submit,
  destinations,
  onCreated,
  onCreateModerator,
  trigger = <Button variant="outline">New hotel</Button>,
}: {
  submit: (body: CreateHotelBody) => Promise<CreatedHotel>;
  destinations: CountryOption[] | null;
  onCreated: () => void;
  onCreateModerator?: (provider: AdminProvider) => void;
  trigger?: ReactNode;
}) {
  const dialog = useProviderDialog<HotelValues>({
    resolver: zodResolver(hotelSchema),
    defaults: HOTEL_DEFAULTS,
    fields: HOTEL_FIELDS,
    submit: async (values) =>
      hotelToProvider(await submit(toHotelBody(values))),
    successMessage: (values) => `Hotel ${values.name.trim()} was created.`,
    onCreated,
  });

  return (
    <ProviderDialogShell
      open={dialog.open}
      onOpenChange={dialog.onOpenChange}
      trigger={trigger}
      noun="hotel"
      created={dialog.created}
      onCreateModerator={onCreateModerator}
    >
      <DialogHeader>
        <DialogTitle>New hotel</DialogTitle>
        <DialogDescription>
          New hotels are active. Photos are uploaded and check-in times,
          policies and rooms are set from the hotel&apos;s own pages.
        </DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={dialog.onSubmit} className="grid gap-4">
        <HotelFields form={dialog.form} destinations={destinations} />
        <FormAlert message={dialog.rootError} />
        <FormFooter
          submitLabel="Create hotel"
          busyLabel="Creating hotel"
          busy={dialog.form.formState.isSubmitting}
          onCancel={() => dialog.onOpenChange(false)}
        />
      </form>
    </ProviderDialogShell>
  );
}
