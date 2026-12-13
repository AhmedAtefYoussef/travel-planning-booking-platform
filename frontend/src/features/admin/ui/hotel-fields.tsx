import { useWatch, type UseFormReturn } from 'react-hook-form';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import {
  ADDRESS_MAX,
  AMENITIES_MAX,
  AMENITY_MAX,
  DESCRIPTION_MAX,
  NAME_MAX,
  STAR_CLASSES,
  firstMessage,
  type CountryOption,
  type HotelValues,
} from '../model/provider-create';
import { AdminSelect } from './admin-select';

/**
 * The fields of the "New hotel" form (HTL-01): name and address, a country that narrows the city
 * list, an optional star class, description and amenities. `destinations` is null when the country
 * and city lists could not be loaded.
 */
export function HotelFields({
  form,
  destinations,
}: {
  form: UseFormReturn<HotelValues>;
  destinations: CountryOption[] | null;
}) {
  const { errors } = form.formState;
  const countryCode = useWatch({ control: form.control, name: 'countryCode' });
  const description = useWatch({ control: form.control, name: 'description' });
  const cities =
    destinations?.find((country) => country.code === countryCode)?.cities ?? [];
  const countryField = form.register('countryCode', {
    // A city of another country would be a different place: start the choice again.
    onChange: () => form.setValue('cityId', ''),
  });

  return (
    <>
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
      <FormField label="Address" error={errors.address?.message} required>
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
        <FormField label="Country" error={errors.countryCode?.message} required>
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
                {countryCode ? 'Choose a city' : 'Choose a country first'}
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
        hint={`Separate items with commas or new lines. Up to ${AMENITIES_MAX}, ${AMENITY_MAX} characters each.`}
        error={firstMessage(errors.amenities)}
      >
        {(control) => (
          <Textarea {...control} {...form.register('amenities')} rows={2} />
        )}
      </FormField>
    </>
  );
}
