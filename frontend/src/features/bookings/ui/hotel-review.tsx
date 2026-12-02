'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorState } from '@/shared/ui/error-state';
import { Spinner } from '@/shared/ui/spinner';
import {
  createHotelReview,
  deleteReview,
  getHotelReview,
  updateReview,
} from '../api/bookings-api';
import {
  reviewErrorMessage,
  toCreateBody,
  toUpdateBody,
  type ReviewFormValues,
} from '../model/review';
import type { HotelReview as Review } from '../model/types';
import { ReviewDisplay } from './review-display';
import { ReviewForm } from './review-form';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty' }
  | { status: 'ready'; review: Review }
  | { status: 'editing'; review: Review };

function failure(e: unknown): { status: number; code?: string } {
  return isApiError(e)
    ? { status: e.status, code: e.code }
    : { status: 0, code: undefined };
}

/**
 * The guest's review of a stay (HTL-23): loads the existing review (404 means none yet), shows the
 * "Rate your stay" form or the review with Edit and Delete. The API decides whether the stay can be
 * reviewed yet (409 RESERVATION_NOT_COMPLETED is shown in the form).
 */
export function HotelReview({ reservationId }: { reservationId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getHotelReview(reservationId)
      .then((review) => {
        if (active) {
          setState(review ? { status: 'ready', review } : { status: 'empty' });
        }
      })
      .catch((e: unknown) => {
        if (!active) return;
        const { status, code } = failure(e);
        setState({
          status: 'error',
          message: reviewErrorMessage(status, code),
        });
      });
    return () => {
      active = false;
    };
  }, [reservationId, attempt]);

  function reload() {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }

  async function save(values: ReviewFormValues) {
    if (state.status === 'editing') {
      const body = toUpdateBody(values, state.review);
      if (!body) {
        setState({ status: 'ready', review: state.review });
        return;
      }
      const review = await updateReview(state.review.id, body);
      setState({ status: 'ready', review });
      toast.success('Your review was updated.');
      return;
    }
    try {
      const review = await createHotelReview(
        reservationId,
        toCreateBody(values),
      );
      setState({ status: 'ready', review });
      toast.success('Thanks for rating your stay.');
    } catch (e) {
      if (isApiError(e) && e.code === 'REVIEW_ALREADY_EXISTS') {
        toast.info(reviewErrorMessage(e.status, e.code));
        reload();
        return;
      }
      throw e;
    }
  }

  async function remove(review: Review) {
    try {
      await deleteReview(review.id);
    } catch (e) {
      const { status, code } = failure(e);
      // ConfirmDialog shows the message of the error and stays open.
      throw new Error(reviewErrorMessage(status, code));
    }
    setState({ status: 'empty' });
    toast.success('Your review was deleted.');
  }

  const title =
    state.status === 'ready' || state.status === 'editing'
      ? 'Your review'
      : 'Rate your stay';

  return (
    <Card role="region" aria-labelledby="stay-review-heading">
      <CardHeader>
        <CardTitle id="stay-review-heading" className="text-base">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent aria-live="polite">
        {state.status === 'loading' ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner label="Loading your review" />
            Loading your review...
          </p>
        ) : null}
        {state.status === 'error' ? (
          <ErrorState
            title="We could not load your review"
            message={state.message}
            onRetry={reload}
          />
        ) : null}
        {state.status === 'empty' ? <ReviewForm onSubmit={save} /> : null}
        {state.status === 'ready' ? (
          <ReviewDisplay
            review={state.review}
            onEdit={() => setState({ status: 'editing', review: state.review })}
            onDelete={() => remove(state.review)}
          />
        ) : null}
        {state.status === 'editing' ? (
          <ReviewForm
            initial={{ rating: state.review.rating, text: state.review.text }}
            onSubmit={save}
            onCancel={() => setState({ status: 'ready', review: state.review })}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
