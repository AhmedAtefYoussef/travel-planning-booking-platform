'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { isApiError } from '@/shared/api/errors';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import {
  createAirline,
  createHotel,
  createModerator,
  searchProviders,
} from '../api/admin-api';
import {
  ADDRESS_MAX,
  AIRLINE_FIELDS,
  AMENITIES_MAX,
  AMENITY_MAX,
  CODE_MAX,
  DESCRIPTION_MAX,
  HOTEL_FIELDS,
  NAME_MAX,
  STAR_CLASSES,
  airlineErrorField,
  airlineSchema,
  firstMessage,
  hotelSchema,
  airlineToProvider,
  hotelToProvider,
  toAirlineBody,
  toHotelBody,
  type AirlineValues,
  type CountryOption,
  type CreateAirlineBody,
  type CreateHotelBody,
  type CreatedAirline,
  type CreatedHotel,
  type HotelValues,
} from '../model/provider-create';
import type { AdminProvider } from '../model/types';
import { AdminSelect } from './admin-select';
import { CreateModeratorDialog } from './create-moderator-dialog';

const AIRLINE_DEFAULTS: AirlineValues = { name: '', code: '' };
const HOTEL_DEFAULTS: HotelValues = {
  name: '',
  address: '',
  countryCode: '',
  cityId: '',
  description: '',
  starClass: '',
  amenities: '',
};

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
  const [moderatorFor, setModeratorFor] = useState<AdminProvider | null>(null);
  const refresh = () => router.refresh();
  return (
    <>
      <CreateAirlineDialog
        submit={createAirline}
        onCreated={refresh}
        onCreateModerator={setModeratorFor}
      />
      <CreateHotelDialog
        submit={createHotel}
        destinations={destinations}
        onCreated={refresh}
        onCreateModerator={setModeratorFor}
      />
      {moderatorFor ? (
        <CreateModeratorDialog
          key={moderatorFor.id}
          trigger={null}
          defaultOpen
          initialProvider={moderatorFor}
          submit={createModerator}
          search={searchProviders}
          onCreated={refresh}
          onClose={() => setModeratorFor(null)}
        />
      ) : null}
    </>
  );
}

