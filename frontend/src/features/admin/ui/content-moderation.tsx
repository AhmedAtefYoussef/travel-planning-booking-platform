'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { deleteContent, hideContent } from '../api/admin-api';
import {
  TARGET_TYPES,
  TARGET_TYPE_LABELS,
  contentKind,
  describeModerationError,
  isObjectId,
  type ContentKind,
  type ContentModerationResult,
  type ReportTargetType,
} from '../model/reports';

export type ModerateContentFn = (
  type: ContentKind,
  id: string,
) => Promise<ContentModerationResult>;

function resultMessage(result: ContentModerationResult): string {
  const what = TARGET_TYPE_LABELS[result.targetType];
  const verb = result.outcome === 'HIDDEN' ? 'hidden' : 'deleted';
  const closed =
    result.reportsResolved > 0
      ? ` ${result.reportsResolved} open report${result.reportsResolved === 1 ? ' was' : 's were'} closed.`
      : '';
  return `${what} ${verb}.${closed}`;
}

/**
 * GEN-10: hide or delete one post, comment, review or itinerary directly, without a report. Each
 * button asks first (GEN-03). Teammates can place it on a content page for admins:
 * `<AdminContentActions type="POST" id={post.id} />`.
 */
export function AdminContentActions({
  type,
  id,
  hide = hideContent,
  remove = deleteContent,
  onDone,
}: {
  type: ReportTargetType;
  id: string;
  hide?: ModerateContentFn;
  remove?: ModerateContentFn;
  onDone?: () => void;
}) {
  const router = useRouter();
  const label = TARGET_TYPE_LABELS[type].toLowerCase();
  const disabled = !isObjectId(id);

  async function run(fn: ModerateContentFn) {
    let result: ContentModerationResult;
    try {
      result = await fn(contentKind(type), id.trim());
    } catch (error) {
      throw new Error(describeModerationError(error));
    }
    toast.success(resultMessage(result));
    if (onDone) onDone();
    else router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmDialog
        trigger={
          <Button variant="secondary" size="sm" disabled={disabled}>
            Hide {label}
          </Button>
        }
        title={`Hide this ${label}?`}
        description="Only its author and admins will see it. Every open report of it is closed as hidden."
        confirmLabel="Hide"
        destructive
        onConfirm={() => run(hide)}
      />
      <ConfirmDialog
        trigger={
          <Button variant="destructive" size="sm" disabled={disabled}>
            Delete {label}
          </Button>
        }
        title={`Delete this ${label}?`}
        description="It is removed for everyone with what belongs only to it. This cannot be undone. Every open report of it is closed as deleted."
        confirmLabel="Delete"
        destructive
        onConfirm={() => run(remove)}
      />
    </div>
  );
}

/** Direct moderation by content type and id, for content that nobody reported (GEN-10). */
export function DirectModerationForm({
  hide,
  remove,
}: {
  hide?: ModerateContentFn;
  remove?: ModerateContentFn;
}) {
  const [type, setType] = useState<ReportTargetType>('POST');
  const [id, setId] = useState('');
  const invalid = id.trim() !== '' && !isObjectId(id);

  return (
    <section
      aria-labelledby="direct-moderation"
      className="grid gap-4 rounded-xl border p-4"
    >
      <div>
        <h2 id="direct-moderation" className="font-heading font-semibold">
          Moderate content directly
        </h2>
        <p className="text-sm text-muted-foreground">
          Hide or delete an item without a report. Paste its id from the page or
          the API.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <FormField label="Content type">
          {(control) => (
            <NativeSelect
              {...control}
              value={type}
              onChange={(e) => setType(e.target.value as ReportTargetType)}
            >
              {TARGET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TARGET_TYPE_LABELS[t]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField
          label="Content id"
          hint="24 characters, for example 6730c5f1e4b0a1b2c3d4e5f6."
          error={
            invalid
              ? 'Enter a valid id (24 letters a-f and digits).'
              : undefined
          }
        >
          {(control) => (
            <Input
              {...control}
              value={id}
              onChange={(e) => setId(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              className="font-mono"
            />
          )}
        </FormField>
      </div>
      <AdminContentActions
        type={type}
        id={id}
        hide={hide}
        remove={remove}
        onDone={() => setId('')}
      />
    </section>
  );
}
