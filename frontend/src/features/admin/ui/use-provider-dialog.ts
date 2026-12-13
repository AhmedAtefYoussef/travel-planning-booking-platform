import { useState } from 'react';
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from 'react-hook-form';
import { useSave } from '@/shared/forms/use-save';
import type { AdminProvider } from '../model/types';

/**
 * State shared by the "New airline" and "New hotel" dialogs (ACC-13, FLT-01, HTL-01): the form, the
 * open flag, the save flow and the created provider. Closing the dialog always clears the form and
 * the "created" screen, so the next opening starts empty. `submit` creates the provider and returns
 * its list row; `onCreated` then refreshes the providers page.
 */
export function useProviderDialog<V extends FieldValues>({
  resolver,
  defaults,
  fields,
  submit,
  successMessage,
  onCreated,
}: {
  resolver: Resolver<V>;
  defaults: DefaultValues<V>;
  /** Field names the API may blame, so its errors land on the inputs. */
  fields: readonly string[];
  submit: (values: V) => Promise<AdminProvider>;
  successMessage: (values: V) => string;
  onCreated: () => void;
}): {
  form: UseFormReturn<V>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  created: AdminProvider | null;
  rootError: string | null;
  onSubmit: ReturnType<UseFormReturn<V>['handleSubmit']>;
} {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<AdminProvider | null>(null);
  const form = useForm<V>({ resolver, defaultValues: defaults });
  const { save, formError: rootError } = useSave(form.setError, fields);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      form.reset(defaults);
      setCreated(null);
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    await save(
      () => submit(values),
      successMessage(values),
      (provider) => {
        setCreated(provider);
        onCreated();
      },
    );
  });

  return { form, open, onOpenChange, created, rootError, onSubmit };
}
