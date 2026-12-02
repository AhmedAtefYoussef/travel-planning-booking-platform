'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Spinner } from '@/shared/ui/spinner';
import { temporaryPasswordSchema } from '../model/password';
import { TemporaryPasswordField } from './temporary-password-field';

const schema = z.object({ temporaryPassword: temporaryPasswordSchema });
type Values = z.infer<typeof schema>;

/**
 * ACC-07a: an admin sets a temporary password for a user or moderator. The password is only held
 * by the form while the dialog is open (reset on close and after sending); the account must change
 * it at the next login.
 */
export function ResetPasswordDialog({
  accountName,
  accountId,
  resetPassword,
  trigger,
}: {
  accountName: string;
  accountId: string;
  resetPassword: (id: string, temporaryPassword: string) => Promise<void>;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [rootError, setRootError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { temporaryPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({
    control: form.control,
    name: 'temporaryPassword',
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      form.reset({ temporaryPassword: '' });
      setDone(false);
      setRootError(null);
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      await resetPassword(accountId, values.temporaryPassword);
      form.reset({ temporaryPassword: '' });
      setDone(true);
      toast.success(`Password reset for ${accountName}.`);
    } catch (e) {
      setRootError(applyApiErrors(e, form.setError, ['temporaryPassword']));
    }
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            {done
              ? `${accountName} must change the temporary password at the next login. Share it with them through a safe channel.`
              : `Set a temporary password for ${accountName}. They must change it at the next login.`}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <DialogFooter>
            <Button type="button" onClick={() => handleOpenChange(false)}>
              Done
            </Button>
          </DialogFooter>
        ) : (
          <form noValidate onSubmit={onSubmit} className="grid gap-4">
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
                {isSubmitting ? <Spinner label="Resetting" /> : null}
                Reset password
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
