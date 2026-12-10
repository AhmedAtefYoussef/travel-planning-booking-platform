'use client';

import { Pencil, Reply, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { useSave } from '@/shared/forms/use-save';
import type { Schemas } from '@/shared/api/types';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import {
  deleteReviewReply,
  editReviewReply,
  replyToReview,
} from '../api/mutations';

/** The API's limit on a reply (HTL-26). */
export const MAX_REPLY = 1000;

type ReviewReplyProps = {
  review: Pick<Schemas['ReviewDto'], 'id' | 'reply'>;
};

type Values = { text: string };

const repliedOn = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

/**
 * HTL-26: the hotel moderator's reply to one review. Without a reply it offers "Reply"; with one it
 * shows it with Edit and Delete (asks first, GEN-03). The API enforces the hotel scope and the
 * one-reply rule (409 when someone answered meanwhile).
 */
export function ReviewReply({ review }: ReviewReplyProps) {
  const router = useRouter();
  const reply = review.reply;
  const [editing, setEditing] = useState(false);
  const { register, handleSubmit, setError, reset, formState } =
    useForm<Values>({ defaultValues: { text: reply?.text ?? '' } });
  const { save, formError } = useSave(setError, ['text']);

  const open = () => {
    reset({ text: reply?.text ?? '' });
    setEditing(true);
  };

  const onSubmit = handleSubmit(async (values) => {
    const body = { text: values.text.trim() };
    const done = await save(
      () =>
        reply
          ? editReviewReply(review.id, body)
          : replyToReview(review.id, body),
      reply ? 'Reply saved' : 'Reply posted',
    );
    if (done) setEditing(false);
  });

  async function remove() {
    await deleteReviewReply(review.id);
    toast.success('Reply deleted');
    router.refresh();
  }

  if (editing) {
    return (
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        <FormAlert message={formError} />
        <FormField
          label="Your reply"
          required
          hint={`Visible to everyone on your hotel page. At most ${MAX_REPLY} characters.`}
          error={formState.errors.text?.message}
        >
          {(props) => (
            <Textarea
              rows={3}
              {...props}
              {...register('text', {
                validate: (v) => {
                  const text = v.trim();
                  if (!text) return 'Write a reply.';
                  if (text.length > MAX_REPLY)
                    return `A reply is at most ${MAX_REPLY} characters.`;
                  return true;
                },
              })}
            />
          )}
        </FormField>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? <Spinner /> : null}
            {reply ? 'Save reply' : 'Post reply'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEditing(false)}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (!reply) {
    return (
      <div>
        <Button type="button" size="sm" variant="outline" onClick={open}>
          <Reply aria-hidden="true" />
          Reply
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-2 rounded-lg bg-muted/50 p-3">
      <p className="text-xs font-medium text-muted-foreground">
        Your reply · {repliedOn.format(new Date(reply.repliedAt))}
      </p>
      <p className="text-sm leading-relaxed whitespace-pre-line">
        {reply.text}
      </p>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={open}>
          <Pencil aria-hidden="true" />
          Edit reply
        </Button>
        <ConfirmDialog
          trigger={
            <Button type="button" size="sm" variant="outline">
              <Trash2 aria-hidden="true" />
              Delete reply
            </Button>
          }
          title="Delete your reply?"
          description="The reply disappears from your hotel page. You can write a new one afterwards."
          confirmLabel="Delete reply"
          destructive
          onConfirm={remove}
        />
      </div>
    </div>
  );
}
