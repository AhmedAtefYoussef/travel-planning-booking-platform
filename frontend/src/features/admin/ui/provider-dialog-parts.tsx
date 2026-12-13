import type { ReactNode } from 'react';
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
import type { AdminProvider } from '../model/types';

/**
 * The dialog frame of the "New airline" / "New hotel" flows (ACC-13): the trigger, and either the
 * form (`children`) or, once the API accepted it, the "created" screen with its moderator shortcut.
 */
export function ProviderDialogShell({
  open,
  onOpenChange,
  trigger,
  noun,
  created,
  onCreateModerator,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  noun: 'airline' | 'hotel';
  created: AdminProvider | null;
  onCreateModerator?: (provider: AdminProvider) => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {created ? (
          <ProviderCreated
            provider={created}
            noun={noun}
            onClose={() => onOpenChange(false)}
            onCreateModerator={
              onCreateModerator
                ? () => {
                    onOpenChange(false);
                    onCreateModerator(created);
                  }
                : undefined
            }
          />
        ) : (
          children
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Cancel and submit buttons; both are locked while the request is in flight. */
export function FormFooter({
  submitLabel,
  busyLabel,
  busy,
  onCancel,
}: {
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <DialogFooter>
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={busy}
      >
        Cancel
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? <Spinner label={busyLabel} /> : null}
        {submitLabel}
      </Button>
    </DialogFooter>
  );
}

/** Shown in place of the form once the API accepted it: the next step is the provider's moderator (ACC-13). */
function ProviderCreated({
  provider,
  noun,
  onClose,
  onCreateModerator,
}: {
  provider: AdminProvider;
  noun: 'airline' | 'hotel';
  onClose: () => void;
  onCreateModerator?: () => void;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {noun === 'airline' ? 'Airline' : 'Hotel'} created
        </DialogTitle>
        <DialogDescription>
          {provider.name} is active. Create its moderator now so someone can
          manage it, or do it later from Accounts.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Done
        </Button>
        {onCreateModerator ? (
          <Button type="button" onClick={onCreateModerator} autoFocus>
            Create moderator for this {noun}
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
