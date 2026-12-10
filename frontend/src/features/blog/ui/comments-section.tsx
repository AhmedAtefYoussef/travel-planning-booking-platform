'use client';

import { Pencil, Trash2 } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ReportButton } from '@/features/moderation';
import { describeApiError } from '@/shared/api/describe-error';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorState } from '@/shared/ui/error-state';
import { Spinner } from '@/shared/ui/spinner';
import {
  addComment,
  deleteComment,
  listComments,
  updateComment,
} from '../api/interactions-api';
import { countLabel, formatPostDate } from '../model/format';
import { mergeComments, wasEdited, type Comment } from '../model/interactions';
import type { Viewer } from '../model/viewer';
import { CommentForm } from './comment-form';

type Loaded = {
  comments: Comment[];
  total: number;
  page: number;
  totalPages: number;
};
type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | ({ status: 'ready' } & Loaded);

/**
 * The comments under a published post (BLG-05, BLG-07, GEN-09), oldest first, 10 at a time with
 * "Show more comments". They load in the browser so the post page itself stays a cached ISR page
 * with no visitor data in it (ACC-19). A registered user can comment, edit or delete their own
 * comments (delete asks first, GEN-03) and report other people's; a guest gets a login link that
 * comes back here (ACC-10).
 */
export function CommentsSection({
  postId,
  viewer,
  loginHref,
}: {
  postId: string;
  viewer: Viewer;
  loginHref: string;
}) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let active = true;
    listComments(postId, 1)
      .then((page) => {
        if (!active) return;
        setState({
          status: 'ready',
          comments: mergeComments([], page.items),
          total: page.total,
          page: page.page,
          totalPages: page.totalPages,
        });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: 'error',
            message: describeApiError(error).message,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [postId, attempt]);

  const update = useCallback((change: (loaded: Loaded) => Partial<Loaded>) => {
    setState((current) =>
      current.status === 'ready' ? { ...current, ...change(current) } : current,
    );
  }, []);

  async function loadMore() {
    if (state.status !== 'ready') return;
    setLoadingMore(true);
    try {
      const next = await listComments(postId, state.page + 1);
      update((loaded) => ({
        comments: mergeComments(loaded.comments, next.items),
        total: next.total,
        page: next.page,
        totalPages: next.totalPages,
      }));
    } catch (error) {
      toast.error(describeApiError(error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  async function post(body: string) {
    const comment = await addComment(postId, body);
    update((loaded) => ({
      comments: mergeComments(loaded.comments, [comment]),
      total: loaded.total + 1,
    }));
    toast.success('Comment posted.');
  }

  async function save(id: string, body: string) {
    const comment = await updateComment(id, body);
    update((loaded) => ({
      comments: mergeComments(loaded.comments, [comment]),
    }));
    setEditing(null);
    toast.success('Comment updated.');
  }

  async function remove(id: string) {
    try {
      await deleteComment(id);
    } catch (error) {
      // ConfirmDialog shows this message and stays open.
      throw new Error(describeApiError(error).message);
    }
    update((loaded) => ({
      comments: loaded.comments.filter((c) => c.id !== id),
      total: Math.max(0, loaded.total - 1),
    }));
    toast.success('Comment deleted.');
    // Later comments move up one place: re-read the last loaded page so none is skipped.
    if (state.status === 'ready' && state.page < state.totalPages) {
      listComments(postId, state.page)
        .then((page) =>
          update((loaded) => ({
            comments: mergeComments(loaded.comments, page.items),
            totalPages: page.totalPages,
          })),
        )
        .catch(() => {
          // The list stays usable; "Show more comments" reads the rest.
        });
    }
  }

  return (
    <section
      id="comments"
      aria-labelledby="comments-heading"
      className="grid gap-4"
    >
      <h2 id="comments-heading" className="text-xl font-semibold">
        {state.status === 'ready'
          ? countLabel(state.total, 'comment', 'comments')
          : 'Comments'}
      </h2>

      {viewer.kind === 'user' ? (
        <CommentForm
          label="Add a comment"
          submitLabel="Post comment"
          onSubmit={post}
        />
      ) : viewer.kind === 'guest' ? (
        <p className="text-sm text-muted-foreground">
          <Link
            href={loginHref as Route}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Log in to comment
          </Link>{' '}
          and join the conversation.
        </p>
      ) : null}

      {state.status === 'loading' ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner label="Loading comments" />
          Loading comments...
        </p>
      ) : null}
      {state.status === 'error' ? (
        <ErrorState
          title="We could not load the comments"
          message={state.message}
          onRetry={() => {
            setState({ status: 'loading' });
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {state.status === 'ready' && state.comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : null}

      {state.status === 'ready' && state.comments.length > 0 ? (
        <ol className="grid gap-3" aria-label="Comments, oldest first">
          {state.comments.map((comment) => {
            const mine =
              viewer.kind === 'user' && viewer.id === comment.author.id;
            const name = `comment by ${comment.author.name}`;
            return (
              <li
                key={comment.id}
                className="grid gap-2 rounded-xl border bg-card p-4"
              >
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {comment.author.name}
                  </span>
                  ·
                  <time dateTime={comment.createdAt}>
                    {formatPostDate(comment.createdAt)}
                  </time>
                  {wasEdited(comment) ? <span>(edited)</span> : null}
                  {comment.hidden ? (
                    <Badge variant="secondary">Hidden by an admin</Badge>
                  ) : null}
                </p>
                {editing === comment.id ? (
                  <CommentForm
                    initial={comment.body}
                    label="Edit your comment"
                    submitLabel="Save comment"
                    onSubmit={(body) => save(comment.id, body)}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <p className="break-words whitespace-pre-line">
                    {comment.body}
                  </p>
                )}
                {editing !== comment.id && viewer.kind === 'user' ? (
                  <div className="flex flex-wrap gap-1">
                    {mine ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="Edit your comment"
                          onClick={() => setEditing(comment.id)}
                        >
                          <Pencil aria-hidden="true" />
                          Edit
                        </Button>
                        <ConfirmDialog
                          trigger={
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label="Delete your comment"
                            >
                              <Trash2 aria-hidden="true" />
                              Delete
                            </Button>
                          }
                          title="Delete your comment?"
                          description="It is removed from the post for everyone. This cannot be undone."
                          confirmLabel="Delete comment"
                          destructive
                          onConfirm={() => remove(comment.id)}
                        />
                      </>
                    ) : (
                      <ReportButton
                        targetType="COMMENT"
                        targetId={comment.id}
                        itemName={name}
                      />
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      {state.status === 'ready' && state.page < state.totalPages ? (
        <Button
          variant="outline"
          className="w-fit"
          disabled={loadingMore}
          onClick={loadMore}
        >
          {loadingMore ? <Spinner label="Loading" /> : null}
          Show more comments
        </Button>
      ) : null}
    </section>
  );
}
