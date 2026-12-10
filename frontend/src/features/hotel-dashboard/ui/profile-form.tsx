'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useSave } from '@/shared/forms/use-save';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import { updateHotel } from '../api/mutations';
import {
  profileSchema,
  toProfileBody,
  type ProfileInput,
} from '../model/forms';

type Destination = {
  code: string;
  name: string;
  cities: { cityId: string; name: string }[];
};

type ProfileFormProps = {
  hotel: {
    id: string;
    name: string;
    address: string;
    cityId: string;
    description: string;
    starClass: number | null;
    amenities: string[];
  };
  destinations: readonly Destination[];
};

const FIELDS = [
  'name',
  'address',
  'cityId',
  'description',
  'starClass',
  'amenities',
] as const;

/** HTL-01: the profile travellers see on the hotel page. */
export function ProfileForm({ hotel, destinations }: ProfileFormProps) {
  const form = useForm<ProfileInput>({
    defaultValues: {
      name: hotel.name,
      address: hotel.address,
      cityId: hotel.cityId,
      description: hotel.description,
      starClass: hotel.starClass ? (String(hotel.starClass) as '1') : '',
      amenities: hotel.amenities.join('\n'),
    },
    resolver: zodResolver(profileSchema),
  });
  const { register, handleSubmit, setError, formState, reset, getValues } =
    form;
  const { save, formError } = useSave(setError, FIELDS);
  const errors = formState.errors;
  useUnsavedChanges(formState.isDirty && !formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const saved = await save(
      () => updateHotel(hotel.id, toProfileBody(profileSchema.parse(values))),
      'Hotel details saved',
    );
    if (saved) reset(getValues());
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <FormField label="Hotel name" required error={errors.name?.message}>
            {(props) => (
              <Input
                autoComplete="organization"
                {...props}
                {...register('name')}
              />
            )}
          </FormField>
          <FormField
            label="Stars"
            hint={
              hotel.starClass
                ? 'Stars can be changed but not removed.'
                : undefined
            }
            error={errors.starClass?.message}
          >
            {(props) => (
              <NativeSelect {...props} {...register('starClass')}>
                {/* The API can't clear a star class, so "Not rated" only exists until one is set. */}
                {hotel.starClass ? null : <option value="">Not rated</option>}
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={String(n)}>
                    {n} star{n === 1 ? '' : 's'}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <FormField label="Address" required error={errors.address?.message}>
            {(props) => (
              <Input
                autoComplete="street-address"
                {...props}
                {...register('address')}
              />
            )}
          </FormField>
          <FormField
            label="City"
            required
            hint="Changing the city also changes the country."
            error={errors.cityId?.message}
          >
            {(props) => (
              <NativeSelect {...props} {...register('cityId')}>
                <option value="">Choose a city</option>
                {destinations.map((country) => (
                  <optgroup key={country.code} label={country.name}>
                    {country.cities.map((city) => (
                      <option key={city.cityId} value={city.cityId}>
                        {city.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </NativeSelect>
            )}
          </FormField>
        </div>
        <FormField label="Description" error={errors.description?.message}>
          {(props) => (
            <Textarea rows={4} {...props} {...register('description')} />
          )}
        </FormField>
        <FormField
          label="Amenities"
          hint="One per line, or separated by commas."
          error={errors.amenities?.message}
        >
          {(props) => (
            <Textarea rows={3} {...props} {...register('amenities')} />
          )}
        </FormField>
        <div>
          <Button
            type="submit"
            disabled={formState.isSubmitting || !formState.isDirty}
          >
            {formState.isSubmitting ? <Spinner /> : null}
            Save details
          </Button>
        </div>
      </div>
    </form>
  );
}
