'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { useSave } from '@/shared/forms/use-save';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import type { Schemas, UserProfile } from '@/shared/api/types';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { updateProfile } from '../api/account-api';
import {
  PHONE_HINT,
  PROFILE_FIELDS,
  profilePatch,
  profileSchema,
  type ProfileValues,
} from '../model/schemas';
import { NativeSelect } from '@/shared/ui/native-select';

export type Currency = Schemas['CurrencyDto'];

/**
 * ACC-09: edit name, phone and preferred currency. Email and role are shown but cannot be changed.
 * Only changed fields are sent; one invalid field means nothing is saved (the API's rule).
 */
export function ProfileForm({
  profile,
  currencies,
  platformCurrency,
}: {
  profile: UserProfile;
  currencies: readonly Currency[];
  platformCurrency: string;
}) {
  const { reload } = useAuth();
  const schema = useMemo(
    () => profileSchema(Boolean(profile.phone)),
    [profile.phone],
  );
  const defaults: ProfileValues = {
    name: profile.name,
    phone: profile.phone ?? '',
    preferredCurrency: profile.preferredCurrency ?? '',
  };
  const form = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const { save, formError } = useSave(form.setError, PROFILE_FIELDS);
  useUnsavedChanges(isDirty && !isSubmitting);

  const onSubmit = form.handleSubmit(async (values) => {
    const patch = profilePatch(profile, values);
    if (Object.keys(patch).length === 0) {
      toast.info('Nothing to save.');
      return;
    }
    const saved = await save(() => updateProfile(patch), 'Profile saved.');
    if (saved) {
      form.reset({
        name: saved.name,
        phone: saved.phone ?? '',
        preferredCurrency: saved.preferredCurrency ?? '',
      });
      await reload();
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="grid max-w-xl gap-4">
      <FormAlert message={formError} />
      <FormField label="Name" required error={errors.name?.message}>
        {(control) => (
          <Input {...control} {...form.register('name')} autoComplete="name" />
        )}
      </FormField>
      <FormField label="Email" hint="Your email cannot be changed.">
        {(control) => (
          <Input {...control} value={profile.email} readOnly disabled />
        )}
      </FormField>
      <FormField label="Phone" hint={PHONE_HINT} error={errors.phone?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('phone')}
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="+201001234567"
          />
        )}
      </FormField>
      <FormField
        label="Preferred currency"
        hint="Prices are converted to this currency where the site shows estimates."
        error={errors.preferredCurrency?.message}
      >
        {(control) => (
          <NativeSelect {...control} {...form.register('preferredCurrency')}>
            {profile.preferredCurrency ? null : (
              <option value="">Platform default ({platformCurrency})</option>
            )}
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} – {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? <Spinner label="Saving" /> : null}
          Save changes
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting || !isDirty}
          onClick={() => form.reset(defaults)}
        >
          Discard
        </Button>
      </div>
    </form>
  );
}
