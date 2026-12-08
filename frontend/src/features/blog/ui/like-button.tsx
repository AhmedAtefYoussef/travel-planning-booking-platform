'use client';

import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { getLikeCount, likePost, unlikePost } from '../api/interactions-api';
import { countLabel } from '../model/format';
import { isAlreadyLiked, isNotLiked } from '../model/interactions';

/**
 * BLG-06: like a post once, or remove the like, with the live like count. The post response has no
 * "liked by me" field, so the button starts unpressed and learns the truth from the API: a 409
 * ALREADY_LIKED means the user had liked it (the button turns pressed), and a 404 on unlike means
 * they had not. Either way one press puts the button right, and no count is guessed: the cached
 * page's count can be up to a minute old, so the live count is read on load and after a 409. It is a
 * toggle button (aria-pressed) with a fixed name, as screen readers expect.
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
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    getLikeCount(postId)
      .then((live) => {
        if (active) setCount(live);
      })
      .catch(() => {
        // Keep the page's count; the next like or unlike returns the live one.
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
        setCount(await getLikeCount(postId).catch(() => count));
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
      disabled={pending}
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
