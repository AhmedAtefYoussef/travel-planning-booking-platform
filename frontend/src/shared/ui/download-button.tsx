'use client';

import { Download } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from './button';
import { Spinner } from './spinner';

type DownloadButtonProps = Omit<
  ComponentProps<typeof Button>,
  'onClick' | 'asChild' | 'type'
> & {
  /** Runs the download, e.g. `() => downloadFile(api.GET(...), 'name.pdf')`; it throws on failure. */
  onDownload: () => Promise<void>;
};

/**
 * A button that downloads a file through the API client (FLT-23, FLT-29): disabled with a spinner
 * while it runs, and a toast with the API's message (and how to recover) when it fails.
 */
export function DownloadButton({
  onDownload,
  children,
  disabled,
  ...props
}: DownloadButtonProps) {
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      await onDownload();
    } catch (error) {
      const { message, hint } = describeApiError(error);
      toast.error(hint ? `${message} ${hint}` : message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      {...props}
      type="button"
      disabled={disabled || pending}
      aria-busy={pending}
      onClick={() => void run()}
    >
      {pending ? (
        <Spinner label="Downloading" />
      ) : (
        <Download aria-hidden="true" />
      )}
      {children}
    </Button>
  );
}
