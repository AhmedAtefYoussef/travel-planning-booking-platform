import { FormField } from '@/shared/ui/form-field';
import { Textarea } from '@/shared/ui/textarea';
import { REASON_MAX } from '../model/account-actions';

/** Optional reason for an admin action; it is stored in the audit log only (GEN-03, GEN-07). */
export function ReasonField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField
      label="Reason (optional)"
      hint={`Kept in the audit log, never shown to the account. ${value.length}/${REASON_MAX}`}
    >
      {(control) => (
        <Textarea
          {...control}
          value={value}
          maxLength={REASON_MAX}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FormField>
  );
}
