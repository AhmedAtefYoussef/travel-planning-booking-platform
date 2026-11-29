'use client';

import { useState } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { PASSWORD_HINT, generatePassword } from '../model/password';

/**
 * Temporary password input for the admin forms (ACC-07a, ACC-13), wired to react-hook-form through
 * `registration`. "Generate" fills a strong random password and reveals it so it can be copied. The
 * value lives in the form only: nothing is stored, and closing the dialog resets the form.
 */
export function TemporaryPasswordField({
  registration,
  value,
  error,
  onGenerate,
  generate = generatePassword,
}: {
  registration: UseFormRegisterReturn;
  value: string;
  error?: string;
  onGenerate: (password: string) => void;
  generate?: () => string;
}) {
  const [visible, setVisible] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Password copied to the clipboard.');
    } catch {
      toast.error('Could not copy. Select the password and copy it by hand.');
    }
  }

  return (
    <div className="grid gap-2">
      <FormField
        label="Temporary password"
        hint={PASSWORD_HINT}
        error={error}
        required
      >
        {(control) => (
          <Input
            {...control}
            {...registration}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            spellCheck={false}
          />
        )}
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onGenerate(generate());
            setVisible(true);
          }}
        >
          Generate
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? 'Hide' : 'Show'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!value}
          onClick={copy}
        >
          Copy
        </Button>
      </div>
    </div>
  );
}
