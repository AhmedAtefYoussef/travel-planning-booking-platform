'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { DiscardChangesLink } from '@/shared/forms/discard-changes-link';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { formErrorFor } from '@/shared/forms/use-save';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import { attachItinerary, createPost, updatePost } from '../api/editor-api';
import { refreshPublicPost } from '../api/refresh-post.action';
import {
  BODY_MAX,
  counterText,
  postSchema,
  TAGS_MAX,
  TITLE_MAX,
  type ItineraryOption,
  type MyPost,
  type PostStatus,
  type PostValues,
} from '../model/editor';
import { editPostPath, MY_POSTS_PATH } from '../model/paths';
import { ImagePicker } from './image-picker';
import { TagInput } from './tag-input';

const FIELDS = ['title', 'body', 'tags', 'itineraryId'] as const;

/** What the author sees after a save, by what the save did. */
function savedMessage(from: PostStatus | null, to: PostStatus): string {
  if (to === 'PUBLISHED' && from !== 'PUBLISHED') return 'Post published.';
  if (to === 'DRAFT' && from === 'PUBLISHED') {
    return 'Moved to drafts. Readers can no longer see it.';
  }
  if (from === null) return 'Draft saved. Only you can see it.';
  return to === 'DRAFT' ? 'Draft saved.' : 'Changes saved.';
}

/** The changed fields only, so an edit never resends what is already stored (BLG-04). */
function changesOf(post: MyPost, values: PostValues, status: PostStatus) {
  const title = values.title.trim();
  const body = values.body.trim();
  const changes: {
    title?: string;
    body?: string;
    tags?: string[];
    status?: PostStatus;
  } = {};
  if (title !== post.title) changes.title = title;
  if (body !== post.body) changes.body = body;
  if (values.tags.join('\n') !== post.tags.join('\n')) {
    changes.tags = values.tags;
  }
  if (status !== post.status) changes.status = status;
  return changes;
}

/** The attached itinerary as the form holds it: its id, or '' for none (BLG-13). */
function attachedId(post?: MyPost): string {
  return post?.itinerary?.id ?? '';
}

/**
 * Writes a new post (BLG-01) or edits one of the author's posts (BLG-04): title (1-150 characters)
 * and body (1-20,000) with live counters, up to 5 tags (BLG-08), one of the author's public
 * itineraries to show with the post (BLG-13) and, for a new post, up to 5 photos (BLG-10, GEN-08).
 * The itinerary is attached with its own call once the post exists, so a new post is created first. A post is saved as a draft, which only its author sees, or published. The API's
 * field errors appear on the matching inputs (GEN-02); anything else is shown above the buttons.
 * Unsaved edits are guarded (GEN-14): Cancel asks before discarding them, and closing or reloading
 * the tab shows the browser's "Leave site?" prompt.
 */
