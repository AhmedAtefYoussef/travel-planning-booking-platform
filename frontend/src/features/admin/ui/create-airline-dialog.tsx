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
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  AIRLINE_FIELDS,
  CODE_MAX,
  NAME_MAX,
  airlineSchema,
  airlineToProvider,
  toAirlineBody,
  withDuplicateCodeMessage,
  type AirlineValues,
  type CreateAirlineBody,
  type CreatedAirline,
} from '../model/provider-create';
import type { AdminProvider } from '../model/types';
import { FormFooter, ProviderDialogShell } from './provider-dialog-parts';
import { useProviderDialog } from './use-provider-dialog';

const AIRLINE_DEFAULTS: AirlineValues = { name: '', code: '' };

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
  const dialog = useProviderDialog<AirlineValues>({
    resolver: zodResolver(airlineSchema),
    defaults: AIRLINE_DEFAULTS,
    fields: AIRLINE_FIELDS,
    // A taken code comes back as a generic conflict: say which field clashed.
    submit: async (values) =>
      airlineToProvider(
        await submit(toAirlineBody(values)).catch((e: unknown) => {
          throw withDuplicateCodeMessage(e);
        }),
      ),
    successMessage: (values) => `Airline ${values.name.trim()} was created.`,
    onCreated,
  });
  const { form } = dialog;
  const { errors, isSubmitting } = form.formState;

  return (
    <ProviderDialogShell
      open={dialog.open}
      onOpenChange={dialog.onOpenChange}
      trigger={trigger}
      noun="airline"
      created={dialog.created}
      onCreateModerator={onCreateModerator}
    >
      <DialogHeader>
        <DialogTitle>New airline</DialogTitle>
        <DialogDescription>
          New airlines are active with an empty cancellation policy. The logo is
          uploaded from the airline&apos;s own page.
        </DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={dialog.onSubmit} className="grid gap-4">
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
        <FormAlert message={dialog.rootError} />
        <FormFooter
          submitLabel="Create airline"
          busyLabel="Creating airline"
          busy={isSubmitting}
          onCancel={() => dialog.onOpenChange(false)}
        />
      </form>
    </ProviderDialogShell>
  );
}
