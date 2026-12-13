'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { useSave } from '@/shared/forms/use-save';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import { removeReviewReply, replyToReview } from '../api/mutations';
import { MAX_REPLY_TEXT, replySchema, type ReplyInput } from '../model/forms';

type ReviewReplyFormProps = {
  reviewId: string;
  /** Whose review it is, for the labels ("Reply to Mona Adel"). */
  authorName: string;
  /** The hotel's current reply, if any. */
  reply: { text: string } | null;
};

const FIELDS = ['text'] as const;

/**
 * HTL-26: the moderator writes, changes or removes the hotel's one public reply to a review. With a
 * reply it shows the text and Edit / Remove; without one, or while editing, a text box. Removing
 * asks first (GEN-03). The API's field errors land on the text box (GEN-02).
 */
export function ReviewReplyForm({
  reviewId,
  authorName,
  reply,
}: ReviewReplyFormProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(reply === null);
  const form = useForm<ReplyInput>({
    defaultValues: { text: reply?.text ?? '' },
    resolver: zodResolver(replySchema),
  });
  const { register, handleSubmit, setError, formState, reset } = form;
  const { save, formError } = useSave(setError, FIELDS);

  const onSubmit = handleSubmit(async (values) => {
    const saved = await save(
      () => replyToReview(reviewId, replySchema.parse(values).text),
      reply ? 'Reply updated' : 'Reply posted',
    );
    if (saved) {
      reset({ text: saved.reply?.text ?? '' });
      setEditing(false);
    }
  });

  if (reply && !editing) {
    return (
      <div className="grid gap-2 rounded-lg border-l-4 border-primary bg-muted/50 p-3">
        <p className="text-sm font-medium">Your reply</p>
        <p className="text-sm leading-relaxed whitespace-pre-line">
          {reply.text}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              reset({ text: reply.text });
              setEditing(true);
            }}
          >
            Edit reply
          </Button>
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" size="sm">
                Remove reply
              </Button>
            }
            title="Remove your reply?"
            description={`Guests will no longer see the hotel's reply to ${authorName}. The review itself stays.`}
            confirmLabel="Remove reply"
            destructive
            onConfirm={async () => {
              try {
                await removeReviewReply(reviewId);
              } catch (error) {
                const { message, hint } = describeApiError(error);
                throw new Error(hint ? `${message} ${hint}` : message);
              }
              toast.success('Reply removed');
              reset({ text: '' });
              setEditing(true);
              router.refresh();
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-2">
      <FormAlert message={formError} />
      <FormField
        label={reply ? 'Edit your reply' : `Reply to ${authorName}`}
        hint={`Shown under the review on the hotel page. At most ${MAX_REPLY_TEXT} characters.`}
        error={formState.errors.text?.message}
      >
        {(props) => (
          <Textarea
            rows={3}
            maxLength={MAX_REPLY_TEXT}
            {...props}
            {...register('text')}
          />
        )}
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Spinner /> : null}
          {reply ? 'Save reply' : 'Post reply'}
        </Button>
        {reply ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditing(false)}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
