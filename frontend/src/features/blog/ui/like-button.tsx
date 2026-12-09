'use client';

import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { getLikeStatus, likePost, unlikePost } from '../api/interactions-api';
import { countLabel } from '../model/format';
import { isAlreadyLiked, isNotLiked } from '../model/interactions';

/**
 * BLG-06: like a post once, or remove the like, with the live like count. On load it reads the
 * post's `likedByMe` and count (after refreshing the session, see getLikeStatus), so a user who
 * liked the post before sees it pressed. Until that arrives the button is disabled, so a press never
 * races the first read; if the read fails the page's count stays and the button works as a plain
 * toggle. A 409 ALREADY_LIKED on like is treated as liked, and a 404 on unlike as not liked, so one
 * press always puts the button right. It is a toggle button (aria-pressed) with a fixed name, as
 * screen readers expect.
 */
export function LikeButton({
  postId,
  initialCount,
}: {
  postId: string;
  initialCount: number;
}) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(initialCount);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    getLikeStatus(postId)
      .then((status) => {
        if (!active) return;
        setLiked(status.liked);
        setCount(status.likeCount);
      })
      .catch(() => {
        // Keep the page's count; the next like or unlike returns the live one.
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [postId]);

  async function toggle() {
    setPending(true);
    try {
      const state = liked ? await unlikePost(postId) : await likePost(postId);
      setLiked(state.liked);
      setCount(state.likeCount);
    } catch (error) {
      if (!liked && isAlreadyLiked(error)) {
        setLiked(true);
        toast.info('You already like this post.');
        setCount(
          await getLikeStatus(postId, { refresh: false })
            .then((status) => status.likeCount)
            .catch(() => count),
        );
      } else if (liked && isNotLiked(error)) {
        setLiked(false);
      } else {
        toast.error(describeApiError(error).message);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant={liked ? 'secondary' : 'outline'}
      size="sm"
      aria-pressed={liked}
      disabled={!ready || pending}
      onClick={toggle}
    >
      <Heart
        aria-hidden="true"
        className={liked ? 'fill-current text-destructive' : undefined}
      />
      Like
      <span className="text-muted-foreground">
        · {countLabel(count, 'like', 'likes')}
      </span>
    </Button>
  );
}