/** FLT-01: an admin creates an airline profile. `submit` is injected so tests need no network. */
export function CreateAirlineDialog({
  submit,
  onCreated,
  onCreateModerator,
  trigger = <Button variant="outline">New airline</Button>,
}: {
  submit: (body: CreateAirlineBody) => Promise<CreatedAirline>;
  onCreated: () => void;
  onCreateModerator?: (provider: AdminProvider) => void;
  trigger?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<AdminProvider | null>(null);
  const [rootError, setRootError] = useState<string | null>(null);
  const form = useForm<AirlineValues>({
    resolver: zodResolver(airlineSchema),
    defaultValues: AIRLINE_DEFAULTS,
  });
  const { errors, isSubmitting } = form.formState;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      form.reset(AIRLINE_DEFAULTS);
      setCreated(null);
      setRootError(null);
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      const airline = await submit(toAirlineBody(values));
      toast.success(`Airline ${airline.name} was created.`);
      setCreated(airlineToProvider(airline));
      onCreated();
    } catch (e) {
      const field = airlineErrorField(e);
      if (field && isApiError(e)) {
        form.setError(field, { type: 'server', message: e.message });
        return;
      }
      setRootError(applyApiErrors(e, form.setError, AIRLINE_FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {created ? (
          <ProviderCreated
            provider={created}
            noun="airline"
            onClose={() => handleOpenChange(false)}
            onCreateModerator={
              onCreateModerator
                ? () => {
                    handleOpenChange(false);
                    onCreateModerator(created);
                  }
                : undefined
            }
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>New airline</DialogTitle>
              <DialogDescription>
                New airlines are active with an empty cancellation policy. The
                logo is uploaded from the airline&apos;s own page.
              </DialogDescription>
            </DialogHeader>
            <form noValidate onSubmit={onSubmit} className="grid gap-4">
              <FormField label="Name" error={errors.name?.message} required>
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('name')}
                    maxLength={NAME_MAX}
                    autoComplete="off"
                  />
                )}
              </FormField>
              <FormField
                label="Airline code"
                hint="2 or 3 letters or digits, unique. Stored in capitals."
                error={errors.code?.message}
                required
              >
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('code')}
                    maxLength={CODE_MAX}
                    autoComplete="off"
                    className="uppercase"
                  />
                )}
              </FormField>
              <FormAlert message={rootError} />
              <FormFooter
                submitLabel="Create airline"
                busyLabel="Creating airline"
                busy={isSubmitting}
                onCancel={() => handleOpenChange(false)}
              />
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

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
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<AdminProvider | null>(null);
  const [rootError, setRootError] = useState<string | null>(null);
  const form = useForm<HotelValues>({
    resolver: zodResolver(hotelSchema),
    defaultValues: HOTEL_DEFAULTS,
  });
  const { errors, isSubmitting } = form.formState;
  const countryCode = useWatch({ control: form.control, name: 'countryCode' });
  const description = useWatch({ control: form.control, name: 'description' });
  const cities =
    destinations?.find((country) => country.code === countryCode)?.cities ?? [];

  const countryField = form.register('countryCode', {
    // A city of another country would be a different place: start the choice again.
    onChange: () => form.setValue('cityId', ''),
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      form.reset(HOTEL_DEFAULTS);
      setCreated(null);
      setRootError(null);
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      const hotel = await submit(toHotelBody(values));
      toast.success(`Hotel ${hotel.name} was created.`);
      setCreated(hotelToProvider(hotel));
      onCreated();
    } catch (e) {
      setRootError(applyApiErrors(e, form.setError, HOTEL_FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {created ? (
          <ProviderCreated
            provider={created}
            noun="hotel"
            onClose={() => handleOpenChange(false)}
            onCreateModerator={
              onCreateModerator
                ? () => {
                    handleOpenChange(false);
                    onCreateModerator(created);
                  }
                : undefined
            }
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>New hotel</DialogTitle>
              <DialogDescription>
                New hotels are active. Photos are uploaded and check-in times,
                policies and rooms are set from the hotel&apos;s own pages.
              </DialogDescription>
            </DialogHeader>
            <form noValidate onSubmit={onSubmit} className="grid gap-4">
              <FormField label="Name" error={errors.name?.message} required>
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('name')}
                    maxLength={NAME_MAX}
                    autoComplete="off"
                  />
                )}
              </FormField>
              <FormField
                label="Address"
                error={errors.address?.message}
                required
              >
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('address')}
                    maxLength={ADDRESS_MAX}
                    autoComplete="off"
                  />
                )}
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Country"
                  error={errors.countryCode?.message}
                  required
                >
                  {(control) => (
                    <AdminSelect
                      {...control}
                      {...countryField}
                      disabled={!destinations}
                    >
                      <option value="">Choose a country</option>
                      {(destinations ?? []).map((country) => (
                        <option key={country.code} value={country.code}>
                          {country.name}
                        </option>
                      ))}
                    </AdminSelect>
                  )}
                </FormField>
                <FormField label="City" error={errors.cityId?.message} required>
                  {(control) => (
                    <AdminSelect
                      {...control}
                      {...form.register('cityId')}
                      disabled={!countryCode}
                    >
                      <option value="">
                        {countryCode
                          ? 'Choose a city'
                          : 'Choose a country first'}
                      </option>
                      {cities.map((city) => (
                        <option key={city.cityId} value={city.cityId}>
                          {city.name}
                        </option>
                      ))}
                    </AdminSelect>
                  )}
                </FormField>
              </div>
              {destinations ? null : (
                <FormAlert message="The country and city lists could not be loaded. Refresh the page to try again." />
              )}
              <FormField
                label="Star class (optional)"
                error={errors.starClass?.message}
              >
                {(control) => (
                  <AdminSelect {...control} {...form.register('starClass')}>
                    <option value="">Not rated</option>
                    {STAR_CLASSES.map((stars) => (
                      <option key={stars} value={stars}>
                        {stars} {stars === '1' ? 'star' : 'stars'}
                      </option>
                    ))}
                  </AdminSelect>
                )}
              </FormField>
              <FormField
                label="Description (optional)"
                hint={`${description.length}/${DESCRIPTION_MAX}`}
                error={errors.description?.message}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    {...form.register('description')}
                    rows={3}
                    maxLength={DESCRIPTION_MAX}
                  />
                )}
              </FormField>
              <FormField
                label="Amenities (optional)"
                hint={`Separate with commas or new lines. Up to ${AMENITIES_MAX}, ${AMENITY_MAX} characters each.`}
                error={firstMessage(errors.amenities)}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    {...form.register('amenities')}
                    rows={2}
                  />
                )}
              </FormField>
              <FormAlert message={rootError} />
              <FormFooter
                submitLabel="Create hotel"
                busyLabel="Creating hotel"
                busy={isSubmitting}
                onCancel={() => handleOpenChange(false)}
              />
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormFooter({
  submitLabel,
  busyLabel,
  busy,
  onCancel,
}: {
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <DialogFooter>
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={busy}
      >
        Cancel
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? <Spinner label={busyLabel} /> : null}
        {submitLabel}
      </Button>
    </DialogFooter>
  );
}

/** Shown in place of the form once the API accepted it: the next step is the provider's moderator (ACC-13). */
function ProviderCreated({
  provider,
  noun,
  onClose,
  onCreateModerator,
}: {
  provider: AdminProvider;
  noun: 'airline' | 'hotel';
  onClose: () => void;
  onCreateModerator?: () => void;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {noun === 'airline' ? 'Airline' : 'Hotel'} created
        </DialogTitle>
        <DialogDescription>
          {provider.name} is active. Create its moderator now so someone can
          manage it, or do it later from Accounts.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Done
        </Button>
        {onCreateModerator ? (
          <Button type="button" onClick={onCreateModerator} autoFocus>
            Create moderator for this {noun}
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
