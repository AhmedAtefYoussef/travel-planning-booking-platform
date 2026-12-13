import { useWatch } from 'react-hook-form';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  isRealDate,
  passengerType,
  type PassengerType,
} from '../model/passengers';
import type { PassengerForm } from './use-flight-details-form';

const TYPE_LABEL: Record<PassengerType, string> = {
  ADULT: 'Adult',
  CHILD: 'Child',
  INFANT: 'Infant',
};

type PassengerFieldName =
  | 'firstName'
  | 'lastName'
  | 'dateOfBirth'
  | 'documentNumber'
  | 'extraBags'
  | 'extraBagsWeightKg';

/** "an adult" / "a child": the article for the type the search was made for. */
function article(type: PassengerType): string {
  return type === 'ADULT' ? 'an' : 'a';
}

/**
 * One passenger's details (FLT-19): name, date of birth, document number and, when the flights allow
 * them, extra bags with their total weight. The badge shows the type the date of birth gives on the
 * travel date, which is what the API prices (FLT-21).
 */
export function PassengerCard({
  index,
  expected,
  form,
  onDate,
  maxBags,
  maxKgPerBag,
  bagPrice,
}: {
  index: number;
  expected: PassengerType;
  form: PassengerForm;
  /** The first departure date, the day the passenger's age is counted on. */
  onDate: string;
  maxBags: number;
  maxKgPerBag: number;
  bagPrice: string;
}) {
  const own = useWatch({ control: form.control, name: `passengers.${index}` });
  const errs = form.formState.errors.passengers?.[index];
  const dob = typeof own?.dateOfBirth === 'string' ? own.dateOfBirth : '';
  const actual = isRealDate(dob) ? passengerType(dob, onDate) : null;
  const bags = Number(own?.extraBags) || 0;
  const field = <F extends PassengerFieldName>(name: F) =>
    form.register(`passengers.${index}.${name}` as `passengers.${number}.${F}`);

  return (
    <Card>
      <fieldset className="grid gap-4">
        <CardHeader>
          <legend className="contents">
            <CardTitle className="flex items-center gap-2">
              Passenger {index + 1}
              <Badge variant="outline">{TYPE_LABEL[expected]}</Badge>
            </CardTitle>
          </legend>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="First name"
            required
            error={errs?.firstName?.message}
          >
            {(c) => <Input {...c} autoComplete="off" {...field('firstName')} />}
          </FormField>
          <FormField label="Last name" required error={errs?.lastName?.message}>
            {(c) => <Input {...c} autoComplete="off" {...field('lastName')} />}
          </FormField>
          <FormField
            label="Date of birth"
            required
            error={errs?.dateOfBirth?.message}
          >
            {(c) => <Input {...c} type="date" {...field('dateOfBirth')} />}
          </FormField>
          <FormField
            label="Document number"
            required
            hint="Passport or national ID number"
            error={errs?.documentNumber?.message}
          >
            {(c) => (
              <Input {...c} autoComplete="off" {...field('documentNumber')} />
            )}
          </FormField>
          {maxBags > 0 ? (
            <FormField
              label="Extra bags"
              hint={`${bagPrice} per bag on each flight, up to ${maxBags}`}
              error={errs?.extraBags?.message}
            >
              {(c) => (
                <Input
                  {...c}
                  type="number"
                  min={0}
                  max={maxBags}
                  inputMode="numeric"
                  {...field('extraBags')}
                />
              )}
            </FormField>
          ) : null}
          {maxBags > 0 && bags > 0 ? (
            <FormField
              label="Extra bags weight (kg)"
              required
              hint={`Total weight, up to ${maxKgPerBag} kg per bag`}
              error={errs?.extraBagsWeightKg?.message}
            >
              {(c) => (
                <Input
                  {...c}
                  type="number"
                  min={bags}
                  max={bags * maxKgPerBag}
                  inputMode="numeric"
                  {...field('extraBagsWeightKg')}
                />
              )}
            </FormField>
          ) : null}
          {actual ? (
            <div className="grid gap-1 sm:col-span-2">
              <Badge variant="secondary">Travels as {TYPE_LABEL[actual]}</Badge>
              {actual !== expected ? (
                <p className="text-sm text-muted-foreground">
                  Your search was for {article(expected)}{' '}
                  {TYPE_LABEL[expected].toLowerCase()}; the price uses the age
                  on the travel date.
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </fieldset>
    </Card>
  );
}
