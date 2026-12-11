'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import { applyApiErrors } from '@/shared/forms/api-errors';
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
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { Spinner } from '@/shared/ui/spinner';
import { createModerator, searchProviders } from '../api/admin-api';
import {
  CREATE_MODERATOR_FIELDS,
  EMAIL_MAX,
  MODERATOR_ROLES,
  MODERATOR_ROLE_LABELS,
  NAME_MAX,
  createModeratorSchema,
  moderatorErrorField,
  providerKindForRole,
  type CreateModeratorBody,
  type CreateModeratorValues,
} from '../model/moderators';
import type { AdminProvider } from '../model/types';
import { ProviderPicker, type ProviderSearchFn } from './provider-picker';
import { TemporaryPasswordField } from './temporary-password-field';

const DEFAULTS: CreateModeratorValues = {
  name: '',
  email: '',
  role: 'AIRLINE_MODERATOR',
  providerId: '',
  temporaryPassword: '',
};

/** The button and dialog on the accounts page, wired to the API; success refreshes the list. */
export function CreateModeratorAction() {
  const router = useRouter();
  return (
    <CreateModeratorDialog
      submit={createModerator}
      search={searchProviders}
      onCreated={() => router.refresh()}
    />
  );
}

/**
 * ACC-13: an admin creates an airline or hotel moderator with a temporary password and the
 * provider they manage. `submit` and `search` are injected so the form can be tested without the
 * network; the API stays the authority for every rule (GEN-13).
 */
export function CreateModeratorDialog({
  submit,
  search,
  onCreated,
  trigger = <Button>Create moderator</Button>,
  debounceMs,
  initialProvider,
  open: controlledOpen,
  onOpenChange,
  onCloseAutoFocus,
}: {
  submit: (body: CreateModeratorBody) => Promise<unknown>;
  search: ProviderSearchFn;
  onCreated: () => void;
  /** `null` renders no trigger: the dialog is opened by the parent (see `open`). */
  trigger?: ReactNode | null;
  debounceMs?: number;
  /** A provider to preselect, e.g. the one that was just created; it also sets the role. */
  initialProvider?: AdminProvider;
  /** Controlled mode: the parent owns `open` and keeps the dialog mounted, so it can animate out. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Where focus goes when it closes; the parent can send it back to the control that led here. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const defaults: CreateModeratorValues = initialProvider
    ? {
        ...DEFAULTS,
        role:
          initialProvider.type === 'AIRLINE'
            ? 'AIRLINE_MODERATOR'
            : 'HOTEL_MODERATOR',
        providerId: initialProvider.id,
      }
    : DEFAULTS;
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const [provider, setProvider] = useState<AdminProvider | null>(
    initialProvider ?? null,
  );
  const [rootError, setRootError] = useState<string | null>(null);
  const form = useForm<CreateModeratorValues>({
    resolver: zodResolver(createModeratorSchema),
    defaultValues: defaults,
  });
  const { errors, isSubmitting } = form.formState;
  const role = useWatch({ control: form.control, name: 'role' });
  const password = useWatch({
    control: form.control,
    name: 'temporaryPassword',
  });

  function handleOpenChange(next: boolean) {
    setOwnOpen(next);
    onOpenChange?.(next);
    if (!next) {
      form.reset(defaults);
      setProvider(initialProvider ?? null);
      setRootError(null);
    }
  }

  function selectProvider(next: AdminProvider | null) {
    setProvider(next);
    form.setValue('providerId', next?.id ?? '', {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  }

  const roleField = form.register('role', {
    // A provider of the other kind would be refused by the API: start the choice again.
    onChange: () => selectProvider(null),
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      await submit(values);
      toast.success(`Moderator ${values.name} was created.`);
      handleOpenChange(false);
      onCreated();
    } catch (e) {
      const field = moderatorErrorField(e);
      if (field && isApiError(e)) {
        form.setError(field, { type: 'server', message: e.message });
        return;
      }
      setRootError(applyApiErrors(e, form.setError, CREATE_MODERATOR_FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger === null ? null : (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      )}
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Create moderator</DialogTitle>
          <DialogDescription>
            The moderator manages one airline or hotel and must change the
            temporary password at the first login.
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
          <FormField label="Email" error={errors.email?.message} required>
            {(control) => (
              <Input
                {...control}
                {...form.register('email')}
                type="email"
                maxLength={EMAIL_MAX}
                autoComplete="off"
              />
            )}
          </FormField>
          <FormField label="Role" error={errors.role?.message} required>
            {(control) => (
              <NativeSelect {...control} {...roleField}>
                {MODERATOR_ROLES.map((value) => (
                  <option key={value} value={value}>
                    {MODERATOR_ROLE_LABELS[value]}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <ProviderPicker
            kind={providerKindForRole(role)}
            search={search}
            selected={provider}
            onSelect={selectProvider}
            error={errors.providerId?.message}
            debounceMs={debounceMs}
          />
          <TemporaryPasswordField
            registration={form.register('temporaryPassword')}
            value={password}
            error={errors.temporaryPassword?.message}
            onGenerate={(password) =>
              form.setValue('temporaryPassword', password, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          />
          {rootError ? (
            <p role="alert" className="text-sm text-destructive">
              {rootError}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Spinner label="Creating" /> : null}
              Create moderator
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
