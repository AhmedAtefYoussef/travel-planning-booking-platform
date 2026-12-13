'use client';

import { useState } from 'react';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { Spinner } from '@/shared/ui/spinner';
import { resendVerification } from '../api/account-api';

/**
 * ACC-02: shown on the profile while the email is not verified. Booking is blocked until the emailed
 * link is opened, so the user can ask for a new link here (the older one stops working).
 */
export function ResendVerification() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      setSent(await resendVerification());
    } catch (e) {
      setError(describeApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="verify-heading"
      className="grid max-w-xl gap-3 rounded-lg border bg-muted/40 p-4 text-sm"
    >
      <h2 id="verify-heading" className="font-medium">
        Verify your email to book
      </h2>
      <p>
        We emailed you a link when you registered. Until you open it you can
        search and plan, but not book a flight or hotel.
      </p>
      <FormAlert message={error} />
      {sent ? <p role="status">{sent}</p> : null}
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClick}
        >
          {busy ? <Spinner label="Sending" /> : null}
          Send me a new link
        </Button>
      </div>
    </section>
  );
}
