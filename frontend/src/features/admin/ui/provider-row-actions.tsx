'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { setProviderActive } from '../api/admin-api';
import { describeActionError } from '../model/account-actions';
import { providerKind, type ProviderKind } from '../model/providers-filters';
import type { AdminProvider } from '../model/types';
import { ReasonField } from './reason-field';

/** What the provider action calls; injected so tests need no module mocks. */
export type SetProviderActive = (
  kind: ProviderKind,
  id: string,
  active: boolean,
  reason: string,
) => Promise<unknown>;

/** The deactivate / reactivate button of one provider row, wired to the API. */
export function ProviderActions({ provider }: { provider: AdminProvider }) {
  const router = useRouter();
  return (
    <ProviderRowActions
      provider={provider}
      setActive={setProviderActive}
      onChanged={() => router.refresh()}
    />
  );
}

/**
 * Deactivate (destructive, ACC-15, GEN-03) or reactivate an airline or hotel, with an optional
 * reason for the audit log.
 */
export function ProviderRowActions({
  provider,
  setActive,
  onChanged,
}: {
  provider: AdminProvider;
  setActive: SetProviderActive;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState('');
  const deactivate = provider.isActive;

  async function confirm() {
    try {
      await setActive(providerKind(provider), provider.id, !deactivate, reason);
    } catch (e) {
      throw new Error(describeActionError(e));
    }
    toast.success(
      deactivate
        ? `${provider.name} was deactivated.`
        : `${provider.name} was reactivated.`,
    );
    setReason('');
    onChanged();
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          variant={deactivate ? 'destructive' : 'outline'}
          size="sm"
          aria-label={`${deactivate ? 'Deactivate' : 'Reactivate'} ${provider.name}`}
        >
          {deactivate ? 'Deactivate' : 'Reactivate'}
        </Button>
      }
      title={
        deactivate
          ? `Deactivate ${provider.name}?`
          : `Reactivate ${provider.name}?`
      }
      description={
        deactivate
          ? 'It disappears from search and cannot take new bookings. Its moderators cannot change it while it is deactivated. Confirmed bookings stay valid. You can reactivate it at any time.'
          : 'It appears in search again, can take new bookings, and its moderators can manage it again.'
      }
      confirmLabel={deactivate ? 'Deactivate' : 'Reactivate'}
      destructive={deactivate}
      onOpenChange={(open) => {
        if (!open) setReason('');
      }}
      onConfirm={confirm}
    >
      <ReasonField value={reason} onChange={setReason} />
    </ConfirmDialog>
  );
}