export function PostForm({
  post,
  itineraries = [],
}: {
  post?: MyPost;
  /** The author's public itineraries (BLG-13); only these can be attached. */
  itineraries?: ItineraryOption[];
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [tagProblem, setTagProblem] = useState<string | null>(null);
  const [images, setImages] = useState<File[]>([]);
  const [imageProblem, setImageProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState<PostStatus | null>(null);

  const form = useForm<PostValues>({
    resolver: zodResolver(postSchema),
    defaultValues: {
      title: post?.title ?? '',
      body: post?.body ?? '',
      tags: post?.tags ?? [],
      itineraryId: attachedId(post),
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
      if (!post) {
        const created = await createPost({
          title: values.title.trim(),
          body: values.body.trim(),
          tags: values.tags,
          status,
          images,
        });
        if (values.itineraryId) {
          try {
            await attachItinerary(created.id, values.itineraryId);
          } catch {
            // The post exists; let the author retry from its editor instead of losing it.
            toast.error(
              'Your post was saved, but the itinerary could not be attached. Choose it again here.',
            );
            router.push(editPostPath(created.id) as Route);
            return;
          }
        }
        toast.success(savedMessage(null, status));
        router.push(MY_POSTS_PATH as Route);
        return;
      }
      const changes = changesOf(post, values, status);
      const itineraryChanged = values.itineraryId !== attachedId(post);
      if (Object.keys(changes).length === 0 && !itineraryChanged) {
        toast.info('Nothing to save: the post has not changed.');
        return;
      }
      if (Object.keys(changes).length > 0) {
        await updatePost(post.id, changes);
      }
      if (itineraryChanged) {
        await attachItinerary(post.id, values.itineraryId || null);
      }
      await refreshPublicPost(post.id).catch(() => {
        // The public page expires on its own within minutes.
      });
      toast.success(savedMessage(post.status, status));
      form.reset({
        ...values,
        title: values.title.trim(),
        body: values.body.trim(),
      });
      router.refresh();
    } catch (error) {
      const fieldErrors = isApiError(error) ? error.fieldErrors : {};
      const imageKeys = Object.keys(fieldErrors).filter((k) =>
        k.startsWith('images'),
      );
      if (imageKeys.length > 0) setImageProblem(fieldErrors[imageKeys[0]]);
      const onlyImages =
        imageKeys.length > 0 &&
        imageKeys.length === Object.keys(fieldErrors).length;
      setFormError(
        onlyImages
          ? null
          : formErrorFor(error, applyApiErrors(error, setError, FIELDS)),
      );
    } finally {
      setSaving(null);
    }
  }

  const submitAs = (status: PostStatus) =>
    form.handleSubmit((values) => save(values, status));
  const busy = saving !== null;
  // Edited fields or picked photos not saved yet; never while a save is running or navigating away.
  const dirty = (formState.isDirty || images.length > 0) && !busy;
  useUnsavedChanges(dirty);
  const isPublished = post?.status === 'PUBLISHED';
  // The attached itinerary is always offered, even if the list above could not include it.
  const options =
    post?.itinerary && !itineraries.some((it) => it.id === post.itinerary?.id)
      ? [post.itinerary, ...itineraries]
      : itineraries;

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={submitAs(isPublished ? 'PUBLISHED' : 'DRAFT')}
    >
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

      <FormField
        label="Itinerary"
        hint={
          options.length > 0
            ? 'Optional. Show one of your public itineraries with the post, so readers can open the plan.'
            : 'Optional. Make one of your itineraries public to show it with a post.'
        }
        error={formState.errors.itineraryId?.message}
      >
        {(props) => (
          <NativeSelect {...props} {...register('itineraryId')}>
            <option value="">None</option>
            {options.map((it) => (
              <option key={it.id} value={it.id}>
                {it.title}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>

      {!post ? (
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Photos</legend>
          <p className="text-sm text-muted-foreground">
            Optional. You can also add or remove photos after saving.
          </p>
          <ImagePicker
            files={images}
            onChange={setImages}
            onProblem={setImageProblem}
            disabled={busy}
          />
          {imageProblem ? (
            <p role="alert" className="text-sm text-destructive">
              {imageProblem}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      <FormAlert message={formError} />

      <div className="flex flex-wrap items-center gap-2">
        {isPublished ? (
          <>
            <Button type="submit" disabled={busy}>
              {saving === 'PUBLISHED' ? <Spinner label="Saving" /> : null}
              Save changes
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={submitAs('DRAFT')}
            >
              {saving === 'DRAFT' ? <Spinner label="Saving" /> : null}
              Move to drafts
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              disabled={busy}
              onClick={submitAs('PUBLISHED')}
            >
              {saving === 'PUBLISHED' ? <Spinner label="Publishing" /> : null}
              Publish
            </Button>
            <Button type="submit" variant="outline" disabled={busy}>
              {saving === 'DRAFT' ? <Spinner label="Saving" /> : null}
              Save draft
            </Button>
          </>
        )}
        <DiscardChangesLink href={MY_POSTS_PATH} dirty={dirty} variant="ghost">
          Cancel
        </DiscardChangesLink>
      </div>
    </form>
  );
}
