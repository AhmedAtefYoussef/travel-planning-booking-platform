'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { formErrorFor } from '@/shared/forms/use-save';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import { createPost } from '../api/editor-api';
import {
  BODY_MAX,
  counterText,
  postSchema,
  TAGS_MAX,
  TITLE_MAX,
  type PostStatus,
  type PostValues,
} from '../model/editor';
import { MY_POSTS_PATH } from '../model/paths';
import { TagInput } from './tag-input';

const FIELDS = ['title', 'body', 'tags'] as const;

/**
 * Writes a new post (BLG-01): title (1-150 characters) and body (1-20,000) with live counters and up
 * to 5 tags (BLG-08). A post is saved as a draft, which only its author sees, or published. The API's
 * field errors appear on the matching inputs (GEN-02); anything else is shown above the buttons.
 */
export function PostForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [tagProblem, setTagProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState<PostStatus | null>(null);

  const form = useForm<PostValues>({
    resolver: zodResolver(postSchema),
    defaultValues: {
      title: '',
      body: '',
      tags: [],
    },
  });
  const { control, formState, register, setError } = form;
  const title = useWatch({ control, name: 'title' });
  const body = useWatch({ control, name: 'body' });
  const tags = useWatch({ control, name: 'tags' });

  async function save(values: PostValues, status: PostStatus) {
    setFormError(null);
    setSaving(status);
    try {
      await createPost({
        title: values.title.trim(),
        body: values.body.trim(),
        tags: values.tags,
        status,
      });
      toast.success(
        status === 'PUBLISHED'
          ? 'Post published.'
          : 'Draft saved. Only you can see it.',
      );
      router.push(MY_POSTS_PATH as Route);
    } catch (error) {
      setFormError(
        formErrorFor(error, applyApiErrors(error, setError, FIELDS)),
      );
    } finally {
      setSaving(null);
    }
  }

  const submitAs = (status: PostStatus) =>
    form.handleSubmit((values) => save(values, status));
  const busy = saving !== null;

  return (
    <form noValidate className="grid gap-5" onSubmit={submitAs('DRAFT')}>
      <FormField
        label="Title"
        required
        hint={counterText(title.length, TITLE_MAX)}
        error={formState.errors.title?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...register('title')}
            maxLength={TITLE_MAX}
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField
        label="Your story"
        required
        hint={counterText(body.length, BODY_MAX)}
        error={formState.errors.body?.message}
      >
        {(props) => (
          <Textarea
            {...props}
            {...register('body')}
            rows={14}
            maxLength={BODY_MAX}
            placeholder="Where did you go, what did you see, what would you tell a friend?"
          />
        )}
      </FormField>

      <FormField
        label="Tags"
        hint={`Optional. Up to ${TAGS_MAX} tags, ${tags.length} added. Readers can click a tag to find similar posts.`}
        error={tagProblem ?? formState.errors.tags?.message}
      >
        {(props) => (
          <Controller
            control={control}
            name="tags"
            render={({ field }) => (
              <TagInput
                control={props}
                value={field.value}
                onChange={field.onChange}
                onProblem={setTagProblem}
              />
            )}
          />
        )}
      </FormField>

      <FormAlert message={formError} />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={busy} onClick={submitAs('PUBLISHED')}>
          {saving === 'PUBLISHED' ? <Spinner label="Publishing" /> : null}
          Publish
        </Button>
        <Button type="submit" variant="outline" disabled={busy}>
          {saving === 'DRAFT' ? <Spinner label="Saving" /> : null}
          Save draft
        </Button>
        <Button asChild variant="ghost" disabled={busy}>
          <Link href={MY_POSTS_PATH as Route}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
