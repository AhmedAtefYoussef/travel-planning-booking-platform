'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import {
  reactivateAccount,
  resetPassword,
  suspendAccount,
} from '../api/admin-api';
import { accountActions, describeActionError } from '../model/account-actions';
import type { AdminAccount } from '../model/types';
import { ReasonField } from './reason-field';
import { ResetPasswordDialog } from './reset-password-dialog';

/** What the row actions call; injected so tests need no module mocks. */
export type AccountActionApi = {
  suspend: (id: string, reason: string) => Promise<unknown>;
  reactivate: (id: string, reason: string) => Promise<unknown>;
  resetPassword: (id: string, temporaryPassword: string) => Promise<void>;
};

const API: AccountActionApi = {
  suspend: suspendAccount,
  reactivate: reactivateAccount,
  resetPassword,
};

/** The buttons of one account row, wired to the API; a change refreshes the server-rendered list. */
export function AccountActions({ account }: { account: AdminAccount }) {
  const router = useRouter();
  return (
    <AccountRowActions
      account={account}
      api={API}
      onChanged={() => router.refresh()}
    />
  );
}

/**
 * Suspend / reactivate (ACC-16) and reset password (ACC-07a), only the ones that apply to this
 * account. Presentational plus injected calls: see `AccountActions` for the wiring.
 */
export function AccountRowActions({
  account,
  api,
  onChanged,
}: {
  account: AdminAccount;
  api: AccountActionApi;
  onChanged: () => void;
}) {
  const actions = accountActions(account);
  if (!actions.suspend && !actions.reactivate && !actions.resetPassword)
    return <span className="text-sm text-muted-foreground">No actions</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.resetPassword ? (
        <ResetPasswordDialog
          accountId={account.id}
          accountName={account.name}
          resetPassword={api.resetPassword}
          trigger={
            <Button
              variant="outline"
              size="sm"
              aria-label={`Reset password for ${account.name}`}
            >
              Reset password
            </Button>
          }
        />
      ) : null}
      {actions.suspend ? (
        <StatusChange
          account={account}
          kind="suspend"
          run={api.suspend}
          onChanged={onChanged}
        />
      ) : null}
      {actions.reactivate ? (
        <StatusChange
          account={account}
          kind="reactivate"
          run={api.reactivate}
          onChanged={onChanged}
        />
      ) : null}
    </div>
  );
}

function StatusChange({
  account,
  kind,
  run,
  onChanged,
}: {
  account: AdminAccount;
  kind: 'suspend' | 'reactivate';
  run: (id: string, reason: string) => Promise<unknown>;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState('');
  const suspend = kind === 'suspend';

  async function confirm() {
    try {
      await run(account.id, reason);
    } catch (e) {
      throw new Error(describeActionError(e));
    }
    toast.success(
      suspend
        ? `${account.name} was suspended.`
        : `${account.name} was reactivated.`,
    );
    setReason('');
    onChanged();
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          variant={suspend ? 'destructive' : 'outline'}
          size="sm"
          aria-label={`${suspend ? 'Suspend' : 'Reactivate'} ${account.name}`}
        >
          {suspend ? 'Suspend' : 'Reactivate'}
        </Button>
      }
      title={
        suspend ? `Suspend ${account.name}?` : `Reactivate ${account.name}?`
      }
      description={
        suspend
          ? 'They will not be able to sign in until you reactivate the account. Their data is kept.'
          : 'They will be able to sign in again.'
      }
      confirmLabel={suspend ? 'Suspend account' : 'Reactivate account'}
      destructive={suspend}
      onOpenChange={(open) => {
        if (!open) setReason('');
      }}
      onConfirm={confirm}
    >
      <ReasonField value={reason} onChange={setReason} />
    </ConfirmDialog>
  );
}
