'use client';

import { Trash2 } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { deletePost } from '../api/editor-api';
import { refreshPublicPost } from '../api/refresh-post.action';

/**
 * BLG-04: deletes one of the author's posts after asking first (GEN-03). The post goes with its
 * comments, likes and photos. If the delete fails the dialog stays open and says why.
 */
export function DeletePostButton({
  post,
  goTo,
  size = 'sm',
}: {
  post: { id: string; title: string };
  /** Where to go afterwards; without it the current page is re-rendered. */
  goTo?: string;
  size?: 'sm' | 'default';
}) {
  const router = useRouter();

  async function remove() {
    try {
      await deletePost(post.id);
    } catch (error) {
      // ConfirmDialog shows this message and stays open.
      throw new Error(describeApiError(error).message);
    }
    await refreshPublicPost(post.id).catch(() => {
      // The public page expires on its own within minutes.
    });
    toast.success('Post deleted.');
    if (goTo) router.push(goTo as Route);
    else router.refresh();
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="ghost"
          size={size}
          aria-label={`Delete post "${post.title}"`}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      }
      title="Delete this post?"
      description={`"${post.title}" is removed for everyone, with its comments, likes and photos. This cannot be undone.`}
      confirmLabel="Delete post"
      destructive
      onConfirm={remove}
    />
  );
}
